export interface SizeObserver {
  observe(target: Element): void;
  unobserve(target: Element): void;
  disconnect(): void;
}

export interface SizeEntry {
  target: Element;
  width: number;
  height: number;
}

export type SizeObserverFactory = (callback: (entries: readonly SizeEntry[]) => void) => SizeObserver;

const TOLERANCE_PX = 0.5;

export class BlockWatcher {
  private readonly observer: SizeObserver;
  private readonly sizes = new Map<Element, number>();
  private blocks = new Set<Element>();

  constructor(
    private readonly sheet: Element,
    createObserver: SizeObserverFactory,
    private readonly onChange: () => void
  ) {
    this.observer = createObserver((entries) => this.notified(entries));
    this.observer.observe(sheet);
  }

  track(blocks: readonly Element[]): void {
    const next = new Set(blocks);
    this.blocks.forEach((block) => {
      if (next.has(block)) return;
      this.observer.unobserve(block);
      this.sizes.delete(block);
    });
    next.forEach((block) => {
      if (!this.blocks.has(block)) this.observer.observe(block);
    });
    this.blocks = next;
  }

  dispose(): void {
    this.observer.disconnect();
    this.sizes.clear();
    this.blocks.clear();
  }

  private notified(entries: readonly SizeEntry[]): void {
    let moved = false;
    for (const { target, width, height } of entries) {
      const size = target === this.sheet ? width : height;
      const previous = this.sizes.get(target);
      this.sizes.set(target, size);
      if (previous !== undefined && Math.abs(size - previous) > TOLERANCE_PX) moved = true;
    }
    if (moved) this.onChange();
  }
}

export function resizeObserverFor(el: Element): SizeObserverFactory {
  const Observer = el.ownerDocument.defaultView?.ResizeObserver ?? ResizeObserver;
  return (callback) =>
    new Observer((entries) =>
      callback(
        entries.map((entry) => {
          const box = entry.borderBoxSize?.[0];
          return {
            target: entry.target,
            width: box?.inlineSize ?? entry.contentRect.width,
            height: box?.blockSize ?? entry.contentRect.height,
          };
        })
      )
    );
}
