import { test } from "vitest";
import assert from "node:assert/strict";
import { FAMILIES, SUGGESTED, facesIn, isFamilyName, matchingFamilies, stylesheetUrl } from "../src/fonts/googleFonts";

const face = (subset: string, url: string, range?: string) =>
  `/* ${subset} */\n@font-face {\n  font-family: 'Cardo';\n  font-weight: 700;\n  src: url(${url}) format('woff2');\n${range ? `  unicode-range: ${range};\n` : ""}}\n`;
const at = (name: string) => `https://fonts.gstatic.com/s/cardo/v1/${name}.woff2`;

test("the address asks Google for one family in bold, and nothing else", () => {
  assert.equal(stylesheetUrl("Crimson Text", 700), "https://fonts.googleapis.com/css2?family=Crimson+Text:wght@700&display=swap");
  assert.equal(stylesheetUrl("Crimson Text", null), "https://fonts.googleapis.com/css2?family=Crimson+Text&display=swap");
});

test("a family name cannot carry anything into the address", () => {
  for (const name of ["Cardo", "Crimson Text", "M PLUS 1p", "Noto Sans N'Ko"]) assert.equal(isFamilyName(name), true, name);
  for (const name of ["", " Cardo", "Cardo&text=secret", "Cardo:wght@1", "../x", "a".repeat(81), "Cardo\"", 7]) assert.equal(isFamilyName(name), false, String(name));
});

test("a stylesheet with one file gives one face for every character", () => {
  assert.deepEqual(facesIn(`@font-face { font-family: 'Cardo'; src: url(${at("whole")}) format('truetype'); }`), [{ url: at("whole"), range: null }]);
});

test("a split stylesheet keeps its alphabets and their ranges", () => {
  const css = face("cyrillic", at("c"), "U+0400-045F") + face("latin-ext", at("e"), "U+0100-02BA") + face("latin", at("l"), "U+0000-00FF");
  assert.deepEqual(facesIn(css), [
    { url: at("c"), range: "U+0400-045F" },
    { url: at("e"), range: "U+0100-02BA" },
    { url: at("l"), range: "U+0000-00FF" },
  ]);
});

test("a font split into very many files keeps only its Latin letters", () => {
  const css = Array.from({ length: 100 }, (_, i) => face(`[${i}]`, at(`n${i}`), "U+4E00")).join("") + face("latin", at("l"), "U+0000-00FF");
  assert.deepEqual(facesIn(css), [{ url: at("l"), range: "U+0000-00FF" }]);
});

test("files anywhere but Google's font host are refused", () => {
  for (const url of ["https://example.com/x.woff2", "http://fonts.gstatic.com/x.woff2", "https://fonts.gstatic.com.evil.example/x", "data:font/woff2;base64,AAAA"]) assert.deepEqual(facesIn(face("latin", url)), [], url);
});

test("the suggested fonts come first and are all in the list", () => {
  assert.deepEqual(SUGGESTED, ["Cardo", "Fraunces", "Crimson Text", "Cormorant Garamond"]);
  SUGGESTED.forEach((name) => assert.ok(FAMILIES.includes(name), name));
  assert.deepEqual(matchingFamilies("").slice(0, 5), [...SUGGESTED, FAMILIES[0]]);
  assert.equal(new Set(matchingFamilies("")).size, FAMILIES.length);
});

test("a search finds names that start with the words first", () => {
  const found = matchingFamilies("garamond");
  assert.ok(found.includes("EB Garamond") && found.includes("Cormorant Garamond"));
  assert.equal(matchingFamilies("card")[0], "Cardo");
});

test("a full name that is not in the list can still be tried", () => {
  assert.deepEqual(matchingFamilies("Brand New Serif"), ["Brand New Serif"]);
  assert.deepEqual(matchingFamilies("x&y=1"), []);
});
