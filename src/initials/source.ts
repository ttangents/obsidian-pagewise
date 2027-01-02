import { BODY_LINES } from "./bodyInitial";
import { openingInitial, type OpeningBlock } from "./opening";

export interface SourceOpening {
  letter: string;
  line: number;
  offset: number;
  last: number;
}

type ReadLine = (index: number) => string;

interface SourceBlock {
  block: OpeningBlock;
  line: number;
  offset: number;
  last: number;
}

const MAX_LINES = 400;
const MAX_BLOCKS = 40;
const SHORT_TEXT = 80;

const BLANK = /^\s*$/;
const HEADING = /^ {0,3}#{1,6}(?:\s|$)/;
const RULE = /^ {0,3}(?:(?:\* *){3,}|(?:- *){3,}|(?:_ *){3,})$/;
const UNDERLINE = /^ {0,3}(?:=+|-+) *$/;
const QUOTE = /^ {0,3}>/;
const ITEM = /^\s*(?:[-*+]|\d{1,9}[.)])(?:\s|$)/;
const CODE = /^(?: {4}|\t| {0,3}(?:`{3}|~{3}))/;
const FENCE = /^ {0,3}(?:`{3}|~{3})/;
const STOPS = /^ {0,3}(?:\$\$|\||<(?!!--)[a-z!/?]|\[\^[^\]]+\]:)/i;
const TABLE_DIVIDER = /^ {0,3}\|?[ :]*-[-:| ]*$/;
const PICTURE = /!\[\[[^\][#|]+\.(?:avif|bmp|gif|jpe?g|png|svg|webp)(?:[#|][^\][]*)?\]\]|!\[[^\][]*\]\((?:[^()]|\([^()]*\))*\)/gi;
const EMBED = /^!\[\[[^\][]*\]\]/;
const SUBTITLE = /^([*_])(?![*_\s])[^*_]+\1$/;
const LEAD = /^ {0,3}(?:\*{1,3}|_{1,3}|==|~~|\[\[(?=[^\][]*\]\])(?:[^\][|]*\|)?|\[(?![[^])(?=[^\][]*\]\())*/;
const COMMENTS = [
  ["%%", "%%"],
  ["<!--", "-->"],
] as const;

export function openingInSource(count: number, read: ReadLine, draws: (letter: string) => boolean): SourceOpening | null {
  const blocks = sourceBlocks(Math.min(count, MAX_LINES), read);
  const found = openingInitial(blocks.map(({ block }) => block), draws);
  if (!found) return null;
  const { line, offset, last } = blocks[found.index];
  return { letter: found.letter, line, offset, last };
}

function sourceBlocks(count: number, read: ReadLine): SourceBlock[] {
  const blocks: SourceBlock[] = [];
  const passes = (line: number, last: number) => void blocks.push({ block: plainBlock("pass"), line, offset: 0, last });
  let index = 0;
  if (count > 0 && read(0).trimEnd() === "---") {
    index = lineAfter(1, count, (line) => read(line).trimEnd() === "---");
    if (index > count) return blocks;
  }
  while (index < count && blocks.length < MAX_BLOCKS) {
    const text = read(index);
    if (BLANK.test(text)) {
      index += 1;
      continue;
    }
    const comment = COMMENTS.find(([open]) => text.trimStart().startsWith(open));
    const end = comment ? commentEnd(index, count, read, comment) : null;
    if (end !== null) {
      passes(index, end - 1);
      index = end;
    } else if (HEADING.test(text) || RULE.test(text)) {
      passes(index, index);
      index += 1;
    } else if (QUOTE.test(text)) {
      const next = quoteEnd(index, count, read);
      passes(index, next - 1);
      index = next;
    } else if (stops(index, count, read)) {
      blocks.push({ block: plainBlock("stop"), line: index, offset: 0, last: index });
      return blocks;
    } else {
      const next = paragraphEnd(index, count, read);
      const underlined = next < count && UNDERLINE.test(read(next));
      if (underlined) passes(index, next);
      else blocks.push(readParagraph(index, next, read));
      index = underlined ? next + 1 : next;
    }
  }
  return blocks;
}

function lineAfter(start: number, count: number, matches: (line: number) => boolean): number {
  let line = start;
  while (line < count && !matches(line)) line += 1;
  return line + 1;
}

function quoteEnd(index: number, count: number, read: ReadLine): number {
  let line = index + 1;
  while (line < count && (QUOTE.test(read(line)) || (continues(read(line - 1)) && !interrupts(read(line))))) line += 1;
  return line;
}

function continues(quoted: string): boolean {
  const text = quoted.replace(/^[ >]+/, "");
  return !BLANK.test(text) && !HEADING.test(text);
}

function commentEnd(index: number, count: number, read: ReadLine, [open, close]: readonly [string, string]): number | null {
  const first = read(index).trim();
  const closing = first.indexOf(close, open.length);
  if (closing >= 0) return closing + close.length === first.length ? index + 1 : null;
  return Math.min(count, lineAfter(index + 1, count, (line) => read(line).includes(close)));
}

function stops(index: number, count: number, read: ReadLine): boolean {
  const text = read(index);
  if (ITEM.test(text) || CODE.test(text) || STOPS.test(text)) return true;
  return text.includes("|") && index + 1 < count && read(index + 1).includes("|") && TABLE_DIVIDER.test(read(index + 1));
}

function paragraphEnd(index: number, count: number, read: ReadLine): number {
  let line = index + 1;
  while (line < count && !interrupts(read(line))) line += 1;
  return line;
}

function interrupts(text: string): boolean {
  return [BLANK, HEADING, RULE, UNDERLINE, QUOTE, ITEM, FENCE, STOPS].some((pattern) => pattern.test(text));
}

function readParagraph(line: number, end: number, read: ReadLine): SourceBlock {
  const source = Array.from({ length: end - line }, (_, step) => read(line + step).trim()).join(" ");
  const place = { line, last: end - 1 };
  const words = source.replace(PICTURE, "").trim();
  if (words === "") return { ...place, offset: 0, block: plainBlock("pass") };
  if (EMBED.test(words)) return { ...place, offset: 0, block: plainBlock("stop") };
  const text = plainText(source);
  const first = read(line);
  const offset = LEAD.exec(first)?.[0].length ?? 0;
  const letter = String.fromCodePoint(text.codePointAt(0) ?? 0);
  return {
    ...place,
    offset,
    block: {
      kind: SUBTITLE.test(source) ? "subtitle" : "paragraph",
      text,
      lines: Math.max(end - line, text.length > SHORT_TEXT ? BODY_LINES : 1),
      starts: first.startsWith(letter, offset) ? "text" : "other",
    },
  };
}

function plainText(source: string): string {
  return source
    .replace(/%%.*?%%/g, "")
    .replace(/\[\[(?:[^\][|]*\|)?([^\][]*)\]\]/g, "$1")
    .replace(/\[([^\][^][^\][]*)\]\((?:[^()]|\([^()]*\))*\)/g, "$1")
    .replace(/\*+|==|~~|__|(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function plainBlock(kind: "pass" | "stop"): OpeningBlock {
  return { kind, text: "", lines: 0, starts: "other" };
}
