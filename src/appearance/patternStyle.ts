import { MATCH_ATTRIBUTE, PATTERN_ATTRIBUTE, type Background } from "./backgrounds";

export { MATCH_ATTRIBUTE };

export const PATTERN_PROPERTIES = {
  tileLight: "--pagewise-pattern-light",
  tileDark: "--pagewise-pattern-dark",
  veilLight: "--pagewise-veil-light",
  veilDark: "--pagewise-veil-dark",
} as const;

export function showPattern(el: HTMLElement, background: Background | null, matchHomeCards = false): void {
  if (!background) {
    el.removeAttribute(PATTERN_ATTRIBUTE);
    el.removeAttribute(MATCH_ATTRIBUTE);
    Object.values(PATTERN_PROPERTIES).forEach((name) => el.style.removeProperty(name));
    return;
  }
  const veil = matchHomeCards ? background.homeCardsVeil : background.veil;
  const values: [string, string][] = [
    [PATTERN_PROPERTIES.tileLight, `url("${background.tiles.light}")`],
    [PATTERN_PROPERTIES.tileDark, `url("${background.tiles.dark}")`],
    [PATTERN_PROPERTIES.veilLight, percent(veil.light)],
    [PATTERN_PROPERTIES.veilDark, percent(veil.dark)],
  ];
  if (matchHomeCards) el.setAttribute(MATCH_ATTRIBUTE, "");
  else el.removeAttribute(MATCH_ATTRIBUTE);
  const same = values.every(([name, value]) => el.style.getPropertyValue(name) === value);
  if (el.getAttribute(PATTERN_ATTRIBUTE) === background.id && same) return;
  el.setAttribute(PATTERN_ATTRIBUTE, background.id);
  values.forEach(([name, value]) => el.style.setProperty(name, value));
}

function percent(share: number): string {
  return `${(share * 100).toFixed(1)}%`;
}
