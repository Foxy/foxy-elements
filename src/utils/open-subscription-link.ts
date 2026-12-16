import { API } from '../elements/public/NucleonElement/API';

/** Subscription link relations that open the subscription in the cart without an email step. */
export type SubscriptionAccessRel = 'fx:sub_access_url' | 'fx:sub_access_modification_url';

export type OpenSubscriptionLinkOptions = {
  /** `_links.self.href` of the subscription. It's fetched again on click to get a fresh link. */
  subscription: string;
  /** Link relation to take from the fresh response. */
  rel: SubscriptionAccessRel;
  /** Query parameters to apply to the fresh link, e.g. `cart=checkout&sub_restart=auto`. */
  search?: string;
  /** URL to open when the fresh link isn't available. Should match the anchor's `href`. */
  fallback: string;
  /** When true, opens the link in a new tab. Otherwise navigates the current tab. */
  newTab?: boolean;
  /** How long to wait for the API, in milliseconds, before using the fallback URL. */
  timeout?: number;
};

/** Navigation primitives, exposed so that tests can stub them. */
export const subscriptionLinkNavigation = {
  assign(url: string): void {
    window.location.assign(url);
  },
  open(): Window | null {
    return window.open('', '_blank');
  },
};

const pendingTargets = new WeakSet<EventTarget>();

/**
 * Fetches the subscription and returns its direct-open link with `search` applied,
 * or `null` if the request fails or the response doesn't have that link.
 * The API returns these links only when the request carries the `FOXY-SUB-ACCESS: 1` header,
 * which is up to the host app to add in its `fetch` event handler.
 *
 * @param target Element to dispatch the `fetch` event on.
 */
export async function getSubscriptionAccessURL(
  target: EventTarget,
  subscription: string,
  rel: SubscriptionAccessRel,
  search = ''
): Promise<string | null> {
  if (!subscription) return null;

  try {
    const api = new API(target);
    // no-cache makes nucleon elements up the tree skip their cached copy of the subscription.
    const headers = { 'cache-control': 'no-cache' };
    const response = await api.fetch(subscription, { headers });
    if (!response.ok) return null;

    const json = await response.json();
    const href = json?._links?.[rel]?.href;
    if (typeof href !== 'string' || !href) return null;

    const url = new URL(href);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    new URLSearchParams(search).forEach((value, key) => url.searchParams.set(key, value));

    return url.toString();
  } catch {
    return null;
  }
}

/**
 * Click handler for links that open a subscription in the cart. The anchor keeps the
 * `fallback` URL in its `href`, so modified clicks (new tab, new window, download) and
 * "copy link address" keep working as usual. A plain left click is intercepted: the
 * subscription is fetched again and its direct-open link (`rel`) is opened instead.
 * If that link isn't available, the `fallback` URL is opened.
 *
 * New tabs are opened synchronously in the click handler so that popup blockers allow them,
 * and are pointed at the URL once it's known.
 *
 * @returns A promise that resolves once navigation has started, or `null` if the click was left to the browser.
 */
export function handleSubscriptionLinkClick(
  evt: MouseEvent,
  options: OpenSubscriptionLinkOptions
): Promise<void> | null {
  const isModified = evt.button !== 0 || evt.ctrlKey || evt.metaKey || evt.shiftKey || evt.altKey;
  if (evt.defaultPrevented || isModified || !options.fallback) return null;

  // Only clicks that would follow a link are intercepted (e.g. not a disabled action's button).
  const path = evt.composedPath();
  if (!path.some(node => node instanceof HTMLAnchorElement && node.hasAttribute('href'))) {
    return null;
  }

  const target = (evt.currentTarget ?? evt.target) as EventTarget | null;
  if (!target) return null;

  if (pendingTargets.has(target)) {
    evt.preventDefault();
    return null;
  }

  let newWindow: Window | null = null;

  if (options.newTab) {
    newWindow = subscriptionLinkNavigation.open();
    // Popup blocked: let the browser follow the anchor to the fallback URL.
    if (!newWindow) return null;
    newWindow.opener = null;
  }

  evt.preventDefault();
  pendingTargets.add(target);
  if (target instanceof Element) target.setAttribute('aria-busy', 'true');

  const timeout = new Promise<null>(resolve =>
    setTimeout(() => resolve(null), options.timeout ?? 10000)
  );
  const fresh = getSubscriptionAccessURL(target, options.subscription, options.rel, options.search);

  return Promise.race([fresh, timeout]).then(url => {
    const href = url ?? options.fallback;

    try {
      if (newWindow) {
        newWindow.location.href = href;
      } else {
        subscriptionLinkNavigation.assign(href);
      }
    } finally {
      pendingTargets.delete(target);
      if (target instanceof Element) target.removeAttribute('aria-busy');
    }
  });
}
