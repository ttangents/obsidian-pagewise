import { SuggestModal, type App } from "obsidian";
import { SUGGESTED, matchingFamilies } from "./googleFonts";

const THEME_FONT = "";

export class FontPicker extends SuggestModal<string> {
  constructor(
    app: App,
    private readonly onChoose: (family: string) => void
  ) {
    super(app);
    this.setPlaceholder("Search Google Fonts");
    this.emptyStateText = "No font has that name.";
  }

  getSuggestions(query: string): string[] {
    const families = matchingFamilies(query);
    return query.trim() === "" ? [THEME_FONT, ...families] : families;
  }

  renderSuggestion(family: string, el: HTMLElement): void {
    el.createDiv({ text: family === THEME_FONT ? "Theme's font" : family });
    if (SUGGESTED.includes(family)) el.createEl("small", { text: "Suggested" });
  }

  onChooseSuggestion(family: string): void {
    this.onChoose(family);
  }
}
