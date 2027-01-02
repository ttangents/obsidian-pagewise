import { fontFileName, type DownloadResult } from "./fontStore";

export type FontSetting = "titleFont" | "headingFont";

export interface FontChooserHost {
  current(): readonly string[];
  download(family: string, cancelled: () => boolean): Promise<DownloadResult>;
  remove(family: string): Promise<void>;
  apply(setting: FontSetting, family: string): Promise<void>;
  announce(family: string): () => void;
  explain(family: string, result: Exclude<DownloadResult, "saved" | "cancelled">): void;
}

export class FontChooser {
  private readonly latest = new Map<FontSetting, { family: string }>();
  private removals: Promise<void> = Promise.resolve();
  private disposed = false;

  constructor(private readonly host: FontChooserHost) {}

  async choose(setting: FontSetting, family: string): Promise<void> {
    const request = { family };
    this.latest.set(setting, request);
    const before = this.host.current();
    const result = family === "" ? "saved" : await this.download(family, () => this.disposed || this.latest.get(setting) !== request);
    if (this.disposed) return;
    const isLatest = this.latest.get(setting) === request;
    if (isLatest) {
      if (result === "saved") await this.host.apply(setting, family);
      else if (result !== "cancelled") this.host.explain(family, result);
      if (this.latest.get(setting) === request) this.latest.delete(setting);
    }
    if (result === "saved") await this.removeUnused([...before, family]);
  }

  dispose(): void {
    this.disposed = true;
  }

  private async download(family: string, cancelled: () => boolean): Promise<DownloadResult> {
    const done = this.host.announce(family);
    try {
      await this.removals;
      return await this.host.download(family, cancelled);
    } finally {
      done();
    }
  }

  private removeUnused(families: readonly string[]): Promise<void> {
    this.removals = this.removals.then(async () => {
      for (const family of new Set(families)) {
        const kept = [...this.host.current(), ...[...this.latest.values()].map((request) => request.family)].map(fontFileName);
        if (family !== "" && !this.disposed && !kept.includes(fontFileName(family))) await this.host.remove(family).catch(() => undefined);
      }
    });
    return this.removals;
  }
}
