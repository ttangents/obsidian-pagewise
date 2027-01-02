import type { Extension } from "@codemirror/state";
import { arrayBufferToBase64, base64ToArrayBuffer, debounce, Notice, Plugin, requestUrl } from "obsidian";
import type { PagewiseApi } from "./toolbar/extensionApi";
import { ApiAnnouncer } from "./toolbar/apiEvents";
import { ToolbarRegistry, createApi } from "./toolbar/extensionRegistry";
import { PaginationController } from "./pagination/controller";
import { PropertiesSidebar } from "./properties/propertiesSidebar";
import { normalizeSettings, type PagewiseSettings } from "./settings";
import { PagewiseSettingTab, type SettingsHost } from "./settingsTab";
import { FontChooser, type FontSetting } from "./fonts/fontChooser";
import { FontStore } from "./fonts/fontStore";
import { NoteFonts, type FontState } from "./fonts/noteFonts";
import { editorInitial } from "./initials/editorInitial";
import { NoteInitials } from "./initials/noteInitials";
import { MentionFooters, obsidianLinkIndex } from "./mentions/mentionFooters";
import { HOVER_SOURCE } from "./mentions/mentionFooter";
import { executeCommand, findCommand, hotkeyFor, listCommands, openSettingTab, type PaletteCommand } from "./obsidianInternals";
import { NoteToolbar } from "./toolbar/noteToolbar";
import { BUILT_IN_CONTROLS } from "./toolbar/controls";
import { PropertiesCollapser } from "./properties/propertiesCollapser";
import { showPattern } from "./appearance/patternStyle";
import { HomeCardsBackgrounds } from "./partners/homeCards";
import { markdownViews } from "./workspace";
import { DOM } from "./obsidianDom";

const PLAIN_USER_AGENT = "Mozilla/5.0";

export default class PagewisePlugin extends Plugin implements SettingsHost {
  settings!: PagewiseSettings;
  private unloaded = false;
  private readonly editorExtensions: Extension[] = [];
  private controller!: PaginationController;
  private toolbar!: NoteToolbar;
  private propertiesSidebar!: PropertiesSidebar;
  private readonly mentionFooters = new MentionFooters(this.app, obsidianLinkIndex(this.app));
  private readonly registry = new ToolbarRegistry();
  readonly api: PagewiseApi = createApi(this.registry, () => this.toolbar.refreshState());
  private readonly announcer = new ApiAnnouncer(this.app.workspace, this.api);
  private readonly homeCards = new HomeCardsBackgrounds(this.app.workspace, () => this.backgroundsChanged());
  private readonly fontStore = new FontStore(
    {
      exists: (path) => this.app.vault.adapter.exists(path),
      mkdir: (path) => this.app.vault.adapter.mkdir(path),
      read: (path) => this.app.vault.adapter.read(path),
      write: (path, text) => this.app.vault.adapter.write(path, text),
      remove: (path) => this.app.vault.adapter.remove(path),
      size: async (path) => (await this.app.vault.adapter.stat(path))?.size ?? 0,
    },
    `${this.manifest.dir ?? `${this.app.vault.configDir}/plugins/${this.manifest.id}`}/fonts`,
    async (url) => requestUrl({ url, headers: { "User-Agent": PLAIN_USER_AGENT }, throw: false }),
    { encode: arrayBufferToBase64, decode: base64ToArrayBuffer }
  );
  private readonly fonts = new NoteFonts((family) => this.fontStore.load(family), () => this.fontsChanged());
  private readonly fontChooser = new FontChooser({
    current: () => [this.settings.titleFont ?? "", this.settings.headingFont ?? ""],
    download: (family, cancelled) => this.fontStore.download(family, cancelled),
    remove: (family) => this.fontStore.remove(family),
    apply: async (setting, family) => {
      await this.updateSettings({ [setting]: family === "" ? undefined : family });
      await this.loadFonts();
    },
    announce: (family) => {
      const notice = new Notice(`Getting ${family} from Google Fonts…`, 0);
      return () => notice.hide();
    },
    explain: (family, result) =>
      void new Notice(result === "unknown" ? `Google Fonts has no font named ${family}.` : `Pagewise couldn't download ${family}. Check your connection, then try again.`),
  });
  private readonly fontsChanged = debounce(() => {
    this.syncFonts();
    this.controller.requestLayout();
  }, 0, true);
  private readonly syncSettled = debounce(() => this.syncSettledNow(), 50, true);
  private readonly refreshMentions = debounce(() => this.mentionFooters.refresh(), 500, true);
  private readonly rebuildForExtensions = debounce(() => this.toolbar.rebuild(), 0, true);
  private readonly backgroundsChanged = debounce(() => {
    this.syncBackground();
    this.toolbar.rebuild();
  }, 0, true);

  async onload(): Promise<void> {
    this.settings = normalizeSettings(await this.loadData());
    this.controller = new PaginationController(this.app, this.settings, new PropertiesCollapser(), new NoteInitials());
    this.propertiesSidebar = new PropertiesSidebar(this.app);
    this.toolbar = new NoteToolbar(this.app, {
      toggleProperties: (view) => this.propertiesSidebar.toggle(view.file),
      propertiesShown: (view) => this.propertiesSidebar.isShownFor(view.file),
      background: () => this.homeCards.selected(this.settings.background),
      setBackground: (id) => void this.updateSettings({ background: id }),
      matchesHomeCards: () => this.settings.matchHomeCards === true,
      setMatchHomeCards: (on) => void this.updateSettings({ matchHomeCards: on ? true : undefined }),
      backgrounds: () => ({ status: this.homeCards.status, backgrounds: this.homeCards.list() }),
      commandName: (id) => this.commandName(id),
      runCommand: (id) => executeCommand(this.app, id),
      commandHotkey: (id) => hotkeyFor(this.app, id),
      hasCommand: (id) => findCommand(this.app, id) !== null,
      openSettings: () => {
        if (!openSettingTab(this.app, this.manifest.id)) new Notice("Open settings, then Pagewise, to customize the toolbar.");
      },
    }, this.registry);
    this.register(this.registry.onChange(() => this.rebuildForExtensions()));
    this.homeCards.listen().forEach((ref) => this.registerEvent(ref));
    this.homeCards.request();

    this.addCommand({
      id: "toggle-paginated-view",
      name: "Toggle paginated view for this note",
      callback: () => void this.toggle(),
    });
    this.addRibbonIcon("book-open", "Toggle paginated view (Pagewise)", () => void this.toggle());
    this.addSettingTab(new PagewiseSettingTab(this.app, this, this));
    this.registerHoverLinkSource(HOVER_SOURCE, { display: "Pagewise", defaultMod: false });
    this.registerEditorExtension(this.editorExtensions);
    this.syncEditor();
    this.registerLayoutTriggers();
    this.app.workspace.onLayoutReady(() => {
      this.controller.applySettings(this.settings);
      this.syncToolbar();
      void this.loadFonts();
      this.announcer.ready();
    });
  }

  onunload(): void {
    this.unloaded = true;
    this.announcer.unload();
    this.registry.close();
    this.syncSettled.cancel();
    this.refreshMentions.cancel();
    this.rebuildForExtensions.cancel();
    this.backgroundsChanged.cancel();
    this.fontsChanged.cancel();
    this.fontChooser.dispose();
    this.fonts.dispose();
    this.homeCards.dispose();
    this.controller.dispose();
    this.toolbar.dispose();
    this.propertiesSidebar.dispose();
    this.mentionFooters.dispose();
    markdownViews(this.app).forEach((view) => showPattern(view.containerEl, null));
  }

  async toggle(): Promise<void> {
    if (this.settings.scope === "note") {
      this.controller.toggleActiveView();
      this.syncToolbar();
      return;
    }
    await this.updateSettings({ globalEnabled: !this.settings.globalEnabled });
  }

  async updateSettings(patch: Partial<PagewiseSettings>): Promise<void> {
    this.settings = normalizeSettings({ ...this.settings, ...patch });
    await this.saveData(this.settings);
    if (this.unloaded) return;
    this.syncEditor();
    this.controller.applySettings(this.settings);
    this.syncToolbar();
  }

  fontState(family: string): FontState {
    return this.fonts.state(family);
  }

  chooseFont(setting: FontSetting, family: string): Promise<void> {
    return this.fontChooser.choose(setting, family);
  }

  private syncEditor(): void {
    const wanted = this.settings.initial === "body";
    if (wanted === this.editorExtensions.length > 0) return;
    this.editorExtensions.splice(0, this.editorExtensions.length, ...(wanted ? [editorInitial(() => this.controller.requestLayout())] : []));
    this.app.workspace.updateOptions();
  }

  private loadFonts(): Promise<void> {
    return this.fonts.choose({ title: this.settings.titleFont ?? "", headings: this.settings.headingFont ?? "" });
  }

  private registerLayoutTriggers(): void {
    const { workspace } = this.app;
    this.registerMarkdownPostProcessor((el) => {
      if (el.closest(DOM.printContainer)) return;
      this.controller.requestLayout();
    });
    this.registerEvent(
      workspace.on("file-open", () => {
        this.controller.reconcile();
        this.syncToolbar();
      })
    );
    this.registerEvent(
      workspace.on("layout-change", () => {
        this.controller.reconcile();
        this.controller.requestLayout();
        this.syncToolbar();
      })
    );
    this.registerEvent(
      workspace.on("active-leaf-change", () => {
        this.controller.requestLayout();
        this.syncSettled();
      })
    );
    this.registerEvent(workspace.on("css-change", () => this.controller.requestLayout()));
    this.registerEvent(this.announcer.listen());
    this.registerEvent(workspace.on("resize", () => this.syncSettled()));
    this.registerEvent(
      this.app.vault.on("rename", () => {
        this.controller.requestLayout();
        this.syncSettled();
      })
    );
    this.registerEvent(this.app.metadataCache.on("resolved", () => this.refreshMentions()));
    this.registerDomEvent(window, "resize", () => this.controller.requestLayout());
    this.registerEvent(workspace.on("window-open", (_, popout) => this.registerDomEvent(popout, "resize", () => this.controller.requestLayout())));
  }

  listCommands(): PaletteCommand[] {
    return listCommands(this.app);
  }

  commandName(commandId: string): string | null {
    return findCommand(this.app, commandId)?.name ?? null;
  }

  builtInControls(): readonly { id: string; label: string; note?: string }[] {
    return BUILT_IN_CONTROLS;
  }

  extensionItems(): { id: string; label: string }[] {
    return this.registry.items().map(({ id, label }) => ({ id, label }));
  }

  private syncToolbar(): void {
    this.syncBackground();
    this.syncFonts();
    this.toolbar.configure({ hidden: new Set(this.settings.hiddenControls), commandButtons: this.settings.commandButtons });
    this.toolbar.sync((view) => this.settings.toolbarScope === "all" || this.controller.isPaginated(view));
    this.syncSettled();
  }

  private syncBackground(): void {
    const pattern = this.homeCards.find(this.settings.background);
    markdownViews(this.app).forEach((view) => {
      showPattern(view.containerEl, this.controller.isPaginated(view) ? pattern : null, this.settings.matchHomeCards);
    });
  }

  private syncFonts(): void {
    this.fonts.sync(
      markdownViews(this.app)
        .filter((view) => this.controller.isPaginated(view))
        .map((view) => view.containerEl)
    );
  }

  private syncSettledNow(): void {
    const paginatedViews = markdownViews(this.app).filter((view) => this.controller.isPaginated(view));
    const paginated = new Set<string>();
    paginatedViews.forEach((view) => {
      if (view.file) paginated.add(view.file.path);
    });
    this.propertiesSidebar.syncInspectors(paginated);
    this.toolbar.refreshState();
    this.mentionFooters.sync(paginatedViews.map((view) => ({ root: view.containerEl, path: view.file?.path ?? null })));
  }
}
