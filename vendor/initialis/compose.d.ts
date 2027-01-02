import type { InitialParams } from "./params";

export type LetterOutlines = { upm: number } & Record<string, unknown>;
export interface Scene {
  readonly seed: number;
}
export class Painter {
  constructor(size: number);
  readonly main: OffscreenCanvas;
}
export function buildScene(params: InitialParams, letters: LetterOutlines, options: { quality: number; budget: number }): Scene;
export function paintScene(scene: Scene, params: InitialParams, painter: Painter): void;
