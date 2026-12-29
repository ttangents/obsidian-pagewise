import { beforeAll, test } from "vitest";
import assert from "node:assert/strict";
import { MAX_LAYOUT_BLOCKS, Paginator, UNBROKEN_CLASS } from "../src/pagination/paginator";
import { FakeElement, FakeSheet, type FakeBlock } from "./fakeSheet";

const metrics = { pageWidthPx: 794, pageHeightPx: 1200, marginPx: 100, gapPx: 24, contentHeightPx: 1000 };

beforeAll(() => {
  Object.assign(globalThis, { HTMLElement: FakeElement });
});

const paragraphs = (count: number): FakeBlock[] => Array.from({ length: count }, (_, i) => ({ height: 200 + (i % 3) * 40, marginTop: 16, marginBottom: 16 }));

function laidOut(blocks: FakeBlock[]) {
  const sheet = new FakeSheet(blocks);
  const paginator = new Paginator(sheet.asElement());
  paginator.apply(metrics);
  return { sheet, paginator };
}

function geometryPasses(log: readonly string[]): number {
  return log.filter((entry, i) => entry === "read" && log[i - 1] !== "read").length;
}

test("a first layout reads geometry once, before it writes any spacer", () => {
  const { sheet } = laidOut(paragraphs(12));
  assert.ok(sheet.spacers().length > 2, "the note spans several pages");
  assert.equal(geometryPasses(sheet.log), 1);
  assert.equal(sheet.log.filter((entry) => entry === "read").length, 13, "the sheet and each block, once");
});

test("a layout after a block grew reads geometry once, with the old spacers still in place", () => {
  const { sheet, paginator } = laidOut(paragraphs(12));
  const spacers = sheet.spacers().length;
  sheet.children[1].block.height += 300;
  sheet.log.length = 0;
  paginator.apply(metrics);
  assert.equal(geometryPasses(sheet.log), 1);
  assert.equal(sheet.log[0], "read");
  assert.equal(sheet.log.filter((entry) => entry === "read").length, 13 + spacers, "the sheet, each block and each spacer, once");
});

test("a re-layout places the same spacers a fresh layout would, whatever margins the old spacers kept apart", () => {
  const margins = [
    { marginTop: 16, marginBottom: 16 },
    { marginTop: 40, marginBottom: 8 },
    { marginTop: 0, marginBottom: 24 },
  ];
  const blocks = () => Array.from({ length: 20 }, (_, i): FakeBlock => ({ height: 180 + (i % 4) * 35, ...margins[i % 3] }));
  const { sheet, paginator } = laidOut(blocks());
  const grown = blocks();
  grown[2].height += 260;
  sheet.children[2].block.height += 260;
  paginator.apply(metrics);
  assert.deepEqual(sheet.spacers(), laidOut(grown).sheet.spacers());
});

test("a repeat layout of an unchanged sheet writes nothing", () => {
  const { sheet, paginator } = laidOut(paragraphs(12));
  sheet.log.length = 0;
  paginator.apply(metrics);
  assert.ok(!sheet.log.includes("write"));
});

test("a note past the block ceiling keeps its sheet and takes no spacers, reads or repeated writes", () => {
  const { sheet, paginator } = laidOut(paragraphs(12));
  assert.ok(!sheet.classes.has(UNBROKEN_CLASS));
  sheet.log.length = 0;
  paginator.apply(metrics, MAX_LAYOUT_BLOCKS + 1);
  assert.deepEqual(sheet.spacers(), []);
  assert.ok(sheet.classes.has(UNBROKEN_CLASS), "the stylesheet gives the unbroken sheet its bottom margin");
  assert.ok(!sheet.log.includes("read"));
  sheet.log.length = 0;
  paginator.apply(metrics, MAX_LAYOUT_BLOCKS + 1);
  assert.deepEqual(sheet.log, []);
});

test("a sheet holding more blocks than the ceiling is left unbroken even when the note's size is unknown", () => {
  const { sheet } = laidOut(paragraphs(MAX_LAYOUT_BLOCKS + 1));
  assert.deepEqual(sheet.spacers(), []);
  assert.ok(!sheet.log.includes("read"));
});

test("a note at the ceiling is still paginated, and one that shrinks back under it is again", () => {
  const { sheet, paginator } = laidOut(paragraphs(12));
  const spacers = sheet.spacers();
  paginator.apply(metrics, MAX_LAYOUT_BLOCKS + 1);
  paginator.apply(metrics, MAX_LAYOUT_BLOCKS);
  assert.deepEqual(sheet.spacers(), spacers);
  assert.ok(!sheet.classes.has(UNBROKEN_CLASS));
});

test("clearing takes the spacers and the unbroken mark off the sheet", () => {
  const { sheet, paginator } = laidOut(paragraphs(12));
  paginator.clear();
  assert.deepEqual(sheet.spacers(), []);
  paginator.apply(metrics, MAX_LAYOUT_BLOCKS + 1);
  paginator.clear();
  assert.ok(!sheet.classes.has(UNBROKEN_CLASS));
});
