export interface Loc {
  line: number;
  offset: number;
}

export interface Span {
  start: Loc;
  end: Loc;
}

export interface NoteCache {
  links?: readonly { link: string; position: Span }[];
  embeds?: readonly { link: string; position: Span }[];
  frontmatterLinks?: readonly { link: string }[];
  sections?: readonly { type: string; position: Span }[];
  listItems?: readonly { position: Span }[];
}

export interface LinkIndex {
  sourcesOf(targetPath: string): string[];
  cacheOf(path: string): NoteCache | null;
  resolve(link: string, sourcePath: string): string | null;
}

export interface Passage {
  from: number;
  to: number;
  link: number;
  line: number;
}

export interface Citation {
  path: string;
  name: string;
  passages: Passage[];
}

export interface PropertyLink {
  path: string;
  name: string;
}

export interface Mentions {
  citations: Citation[];
  propertyLinks: PropertyLink[];
}

export const LONG_PASSAGE = 2000;
const CONTEXT_LINES = 2;

export function collectMentions(index: LinkIndex, targetPath: string): Mentions {
  const citations: Citation[] = [];
  const propertyLinks: PropertyLink[] = [];
  const sources = index.sourcesOf(targetPath).filter((source) => source !== targetPath);
  const names = displayNames(sources);
  for (const source of sources) {
    const cache = index.cacheOf(source);
    if (!cache) continue;
    const resolvesHere = ({ link }: { link: string }) => index.resolve(link, source) === targetPath;
    const textLinks = [...(cache.links ?? []), ...(cache.embeds ?? [])].filter(resolvesHere);
    const name = names.get(source) ?? source;
    if (textLinks.length > 0) {
      citations.push({ path: source, name, passages: passagesFor(cache, textLinks.map((link) => link.position)) });
    } else if ((cache.frontmatterLinks ?? []).some(resolvesHere)) {
      propertyLinks.push({ path: source, name });
    }
  }
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
  return { citations: citations.sort(byName), propertyLinks: propertyLinks.sort(byName) };
}

function passagesFor(cache: NoteCache, links: readonly Span[]): Passage[] {
  const contains = (outer: Span, inner: Span) => outer.start.offset <= inner.start.offset && inner.end.offset <= outer.end.offset;
  const seen = new Map<number, Passage>();
  for (const link of links) {
    const items = (cache.listItems ?? []).filter((item) => contains(item.position, link));
    const innermost = items.sort((a, b) => b.position.start.offset - a.position.start.offset)[0];
    const block = innermost?.position ?? cache.sections?.find((section) => contains(section.position, link))?.position ?? link;
    const known = seen.get(block.start.offset);
    if (!known) {
      seen.set(block.start.offset, { from: block.start.offset, to: block.end.offset, link: link.start.offset, line: link.start.line });
    } else if (link.start.offset < known.link) {
      known.link = link.start.offset;
      known.line = link.start.line;
    }
  }
  return [...seen.values()].sort((a, b) => a.from - b.from);
}

export function passageMarkdown(text: string, passage: Passage): string {
  let markdown = text.slice(passage.from, passage.to);
  if (markdown.length > LONG_PASSAGE) {
    const lines = markdown.split("\n");
    const at = text.slice(passage.from, passage.link).split("\n").length - 1;
    markdown = lines.slice(Math.max(0, at - CONTEXT_LINES), at + CONTEXT_LINES + 1).join("\n");
  }
  return withoutEmbeds(markdown);
}

const WORD_JOINER = "\u2060";
const CODE_OR_TAG = /`[^`\n]*`|<[a-z][a-z0-9-]*[\s/][^<>]*>/gi;
const CODE_OR_PICTURE = /`[^`\n]*`|!+\[?/g;
const LINE_BREAK = /^<br\s*\/?>$/i;
const UNSAFE_TAG_START = /<(?=[a-z])(?!(?!style|script)(?:[a-z][a-z0-9]*>|br\s*\/?>|[a-z][a-z0-9+.-]*:[^\s<>]*>))/gi;

export function withoutEmbeds(markdown: string): string {
  return markdown
    .replace(CODE_OR_TAG, (found) => (found.startsWith("`") || LINE_BREAK.test(found) ? found : ""))
    .replace(UNSAFE_TAG_START, `<${WORD_JOINER}`)
    .replace(CODE_OR_PICTURE, (found) => {
      if (found.startsWith("`")) return found.replaceAll("![", `!${WORD_JOINER}[`);
      return found.endsWith("[") ? "[" : found;
    });
}

export function displayNames(paths: readonly string[]): Map<string, string> {
  const base = (path: string) => stripMd(path.slice(path.lastIndexOf("/") + 1));
  const counts = new Map<string, number>();
  paths.forEach((path) => counts.set(base(path), (counts.get(base(path)) ?? 0) + 1));
  return new Map(paths.map((path) => [path, (counts.get(base(path)) ?? 0) > 1 ? stripMd(path) : base(path)]));
}

function stripMd(name: string): string {
  return name.endsWith(".md") ? name.slice(0, -3) : name;
}
