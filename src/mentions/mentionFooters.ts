import { getLinkpath, type App } from "obsidian";
import { MentionFooter } from "./mentionFooter";
import type { LinkIndex } from "./mentionIndex";
import { DOM } from "../obsidianDom";

export interface MentionPane {
  root: HTMLElement;
  path: string | null;
}

export class MentionFooters {
  private readonly footers = new Map<HTMLElement, MentionFooter>();

  constructor(
    private readonly app: App,
    private readonly index: LinkIndex
  ) {}

  sync(panes: readonly MentionPane[]): void {
    const wanted = new Map<HTMLElement, { host: HTMLElement; path: string }>();
    panes.forEach(({ root, path }) => {
      const host = root.querySelector<HTMLElement>(DOM.embeddedBacklinks);
      if (host && path !== null) wanted.set(root, { host, path });
    });
    this.footers.forEach((footer, root) => {
      const want = wanted.get(root);
      if (want && want.path === footer.notePath && footer.el.parentElement === want.host) return;
      footer.unload();
      this.footers.delete(root);
    });
    wanted.forEach(({ host, path }, root) => {
      if (this.footers.has(root)) return;
      const footer = new MentionFooter(this.app, this.index, host, path);
      footer.load();
      this.footers.set(root, footer);
    });
  }

  refresh(): void {
    this.footers.forEach((footer) => void footer.refresh());
  }

  dispose(): void {
    this.footers.forEach((footer) => footer.unload());
    this.footers.clear();
  }
}

export function obsidianLinkIndex(app: App): LinkIndex {
  const { metadataCache } = app;
  return {
    sourcesOf: (targetPath) =>
      Object.entries(metadataCache.resolvedLinks)
        .filter(([, targets]) => (targets[targetPath] ?? 0) > 0)
        .map(([source]) => source),
    cacheOf: (path) => {
      const file = app.vault.getFileByPath(path);
      return file ? metadataCache.getFileCache(file) : null;
    },
    resolve: (link, sourcePath) => metadataCache.getFirstLinkpathDest(getLinkpath(link), sourcePath)?.path ?? null,
  };
}
