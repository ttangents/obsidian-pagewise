import families from "./families.json";

export interface RemoteFace {
  url: string;
  range: string | null;
}

export const FAMILIES: readonly string[] = families.split("|");
export const SUGGESTED: readonly string[] = ["Cardo", "Fraunces", "Crimson Text", "Cormorant Garamond"];

const FONT_FILE_HOST = "https://fonts.gstatic.com/";
const MAX_SPLIT_FILES = 12;
const FAMILY_NAME = /^[\p{L}\p{N}](?:[\p{L}\p{N} .'+-]{0,78}[\p{L}\p{N}.'+-])?$/u;

export function isFamilyName(value: unknown): value is string {
  return typeof value === "string" && FAMILY_NAME.test(value);
}

export function stylesheetUrl(family: string, weight: number | null): string {
  const name = encodeURIComponent(family).replace(/%20/g, "+");
  return `https://fonts.googleapis.com/css2?family=${name}${weight === null ? "" : `:wght@${weight}`}&display=swap`;
}

export function facesIn(css: string): RemoteFace[] {
  const faces = Array.from(css.matchAll(/(?:\/\*\s*([^*]*?)\s*\*\/\s*)?@font-face\s*\{([^}]*)\}/g)).flatMap(([, subset = "", body]) => {
    const url = /src:\s*url\(["']?([^"')]+)["']?\)/.exec(body)?.[1];
    if (!url?.startsWith(FONT_FILE_HOST)) return [];
    return [{ subset, url, range: /unicode-range:\s*([^;]+);/.exec(body)?.[1].trim() ?? null }];
  });
  const kept = faces.length > MAX_SPLIT_FILES ? faces.filter(({ subset }) => subset.startsWith("latin")) : faces;
  return kept.map(({ url, range }) => ({ url, range }));
}

export function matchingFamilies(query: string): string[] {
  const words = query.trim().toLowerCase();
  const ordered = [...SUGGESTED, ...FAMILIES.filter((name) => !SUGGESTED.includes(name))];
  if (words === "") return ordered;
  const matches = ordered.filter((name) => name.toLowerCase().includes(words));
  const first = matches.filter((name) => name.toLowerCase().startsWith(words));
  const rest = matches.filter((name) => !first.includes(name));
  const typed = query.trim();
  return matches.length === 0 && isFamilyName(typed) ? [typed] : [...first, ...rest];
}
