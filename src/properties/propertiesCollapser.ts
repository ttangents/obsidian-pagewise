import type { MarkdownView } from "obsidian";
import { setMetadataCollapsed } from "../obsidianInternals";
import { DOM } from "../obsidianDom";

const CONTAINER_SELECTOR = DOM.metadataContainer;
const COLLAPSED_CLASS = DOM.collapsedClass;
const INDICATOR_SELECTOR = DOM.metadataIndicator;

export class PropertiesCollapser {
  private readonly collapsedByUs = new WeakSet<HTMLElement>();
  private readonly seen = new WeakSet<HTMLElement>();

  collapse(views: MarkdownView[]): boolean {
    let changed = false;
    for (const view of views) {
      for (const container of findContainers(view)) {
        if (this.seen.has(container)) continue;
        this.seen.add(container);
        if (container.classList.contains(COLLAPSED_CLASS)) continue;
        setCollapsed(view, container, true);
        this.collapsedByUs.add(container);
        changed = true;
      }
    }
    return changed;
  }

  forget(views: MarkdownView[]): void {
    for (const view of views) {
      for (const container of findContainers(view)) {
        this.seen.delete(container);
        this.collapsedByUs.delete(container);
      }
    }
  }

  restore(views: MarkdownView[]): void {
    for (const view of views) {
      for (const container of findContainers(view)) {
        if (this.collapsedByUs.has(container)) setCollapsed(view, container, false);
        this.collapsedByUs.delete(container);
        this.seen.delete(container);
      }
    }
  }
}

function findContainers(view: MarkdownView): HTMLElement[] {
  return Array.from(view.containerEl.querySelectorAll<HTMLElement>(CONTAINER_SELECTOR));
}

function setCollapsed(view: MarkdownView, container: HTMLElement, collapsed: boolean): void {
  if (container.closest(DOM.sourceView) && setMetadataCollapsed(view, collapsed)) return;
  container.classList.toggle(COLLAPSED_CLASS, collapsed);
  container.querySelector(INDICATOR_SELECTOR)?.classList.toggle(COLLAPSED_CLASS, collapsed);
}
