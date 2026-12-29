export interface GalleryEntry {
  commandId: string;
  plugin: string;
  label: string;
  icon: string;
}

export const GALLERY: readonly GalleryEntry[] = [
  { commandId: "templater-obsidian:insert-templater", plugin: "Templater", label: "Insert template", icon: "layout-template" },
  { commandId: "dataview:dataview-force-refresh-views", plugin: "Dataview", label: "Refresh views and blocks", icon: "refresh-cw" },
  { commandId: "obsidian-tasks-plugin:edit-task", plugin: "Tasks", label: "Create or edit task", icon: "list-checks" },
  {
    commandId: "obsidian-excalidraw-plugin:excalidraw-autocreate-and-embed-new-tab",
    plugin: "Excalidraw",
    label: "New drawing, embedded here",
    icon: "pencil",
  },
  { commandId: "longform:longform-compile-current", plugin: "Longform", label: "Compile the current project", icon: "book-up" },
  { commandId: "obsidian-linter:lint-file", plugin: "Linter", label: "Lint this note", icon: "wand" },
  { commandId: "obsidian-citation-plugin:insert-markdown-citation", plugin: "Citations", label: "Insert citation", icon: "quote" },
  { commandId: "obsidian-pandoc:pandoc-export-docx", plugin: "Pandoc", label: "Export as Word document", icon: "file-text" },
  { commandId: "better-export-pdf:export-current-file-to-pdf", plugin: "Better Export PDF", label: "Export to PDF", icon: "file-down" },
];

export function availableSuggestions(
  gallery: readonly GalleryEntry[],
  hasCommand: (commandId: string) => boolean,
  onToolbar: readonly string[]
): GalleryEntry[] {
  const taken = new Set(onToolbar);
  return gallery.filter((entry) => !taken.has(entry.commandId) && hasCommand(entry.commandId));
}
