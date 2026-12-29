import { validateToolbarItem, type PagewiseApi, type PagewiseToolbarItem } from "./extensionApi";

type Warn = (message: string, detail?: unknown) => void;

export class ToolbarRegistry {
  private readonly entries = new Map<string, { item: PagewiseToolbarItem; token: object }>();
  private readonly listeners = new Set<() => void>();
  private readonly warned = new Set<string>();
  private closed = false;

  constructor(private readonly warn: Warn = (message, detail) => console.warn(message, detail ?? "")) {}

  register(input: unknown): () => void {
    try {
      return this.add(input);
    } catch (error) {
      this.warn("Pagewise: a toolbar item was not added because reading it failed.", error);
      return noop;
    }
  }

  private add(input: unknown): () => void {
    if (this.closed) return noop;
    const result = validateToolbarItem(input);
    if ("error" in result) {
      this.warn(`Pagewise: a toolbar item was not added because ${result.error}.`);
      return noop;
    }
    const token = {};
    this.entries.set(result.item.id, { item: result.item, token });
    this.changed();
    return () => {
      const entry = this.entries.get(result.item.id);
      if (!entry || entry.token !== token) return;
      this.entries.delete(result.item.id);
      this.changed();
    };
  }

  get isOpen(): boolean {
    return !this.closed;
  }

  items(): PagewiseToolbarItem[] {
    return [...this.entries.values()].map((entry) => entry.item);
  }

  call<T>(id: string, hook: string, fn: () => T, fallback: T, async = false): T {
    try {
      const result = fn();
      if (isThenable(result)) {
        result.then(undefined, (error: unknown) => this.failed(id, hook, error));
        if (!async) {
          this.failed(id, hook, new Error(`${hook} returned a promise; it must answer at once`));
          return fallback;
        }
      }
      return result;
    } catch (error) {
      this.failed(id, hook, error);
      return fallback;
    }
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  close(): void {
    this.closed = true;
    this.entries.clear();
    this.listeners.clear();
  }

  private failed(id: string, hook: string, error: unknown): void {
    const key = `${id}\u0000${hook}`;
    if (this.warned.has(key)) return;
    this.warned.add(key);
    this.warn(`Pagewise: toolbar item "${id}" failed in ${hook}; Pagewise carried on without it.`, error);
  }

  private changed(): void {
    this.listeners.forEach((listener) => listener());
  }
}

export function createApi(registry: ToolbarRegistry, refresh: () => void): PagewiseApi {
  return Object.freeze({
    version: 1 as const,
    registerToolbarItem: (item: PagewiseToolbarItem) => registry.register(item),
    refreshToolbar: () => {
      if (registry.isOpen) refresh();
    },
  });
}

function noop(): void {}

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return typeof value === "object" && value !== null && typeof (value as { then?: unknown }).then === "function";
}
