import { test } from "vitest";
import assert from "node:assert/strict";
import { NoteFonts } from "../src/fonts/noteFonts";
import { node, type FakeNode } from "./fakeNote";

function windowWithFonts() {
  const fonts = new Set<object>();
  const FontFace = class {
    constructor(readonly family: string) {}
    load = async () => this;
  };
  return { fonts, defaultView: { FontFace } };
}

const pane = (doc = windowWithFonts()) => Object.assign(node("div"), { ownerDocument: doc });
const els = (...panes: FakeNode[]) => panes as unknown as HTMLElement[];
const saved = (...families: string[]) => async (family: string) => (families.includes(family) ? [{ range: null, data: new ArrayBuffer(12) }] : null);

test("the theme's fonts are left alone until a font is chosen", async () => {
  const fonts = new NoteFonts(saved("Cardo"), () => undefined);
  const p = pane();
  await fonts.choose({ title: "", headings: "" });
  fonts.sync(els(p));
  assert.equal(p.vars.size + p.ownerDocument.fonts.size, 0);
  assert.equal(fonts.state(""), "theme");
});

test("the title and the headings take their own fonts, in every window", async () => {
  const fonts = new NoteFonts(saved("Cardo", "Crimson Text"), () => undefined);
  const main = pane();
  const popout = pane();
  await fonts.choose({ title: "Cardo", headings: "Crimson Text" });
  fonts.sync(els(main, popout));
  for (const p of [main, popout]) {
    assert.match(p.vars.get("--inline-title-font")!, /^"Pagewise Cardo"/);
    for (const level of [1, 2, 3, 4, 5, 6]) assert.match(p.vars.get(`--h${level}-font`)!, /^"Pagewise Crimson Text"/);
    assert.equal(p.ownerDocument.fonts.size, 2);
  }
});

test("a chosen font that is not saved shows the theme's font and says so", async () => {
  const fonts = new NoteFonts(saved(), () => undefined);
  const p = pane();
  await fonts.choose({ title: "Cardo", headings: "" });
  fonts.sync(els(p));
  assert.equal(p.vars.size, 0);
  assert.equal(fonts.state("Cardo"), "missing");
});

test("a pane that stops being paginated, a dropped font and an unload all undo the change", async () => {
  const fonts = new NoteFonts(saved("Cardo", "Fraunces"), () => undefined);
  const first = pane();
  const second = pane();
  await fonts.choose({ title: "Cardo", headings: "Cardo" });
  fonts.sync(els(first, second));
  fonts.sync(els(second));
  assert.equal(first.vars.size, 0);
  assert.equal(first.ownerDocument.fonts.size, 0, "a window without a paginated pane lets its fonts go");
  await fonts.choose({ title: "Fraunces", headings: "" });
  fonts.sync(els(second));
  assert.deepEqual([...second.vars.keys()], ["--inline-title-font"]);
  assert.deepEqual([...second.ownerDocument.fonts].map((face) => (face as { family: string }).family), ["Pagewise Fraunces"]);
  fonts.dispose();
  assert.equal(second.vars.size + second.ownerDocument.fonts.size, 0);
});

test("a font that finishes loading after an unload changes nothing", async () => {
  let finish = () => {};
  let changes = 0;
  const fonts = new NoteFonts(() => new Promise((resolve) => (finish = () => resolve([{ range: null, data: new ArrayBuffer(12) }]))), () => void changes++);
  const choosing = fonts.choose({ title: "Cardo", headings: "" });
  fonts.dispose();
  finish();
  await choosing;
  assert.equal(changes, 0);
  assert.equal(fonts.state("Cardo"), "missing");
});
