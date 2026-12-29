export function cardWeight(markdown: readonly string[]): number {
  const TITLE = 80;
  const PASSAGE = 40;
  return TITLE + markdown.reduce((sum, passage) => sum + PASSAGE + passage.length, 0);
}

export class ColumnBalance {
  private readonly heights: number[];

  constructor(columns: number) {
    this.heights = Array.from({ length: columns }, () => 0);
  }

  place(weight: number): number {
    let target = 0;
    this.heights.forEach((height, index) => {
      if (height < this.heights[target]) target = index;
    });
    this.heights[target] += weight;
    return target;
  }
}
