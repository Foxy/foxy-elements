import type { Data, ProductDefinition } from './types';

import { findValue, isBlank } from './catalog';
import { getResourceId } from '@foxy.io/sdk/core';

export type StockState = 'in_stock' | 'low_stock' | 'out_of_stock' | 'untracked';

export const DEFAULT_LOW_STOCK_THRESHOLD = 5;

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

export const STOCK_COLORS: Record<StockState, string> = {
  in_stock: '#2DBE60',
  low_stock: '#E8A317',
  out_of_stock: '#C2402F',
  untracked: '#A9B0B8',
};

/** A product that isn't a variant, with its active variants. */
export interface ProductGroup {
  product: Data;
  variants: Data[];
}

export interface StockSummary {
  state: StockState;
  /** Units across everything in the group that holds stock. */
  units: number;
  /** How many stock holders are at zero, and how many are low. */
  out: number;
  low: number;
  holders: number;
}

/** A threshold of 0 means nothing counts as low. */
export function stockState(level: number | null | undefined, threshold: number): StockState {
  if (level === null || level === undefined) return 'untracked';
  if (level <= 0) return 'out_of_stock';
  return level <= threshold ? 'low_stock' : 'in_stock';
}

/**
 * What counts as low for this product: its own number when it has one, which
 * it may inherit from its parent or template, else the store's.
 */
export function lowStockThresholdOf(product: Data, storeThreshold: number): number {
  const own = product.compiled_definition?.low_stock_threshold;
  return typeof own === 'number' && own >= 0 ? own : storeThreshold;
}

/** The stock state of one product, by its own low-stock number or the store's. */
export function productStockState(product: Data, storeThreshold: number): StockState {
  return stockState(product.stock_level, lowStockThresholdOf(product, storeThreshold));
}

export function productId(product: Data): number {
  return Number(getResourceId(product._links.self.href));
}

/** A field of the compiled definition, or of the product's own when the compiled one lacks it. */
export function compiledOrOwn<K extends keyof ProductDefinition>(
  data: Data | null,
  key: K
): ProductDefinition[K] | undefined {
  return data?.compiled_definition?.[key] ?? data?.definition?.[key];
}

/** The name with inheritance applied, or an empty string for a product without one. */
export function productName(product: Data): string {
  return product.compiled_definition?.name || product.definition?.name || '';
}

/** The name, or the SKU for a product without one. */
export function productTitle(product: Data): string {
  return productName(product) || product.sku;
}

/** A product's name with its SKU, the SKU alone without a name, or the name alone when it's the SKU. */
export function productLabel(product: Data | null | undefined): string {
  const name = product ? productName(product) : '';
  const sku = product?.sku ?? '';
  return name && sku && name !== sku ? `${name} (${sku})` : name || sku;
}

/**
 * Groups variants under their product and sorts the groups by name, then SKU,
 * which is the order the rows are shown in. A product without a name sorts by
 * its SKU.
 */
export function groupProducts(products: readonly Data[]): ProductGroup[] {
  const groups = new Map<number, ProductGroup>();
  const active = products.filter(product => !product.deleted_at);

  for (const product of active) {
    if (product.product_type !== 'variant') {
      groups.set(productId(product), { product, variants: [] });
    }
  }

  for (const product of active) {
    if (product.product_type !== 'variant') continue;
    groups.get(product.inherit_from_id as number)?.variants.push(product);
  }

  const key = (group: ProductGroup) => productTitle(group.product);
  const result = Array.from(groups.values());
  result.forEach(group => group.variants.sort((a, b) => collator.compare(a.sku, b.sku)));
  return result.sort(
    (a, b) => collator.compare(key(a), key(b)) || collator.compare(a.product.sku, b.product.sku)
  );
}

function toNumber(value: unknown): number | null {
  if (isBlank(value)) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

/**
 * What a variant costs: its own price, or its parent's plus the price changes
 * of its option values, which only apply to a variant that sets no price.
 */
export function variantPrice(parent: Data, variant: Data): number | null {
  const own = toNumber(variant.definition?.price);
  if (own !== null) return own;

  const base = toNumber(compiledOrOwn(parent, 'price'));
  if (base === null) return null;

  const options = compiledOrOwn(parent, 'options') ?? [];
  const values = variant.option_values ?? {};
  let price = base;
  for (const option of options) {
    const value = findValue(option.values, values[option.name]);
    price += toNumber(value?.price_mod) ?? 0;
  }
  return price;
}

/** Lowest and highest price in the group; equal for a product without variants. */
export function priceRange(group: ProductGroup): [number, number] | null {
  const prices = group.variants.length
    ? group.variants.map(variant => variantPrice(group.product, variant))
    : [toNumber(compiledOrOwn(group.product, 'price'))];
  const known = prices.filter((price): price is number => price !== null);
  if (!known.length) return null;
  return [Math.min(...known), Math.max(...known)];
}

/**
 * The products in a group that hold stock of their own: the product itself,
 * its variants, or both. A template's stock is only where new products start.
 */
export function stockHolders(group: ProductGroup): Data[] {
  if (group.product.product_type === 'template') return [];
  return [group.product, ...group.variants].filter(
    product => product.stock_level !== null && product.stock_level !== undefined
  );
}

/** Units across stock holders, or `null` when there are none. */
function unitsOf(holders: Data[]): number | null {
  if (!holders.length) return null;
  return holders.reduce((sum, holder) => sum + Math.max(0, holder.stock_level ?? 0), 0);
}

export function stockSummary(group: ProductGroup, threshold: number): StockSummary {
  const holders = stockHolders(group);
  const states = holders.map(holder => productStockState(holder, threshold));
  const units = unitsOf(holders) ?? 0;
  const out = states.filter(state => state === 'out_of_stock').length;
  const low = states.filter(state => state === 'low_stock').length;

  let state: StockState = 'in_stock';
  if (!holders.length) state = 'untracked';
  else if (out === holders.length) state = 'out_of_stock';
  else if (out || low) state = 'low_stock';

  return { state, units, out, low, holders: holders.length };
}

/**
 * Formats amounts in `currency` with that currency's own decimals ("¥1,200",
 * "KWD 1.235"). `null` when the code or `lang` isn't one Intl knows.
 */
export function currencyFormat(currency: string, lang: string): Intl.NumberFormat | null {
  try {
    return new Intl.NumberFormat(lang || undefined, { style: 'currency', currency });
  } catch {
    return null;
  }
}

/** An amount in `currency`; without a known currency, a number with two decimals. */
export function formatPrice(amount: number, currency: string | null, lang: string): string {
  const format = currency ? currencyFormat(currency, lang) : null;
  if (format) return format.format(amount);
  try {
    return amount.toLocaleString(lang || undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  } catch {
    return amount.toFixed(2);
  }
}

const PAGE_SIZE = 200;

/** Every resource of a collection, page by page. */
export async function loadAll<T>(
  href: string,
  rel: string,
  fetchPage: (url: string) => Promise<unknown>
): Promise<T[]> {
  const resources: T[] = [];
  const url = new URL(href);
  url.searchParams.set('limit', String(PAGE_SIZE));

  for (let offset = 0; ; offset += PAGE_SIZE) {
    url.searchParams.set('offset', String(offset));
    const page = (await fetchPage(url.toString())) as {
      total_items?: number | string;
      _embedded?: Record<string, T[]>;
    };
    const items = page?._embedded?.[rel] ?? [];
    resources.push(...items);
    if (!items.length || offset + items.length >= Number(page.total_items ?? 0)) break;
  }

  return resources;
}

/** Every product of a `fx:products` collection, page by page. Callers leave out deleted ones. */
export function loadAllProducts(
  href: string,
  fetchPage: (url: string) => Promise<unknown>
): Promise<Data[]> {
  return loadAll<Data>(href, 'fx:products', fetchPage);
}

/** What the list needs of a product collection. */
export interface ListedCollection {
  id: number;
  name: string;
  /** Its place in the tree, such as `/coffee/blends`. */
  path: string;
}

/** How far below the top of the tree a path such as `/coffee/blends` sits: 0 for a top-level one. */
export function collectionDepth(path: string): number {
  return Math.max(0, path.split('/').filter(Boolean).length - 1);
}

/** The collections in tree order, each with its depth and its ancestors' names before its own. */
export function collectionTree(
  collections: readonly ListedCollection[]
): (ListedCollection & { depth: number; trail: string })[] {
  const names = new Map(collections.map(collection => [collection.path, collection.name]));
  // Segment by segment, so that /coffee-beans can't land between /coffee and /coffee/blends.
  const key = (collection: ListedCollection) => collection.path.split('/').join('\u0000');
  return [...collections]
    .sort((a, b) => Number(key(a) > key(b)) - Number(key(a) < key(b)))
    .map(collection => {
      const slugs = collection.path.split('/').filter(Boolean);
      const trail = slugs.map((_, i) => names.get(`/${slugs.slice(0, i + 1).join('/')}`));
      return {
        ...collection,
        depth: collectionDepth(collection.path),
        trail: trail.filter(Boolean).join(' › ') || collection.name,
      };
    });
}
