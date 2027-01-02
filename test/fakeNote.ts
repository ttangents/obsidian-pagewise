type Child = FakeNode | string;

interface FakeText {
  nodeType: 3;
  textContent: string;
}

export class FakeNode {
  readonly nodeType = 1;
  readonly tagName: string;
  readonly classes: Set<string>;
  readonly childNodes: (FakeNode | FakeText)[];
  readonly vars = new Map<string, string>();
  readonly style = {
    height: "",
    marginBottom: "",
    getPropertyValue: (name: string) => this.vars.get(name) ?? "",
    setProperty: (name: string, value: string) => void this.vars.set(name, value),
    removeProperty: (name: string) => void this.vars.delete(name),
  };
  readonly classList = {
    contains: (name: string) => this.classes.has(name),
    add: (...names: string[]) => names.forEach((name) => this.classes.add(name)),
    remove: (...names: string[]) => names.forEach((name) => this.classes.delete(name)),
  };
  parent: FakeNode | null = null;
  height = 100;
  win: object = { getComputedStyle: () => ({ lineHeight: "25px", fontSize: "14px", getPropertyValue: () => "" }) };

  constructor(tag: string, readonly attributes: Record<string, string> = {}, children: Child[] = []) {
    this.tagName = tag.toUpperCase();
    this.classes = new Set((attributes.class ?? "").split(" ").filter(Boolean));
    this.childNodes = children.map((child) => (typeof child === "string" ? { nodeType: 3, textContent: child } : child));
    this.elements().forEach((el) => (el.parent = this));
  }

  get textContent(): string {
    return this.childNodes.map((child) => child.textContent).join("");
  }

  get firstElementChild(): FakeNode | null {
    return this.elements()[0] ?? null;
  }

  get childElementCount(): number {
    return this.elements().length;
  }

  elements(): FakeNode[] {
    return this.childNodes.filter((child): child is FakeNode => child instanceof FakeNode);
  }

  getAttribute(name: string): string | null {
    return this.attributes[name] ?? null;
  }

  getBoundingClientRect(): { height: number } {
    return { height: this.height };
  }

  matches(selector: string): boolean {
    return selector.split(",").some((part) => {
      const [, tag = "", classes = ""] = /^\s*([a-z0-9]*)((?:\.[\w-]+)*)\s*$/.exec(part) ?? assertSimple(part);
      return (tag === "" || tag.toUpperCase() === this.tagName) && classes.split(".").filter(Boolean).every((name) => this.classes.has(name));
    });
  }

  closest(selector: string): FakeNode | null {
    return this.matches(selector) ? this : this.parent?.closest(selector) ?? null;
  }

  querySelectorAll(selector: string): FakeNode[] {
    return this.elements().flatMap((el) => [...(el.matches(selector) ? [el] : []), ...el.querySelectorAll(selector)]);
  }

  querySelector(selector: string): FakeNode | null {
    return this.querySelectorAll(selector.replace(":scope > ", ""))[0] ?? null;
  }
}

function assertSimple(part: string): never {
  throw new Error(`the fake note does not understand "${part}"`);
}

export const node = (tag: string, attributes: Record<string, string> = {}, ...children: Child[]) => new FakeNode(tag, attributes, children);
