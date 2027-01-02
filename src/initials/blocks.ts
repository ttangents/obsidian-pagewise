import { DOM } from "../obsidianDom";
import type { OpeningBlock } from "./opening";

const PASSED_TAGS = new Set(["H1", "H2", "H3", "H4", "H5", "H6", "HR", "BLOCKQUOTE"]);
const PICTURE_FILE = /\.(?:avif|bmp|gif|jpe?g|png|svg|webp)(?:[#|?].*)?$/i;
const MAX_BLOCKS = 40;

export interface OpeningElement {
  paragraph: HTMLElement | null;
  block: OpeningBlock;
}

export function startsAtTop(sizer: HTMLElement): boolean {
  const pusher = sizer.querySelector<HTMLElement>(`:scope > ${DOM.previewPusher}`);
  return !pusher || (parseFloat(pusher.style.marginBottom) || 0) + (parseFloat(pusher.style.height) || 0) < 1;
}

export function openingElements(blocks: readonly HTMLElement[]): OpeningElement[] {
  return blocks.slice(0, MAX_BLOCKS).map((el) => {
    const inner = el.matches("p") ? el : el.firstElementChild;
    if (inner?.tagName === "P" && !el.matches(`${DOM.noteHeader}, ${DOM.noteFooter}`)) return readParagraph(inner as HTMLElement);
    return { paragraph: null, block: block(passes(el, inner) ? "pass" : "stop") };
  });
}

function block(kind: "pass" | "stop"): OpeningBlock {
  return { kind, text: "", lines: 0, starts: "other" };
}

function passes(el: HTMLElement, inner: Element | null): boolean {
  if (el.matches(`${DOM.previewPusher}, ${DOM.noteHeader}, ${DOM.hiddenFrontmatter}`)) return true;
  if (el.matches(DOM.noteFooter)) return false;
  if (!inner) return collapse(el.textContent) === "";
  return PASSED_TAGS.has(inner.tagName) || inner.matches(DOM.callout) || isPictureEmbed(inner);
}

function readParagraph(paragraph: HTMLElement): OpeningElement {
  const text = collapse(paragraph.textContent);
  const embeds = Array.from(paragraph.querySelectorAll(`${DOM.picture}, ${DOM.anyEmbed}`));
  if (text === "" || embeds.some((embed) => !isPicture(embed) && startsWith(paragraph, embed))) {
    const drawn = Array.from(paragraph.querySelectorAll("div, .math, video, audio, iframe, canvas"));
    const passed = embeds.every(isPicture) && drawn.every(isPicture);
    return { paragraph: null, block: block(passed ? "pass" : "stop") };
  }
  const only = paragraph.childElementCount === 1 ? paragraph.firstElementChild : null;
  const kind = only?.tagName === "EM" && collapse(only.textContent) === text ? "subtitle" : "paragraph";
  return {
    paragraph,
    block: {
      kind,
      text,
      get lines() {
        return countLines(paragraph);
      },
      starts: startsWithText(paragraph) ? "text" : "other",
    },
  };
}

function startsWith(paragraph: HTMLElement, embed: Element): boolean {
  const first = Array.from(paragraph.childNodes).find((node) => node.nodeType !== Node.TEXT_NODE || collapse(node.textContent) !== "");
  return first === embed;
}

function startsWithText(node: Node): boolean {
  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      if (collapse(child.textContent) !== "") return true;
      continue;
    }
    if (child.nodeType !== Node.ELEMENT_NODE) continue;
    const el = child as Element;
    if (el.matches(DOM.notProse)) return false;
    if (collapse(el.textContent) !== "") return startsWithText(el);
  }
  return false;
}

function isPicture(el: Element): boolean {
  return el.tagName === "IMG" || isPictureEmbed(el);
}

function isPictureEmbed(el: Element): boolean {
  return el.matches(DOM.picture) || (el.matches(DOM.anyEmbed) && PICTURE_FILE.test(el.getAttribute("src") ?? ""));
}

function countLines(paragraph: HTMLElement): number {
  const style = paragraph.win.getComputedStyle(paragraph);
  const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.2;
  return Math.round(paragraph.getBoundingClientRect().height / lineHeight);
}

function collapse(text: string | null): string {
  return (text ?? "").replace(/\s+/g, " ").trim();
}
