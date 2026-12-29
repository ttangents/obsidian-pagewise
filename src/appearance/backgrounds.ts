export const PLAIN = "plain";

export const PATTERN_ATTRIBUTE = "data-pagewise-pattern";

export const MATCH_ATTRIBUTE = "data-pagewise-match";

export interface Background {
  id: string;
  label: string;
  ids: string[];
  tiles: { light: string; dark: string };
  veil: { light: number; dark: number };
  homeCardsVeil: { light: number; dark: number };
}

export const INK_SHARE = 0.6;

export function pagewiseVeil(homeCardsVeil: number): number {
  const veil = 1 - INK_SHARE * (1 - homeCardsVeil);
  return Math.round(veil * 1000) / 1000;
}

const MAX_ID = 200;
const MAX_LABEL = 120;
const MAX_BACKGROUNDS = 200;
const MAX_IDS = 8;
const IMAGE_URL = /^(?:data:image\/(?:webp|png|jpeg|gif|avif|svg\+xml);base64,[A-Za-z0-9+/=]+|app:\/\/[^\s"'()\\]+)$/;

export function readBackgrounds(raw: unknown): Background[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>([PLAIN]);
  const backgrounds: Background[] = [];
  for (const entry of raw.slice(0, MAX_BACKGROUNDS)) {
    const background = readBackground(entry);
    if (!background || seen.has(background.id)) continue;
    seen.add(background.id);
    backgrounds.push(background);
  }
  return backgrounds;
}

function readBackground(entry: unknown): Background | null {
  if (typeof entry !== "object" || entry === null) return null;
  const raw = entry as Record<string, unknown>;
  const text = (value: unknown, max: number) => (typeof value === "string" && value.trim() !== "" && value.length <= max ? value.trim() : null);
  const url = (value: unknown) => (typeof value === "string" && IMAGE_URL.test(value) ? value : null);
  const share = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1 ? value : null);
  const id = text(raw.id, MAX_ID);
  const label = text(raw.label, MAX_LABEL);
  const light = url(raw.light);
  const dark = url(raw.dark);
  const veil = typeof raw.veil === "object" && raw.veil !== null ? (raw.veil as Record<string, unknown>) : {};
  const veilLight = share(veil.light);
  const veilDark = share(veil.dark);
  if (!id || !label || !light || !dark || veilLight === null || veilDark === null) return null;
  const ids = [id];
  for (const other of Array.isArray(raw.ids) ? raw.ids.slice(0, MAX_IDS) : []) {
    const valid = text(other, MAX_ID);
    if (valid && valid !== PLAIN && !ids.includes(valid)) ids.push(valid);
  }
  return {
    id,
    label,
    ids,
    tiles: { light, dark },
    veil: { light: pagewiseVeil(veilLight), dark: pagewiseVeil(veilDark) },
    homeCardsVeil: { light: veilLight, dark: veilDark },
  };
}
