import type { InitialParams } from "./params";

export class Ink {
  readonly gl: WebGL2RenderingContext;
  render(coverage: OffscreenCanvas, params: InitialParams, seed: number, view: null, clear: boolean): OffscreenCanvas;
}
