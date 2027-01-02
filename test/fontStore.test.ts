import { test } from "vitest";
import assert from "node:assert/strict";
import { FontStore, type FontFiles, type FontResponse } from "../src/fonts/fontStore";

const bytes = (...head: number[]) => Uint8Array.from([...head, ...Array.from({ length: 60 }, (_, i) => i)]).buffer;
const TRUETYPE = bytes(0, 1, 0, 0);
const FILE = "https://fonts.gstatic.com/s/cardo/v1/cardo.ttf";
const sheet = (url = FILE) => ({ status: 200, text: `@font-face { font-family: 'Cardo'; src: url(${url}) format('truetype'); }`, arrayBuffer: new ArrayBuffer(0) });
const file = (arrayBuffer = TRUETYPE) => ({ status: 200, text: "", arrayBuffer });

function setup(answer: (url: string) => FontResponse | Error) {
  const disk = new Map<string, string>();
  const reads: string[] = [];
  const made: string[] = [];
  const sizes = new Map<string, number>();
  const asked: string[] = [];
  const files: FontFiles = {
    exists: async (path) => disk.has(path) || [...disk.keys()].some((key) => key.startsWith(`${path}/`)),
    mkdir: async () => void made.push("folder"),
    read: async (path) => {
      reads.push(path);
      return disk.get(path) ?? assert.fail(`no ${path}`);
    },
    write: async (path, text) => void disk.set(path, text),
    remove: async (path) => void disk.delete(path),
    size: async (path) => sizes.get(path) ?? disk.get(path)?.length ?? 0,
  };
  const request = async (url: string) => {
    asked.push(url);
    const response = answer(url);
    if (response instanceof Error) throw response;
    return response;
  };
  const codec = { encode: (data: ArrayBuffer) => Buffer.from(data).toString("base64"), decode: (text: string) => Uint8Array.from(Buffer.from(text, "base64")).buffer };
  return { store: new FontStore(files, "plugins/pagewise/fonts", request, codec), disk, asked, sizes, reads, made };
}

test("a font is fetched once, saved, and read back without the network", async () => {
  const { store, asked } = setup((url) => (url === FILE ? file() : sheet()));
  assert.equal(await store.download("Cardo"), "saved");
  assert.deepEqual(asked, ["https://fonts.googleapis.com/css2?family=Cardo:wght@700&display=swap", FILE]);
  const faces = await store.load("Cardo");
  assert.equal(faces?.length, 1);
  assert.deepEqual(new Uint8Array(faces![0].data), new Uint8Array(TRUETYPE));
  assert.equal(await store.download("Cardo"), "saved");
  assert.equal(asked.length, 2);
});

test("reading a font that was never saved asks nobody", async () => {
  const { store, asked } = setup(() => assert.fail("no request expected"));
  assert.equal(await store.load("Cardo"), null);
  assert.deepEqual(asked, []);
});

test("a family without a bold is fetched in its own weight", async () => {
  const { store, asked } = setup((url) => (url === FILE ? file() : url.includes("wght") ? { ...sheet(), status: 400 } : sheet()));
  assert.equal(await store.download("Rosarivo"), "saved");
  assert.equal(asked[1], "https://fonts.googleapis.com/css2?family=Rosarivo&display=swap");
});

test("an unknown family and a failed connection are told apart, and neither leaves a file", async () => {
  const unknown = setup(() => ({ ...sheet(), status: 400 }));
  assert.equal(await unknown.store.download("Nopefont"), "unknown");
  const offline = setup(() => new Error("offline"));
  assert.equal(await offline.store.download("Cardo"), "failed");
  const broken = setup((url) => (url === FILE ? { ...file(), status: 503 } : sheet()));
  assert.equal(await broken.store.download("Cardo"), "failed");
  const busy = setup(() => ({ ...sheet(), status: 503 }));
  assert.equal(await busy.store.download("Cardo"), "failed");
  for (const { disk } of [unknown, offline, broken, busy]) assert.equal(disk.size, 0);
});

test("something that is not a font, or is far too big, is not saved", async () => {
  const page = setup((url) => (url === FILE ? file(bytes(60, 104, 116, 109)) : sheet()));
  assert.equal(await page.store.download("Cardo"), "failed");
  const huge = new Uint8Array(31 * 1024 * 1024);
  huge.set([0, 1, 0, 0]);
  const big = setup((url) => (url === FILE ? file(huge.buffer) : sheet()));
  assert.equal(await big.store.download("Cardo"), "failed");
  assert.equal(page.disk.size + big.disk.size, 0);
});

test("a name that is not a family name is never sent", async () => {
  const { store, asked } = setup(() => sheet());
  assert.equal(await store.download("Cardo&text=secret"), "unknown");
  assert.deepEqual(asked, []);
});

test("a damaged saved file counts as missing and is fetched again", async () => {
  const { store, disk, asked } = setup((url) => (url === FILE ? file() : sheet()));
  await store.download("Cardo");
  const [path] = disk.keys();
  for (const text of ["", "{", "{}", '{"family":"Cardo","faces":[{"range":null,"data":"AAAA"}]}']) {
    disk.set(path, text);
    assert.equal(await store.load("Cardo"), null, text);
  }
  asked.length = 0;
  assert.equal(await store.download("Cardo"), "saved");
  assert.equal(asked.length, 2);
});

test("removing a font deletes its own file and nothing else", async () => {
  const { store, disk } = setup((url) => (url === FILE ? file() : sheet()));
  await store.download("Cardo");
  await store.download("Crimson Text");
  disk.set("plugins/pagewise/fonts/catalog.json", "{}");
  await store.remove("Cardo");
  await store.remove("../../data");
  await store.remove("Never Saved");
  assert.deepEqual([...disk.keys()], ["plugins/pagewise/fonts/crimson_text.json", "plugins/pagewise/fonts/catalog.json"]);
});

test("a saved file far larger than any font is not read", async () => {
  const { store, disk, sizes, reads } = setup((url) => (url === FILE ? file() : sheet()));
  await store.download("Cardo");
  const [path] = disk.keys();
  sizes.set(path, 50 * 1024 * 1024);
  reads.length = 0;
  assert.equal(await store.load("Cardo"), null);
  assert.deepEqual(reads, []);
});

test("a cancelled download asks for nothing more and saves nothing", async () => {
  let cancelled = false;
  const { store, disk, asked } = setup((url) => {
    cancelled = true;
    return url === FILE ? file() : sheet();
  });
  assert.equal(await store.download("Cardo", () => cancelled), "cancelled");
  assert.equal(asked.length, 1);
  assert.equal(disk.size, 0);
});

test("another spelling of a saved font is not taken for it", async () => {
  const { store } = setup((url) => (url === FILE ? file() : url.includes("Crimson-Text") ? { ...sheet(), status: 400 } : sheet()));
  await store.download("Crimson Text");
  assert.equal(await store.download("Crimson-Text"), "unknown");
  assert.ok(await store.load("Crimson Text"));
});

test("a download cancelled just before it is saved writes no folder and no file", async () => {
  let cancelled = false;
  const { store, disk, made } = setup((url) => (url === FILE ? file() : sheet()));
  let checks = 0;
  assert.equal(await store.download("Cardo", () => (cancelled = ++checks > 4)), "cancelled");
  assert.ok(cancelled);
  assert.equal(disk.size + made.length, 0);
});

test("two font names that differ only in punctuation are saved apart", async () => {
  const { store } = setup((url) => (url === FILE ? file() : sheet()));
  await store.download("Crimson Text");
  await store.download("Crimson-Text");
  assert.ok((await store.load("Crimson Text")) && (await store.load("Crimson-Text")));
});
