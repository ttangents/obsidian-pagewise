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

test("no scrolling pane carries a background fixed to the window, which repaints on every scrolled frame (D46)", () => {
  assert.ok(!/background-attachment\s*:[^;}]*fixed/.test(css));
  assert.ok(!/background\s*:[^;}]*\bfixed\b/.test(css));
});

test("the stylesheet uses nothing the community directory's CSS lint flags (D35)", () => {
  assert.deepEqual(css.match(/!important|:has\(|(?<![\w-])column(?:s|-count|-width)\s*:|display\s*:\s*contents/g) ?? [], []);
});

test("cards, chips, focus rings and motion take their values from the theme, as Home Cards does (D47)", () => {
  const rules = css.replace(/\/\*[^]*?\*\//g, "");
  assert.deepEqual(rules.match(/border-radius:\s*[1-9][\d.]*px/g) ?? [], [], "radii come from --radius-s and --radius-m");
  assert.ok(!rules.includes("--background-modifier-border-focus"), "focus rings use --interactive-accent");
  assert.deepEqual(rules.match(/transition:[^;]*\d+ms[^;]*/g) ?? [], [], "transitions use Obsidian's motion tokens");
  assert.match(rules, /--pagewise-radius-card: var\(--radius-m\)/);
  assert.match(rules, /--pagewise-radius-mark: var\(--radius-s\)/);
});

function declared(selector: string, property: string): string[] {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, prelude]) => splitList(prelude.trim()).some((part) => part.endsWith(selector)))
    .flatMap(([, , body]) => body.split(";"))
    .map((line) => line.trim())
    .filter((line) => line.startsWith(`${property}:`))
    .map((line) => line.slice(property.length + 1).trim());
}

test("the band at a page break covers only the gap, leaving both sheets' margins and the page number in view", () => {
  const band = ".pagewise-break::after";
  assert.deepEqual(declared(band, "height"), ["var(--pagewise-gap)"], "plain and patterned bands are one gap tall");
  assert.deepEqual(declared(band, "bottom"), ["var(--pagewise-margin)"], "the next sheet keeps its top margin below the band");
  assert.deepEqual([...declared(band, "top"), ...declared(band, "inset")], []);
  assert.deepEqual(
    declared(".pagewise-break[data-page]::before", "bottom"),
    ["calc(var(--pagewise-gap) + var(--pagewise-margin) * 1.5)"],
    "the number sits halfway up the margin above the band"
  );
});
