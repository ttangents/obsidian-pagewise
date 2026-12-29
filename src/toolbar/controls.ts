import type { IconChoice } from "./icons";

export type ControlMenu = "headings" | "blocks" | "table" | "highlight";

export interface EditingControl {
  id: string;
  label: string;
  icon: IconChoice;
  group: number;
  overflowRank: number;
  command?: string;
  menu?: ControlMenu;
}

export interface NavigationControl {
  id: "back" | "forward";
  label: string;
  icon: IconChoice;
  command: "app:go-back" | "app:go-forward";
  overflowRank: number;
}

export interface TrailingControl {
  id: "background" | "properties";
  label: string;
  icon: IconChoice;
  overflowRank: number;
  note?: string;
}

export const OVERFLOW_RANK = {
  background: 10,
  image: 20,
  table: 21,
  highlight: 22,
  added: 30,
  addedEnd: 31,
  link: 40,
  lists: 41,
  headings: 42,
  italic: 43,
  bold: 44,
  forward: 50,
  back: 51,
  properties: 60,
} as const;

export function addedRank(index: number, count: number): number {
  return OVERFLOW_RANK.added + (count - 1 - index) / Math.max(count, 1);
}

export const NAVIGATION_CONTROLS: readonly NavigationControl[] = [
  { id: "back", label: "Back", icon: ["arrow-left"], command: "app:go-back", overflowRank: OVERFLOW_RANK.back },
  { id: "forward", label: "Forward", icon: ["arrow-right"], command: "app:go-forward", overflowRank: OVERFLOW_RANK.forward },
];

export const EDITING_CONTROLS: readonly EditingControl[] = [
  { id: "headings", label: "Headings", icon: ["heading"], group: 0, overflowRank: OVERFLOW_RANK.headings, menu: "headings" },
  { id: "lists", label: "Lists and blocks", icon: ["list"], group: 0, overflowRank: OVERFLOW_RANK.lists, menu: "blocks" },
  { id: "bold", label: "Bold", icon: ["bold"], group: 1, overflowRank: OVERFLOW_RANK.bold, command: "editor:toggle-bold" },
  { id: "italic", label: "Italic", icon: ["italic"], group: 1, overflowRank: OVERFLOW_RANK.italic, command: "editor:toggle-italics" },
  { id: "highlight", label: "Highlight", icon: ["highlighter", "paintbrush"], group: 1, overflowRank: OVERFLOW_RANK.highlight, menu: "highlight" },
  { id: "link", label: "Insert link", icon: ["link-2", "link"], group: 2, overflowRank: OVERFLOW_RANK.link, command: "editor:insert-link" },
  { id: "table", label: "Table", icon: ["table", "grid-3x3"], group: 2, overflowRank: OVERFLOW_RANK.table, menu: "table" },
  { id: "image", label: "Insert image", icon: ["image-plus", "image"], group: 2, overflowRank: OVERFLOW_RANK.image, command: "editor:attach-file" },
];

export const TRAILING_CONTROLS: readonly TrailingControl[] = [
  {
    id: "background",
    label: "Background",
    icon: ["swatch-book", "palette"],
    overflowRank: OVERFLOW_RANK.background,
    note: "Shows on paginated notes while Home Cards is installed, which lends the patterns.",
  },
  { id: "properties", label: "Properties", icon: ["info"], overflowRank: OVERFLOW_RANK.properties },
];

export const BUILT_IN_CONTROLS: readonly { id: string; label: string; note?: string }[] = [
  ...NAVIGATION_CONTROLS,
  ...EDITING_CONTROLS,
  ...TRAILING_CONTROLS,
].map(({ id, label, ...rest }) => ({ id, label, note: "note" in rest ? rest.note : undefined }));

export interface HighlightChoice {
  id: string;
  title: string;
  commandId: string;
}

export const HIGHLIGHT_CHOICES: readonly HighlightChoice[] = [
  { id: "plain", title: "Highlight", commandId: "editor:toggle-highlight" },
  ...(["red", "orange", "yellow", "green", "blue", "purple"] as const).map((colour) => ({
    id: colour,
    title: `${colour[0].toUpperCase()}${colour.slice(1)} highlight`,
    commandId: `editor:toggle-highlight-${colour}`,
  })),
];

export function availableHighlights(hasCommand: (commandId: string) => boolean): HighlightChoice[] {
  return HIGHLIGHT_CHOICES.filter((choice) => choice.id === "plain" || hasCommand(choice.commandId));
}

export function resolveControl(control: EditingControl, hasCommand: (commandId: string) => boolean): Pick<EditingControl, "command" | "menu"> {
  if (control.menu === "highlight" && availableHighlights(hasCommand).length < 2) return { command: HIGHLIGHT_CHOICES[0].commandId };
  return { command: control.command, menu: control.menu };
}

export function editingGroups(): EditingControl[][] {
  const groups: EditingControl[][] = [];
  EDITING_CONTROLS.forEach((control) => (groups[control.group] ??= []).push(control));
  return groups;
}
