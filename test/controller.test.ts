import { afterEach, beforeEach, test, vi } from "vitest";
import assert from "node:assert/strict";
import type { App } from "obsidian";
import { MAX_LAYOUT_BLOCKS } from "../src/pagination/paginator";
import { DEFAULT_SETTINGS } from "../src/settings";
import { FakeElement, FakeSheet } from "./fakeSheet";

const { FakeMarkdownView } = vi.hoisted(() => ({ FakeMarkdownView: class {} }));

vi.mock("obsidian", () => ({
  MarkdownView: FakeMarkdownView,
  Notice: class {},
  debounce: (run: () => void) => Object.assign(run, { cancel: () => undefined }),
}));

import { PaginationController } from "../src/pagination/controller";

let observers: { targets: Set<object>; callback: (entries: unknown[]) => void }[] = [];

beforeEach(() => {
  observers = [];
  Object.assign(globalThis, {
    HTMLElement: FakeElement,
    ResizeObserver: class {
      readonly targets = new Set<object>();
      constructor(readonly callback: (entries: unknown[]) => void) {
        observers.push(this);
      }
      observe = (target: object) => void this.targets.add(target);
      unobserve = (target: object) => void this.targets.delete(target);
      disconnect = () => this.targets.clear();
    },
  });
});

afterEach(() => {
  Reflect.deleteProperty(globalThis, "ResizeObserver");
  Reflect.deleteProperty(globalThis, "HTMLElement");
});

const watched = () => observers.reduce((sum, observer) => sum + observer.targets.size, 0);

function pane(mode: "source" | "preview", shown = true) {
  const sheet = Object.assign(new FakeSheet(Array.from({ length: 12 }, () => ({ height: 300, marginTop: 16, marginBottom: 16 }))), {
    ownerDocument: { defaultView: null },
  });
  const classes = new Set<string>();
  const state = { mode, shown, connected: true };
  const view = Object.assign(new FakeMarkdownView(), {
    file: { path: "Note.md" },
    getMode: () => state.mode,
    previewMode: { containerEl: { querySelector: () => sheet } },
    containerEl: {
      get isConnected() {
        return state.connected;
      },
      isShown: () => state.shown,
      classList: {
        add: (...names: string[]) => names.forEach((name) => classes.add(name)),
        remove: (...names: string[]) => names.forEach((name) => classes.delete(name)),
        toggle: (name: string, on: boolean) => void (on ? classes.add(name) : classes.delete(name)),
      },
      style: { setProperty: () => undefined, removeProperty: () => undefined },
    },
  });
  return { view, sheet, state, classes };
}

function controllerFor(views: object[], sections = 12, log: string[] = []) {
  const app = {
    workspace: { getLeavesOfType: () => views.map((view) => ({ view })) },
    metadataCache: { getFileCache: () => ({ sections: Array.from({ length: sections }) }) },
  } as unknown as App;
  const properties = { collapse: () => false, forget: () => undefined, restore: () => undefined };
  const initials = { sync: (_: unknown, placement: string) => void log.push(placement), clear: () => void log.push("clear"), dispose: () => void log.push("dispose") };
  const controller = new PaginationController(app, { ...DEFAULT_SETTINGS, scope: "global", globalEnabled: true }, properties, initials);
  controller.reconcile();
  return controller;
}

test("a visible Reading view is laid out and watched", () => {
  const reading = pane("preview");
  controllerFor([reading.view]);
  assert.ok(reading.sheet.spacers().length > 1);
  assert.equal(watched(), 13, "the sheet and its twelve blocks");
});

test("Live Preview keeps the sheet styling and costs no layout or watching", () => {
  const editing = pane("source");
  const controller = controllerFor([editing.view]);
  controller.requestLayout();
  assert.ok(editing.classes.has("pagewise-active"));
  assert.deepEqual(editing.sheet.log, []);
  assert.equal(observers.length, 0);
});

test("a hidden tab costs no layout or watching until it shows", () => {
  const hidden = pane("preview", false);
  const controller = controllerFor([hidden.view]);
  controller.requestLayout();
  assert.deepEqual(hidden.sheet.log, []);
  assert.equal(observers.length, 0);
  hidden.state.shown = true;
  controller.requestLayout();
  assert.ok(hidden.sheet.spacers().length > 1);
  assert.equal(watched(), 13);
});

test("a pane that leaves Reading view or is hidden stops being watched, and keeps its page breaks for its return", () => {
  for (const leave of [(p: ReturnType<typeof pane>) => (p.state.mode = "source"), (p: ReturnType<typeof pane>) => (p.state.shown = false)]) {
    observers = [];
    const reading = pane("preview");
    const controller = controllerFor([reading.view]);
    const spacers = reading.sheet.spacers();
    leave(reading);
    reading.sheet.log.length = 0;
    controller.requestLayout();
    assert.equal(watched(), 0);
    assert.deepEqual(reading.sheet.log, []);
    assert.deepEqual(reading.sheet.spacers(), spacers);
  }
});

test("a note past the block ceiling keeps its sheet, without page breaks or watching", () => {
  const large = pane("preview");
  controllerFor([large.view], MAX_LAYOUT_BLOCKS + 1);
  assert.ok(large.classes.has("pagewise-active"));
  assert.deepEqual(large.sheet.spacers(), []);
  assert.equal(watched(), 0);
});

test("initials are placed in visible panes only, and cleared with the note, the pagination and the plugin", () => {
  const log: string[] = [];
  const shown = pane("preview");
  const controller = controllerFor([shown.view, pane("preview", false).view], 12, log);
  assert.ok(log.length > 0 && log.every((entry) => entry === "off"));
  const placed = log.length;
  controller.requestLayout();
  assert.equal(log.length, placed + 1, "one visible pane, one placement");
  log.length = 0;
  Object.assign(shown.view, { file: { path: "Other.md" } });
  controller.reconcile();
  assert.deepEqual(log, ["clear", "off"]);
  log.length = 0;
  controller.dispose();
  assert.deepEqual(log, ["clear", "clear", "dispose"]);
});
