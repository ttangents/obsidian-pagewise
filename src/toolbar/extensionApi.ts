import type { Editor, MarkdownView, Menu, TFile } from "obsidian";

export interface PagewiseToolbarContext {
  view: MarkdownView;
  file: TFile | null;
  editor: Editor;
  mode: "source" | "preview";
}

export interface PagewiseToolbarBadge {
  kind: "progress" | "dot";
  value?: number;
  label?: string;
}

export interface PagewiseToolbarItem {
  id: string;
  label: string;
  icon: string;
  onClick?: (context: PagewiseToolbarContext) => void | Promise<void>;
  menu?: (menu: Menu, context: PagewiseToolbarContext) => void;
  isActive?: (context: PagewiseToolbarContext) => boolean;
  isVisible?: (context: PagewiseToolbarContext) => boolean;
  readingView?: boolean;
  badge?: (context: PagewiseToolbarContext) => PagewiseToolbarBadge | null;
}

export interface PagewiseApi {
  readonly version: 1;
  registerToolbarItem(item: PagewiseToolbarItem): () => void;
  refreshToolbar(): void;
}

export const READY_EVENT = "pagewise:ready";

export const REQUEST_EVENT = "pagewise:request";

export const UNLOAD_EVENT = "pagewise:unload";

const MAX_ID = 200;
const MAX_LABEL = 120;

export type Validation = { item: PagewiseToolbarItem } | { error: string };

export function validateToolbarItem(input: unknown): Validation {
  if (typeof input !== "object" || input === null) return { error: "the item must be an object" };
  const raw = input as Record<string, unknown>;
  const text = (key: string, max: number): string | null => {
    const value = raw[key];
    return typeof value === "string" && value.trim() !== "" && value.length <= max ? value.trim() : null;
  };
  const id = text("id", MAX_ID);
  if (!id) return { error: `"id" must be a non-empty string of at most ${MAX_ID} characters` };
  const label = text("label", MAX_LABEL);
  if (!label) return { error: `"label" must be a non-empty string of at most ${MAX_LABEL} characters` };
  const icon = text("icon", MAX_ID);
  if (!icon) return { error: `"icon" must be a Lucide icon name` };
  const fn = (key: string) => (typeof raw[key] === "function" ? raw[key] : undefined);
  for (const key of ["onClick", "menu", "isActive", "isVisible", "badge"]) {
    if (raw[key] !== undefined && !fn(key)) return { error: `"${key}" must be a function` };
  }
  const onClick = fn("onClick") as PagewiseToolbarItem["onClick"];
  const menu = fn("menu") as PagewiseToolbarItem["menu"];
  if (!onClick === !menu) return { error: 'exactly one of "onClick" and "menu" is required' };
  const isActive = fn("isActive") as PagewiseToolbarItem["isActive"];
  if (isActive && menu) return { error: '"isActive" works with "onClick" only' };
  if (raw.readingView !== undefined && typeof raw.readingView !== "boolean") {
    return { error: '"readingView" must be true or false' };
  }
  return {
    item: {
      id,
      label,
      icon,
      onClick,
      menu,
      isActive,
      isVisible: fn("isVisible") as PagewiseToolbarItem["isVisible"],
      readingView: raw.readingView === true,
      badge: fn("badge") as PagewiseToolbarItem["badge"],
    },
  };
}

export function normalizeBadge(input: unknown): PagewiseToolbarBadge | null {
  if (typeof input !== "object" || input === null) return null;
  const raw = input as Record<string, unknown>;
  if (raw.kind !== "progress" && raw.kind !== "dot") return null;
  const badge: PagewiseToolbarBadge = { kind: raw.kind };
  if (raw.kind === "progress" && typeof raw.value === "number" && Number.isFinite(raw.value)) {
    badge.value = Math.min(1, Math.max(0, raw.value));
  }
  if (typeof raw.label === "string" && raw.label.trim() !== "") badge.label = raw.label.trim().slice(0, MAX_LABEL);
  return badge;
}
