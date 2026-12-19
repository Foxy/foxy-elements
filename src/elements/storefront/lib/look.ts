import { bareHost, CatalogError, storeHost } from './catalog';
import { clearStorefrontCache, StorefrontAPI } from './StorefrontAPI';
import {
  applyStoreTheme,
  cappedRadius,
  EMPTY_STORE_THEME,
  parseStoreTheme,
  primaryVariables,
} from './storeTheme';
import type { StoreTheme } from './storeTheme';

/**
 * What a store saved for its product elements, as the public catalog serves
 * it. `null` means the store didn't set it.
 */
export interface StoreLook {
  /** Stock at or below this reads "Only N left"; 0 means nothing does. */
  lowStockThreshold: number;
  /** Where a product's own page is, with `{sku}` in it. */
  productUrl: string | null;
  /** Whether the elements report to the page's Google Analytics. */
  analytics: boolean;
  /**
   * Applied only by an element that has `store-theme`. `null` when the request
   * failed: the theme in the head may be another element's, so it is left as is.
   */
  theme: StoreTheme | null;
}

export const DEFAULT_LOOK: StoreLook = {
  lowStockThreshold: 5,
  productUrl: null,
  analytics: false,
  theme: EMPTY_STORE_THEME,
};

/** The look of a store whose settings can't be read: the defaults, and no theme. */
export const UNREAD_LOOK: StoreLook = { ...DEFAULT_LOOK, theme: null };

const FONT_STACKS = {
  system: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
};

// A path on the page's own site or a whole address, naming the product.
const PRODUCT_URL = /^(?:\/(?!\/)|https?:\/\/)[^\s<>"'\\\p{Cc}]*\{sku\}[^\s<>"'\\\p{Cc}]*$/u;

/** Where a store's look is served: beside the catalog that `catalogUrl` is on, scheme and port included. */
export function lookUrl(catalogUrl: string): string {
  return new URL('/s/products/store/settings', catalogUrl).href;
}

/** The store a look URL belongs to, as looks are shared and the page's settings name it: its host. */
function lookStore(url: string): string {
  return new URL(url).host;
}

/**
 * Reads the endpoint's body, keeping only values of the shape the contract
 * allows. The body is untrusted: anything else becomes "not set".
 */
export function parseLook(body: unknown): StoreLook {
  const data = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const threshold = data.low_stock_threshold;
  const url = data.product_url;

  return {
    lowStockThreshold:
      Number.isInteger(threshold) && (threshold as number) >= 0
        ? (threshold as number)
        : DEFAULT_LOOK.lowStockThreshold,
    productUrl: typeof url === 'string' && url.length <= 500 && PRODUCT_URL.test(url) ? url : null,
    analytics: data.analytics === true,
    theme: parseStoreTheme(data.theme),
  };
}

const lookCache = new Map<string, Promise<StoreLook>>();

async function requestLook(url: string, target: EventTarget): Promise<unknown> {
  const response = await new StorefrontAPI(target).fetch(url);
  if (!response.ok)
    throw new CatalogError(response.status, `[Foxy] ${url} answered ${response.status}.`);
  return response.json();
}

/**
 * The store's look, fetched from `url` (see `lookUrl`) once per store per
 * page and shared by every element. The request is sent from `target`, so a
 * page that handles `fetch` events answers it. Never rejects: a store that
 * can't be read gets the defaults, and no theme.
 */
export function fetchLook(url: string, target: EventTarget): Promise<StoreLook> {
  const store = lookStore(url);
  let request = lookCache.get(store);
  if (!request) {
    request = requestLook(url, target).then(parseLook, (error: unknown) => {
      console.warn(error);
      return UNREAD_LOOK;
    });
    lookCache.set(store, request);
  }
  return request;
}

/** The look the page shares for `url`'s store, if any yet. */
export function sharedLook(url: string): Promise<StoreLook> | undefined {
  return lookCache.get(lookStore(url));
}

/**
 * The store's look as the page shares it: the one already shared for `url`'s
 * store, else `look`, which is shared from now on. For an element that loads
 * the settings itself, so they aren't requested twice.
 */
export function shareLook(url: string, look: Promise<StoreLook>): Promise<StoreLook> {
  const shared = sharedLook(url);
  if (shared) return shared;
  lookCache.set(lookStore(url), look);
  return look;
}

/** Forgets every fetched look, and the answers they came from. For tests and stories. */
export function clearLookCache(): void {
  lookCache.clear();
  clearStorefrontCache();
}

/**
 * The event a page dispatches on `window` to set a store's settings itself:
 * `detail.store` is the store's host (a storefront element's `href` host,
 * port included), and `detail.settings` what its settings endpoint would
 * answer.
 */
export const SETTINGS_EVENT = 'foxy-product-settings';

const lookWatchers = new Set<(store: string, look: StoreLook) => void>();

/**
 * Calls `callback` when the page replaces a store's settings with a
 * `foxy-product-settings` event. Returns an unsubscribe.
 */
export function watchLook(callback: (store: string, look: StoreLook) => void): () => void {
  lookWatchers.add(callback);
  return () => lookWatchers.delete(callback);
}

/** A host the page names in its settings, as `lookStore` has it: lowercase, without the default port. */
function settingsStore(host: string): string {
  try {
    return lookStore(`https://${host}`);
  } catch {
    return host;
  }
}

// Listened for from the start, so settings given before any element is on
// the page spare that store's request too.
window.addEventListener(SETTINGS_EVENT, event => {
  const detail = (event as CustomEvent<{ store?: unknown; settings?: unknown } | null>).detail;
  if (typeof detail?.store !== 'string' || !detail.store.trim()) return;
  const host = bareHost(detail.store.trim());
  const look = parseLook(detail.settings);
  // A bare store name also reaches the elements that take one and follow its `.foxycart.com` host.
  new Set([host, storeHost(host)].map(settingsStore)).forEach(store => {
    lookCache.set(store, Promise.resolve(look));
    lookWatchers.forEach(watcher => watcher(store, look));
  });
});

/**
 * Keeps the store's theme in the head for an element that has `store-theme`:
 * fetched from `url` once per store per page, and again whenever the page
 * replaces the store's settings. Returns a function that stops it. Nothing is
 * removed when it stops: other elements may still use the theme.
 */
export function followStoreTheme(element: HTMLElement, url: string): () => void {
  const store = lookStore(url);
  const request = fetchLook(url, element);
  void request.then(look => {
    // Settings the page gave in the meantime are newer than the request's.
    if (element.isConnected && fetchLook(url, element) === request && look.theme) {
      applyStoreTheme(store, look.theme);
    }
  });
  return watchLook((changed, look) => {
    if (changed === store && element.isConnected && look.theme) applyStoreTheme(store, look.theme);
  });
}

/** The look attributes that set Lumo variables, and the attributes that don't (see `LOOK_ATTRIBUTES`). */
function attributeVariables(element: HTMLElement): Record<string, string> {
  const variables: Record<string, string> = {};
  const read = (attribute: string) => element.getAttribute(attribute)?.trim() ?? '';
  const pixels = (value: string) => (/^\d+(\.\d+)?$/.test(value) ? `${value}px` : value);

  const font = read('font');
  if (font && font !== 'inherit') {
    variables['--lumo-font-family'] = Object.prototype.hasOwnProperty.call(FONT_STACKS, font)
      ? FONT_STACKS[font as keyof typeof FONT_STACKS]
      : font;
  }
  const text = read('text-color');
  if (text) {
    variables['--lumo-header-text-color'] = text;
    variables['--lumo-body-text-color'] = text;
  }
  const button = read('button-color');
  if (button) Object.assign(variables, primaryVariables(button));
  const onButton = read('button-text-color');
  if (onButton) variables['--lumo-primary-contrast-color'] = onButton;
  const radius = read('button-radius');
  if (radius) variables['--lumo-border-radius'] = cappedRadius(pixels(radius));
  const accent = read('accent-color');
  if (accent) variables['--lumo-primary-text-color'] = accent;
  const width = read('tile-width');
  if (width) variables['--_tile-width'] = pixels(width);
  const gap = read('tile-gap');
  if (gap) variables['--_tile-gap'] = pixels(gap);
  const ratio = read('image-ratio');
  if (ratio) variables['--_image-ratio'] = ratio;
  return variables;
}

const managed = new WeakMap<HTMLElement, Set<string>>();

/** Writes the element's look attributes as inline variables. */
function writeVariables(element: HTMLElement): void {
  const variables = attributeVariables(element);
  const before = managed.get(element) ?? new Set<string>();
  before.forEach(name => {
    if (!(name in variables)) element.style.removeProperty(name);
  });
  Object.entries(variables).forEach(([name, value]) => element.style.setProperty(name, value));
  managed.set(element, new Set(Object.keys(variables)));
}

/**
 * Applies what the store saved to an element: its theme, in the head, when the
 * element has `store-theme`. The element's own look attributes are not the
 * store's to set; see `syncLookAttributes`.
 */
export function applyLook(element: HTMLElement, store: string, look: StoreLook): void {
  if (look.theme && element.hasAttribute('store-theme')) applyStoreTheme(store, look.theme);
}

/** Attributes that set the look for one element. */
export const LOOK_ATTRIBUTES: string[] = [
  'font',
  'text-color',
  'button-color',
  'button-text-color',
  'button-radius',
  'accent-color',
  'tile-width',
  'tile-gap',
  'image-ratio',
];

/** Copies the look attributes onto the element as inline variables. */
export function syncLookAttributes(element: HTMLElement): void {
  writeVariables(element);
}

/** A product's own page: `pattern` with `{sku}` filled in. `null` without a pattern. */
export function productPageHref(pattern: string, product: { sku: string }): string | null {
  const trimmed = pattern.trim();
  return trimmed ? trimmed.split('{sku}').join(encodeURIComponent(product.sku)) : null;
}
