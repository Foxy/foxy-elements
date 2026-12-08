import type { ProductDefinition } from '../types';

import { ownsPricing } from './inheritance';

/** Amounts by currency code, as the API stores them: strings, never rounded. It may send numbers. */
export type Amounts = Record<string, string>;

/** The currency code in a locale code helper label, such as `Currency: GBP:&pound;`. */
export function currencyFromLabel(label: string | undefined): string | null {
  return label?.match(/Currency:\s*([A-Z]{3})/)?.[1] ?? null;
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
  value: string | number
): Amounts | undefined {
  const next = { ...amounts };
  const text = String(value);
  if (text.trim() === '') delete next[code];
  else next[code] = text;
  return Object.keys(next).length ? next : undefined;
}

/** A short line of prices, such as `EUR 17.40, GBP 14.85 +1`. */
export function summarize(prices: Amounts | undefined, max = 2): string {
  const entries = Object.entries(prices ?? {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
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

/**
 * The currencies a store's template sets sell in, other than the store currency, loaded one page
 * of template sets at a time. A template set without a locale uses the store currency.
 */
export class TemplateSetCurrencies {
  /** Distinct currency codes in the order found. Never the store currency. */
  readonly codes: string[] = [];

  /** The first locale label seen for each code, without its currency part, to show and search. */
  readonly labels = new Map<string, string>();

  done = false;

  loading = false;

  error = false;

  private __helper: { values?: Record<string, string> } | null = null;

  private __offset = 0;

  /** The page being loaded, so that a call meanwhile waits for it instead of returning at once. */
  private __pending: Promise<void> | null = null;

  constructor(
    private readonly __params: {
      templateSets: string;
      localeCodes: string;
      storeCurrency: string | null;
      fetch: (url: string) => Promise<unknown>;
      pageSize?: number;
      onChange?: () => void;
    }
  ) {}

  /** Loads the next page, and the locale code helper before the first one. */
  next(): Promise<void> {
    if (this.done) return Promise.resolve();
    return (this.__pending ??= this.__load());
  }

  private async __load(): Promise<void> {
    this.loading = true;
    this.error = false;

    try {
      const { templateSets, localeCodes, storeCurrency, fetch } = this.__params;
      const limit = this.__params.pageSize ?? 20;
      this.__helper ??= (await fetch(localeCodes)) as { values?: Record<string, string> };

      const url = new URL(templateSets);
      url.searchParams.set('limit', String(limit));
      url.searchParams.set('offset', String(this.__offset));
      const page = (await fetch(url.toString())) as {
        total_items?: number | string;
        _embedded?: Record<string, { locale_code?: string }[]>;
      };
      const items = page?._embedded?.['fx:template_sets'] ?? [];

      for (const set of items) {
        const label = set.locale_code ? this.__helper?.values?.[set.locale_code] : undefined;
        const code = currencyFromLabel(label) ?? storeCurrency;
        if (code && code !== storeCurrency && !this.labels.has(code)) {
          this.codes.push(code);
          this.labels.set(code, (label ?? '').replace(/\s*\(Currency:[^)]*\)\s*$/, ''));
        }
      }

      this.__offset += items.length;
      if (!items.length || this.__offset >= Number(page?.total_items ?? 0)) this.done = true;
    } catch {
      this.error = true;
    } finally {
      this.loading = false;
      this.__pending = null;
      this.__params.onChange?.();
    }
  }

  /** Loads pages until there is a code to show, the end, or an error. True if there is a code. */
  async findOther(): Promise<boolean> {
    while (!this.codes.length && !this.done && !this.error) await this.next();
    return this.codes.length > 0;
  }

  /** Loads pages until the end or an error. */
  async loadAll(): Promise<void> {
    while (!this.done && !this.error) await this.next();
  }

  /** Clears the error and loads the next page. */
  retry(): Promise<void> {
    this.error = false;
    return this.next();
  }
}
