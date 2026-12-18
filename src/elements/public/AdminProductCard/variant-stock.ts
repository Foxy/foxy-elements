/** How many of a parent's variants are low or out of stock; in stock is counted only when none are. */
export type VariantStock = { low: number; out: number; in: number };

/** By variants URL and low-stock number, so cards that come and go don't ask again. */
export const variantStockCache = new Map<string, Promise<VariantStock | null>>();

// ponytail: the store's low-stock number only; a variant's own number would need a filter the API doesn't have.
export function loadVariantStock(
  variantsUrl: string,
  threshold: number,
  fetchJson: (url: string) => Promise<{ total_items: number }>
): Promise<VariantStock | null> {
  const key = `${variantsUrl} ${threshold}`;
  let request = variantStockCache.get(key);
  if (!request) {
    const count = (filters: Record<string, string>) => {
      const url = new URL(variantsUrl);
      url.searchParams.set('limit', '1');
      Object.entries(filters).forEach(([k, v]) => url.searchParams.set(k, v));
      return fetchJson(url.toString()).then(data => data.total_items);
    };
    request = Promise.all([
      count({ 'stock_level:greaterthan': '0', 'stock_level:lessthanorequal': String(threshold) }),
      count({ 'stock_level:lessthanorequal': '0' }),
    ])
      .then(async ([low, out]) => {
        const inStock =
          low || out ? 0 : await count({ 'stock_level:greaterthan': String(threshold) });
        return { low, out, in: inStock };
      })
      .catch(() => {
        variantStockCache.delete(key);
        return null;
      });
    variantStockCache.set(key, request);
  }
  return request;
}
