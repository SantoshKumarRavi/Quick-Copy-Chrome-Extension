export function getElement<T extends HTMLElement>(
  selector: string,
  root: ParentNode = document,
): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`Required element not found: ${selector}`);
  return element;
}

export class Toast {
  private timeoutId: number | undefined;

  constructor(private readonly element: HTMLElement) {}

  show(message: string): void {
    this.element.textContent = message;
    this.element.classList.add("show");
    window.clearTimeout(this.timeoutId);
    this.timeoutId = window.setTimeout(
      () => this.element.classList.remove("show"),
      2_500,
    );
  }
}
