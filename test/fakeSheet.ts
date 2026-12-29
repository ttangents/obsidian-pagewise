export interface FakeBlock {
  height: number;
  marginTop?: number;
  marginBottom?: number;
  classes?: string[];
}

export class FakeElement {
  readonly style: Record<string, string> = {};
  readonly dataset: Record<string, string> = {};
  parent: FakeSheet | null = null;
  readonly classes: Set<string>;
  readonly classList = {
    contains: (name: string) => this.classes.has(name),
    add: (name: string) => void this.classes.add(name),
    remove: (name: string) => void this.classes.delete(name),
    toggle: (name: string, on: boolean) => void (on ? this.classes.add(name) : this.classes.delete(name)),
  };

  constructor(readonly block: FakeBlock) {
    this.classes = new Set(block.classes ?? []);
  }

  get height(): number {
    return this.style.height ? parseFloat(this.style.height) : this.block.height;
  }

  instanceOf(): boolean {
    return true;
  }

  matches(selector: string): boolean {
    return this.classes.has(selector.slice(1));
  }

  getBoundingClientRect(): { top: number; height: number; bottom: number } {
    this.parent!.log.push("read");
    const top = this.parent!.topOf(this);
    return { top, height: this.height, bottom: top + this.height };
  }

  before(el: FakeElement): void {
    this.parent!.move(el, this);
  }

  remove(): void {
    this.parent!.take(this);
  }
}

export class FakeSheet {
  readonly children: FakeElement[] = [];
  readonly log: ("read" | "write")[] = [];
  readonly classes = new Set<string>();
  readonly classList = {
    contains: (name: string) => this.classes.has(name),
    add: (name: string) => void this.classes.add(name),
    remove: (name: string) => void this.classes.delete(name),
    toggle: (name: string, on: boolean) => void (on ? this.classes.add(name) : this.classes.delete(name)),
  };
  readonly clientWidth = 700;
  isConnected = true;
  readonly win = { getComputedStyle: () => ({ paddingTop: "96px" }) };

  constructor(blocks: FakeBlock[]) {
    blocks.forEach((block) => this.append(new FakeElement(block)));
  }

  append(el: FakeElement): void {
    el.parent = this;
    this.children.push(el);
  }

  move(el: FakeElement, reference: FakeElement): void {
    this.log.push("write");
    this.children.splice(this.children.indexOf(el), 1);
    this.children.splice(this.children.indexOf(reference), 0, el);
  }

  take(el: FakeElement): void {
    this.log.push("write");
    this.children.splice(this.children.indexOf(el), 1);
  }

  createDiv({ cls, attr }: { cls: string; attr: Record<string, string> }): FakeElement {
    this.log.push("write");
    const el = new FakeElement({ height: 0, classes: [cls] });
    el.dataset.page = attr["data-page"];
    this.append(el);
    return el;
  }

  getBoundingClientRect(): { top: number } {
    this.log.push("read");
    return { top: 0 };
  }

  querySelectorAll(selector: string): FakeElement[] {
    const names = selector.split(",").map((part) => part.trim().replace(":scope > .", ""));
    return this.children.filter((child) => names.some((name) => child.classes.has(name)));
  }

  querySelector(selector: string): FakeElement | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }

  topOf(target: FakeElement): number {
    let bottom = 96;
    let margin = 0;
    for (const child of this.children) {
      const top = bottom + Math.max(margin, child.block.marginTop ?? 0);
      if (child === target) return top;
      if (child.height === 0) {
        margin = Math.max(margin, child.block.marginTop ?? 0, child.block.marginBottom ?? 0);
        continue;
      }
      bottom = top + child.height;
      margin = child.block.marginBottom ?? 0;
    }
    throw new Error("not on this sheet");
  }

  spacers(): string[] {
    return this.children.flatMap((child, index) =>
      child.classes.has("pagewise-break") || child.classes.has("pagewise-tail")
        ? [`${[...child.classes][0]}@${index}:${Math.round(parseFloat(child.style.height))}:p${child.dataset.page}`]
        : []
    );
  }

  asElement(): HTMLElement {
    return this as unknown as HTMLElement;
  }
}
