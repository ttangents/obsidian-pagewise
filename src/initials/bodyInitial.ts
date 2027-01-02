export const BODY_LINES = 3;
export const IMAGE_VAR = "--pagewise-initial";

export function imageValue(url: string | null): string {
  return url ? `url("${url}")` : "none";
}

export function bodySize(lineHeight: number, fontSize: number): number {
  return BODY_LINES * lineHeight - 0.3 * fontSize;
}
