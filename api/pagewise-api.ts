/**
 * License: this file alone is under the MIT No Attribution license (MIT-0), so you
 * can copy it into your plugin with or without credit. The rest of Pagewise is MIT.
 *
 * Copyright 2026 ttangents
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy of
 * this software and associated documentation files (the "Software"), to deal in
 * the Software without restriction, including without limitation the rights to
 * use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of
 * the Software, and to permit persons to whom the Software is furnished to do so.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS
 * FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
 * COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN
 * AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
 * WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
 */
import type { Editor, EventRef, MarkdownView, Menu, TFile } from "obsidian";

export interface PagewiseToolbarContext {
  view: MarkdownView;
  file: TFile | null;
  editor: Editor;
  mode: "source" | "preview";
}

export interface PagewiseToolbarBadge {
  kind: "progress" | "dot";
  value?: number;
  label?: string;
}

export interface PagewiseToolbarItem {
  id: string;
  label: string;
  icon: string;
  onClick?: (context: PagewiseToolbarContext) => void | Promise<void>;
  menu?: (menu: Menu, context: PagewiseToolbarContext) => void;
  isActive?: (context: PagewiseToolbarContext) => boolean;
  isVisible?: (context: PagewiseToolbarContext) => boolean;
  readingView?: boolean;
  badge?: (context: PagewiseToolbarContext) => PagewiseToolbarBadge | null;
}

export interface PagewiseApi {
  readonly version: 1;
  registerToolbarItem(item: PagewiseToolbarItem): () => void;
  refreshToolbar(): void;
}

export const PAGEWISE_EVENTS = {
  ready: "pagewise:ready",
  request: "pagewise:request",
  unload: "pagewise:unload",
} as const;

export interface PagewiseHost {
  app: {
    workspace: {
      on(name: string, callback: (...data: unknown[]) => unknown): EventRef;
      trigger(name: string, ...data: unknown[]): void;
    };
  };
  registerEvent(ref: EventRef): void;
  register(callback: () => unknown): void;
}

export function connectPagewise(
  plugin: PagewiseHost,
  attach: (api: PagewiseApi) => (() => void) | void,
  onIncompatible: () => void = () => console.warn("This plugin does not support the installed version of Pagewise.")
): void {
  const { workspace } = plugin.app;
  let current: PagewiseApi | null = null;
  let detach: (() => void) | null = null;
  let warned = false;

  const release = () => {
    try {
      detach?.();
    } catch (error) {
      console.warn("Removing the Pagewise toolbar items failed.", error);
    }
    detach = null;
    current = null;
  };

  const connect = (announced: unknown) => {
    if (announced !== null && announced === current) return;
    release();
    if (!isPagewiseApi(announced)) {
      if (!warned) {
        warned = true;
        onIncompatible();
      }
      return;
    }
    current = announced;
    try {
      detach = attach(announced) ?? null;
    } catch (error) {
      console.warn("Adding the Pagewise toolbar items failed.", error);
    }
  };

  plugin.registerEvent(workspace.on(PAGEWISE_EVENTS.ready, (v1: unknown) => connect(v1)));
  plugin.registerEvent(workspace.on(PAGEWISE_EVENTS.unload, () => release()));
  plugin.register(release);
  workspace.trigger(PAGEWISE_EVENTS.request);
}

function isPagewiseApi(value: unknown): value is PagewiseApi {
  if (typeof value !== "object" || value === null) return false;
  const api = value as Record<string, unknown>;
  return api.version === 1 && typeof api.registerToolbarItem === "function" && typeof api.refreshToolbar === "function";
}
