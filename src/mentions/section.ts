export function addSection(parent: HTMLElement, title: string, count?: number): HTMLElement {
  const section = parent.createDiv({ cls: "pagewise-mentions-section" });
  const header = section.createDiv({ cls: "pagewise-mentions-header" });
  header.createSpan({ cls: "pagewise-mentions-title", text: title, attr: { role: "heading", "aria-level": "2" } });
  if (count !== undefined) header.createSpan({ cls: "pagewise-mentions-count", text: String(count) });
  return section;
}
