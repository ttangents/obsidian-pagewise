import type { ToggleScope } from "../settings";

export type NoteAction = "keep" | "activate" | "deactivate" | "relayout";

export function noteAction(scope: ToggleScope, globalEnabled: boolean, paginated: boolean, noteChanged: boolean): NoteAction {
  if (scope === "global") {
    if (!globalEnabled) return paginated ? "deactivate" : "keep";
    if (!paginated) return "activate";
    return noteChanged ? "relayout" : "keep";
  }
  return paginated && noteChanged ? "deactivate" : "keep";
}
