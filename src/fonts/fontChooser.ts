import type { DownloadResult } from "./fontStore";

export type FontSetting = "titleFont" | "headingFont";

export interface FontChooserHost {
  current(): readonly string[];
  download(family: string): Promise<DownloadResult>;
  remove(family: string): Promise<void>;
  apply(setting: FontSetting, family: string): Promise<void>;
  announce(family: string): () => void;
  explain(family: string, result: Exclude<DownloadResult, "saved">): void;
}

export class FontChooser {
  private readonly latest = new Map<FontSetting, { family: string }>();
  private disposed = false;

  constructor(private readonly host: FontChooserHost) {}

  async choose(setting: FontSetting, family: string): Promise<void> {
    const request = { family };
    this.latest.set(setting, request);
    const before = this.host.current();
    const result = family === "" ? "saved" : await this.download(family);
    if (this.disposed) return;
    const isLatest = this.latest.get(setting) === request;
    if (isLatest) {
      if (result === "saved") await this.host.apply(setting, family);
      else this.host.explain(family, result);
      if (this.latest.get(setting) === request) this.latest.delete(setting);
    }
    if (result === "saved") await this.removeUnused([...before, family]);
  }

  dispose(): void {
    this.disposed = true;
  }

  private async download(family: string): Promise<DownloadResult> {
    const done = this.host.announce(family);
    try {
      return await this.host.download(family);
    } finally {
      done();
    }
  }

  private async removeUnused(families: readonly string[]): Promise<void> {
    for (const family of new Set(families)) {
      const inUse = [...this.host.current(), ...[...this.latest.values()].map((request) => request.family)];
      if (family !== "" && !this.disposed && !inUse.includes(family)) await this.host.remove(family);
    }
  }
}
