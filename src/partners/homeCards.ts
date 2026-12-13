import type { EventRef } from "obsidian";
import { readBackgrounds, type Background } from "../appearance/backgrounds";

/**
 * Pagewise's side of Home Cards' API (D29): the canvas patterns. Home Cards owns
 * the patterns and lends them; without Home Cards, Pagewise offers no Background
 * button and paints the plain canvas. The connection follows the handshake
 * shared by this family of plugins, and every
 * call into Home Cards is guarded, so a failure there costs only the patterns.
 */

/** Home Cards' workspace events. `changed` says its list of backgrounds changed. */
export const HOME_CARDS_EVENTS = {
  ready: "home-cards:ready",
  request: "home-cards:request",
  unload: "home-cards:unload",
  changed: "home-cards:changed",
} as const;

/** One background as Home Cards' API describes it. */
export interface HomeCardsBackground {
  id: string;
  label: string;
  /** Image URLs: inline images, or files Obsidian serves (`app://`). */
  light: string;
  dark: string;
  /** Home Cards' own veil for each theme, from 0 to 1. */
  veil: { light: number; dark: number };
  /** Version 2 only: every id that picks this background, its own id first. */
  ids?: string[];
}

/**
 * The part of Home Cards' API Pagewise uses. Version 2 lends a light and dark
 * pair of pictures as one background; version 1, from Home Cards before
 * 1.44.0, lends each picture on its own.
 */
export interface HomeCardsApi {
  readonly version: 1 | 2;
  /** The backgrounds Home Cards offers, in its picker's order. */
  backgrounds(): HomeCardsBackground[];
}

/** Where the partner stands: not installed, connected, or installed with an API this Pagewise cannot use. */
export type PartnerStatus = "absent" | "available" | "incompatible";

/** The part of Obsidian's workspace events the connection uses. */
export interface EventBus {
  on(name: string, callback: (...data: unknown[]) => unknown): EventRef;
  trigger(name: string, ...data: unknown[]): void;
}

type Warn = (message: string, detail?: unknown) => void;

/** Holds the backgrounds Home Cards currently lends, and says when they change. */
export class HomeCardsBackgrounds {
  private api: HomeCardsApi | null = null;
  /** Version 1, kept when version 2 is in use, for the case where version 2 cannot list. */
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

  /** Listens for Home Cards. The caller registers each reference with registerEvent, then calls request(). */
  listen(): EventRef[] {
    return [
      // Home Cards passes version 1, then version 2 from 1.44.0 on, each in its own slot.
      this.bus.on(HOME_CARDS_EVENTS.ready, (v1: unknown, v2: unknown) => this.connect(v1, v2)),
      this.bus.on(HOME_CARDS_EVENTS.unload, () => this.disconnect()),
      this.bus.on(HOME_CARDS_EVENTS.changed, () => {
        if (this.api) this.reload();
      }),
    ];
  }

  /** Asks Home Cards to announce itself, for the case where it loaded first. */
  request(): void {
    this.bus.trigger(HOME_CARDS_EVENTS.request);
  }

  get status(): PartnerStatus {
    return this.state;
  }

  /** The backgrounds on offer, in Home Cards' order; empty unless Home Cards is connected. */
  list(): readonly Background[] {
    return this.current;
  }

  /**
   * The background with this id, or null when Home Cards does not offer it now.
   * An id that only picks a background, such as the dark picture of a pair, finds it too.
   */
  find(id: string): Background | null {
    return this.current.find((background) => background.id === id) ?? this.current.find((background) => background.ids.includes(id)) ?? null;
  }

  /** The id the palette marks for a stored choice: the background it picks, or the choice itself when none does. */
  selected(stored: string): string {
    return this.find(stored)?.id ?? stored;
  }

  /** Forgets Home Cards without announcing a change: Pagewise is unloading. */
  dispose(): void {
    this.api = null;
    this.fallback = null;
    this.current = [];
    this.state = "absent";
  }

  /** Takes version 2 from the second slot when it is usable, otherwise version 1 from the first. */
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

  /** The API's list, or null when it throws or returns something other than a list. */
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
