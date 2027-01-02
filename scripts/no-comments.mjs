import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const DIRECTIVES = [
  /^\/\/ @ts-(expect-error|ignore)$/,
  /^\/\/ eslint-(disable|enable)(-next-line|-line)?( [\w@/-]+(, [\w@/-]+)*)?$/,
  /^\/\* eslint-(disable|enable)( [\w@/-]+(, [\w@/-]+)*)? \*\/$/,
];

function scriptComments(file, text) {
  const kind = /\.m?js$/.test(file) ? ts.ScriptKind.JS : ts.ScriptKind.TS;
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);
  const found = new Map();
  const add = (ranges) => {
    for (const range of ranges ?? []) found.set(range.pos, range);
  };
  const visit = (node) => {
    add(ts.getLeadingCommentRanges(text, node.pos));
    add(ts.getTrailingCommentRanges(text, node.end));
    for (const child of node.getChildren(source)) visit(child);
  };
  visit(source);
  return [...found.values()]
    .filter((range) => !DIRECTIVES.some((d) => d.test(text.slice(range.pos, range.end).trimEnd())))
    .map((range) => range.pos);
}

const STYLE_SETTINGS_FILE = "styles/00-style-settings.css";
const LICENSED_FILE = "api/pagewise-api.ts";

function isKept(file, text, position) {
  if (position !== 0) return false;
  if (file === STYLE_SETTINGS_FILE) return text.startsWith("/* @settings\n");
  return file === LICENSED_FILE && /^\/\*\*\n \* License: [^]*?MIT-0[^]*?\n \* Copyright [^]*?\*\/\n/.test(text);
}

function styleComments(text) {
  const found = [];
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"' || ch === "'") {
      for (i++; i < text.length && text[i] !== ch; i++) if (text[i] === "\\") i++;
    } else if (ch === "/" && text[i + 1] === "*") {
      found.push(i);
      i = text.indexOf("*/", i + 2) + 1 || text.length;
    }
  }
  return found;
}

function shellComments(text) {
  const found = [];
  let quote = null;
  let lineStart = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "\n") {
      lineStart = i + 1;
      continue;
    }
    if (quote) {
      if (ch === "\\" && quote === '"') i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === "\\") {
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === "#" && (i === lineStart || /\s/.test(text[i - 1]))) {
      if (!(i === 0 && text[1] === "!")) found.push(i);
      const end = text.indexOf("\n", i);
      i = (end === -1 ? text.length : end) - 1;
    }
  }
  return found;
}

function yamlComments(text) {
  const found = [];
  let offset = 0;
  for (const line of text.split("\n")) {
    let depth = 0;
    let quote = null;
    let valueStart = true;
    let closed = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      const next = line[i + 1] ?? " ";
      if (quote) {
        if (quote === "'" && ch === "'" && next === "'") i++;
        else if (quote === '"' && ch === "\\") i++;
        else if (ch === quote) {
          quote = null;
          valueStart = false;
          closed = true;
        }
        continue;
      }
      if (ch === "#" && (i === 0 || /\s/.test(line[i - 1]))) {
        found.push(offset + i);
        break;
      }
      if (/\s/.test(ch)) continue;
      const adjacent = closed && depth > 0 && ch === ":";
      closed = false;
      if (adjacent) valueStart = true;
      else if (valueStart && (ch === '"' || ch === "'")) quote = ch;
      else if (valueStart && (ch === "[" || ch === "{")) depth++;
      else if (valueStart && ch === "-" && /\s/.test(next)) continue;
      else if (ch === ":" && /\s/.test(next)) valueStart = true;
      else if (depth > 0 && ch === ",") valueStart = true;
      else if (depth > 0 && (ch === "]" || ch === "}")) {
        depth--;
        valueStart = false;
        closed = true;
      } else valueStart = false;
    }
    offset += line.length + 1;
  }
  return found;
}

export function commentLines(file, text) {
  const positions = /\.css$/.test(file)
    ? styleComments(text)
    : /\.sh$/.test(file)
      ? shellComments(text)
      : /\.ya?ml$/.test(file)
        ? yamlComments(text)
        : scriptComments(file, text);
  const lines = positions.filter((position) => !isKept(file, text, position)).map((position) => text.slice(0, position).split("\n").length);
  return [...new Set(lines)].sort((a, b) => a - b);
}

function main() {
  const files = execFileSync("git", ["ls-files", "*.ts", "*.mts", "*.mjs", "*.css", "*.sh", "*.yml", "*.yaml"], { encoding: "utf8" })
    .split("\n")
    .filter((file) => file && !file.startsWith("vendor/"));
  const problems = [];
  for (const file of files) {
    for (const line of commentLines(file, readFileSync(file, "utf8"))) problems.push(`${file}:${line}`);
  }
  if (problems.length) {
    console.log("comments belong in the Vibes notes:");
    console.log(problems.join("\n"));
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
