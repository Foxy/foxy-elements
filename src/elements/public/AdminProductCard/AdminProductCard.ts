import type { PropertyDeclarations } from 'lit-element';
import type { TemplateResult } from 'lit-html';
import type { Data } from './types';

import { TranslatableMixin } from '../../../mixins/translatable';
import { ConfigurableMixin } from '../../../mixins/configurable';
import { InternalCard } from '../../internal/InternalCard/InternalCard';
import {
  DEFAULT_LOW_STOCK_THRESHOLD,
  StockState,
  currencyFormat,
  formatPrice,
  productStockState,
} from '../AdminProductList/listing';
import { html, svg } from 'lit-html';

const NS = 'admin-product-card';
const Base = ConfigurableMixin(TranslatableMixin(InternalCard, NS));

// One color per state, shared by the icon and its label.
const STOCK_COLORS: Record<StockState, string> = {
  in_stock: 'var(--lumo-success-text-color)',
  low_stock: 'var(--lumo-error-text-color)',
  out_of_stock: 'var(--lumo-error-text-color)',
  untracked: 'var(--lumo-secondary-text-color)',
};

/**
 * A stock state's icon, readable without color: filled for in stock, half filled for low,
 * a ring for out of stock, a dashed ring for not tracked. Decorative; label it where it's used.
 */
function renderStockIcon(state: StockState): TemplateResult {
  return svg`
    <svg viewBox="0 0 10 10" style="width: 0.625rem; height: 0.625rem; flex-shrink: 0; color: ${
      STOCK_COLORS[state]
    }" aria-hidden="true">
      <circle cx="5" cy="5" r="4.25" fill=${
        state === 'in_stock' ? 'currentColor' : 'none'
      } stroke="currentColor" stroke-width="1.5" stroke-dasharray=${
    state === 'untracked' ? '2 1.35' : 'none'
  } />
      ${
        state === 'low_stock'
          ? svg`<path d="M5 0.75a4.25 4.25 0 0 0 0 8.5z" fill="currentColor" transform="rotate(-135 5 5)" />`
          : ''
      }
    </svg>
  `;
}

/** How many of a parent's variants are low or out of stock; in stock is counted only when none are. */
type VariantStock = { low: number; out: number; in: number };

/** The counts to show: low and out, or the ones in stock when there are none. */
function variantStockParts(counts: VariantStock): [string, number][] {
  const parts: [string, number][] = [
    ['variants_low', counts.low],
    ['variants_out', counts.out],
    ['variants_in', counts.low || counts.out ? 0 : counts.in],
  ];
  return parts.filter(([, count]) => count > 0);
}

/** The state of the variants' worst one, or `null` when none is counted. */
function worstState(counts: VariantStock | null): StockState | null {
  if (counts?.out) return 'out_of_stock';
  if (counts?.low) return 'low_stock';
  return counts?.in ? 'in_stock' : null;
}

/** By variants URL and low-stock number, so cards that come and go don't ask again. */
const variantStockCache = new Map<string, Promise<VariantStock | null>>();

// ponytail: the store's low-stock number only; a variant's own number would need a filter the API doesn't have.
function loadVariantStock(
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

/** " light blue ": lower case, words split by single spaces, padded, for whole-word matching. */
function words(text: string): string {
  return ` ${text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()} `;
}

// As tall as the name and the line below it.
const THUMBNAIL_SIZE = `calc(
  var(--lumo-line-height-s) * var(--lumo-font-size-m) +
  var(--lumo-line-height-s) * var(--lumo-font-size-s) + 0.125rem
)`;

/**
 * Card element displaying a Foxy Product as a two-line catalog row.
 *
 * Shows a thumbnail, or a placeholder when there is none, with a badge on it
 * for parents. The first line is the name with a variant's option values and a
 * tag for templates. The second is the price, or the variant count for a
 * parent, then the SKU and a flag for hidden products. Narrow, the stock
 * state is a dot on the right of the first line. With `wide`, the SKU and the
 * stock get columns of fixed widths, so cards in a list line up. A parent that
 * has no stock of its own shows how many of its variants are low, out of
 * stock or in stock, which the card loads from its variants.
 *
 * @element foxy-admin-product-card
 * @since 1.62.0
 */
export class AdminProductCard extends Base<Data> {
  static get properties(): PropertyDeclarations {
    return {
      ...super.properties,
      currencyCode: { type: String, attribute: 'currency-code' },
      lowStockThreshold: { type: Number, attribute: 'low-stock-threshold' },
      __failedImage: { attribute: false },
      __variantStock: { attribute: false },
      wide: { type: Boolean },
      hideTemplateTag: { type: Boolean, attribute: 'hide-template-tag' },
    };
  }

  /** Forgets the cached variant stock counts, so cards ask again. Call it after products change. */
  static clearVariantStockCache(): void {
    variantStockCache.clear();
  }

  /** ISO 4217 code of the price's currency, shown after it. When unset, the price is shown alone. */
  currencyCode: string | null = null;

  /** The store's low-stock number, used when the product has none of its own. */
  lowStockThreshold = DEFAULT_LOW_STOCK_THRESHOLD;

  /** Shows the SKU and stock columns. A list sets it from its own width. */
  wide = false;

  /** Leaves out the "Template" tag, for a list of templates only. */
  hideTemplateTag = false;

  /** The image URL that failed to load. The card shows a plain placeholder then, like for no image. */
  private __failedImage: string | null = null;

  /** A parent's variants that are low or out of stock, once they load. */
  private __variantStock: VariantStock | null = null;

  private __variantStockKey = '';

  renderBody(): TemplateResult {
    const data = this.data;
    if (!data) return html`<div style="height: ${THUMBNAIL_SIZE}" aria-hidden="true"></div>`;

    const def = data.compiled_definition ?? data.definition ?? {};
    const name = def.name || data.sku;
    const src = def.images?.[0]?.src;
    const price = Number(def.price ?? NaN);
    const state = this.__stockState;
    const isParent = data.product_type === 'parent';
    // A template's stock is not real stock.
    const isTemplate = data.product_type === 'template';
    // A variant with a name of its own often has the value in it already. Whole words only, so "S" stays for "Shirt".
    const nameWords = words(name ?? '');
    const values = Object.values(data.option_values ?? {}).filter(
      value => !nameWords.includes(words(value))
    );
    // A parent has a count of its own only when its variants share it.
    const hasStock = !isTemplate && state !== 'untracked';
    const counts = isParent && !hasStock ? this.__variantStock : null;
    const worst = worstState(counts);

    return html`
      <div class="flex items-center" style="gap: 0.75rem">
        <div
          class="relative flex-shrink-0"
          style="width: ${THUMBNAIL_SIZE}; height: ${THUMBNAIL_SIZE}"
        >
          ${src && src !== this.__failedImage
            ? html`
                <img
                  class="w-full h-full object-cover rounded-s shadow-xs"
                  data-testid="thumbnail"
                  src=${src}
                  alt=""
                  @error=${() => (this.__failedImage = src)}
                />
              `
            : html`<div
                class="w-full h-full rounded-s bg-contrast-10"
                data-testid="thumbnail-placeholder"
                aria-hidden="true"
              ></div>`}
          ${isParent
            ? html`
                <span
                  class="absolute flex items-center justify-center rounded-s"
                  data-testid="parent-badge"
                  style="right: 0; bottom: 0; width: 1rem; height: 1rem; background: var(--lumo-primary-color); color: var(--lumo-primary-contrast-color)"
                  aria-hidden="true"
                >
                  ${svg`<svg viewBox="0 0 10 10" fill="currentColor" style="width: 0.625rem; height: 0.625rem"><circle cx="3" cy="3" r="1.25" /><circle cx="7" cy="3" r="1.25" /><circle cx="3" cy="7" r="1.25" /><circle cx="7" cy="7" r="1.25" /></svg>`}
                </span>
              `
            : ''}
        </div>

        <div class="flex-1 min-w-0">
          <div class="flex items-center text-m font-medium leading-s" style="gap: 0.5rem">
            <span class="truncate min-w-0" data-testid="name">
              ${name}${values.length
                ? html` &ndash; <span data-testid="option-values">${values.join(' / ')}</span>`
                : ''}
            </span>
            ${isTemplate && !this.hideTemplateTag
              ? html`
                  <span
                    class="flex-shrink-0 rounded-s px-xs text-s font-normal"
                    data-testid="type-badge"
                    style="background: var(--lumo-primary-color-10pct); color: var(--lumo-primary-text-color)"
                  >
                    <foxy-i18n infer="" key="type_template"></foxy-i18n>
                  </span>
                `
              : ''}
            ${!this.wide && (hasStock || worst)
              ? html`<span class="flex" style="margin-left: auto"
                  >${worst
                    ? this.__renderDot(worst, this.__variantStockLabel(counts!))
                    : this.__renderDot(state)}</span
                >`
              : ''}
          </div>
          <div
            class="flex items-center text-s text-secondary leading-s"
            style="gap: 0.375rem; margin-top: 0.125rem"
          >
            ${isParent
              ? html`<foxy-i18n
                  class="text-secondary"
                  data-testid="variant-count"
                  infer=""
                  key="variant_count"
                  .options=${{ count: data.variant_count }}
                >
                </foxy-i18n>`
              : Number.isFinite(price)
              ? html`<span class="whitespace-nowrap" data-testid="price"
                  >${this.__formatPrice(price)}</span
                >`
              : ''}
            ${!this.wide && data.sku
              ? html`
                  <span aria-hidden="true">&bull;</span>
                  <span class="truncate min-w-0" data-testid="sku">${data.sku}</span>
                `
              : ''}
            ${data.hidden
              ? html`<foxy-i18n data-testid="hidden" infer="" key="hidden"></foxy-i18n>`
              : ''}
          </div>
        </div>

        ${this.wide
          ? html`
              <div
                class="flex-shrink-0 min-w-0 flex items-center text-s text-secondary"
                style="width: 14rem; gap: 0.375rem"
                data-testid="sku-column"
              >
                ${data.sku
                  ? html`
                      <span
                        class="flex-shrink-0 rounded-s"
                        style="padding: 0 0.25rem; border: 1px solid currentColor; font-size: 0.625rem; line-height: 1rem; letter-spacing: 0.04em"
                        >SKU</span
                      >
                      <span class="truncate">${data.sku}</span>
                    `
                  : ''}
              </div>
              <div
                class="flex-shrink-0 text-s leading-s"
                style="width: 12rem"
                data-testid="stock-column"
              >
                ${hasStock
                  ? this.__renderStock(data, state)
                  : worst
                  ? this.__renderVariantStock(counts!, worst)
                  : ''}
              </div>
            `
          : ''}
      </div>
    `;
  }

  updated(changes: Map<string, unknown>): void {
    super.updated(changes);
    const data = this.data;
    const href = data?._links?.['fx:product_variants']?.href;
    const needed =
      data?.product_type === 'parent' &&
      data.stock_level === null &&
      data.variant_count > 0 &&
      !!href;
    const key = needed ? `${href} ${this.lowStockThreshold}` : '';
    if (key === this.__variantStockKey) return;
    this.__variantStockKey = key;
    this.__variantStock = null;
    if (!needed) return;
    loadVariantStock(href!, this.lowStockThreshold, url =>
      this._fetch<{ total_items: number }>(url)
    ).then(counts => {
      if (this.__variantStockKey === key) this.__variantStock = counts;
    });
  }

  /** "1,200 JPY": the amount with its currency's own decimals, then its code. */
  private __formatPrice(price: number): string {
    const code = this.currencyCode;
    const parts = code ? currencyFormat(code, this.lang)?.formatToParts(price) : null;
    if (!code || !parts) return formatPrice(price, null, this.lang);
    const amount = parts.filter(part => part.type !== 'currency').map(part => part.value);
    return `${amount.join('').trim()} ${code}`;
  }

  private __renderDot(state: StockState, label = this.t(`state_${state}`)): TemplateResult {
    return html`
      <span
        class="inline-flex flex-shrink-0"
        role="img"
        aria-label=${label}
        title=${label}
        data-testid="stock-dot"
        data-state=${state}
      >
        ${renderStockIcon(state)}
      </span>
    `;
  }

  /** One line in the state's color: its dot, then how many are left, or "Out of stock" when none are. */
  private __renderStock(data: Data, state: StockState): TemplateResult {
    const left = state === 'in_stock' || state === 'low_stock';
    return html`
      <div
        class="flex items-center whitespace-nowrap"
        style="gap: 0.5rem; color: ${STOCK_COLORS[state]}"
      >
        ${this.__renderDot(state)}
        ${left
          ? html`<foxy-i18n
              infer=""
              key=${this.__hasInitial(data) ? 'stock_details_of' : 'stock_details'}
              .options=${{ count: data.stock_level, total: data.stock_level_initial }}
            ></foxy-i18n>`
          : html`<foxy-i18n infer="" key="state_${state}"></foxy-i18n>`}
      </div>
    `;
  }

  /** "2 low • 1 out" in the error color, or "3 in stock" in the success color when none are. */
  private __renderVariantStock(counts: VariantStock, worst: StockState): TemplateResult {
    return html`
      <div
        class="flex items-center whitespace-nowrap"
        style="gap: 0.375rem; color: ${STOCK_COLORS[worst]}"
        data-testid="variant-stock"
      >
        <span class="flex" style="margin-right: 0.125rem">
          ${this.__renderDot(worst, this.__variantStockLabel(counts))}
        </span>
        ${variantStockParts(counts).map(
          ([key, count], index) => html`
            ${index ? html`<span aria-hidden="true">&bull;</span>` : ''}
            <foxy-i18n infer="" key=${key} .options=${{ count }}></foxy-i18n>
          `
        )}
      </div>
    `;
  }

  private __variantStockLabel(counts: VariantStock): string {
    return variantStockParts(counts)
      .map(([key, count]) => this.t(key, { count }))
      .join(', ');
  }

  /** Whether "of N" reads right: the starting count is set and not below what's left, as after a restock past it. */
  private __hasInitial(data: Data): boolean {
    const initial = data.stock_level_initial;
    return typeof initial === 'number' && initial >= (data.stock_level ?? 0);
  }

  private get __stockState(): StockState {
    return this.data ? productStockState(this.data, this.lowStockThreshold) : 'untracked';
  }
}
