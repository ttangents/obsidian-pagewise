import { test } from "vitest";
import assert from "node:assert/strict";
import { openingInitial, type OpeningBlock } from "../src/initials/opening";

const PROSE = "Most enterprises met their first agents one team at a time, and nobody kept a list of them.";
const letters = new Set("ABCDEFGHIJKLMNOPQRSTUVWXYZÉ");
const draws = (letter: string) => letters.has(letter);

const prose = (text = PROSE, lines = 4, starts: "text" | "other" = "text"): OpeningBlock => ({ kind: "paragraph", text, lines, starts });
const italic = (text: string): OpeningBlock => ({ kind: "subtitle", text, lines: 1, starts: "text" });
const plain = (kind: "pass" | "stop"): OpeningBlock => ({ kind, text: "", lines: 0, starts: "other" });
const found = (...blocks: OpeningBlock[]) => openingInitial(blocks, draws);

test("the first paragraph gets its own first letter", () => {
  assert.deepEqual(found(prose()), { index: 0, letter: "M" });
});

test("headings, rules, callouts, quotes and pictures are passed over", () => {
  assert.deepEqual(found(plain("pass"), plain("pass"), prose()), { index: 2, letter: "M" });
});

test("an italic subtitle and up to three byline or date lines are passed over", () => {
  const bylines = ["By Ada Lovelace", "Published 3 March 2026", "2026-03-03"].map((text) => prose(text, 1));
  assert.deepEqual(found(italic("A short history"), ...bylines, prose()), { index: 4, letter: "M" });
  assert.equal(found(...bylines, prose("Updated 4 March 2026", 1), prose()), null);
});

test("a date is a byline in the ways people write one", () => {
  for (const text of ["3 March 2026", "March 3, 2026", "Tuesday, 3 March 2026", "3/3/2026", "Written by Ada Lovelace", "by J. R. R. Tolkien", "By Ada Lovelace and Simone de Beauvoir", "By Ada Lovelace, 3 March 2026", "By Ada Lovelace | Analyst", "By Ada Lovelace on 3 March 2026", "Last updated: 2026-03-03", "Date: 3 March 2026"]) {
    assert.deepEqual(found(prose(text, 1), prose()), { index: 1, letter: "M" }, text);
  }
});

test("prose that only begins like a byline is prose", () => {
  const text = "By the time the second pilot finished, the team had spent its budget and had nothing to show for a year of work.";
  assert.deepEqual(found(prose(text)), { index: 0, letter: "B" });
  for (const short of ["By noon we were home", "By Monday we were home", "By Ada we mean the language"]) assert.equal(found(prose(short, 1), prose()), null, short);
});

test("a list, table, code block or embed first means no initial", () => {
  assert.equal(found(plain("pass"), plain("stop"), prose()), null);
});

test("a short first paragraph ends the search instead of passing it on", () => {
  assert.equal(found(prose("Enterprise software for HR and finance.", 1), prose()), null);
  assert.equal(found(prose(PROSE, 2), prose()), null);
  assert.deepEqual(found(prose(PROSE, 3)), { index: 0, letter: "M" });
});

test("labels and transcript speakers get nothing", () => {
  for (const text of [`Answer: ${PROSE}`, `Key question here: ${PROSE}`, `Ada Lovelace: ${PROSE}`, `Ada Lovelace 00:12 ${PROSE}`, `Ada Lovelace (12:04) ${PROSE}`]) {
    assert.equal(found(prose(text)), null, text);
  }
});

test("a colon later in a sentence is not a label", () => {
  assert.deepEqual(found(prose(`The plan had three parts: ${PROSE}`)), { index: 0, letter: "T" });
  assert.deepEqual(found(prose(`Meet at 10:30 and bring the list. ${PROSE}`)), { index: 0, letter: "M" });
});

test("an opening that is not a capital letter gets nothing", () => {
  for (const text of [`dbt ${PROSE}`, `3 teams ${PROSE}`, `“Most ${PROSE}`, `(Most ${PROSE}`, `#report ${PROSE}`, `🎉 ${PROSE}`, `https://example.com ${PROSE}`, `日本 ${PROSE}`, ""]) {
    assert.equal(found(prose(text)), null, text);
  }
});

test("a letter the engine cannot draw gets nothing, and an accented one it can draw is kept", () => {
  assert.equal(found(prose(`Živa ${PROSE}`)), null);
  assert.deepEqual(found(prose(`Écoles ${PROSE}`)), { index: 0, letter: "É" });
  assert.deepEqual(found(prose(`E\u0301coles ${PROSE}`)), null);
});

test("punctuation right after the letter would vanish with it, so those openings get nothing", () => {
  for (const text of [`I’ve ${PROSE}`, `I'm ${PROSE}`, `U.S. ${PROSE}`, `A, then B ${PROSE}`]) assert.equal(found(prose(text)), null, text);
  assert.deepEqual(found(prose(`X-ray ${PROSE}`)), { index: 0, letter: "X" });
  assert.deepEqual(found(prose(`A plan ${PROSE}`)), { index: 0, letter: "A" });
});

test("code, maths or a picture at the start of the paragraph gets nothing", () => {
  assert.equal(found(prose(PROSE, 4, "other")), null);
});

test("an empty note gets nothing", () => {
  assert.equal(found(), null);
  assert.equal(found(plain("pass")), null);
});
