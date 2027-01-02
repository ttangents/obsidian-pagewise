import type { MarkdownView, TFile } from "obsidian";
import { DOM } from "../obsidianDom";
import { openingElements, startsAtTop } from "./blocks";
import { InkReader } from "./inks";
import { openingInitial } from "./opening";
import { InitialPress, drawsLetter, randomStyle, type InitialDesign } from "./press";
import { titleLetter } from "./titleLetter";

export type InitialPlacement = "off" | "body" | "title";

const BODY_CLASS = "pagewise-initial";
const TITLE_CLASS = "pagewise-title-initial";
const IMAGE_VAR = "--pagewise-initial";
const TITLE_SIZE_PX = 64;
const BODY_LINES = 3;
const MIN_PIXEL_RATIO = 2;
const IDLE_TIMEOUT_MS = 600;

interface Drawn {
  file: TFile | null;
  placement: InitialPlacement;
  style: number;
  seed: number;
  targets: HTMLElement[];
  key: string;
  url: string | null;
  failed: boolean;
}

export class NoteInitials {
  private readonly drawn = new Map<MarkdownView, Drawn>();
  private readonly press = new InitialPress();
  private inks: InkReader | null = null;

  sync(view: MarkdownView, placement: InitialPlacement, sizer: HTMLElement | null, blocks: () => readonly HTMLElement[]): void {
    if (placement === "off" || !view.file) {
      this.clear(view);
      return;
    }
    const state = this.stateFor(view, placement);
    if (placement === "title") {
      const titles = Array.from(view.containerEl.querySelectorAll<HTMLElement>(DOM.inlineTitle)).filter((el) => !el.closest(DOM.noteEmbed));
      this.place(view, state, titles, TITLE_CLASS, titleLetter(view.file.basename, drawsLetter), () => TITLE_SIZE_PX);
      return;
    }
    if (view.getMode() !== "preview" || !sizer || !startsAtTop(sizer)) return;
    const openings = openingElements(blocks());
    const initial = openingInitial(openings.map((opening) => opening.block), drawsLetter);
    const paragraph = initial && openings[initial.index].paragraph;
    this.place(view, state, paragraph ? [paragraph] : [], BODY_CLASS, initial?.letter ?? null, () => bodySize(paragraph));
  }

  clear(view: MarkdownView): void {
    const state = this.drawn.get(view);
    if (!state) return;
    release(state);
    this.drawn.delete(view);
  }

  dispose(): void {
    [...this.drawn.keys()].forEach((view) => this.clear(view));
    this.press.dispose();
  }

  private stateFor(view: MarkdownView, placement: InitialPlacement): Drawn {
    const current = this.drawn.get(view);
    if (current && current.file === view.file && current.placement === placement) return current;
    this.clear(view);
    const state: Drawn = { file: view.file, placement, ...randomStyle(), targets: [], key: "", url: null, failed: false };
    this.drawn.set(view, state);
    return state;
  }

  private place(view: MarkdownView, state: Drawn, targets: HTMLElement[], className: string, letter: string | null, size: () => number): void {
    if (letter === null || targets.length === 0) {
      release(state);
      return;
    }
    this.inks ??= new InkReader();
    const ratio = Math.max(MIN_PIXEL_RATIO, view.containerEl.win.devicePixelRatio);
    const design: InitialDesign = { letter, style: state.style, seed: state.seed, sizePx: Math.ceil(size() * ratio), ...this.inks.read(view.containerEl) };
    const key = JSON.stringify(design);
    if (key !== state.key) {
      state.key = key;
      state.failed = false;
      this.schedule(view, state, design);
    }
    if (state.failed) return;
    state.targets.filter((el) => !targets.includes(el)).forEach(unmark);
    state.targets = targets;
    targets.forEach((el) => mark(el, className, state.url));
  }

  private schedule(view: MarkdownView, state: Drawn, design: InitialDesign): void {
    const wanted = () => this.drawn.get(view) === state && state.key === JSON.stringify(design);
    view.containerEl.win.requestIdleCallback(() => {
      if (!wanted()) return;
      void this.press.draw(design).then((image) => {
        if (!wanted()) return;
        const previous = state.url;
        state.url = image && URL.createObjectURL(image);
        state.failed = image === null;
        if (state.failed) state.targets.forEach(unmark);
        else state.targets.forEach((el) => setImage(el, state.url));
        if (previous) URL.revokeObjectURL(previous);
      });
    }, { timeout: IDLE_TIMEOUT_MS });
  }
}

function bodySize(paragraph: HTMLElement | null): number {
  if (!paragraph) return TITLE_SIZE_PX;
  const style = paragraph.win.getComputedStyle(paragraph);
  const fontSize = parseFloat(style.fontSize);
  return BODY_LINES * (parseFloat(style.lineHeight) || fontSize * 1.2) - 0.3 * fontSize;
}

function mark(el: HTMLElement, className: string, url: string | null): void {
  if (!el.classList.contains(className)) el.classList.add(className);
  setImage(el, url);
}

function setImage(el: HTMLElement, url: string | null): void {
  const value = url ? `url("${url}")` : "none";
  if (el.style.getPropertyValue(IMAGE_VAR) !== value) el.style.setProperty(IMAGE_VAR, value);
}

function unmark(el: HTMLElement): void {
  el.classList.remove(BODY_CLASS, TITLE_CLASS);
  el.style.removeProperty(IMAGE_VAR);
}

function release(state: Drawn): void {
  state.targets.forEach(unmark);
  state.targets = [];
  state.key = "";
  if (state.url) URL.revokeObjectURL(state.url);
  state.url = null;
}
