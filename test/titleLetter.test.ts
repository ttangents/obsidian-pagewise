import { test } from "vitest";
import assert from "node:assert/strict";
import { titleLetter } from "../src/initials/titleLetter";

const draws = (letter: string) => /^[A-ZÉ]$/.test(letter);

test("the title's first letter is used as a capital", () => {
  assert.equal(titleLetter("Workday", draws), "W");
  assert.equal(titleLetter("dbt", draws), "D");
  assert.equal(titleLetter("écoles", draws), "É");
});

test("a note type in brackets is skipped and a company is not", () => {
  assert.equal(titleLetter("(Report) How agents work", draws), "H");
  assert.equal(titleLetter("(blog) Learning to build", draws), "L");
  assert.equal(titleLetter("[Draft] Plan", draws), "P");
  assert.equal(titleLetter("(Salesforce) Announcements tracker", draws), "S");
});

test("a note type on its own is a title", () => {
  assert.equal(titleLetter("(Report)", draws), "R");
});

test("numbers and symbols before the first word are passed over", () => {
  assert.equal(titleLetter("2026 roadmap", draws), "R");
  assert.equal(titleLetter("2026-03-03", draws), null);
});

test("a first letter that cannot be drawn is not replaced by a later one", () => {
  assert.equal(titleLetter("Živa", draws), null);
  assert.equal(titleLetter("日本 Notes", draws), null);
  assert.equal(titleLetter("ßeta", draws), null);
});
