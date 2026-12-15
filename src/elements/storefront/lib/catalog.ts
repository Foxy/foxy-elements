import type { CatalogPage, CatalogProduct } from './types';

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
  if (fromAttribute) return stripScheme(fromAttribute);

  const fromSettings = foxy2Global()?.settings?.storedomain;
  if (fromSettings) return fromSettings;

  for (const script of document.querySelectorAll<HTMLScriptElement>("script[src*='loader.js']")) {
    const match = LOADER_SRC.exec(script.src);
    // A store without a custom domain is named there by its subdomain alone.
    if (match) return match[1].includes('.') ? match[1] : `${match[1]}.foxycart.com`;
  }

  return null;
}

export function stripScheme(value: string): string {
  return value.replace(/^https?:\/\//, '').replace(/\/+$/, '');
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

const productCache = new Map<string, Promise<CatalogProduct | null>>();

const CURRENCY_CODE = /^[A-Za-z]{3}$/;

/**
 * Gives each product the currency code its amounts are in: its own, else
 * `inherited` (a variant's parent's, or the list's). Anything that isn't a
 * code becomes `null`, and the amounts are then shown as plain numbers.
 */
export function withCurrency(product: CatalogProduct, inherited: unknown): CatalogProduct {
  const own = product.currency_code ?? inherited;
  product.currency_code =
    typeof own === 'string' && CURRENCY_CODE.test(own) ? own.toUpperCase() : null;
  for (const variant of product._embedded?.variants ?? [])
    withCurrency(variant, product.currency_code);
  return product;
}

/**
 * One product by SKU, or `null` when the store has no such product. Hidden
 * products load here too. Every element on the page shares one request per
 * SKU; a failed request is forgotten so the next element retries.
 */
export function fetchProduct(store: string, sku: string): Promise<CatalogProduct | null> {
  const key = `${store}\n${sku}`;
  let request = productCache.get(key);

  if (!request) {
    request = getJson<CatalogProduct>(
      `https://${store}/s/products/${encodeURIComponent(sku)}`
    ).then(
      product => withCurrency(product, null),
      (error: unknown) => {
        productCache.delete(key);
        if (error instanceof CatalogError && error.status === 404) return null;
        throw error;
      }
    );
    productCache.set(key, request);
  }

  return request;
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

  const body = await getJson<{
    total_items?: number;
    currency_code?: unknown;
    _links?: { next?: { href: string } };
    _embedded?: { 'fx:products'?: CatalogProduct[] };
  }>(url);

  const products = body._embedded?.['fx:products'] ?? [];
  for (const product of products) {
    withCurrency(product, body.currency_code);
    // A parent listed without its variants isn't cached as if it had them.
    if (product.product_type !== 'parent' || product._embedded?.variants) {
      productCache.set(`${store}\n${product.sku}`, Promise.resolve(product));
    }
  }

  return {
    products,
    total: body.total_items ?? products.length,
    next: body._links?.next?.href ?? null,
  };
}

/**
 * A request the browser refused to send or to let the page read. A CORS block
 * rejects with a bare `TypeError`, which doesn't say what to change.
 */
export class BlockedError extends Error {
  readonly host: string;

  constructor(host: string, message: string) {
    super(message);
    this.host = host;
  }
}

const blockedStores = new Set<string>();

/**
 * Logs why a catalog or settings request failed. A blocked one names the
 * origin to allow, once per store however many elements ask.
 */
export function warnFailure(error: unknown): void {
  if (!(error instanceof BlockedError)) {
    console.warn(error);
    return;
  }
  if (blockedStores.has(error.host)) return;
  blockedStores.add(error.host);
  console.warn(
    `[Foxy] Couldn't read https://${error.host}/s/products. If this website isn't in the store's allowed websites, add ${window.location.origin} in the Foxy admin.`
  );
}

export async function getJson<T>(url: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      credentials: 'omit',
      headers: { Accept: 'application/json' },
    });
  } catch (error) {
    throw error instanceof TypeError ? new BlockedError(new URL(url).host, error.message) : error;
  }
  if (!response.ok) {
    throw new CatalogError(response.status, `[Foxy] ${url} answered ${response.status}.`);
  }
  return (await response.json()) as T;
}

/** Forgets every cached product. For tests and stories. */
export function clearCatalogCache(): void {
  productCache.clear();
  blockedStores.clear();
}
