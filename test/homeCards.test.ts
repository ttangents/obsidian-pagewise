import { test } from "vitest";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { EventRef } from "obsidian";
import { HOME_CARDS_EVENTS, HomeCardsBackgrounds, type HomeCardsApi, type HomeCardsBackground } from "../src/partners/homeCards";

/** Home Cards' contract as Pagewise consumes it; Home Cards' own tests pin the same literals. */
const contract = JSON.parse(readFileSync("test/contract/home-cards-api.json", "utf8")) as {
  version: number;
  events: Record<string, string>;
  methods: string[];
};

class FakeBus {
  private readonly listeners = new Map<string, Set<(...data: unknown[]) => unknown>>();
  on(name: string, callback: (...data: unknown[]) => unknown): EventRef {
    if (!this.listeners.has(name)) this.listeners.set(name, new Set());
    this.listeners.get(name)!.add(callback);
    return { name, callback } as unknown as EventRef;
  }
  trigger(name: string, ...data: unknown[]): void {
    [...(this.listeners.get(name) ?? [])].forEach((callback) => callback(...data));
  }
}

const leaves: HomeCardsBackground = {
  id: "leaves",
  label: "Leaves",
  light: "data:image/webp;base64,AAAA",
  dark: "data:image/webp;base64,BBBB",
  veil: { light: 0.9, dark: 0.9 },
};

/** A stand-in for Home Cards: announces its API when asked, and on load. */
function homeCards(bus: FakeBus, list: HomeCardsBackground[] = [leaves]) {
  const api: HomeCardsApi = Object.freeze({ version: 1 as const, backgrounds: () => list });
  let live = false;
  bus.on(HOME_CARDS_EVENTS.request, () => {
    if (live) bus.trigger(HOME_CARDS_EVENTS.ready, api);
  });
  return {
    api,
    load: () => {
      live = true;
      bus.trigger(HOME_CARDS_EVENTS.ready, api);
    },
    unload: () => {
      live = false;
      bus.trigger(HOME_CARDS_EVENTS.unload);
    },
  };
}

function pagewise(bus: FakeBus, warnings: string[] = []) {
  let changes = 0;
  const backgrounds = new HomeCardsBackgrounds(bus, () => changes++, (message) => warnings.push(message));
  backgrounds.listen();
  backgrounds.request();
  return { backgrounds, changes: () => changes };
}

test("the event names match the contract fixture", () => {
  assert.equal(contract.version, 1);
  assert.deepEqual(HOME_CARDS_EVENTS, contract.events);
  assert.deepEqual(contract.methods, ["backgrounds"]);
});

test("connects in either load order, and Home Cards leaving takes the patterns with it", () => {
  for (const order of ["home cards first", "pagewise first"]) {
    const bus = new FakeBus();
    const provider = homeCards(bus);
    if (order === "home cards first") provider.load();
    const consumer = pagewise(bus);
    if (order === "pagewise first") {
      assert.equal(consumer.backgrounds.status, "absent", order);
      provider.load();
    }
    assert.equal(consumer.backgrounds.status, "available", order);
    assert.deepEqual(consumer.backgrounds.list().map((b) => b.id), ["leaves"], order);
    assert.equal(consumer.backgrounds.find("leaves")?.label, "Leaves");
    provider.unload();
    assert.equal(consumer.backgrounds.status, "absent", order);
    assert.equal(consumer.backgrounds.find("leaves"), null, order);
    provider.load();
    assert.equal(consumer.backgrounds.status, "available", `${order}: reload`);
  }
});

test("the same API announced again changes nothing; a change event re-reads the list", () => {
  const bus = new FakeBus();
  const list = [leaves];
  const provider = homeCards(bus, list);
  provider.load();
  const consumer = pagewise(bus);
  const after = consumer.changes();
  bus.trigger(HOME_CARDS_EVENTS.ready, provider.api);
  assert.equal(consumer.changes(), after);
  list.push({ ...leaves, id: "my-photo", label: "My photo" });
  bus.trigger(HOME_CARDS_EVENTS.changed);
  assert.deepEqual(consumer.backgrounds.list().map((b) => b.id), ["leaves", "my-photo"]);
});

test("an unknown version, or a version in the wrong slot, is present but incompatible, reported once", () => {
  const bus = new FakeBus();
  const warnings: string[] = [];
  const consumer = pagewise(bus, warnings);
  for (const [why, args] of [
    ["version 3 alone", [{ version: 3, backgrounds: () => [] }]],
    ["version 2 in the first slot", [{ version: 2, backgrounds: () => [leaves] }]],
    ["version 1 in the second slot", [null, { version: 1, backgrounds: () => [leaves] }]],
    ["nothing", [null]],
  ] as [string, unknown[]][]) {
    bus.trigger(HOME_CARDS_EVENTS.ready, ...args);
    assert.equal(consumer.backgrounds.status, "incompatible", why);
    assert.deepEqual(consumer.backgrounds.list(), [], why);
  }
  assert.equal(warnings.length, 1);
});

test("a throwing Home Cards costs only the patterns", () => {
  const bus = new FakeBus();
  const warnings: string[] = [];
  const consumer = pagewise(bus, warnings);
  const failing = { version: 1, backgrounds: () => { throw new Error("boom"); } };
  assert.doesNotThrow(() => bus.trigger(HOME_CARDS_EVENTS.ready, failing));
  bus.trigger(HOME_CARDS_EVENTS.changed);
  assert.equal(consumer.backgrounds.status, "available");
  assert.deepEqual(consumer.backgrounds.list(), []);
  assert.equal(warnings.length, 1);
});

/** Version 2 as Home Cards 1.44.0 sends it: a light and dark pair as one entry that answers to both ids. */
const pairV2 = {
  id: "custom-l",
  label: "Scallop",
  light: "app://local/custom-l.webp",
  dark: "app://local/custom-d.webp",
  veil: { light: 0.8, dark: 0.6 },
  ids: ["custom-l", "custom-d"],
};
const pairV1 = [
  { id: "custom-l", label: "Scallop", light: pairV2.light, dark: pairV2.light, veil: { light: 0.8, dark: 0.8 } },
  { id: "custom-d", label: "Scallop", light: pairV2.dark, dark: pairV2.dark, veil: { light: 0.6, dark: 0.6 } },
];

test("Pagewise takes version 2 when Home Cards sends it, and version 1 from an older Home Cards", () => {
  const v1 = Object.freeze({ version: 1 as const, backgrounds: () => pairV1 });
  const v2 = Object.freeze({ version: 2 as const, backgrounds: () => [pairV2] });
  const bus = new FakeBus();
  const consumer = pagewise(bus);
  bus.trigger(HOME_CARDS_EVENTS.ready, v1, v2);
  assert.equal(consumer.backgrounds.status, "available");
  assert.deepEqual(consumer.backgrounds.list().map((b) => [b.id, b.tiles.light, b.tiles.dark]), [["custom-l", pairV2.light, pairV2.dark]]);
  const after = consumer.changes();
  bus.trigger(HOME_CARDS_EVENTS.ready, v1, v2);
  assert.equal(consumer.changes(), after, "the same version 2 again changes nothing");

  const older = new FakeBus();
  const fallback = pagewise(older);
  older.trigger(HOME_CARDS_EVENTS.ready, v1);
  assert.equal(fallback.backgrounds.status, "available");
  assert.deepEqual(fallback.backgrounds.list().map((b) => b.id), ["custom-l", "custom-d"]);

  const broken = new FakeBus();
  const tolerant = pagewise(broken);
  broken.trigger(HOME_CARDS_EVENTS.ready, v1, { version: 2 });
  assert.deepEqual(tolerant.backgrounds.list().map((b) => b.id), ["custom-l", "custom-d"], "an unusable version 2 falls back to version 1");
});

test("a stored dark picture's id finds its pair under version 2", () => {
  const bus = new FakeBus();
  const consumer = pagewise(bus);
  bus.trigger(HOME_CARDS_EVENTS.ready, { version: 1, backgrounds: () => pairV1 }, { version: 2, backgrounds: () => [pairV2] });
  assert.equal(consumer.backgrounds.find("custom-d")?.id, "custom-l");
  assert.equal(consumer.backgrounds.find("custom-l")?.id, "custom-l");
  assert.equal(consumer.backgrounds.find("custom-gone"), null);
});

test("a version 2 list that fails falls back to version 1, and a valid empty one does not", () => {
  const v1 = { version: 1 as const, backgrounds: () => pairV1 };
  for (const [why, backgrounds] of [
    ["throws", () => { throw new Error("boom"); }],
    ["returns no list", () => ({ length: 1 })],
  ] as [string, () => unknown][]) {
    const bus = new FakeBus();
    const consumer = pagewise(bus);
    bus.trigger(HOME_CARDS_EVENTS.ready, v1, { version: 2, backgrounds });
    assert.equal(consumer.backgrounds.status, "available", why);
    assert.deepEqual(consumer.backgrounds.list().map((b) => b.id), ["custom-l", "custom-d"], why);
  }
  const bus = new FakeBus();
  const consumer = pagewise(bus);
  bus.trigger(HOME_CARDS_EVENTS.ready, v1, { version: 2, backgrounds: () => [] });
  assert.deepEqual(consumer.backgrounds.list(), [], "an empty version 2 list is Home Cards' answer");
});

test("the palette marks, and the page paints, the pair a stored dark id belongs to", () => {
  const bus = new FakeBus();
  const consumer = pagewise(bus);
  bus.trigger(HOME_CARDS_EVENTS.ready, { version: 1, backgrounds: () => pairV1 }, { version: 2, backgrounds: () => [pairV2] });
  const { backgrounds } = consumer;
  assert.equal(backgrounds.selected("custom-d"), "custom-l", "the palette marks the pair's swatch");
  assert.equal(backgrounds.find("custom-d")?.tiles.dark, pairV2.dark, "the page paints the pair, dark picture included");
  assert.equal(backgrounds.selected("custom-gone"), "custom-gone", "an unknown choice is left as stored");
  const after = consumer.changes();
  bus.trigger(HOME_CARDS_EVENTS.changed);
  assert.equal(consumer.changes(), after + 1, "a change from Home Cards reaches the canvas and the bars");
});

test("a re-announced version 2 without version 1 drops the old fallback", () => {
  const bus = new FakeBus();
  const consumer = pagewise(bus);
  const failing = { version: 2 as const, backgrounds: () => { throw new Error("boom"); } };
  bus.trigger(HOME_CARDS_EVENTS.ready, { version: 1, backgrounds: () => pairV1 }, failing);
  assert.equal(consumer.backgrounds.list().length, 2, "version 1 stands in at first");
  bus.trigger(HOME_CARDS_EVENTS.ready, null, failing);
  bus.trigger(HOME_CARDS_EVENTS.changed);
  assert.deepEqual(consumer.backgrounds.list(), [], "the withdrawn version 1 is not read again");
});
