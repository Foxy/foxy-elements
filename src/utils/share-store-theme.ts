/** The variables each element was given, so that only those are taken back: Vaadin sets its own. */
const shared = new WeakMap<HTMLElement, string[]>();

/**
 * Gives an element drawn outside `from`'s tree, such as a dialog window or a
 * dropdown's menu, the store theme of the nearest element around `from` that
 * has `store-theme`: the attribute the theme's stylesheet matches, and the
 * theme variables set inline on that element. With no such element, `to`
 * loses both.
 */
export function shareStoreTheme(from: Node, to: HTMLElement): void {
  let themed: HTMLElement | null = null;
  let node: Node | null = from;
  while (node && !themed) {
    if (node instanceof HTMLElement && node.hasAttribute('store-theme')) themed = node;
    node = node instanceof ShadowRoot ? node.host : node.parentNode;
  }

  const style = to.style;
  shared.get(to)?.forEach(name => style.removeProperty(name));
  to.toggleAttribute('store-theme', !!themed);
  if (!themed) {
    shared.delete(to);
    return;
  }

  const source = themed.style;
  const names = Array.from(source).filter(name => name.startsWith('--'));
  names.forEach(name => style.setProperty(name, source.getPropertyValue(name)));
  shared.set(to, names);
}
