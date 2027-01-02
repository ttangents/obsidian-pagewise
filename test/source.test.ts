import { test } from "vitest";
import assert from "node:assert/strict";
import { openingInSource } from "../src/initials/source";

const PROSE = "Most enterprises met their first agents one team at a time, and nobody kept a list of them.";
const draws = (letter: string) => /^[A-Z]$/.test(letter);
const find = (...lines: string[]) => openingInSource(lines.length, (index) => lines[index], draws);
const at = (line: number, offset = 0, letter = "M", last = line) => ({ letter, line, offset, last });

test("the first paragraph is found at the top of the note, and after its properties", () => {
  assert.deepEqual(find(PROSE), at(0));
  assert.deepEqual(find("---", "type: Article", "people:", "  - Ada", "---", "", PROSE), at(6));
});

test("properties that never close are not searched for a paragraph", () => {
  assert.equal(find("---", "type: Article", PROSE), null);
});

test("headings, rules, callouts, quotes, comments and pictures are passed over", () => {
  assert.deepEqual(find("# Title", PROSE), at(1));
  assert.deepEqual(find("Title", "=====", "", "***", PROSE), at(4));
  assert.deepEqual(find("> [!note] Title", "> Body", "lazy text", "", PROSE), at(4));
  assert.deepEqual(find("> A quote", "", PROSE), at(2));
  assert.deepEqual(find("%% a comment", "", "still going %%", PROSE), at(3));
  assert.deepEqual(find("<!-- a comment", "-->", PROSE), at(2));
  assert.deepEqual(find("![[Cover.png|300]]", "", "![Alt](https://example.com/a.jpg)", "", PROSE), at(4));
});

test("a list, heading or fence right after a callout is not part of it", () => {
  assert.equal(find("> [!note] Next steps", "- Call Ada", "", PROSE), null);
  assert.equal(find("> A quote", "```js", "```", "", PROSE), null);
  assert.deepEqual(find("> A quote", "## Heading", PROSE), at(2));
  assert.deepEqual(find("> A quote", ">", PROSE), at(2));
});

test("a list, table, code, maths, HTML or note embed first means no initial", () => {
  for (const first of ["- item", "* item", "+ item", "1. item", "2) item", "- [ ] task", "```js", "~~~", "$$", "    code", "\tcode", "| a | b |", "<div>", "![[Another note]]", "[^1]: note"]) {
    assert.equal(find(first, "", PROSE), null, first);
  }
  assert.equal(find("a | b", "--- | ---", "1 | 2", "", PROSE), null);
});

test("an italic subtitle and bylines are passed over", () => {
  assert.deepEqual(find("*A short history*", "", "By Ada Lovelace", "", "3 March 2026", "", PROSE), at(6));
});

test("a short first paragraph ends the search", () => {
  assert.equal(find("Enterprise software for HR.", "", PROSE), null);
});

test("the letter is found inside bold, highlights and links", () => {
  assert.deepEqual(find(`**Most** ${PROSE}`), at(0, 2));
  assert.deepEqual(find(`==Most== ${PROSE}`), at(0, 2));
  assert.deepEqual(find(`[[Most]] ${PROSE}`), at(0, 2));
  assert.deepEqual(find(`[[Note|Most]] ${PROSE}`), at(0, 7));
  assert.deepEqual(find(`**[Most](https://example.com)** ${PROSE}`), at(0, 3));
});

test("an opening that starts with code, a tag, maths, a picture or a footnote gets nothing", () => {
  for (const start of ["`Most`", "#Most", "$M$", "![[a.png]]", "[^1]", "<b>Most</b>", "%%M%%", "\\*M"]) assert.equal(find(`${start} ${PROSE}`), null, start);
});

test("the same letter rules apply as in Reading view", () => {
  assert.equal(find(`"${PROSE}"`), null);
  assert.equal(find(`I'm sure that ${PROSE}`), null);
  assert.equal(find(`**Note:** ${PROSE}`), null);
  assert.equal(find(`most ${PROSE}`), null);
});

test("a paragraph written over several lines is one paragraph", () => {
  assert.deepEqual(find("Most of it", "goes on", "for three", "", "More"), at(0, 0, "M", 2));
  assert.deepEqual(find(PROSE, "- item"), at(0));
});

test("the search stops early in a very long note", () => {
  let reads = 0;
  assert.equal(openingInSource(100000, () => (reads++, "# Heading"), draws), null);
  assert.ok(reads < 1000, String(reads));
});

test("a picture whose address has brackets is still only a picture", () => {
  assert.deepEqual(find("![Lake](https://example.com/Lake_(Geneva).jpg)", "", PROSE), at(2));
});

test("a long line of unclosed brackets is read quickly", () => {
  const start = performance.now();
  for (const piece of ["[", "[[", "[[a|", "![[a.png", "photo.png|", "photo.png#", "![", "![](", "[a](", "%%a", "<!--"]) {
    const line = piece.repeat(5000);
    find(line, line, "");
    find(`${line}]]`, "");
    find(`![[${line}`, "");
  }
  assert.ok(performance.now() - start < 250, `${performance.now() - start} ms`);
});
