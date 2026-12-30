/**
 * Sends an add to the cart at `action` (`https://<store>/cart`).
 *
 * 2.0's `foxycart.js` takes over an add by listening on `body` for clicks on
 * `a[href*="<store>/cart"]` and submits of `form[action*="<store>/cart"]`.
 * An event from inside a shadow root reaches `body` retargeted to the host,
 * so it never sees the elements' own links and buttons. This builds the
 * form in the document's light DOM, under `body` (a host's child may itself
 * be inside another element's shadow root), and submits it there.
 *
 * `requestSubmit()`, not `submit()`: only the first fires the `submit` event
 * 2.0 listens for. Without 2.0 on the page, the browser posts the form to the
 * cart. The form goes right after: the submission is already on its way.
 */
export function submitToCart(action: string, fields: Array<[string, string]>): void {
  const form = document.createElement('form');
  form.action = action;
  form.method = 'post';
  form.hidden = true;
  for (const [name, value] of fields) {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = value;
    form.append(input);
  }
  document.body.append(form);
  form.requestSubmit();
  form.remove();
}

/** A cart URL for one click: `https://<store>/cart?sku=…`, never `name` or `price`, which the cart takes from the catalog. */
export function addToCartHref(
  store: string,
  sku: string,
  extra: Record<string, string | undefined> = {}
): string {
  const params = new URLSearchParams({ sku });
  for (const [name, value] of Object.entries(extra)) {
    if (value) params.set(name, value);
  }
  return `https://${store}/cart?${params}`;
}

/**
 * Handles a click on one of the elements' own cart links: a plain left
 * click is sent as a form (see `submitToCart`), so 2.0 opens its sidecart.
 * A click with a modifier key, or one the page already handled, is left to
 * the browser, which follows the link's real `href`. Returns whether it sent it.
 */
export function sendCartLink(event: MouseEvent, link: HTMLAnchorElement): boolean {
  const plain =
    event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
  if (event.defaultPrevented || !plain || !link.href) return false;
  event.preventDefault();
  const url = new URL(link.href);
  submitToCart(`${url.origin}${url.pathname}`, Array.from(url.searchParams.entries()));
  return true;
}
