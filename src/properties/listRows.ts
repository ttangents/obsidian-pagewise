import { DOM } from "../obsidianDom";

export const LIST_ROW_CLASS = "pagewise-list-property";

const LIST_TYPES = ["multitext", "aliases", "tags"];

export interface RowLike {
  querySelector(selector: string): { getAttribute(name: string): string | null; querySelector(selector: string): unknown } | null;
  classList: { toggle(token: string, force: boolean): unknown };
}

export function isListRow(row: RowLike): boolean {
  const value = row.querySelector(DOM.metadataValue);
  if (!value || !LIST_TYPES.includes(value.getAttribute(DOM.propertyTypeAttribute) ?? "")) return false;
  return value.querySelector(DOM.multiSelectPill) !== null;
}

export function markListRows(root: { querySelectorAll(selector: string): { forEach(callback: (row: RowLike) => void): void } }): void {
  root.querySelectorAll(DOM.metadataProperty).forEach((row) => row.classList.toggle(LIST_ROW_CLASS, isListRow(row)));
}
