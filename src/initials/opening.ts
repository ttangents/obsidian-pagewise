import { BODY_LINES } from "./bodyInitial";

export interface OpeningBlock {
  kind: "pass" | "stop" | "subtitle" | "paragraph";
  text: string;
  lines: number;
  starts: "text" | "other";
}

export interface OpeningInitial {
  index: number;
  letter: string;
}

const MAX_BYLINES = 3;
const MAX_BYLINE_LENGTH = 80;

const MONTH = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?";
const DATE = new RegExp(
  `^(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day,? )?(?:\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[/.]\\d{1,2}[/.]\\d{2,4}|\\d{1,2}(?:st|nd|rd|th)? ${MONTH},? \\d{4}|${MONTH} \\d{1,2}(?:st|nd|rd|th)?,? \\d{4})$`,
  "i"
);
const DATED = /^(?:(?:last )?(?:updated|published|posted|written|created|modified|revised)|date)(?: on)?:? /i;
const NAME = "\\p{Lu}[\\p{L}\\p{M}.'’-]*";
const JOINER = "(?:and|&|with|de|del|della|van|von|der|den|di|da|la|le|al|bin|of)";
const CREDIT = new RegExp(`^(?:(?:[Ww]ritten|[Pp]osted|[Pp]ublished|[Ee]dited) )?[Bb]y:? ${NAME}(?:,? (?:${JOINER} )*${NAME})*(?:(?:,| on| [|·•–—-]) .+)?$`, "u");
const LABEL = /^(?:[^\s:]+ ){0,2}[^\s:]+:(?:\s|$)/u;
const SPEAKER = /^(?:\S+ ){1,4}[([]?\d{1,2}:\d{2}(?::\d{2})?[)\]]?(?:\s|$)/u;
const CAPITAL = /^\p{Lu}/u;
const SWALLOWED = /^[\p{M}\p{Ps}\p{Pe}\p{Pi}\p{Pf}\p{Po}]/u;

export function openingInitial(blocks: readonly OpeningBlock[], draws: (letter: string) => boolean): OpeningInitial | null {
  let bylines = 0;
  for (const [index, block] of blocks.entries()) {
    if (block.kind === "pass" || block.kind === "subtitle") continue;
    if (block.kind === "stop") return null;
    if (block.lines < BODY_LINES && bylines < MAX_BYLINES && isByline(block.text)) {
      bylines += 1;
      continue;
    }
    const letter = block.lines >= BODY_LINES && block.starts === "text" ? openingLetter(block.text) : null;
    return letter !== null && draws(letter) ? { index, letter } : null;
  }
  return null;
}

function isByline(text: string): boolean {
  if (text.length > MAX_BYLINE_LENGTH) return false;
  return DATE.test(text) || DATE.test(text.replace(DATED, "")) || CREDIT.test(text);
}

function openingLetter(text: string): string | null {
  const letter = CAPITAL.exec(text)?.[0];
  if (letter === undefined || LABEL.test(text) || isSpeaker(text)) return null;
  return SWALLOWED.test(text.slice(letter.length)) ? null : letter;
}

function isSpeaker(text: string): boolean {
  const name = SPEAKER.exec(text)?.[0].split(/\s/).filter((word) => word !== "" && !/\d/.test(word));
  return name !== undefined && name.every((word) => CAPITAL.test(word));
}
