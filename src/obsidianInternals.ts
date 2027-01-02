import type { EditorView } from "@codemirror/view";
import type { App, MarkdownView, Menu, MenuItem, WorkspaceLeaf } from "obsidian";

export interface PaletteCommand {
  id: string;
  name: string;
  icon?: string;
}

interface AppInternals {
  commands?: {
    executeCommandById?(id: string): boolean;
    listCommands?(): PaletteCommand[];
    findCommand?(id: string): PaletteCommand | undefined;
  };
  setting?: { open?(): void; openTabById?(id: string): unknown };
  hotkeyManager?: { printHotkeyForCommand?(id: string): string };
}

interface WithDom {
  dom?: HTMLElement;
}

interface ViewInternals {
  metadataEditor?: { setCollapse?(collapsed: boolean, animate: boolean): void };
}

interface ReadingRenderer {
  addBottomPadding?: unknown;
  onResize?(): void;
}

export function setReadingBottomPadding(view: MarkdownView, on: boolean): boolean {
  const renderer = (view.previewMode as unknown as { renderer?: ReadingRenderer }).renderer;
  if (!renderer || typeof renderer.addBottomPadding !== "boolean") return false;
  renderer.addBottomPadding = on;
  renderer.onResize?.();
  return true;
}

export function editorViewOf(view: MarkdownView): EditorView | null {
  const editor = (view.editor as unknown as { cm?: Partial<EditorView> } | undefined)?.cm;
  return editor?.state && typeof editor.dispatch === "function" ? (editor as EditorView) : null;
}

export function executeCommand(app: App, id: string): void {
  (app as unknown as AppInternals).commands?.executeCommandById?.(id);
}

export function hotkeyFor(app: App, id: string): string {
  return (app as unknown as AppInternals).hotkeyManager?.printHotkeyForCommand?.(id) ?? "";
}

export function menuDom(menu: Menu): HTMLElement | undefined {
  return (menu as unknown as WithDom).dom;
}

export function menuItemDom(item: MenuItem): HTMLElement | undefined {
  return (item as unknown as WithDom).dom;
}

export function setMetadataCollapsed(view: MarkdownView, collapsed: boolean): boolean {
  const editor = (view as unknown as ViewInternals).metadataEditor;
  if (typeof editor?.setCollapse !== "function") return false;
  editor.setCollapse(collapsed, false);
  return true;
}

export function listCommands(app: App): PaletteCommand[] {
  const commands = (app as unknown as AppInternals).commands?.listCommands?.();
  return Array.isArray(commands) ? commands.filter(isCommand) : [];
}

export function findCommand(app: App, id: string): PaletteCommand | null {
  const command = (app as unknown as AppInternals).commands?.findCommand?.(id);
  return isCommand(command) ? command : null;
}

export function openSettingTab(app: App, pluginId: string): boolean {
  const setting = (app as unknown as AppInternals).setting;
  if (typeof setting?.open !== "function" || typeof setting.openTabById !== "function") return false;
  setting.open();
  setting.openTabById(pluginId);
  return true;
}

export function navigationDepth(leaf: WorkspaceLeaf): { back: number; forward: number } | null {
  const history = (leaf as unknown as { history?: { backHistory?: unknown; forwardHistory?: unknown } }).history;
  if (!Array.isArray(history?.backHistory) || !Array.isArray(history.forwardHistory)) return null;
  return { back: history.backHistory.length, forward: history.forwardHistory.length };
}

export function menuIsEmpty(menu: Menu): boolean {
  const items = (menu as unknown as { items?: unknown }).items;
  return Array.isArray(items) && items.length === 0;
}

function isCommand(value: unknown): value is PaletteCommand {
  const command = value as Partial<PaletteCommand> | null | undefined;
  return !!command && typeof command.id === "string" && typeof command.name === "string";
}
