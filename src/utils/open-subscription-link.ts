import { API } from '../elements/public/NucleonElement/API';

/** Subscription link relations that open the subscription in the cart without an email step. */
export type SubscriptionAccessRel = 'fx:sub_access_url' | 'fx:sub_access_modification_url';

/** Navigation primitives, exposed so that tests can stub them. */
export const subscriptionLinkNavigation = {
  assign(url: string): void {
    window.location.assign(url);
  },
  open(): Window | null {
    return window.open('', '_blank');
  },
};

/**
 * Returns true if `resource` has the given direct-open link. The link in a resource that was
 * loaded a while ago may have expired, but its presence means the API returns it for this
 * subscription, so a fresh one can be fetched on click.
 */
export function hasSubscriptionAccessLink(
  resource: { _links?: unknown } | null | undefined,
  rel: SubscriptionAccessRel
): boolean {
  const links = resource?._links as Record<string, { href?: unknown } | undefined> | undefined;
  const href = links?.[rel]?.href;
  return typeof href === 'string' && href.length > 0;
}

/**
 * Fetches the subscription and returns its direct-open link with `search` applied, or `null` if
 * the request fails, takes longer than `timeout` milliseconds, or the response doesn't have
 * that link. The API returns these links only when the request carries the
 * `FOXY-SUB-ACCESS: 1` header, which is up to the host app to add in its `fetch` event handler.
 *
 * @param target Element to dispatch the `fetch` event on.
 */
export async function getSubscriptionAccessURL(
  target: EventTarget,
  subscription: string,
  rel: SubscriptionAccessRel,
  search = '',
  timeout = 10000
): Promise<string | null> {
  if (!subscription) return null;

  let timer: ReturnType<typeof setTimeout> | undefined;

  const expired = new Promise<null>(resolve => {
    timer = setTimeout(() => resolve(null), timeout);
  });

  const fresh = (async () => {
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
  })();

  try {
    return await Promise.race([fresh, expired]);
  } finally {
    clearTimeout(timer);
  }
}
