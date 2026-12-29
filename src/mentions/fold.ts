export function shownWhenFolded(total: number, limit: number): number {
  return total > limit + 1 ? limit : total;
}

export interface FoldOptions {
  foldedText: string;
  unfolded: boolean;
  onChange(unfolded: boolean): void;
}

export function addFoldToggle(parent: HTMLElement, options: FoldOptions): void {
  let unfolded = options.unfolded;
  const toggle = parent.createSpan({ cls: "pagewise-fold-toggle", attr: { role: "button", tabindex: "0" } });
  const render = () => {
    toggle.setText(unfolded ? "Show fewer" : options.foldedText);
    toggle.setAttr("aria-expanded", String(unfolded));
  };
  const flip = () => {
    unfolded = !unfolded;
    render();
    options.onChange(unfolded);
  };
  toggle.addEventListener("click", flip);
  onKeys(toggle, ["Enter", " "], flip);
  render();
}

export function onKeys(el: HTMLElement, keys: readonly string[], action: (event: KeyboardEvent) => void): void {
  el.addEventListener("keydown", (event) => {
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    action(event);
  });
}
