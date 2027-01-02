import { beforeAll, test } from "vitest";
import assert from "node:assert/strict";
import { openingElements } from "../src/initials/blocks";
import { openingInitial } from "../src/initials/opening";
import { node, type FakeNode } from "./fakeNote";

beforeAll(() => void Object.assign(globalThis, { Node: { ELEMENT_NODE: 1, TEXT_NODE: 3 } }));

const PROSE = "Most enterprises met their first agents one team at a time, and nobody kept a list of them.";
const para = (...children: (FakeNode | string)[]) => node("div", { class: "el-p" }, node("p", {}, ...children));
const found = (...blocks: FakeNode[]) => openingInitial(openingElements(blocks as unknown as HTMLElement[]).map(({ block }) => block), (letter) => /[A-Z]/.test(letter))?.index ?? null;

test("Obsidian's own blocks at the top of a note, hidden frontmatter included, are passed over", () => {
  const pusher = node("div", { class: "markdown-preview-pusher" });
  const header = node("div", { class: "mod-header mod-ui" }, node("div", { class: "inline-title" }, "Title"));
  const frontmatter = node("div", { class: "el-pre mod-frontmatter mod-ui" }, node("pre", { class: "frontmatter language-yaml" }, node("code", {}, "type: note")));
  assert.equal(found(pusher, header, frontmatter, para(PROSE)), 3);
});

test("a code block that is not frontmatter still ends the search", () => {
  assert.equal(found(node("div", { class: "el-pre" }, node("pre", {}, node("code", {}, "x"))), para(PROSE)), null);
});

test("headings, rules, quotes, callouts, comments and pictures are passed over", () => {
  const before = [
    node("div", { class: "el-h1" }, node("h1", {}, "Heading")),
    node("div", { class: "el-hr" }, node("hr")),
    node("div", { class: "el-blockquote" }, node("blockquote", {}, node("p", {}, PROSE))),
    node("div", { class: "el-div" }, node("div", { class: "callout" }, PROSE)),
    node("div", { class: "el-p" }),
    para(node("img")),
    para(node("span", { class: "internal-embed", src: "photo.png" })),
    para(node("em", {}, "A subtitle")),
  ];
  assert.equal(found(...before, para(PROSE)), before.length);
});

test("lists, tables, embedded notes, maths and plugin blocks end the search", () => {
  const list = node("ul", {}, node("li", {}, node("p", {}, PROSE)));
  const stops = [
    node("div", { class: "el-ul" }, list),
    node("div", { class: "el-table" }, node("table")),
    node("div", { class: "el-pre" }, node("div", { class: "block-language-dataview" }, PROSE)),
    para(node("span", { class: "internal-embed markdown-embed", src: "Other note" }, PROSE)),
    para(node("span", { class: "internal-embed", src: "Other note" })),
    para(node("span", { class: "math" })),
    para(node("div", { class: "block-language-dataview" })),
    node("div", { class: "mod-footer" }, node("p", {}, PROSE)),
  ];
  stops.forEach((stop, index) => assert.equal(found(stop, para(PROSE)), null, `case ${index}`));
});

test("bold and links may open the paragraph; code, tags and maths may not", () => {
  assert.equal(found(para(node("strong", {}, node("a", {}, "Most")), PROSE.slice(4))), 0);
  for (const first of [node("code", {}, "Most"), node("a", { class: "tag" }, "Most"), node("span", { class: "math" }, "Most")]) assert.equal(found(para(first, PROSE.slice(4))), null);
});
