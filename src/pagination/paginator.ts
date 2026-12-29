import { layoutBlocks, planLayout, withoutSpacers, type SheetItem } from "./layoutEngine";
import type { PageMetrics } from "./pageSizes";
import { DOM } from "../obsidianDom";

const BREAK_CLASS = "pagewise-break";
const TAIL_CLASS = "pagewise-tail";
export const UNBROKEN_CLASS = "pagewise-unbroken";
export const MAX_LAYOUT_BLOCKS = 1500;

function isSpacer(el: HTMLElement): boolean {
  return el.classList.contains(BREAK_CLASS) || el.classList.contains(TAIL_CLASS);
}

function measure(el: HTMLElement): SheetItem {
  const { top, height } = el.getBoundingClientRect();
  return { top, height, placeholder: el.matches(DOM.previewPusher), spacer: isSpacer(el) };
}

export class Paginator {
  private lastKey: string | null = null;
  private readonly ids = new WeakMap<HTMLElement, number>();
  private nextId = 0;

  constructor(private readonly sizer: HTMLElement) {}

  apply(metrics: PageMetrics, noteBlocks = 0): void {
    const items = this.items();
    const children = items.filter((el) => !isSpacer(el));
    if (Math.max(noteBlocks, children.length) > MAX_LAYOUT_BLOCKS) {
      this.leaveUnbroken(items.length > children.length);
      return;
    }
    const measured = items.map((el) => measure(el));
    const key = this.layoutKey(children, measured, metrics);
    if (key === this.lastKey && items.some((el) => el.classList.contains(TAIL_CLASS))) return;
    const contentTop = this.sizer.getBoundingClientRect().top + this.contentInset();
    this.clear();
    if (children.length === 0) return;
    const { indexes, blocks } = layoutBlocks(withoutSpacers(measured, contentTop), contentTop);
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
    this.sizer.classList.remove(UNBROKEN_CLASS);
    this.sizer
      .querySelectorAll(`:scope > .${BREAK_CLASS}, :scope > .${TAIL_CLASS}`)
      .forEach((el) => el.remove());
  }

  isUnbroken(): boolean {
    return this.sizer.classList.contains(UNBROKEN_CLASS);
  }

  blocks(): HTMLElement[] {
    return this.items().filter((el) => !isSpacer(el));
  }

  private leaveUnbroken(hasSpacers: boolean): void {
    if (hasSpacers) this.clear();
    this.lastKey = null;
    this.sizer.classList.add(UNBROKEN_CLASS);
  }

  private items(): HTMLElement[] {
    return Array.from(this.sizer.children).filter((el): el is HTMLElement => el.instanceOf(HTMLElement));
  }

  private layoutKey(children: readonly HTMLElement[], measured: readonly SheetItem[], metrics: PageMetrics): string {
    const heights = measured.filter((item) => !item.spacer).map((item) => Math.round(item.height));
    const ids = children.map((el, index) => `${this.childId(el)}:${heights[index]}`);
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
