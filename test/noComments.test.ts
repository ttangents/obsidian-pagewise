import { test } from "vitest";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { commentLines } from "../scripts/no-comments.mjs";

test("finds line, block and trailing comments in TypeScript but not text inside strings, templates or patterns", () => {
  const text = ['const url = "https://example.com/a";', "const t = `// not a comment ${1}`;", "// a comment", "const x = 1; // trailing", "/* block */", "const r = /\\/\\//;"].join("\n");
  assert.deepEqual(commentLines("src/a.ts", text), [3, 4, 5]);
});

test("keeps a complete tool directive, and nothing that only mentions one", () => {
  assert.deepEqual(commentLines("test/a.test.ts", "// @ts-expect-error\nconst x = 1;\n"), []);
  assert.deepEqual(commentLines("test/a.test.ts", "const x = 1;\n// TODO remove @ts-ignore later\n"), [2]);
});

test("finds CSS comments but not a comment-like string", () => {
  assert.deepEqual(commentLines("styles/10-pagewise.css", '.a { content: "/* x */"; }\n/* real */\n.b {}\n'), [2]);
});

test("reads shell comments outside quotes and keeps only the first line's shebang", () => {
  const text = ["#!/bin/bash", 'echo "Section #1"', "echo $# ${#name}", "# a comment", "x=1 # trailing", "#!/not/a/shebang"].join("\n");
  assert.deepEqual(commentLines("scripts/build.sh", text), [4, 5, 6]);
});

test("reads YAML comments outside quotes", () => {
  const text = ["name: Release", "# a comment", 'title: "Release #1"', "run: echo done # trailing"].join("\n");
  assert.deepEqual(commentLines(".github/workflows/release.yml", text), [2, 4]);
});

test("the Style Settings block stays in its own file, at the top, and nowhere else", () => {
  const block = "/* @settings\nname: Pagewise\n*/\n";
  assert.deepEqual(commentLines("styles/00-style-settings.css", block), []);
  assert.deepEqual(commentLines("styles/00-style-settings.css", `${block}/* note */\n`), [4]);
  assert.deepEqual(commentLines("styles/10-pagewise.css", block), [1]);
});

test("the copyable API file keeps its licence and no other comment", () => {
  const api = readFileSync("api/pagewise-api.ts", "utf8");
  assert.ok(api.includes("MIT No Attribution license (MIT-0)"));
  assert.deepEqual(commentLines("api/pagewise-api.ts", api), []);
  assert.deepEqual(commentLines("src/copy.ts", api), [1]);
  assert.deepEqual(commentLines("api/pagewise-api.ts", "/** A helper. */\nexport {};\n"), [1]);
});
