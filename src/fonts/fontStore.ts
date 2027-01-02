import { facesIn, isFamilyName, stylesheetUrl } from "./googleFonts";

export interface SavedFace {
  range: string | null;
  data: ArrayBuffer;
}

export interface FontResponse {
  status: number;
  text: string;
  arrayBuffer: ArrayBuffer;
}

export interface FontFiles {
  exists(path: string): Promise<boolean>;
  mkdir(path: string): Promise<void>;
  read(path: string): Promise<string>;
  write(path: string, text: string): Promise<void>;
  remove(path: string): Promise<void>;
  size(path: string): Promise<number>;
}

export interface FontCodec {
  encode(data: ArrayBuffer): string;
  decode(text: string): ArrayBuffer;
}

export type DownloadResult = "saved" | "unknown" | "failed" | "cancelled";

export function fontFileName(family: string): string {
  return `${family.toLowerCase().replace(/ /g, "_")}.json`;
}

const BOLD = 700;
const MAX_TOTAL_BYTES = 30 * 1024 * 1024;
const MAX_SAVED_BYTES = 42 * 1024 * 1024;
const SIGNATURES = new Set(["00010000", "4f54544f", "74727565", "774f4632", "774f4646"]);

export class FontStore {
  constructor(
    private readonly files: FontFiles,
    private readonly folder: string,
    private readonly request: (url: string) => Promise<FontResponse>,
    private readonly codec: FontCodec
  ) {}

  async load(family: string): Promise<SavedFace[] | null> {
    try {
      const path = this.pathOf(family);
      if (!isFamilyName(family) || !(await this.files.exists(path))) return null;
      if ((await this.files.size(path)) > MAX_SAVED_BYTES) return null;
      return this.parse(family, await this.files.read(path));
    } catch {
      return null;
    }
  }

  async download(family: string, cancelled: () => boolean = () => false): Promise<DownloadResult> {
    if (!isFamilyName(family)) return "unknown";
    if (await this.load(family)) return "saved";
    if (cancelled()) return "cancelled";
    try {
      const bold = await this.request(stylesheetUrl(family, BOLD));
      if (cancelled()) return "cancelled";
      const sheet = bold.status === 400 ? await this.request(stylesheetUrl(family, null)) : bold;
      if (cancelled()) return "cancelled";
      if (sheet.status === 400 || sheet.status === 404) return "unknown";
      const remote = sheet.status === 200 ? facesIn(sheet.text) : [];
      if (remote.length === 0) return "failed";
      const faces: SavedFace[] = [];
      let total = 0;
      for (const { url, range } of remote) {
        const { status, arrayBuffer } = await this.request(url);
        if (cancelled()) return "cancelled";
        total += arrayBuffer.byteLength;
        if (status !== 200 || !isFont(arrayBuffer) || total > MAX_TOTAL_BYTES) return "failed";
        faces.push({ range, data: arrayBuffer });
      }
      return (await this.save(family, faces, cancelled)) ? "saved" : "cancelled";
    } catch {
      return "failed";
    }
  }

  async remove(family: string): Promise<void> {
    const path = this.pathOf(family);
    if (isFamilyName(family) && (await this.files.exists(path))) await this.files.remove(path);
  }

  private async save(family: string, faces: readonly SavedFace[], cancelled: () => boolean): Promise<boolean> {
    const hasFolder = await this.files.exists(this.folder);
    if (cancelled()) return false;
    if (!hasFolder) await this.files.mkdir(this.folder);
    const text = JSON.stringify({ family, faces: faces.map(({ range, data }) => ({ range, data: this.codec.encode(data) })) });
    if (cancelled()) return false;
    await this.files.write(this.pathOf(family), text);
    return true;
  }

  private parse(family: string, text: string): SavedFace[] | null {
    const { family: saved, faces } = JSON.parse(text) as { family?: unknown; faces?: unknown };
    if (saved !== family || !Array.isArray(faces) || faces.length === 0) return null;
    const parsed = faces.map((face: { range?: unknown; data?: unknown }) => ({
      range: typeof face.range === "string" ? face.range : null,
      data: this.codec.decode(typeof face.data === "string" ? face.data : ""),
    }));
    return parsed.every(({ data }) => isFont(data)) ? parsed : null;
  }

  private pathOf(family: string): string {
    return `${this.folder}/${fontFileName(family)}`;
  }
}

function isFont(data: ArrayBuffer): boolean {
  if (data.byteLength < 12) return false;
  const signature = Array.from(new Uint8Array(data, 0, 4), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return SIGNATURES.has(signature);
}
