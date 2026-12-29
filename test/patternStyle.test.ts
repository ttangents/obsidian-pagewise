import { test } from "vitest";
import assert from "node:assert/strict";
import type { Background } from "../src/appearance/backgrounds";
import { MATCH_ATTRIBUTE, PATTERN_PROPERTIES, showPattern } from "../src/appearance/patternStyle";

function fakeElement() {
  const attributes = new Map<string, string>();
  const properties = new Map<string, string>();
  let writes = 0;
  return {
    el: {
      getAttribute: (name: string) => attributes.get(name) ?? null,
      setAttribute: (name: string, value: string) => void attributes.set(name, value),
      removeAttribute: (name: string) => void attributes.delete(name),
      style: {
        getPropertyValue: (name: string) => properties.get(name) ?? "",
        setProperty: (name: string, value: string) => {
          writes++;
          properties.set(name, value);
        },
        removeProperty: (name: string) => void properties.delete(name),
      },
    } as unknown as HTMLElement,
    attributes,
    properties,
    writes: () => writes,
  };
}

const scallop: Background = {
  id: "custom-l",
  label: "Scallop",
  ids: ["custom-l", "custom-d"],
  tiles: { light: "app://x/l.webp", dark: "app://x/l.webp" },
  veil: { light: 0.9, dark: 0.9 },
  homeCardsVeil: { light: 0.8, dark: 0.7 },
};

test("a repeat call for the same pattern writes nothing", () => {
  const pane = fakeElement();
  showPattern(pane.el, scallop);
  const writes = pane.writes();
  showPattern(pane.el, { ...scallop });
  assert.equal(pane.writes(), writes);
});

test("a pattern whose dark tile or veils changed is painted again, though its id and light tile did not", () => {
  const changes: [string, Background, string, string][] = [
    ["dark tile", { ...scallop, tiles: { ...scallop.tiles, dark: "app://x/d.webp" } }, PATTERN_PROPERTIES.tileDark, 'url("app://x/d.webp")'],
    ["dark veil", { ...scallop, veil: { ...scallop.veil, dark: 0.8 } }, PATTERN_PROPERTIES.veilDark, "80.0%"],
    ["light veil", { ...scallop, veil: { ...scallop.veil, light: 0.7 } }, PATTERN_PROPERTIES.veilLight, "70.0%"],
  ];
  for (const [what, next, property, value] of changes) {
    const pane = fakeElement();
    showPattern(pane.el, scallop);
    showPattern(pane.el, next);
    assert.equal(pane.properties.get(property), value, what);
  }
});

test("matching Home Cards paints its own veils and marks the element, and turning it off restores Pagewise's", () => {
  const pane = fakeElement();
  showPattern(pane.el, scallop, true);
  assert.equal(pane.properties.get(PATTERN_PROPERTIES.veilLight), "80.0%");
  assert.equal(pane.properties.get(PATTERN_PROPERTIES.veilDark), "70.0%");
  assert.ok(pane.attributes.has(MATCH_ATTRIBUTE));
  showPattern(pane.el, scallop);
  assert.equal(pane.properties.get(PATTERN_PROPERTIES.veilLight), "90.0%");
  assert.ok(!pane.attributes.has(MATCH_ATTRIBUTE));
});

test("a pattern whose two veils are equal is still marked when the match turns on", () => {
  const pane = fakeElement();
  const even = { ...scallop, homeCardsVeil: scallop.veil };
  showPattern(pane.el, even);
  showPattern(pane.el, even, true);
  assert.ok(pane.attributes.has(MATCH_ATTRIBUTE));
});

test("the plain canvas carries no match mark", () => {
  const pane = fakeElement();
  showPattern(pane.el, scallop, true);
  showPattern(pane.el, null, true);
  assert.equal(pane.attributes.size, 0);
  assert.equal(pane.properties.size, 0);
});
