import type { ProductDefinition } from '../types';

import { ownsPricing } from './inheritance';

/** Amounts by currency code, as the API stores them: strings, never rounded. */
export type Amounts = Record<string, string>;

/** The currency code in a locale code helper label, such as `Currency: GBP:&pound;`. */
export function currencyFromLabel(label: string | undefined): string | null {
  return label?.match(/Currency:\s*([A-Za-z0-9]+)/)?.[1] ?? null;
}

/** The currency codes a definition has a price or a list price for, sorted. */
export function savedCodes(definition: ProductDefinition | undefined): string[] {
  const codes = new Set([
    ...Object.keys(definition?.prices ?? {}),
    ...Object.keys(definition?.list_prices ?? {}),
  ]);
  return [...codes].sort();
}

/** The definition whose pricing applies: the product's own when it sets any, else the inherited one. */
export function effectivePricing(
  own: ProductDefinition | undefined,
  inherited: ProductDefinition | undefined
): ProductDefinition | undefined {
  return ownsPricing(own) ? own : inherited;
}

/** `amounts` with `code` set to `value`, or removed when `value` is blank. Undefined when empty. */
export function withAmount(
  amounts: Amounts | undefined,
  code: string,
  value: string
): Amounts | undefined {
  const next = { ...amounts };
  if (value.trim() === '') delete next[code];
  else next[code] = value;
  return Object.keys(next).length ? next : undefined;
}

/** A short line of prices, such as `EUR 17.40, GBP 14.85 +1`. */
export function summarize(prices: Amounts | undefined, max = 2): string {
  const entries = Object.entries(prices ?? {});
  const shown = entries.slice(0, max).map(([code, amount]) => `${code} ${amount}`);
  const more = entries.length - max;
  return shown.join(', ') + (more > 0 ? ` +${more}` : '');
}

/** For each code, how many values set a price modifier but none for that code. */
export function missingPriceMods(
  values: { price_mod?: string | number; price_mods?: Amounts }[],
  codes: string[]
): Map<string, number> {
  const withMod = values.filter(
    v => v.price_mod !== undefined && v.price_mod !== null && v.price_mod !== ''
  );
  const missing = new Map<string, number>();
  for (const code of codes) {
    const count = withMod.filter(v => v.price_mods?.[code] === undefined).length;
    if (count > 0) missing.set(code, count);
  }
  return missing;
}
