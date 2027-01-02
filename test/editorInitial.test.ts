import { test, vi } from "vitest";
import assert from "node:assert/strict";
import { EditorSelection, EditorState, StateEffect, StateField, type TransactionSpec } from "@codemirror/state";

const live = vi.hoisted(() => ({ set: null as unknown }));
vi.mock("obsidian", async () => {
  const { StateEffect: Effect, StateField: Field } = await import("@codemirror/state");
  const set = Effect.define<boolean>();
  live.set = set;
  return { editorLivePreviewField: Field.define<boolean>({ create: () => true, update: (value, tr) => tr.effects.reduce((now, effect) => (effect.is(set) ? effect.value : now), value) }) };
});
vi.mock("../src/initials/press", () => ({ drawsLetter: (letter: string) => /^[A-Z]$/.test(letter) }));

import type { EditorView } from "@codemirror/view";
import { editorLivePreviewField } from "obsidian";
import { engage, holdMouse, initialField, placeInitial, readOpening, resetInitial } from "../src/initials/editorInitial";

const PROSE = "Most enterprises met their first agents one team at a time, and nobody kept a list of them.";
const NOTE = `# Title\n\n${PROSE}\n\nSecond paragraph.`;
const START = NOTE.indexOf(PROSE);
const drawn = { letter: "M", url: "blob:0" };

function editor(doc = NOTE) {
  let state = EditorState.create({ doc, extensions: [editorLivePreviewField as unknown as StateField<boolean>, initialField] });
  const send = (...specs: TransactionSpec[]) => specs.forEach((spec) => (state = state.update(spec).state));
  const marks = () => {
    const found: string[] = [];
    state.field(initialField).decorations.between(0, state.doc.length, (from, to, value) => void found.push(`${from}-${to} ${value.spec.class}`));
    return found;
  };
  return { send, marks, get view() { return { state } as unknown as EditorView; }, get value() { return state.field(initialField); }, get text() { return state.doc.toString(); } };
}
const shown = [`${START}-${START} pagewise-initial`, `${START}-${START + 1} pagewise-initial-letter`];

test("nothing is decorated until an initial is placed", () => {
  const e = editor();
  assert.deepEqual(e.marks(), []);
  e.send({ effects: placeInitial.of(drawn) });
  assert.deepEqual(e.marks(), shown);
  assert.equal(e.text, NOTE);
  e.send({ effects: placeInitial.of(null) });
  assert.deepEqual(e.marks(), []);
});

test("the cursor Obsidian leaves at the top of a note does not hide the initial", () => {
  const e = editor(PROSE);
  e.send({ effects: placeInitial.of(drawn) }, { selection: { anchor: 0 } });
  assert.equal(e.marks().length, 2);
});

test("a cursor the reader puts in the paragraph brings the ordinary letter back, and leaving returns the initial", () => {
  const e = editor();
  e.send({ effects: placeInitial.of(drawn) }, { effects: engage.of(false) });
  assert.equal(e.marks().length, 2);
  e.send({ selection: { anchor: START + 10 } });
  assert.deepEqual(e.marks(), []);
  e.send({ selection: { anchor: 0 } });
  assert.deepEqual(e.marks(), shown);
  e.send({ selection: EditorSelection.range(0, NOTE.length) });
  assert.deepEqual(e.marks(), []);
});

test("a key that changes nothing leaves the initial, and typing brings the ordinary letter back", () => {
  const e = editor(PROSE);
  e.send({ effects: placeInitial.of(drawn) }, { effects: engage.of(false) });
  assert.equal(e.marks().length, 2);
  e.send({ selection: { anchor: 1 } });
  assert.deepEqual(e.marks(), []);
});

test("a key that types brings the ordinary letter back before the text arrives", () => {
  const e = editor(PROSE);
  e.send({ effects: placeInitial.of(drawn) }, { effects: engage.of(true) });
  assert.deepEqual(e.marks(), []);
  const below = editor();
  below.send({ effects: placeInitial.of(drawn) }, { effects: engage.of(true) });
  assert.equal(below.marks().length, 2);
});

test("a note that changes under a held mouse button still waits for the button", () => {
  const e = editor(PROSE);
  e.send({ effects: holdMouse.of(true) }, { selection: { anchor: 4, head: 20 } }, { effects: resetInitial.of(null) }, { effects: holdMouse.of(false) }, { effects: placeInitial.of(drawn) });
  assert.deepEqual(e.marks(), []);
});

test("a new initial waits while the mouse button is held", () => {
  const e = editor();
  e.send({ effects: holdMouse.of(true) });
  assert.equal(readOpening(e.view), "editing");
});

test("text from an input method counts as editing even when no key was seen", () => {
  const e = editor(PROSE);
  e.send({ effects: placeInitial.of(drawn) }, { changes: { from: 0, insert: "M" }, userEvent: "input.type.compose" });
  assert.deepEqual(e.marks(), []);
});

test("nothing moves under a held mouse button", () => {
  const e = editor();
  e.send({ effects: placeInitial.of(drawn) }, { effects: holdMouse.of(true) }, { selection: { anchor: START + 3 } });
  assert.deepEqual(e.marks(), shown);
  e.send({ effects: holdMouse.of(false) });
  assert.deepEqual(e.marks(), []);
});

test("typing above moves the initial with its paragraph", () => {
  const e = editor();
  e.send({ effects: placeInitial.of(drawn) }, { changes: { from: 0, insert: "# One\n" } });
  assert.deepEqual(e.marks(), shown.map((mark) => mark.replaceAll(String(START), String(START + 6)).replace(String(START + 1), String(START + 7))));
});

test("an old drawing is never shown for a new letter", () => {
  const e = editor();
  e.send({ effects: placeInitial.of(drawn) }, { changes: { from: START, to: START + 1, insert: "H" } });
  assert.deepEqual(e.marks(), []);
  assert.equal(e.value.opening?.letter, "H");
});

test("a list typed before the paragraph removes the initial", () => {
  const e = editor();
  e.send({ effects: placeInitial.of(drawn) }, { changes: { from: START, insert: "- item\n\n" } });
  assert.equal(e.value.opening, null);
  assert.deepEqual(e.marks(), []);
});

test("Source mode shows the text as it is", () => {
  const e = editor();
  const set = live.set as ReturnType<typeof StateEffect.define<boolean>>;
  e.send({ effects: placeInitial.of(drawn) }, { effects: set.of(false) });
  assert.deepEqual(e.marks(), []);
  assert.equal(e.value.opening, null);
  e.send({ effects: set.of(true) });
  assert.deepEqual(e.marks(), shown);
});

test("another note starts afresh, so its initial shows under the cursor Obsidian restores", () => {
  const e = editor();
  e.send({ effects: [placeInitial.of(drawn), engage.of(false)] }, { selection: { anchor: START } });
  assert.deepEqual(e.marks(), []);
  e.send({ effects: resetInitial.of(null) }, { effects: placeInitial.of(drawn) });
  assert.deepEqual(e.marks(), shown);
});
