import { buildScene, paintScene, Painter } from "../../vendor/initialis/compose.js";
import { Ink } from "../../vendor/initialis/ink.js";
import { DEFAULTS } from "../../vendor/initialis/params.js";
import letters from "./letters.json";
import { RECIPES } from "./recipes";

export interface InitialDesign {
  letter: string;
  style: number;
  seed: number;
  sizePx: number;
  accent: string;
  muted: string;
  paper: string;
}

const GROWTH_BUDGET = 1500;
const MAX_SEED = 1_000_000;

export const drawsLetter = (letter: string): boolean => letter.length === 1 && letter in letters;

export function randomStyle(random: () => number = Math.random): { style: number; seed: number } {
  return { style: Math.floor(random() * RECIPES.length), seed: 1 + Math.floor(random() * MAX_SEED) };
}

export class InitialPress {
  private ink: Ink | null = null;

  async draw(design: InitialDesign): Promise<Blob | null> {
    try {
      const { letter, style, seed, sizePx, accent, muted, paper } = design;
      const params = { ...DEFAULTS, ...RECIPES[style], text: letter, seed, inkA: accent, inkB: muted, inkC: muted, paper };
      const scene = buildScene(params, letters, { quality: 1, budget: GROWTH_BUDGET });
      const painter = new Painter(sizePx);
      paintScene(scene, params, painter);
      const ink = this.readyInk();
      const printed = ink.render(painter.main, params, scene.seed, null, true);
      const copy = new OffscreenCanvas(sizePx, sizePx);
      copy.getContext("2d")?.drawImage(printed, 0, 0);
      return ink.gl.isContextLost() ? null : await copy.convertToBlob({ type: "image/png" });
    } catch (error) {
      console.error("Pagewise could not draw an initial", error);
      return null;
    }
  }

  dispose(): void {
    this.ink?.gl.getExtension("WEBGL_lose_context")?.loseContext();
    this.ink = null;
  }

  private readyInk(): Ink {
    if (!this.ink || this.ink.gl.isContextLost()) this.ink = new Ink();
    return this.ink;
  }
}
