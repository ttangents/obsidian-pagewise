import type { SavedFace } from "./fontStore";

export interface FontChoice {
  title: string;
  headings: string;
}

export type FontState = "theme" | "ready" | "missing";

const TITLE_VAR = "--inline-title-font";
const HEADING_VARS = ["--h1-font", "--h2-font", "--h3-font", "--h4-font", "--h5-font", "--h6-font"] as const;
const EVERY_WEIGHT = "1 1000";

export class NoteFonts {
  private readonly saved = new Map<string, readonly SavedFace[]>();
  private readonly added = new Map<Document, Map<string, FontFace[]>>();
  private readonly styled = new Set<HTMLElement>();
  private disposed = false;
  private choice: FontChoice = { title: "", headings: "" };

  constructor(
    private readonly load: (family: string) => Promise<readonly SavedFace[] | null>,
    private readonly onChange: () => void
  ) {}

  async choose(choice: FontChoice): Promise<void> {
    this.choice = choice;
    const wanted = new Set([choice.title, choice.headings].filter((family) => family !== ""));
    for (const family of [...this.saved.keys()]) if (!wanted.has(family)) this.forget(family);
    for (const family of wanted) {
      if (this.saved.has(family)) continue;
      const faces = await this.load(family);
      if (this.disposed) return;
      if (faces && (this.choice.title === family || this.choice.headings === family)) this.saved.set(family, faces);
    }
    this.onChange();
  }

  state(family: string): FontState {
    if (family === "") return "theme";
    return this.saved.has(family) ? "ready" : "missing";
  }

  sync(panes: readonly HTMLElement[]): void {
    const current = new Set(panes);
    const documents = new Set(panes.map((pane) => pane.ownerDocument));
    [...this.added.keys()].filter((doc) => !documents.has(doc)).forEach((doc) => this.release(doc));
    this.styled.forEach((pane) => {
      if (!current.has(pane)) this.unstyle(pane);
    });
    panes.forEach((pane) => {
      this.addFaces(pane.ownerDocument);
      this.styled.add(pane);
      setFont(pane, [TITLE_VAR], this.stack(this.choice.title));
      setFont(pane, HEADING_VARS, this.stack(this.choice.headings));
    });
  }

  dispose(): void {
    this.disposed = true;
    [...this.styled].forEach((pane) => this.unstyle(pane));
    [...this.saved.keys()].forEach((family) => this.forget(family));
    this.added.clear();
  }

  private stack(family: string): string | null {
    return this.saved.has(family) ? `"${cssName(family)}", var(--font-text)` : null;
  }

  private addFaces(doc: Document): void {
    const win = doc.defaultView;
    if (!win) return;
    const families = this.added.get(doc) ?? new Map<string, FontFace[]>();
    this.added.set(doc, families);
    this.saved.forEach((saved, family) => {
      if (families.has(family)) return;
      const faces = saved.map(({ range, data }) => new win.FontFace(cssName(family), data, { weight: EVERY_WEIGHT, ...(range ? { unicodeRange: range } : {}) }));
      families.set(family, faces);
      faces.forEach((face) => {
        doc.fonts.add(face);
        face.load().then(this.onChange, () => undefined);
      });
    });
  }

  private forget(family: string): void {
    this.saved.delete(family);
    this.added.forEach((families, doc) => {
      families.get(family)?.forEach((face) => doc.fonts.delete(face));
      families.delete(family);
    });
  }

  private release(doc: Document): void {
    this.added.get(doc)?.forEach((faces) => faces.forEach((face) => doc.fonts.delete(face)));
    this.added.delete(doc);
  }

  private unstyle(pane: HTMLElement): void {
    this.styled.delete(pane);
    setFont(pane, [TITLE_VAR, ...HEADING_VARS], null);
  }
}

function cssName(family: string): string {
  return `Pagewise ${family}`;
}

function setFont(pane: HTMLElement, names: readonly string[], value: string | null): void {
  for (const name of names) {
    if (value === null) pane.style.removeProperty(name);
    else if (pane.style.getPropertyValue(name) !== value) pane.style.setProperty(name, value);
  }
}
