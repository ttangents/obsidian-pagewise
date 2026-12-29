import type { EventRef, Events } from "obsidian";
import { READY_EVENT, REQUEST_EVENT, UNLOAD_EVENT, type PagewiseApi } from "./extensionApi";

export class ApiAnnouncer {
  private live = false;

  constructor(
    private readonly bus: Events,
    private readonly api: PagewiseApi
  ) {}

  listen(): EventRef {
    return this.bus.on(REQUEST_EVENT, () => {
      if (this.live) this.announce();
    });
  }

  ready(): void {
    this.live = true;
    this.announce();
  }

  unload(): void {
    this.live = false;
    this.bus.trigger(UNLOAD_EVENT);
  }

  private announce(): void {
    this.bus.trigger(READY_EVENT, this.api);
  }
}
