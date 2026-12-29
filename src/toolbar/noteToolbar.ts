import { MarkdownView, Menu as ObsidianMenu, setIcon, setTooltip, type App, type Editor, type Menu } from "obsidian";
import type { Background } from "../appearance/backgrounds";
import type { PartnerStatus } from "../partners/homeCards";
import { menuIsEmpty, navigationDepth } from "../obsidianInternals";
import type { CommandButton } from "../settings";
import { markdownViews } from "../workspace";
import { DOM } from "../obsidianDom";
import { addedRank, editingGroups, NAVIGATION_CONTROLS, resolveControl, TRAILING_CONTROLS, type ControlMenu } from "./controls";
import { fillBlocksMenu, fillHeadingMenu, fillHighlightMenu } from "./formatMenus";
import { registerCustomIcons, resolveIcon, type IconChoice } from "./icons";
import { HEADING_LEVELS } from "./markdownActions";
import { BackgroundPalette } from "./backgroundPalette";
import { addEntry, createMenu, whenHidden, type CommandRunner } from "./menus";
import { DISABLED_CLASS, fitToWidth, OVERFLOWED_CLASS, UNAVAILABLE_CLASS } from "./overflow";
import { focusDestination, RovingTabStop } from "./rovingFocus";
import { fillTableMenu } from "./tableMenu";
import { badgeLabel, paintBadge } from "./badge";
import { normalizeBadge, type PagewiseToolbarBadge, type PagewiseToolbarContext, type PagewiseToolbarItem } from "./extensionApi";
import type { ToolbarRegistry } from "./extensionRegistry";

const TOOLBAR_CLASS = "pagewise-toolbar";
const HOST_CLASS = "pagewise-has-toolbar";
const NAVIGATION_HOST_CLASS = "pagewise-has-navigation";
const BUTTON_CLASS = "pagewise-toolbar-button";

export interface ToolbarActions extends CommandRunner {
  toggleProperties(view: MarkdownView): Promise<void>;
  propertiesShown(view: MarkdownView): boolean;
  background(): string;
  setBackground(id: string): void;
  matchesHomeCards(): boolean;
  setMatchHomeCards(on: boolean): void;
  backgrounds(): { status: PartnerStatus; backgrounds: readonly Background[] };
  commandName(commandId: string): string | null;
  openSettings(): void;
}

export interface ToolbarConfig {
  hidden: ReadonlySet<string>;
  commandButtons: readonly CommandButton[];
}

const MENUS: Record<ControlMenu, (menu: Menu, commands: CommandRunner, editor: Editor) => void> = {
  headings: (menu, _commands, editor) => fillHeadingMenu(menu, editor),
  blocks: fillBlocksMenu,
  table: fillTableMenu,
  highlight: (menu, commands) => fillHighlightMenu(menu, commands),
};

const FALLBACK_ICON = "puzzle";

interface Control {
  id: string;
  label: string;
  icon: IconChoice;
  overflowRank: number;
  run?: () => void;
  fill?: (menu: Menu) => void;
  isAvailable?: () => boolean;
  isEnabled?: () => boolean;
  isActive?: () => boolean;
  currentLabel?: () => string;
  badge?: () => PagewiseToolbarBadge | null;
}

type GroupKind = "navigation" | "editing" | "added";

const SECTION_OF: Record<GroupKind, string> = {
  navigation: "navigation",
  editing: "formatting",
  added: "added",
};

interface Placed {
  control: Control;
  button: HTMLElement;
  group: HTMLElement | null;
}

export class NoteToolbar {
  private readonly panes = new Map<MarkdownView, PaneToolbar>();
  private config: ToolbarConfig = { hidden: new Set(), commandButtons: [] };
  private shouldShow: (view: MarkdownView) => boolean = () => false;
  private readonly removeIcons: () => void;

  constructor(
    private readonly app: App,
    private readonly actions: ToolbarActions,
    private readonly registry: ToolbarRegistry
  ) {
    this.removeIcons = registerCustomIcons(HEADING_LEVELS);
  }

  configure(config: ToolbarConfig): void {
    const key = (c: ToolbarConfig) => JSON.stringify([[...c.hidden].sort(), c.commandButtons]);
    if (key(config) === key(this.config)) return;
    this.config = config;
    this.rebuild();
  }

  rebuild(): void {
    const focused = new Map<MarkdownView, string>();
    this.panes.forEach((pane, view) => {
      const id = pane.focusedControlId();
      if (id !== null) focused.set(view, id);
      pane.destroy();
    });
    this.panes.clear();
    this.sync(this.shouldShow);
    focused.forEach((id, view) => this.panes.get(view)?.focusControl(id));
  }

  sync(shouldShow: (view: MarkdownView) => boolean): void {
    this.shouldShow = shouldShow;
    const views = new Set(markdownViews(this.app));
    this.panes.forEach((pane, view) => {
      if (views.has(view) && view.containerEl.isConnected && shouldShow(view)) return;
      pane.destroy();
      this.panes.delete(view);
    });
    views.forEach((view) => {
      if (!shouldShow(view)) return;
      const pane = this.panes.get(view);
      if (pane) pane.attach();
      else this.panes.set(view, new PaneToolbar(this.app, view, this.actions, this.config, this.registry));
    });
    this.refreshState();
  }

  refreshState(): void {
    this.panes.forEach((pane) => pane.refreshState());
  }

  dispose(): void {
    this.panes.forEach((pane) => pane.destroy());
    this.panes.clear();
    this.removeIcons();
  }
}

class PaneToolbar {
  private readonly el: HTMLElement;
  private readonly groupsEl: HTMLElement;
  private readonly trailingEl: HTMLElement;
  private readonly moreButton: HTMLElement;
  private readonly propertiesButton: HTMLElement;
  private readonly palette: BackgroundPalette;
  private readonly placed: Placed[] = [];
  private readonly tabStop: RovingTabStop;
  private readonly observer: ResizeObserver;
  private readonly modeObserver: MutationObserver;
  private openMenu: { menu: Menu; button: HTMLElement } | null = null;
  private moreKeyboard = false;
  private readonly showsNavigation: boolean;
  private blurredByHiding: HTMLElement | null = null;
  private blurredAt = 0;

  constructor(
    private readonly app: App,
    private readonly view: MarkdownView,
    private readonly actions: ToolbarActions,
    private readonly config: ToolbarConfig,
    private readonly registry: ToolbarRegistry
  ) {
    const doc = view.containerEl.ownerDocument;
    this.el = view.containerEl.createDiv({ cls: TOOLBAR_CLASS, attr: { role: "toolbar", "aria-label": "Document toolbar" } });
    this.tabStop = new RovingTabStop(this.el, `.${BUTTON_CLASS}`);
    this.el.addEventListener("mousedown", (event) => event.preventDefault());
    this.el.addEventListener("keydown", (event) => this.tabStop.onKeydown(event));
    this.el.addEventListener("focusin", (event) => {
      this.blurredByHiding = null;
      this.tabStop.set(event.target);
    });
    this.el.addEventListener("focusout", (event) => {
      const target = event.target as HTMLElement;
      const hidden = !target.isConnected || target.offsetParent === null;
      this.blurredByHiding = event.relatedTarget === null && hidden && target.matches(`.${BUTTON_CLASS}`) ? target : null;
      this.blurredAt = event.timeStamp;
    });
    this.el.addEventListener("pointerenter", () => this.refreshState());
    this.el.addEventListener("contextmenu", (event) => this.showCustomizeMenu(event));

    this.groupsEl = this.el.createDiv({ cls: "pagewise-toolbar-groups" });
    const sections = new Map<string, HTMLElement>();
    this.controlGroups().forEach(({ kind, controls }) => {
      const visible = controls.filter((control) => !config.hidden.has(control.id));
      if (visible.length === 0) return;
      const name = SECTION_OF[kind];
      let section = sections.get(name);
      if (!section) {
        section = this.groupsEl.createDiv({ cls: `pagewise-toolbar-section is-${name}` });
        sections.set(name, section);
      }
      const group = section.createDiv({ cls: `pagewise-toolbar-group is-${kind}` });
      visible.forEach((control) => {
        const button = control.fill
          ? this.menuButton(control.label, control.icon, control.fill)
          : this.commandButton(control.label, control.icon, control.run!);
        if (control.isActive) button.setAttribute("aria-pressed", "false");
        group.append(button);
        this.placed.push({ control, button, group });
      });
    });
    this.showsNavigation = sections.has("navigation");

    const trailing = this.el.createDiv({ cls: "pagewise-toolbar-trailing" });
    this.trailingEl = trailing;
    this.moreButton = this.menuButton("More tools", ["ellipsis", "more-horizontal"], (menu) => this.fillMore(menu), false);
    this.moreButton.classList.add("pagewise-toolbar-more", OVERFLOWED_CLASS);
    trailing.append(this.moreButton);
    const trailingButtons = new Map(
      TRAILING_CONTROLS.map(({ id, label, icon, overflowRank }) => {
        const press = id === "properties" ? (keyboard: boolean) => void this.toggleProperties(keyboard) : () => this.togglePalette();
        const button = this.button(label, press);
        button.classList.add(`pagewise-toolbar-${id}`);
        setIcon(button, resolveIcon(icon));
        const unavailable = id === "background" && actions.backgrounds().status === "absent";
        if (config.hidden.has(id) || unavailable) button.detach();
        else {
          trailing.append(button);
          const control: Control =
            id === "properties"
              ? { id, label, icon, overflowRank, run: () => void this.toggleProperties(this.moreKeyboard), isActive: () => this.actions.propertiesShown(this.view) }
              : {
                  id,
                  label,
                  icon,
                  overflowRank,
                  run: () => this.togglePalette(),
                  isAvailable: () => this.view.containerEl.classList.contains("pagewise-active"),
                };
          this.placed.push({ control, button, group: null });
        }
        return [id, button] as const;
      })
    );
    this.propertiesButton = trailingButtons.get("properties")!;
    this.propertiesButton.setAttribute("aria-pressed", "false");
    const backgroundButton = trailingButtons.get("background")!;
    backgroundButton.setAttribute("aria-haspopup", "dialog");
    backgroundButton.setAttribute("aria-expanded", "false");
    this.palette = new BackgroundPalette(
      this.el,
      backgroundButton,
      {
        current: () => this.actions.background(),
        choose: (id) => this.actions.setBackground(id),
        matches: () => this.actions.matchesHomeCards(),
        setMatch: (on) => this.actions.setMatchHomeCards(on),
        offered: () => this.actions.backgrounds(),
      },
      () => this.focusShowing(backgroundButton)
    );

    this.attach();
    this.tabStop.set(this.placed[0]?.button ?? this.propertiesButton);
    const Observer = doc.defaultView?.ResizeObserver ?? ResizeObserver;
    this.observer = new Observer(() => this.fit());
    this.observer.observe(this.groupsEl);
    const Mutations = doc.defaultView?.MutationObserver ?? MutationObserver;
    this.modeObserver = new Mutations(() => this.fit());
    this.modeObserver.observe(view.containerEl, { attributes: true, attributeFilter: [DOM.viewModeAttribute] });
  }

  attach(): void {
    const container = this.view.containerEl;
    container.classList.add(HOST_CLASS);
    container.classList.toggle(NAVIGATION_HOST_CLASS, this.showsNavigation);
    if (this.el.parentElement !== container || this.el.nextElementSibling !== this.view.contentEl) {
      this.view.contentEl.before(this.el);
    }
  }

  refreshState(): void {
    this.propertiesButton.setAttribute("aria-pressed", String(this.actions.propertiesShown(this.view)));
    this.palette.paint();
    this.fit();
  }

  private updateControls(): void {
    this.placed.forEach(({ control, button }) => {
      button.classList.toggle(UNAVAILABLE_CLASS, control.isAvailable ? !control.isAvailable() : false);
      if (control.isEnabled) {
        const enabled = control.isEnabled();
        button.classList.toggle(DISABLED_CLASS, !enabled);
        button.setAttribute("aria-disabled", String(!enabled));
      }
      if (control.isActive) button.setAttribute("aria-pressed", String(control.isActive()));
      let label = control.currentLabel?.();
      if (control.badge) {
        const badge = control.badge();
        paintBadge(button, badge);
        label = badgeLabel(label ?? control.label, badge);
      }
      if (label && button.getAttribute("aria-label") !== label) {
        button.setAttribute("aria-label", label);
        setTooltip(button, label, { placement: "bottom" });
      }
    });
  }

  private togglePalette(): void {
    if (this.palette.isOpen) this.palette.close(false);
    else this.palette.open();
  }

  destroy(): void {
    this.observer.disconnect();
    this.modeObserver.disconnect();
    this.palette.close(false);
    this.openMenu?.menu.hide();
    this.el.remove();
    this.view.containerEl.classList.remove(HOST_CLASS, NAVIGATION_HOST_CLASS);
  }

  private controlGroups(): { kind: GroupKind; controls: Control[] }[] {
    const { actions, view } = this;
    const commands = this.config.commandButtons;
    const extensions = this.registry.items();
    const added = commands.length + extensions.length;
    const editing = editingGroups().map((group) => ({
      kind: "editing" as const,
      controls: group.map((control): Control => {
        const { command, menu } = resolveControl(control, (id) => actions.hasCommand(id));
        return {
          id: control.id,
          label: control.label,
          icon: control.icon,
          overflowRank: control.overflowRank,
          run: command === undefined ? undefined : () => actions.runCommand(command),
          fill: menu === undefined ? undefined : (target: Menu) => MENUS[menu](target, actions, view.editor),
        };
      }),
    }));
    const navigation = {
      kind: "navigation" as const,
      controls: NAVIGATION_CONTROLS.map(({ id, label, icon, overflowRank, command }): Control => ({
        id,
        label,
        icon,
        overflowRank,
        run: () => actions.runCommand(command),
        isEnabled: () => {
          const depth = navigationDepth(view.leaf);
          return depth === null || (id === "back" ? depth.back : depth.forward) > 0;
        },
      })),
    };
    return [
      navigation,
      ...editing,
      {
        kind: "added",
        controls: [
          ...commands.map((button, index) => this.commandControl(button, addedRank(index, added))),
          ...extensions.map((item, index) => this.extensionControl(item, addedRank(commands.length + index, added))),
        ],
      },
    ];
  }

  private commandControl({ commandId, icon }: CommandButton, overflowRank: number): Control {
    const label = () => this.actions.commandName(commandId) ?? commandId;
    return {
      id: `command:${commandId}`,
      label: label(),
      icon: [icon, FALLBACK_ICON],
      overflowRank,
      run: () => this.actions.runCommand(commandId),
      isAvailable: () => this.actions.commandName(commandId) !== null,
      currentLabel: label,
    };
  }

  private extensionControl(item: PagewiseToolbarItem, overflowRank: number): Control {
    const { registry, view } = this;
    const context = (): PagewiseToolbarContext => ({
      view,
      file: view.file,
      editor: view.editor,
      mode: view.getMode() === "preview" ? "preview" : "source",
    });
    const { onClick, menu, isActive, isVisible, badge } = item;
    return {
      id: item.id,
      label: item.label,
      icon: [item.icon, FALLBACK_ICON],
      overflowRank,
      run: onClick && (() => void registry.call(item.id, "onClick", () => onClick(context()), undefined, true)),
      fill: menu && ((target) => registry.call(item.id, "menu", () => menu(target, context()), undefined)),
      isAvailable: () =>
        (item.readingView || context().mode === "source") &&
        registry.call(item.id, "isVisible", () => (isVisible ? isVisible(context()) !== false : true), false),
      isActive: isActive && (() => registry.call(item.id, "isActive", () => isActive(context()) === true, false)),
      badge: badge && (() => registry.call(item.id, "badge", () => normalizeBadge(badge(context())), null)),
    };
  }

  private showCustomizeMenu(event: MouseEvent): void {
    event.preventDefault();
    const menu = new ObsidianMenu();
    menu.addItem((item) => item.setTitle("Customize toolbar…").setIcon("settings").onClick(() => this.actions.openSettings()));
    menu.showAtMouseEvent(event);
  }

  private fit(): void {
    const focused = this.focusedButton();
    this.updateControls();
    fitToWidth(
      { bar: this.el, groups: this.groupsEl, trailing: this.trailingEl, more: this.moreButton },
      this.placed.map(({ control, button, group }) => ({ button, group, overflowRank: control.overflowRank }))
    );
    if (this.openMenu && !shows(this.openMenu.button)) this.openMenu.menu.hide();
    if (focused && !shows(focused)) this.handOnFocus(focused);
    else if (focused && this.focusIsNowhere()) focused.focus({ preventScroll: true });
    this.blurredByHiding = null;
    this.tabStop.ensure();
  }

  private focusedButton(): HTMLElement | null {
    const active = this.el.ownerDocument.activeElement;
    if (active?.instanceOf(HTMLElement) && this.el.contains(active) && active.matches(`.${BUTTON_CLASS}`)) return active;
    const recent = this.el.win.performance.now() - this.blurredAt < 500;
    return this.focusIsNowhere() && recent ? this.blurredByHiding : null;
  }

  private focusIsNowhere(): boolean {
    const active = this.el.ownerDocument.activeElement;
    return active === null || active === this.el.ownerDocument.body;
  }

  private handOnFocus(from: HTMLElement): void {
    const active = this.el.ownerDocument.activeElement;
    if (active !== from && !this.focusIsNowhere()) return;
    const destination = this.destination(from);
    if (destination) {
      this.tabStop.set(destination);
      destination.focus();
    } else {
      this.focusNote();
    }
  }

  private destination(from: HTMLElement): HTMLElement | null {
    const buttons = Array.from(this.el.querySelectorAll<HTMLElement>(`.${BUTTON_CLASS}`));
    return focusDestination(buttons, from, {
      isShown: shows,
      movedToMore: (button) => button.classList.contains(OVERFLOWED_CLASS),
      more: this.moreButton,
    });
  }

  private focusShowing(button: HTMLElement): void {
    const target = shows(button) ? button : this.destination(button);
    if (target) {
      this.tabStop.set(target);
      target.focus();
    }
  }

  focusedControlId(): string | null {
    const focused = this.focusedButton();
    if (!focused) return null;
    if (focused === this.moreButton) return "more";
    return this.placed.find(({ button }) => button === focused)?.control.id ?? null;
  }

  focusControl(id: string): void {
    const button = id === "more" ? this.moreButton : this.placed.find(({ control }) => control.id === id)?.button;
    if (button) {
      this.focusShowing(button);
      return;
    }
    this.tabStop.ensure();
    const stop = this.el.querySelector<HTMLElement>(`.${BUTTON_CLASS}[tabindex="0"]`);
    if (stop) this.focusShowing(stop);
  }

  private fillMore(menu: Menu): void {
    let lastGroup: HTMLElement | null = null;
    this.placed.forEach(({ control, button, group }) => {
      if (!button.classList.contains(OVERFLOWED_CLASS) || button.classList.contains(UNAVAILABLE_CLASS)) return;
      if (control.isAvailable && !control.isAvailable()) return;
      if (lastGroup && lastGroup !== group) menu.addSeparator();
      lastGroup = group;
      const action = control.fill
        ? () => this.el.win.setTimeout(() => this.showMenu(this.moreButton, control.fill!, this.moreKeyboard, button), 0)
        : () => {
            this.activatePane();
            control.run!();
          };
      const entry = addEntry(menu, { title: control.currentLabel?.() ?? control.label, icon: control.icon, action });
      if (control.isActive) entry.setChecked(control.isActive());
      if (button.classList.contains(DISABLED_CLASS)) entry.setDisabled(true);
    });
  }

  private async toggleProperties(keyboard: boolean): Promise<void> {
    this.activatePane();
    await this.actions.toggleProperties(this.view);
    this.refreshState();
    if (keyboard) this.focusShowing(this.propertiesButton);
  }

  private runCommand(run: () => void, keyboard: boolean): void {
    this.activatePane();
    run();
    this.updateControls();
    this.el.win.setTimeout(() => {
      if (!this.el.isConnected || this.app.workspace.getActiveViewOfType(MarkdownView) !== this.view) return;
      if (this.el.ownerDocument.activeElement?.closest(DOM.focusOwners)) return;
      if (keyboard || !this.editorHasFocus()) this.focusNote();
    }, 0);
  }

  private activatePane(): void {
    const { workspace } = this.app;
    if (workspace.getActiveViewOfType(MarkdownView) !== this.view) {
      workspace.setActiveLeaf(this.view.leaf, { focus: true });
    }
  }

  private editorHasFocus(): boolean {
    const active = this.view.containerEl.ownerDocument.activeElement;
    return !!active && this.view.contentEl.contains(active);
  }

  private showMenu(button: HTMLElement, fill: (menu: Menu) => void, keyboard: boolean, origin: HTMLElement = button): void {
    this.activatePane();
    const menu = createMenu();
    fill(menu);
    if (menuIsEmpty(menu)) return;
    menu.setParentElement(button);
    button.setAttribute("aria-expanded", "true");
    this.openMenu = { menu, button };
    whenHidden(menu, () => {
      button.setAttribute("aria-expanded", "false");
      if (this.openMenu?.menu === menu) this.openMenu = null;
      this.el.win.setTimeout(() => this.restoreFocus(button, origin, keyboard), 0);
    });
    const rect = button.getBoundingClientRect();
    menu.showAtPosition({ x: rect.left, y: rect.bottom + 2 }, button.ownerDocument);
  }

  private restoreFocus(button: HTMLElement, origin: HTMLElement, keyboard: boolean): void {
    if (this.openMenu || !this.el.isConnected) return;
    const active = this.el.ownerDocument.activeElement;
    if (active?.closest(DOM.focusOwners)) return;
    if (keyboard) this.focusShowing(shows(button) || !shows(origin) ? button : origin);
    else if (!this.editorHasFocus()) this.focusNote();
  }

  private focusNote(): void {
    if (this.view.getMode() === "source") this.view.editor.focus();
  }

  private menuButton(label: string, icon: IconChoice, fill: (menu: Menu) => void, chevron = true): HTMLElement {
    const button = this.button(label, (keyboard) => {
      if (this.openMenu?.button === button) {
        this.openMenu.menu.hide();
        return;
      }
      if (button === this.moreButton) this.moreKeyboard = keyboard;
      this.showMenu(button, fill, keyboard);
    });
    button.setAttribute("aria-haspopup", "menu");
    button.setAttribute("aria-expanded", "false");
    if (chevron) {
      button.classList.add("has-menu");
      button.append(iconSpan(button, "pagewise-toolbar-icon", icon), iconSpan(button, "pagewise-toolbar-chevron", ["chevron-down"]));
    } else {
      setIcon(button, resolveIcon(icon));
    }
    return button;
  }

  private commandButton(label: string, icon: IconChoice, run: () => void): HTMLElement {
    const button = this.button(label, (keyboard) => {
      if (!button.classList.contains(DISABLED_CLASS)) this.runCommand(run, keyboard);
    });
    setIcon(button, resolveIcon(icon));
    return button;
  }

  private button(label: string, onPress: (keyboard: boolean) => void): HTMLElement {
    const button = this.el.createEl("button", { cls: `${BUTTON_CLASS} clickable-icon`, attr: { type: "button", "aria-label": label } });
    button.tabIndex = -1;
    setTooltip(button, label, { placement: "bottom" });
    button.addEventListener("click", (event) => {
      event.preventDefault();
      onPress(event.detail === 0);
    });
    return button;
  }
}

function shows(el: HTMLElement): boolean {
  return el.isConnected && el.offsetParent !== null;
}

function iconSpan(owner: HTMLElement, className: string, icon: IconChoice): HTMLElement {
  const span = owner.createSpan({ cls: className });
  setIcon(span, resolveIcon(icon));
  return span;
}
