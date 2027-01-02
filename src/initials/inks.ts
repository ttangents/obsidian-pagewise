export interface Inks {
  accent: string;
  muted: string;
  paper: string;
}

const FALLBACK: Inks = { accent: "#5b6ee1", muted: "#6b6b6b", paper: "#ffffff" };

export class InkReader {
  private readonly context = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
  private readonly known = new Map<string, string>();

  read(el: HTMLElement): Inks {
    const style = el.win.getComputedStyle(el);
    return {
      accent: this.toHex(style.getPropertyValue("--interactive-accent"), FALLBACK.accent),
      muted: this.toHex(style.getPropertyValue("--text-muted"), FALLBACK.muted),
      paper: this.toHex(style.getPropertyValue("--background-primary"), FALLBACK.paper),
    };
  }

  private toHex(color: string, fallback: string): string {
    const known = this.known.get(color);
    if (known !== undefined) return known;
    const { context } = this;
    if (!context) return fallback;
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = fallback;
    context.fillStyle = color.trim();
    context.fillRect(0, 0, 1, 1);
    const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
    const hex = `#${[red, green, blue].map((value) => value.toString(16).padStart(2, "0")).join("")}`;
    this.known.set(color, hex);
    return hex;
  }
}
