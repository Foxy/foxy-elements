/**
 * `element.closest(selector)`, continuing from the host of each shadow root it
 * reaches, so it finds ancestors outside the element's own shadow root.
 */
export function closestComposed(element: Element, selector: string): Element | null {
  let current: Element | null = element;
  while (current) {
    const found = current.closest(selector);
    if (found) return found;
    const root: Node = current.getRootNode();
    current = root instanceof ShadowRoot ? root.host : null;
  }
  return null;
}
