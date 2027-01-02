import esbuild from "esbuild";
import process from "process";
import { readFileSync } from "node:fs";

const prod = process.argv[2] === "production";

const notices = ["LICENSE", "OFL.txt"].map((name) => readFileSync(`vendor/initialis/${name}`, "utf8").trim());
const banner = `/*\nPagewise includes parts of Initialis (https://github.com/azlen/initialis):\n\n${notices[0]}\n\nIts letter shapes come from Rosarivo:\n\n${notices[1]}\n*/`;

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
  banner: { js: banner },
});

if (prod) {
  await context.rebuild();
  process.exit(0);
} else {
  await context.watch();
}
