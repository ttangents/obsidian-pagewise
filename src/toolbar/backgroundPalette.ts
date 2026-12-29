import { setTooltip } from "obsidian";
import { PLAIN, type Background } from "../appearance/backgrounds";
import { showPattern } from "../appearance/patternStyle";
import type { PartnerStatus } from "../partners/homeCards";

export interface BackgroundChoice {
  current(): string;
  choose(id: string): void;
  matches(): boolean;
  setMatch(on: boolean): void;
  offered(): { status: PartnerStatus; backgrounds: readonly Background[] };
}

export class BackgroundPalette {
  private panel: HTMLElement | null = null;
  private items: { id: string; button: HTMLElement; face: HTMLElement; background: Background | null }[] = [];
  private readonly onPointerDown = (event: PointerEvent) => {
    const target = event.target as Node | null;
    if (!this.panel || !target) return;
    if (this.panel.contains(target) || this.toggle.contains(target)) return;
    this.close(false);
  };
  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !this.panel) return;
    event.preventDefault();
    event.stopPropagation();
    this.close(true);
  };

  constructor(
    private readonly host: HTMLElement,
    private readonly toggle: HTMLElement,
    private readonly choice: BackgroundChoice,
    private readonly refocus: () => void = () => this.toggle.focus()
  ) {}

  get isOpen(): boolean {
    return this.panel !== null;
  }

  open(): void {
    if (this.panel) return;
    const doc = this.host.ownerDocument;
    const panel = this.host.createDiv({ cls: "pagewise-palette", attr: { role: "dialog", "aria-label": "Background" } });
    const { status, backgrounds } = this.choice.offered();
    if (status === "incompatible") {
      panel.createEl("p", {
        cls: "pagewise-palette-note",
        text: "This version of Pagewise does not support the installed Home Cards. Update Pagewise to use its backgrounds.",
      });
    } else {
      const grid = panel.createDiv({ cls: "pagewise-swatches", attr: { role: "radiogroup", "aria-label": "Background" } });
      grid.addEventListener("keydown", (event) => this.onArrow(event));
      const choices: { id: string; label: string; background: Background | null }[] = [
        { id: PLAIN, label: "Plain", background: null },
        ...backgrounds.map((background) => ({ id: background.id, label: background.label, background })),
      ];
      this.items = choices.map(({ id, label, background }) => {
        const button = grid.createEl("button", { cls: "pagewise-swatch-item", attr: { type: "button", role: "radio" } });
        const face = button.createDiv({ cls: "pagewise-swatch" });
        button.createDiv({ cls: "pagewise-swatch-label", text: label });
        setTooltip(button, label);
        button.addEventListener("click", () => this.pick(id));
        return { id, button, face, background };
      });
      this.preview(this.choice.matches());
      this.addMatchOption(panel);
    }
    this.panel = panel;
    this.paint();
    this.toggle.setAttribute("aria-expanded", "true");
    doc.addEventListener("pointerdown", this.onPointerDown, true);
    doc.addEventListener("keydown", this.onKeyDown, true);
    const selected = this.items.find((item) => item.button.tabIndex === 0)?.button;
    if (selected) selected.focus();
    else {
      panel.tabIndex = -1;
      panel.focus();
    }
  }

  close(refocus: boolean): void {
    if (!this.panel) return;
    const doc = this.host.ownerDocument;
    doc.removeEventListener("pointerdown", this.onPointerDown, true);
    doc.removeEventListener("keydown", this.onKeyDown, true);
    this.panel.remove();
    this.panel = null;
    this.items = [];
    this.toggle.setAttribute("aria-expanded", "false");
    if (refocus) this.refocus();
  }

  paint(): void {
    const stored = this.choice.current();
    const current = this.items.some((item) => item.id === stored) ? stored : PLAIN;
    this.items.forEach(({ id, button }) => {
      const on = id === current;
      button.setAttribute("aria-checked", String(on));
      button.tabIndex = on ? 0 : -1;
    });
  }

  private preview(matchHomeCards: boolean): void {
    this.items.forEach(({ face, background }) => showPattern(face, background, matchHomeCards));
  }

  private addMatchOption(panel: HTMLElement): void {
    const label = panel.createEl("label", { cls: "pagewise-palette-match" });
    const box = label.createEl("input", { attr: { type: "checkbox" } });
    box.checked = this.choice.matches();
    label.createSpan({ text: "Match Home Cards" });
    setTooltip(label, "Show patterns as strongly as Home Cards does, on the note background color");
    box.addEventListener("change", () => {
      this.choice.setMatch(box.checked);
      this.preview(box.checked);
    });
  }

  private pick(id: string): void {
    if (id !== this.choice.current()) this.choice.choose(id);
    this.paint();
  }

  private onArrow(event: KeyboardEvent): void {
    const index = this.items.findIndex((item) => item.button === event.target);
    if (index < 0) return;
    const columns = this.columns();
    const step =
      event.key === "ArrowRight" ? 1
      : event.key === "ArrowLeft" ? -1
      : event.key === "ArrowDown" ? columns
      : event.key === "ArrowUp" ? -columns
      : 0;
    if (step === 0) return;
    event.preventDefault();
    const next = this.items[Math.min(this.items.length - 1, Math.max(0, index + step))];
    this.pick(next.id);
    next.button.focus();
  }

  private columns(): number {
    const top = this.items[0]?.button.offsetTop;
    const count = this.items.filter((item) => item.button.offsetTop === top).length;
    return Math.max(1, count);
  }
}
