import { afterEach, beforeEach, test, vi } from "vitest";
import assert from "node:assert/strict";
import type { MarkdownView } from "obsidian";
import { node, type FakeNode } from "./fakeNote";

const press = vi.hoisted(() => ({ drawn: [] as { letter: string; style: number; seed: number }[], image: {} as object | null, disposed: 0, styles: 0 }));
const inks = vi.hoisted(() => ({ accent: "#111111" }));

vi.mock("../src/initials/press", () => ({
  drawsLetter: (letter: string) => /^[A-Z]$/.test(letter),
  randomStyle: () => ({ style: press.styles++, seed: 1 }),
  InitialPress: class {
    draw = async (design: { letter: string; style: number; seed: number }) => {
      press.drawn.push(design);
      return press.image;
    };
    dispose = () => void press.disposed++;
  },
}));
const editor = vi.hoisted(() => ({ opening: null as unknown, shown: [] as unknown[], resets: 0 }));
vi.mock("../src/initials/editorInitial", () => ({
  readOpening: () => editor.opening,
  showInEditor: (_: unknown, placed: unknown) => void editor.shown.push(placed),
  resetEditor: () => void editor.resets++,
}));
vi.mock("../src/initials/inks", () => ({ InkReader: class { read = () => ({ ...inks }); } }));

import { NoteInitials, type InitialPlacement } from "../src/initials/noteInitials";

const PROSE = "Most enterprises met their first agents one team at a time, and nobody kept a list of them.";
let urls: Set<string>;

beforeEach(() => {
  urls = new Set();
  let next = 0;
  Object.assign(press, { drawn: [], image: {}, disposed: 0, styles: 0 });
  Object.assign(editor, { opening: null, shown: [], resets: 0 });
  inks.accent = "#111111";
  Object.assign(globalThis, { Node: { ELEMENT_NODE: 1, TEXT_NODE: 3 } });
  vi.spyOn(URL, "createObjectURL").mockImplementation(() => {
    const url = `blob:${next++}`;
    urls.add(url);
    return url;
  });
  vi.spyOn(URL, "revokeObjectURL").mockImplementation((url) => void urls.delete(url));
});
afterEach(() => void vi.restoreAllMocks());

function note(title = "Workday") {
  const idle: (() => void)[] = [];
  const win = { devicePixelRatio: 2, requestIdleCallback: (run: () => void) => void idle.push(run), getComputedStyle: () => ({ lineHeight: "25px", fontSize: "14px" }) };
  const heading = node("div", { class: "inline-title" }, title);
  const embedded = node("div", { class: "markdown-embed" }, node("div", { class: "inline-title" }, "Other"));
  const sizer = node("div", { class: "markdown-preview-sizer" });
  const containerEl = Object.assign(node("div", {}, heading, embedded, sizer), { win });
  const state = { mode: "preview", reads: 0 };
  const view = { file: { basename: title }, containerEl, getMode: () => state.mode, editor: { cm: { state: {}, dispatch: () => undefined } } };
  const fresh = () => node("div", { class: "el-p" }, node("p", {}, PROSE));
  const page = { block: fresh() };
  const sync = (initials: NoteInitials, placement: InitialPlacement) =>
    initials.sync(view as unknown as MarkdownView, placement, sizer as unknown as HTMLElement, () => {
      state.reads++;
      return [page.block] as unknown as HTMLElement[];
    });
  const settle = async () => {
    idle.splice(0).forEach((run) => run());
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
  return { view, heading, embedded, sizer, state, page, fresh, sync, settle, idle, paragraph: () => page.block.firstElementChild! };
}

const image = (el: FakeNode) => el.style.getPropertyValue("--pagewise-initial");

test("space is kept before anything is drawn, and the image follows when the page is idle", async () => {
  const initials = new NoteInitials();
  const n = note();
  n.sync(initials, "body");
  assert.ok(n.paragraph().classes.has("pagewise-initial"));
  assert.equal(image(n.paragraph()), "none");
  assert.equal(press.drawn.length, 0);
  await n.settle();
  assert.equal(image(n.paragraph()), 'url("blob:0")');
  assert.equal(press.drawn[0].letter, "M");
});

test("the same initial is used again after a layout, an edit and a re-render", async () => {
  const initials = new NoteInitials();
  const n = note();
  n.sync(initials, "body");
  await n.settle();
  n.sync(initials, "body");
  n.page.block = n.fresh();
  n.sync(initials, "body");
  await n.settle();
  assert.equal(image(n.paragraph()), 'url("blob:0")');
  assert.equal(press.drawn.length, 1);
});

test("a new accent redraws the same style, and frees the old image", async () => {
  const initials = new NoteInitials();
  const n = note();
  n.sync(initials, "body");
  await n.settle();
  inks.accent = "#222222";
  n.sync(initials, "body");
  assert.equal(image(n.paragraph()), 'url("blob:0")');
  await n.settle();
  assert.equal(image(n.paragraph()), 'url("blob:1")');
  assert.deepEqual(press.drawn.map(({ style }) => style), [0, 0]);
  assert.deepEqual([...urls], ["blob:1"]);
});

test("opening another note in the pane picks a new style; a rename keeps it", async () => {
  const initials = new NoteInitials();
  const n = note("Workday");
  n.sync(initials, "title");
  await n.settle();
  n.view.file.basename = "Databricks";
  n.sync(initials, "title");
  await n.settle();
  n.view.file = { basename: "Databricks" };
  n.sync(initials, "title");
  await n.settle();
  assert.deepEqual(press.drawn.map(({ letter, style }) => `${letter}${style}`), ["W0", "D0", "D1"]);
});

test("the title initial leaves an embedded note's title alone", async () => {
  const initials = new NoteInitials();
  const n = note();
  n.sync(initials, "title");
  await n.settle();
  assert.ok(n.heading.classes.has("pagewise-title-initial"));
  assert.equal(n.embedded.firstElementChild!.classes.has("pagewise-title-initial"), false);
  assert.equal(n.heading.textContent, "Workday");
});

test("Live Preview shows the same drawing as Reading view, through the editor", async () => {
  const initials = new NoteInitials();
  const n = note();
  n.sync(initials, "body");
  await n.settle();
  n.state.mode = "source";
  editor.opening = { letter: "M", sizePx: 70.8 };
  n.sync(initials, "body");
  assert.deepEqual(editor.shown, [{ letter: "M", url: "blob:0" }]);
  assert.equal(n.state.reads, 1);
  assert.equal(press.drawn.length, 1);
  assert.equal(image(n.paragraph()), "");
  n.state.mode = "preview";
  n.sync(initials, "body");
  assert.equal(editor.shown.at(-1), null);
  assert.equal(image(n.paragraph()), 'url("blob:0")');
});

test("Live Preview keeps space first, and waits while the reader edits the paragraph", async () => {
  const initials = new NoteInitials();
  const n = note();
  n.state.mode = "source";
  editor.opening = "editing";
  n.sync(initials, "body");
  assert.equal(n.idle.length + editor.shown.length, 0);
  editor.opening = { letter: "M", sizePx: 70.8 };
  n.sync(initials, "body");
  assert.deepEqual(editor.shown, [{ letter: "M", url: null }]);
  await n.settle();
  assert.deepEqual(editor.shown.at(-1), { letter: "M", url: "blob:0" });
  editor.opening = null;
  n.sync(initials, "body");
  assert.equal(editor.shown.at(-1), null);
  assert.equal(urls.size, 0);
});

test("the editor starts afresh when the note changes, never at a later layout", () => {
  const initials = new NoteInitials();
  const n = note();
  n.state.mode = "source";
  initials.clear(n.view as unknown as MarkdownView);
  assert.equal(editor.resets, 1);
  n.sync(initials, "body");
  n.sync(initials, "body");
  assert.equal(editor.resets, 1);
});

test("a drawing of the old letter is never shown for a new one", async () => {
  const initials = new NoteInitials();
  const n = note();
  n.state.mode = "source";
  editor.opening = { letter: "M", sizePx: 70.8 };
  n.sync(initials, "body");
  await n.settle();
  editor.opening = { letter: "P", sizePx: 70.8 };
  n.sync(initials, "body");
  assert.deepEqual(editor.shown.at(-1), { letter: "P", url: null });
  await n.settle();
  assert.deepEqual(editor.shown.at(-1), { letter: "P", url: "blob:1" });
  assert.deepEqual([...urls], ["blob:1"]);
});

test("a paragraph that no longer qualifies loses its initial", async () => {
  const initials = new NoteInitials();
  const n = note();
  n.sync(initials, "body");
  await n.settle();
  const old = n.paragraph();
  n.page.block = node("div", { class: "el-ul" }, node("ul"));
  n.sync(initials, "body");
  assert.equal(old.classes.has("pagewise-initial"), false);
  assert.equal(image(old), "");
  assert.equal(urls.size, 0);
});

test("when drawing fails the first letter comes back and it is not tried again and again", async () => {
  const initials = new NoteInitials();
  const n = note();
  press.image = null;
  n.sync(initials, "body");
  await n.settle();
  assert.equal(n.paragraph().classes.has("pagewise-initial"), false);
  n.sync(initials, "body");
  await n.settle();
  assert.equal(n.paragraph().classes.has("pagewise-initial"), false);
  assert.equal(press.drawn.length, 1);
});

test("switching off, and unloading while a drawing is under way, leave nothing behind", async () => {
  const initials = new NoteInitials();
  const n = note();
  n.sync(initials, "body");
  await n.settle();
  n.sync(initials, "off");
  assert.equal(n.paragraph().classes.size + n.paragraph().vars.size + urls.size, 0);
  n.sync(initials, "title");
  n.idle.splice(0).forEach((run) => run());
  initials.dispose();
  await n.settle();
  assert.equal(n.heading.classes.has("pagewise-title-initial"), false);
  assert.equal(n.heading.vars.size + urls.size, 0);
  assert.equal(press.disposed, 1);
});
