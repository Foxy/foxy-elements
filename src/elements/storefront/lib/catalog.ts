import type { CatalogList, CatalogPage, CatalogProduct } from './types';

/** What a Foxy 2.0 page's `loader.js` leaves on `window`, as far as these elements read it. */
export interface Foxy2Global {
  settings?: { storedomain?: string };
  json?: {
    template_set?: string;
    locale_info?: { int_curr_symbol?: string };
    /** Units in the cart. */
    item_count?: number;
  };
  client?: { on?: (event: string, handler: () => void) => unknown };
}

/**
 * `window.FC`, typed as far as these elements read it. Not a `Window`
 * property: another element already declares `FC` with a different shape.
 */
export function foxy2Global(): Foxy2Global | undefined {
  return (window as unknown as { FC?: Foxy2Global }).FC;
}

const LOADER_SRC = /^https:\/\/cdn\.foxycart\.com\/([^/]+)\/loader\.js/;

/**
 * The store's domain, such as `example.foxycart.com`: the `store` attribute,
 * else the one 2.0's `foxycart.js` was loaded for, else the one in the page's
 * `loader.js` URL (there before `foxycart.js` has loaded).
 *
 * Cart links must contain exactly this domain: 2.0 intercepts only links and
 * forms whose URL contains `FC.settings.storedomain + "/cart"`.
 */
export function resolveStoreDomain(element: Element): string | null {
  const fromAttribute = element.getAttribute('store')?.trim();
  if (fromAttribute) return storeHost(fromAttribute);

  const fromSettings = foxy2Global()?.settings?.storedomain;
  if (fromSettings) return fromSettings;

  for (const script of document.querySelectorAll<HTMLScriptElement>("script[src*='loader.js']")) {
    const match = LOADER_SRC.exec(script.src);
    // A store without a custom domain is named there by its subdomain alone.
    if (match) return match[1].includes('.') ? match[1] : `${match[1]}.foxycart.com`;
  }

  return null;
}

/**
 * The domain a `store` attribute names, with or without a scheme. A bare
 * store name is a `.foxycart.com` store.
 */
export function storeHost(store: string): string {
  const host = store.replace(/^https?:\/\//, '').replace(/\/+$/, '');
  return host.includes('.') ? host : `${host}.foxycart.com`;
}

export function cartUrl(store: string): string {
  return `https://${store}/cart`;
}

export class CatalogError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const CURRENCY_CODE = /^[A-Za-z]{3}$/;

/**
 * A copy of the product with the currency code its amounts are in: its own,
 * else `inherited` (a variant's parent's, or the list's). Anything that isn't
 * a code becomes `null`, and the amounts are then shown as plain numbers.
 */
export function withCurrency(product: CatalogProduct, inherited: unknown): CatalogProduct {
  const own = product.currency_code ?? inherited;
  const code = typeof own === 'string' && CURRENCY_CODE.test(own) ? own.toUpperCase() : null;
  const variants = product._embedded?.variants;
  if (!variants) return { ...product, currency_code: code };
  return {
    ...product,
    currency_code: code,
    _embedded: { ...product._embedded, variants: variants.map(v => withCurrency(v, code)) },
  };
}

const PRODUCT_PATH = /^\/s\/products\/([^/]+)$/;

/**
 * The SKU a product's catalog URL names (`https://<store>/s/products/<sku>`),
 * or `null` for any other URL.
 */
export function skuOfProductHref(href: string): string | null {
  try {
    const match = PRODUCT_PATH.exec(new URL(href).pathname);
    return match ? decodeURIComponent(match[1]) : null;
  } catch {
    return null;
  }
}

export interface CatalogQuery {
  collection?: string;
  tag?: string;
  inStock?: boolean;
  sort?: string;
  limit?: number;
  /** Embeds each listed parent's variants (`zoom=variants`), for its price range. */
  variants?: boolean;
}

/**
 * A page of listed products (standalone and parent; hidden ones are left out
 * by the catalog). Pass `next` from a previous page to continue it.
 */
export async function fetchProducts(
  store: string,
  query: CatalogQuery,
  next?: string | null
): Promise<CatalogPage> {
  let url: string;

  if (next) {
    url = new URL(next, `https://${store}`).href;
  } else {
    const params = new URLSearchParams();
    if (query.collection) params.set('collection', query.collection);
    if (query.tag) params.set('tag', query.tag);
    if (query.inStock !== undefined) params.set('in_stock', String(query.inStock));
    if (query.sort) params.set('sort', query.sort);
    if (query.limit) params.set('limit', String(query.limit));
    if (query.variants) params.set('zoom', 'variants');
    const search = params.toString();
    url = `https://${store}/s/products${search ? `?${search}` : ''}`;
  }

  const body = await getJson<CatalogList>(url);

  const products = (body._embedded?.['fx:products'] ?? []).map(p => withCurrency(p, null));

  return {
    products,
    total: body.total_items ?? products.length,
    next: storePage(store, body._links?.next?.href),
  };
}

/** `href` when it is on the store's own domain: catalog requests go nowhere else. */
function storePage(store: string, href: string | undefined): string | null {
  if (!href) return null;
  try {
    const origin = new URL(`https://${store}`).origin;
    return new URL(href, origin).origin === origin ? href : null;
  } catch {
    return null;
  }
}

export async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    credentials: 'omit',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new CatalogError(response.status, `[Foxy] ${url} answered ${response.status}.`);
  }
  return (await response.json()) as T;
}
