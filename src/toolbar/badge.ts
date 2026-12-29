import type { PagewiseToolbarBadge } from "./extensionApi";

const BADGE_CLASS = "pagewise-toolbar-badge";

export function badgeLabel(label: string, badge: PagewiseToolbarBadge | null): string {
  return badge?.label ? `${label}: ${badge.label}` : label;
}

export function badgeKey(badge: PagewiseToolbarBadge | null): string {
  if (!badge) return "";
  if (badge.kind === "dot") return "dot";
  return badge.value === undefined ? "progress:spin" : `progress:${Math.round(badge.value * 100)}`;
}

export function paintBadge(button: HTMLElement, badge: PagewiseToolbarBadge | null): void {
  const key = badgeKey(badge);
  if ((button.dataset.pagewiseBadge ?? "") === key) return;
  const host = button.querySelector<HTMLElement>(":scope > .pagewise-toolbar-icon") ?? button;
  host.querySelector(`:scope > .${BADGE_CLASS}`)?.remove();
  if (badge?.kind === "dot") dot(host);
  else if (badge) ring(host, badge.value);
  if (key) button.dataset.pagewiseBadge = key;
  else delete button.dataset.pagewiseBadge;
  host.classList.toggle("has-pagewise-badge", key !== "");
}

function dot(button: HTMLElement): void {
  button.createSpan({ cls: [BADGE_CLASS, "is-dot"], attr: { "aria-hidden": "true" } });
}

function ring(button: HTMLElement, value: number | undefined): void {
  const el = button.createSpan({ cls: [BADGE_CLASS, "is-progress", ...(value === undefined ? ["is-indeterminate"] : [])], attr: { "aria-hidden": "true" } });
  const svg = el.createSvg("svg", { attr: { viewBox: "0 0 24 24" } });
  const circle = (cls: string, dash?: string) =>
    svg.createSvg("circle", { cls, attr: { cx: "12", cy: "12", r: "10.5", pathLength: "100", ...(dash ? { "stroke-dasharray": dash } : {}) } });
  circle("pagewise-badge-track");
  circle("pagewise-badge-fill", value === undefined ? "25 75" : `${Math.round(value * 100)} 100`);
}
