import { layoutBlocks, planLayout } from "./layoutEngine";
import type { PageMetrics } from "./pageSizes";
import { DOM } from "../obsidianDom";

const BREAK_CLASS = "pagewise-break";
const TAIL_CLASS = "pagewise-tail";

export class Paginator {
  private lastKey: string | null = null;
  private readonly ids = new WeakMap<HTMLElement, number>();
  private nextId = 0;

  constructor(private readonly sizer: HTMLElement) {}

  apply(metrics: PageMetrics): void {
    const children = this.blocks();
    const key = this.layoutKey(children, metrics);
    if (key === this.lastKey && this.hasSpacers()) return;
    this.clear();
    if (children.length === 0) return;
    const contentTop = this.sizer.getBoundingClientRect().top + this.contentInset();
    const { indexes, blocks } = layoutBlocks(
      children.map((el) => {
        const rect = el.getBoundingClientRect();
        return { top: rect.top, height: rect.height, placeholder: el.matches(DOM.previewPusher) };
      }),
      contentTop
    );
    const plan = planLayout({
      blocks,
      contentHeight: metrics.contentHeightPx,
      breakHeight: 2 * metrics.marginPx + metrics.gapPx,
    });
    let page = 0;
    plan.breaksBefore.forEach((height, index) => {
      if (height <= 0) return;
      page += 1;
      children[indexes[index]].before(this.spacer(BREAK_CLASS, height, page));
    });
    this.spacer(TAIL_CLASS, plan.tailPadding + metrics.marginPx, page + 1);
    this.lastKey = key;
  }

  clear(): void {
    this.lastKey = null;
    this.sizer
      .querySelectorAll(`:scope > .${BREAK_CLASS}, :scope > .${TAIL_CLASS}`)
      .forEach((el) => el.remove());
  }

  blocks(): HTMLElement[] {
    return Array.from(this.sizer.children).filter(
      (el): el is HTMLElement =>
        el.instanceOf(HTMLElement) && !el.classList.contains(BREAK_CLASS) && !el.classList.contains(TAIL_CLASS)
    );
  }

  private hasSpacers(): boolean {
    return this.sizer.querySelector(`:scope > .${TAIL_CLASS}`) !== null;
  }

  private layoutKey(children: readonly HTMLElement[], metrics: PageMetrics): string {
    const ids = children.map((el) => `${this.childId(el)}:${Math.round(el.getBoundingClientRect().height)}`);
    return JSON.stringify([this.sizer.clientWidth, metrics, ids]);
  }

  private childId(el: HTMLElement): number {
    let id = this.ids.get(el);
    if (id === undefined) {
      id = this.nextId++;
      this.ids.set(el, id);
    }
    return id;
  }

  private contentInset(): number {
    return parseFloat(this.sizer.win.getComputedStyle(this.sizer).paddingTop) || 0;
  }

  private spacer(className: string, height: number, pageNumber: number): HTMLElement {
    const spacer = this.sizer.createDiv({ cls: className, attr: { "data-page": String(pageNumber) } });
    spacer.style.height = `${height}px`;
    return spacer;
  }
}
