import { Menu, setIcon, type MenuItem } from "obsidian";
import { menuDom, menuItemDom } from "../obsidianInternals";
import { resolveIcon, type IconChoice } from "./icons";

export interface CommandRunner {
  runCommand(commandId: string): void;
  commandHotkey(commandId: string): string;
  hasCommand(commandId: string): boolean;
}

export interface MenuEntry {
  title: string;
  icon: IconChoice;
  action: () => void;
  disabled?: boolean;
}

const MENU_CLASS = "pagewise-menu";

const hideListeners = new WeakMap<Menu, (() => void)[]>();

export function createMenu(): Menu {
  const menu = new Menu();
  menu.setUseNativeMenu(false);
  menuDom(menu)?.classList.add(MENU_CLASS);
  const listeners: (() => void)[] = [];
  hideListeners.set(menu, listeners);
  menu.onHide(() => listeners.forEach((listener) => listener()));
  return menu;
}

export function whenHidden(menu: Menu, listener: () => void): void {
  const listeners = hideListeners.get(menu);
  if (listeners) listeners.push(listener);
  else menu.onHide(listener);
}

export function addEntry(menu: Menu, entry: MenuEntry): MenuItem {
  let added!: MenuItem;
  menu.addItem((item) => {
    added = item;
    item.setTitle(entry.title).setIcon(resolveIcon(entry.icon));
    if (entry.disabled) item.setDisabled(true);
    else item.onClick(entry.action);
  });
  return added;
}

export function addSubmenu(menu: Menu, title: string, icon: IconChoice, entries: MenuEntry[], disabled = false): void {
  menu.addItem((item) => {
    item.setTitle(title).setIcon(resolveIcon(icon));
    if (disabled) {
      item.setDisabled(true);
      return;
    }
    const itemDom = menuItemDom(item);
    if (!itemDom) {
      const fallback = entries.find((entry) => !entry.disabled);
      if (fallback) item.onClick(fallback.action);
      return;
    }
    const arrow = itemDom.createSpan({ cls: "pagewise-submenu-arrow" });
    setIcon(arrow, "chevron-right");

    let submenu: Menu | null = null;
    const close = () => {
      submenu?.hide();
      submenu = null;
    };
    const open = () => {
      if (submenu) return;
      submenu = createMenu();
      entries.forEach((entry) =>
        addEntry(submenu!, {
          ...entry,
          action: () => {
            entry.action();
            menu.hide();
          },
        })
      );
      const rect = itemDom.getBoundingClientRect();
      submenu.showAtPosition({ x: rect.right + 4, y: rect.top }, itemDom.doc);
    };
    itemDom.addEventListener("mouseenter", open);
    item.onClick(open);
    menuDom(menu)?.addEventListener("mouseover", (event) => {
      if (event.target instanceof Node && !itemDom.contains(event.target)) close();
    });
    whenHidden(menu, close);
  });
}

export function addHotkeyHint(commands: CommandRunner, item: MenuItem, commandId: string): void {
  const hint = commands.commandHotkey(commandId);
  const dom = menuItemDom(item);
  if (!hint || !dom) return;
  dom.createSpan({ cls: "pagewise-hotkey", text: hint });
}
