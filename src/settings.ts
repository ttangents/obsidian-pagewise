import { PLAIN } from "./appearance/backgrounds";
import { PAGE_SIZES, type PageSizeId } from "./pagination/pageSizes";
import { isFamilyName } from "./fonts/googleFonts";
import type { InitialPlacement } from "./initials/noteInitials";

export type ToggleScope = "note" | "global";
export type PropertiesMode = "sidebar" | "collapse" | "none";
export type ToolbarScope = "paginated" | "all";
export type CalloutStyle = "cards" | "theme";

export interface CommandButton {
  commandId: string;
  icon: string;
}

export const MAX_COMMAND_BUTTONS = 30;
const MAX_HIDDEN_CONTROLS = 200;
const MAX_ID_LENGTH = 200;

export const WORD_MARGIN_MM = 25.4;

export interface PagewiseSettings {
  scope: ToggleScope;
  globalEnabled: boolean;
  pageSize: PageSizeId;
  marginMm: number;
  gapPx: number;
  propertiesMode: PropertiesMode;
  calloutStyle: CalloutStyle;
  initial?: Exclude<InitialPlacement, "off">;
  titleFont?: string;
  headingFont?: string;
  background: string;
  matchHomeCards?: true;
  toolbarScope: ToolbarScope;
  hiddenControls: string[];
  commandButtons: CommandButton[];
}

export const DEFAULT_SETTINGS: PagewiseSettings = {
  scope: "note",
  globalEnabled: false,
  pageSize: "a4",
  marginMm: WORD_MARGIN_MM,
  gapPx: 24,
  propertiesMode: "sidebar",
  calloutStyle: "cards",
  background: PLAIN,
  toolbarScope: "paginated",
  hiddenControls: [],
  commandButtons: [],
};

export function normalizeSettings(raw: unknown): PagewiseSettings {
  const data = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
    allowed.includes(value as T) ? (value as T) : fallback;
  const number = (value: unknown, min: number, max: number, fallback: number): number =>
    typeof value === "number" && Number.isFinite(value) && value >= min && value <= max ? value : fallback;
  const d = DEFAULT_SETTINGS;
  return {
    scope: oneOf(data.scope, ["note", "global"], d.scope),
    globalEnabled: typeof data.globalEnabled === "boolean" ? data.globalEnabled : d.globalEnabled,
    pageSize: oneOf(data.pageSize, PAGE_SIZES.map((size) => size.id), d.pageSize),
    marginMm: number(data.marginMm, 0, 100, d.marginMm),
    gapPx: number(data.gapPx, 0, 200, d.gapPx),
    propertiesMode: oneOf(data.propertiesMode, ["sidebar", "collapse", "none"], d.propertiesMode),
    calloutStyle: oneOf(data.calloutStyle, ["cards", "theme"], d.calloutStyle),
    ...(data.initial === "body" || data.initial === "title" ? { initial: data.initial } : {}),
    ...(isFamilyName(data.titleFont) ? { titleFont: data.titleFont } : {}),
    ...(isFamilyName(data.headingFont) ? { headingFont: data.headingFont } : {}),
    background: typeof data.background === "string" && data.background !== "" && data.background.length <= MAX_ID_LENGTH ? data.background : d.background,
    ...(data.matchHomeCards === true ? { matchHomeCards: true as const } : {}),
    toolbarScope: oneOf(data.toolbarScope, ["paginated", "all"], d.toolbarScope),
    hiddenControls: idList(data.hiddenControls),
    commandButtons: commandButtons(data.commandButtons),
  };
}

function idList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const ids = value.filter((id): id is string => typeof id === "string" && id !== "" && id.length <= MAX_ID_LENGTH);
  return [...new Set(ids)].slice(0, MAX_HIDDEN_CONTROLS);
}

function commandButtons(value: unknown): CommandButton[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const buttons: CommandButton[] = [];
  for (const entry of value) {
    const raw = typeof entry === "object" && entry !== null ? (entry as Record<string, unknown>) : {};
    const { commandId, icon } = raw;
    if (typeof commandId !== "string" || commandId === "" || commandId.length > MAX_ID_LENGTH || seen.has(commandId)) continue;
    if (typeof icon !== "string" || icon === "" || icon.length > MAX_ID_LENGTH) continue;
    seen.add(commandId);
    buttons.push({ commandId, icon });
    if (buttons.length === MAX_COMMAND_BUTTONS) break;
  }
  return buttons;
}
