export interface BlockGeometry {
  top: number;
  height: number;
}

export interface LayoutInput {
  blocks: BlockGeometry[];
  contentHeight: number;
  breakHeight: number;
}

export interface LayoutPlan {
  breaksBefore: number[];
  tailPadding: number;
}

export function planLayout({ blocks, contentHeight, breakHeight }: LayoutInput): LayoutPlan {
  const breaksBefore = new Array<number>(blocks.length).fill(0);
  let shift = 0;
  let pageStart = 0;
  let lastBottom = 0;
  blocks.forEach((block, index) => {
    const top = block.top + shift;
    if (top - pageStart >= contentHeight && contentHeight > 0) {
      pageStart += Math.floor((top - pageStart) / contentHeight) * contentHeight;
    }
    const offsetOnPage = top - pageStart;
    const overflows = offsetOnPage + block.height > contentHeight;
    const canBreak = offsetOnPage > 0;
    if (overflows && canBreak) {
      const fill = contentHeight - offsetOnPage;
      const spacer = fill + breakHeight;
      breaksBefore[index] = spacer;
      shift += spacer;
      pageStart = top + spacer;
      lastBottom = pageStart + block.height;
      return;
    }
    lastBottom = top + block.height;
  });
  const usedOnLastPage = lastBottom - pageStart;
  const tailPadding =
    usedOnLastPage > 0
      ? Math.max(0, contentHeight - (usedOnLastPage % contentHeight || contentHeight))
      : contentHeight;
  return { breaksBefore, tailPadding };
}

export interface MeasuredChild {
  top: number;
  height: number;
  placeholder: boolean;
}

export interface SheetItem extends MeasuredChild {
  spacer: boolean;
}

export function withoutSpacers(items: readonly SheetItem[], contentTop: number): MeasuredChild[] {
  const natural: MeasuredChild[] = [];
  let shift = 0;
  let blockBottom = contentTop;
  let spacersTop: number | null = null;
  let spacersBottom = contentTop;
  for (const { top, height, placeholder, spacer } of items) {
    if (spacer) {
      spacersTop ??= top;
      spacersBottom = top + height;
      continue;
    }
    if (height > 0) {
      if (spacersTop !== null) shift += top - blockBottom - collapsedMargin(spacersTop - blockBottom, top - spacersBottom);
      spacersTop = null;
      blockBottom = top + height;
    }
    natural.push({ top: top - shift, height, placeholder });
  }
  return natural;
}

function collapsedMargin(above: number, below: number): number {
  return Math.max(0, above, below) + Math.min(0, above, below);
}

export function layoutBlocks(children: readonly MeasuredChild[], contentTop: number): { indexes: number[]; blocks: BlockGeometry[] } {
  let origin = contentTop;
  const indexes: number[] = [];
  const blocks: BlockGeometry[] = [];
  children.forEach((child, index) => {
    if (child.placeholder) {
      if (indexes.length === 0) origin = Math.max(origin, child.top + child.height);
      return;
    }
    if (child.height <= 0) return;
    indexes.push(index);
    blocks.push({ top: child.top - origin, height: child.height });
  });
  return { indexes, blocks };
}
