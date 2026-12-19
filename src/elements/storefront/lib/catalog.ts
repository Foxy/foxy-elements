import type { CatalogProduct } from './types';

/** What a Foxy 2.0 page's `loader.js` leaves on `window`, as far as these elements read it. */
export interface Foxy2Global {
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

/** A host given with or without a scheme and trailing slashes: `https://example.com/` is `example.com`. */
export function bareHost(value: string): string {
  return value.replace(/^https?:\/\//, '').replace(/\/+$/, '');
}

/**
 * The domain a store's name names, as the elements that take a `store`
 * (`foxy-donation`, the items form) have it. A bare name is a
 * `.foxycart.com` store.
 */
export function storeHost(store: string): string {
  const host = bareHost(store);
  return host.includes('.') ? host : `${host}.foxycart.com`;
}

/**
 * The store's cart. 2.0 intercepts only links and forms whose URL contains
 * `FC.settings.storedomain + "/cart"`, so `store` must be exactly that domain.
 */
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
