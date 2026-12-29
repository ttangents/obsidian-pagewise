import { test } from "vitest";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function splitList(prelude: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const char of prelude) {
    if (char === "(") depth++;
    if (char === ")") depth--;
    if (char === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
    } else current += char;
  }
  parts.push(current.trim());
  return parts;
}

function selectors(css: string): string[] {
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const found: string[] = [];
  let buffer = "";
  const open: boolean[] = [];
  for (const char of stripped) {
    if (char === "{") {
      const prelude = buffer.trim();
      const inKeyframes = open.includes(true);
      if (prelude && !prelude.startsWith("@") && !inKeyframes) found.push(...splitList(prelude));
      open.push(prelude.startsWith("@keyframes"));
      buffer = "";
    } else if (char === "}") {
      open.pop();
      buffer = "";
    } else if (char === ";") {
      buffer = "";
    } else {
      buffer += char;
    }
  }
  return found;
}

const css = readFileSync("styles.css", "utf8");

test("every selector is scoped to Pagewise", () => {
  const leaks = selectors(css).filter((selector) => !selector.includes("pagewise"));
  assert.deepEqual(leaks, []);
});

test("print rules never touch the exporter's .print container", () => {
  assert.ok(!selectors(css).some((selector) => /(^|\s)\.print\b/.test(selector)));
});
