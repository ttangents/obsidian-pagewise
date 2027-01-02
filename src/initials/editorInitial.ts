import { StateEffect, StateField, type EditorState, type Extension } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from "@codemirror/view";
import { editorLivePreviewField } from "obsidian";
import { drawsLetter } from "./press";
import { openingInSource } from "./source";

export interface PlacedInitial {
  letter: string;
  url: string | null;
}

export interface EditorOpening {
  letter: string;
  sizePx: number;
}

interface Opening {
  letter: string;
  from: number;
  letterFrom: number;
  to: number;
}

interface InitialState {
  live: boolean;
  opening: Opening | null;
  placed: PlacedInitial | null;
  engaged: boolean;
  held: boolean;
  editing: boolean;
  decorations: DecorationSet;
}

const MIN_LINES = 3;
const TYPING_KEYS = new Set(["Process", "Dead", "Unidentified", "Enter", "Backspace", "Delete", "Tab"]);
const IMAGE_VAR = "--pagewise-initial";
const LETTER = Decoration.mark({ class: "pagewise-initial-letter" });

export const placeInitial = StateEffect.define<PlacedInitial | null>();
export const resetInitial = StateEffect.define<null>();
export const engage = StateEffect.define<boolean>();
export const holdMouse = StateEffect.define<boolean>();

export const initialField = StateField.define<InitialState>({
  create: (state) => {
    const live = state.field(editorLivePreviewField, false) === true;
    return { live, opening: live ? findOpening(state) : null, placed: null, engaged: false, held: false, editing: false, decorations: Decoration.none };
  },
  update: (value, tr) => {
    const next = { ...value, live: tr.state.field(editorLivePreviewField, false) === true };
    if (tr.docChanged || next.live !== value.live) next.opening = next.live ? findOpening(tr.state) : null;
    let typing = false;
    for (const effect of tr.effects) {
      if (effect.is(placeInitial)) next.placed = effect.value;
      else if (effect.is(resetInitial)) Object.assign(next, { placed: null, engaged: next.held, editing: false });
      else if (effect.is(engage)) {
        next.engaged = true;
        typing = effect.value;
      }
      else if (effect.is(holdMouse)) Object.assign(next, { held: effect.value, engaged: true });
    }
    if (tr.isUserEvent("input") || tr.isUserEvent("delete")) next.engaged = true;
    const moved = typing || tr.selection !== undefined || next.opening !== value.opening || (value.held && !next.held);
    if (next.engaged && !next.held && moved) next.editing = touches(tr.state, next.opening);
    const same = next.opening === value.opening && next.placed === value.placed && next.editing === value.editing;
    if (!same) next.decorations = decorate(next);
    return next;
  },
  provide: (field) => EditorView.decorations.from(field, ({ decorations }) => decorations),
});

export function editorInitial(changed: () => void): Extension {
  return [initialField, ViewPlugin.define((view) => new InitialWatcher(view, changed), {
    eventObservers: {
      keydown(event) {
        this.keyPressed(event);
      },
      compositionstart() {
        this.engage(true);
      },
      mousedown() {
        this.mousePressed();
      },
    },
  })];
}

export function readOpening(view: EditorView): EditorOpening | "editing" | null {
  const value = view.state.field(initialField, false);
  if (!value?.opening) return null;
  if (value.editing || value.held) return "editing";
  if (paragraphLines(view, value.opening) < MIN_LINES) return null;
  const style = view.contentDOM.win.getComputedStyle(view.contentDOM);
  return { letter: value.opening.letter, sizePx: MIN_LINES * view.defaultLineHeight - 0.3 * parseFloat(style.fontSize) };
}

export function showInEditor(view: EditorView, placed: PlacedInitial | null): void {
  const value = view.state.field(initialField, false);
  if (!value || (value.placed?.letter === placed?.letter && value.placed?.url === placed?.url)) return;
  view.dispatch({ effects: placeInitial.of(placed) });
}

export function resetEditor(view: EditorView): void {
  const value = view.state.field(initialField, false);
  if (value && (value.placed || value.engaged)) view.dispatch({ effects: resetInitial.of(null) });
}

class InitialWatcher {
  private seen = "";
  private stopHolding: (() => void) | null = null;

  constructor(private readonly view: EditorView, private readonly changed: () => void) {}

  update(update: ViewUpdate): void {
    if (!update.docChanged && !update.geometryChanged && update.startState.field(initialField, false) === update.state.field(initialField, false)) return;
    const seen = this.describe();
    if (seen === this.seen) return;
    this.seen = seen;
    this.changed();
  }

  keyPressed(event: KeyboardEvent): void {
    if (event.isComposing) return;
    this.engage(!event.metaKey && !event.ctrlKey && types(event));
  }

  engage(typing: boolean): void {
    const { engaged, editing } = this.view.state.field(initialField);
    if (editing || (engaged && !typing)) return;
    this.view.dispatch({ effects: engage.of(typing) });
  }

  mousePressed(): void {
    if (this.stopHolding) return;
    this.view.dispatch({ effects: holdMouse.of(true) });
    const doc = this.view.dom.ownerDocument;
    const win = this.view.dom.win;
    let timer: number | null = null;
    const release = () => {
      timer ??= win.setTimeout(() => {
        this.stopHolding?.();
        this.view.dispatch({ effects: holdMouse.of(false) });
      }, 0);
    };
    doc.addEventListener("mouseup", release, true);
    doc.addEventListener("dragend", release, true);
    this.stopHolding = () => {
      doc.removeEventListener("mouseup", release, true);
      doc.removeEventListener("dragend", release, true);
      if (timer !== null) win.clearTimeout(timer);
      this.stopHolding = null;
    };
  }

  destroy(): void {
    this.stopHolding?.();
  }

  private describe(): string {
    const { opening, editing, held } = this.view.state.field(initialField);
    return opening ? `${opening.letter} ${editing || held} ${paragraphLines(this.view, opening)}` : "";
  }
}

function types(event: KeyboardEvent): boolean {
  return event.key.length === 1 || TYPING_KEYS.has(event.key);
}

function findOpening(state: EditorState): Opening | null {
  const { doc } = state;
  const found = openingInSource(doc.lines, (index) => doc.line(index + 1).text, drawsLetter);
  if (!found) return null;
  const { from } = doc.line(found.line + 1);
  return { letter: found.letter, from, letterFrom: from + found.offset, to: doc.line(found.last + 1).to };
}

function touches(state: EditorState, opening: Opening | null): boolean {
  return opening !== null && state.selection.ranges.some(({ from, to }) => from <= opening.to && to >= opening.from);
}

function decorate({ opening, placed, editing }: InitialState): DecorationSet {
  if (!opening || !placed || editing || opening.letter !== placed.letter) return Decoration.none;
  const image = placed.url ? `url("${placed.url}")` : "none";
  const line = Decoration.line({ class: "pagewise-initial", attributes: { style: `${IMAGE_VAR}: ${image}` } });
  return Decoration.set([line.range(opening.from), LETTER.range(opening.letterFrom, opening.letterFrom + opening.letter.length)]);
}

function paragraphLines(view: EditorView, { from, to }: Opening): number {
  return Math.round((view.lineBlockAt(to).bottom - view.lineBlockAt(from).top) / view.defaultLineHeight);
}
