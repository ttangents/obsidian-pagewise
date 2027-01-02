import esbuild from "esbuild";
import process from "process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const prod = process.argv[2] === "production";

const notices = ["LICENSE", "OFL.txt"].map((name) => readFileSync(`vendor/initialis/${name}`, "utf8").trim());
const banner = `/*\nPagewise includes parts of Initialis (https://github.com/azlen/initialis):\n\n${notices[0]}\n\nIts letter shapes come from Rosarivo:\n\n${notices[1]}\n*/`;

const oneCopyOfEachFile = {
  name: "one-copy-of-each-file",
  setup: (build) => build.onResolve({ filter: /\?v=/ }, ({ path, resolveDir }) => ({ path: resolve(resolveDir, path.split("?")[0]) })),
};

const context = await esbuild.context({
  entryPoints: ["src/main.ts"],
  bundle: true,
  external: ["obsidian", "electron", "@codemirror/state", "@codemirror/view"],
  format: "cjs",
  target: "es2021",
  logLevel: "info",
  sourcemap: prod ? false : "inline",
  treeShaking: true,
  outfile: "main.js",
  plugins: [oneCopyOfEachFile],
  banner: { js: banner },
});

if (prod) {
  await context.rebuild();
  process.exit(0);
} else {
  await context.watch();
}
