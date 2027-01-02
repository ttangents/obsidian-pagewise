import { App, MarkdownView, Notice, debounce, type Debouncer, type TFile } from "obsidian";
import { noteAction } from "./noteScope";
import { Paginator } from "./paginator";
import { BlockWatcher, resizeObserverFor } from "./blockWatcher";
import { pageSizeById, resolveMetrics, type PageMetrics } from "./pageSizes";
import type { PagewiseSettings } from "../settings";
import { markdownViews } from "../workspace";
import { DOM } from "../obsidianDom";
import { setReadingBottomPadding } from "../obsidianInternals";
import type { InitialPlacement } from "../initials/noteInitials";

const ACTIVE_CLASS = "pagewise-active";
const HIDE_PROPS_CLASS = "pagewise-props-hidden";
const CALLOUT_CARDS_CLASS = "pagewise-callout-cards";
const RELAYOUT_DELAY_MS = 120;
const GEOMETRY_VARS = ["--pagewise-page-width", "--pagewise-page-height", "--pagewise-margin", "--pagewise-gap"] as const;

export interface PropertiesFolder {
  collapse(views: MarkdownView[]): boolean;
  forget(views: MarkdownView[]): void;
  restore(views: MarkdownView[]): void;
}

export interface InitialsPlacer {
  sync(view: MarkdownView, placement: InitialPlacement, sizer: HTMLElement | null, blocks: () => readonly HTMLElement[]): void;
  clear(view: MarkdownView): void;
  dispose(): void;
}

export class PaginationController {
  private readonly active = new Set<MarkdownView>();
  private readonly notes = new Map<MarkdownView, TFile | null>();
  private readonly paginators = new WeakMap<HTMLElement, Paginator>();
  private readonly watchers = new Map<HTMLElement, BlockWatcher>();
  private readonly relayout: Debouncer<[], void>;
  private metrics: PageMetrics;
  private pendingFrame: { win: Window; id: number } | null = null;

  constructor(
    private readonly app: App,
    private settings: PagewiseSettings,
    private readonly properties: PropertiesFolder,
    private readonly initials: InitialsPlacer
  ) {
    this.metrics = metricsFrom(settings);
    this.relayout = debounce(() => this.layoutActiveViews(), RELAYOUT_DELAY_MS, true);
  }

  toggleActiveView(): void {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!view) {
      new Notice("Pagewise: no active note to paginate.");
      return;
    }
    this.active.has(view) ? this.deactivate(view) : this.activate(view);
  }

  applySettings(settings: PagewiseSettings): void {
    this.settings = settings;
    this.metrics = metricsFrom(settings);
    this.active.forEach((view) => this.setGeometry(view));
    if (settings.scope === "global") this.syncGlobal();
    if (settings.propertiesMode !== "collapse") this.properties.restore([...this.active]);
    this.active.forEach((view) => this.applyPresentation(view));
    this.requestLayout();
  }

  reconcile(): void {
    this.pruneClosedViews();
    markdownViews(this.app).forEach((view) => {
      const paginated = this.active.has(view);
      const noteChanged = paginated && this.notes.get(view) !== view.file;
      switch (noteAction(this.settings.scope, this.settings.globalEnabled, paginated, noteChanged)) {
        case "activate":
          this.activate(view);
          break;
        case "deactivate":
          this.deactivate(view);
          break;
        case "relayout":
          this.notes.set(view, view.file);
          this.properties.forget([view]);
          this.initials.clear(view);
          this.requestLayout();
          break;
        case "keep":
          break;
      }
    });
  }

  isPaginated(view: MarkdownView): boolean {
    return this.active.has(view);
  }

  requestLayout(): void {
    if (this.active.size > 0) this.relayout();
  }

  dispose(): void {
    this.relayout.cancel();
    this.cancelPendingFrame();
    [...this.active].forEach((view) => this.deactivate(view));
    this.initials.dispose();
  }

  private syncGlobal(): void {
    markdownViews(this.app).forEach((view) => (this.settings.globalEnabled ? this.activate(view) : this.deactivate(view)));
  }

  private activate(view: MarkdownView): void {
    if (this.active.has(view)) return;
    this.active.add(view);
    this.notes.set(view, view.file);
    view.containerEl.classList.add(ACTIVE_CLASS);
    setReadingBottomPadding(view, false);
    this.setGeometry(view);
    this.applyPresentation(view);
    this.layoutActiveViews();
  }

  private deactivate(view: MarkdownView): void {
    if (!this.active.delete(view)) return;
    this.notes.delete(view);
    view.containerEl.classList.remove(ACTIVE_CLASS, HIDE_PROPS_CLASS, CALLOUT_CARDS_CLASS);
    GEOMETRY_VARS.forEach((name) => view.containerEl.style.removeProperty(name));
    setReadingBottomPadding(view, true);
    this.properties.restore([view]);
    this.initials.clear(view);
    const sizer = this.sizerOf(view);
    if (!sizer) return;
    this.paginators.get(sizer)?.clear();
    this.unwatch(sizer);
  }

  private layoutActiveViews(): void {
    this.pruneClosedViews();
    const views = [...this.active];
    if (this.settings.propertiesMode === "collapse" && this.properties.collapse(views)) {
      this.cancelPendingFrame();
      const win = views[0]?.containerEl.win ?? window;
      const id = win.requestAnimationFrame(() => {
        this.pendingFrame = null;
        this.layoutActiveViews();
      });
      this.pendingFrame = { win, id };
      return;
    }
    views.forEach((view) => this.layoutView(view));
  }

  private layoutView(view: MarkdownView): void {
    const sizer = this.sizerOf(view);
    if (isVisible(view)) this.initials.sync(view, this.settings.initial ?? "off", sizer, () => (sizer ? this.paginatorFor(sizer).blocks() : []));
    if (!sizer) return;
    if (!isVisibleReadingView(view)) {
      this.unwatch(sizer);
      return;
    }
    const paginator = this.paginatorFor(sizer);
    paginator.apply(this.metrics, this.noteBlocks(view));
    if (paginator.isUnbroken()) this.unwatch(sizer);
    else this.watcherFor(sizer).track(paginator.blocks());
  }

  private noteBlocks(view: MarkdownView): number {
    return (view.file && this.app.metadataCache.getFileCache(view.file)?.sections?.length) ?? 0;
  }

  private unwatch(sizer: HTMLElement): void {
    this.watchers.get(sizer)?.dispose();
    this.watchers.delete(sizer);
  }

  private applyPresentation(view: MarkdownView): void {
    view.containerEl.classList.toggle(HIDE_PROPS_CLASS, this.settings.propertiesMode === "sidebar");
    view.containerEl.classList.toggle(CALLOUT_CARDS_CLASS, this.settings.calloutStyle === "cards");
  }

  private setGeometry(view: MarkdownView): void {
    const { pageWidthPx, pageHeightPx, marginPx, gapPx } = this.metrics;
    const values = [pageWidthPx, pageHeightPx, marginPx, gapPx];
    GEOMETRY_VARS.forEach((name, i) => view.containerEl.style.setProperty(name, `${values[i]}px`));
  }

  private paginatorFor(sizer: HTMLElement): Paginator {
    let paginator = this.paginators.get(sizer);
    if (!paginator) {
      paginator = new Paginator(sizer);
      this.paginators.set(sizer, paginator);
    }
    return paginator;
  }

  private watcherFor(sizer: HTMLElement): BlockWatcher {
    let watcher = this.watchers.get(sizer);
    if (!watcher) {
      watcher = new BlockWatcher(sizer, resizeObserverFor(sizer), () => this.requestLayout());
      this.watchers.set(sizer, watcher);
    }
    return watcher;
  }

  private pruneClosedViews(): void {
    this.active.forEach((view) => {
      if (view.containerEl.isConnected) return;
      this.active.delete(view);
      this.notes.delete(view);
      this.initials.clear(view);
    });
    this.watchers.forEach((watcher, sizer) => {
      if (sizer.isConnected) return;
      watcher.dispose();
      this.watchers.delete(sizer);
    });
  }

  private cancelPendingFrame(): void {
    if (this.pendingFrame === null) return;
    this.pendingFrame.win.cancelAnimationFrame(this.pendingFrame.id);
    this.pendingFrame = null;
  }

  private sizerOf(view: MarkdownView): HTMLElement | null {
    return view.previewMode.containerEl.querySelector<HTMLElement>(DOM.previewSizer);
  }
}

function isVisibleReadingView(view: MarkdownView): boolean {
  return view.getMode() === "preview" && isVisible(view);
}

function isVisible(view: MarkdownView): boolean {
  return view.containerEl.isConnected && view.containerEl.isShown();
}

function metricsFrom(settings: PagewiseSettings): PageMetrics {
  return resolveMetrics(pageSizeById(settings.pageSize), settings.marginMm, settings.gapPx);
}
