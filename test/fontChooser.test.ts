import { test } from "vitest";
import assert from "node:assert/strict";
import { FontChooser, type FontSetting } from "../src/fonts/fontChooser";
import type { DownloadResult } from "../src/fonts/fontStore";

function setup() {
  const current: Record<FontSetting, string> = { titleFont: "", headingFont: "" };
  const waiting: { family: string; finish: (result: DownloadResult) => void }[] = [];
  const log: string[] = [];
  const chooser = new FontChooser({
    current: () => Object.values(current),
    download: (family) => new Promise((finish) => void waiting.push({ family, finish })),
    remove: async (family) => void log.push(`remove ${family}`),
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
  return { chooser, current, waiting, log };
}

test("a chosen font is downloaded, then used, and the one it replaces is removed", async () => {
  const { chooser, current, waiting, log } = setup();
  current.titleFont = "Fraunces";
  const choosing = chooser.choose("titleFont", "Cardo");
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
  const { chooser, current, waiting, log } = setup();
  current.titleFont = "Fraunces";
  const choosing = chooser.choose("titleFont", "Cardo");
  waiting[0].finish("failed");
  await choosing;
  assert.deepEqual(log, ["getting Cardo", "got Cardo", "Cardo failed"]);
  assert.equal(current.titleFont, "Fraunces");
});

test("the latest choice wins, however slowly an earlier font arrives", async () => {
  const { chooser, current, waiting, log } = setup();
  const slow = chooser.choose("titleFont", "Cardo");
  await chooser.choose("titleFont", "");
  waiting[0].finish("saved");
  await slow;
  assert.equal(current.titleFont, "");
  assert.ok(log.includes("remove Cardo") && !log.includes("titleFont=Cardo"));
});

test("choosing the same font for both settings at once never removes it", async () => {
  const { chooser, current, waiting, log } = setup();
  const first = chooser.choose("titleFont", "Cardo");
  const second = chooser.choose("headingFont", "Cardo");
  const third = chooser.choose("titleFont", "");
  await third;
  waiting[0].finish("saved");
  await first;
  waiting[1].finish("saved");
  await second;
  assert.deepEqual(current, { titleFont: "", headingFont: "Cardo" });
  assert.ok(!log.includes("remove Cardo"));
});

test("a download that ends after Pagewise is turned off changes nothing", async () => {
  const { chooser, current, waiting, log } = setup();
  const choosing = chooser.choose("titleFont", "Cardo");
  chooser.dispose();
  waiting[0].finish("saved");
  await choosing;
  assert.equal(current.titleFont, "");
  assert.deepEqual(log, ["getting Cardo", "got Cardo"]);
});
