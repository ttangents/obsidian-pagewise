export class RovingTabStop {
  constructor(
    private readonly root: HTMLElement,
    private readonly selector: string
  ) {}

  set(target: EventTarget | null): void {
    if (!(target instanceof Node) || !target.instanceOf(HTMLElement) || !target.matches(this.selector)) return;
    this.buttons().forEach((button) => (button.tabIndex = button === target ? 0 : -1));
  }

  ensure(): void {
    const visible = this.visible();
    if (!visible.some((button) => button.tabIndex === 0) && visible.length > 0) this.set(visible[0]);
  }

  onKeydown(event: KeyboardEvent): void {
    const buttons = this.visible();
    const index = buttons.indexOf(event.target as HTMLElement);
    if (index < 0) return;
    const next =
      event.key === "ArrowRight" ? buttons[(index + 1) % buttons.length]
      : event.key === "ArrowLeft" ? buttons[(index - 1 + buttons.length) % buttons.length]
      : event.key === "Home" ? buttons[0]
      : event.key === "End" ? buttons[buttons.length - 1]
      : null;
    if (!next) return;
    event.preventDefault();
    this.set(next);
    next.focus();
  }

  private buttons(): HTMLElement[] {
    return Array.from(this.root.querySelectorAll<HTMLElement>(this.selector));
  }

  private visible(): HTMLElement[] {
    return this.buttons().filter((button) => button.offsetParent !== null);
  }
}

export function focusDestination<T>(
  buttons: readonly T[],
  from: T,
  { isShown, movedToMore, more }: { isShown: (button: T) => boolean; movedToMore: (button: T) => boolean; more: T | null }
): T | null {
  if (more !== null && from !== more && movedToMore(from) && isShown(more)) return more;
  const index = buttons.indexOf(from);
  if (index < 0) return buttons.find(isShown) ?? null;
  for (let i = index - 1; i >= 0; i--) if (isShown(buttons[i])) return buttons[i];
  for (let i = index + 1; i < buttons.length; i++) if (isShown(buttons[i])) return buttons[i];
  return null;
}
