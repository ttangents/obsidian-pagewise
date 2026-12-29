export const OVERFLOWED_CLASS = "is-overflowed";
export const EMPTY_CLASS = "is-empty";
export const UNAVAILABLE_CLASS = "is-unavailable";
export const DISABLED_CLASS = "is-disabled";

const TOLERANCE = 0.5;

export interface FitItem {
  button: HTMLElement;
  group: HTMLElement | null;
  overflowRank: number;
}

export interface FitBoxes {
  bar: HTMLElement;
  groups: HTMLElement;
  trailing: HTMLElement;
  more: HTMLElement;
}

export function fitToWidth(boxes: FitBoxes, items: readonly FitItem[]): void {
  const { groups, more } = boxes;
  const grouped = items.filter((item): item is FitItem & { group: HTMLElement } => item.group !== null);
  const sections = new Set(grouped.map(({ group }) => group.parentElement).filter((el): el is HTMLElement => el !== null));
  sections.forEach((section) => section.classList.remove(EMPTY_CLASS));
  items.forEach(({ button }) => button.classList.remove(OVERFLOWED_CLASS));
  grouped.forEach(({ group }) => group.classList.remove(EMPTY_CLASS));
  grouped.forEach(({ group }) => group.classList.toggle(EMPTY_CLASS, groupIsEmpty(group)));
  const markSections = () => sections.forEach((section) => section.classList.toggle(EMPTY_CLASS, sectionIsEmpty(section)));
  markSections();
  more.classList.add(OVERFLOWED_CLASS);
  if (groups.offsetParent === null || !overflowing(boxes)) return;
  more.classList.remove(OVERFLOWED_CLASS);
  const leaving = [...items].sort((a, b) => a.overflowRank - b.overflowRank);
  for (const { button, group } of leaving) {
    if (!overflowing(boxes)) break;
    if (button.offsetParent === null) continue;
    button.classList.add(OVERFLOWED_CLASS);
    if (group && groupIsEmpty(group)) {
      group.classList.add(EMPTY_CLASS);
      markSections();
    }
  }
  if (!items.some(({ button }) => button.classList.contains(OVERFLOWED_CLASS))) more.classList.add(OVERFLOWED_CLASS);
}

function overflowing({ bar, groups, trailing }: FitBoxes): boolean {
  const shown = Array.from(groups.querySelectorAll<HTMLElement>("button")).filter((button) => button.offsetParent !== null);
  const last = shown[shown.length - 1];
  if (last && last.getBoundingClientRect().right > groups.getBoundingClientRect().right + TOLERANCE) return true;
  const barBox = bar.getBoundingClientRect();
  const contentRight = barBox.right - parseFloat(bar.ownerDocument.defaultView?.getComputedStyle(bar).paddingRight ?? "0");
  return trailing.getBoundingClientRect().right > contentRight + TOLERANCE;
}

function sectionIsEmpty(section: HTMLElement): boolean {
  return Array.from(section.children).every(
    (group) => group.classList.contains(EMPTY_CLASS) || (group as HTMLElement).offsetParent === null
  );
}

function groupIsEmpty(group: HTMLElement): boolean {
  return Array.from(group.children).every(
    (child) => child.classList.contains(OVERFLOWED_CLASS) || child.classList.contains(UNAVAILABLE_CLASS)
  );
}
