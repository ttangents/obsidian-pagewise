import { test } from "vitest";
import assert from "node:assert/strict";
import { FontChooser, type FontSetting } from "../src/fonts/fontChooser";
import type { DownloadResult } from "../src/fonts/fontStore";

function setup() {
  const current: Record<FontSetting, string> = { titleFont: "", headingFont: "" };
  const waiting: { family: string; finish: (result: DownloadResult) => void; cancelled: () => boolean }[] = [];
  const log: string[] = [];
  const slow = { removal: Promise.resolve() };
  const chooser = new FontChooser({
    current: () => Object.values(current),
    download: (family, cancelled) => new Promise((finish) => void waiting.push({ family, finish, cancelled })),
    remove: async (family) => {
      await slow.removal;
      log.push(`remove ${family}`);
    },
    apply: async (setting, family) => {
      log.push(`${setting}=${family}`);
      current[setting] = family;
    },
    announce: (family) => {
      log.push(`getting ${family}`);
      return () => void log.push(`got ${family}`);
    },
    explain: (family, result) => void log.push(`${family} ${result}`),
  });
  const requested = async (count: number) => {
    while (waiting.length < count) await new Promise((resolve) => setTimeout(resolve, 0));
  };
  return { chooser, current, waiting, log, slow, requested };
}

test("a chosen font is downloaded, then used, and the one it replaces is removed", async () => {
  const { chooser, current, waiting, log, requested } = setup();
  current.titleFont = "Fraunces";
  const choosing = chooser.choose("titleFont", "Cardo");
  await requested(1);
  waiting[0].finish("saved");
  await choosing;
  assert.deepEqual(log, ["getting Cardo", "got Cardo", "titleFont=Cardo", "remove Fraunces"]);
});

test("a font the other setting still uses is kept", async () => {
  const { chooser, current, log } = setup();
  Object.assign(current, { titleFont: "Cardo", headingFont: "Cardo" });
  await chooser.choose("titleFont", "");
  assert.deepEqual(log, ["titleFont="]);
});

test("a failed download is explained and changes nothing", async () => {
  const { chooser, current, waiting, log, requested } = setup();
  current.titleFont = "Fraunces";
  const choosing = chooser.choose("titleFont", "Cardo");
  await requested(1);
  waiting[0].finish("failed");
  await choosing;
  assert.deepEqual(log, ["getting Cardo", "got Cardo", "Cardo failed"]);
  assert.equal(current.titleFont, "Fraunces");
});

test("the latest choice wins, however slowly an earlier font arrives", async () => {
  const { chooser, current, waiting, log, requested } = setup();
  const slow = chooser.choose("titleFont", "Cardo");
  await chooser.choose("titleFont", "");
  await requested(1);
  waiting[0].finish("saved");
  await slow;
  assert.equal(current.titleFont, "");
  assert.ok(log.includes("remove Cardo") && !log.includes("titleFont=Cardo"));
});

test("choosing the same font for both settings at once never removes it", async () => {
  const { chooser, current, waiting, log, requested } = setup();
  const first = chooser.choose("titleFont", "Cardo");
  const second = chooser.choose("headingFont", "Cardo");
  const third = chooser.choose("titleFont", "");
  await third;
  await requested(1);
  waiting[0].finish("saved");
  await first;
  await requested(2);
  waiting[1].finish("saved");
  await second;
  assert.deepEqual(current, { titleFont: "", headingFont: "Cardo" });
  assert.ok(!log.includes("remove Cardo"));
});

test("a download that ends after Pagewise is turned off changes nothing", async () => {
  const { chooser, current, waiting, log, requested } = setup();
  const choosing = chooser.choose("titleFont", "Cardo");
  await requested(1);
  assert.equal(waiting[0].cancelled(), false);
  chooser.dispose();
  assert.equal(waiting[0].cancelled(), true);
  waiting[0].finish("saved");
  await choosing;
  assert.equal(current.titleFont, "");
  assert.deepEqual(log, ["getting Cardo", "got Cardo"]);
});

test("a newer choice cancels the download it replaces", async () => {
  const { chooser, waiting, requested } = setup();
  const first = chooser.choose("titleFont", "Cardo");
  await requested(1);
  await chooser.choose("titleFont", "");
  assert.equal(waiting[0].cancelled(), true);
  waiting[0].finish("cancelled");
  await first;
});

test("a font chosen again while its file is being removed is fetched only after the removal", async () => {
  const { chooser, current, waiting, log, slow, requested } = setup();
  current.titleFont = "Cardo";
  let removed = () => {};
  slow.removal = new Promise((resolve) => (removed = resolve));
  const clearing = chooser.choose("titleFont", "");
  await new Promise((resolve) => setTimeout(resolve, 0));
  const choosing = chooser.choose("headingFont", "Cardo");
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(waiting.length, 0);
  removed();
  await requested(1);
  assert.ok(log.includes("remove Cardo"));
  waiting[0].finish("saved");
  await Promise.all([clearing, choosing]);
  assert.equal(current.headingFont, "Cardo");
  assert.equal(log.filter((entry) => entry === "remove Cardo").length, 1);
});

test("two spellings that share a file count as one font", async () => {
  const { chooser, current, waiting, log, requested } = setup();
  current.titleFont = "Crimson Text";
  const choosing = chooser.choose("titleFont", "Crimson-Text");
  await requested(1);
  waiting[0].finish("saved");
  await choosing;
  assert.ok(!log.some((entry) => entry.startsWith("remove")));
});
