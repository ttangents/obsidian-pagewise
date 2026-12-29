import type { EventRef } from "obsidian";
import { readBackgrounds, type Background } from "../appearance/backgrounds";

export const HOME_CARDS_EVENTS = {
  ready: "home-cards:ready",
  request: "home-cards:request",
  unload: "home-cards:unload",
  changed: "home-cards:changed",
} as const;

export interface HomeCardsBackground {
  id: string;
  label: string;
  light: string;
  dark: string;
  veil: { light: number; dark: number };
  ids?: string[];
}

export interface HomeCardsApi {
  readonly version: 1 | 2;
  backgrounds(): HomeCardsBackground[];
}

export type PartnerStatus = "absent" | "available" | "incompatible";

export interface EventBus {
  on(name: string, callback: (...data: unknown[]) => unknown): EventRef;
  trigger(name: string, ...data: unknown[]): void;
}

type Warn = (message: string, detail?: unknown) => void;

export class HomeCardsBackgrounds {
  private api: HomeCardsApi | null = null;
  private fallback: HomeCardsApi | null = null;
  private current: Background[] = [];
  private state: PartnerStatus = "absent";
  private warnedVersion = false;
  private warnedCall = false;

  constructor(
    private readonly bus: EventBus,
    private readonly onChange: () => void,
    private readonly warn: Warn = (message, detail) => console.warn(message, detail ?? "")
  ) {}

  listen(): EventRef[] {
    return [
      this.bus.on(HOME_CARDS_EVENTS.ready, (v1: unknown, v2: unknown) => this.connect(v1, v2)),
      this.bus.on(HOME_CARDS_EVENTS.unload, () => this.disconnect()),
      this.bus.on(HOME_CARDS_EVENTS.changed, () => {
        if (this.api) this.reload();
      }),
    ];
  }

  request(): void {
    this.bus.trigger(HOME_CARDS_EVENTS.request);
  }

  get status(): PartnerStatus {
    return this.state;
  }

  list(): readonly Background[] {
    return this.current;
  }

  find(id: string): Background | null {
    return this.current.find((background) => background.id === id) ?? this.current.find((background) => background.ids.includes(id)) ?? null;
  }

  selected(stored: string): string {
    return this.find(stored)?.id ?? stored;
  }

  dispose(): void {
    this.api = null;
    this.fallback = null;
    this.current = [];
    this.state = "absent";
  }

  private connect(v1: unknown, v2: unknown): void {
    const first = isHomeCardsApi(v1, 1) ? v1 : null;
    const announced = isHomeCardsApi(v2, 2) ? v2 : first;
    const fallback = announced === first ? null : first;
    if (announced !== null && announced === this.api && fallback === this.fallback) return;
    if (!announced) {
      this.api = null;
      this.fallback = null;
      this.current = [];
      this.state = "incompatible";
      if (!this.warnedVersion) {
        this.warnedVersion = true;
        this.warn("Pagewise: this version of Pagewise does not support the installed Home Cards, so backgrounds are off.");
      }
      this.onChange();
      return;
    }
    this.api = announced;
    this.fallback = fallback;
    this.state = "available";
    this.reload();
  }

  private disconnect(): void {
    if (this.state === "absent") return;
    this.api = null;
    this.fallback = null;
    this.current = [];
    this.state = "absent";
    this.onChange();
  }

  private reload(): void {
    if (!this.api) return;
    let raw = this.listFrom(this.api);
    if (raw === null && this.fallback) raw = this.listFrom(this.fallback);
    this.current = readBackgrounds(raw ?? []);
    this.onChange();
  }

  private listFrom(api: HomeCardsApi): unknown[] | null {
    try {
      const raw: unknown = api.backgrounds();
      if (Array.isArray(raw)) return raw as unknown[];
      this.warnCall("not a list");
    } catch (error) {
      this.warnCall(error);
    }
    return null;
  }

  private warnCall(detail: unknown): void {
    if (this.warnedCall) return;
    this.warnedCall = true;
    this.warn("Pagewise: Home Cards could not list its backgrounds; Pagewise carried on without them.", detail);
  }
}

function isHomeCardsApi(value: unknown, version: 1 | 2): value is HomeCardsApi {
  if (typeof value !== "object" || value === null) return false;
  const api = value as Record<string, unknown>;
  return api.version === version && typeof api.backgrounds === "function";
}
