import { FileView, type App, type TFile, type WorkspaceLeaf } from "obsidian";
import { DOM } from "../obsidianDom";
import { LIST_ROW_CLASS, markListRows } from "./listRows";

const PROPERTIES_VIEW_TYPE = DOM.propertiesViewType;
const INSPECTOR_CLASS = "pagewise-inspector";
const HEADER_CLASS = "pagewise-inspector-header";

export class PropertiesSidebar {
  private readonly rowWatchers = new Map<HTMLElement, MutationObserver>();

  constructor(private readonly app: App) {}

  async toggle(file: TFile | null): Promise<void> {
    if (!file) return;
    const { workspace } = this.app;
    const shown = this.visibleLeafFor(file);
    if (shown) {
      const sidedock = this.sidedockOf(shown);
      sidedock?.collapse();
      return;
    }
    const leaves = workspace.getLeavesOfType(PROPERTIES_VIEW_TYPE);
    const leaf =
      leaves.find((candidate) => isPinned(candidate) && pathOf(candidate) === file.path) ??
      leaves.find((candidate) => !isPinned(candidate)) ??
      workspace.getRightLeaf(false);
    if (!leaf) return;
    if (pathOf(leaf) === null) await leaf.setViewState({ type: PROPERTIES_VIEW_TYPE, state: { file: file.path } });
    await workspace.revealLeaf(leaf);
  }

  isShownFor(file: TFile | null): boolean {
    return !!file && this.visibleLeafFor(file) !== null;
  }

  syncInspectors(paginatedPaths: ReadonlySet<string>): void {
    this.rowWatchers.forEach((watcher, content) => {
      if (content.isConnected) return;
      watcher.disconnect();
      this.rowWatchers.delete(content);
    });
    this.app.workspace.getLeavesOfType(PROPERTIES_VIEW_TYPE).forEach((leaf) => {
      if (!(leaf.view instanceof FileView)) return;
      const file = leaf.view.file;
      const active = !!file && paginatedPaths.has(file.path);
      leaf.view.containerEl.classList.toggle(INSPECTOR_CLASS, active);
      const content = leaf.view.contentEl;
      if (active) this.watchRows(content);
      else this.unwatchRows(content);
      let header = content.querySelector<HTMLElement>(`:scope > .${HEADER_CLASS}`);
      if (!active || !file) {
        header?.remove();
        return;
      }
      if (!header) {
        header = createHeader(content);
        content.prepend(header);
      }
      const name = header.querySelector<HTMLElement>(".pagewise-inspector-file");
      if (name && name.textContent !== file.basename) name.textContent = file.basename;
    });
  }

  dispose(): void {
    [...this.rowWatchers.keys()].forEach((content) => this.unwatchRows(content));
    this.app.workspace.getLeavesOfType(PROPERTIES_VIEW_TYPE).forEach((leaf) => {
      leaf.view.containerEl.classList.remove(INSPECTOR_CLASS);
      leaf.view.containerEl.querySelectorAll(`.${HEADER_CLASS}`).forEach((el) => el.remove());
    });
  }

  private watchRows(content: HTMLElement): void {
    markListRows(content);
    if (this.rowWatchers.has(content)) return;
    const Mutations = content.doc.defaultView?.MutationObserver ?? MutationObserver;
    const watcher = new Mutations(() => markListRows(content));
    watcher.observe(content, { childList: true, subtree: true });
    this.rowWatchers.set(content, watcher);
  }

  private unwatchRows(content: HTMLElement): void {
    this.rowWatchers.get(content)?.disconnect();
    this.rowWatchers.delete(content);
    content.querySelectorAll(`.${LIST_ROW_CLASS}`).forEach((el) => el.classList.remove(LIST_ROW_CLASS));
  }

  private visibleLeafFor(file: TFile): WorkspaceLeaf | null {
    return (
      this.app.workspace
        .getLeavesOfType(PROPERTIES_VIEW_TYPE)
        .find((leaf) => pathOf(leaf) === file.path && !this.sidedockOf(leaf)?.collapsed && leaf.view.containerEl.isShown()) ??
      null
    );
  }

  private sidedockOf(leaf: WorkspaceLeaf) {
    const { leftSplit, rightSplit } = this.app.workspace;
    const root = leaf.getRoot();
    return root === rightSplit ? rightSplit : root === leftSplit ? leftSplit : null;
  }
}

function pathOf(leaf: WorkspaceLeaf): string | null {
  if (leaf.view instanceof FileView) return leaf.view.file?.path ?? null;
  const file = leaf.getViewState().state?.file;
  return typeof file === "string" ? file : null;
}

function isPinned(leaf: WorkspaceLeaf): boolean {
  return leaf.getViewState().pinned === true;
}

function createHeader(content: HTMLElement): HTMLElement {
  const header = content.createDiv({ cls: HEADER_CLASS });
  header.createDiv({ cls: "pagewise-inspector-title", text: "Properties" });
  header.createDiv({ cls: "pagewise-inspector-file" });
  return header;
}
