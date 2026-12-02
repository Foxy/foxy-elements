import type { PropertyDeclarations } from 'lit-element';
import type { TemplateResult } from 'lit-html';
import type { Data } from './types';

import { TranslatableMixin } from '../../../mixins/translatable';
import { ConfigurableMixin } from '../../../mixins/configurable';
import { InternalCard } from '../../internal/InternalCard/InternalCard';
import { currencyFormat, formatPrice, productStockState } from '../ProductList/listing';
import { html } from 'lit-html';

const NS = 'product-card';
const Base = ConfigurableMixin(TranslatableMixin(InternalCard, NS));

type StockState = 'in_stock' | 'low_stock' | 'out_of_stock' | 'untracked';

// Text colours, darker than the list's dots so they stay readable. Low stock needs action too.
const STOCK_TEXT_COLORS: Record<StockState, string> = {
  in_stock: 'var(--lumo-success-text-color)',
  low_stock: 'var(--lumo-error-text-color)',
  out_of_stock: 'var(--lumo-error-text-color)',
  untracked: 'inherit',
};

// As tall as the three lines next to it: the name, then two smaller lines, each 0.125rem below the last.
const THUMBNAIL_SIZE = `calc(
  var(--lumo-line-height-s) * var(--lumo-font-size-m) +
  2 * (var(--lumo-line-height-s) * var(--lumo-font-size-s) + 0.125rem)
)`;

/**
 * Card element displaying a Foxy Product as a catalog list row.
 *
 * Shows a thumbnail, or a placeholder when there is none, and up to three
 * lines: the name with a variant's option values and a tag for templates; the
 * SKU; and the price with its currency, then how many are in stock or, for
 * parents, how many variants.
 *
 * @element foxy-product-card
 * @since 1.62.0
 */
export class ProductCard extends Base<Data> {
  static get properties(): PropertyDeclarations {
    return {
      ...super.properties,
      currencyCode: { type: String, attribute: 'currency-code' },
      lowStockThreshold: { type: Number, attribute: 'low-stock-threshold' },
      __failedImage: { attribute: false },
    };
  }

  /** ISO 4217 code of the price's currency, shown after it. When unset, the price is shown alone. */
  currencyCode: string | null = null;

  /** The store's low-stock number, used when the product has none of its own. */
  lowStockThreshold = 5;

  /** The image URL that failed to load. The card shows a plain placeholder then, like for no image. */
  private __failedImage: string | null = null;

  renderBody(): TemplateResult {
    const data = this.data;
    // As tall as the thumbnail, so the card keeps its height while it loads.
    if (!data) return html`<div style="height: ${THUMBNAIL_SIZE}" aria-hidden="true"></div>`;

    // What the product actually is, inheritance applied; a variant's own definition may hold only a name.
    const def = data.compiled_definition ?? data.definition ?? {};
    const name = def.name || data.sku;
    const thumbnailSrc = def.images?.[0]?.src;

    return html`
      <div class="flex items-start" style="gap: 0.75rem">
        ${thumbnailSrc && thumbnailSrc !== this.__failedImage
          ? html`
              <img
                class="relative object-cover rounded-s flex-shrink-0 shadow-xs"
                style="width: ${THUMBNAIL_SIZE}; height: ${THUMBNAIL_SIZE}"
                src=${thumbnailSrc}
                alt=""
                data-testid="thumbnail"
                @error=${() => (this.__failedImage = thumbnailSrc)}
              />
            `
          : html`
              <div
                class="rounded-s bg-contrast-10 flex-shrink-0"
                style="width: ${THUMBNAIL_SIZE}; height: ${THUMBNAIL_SIZE}"
                data-testid="thumbnail-placeholder"
                aria-hidden="true"
              ></div>
            `}

        <div class="flex-1 min-w-0">
          <div class="flex items-center" style="gap: 0.5rem">
            <span class="truncate text-m font-medium leading-s" data-testid="name">
              ${name}${this.__renderOptionValues(data)}
            </span>
            ${data.product_type === 'template'
              ? html`
                  <foxy-i18n
                    class="flex-shrink-0 rounded-s px-xs bg-contrast-5 text-s text-secondary"
                    data-testid="type-badge"
                    data-type=${data.product_type}
                    infer=""
                    key="type_${data.product_type}"
                  >
                  </foxy-i18n>
                `
              : ''}
          </div>

          ${[this.__identity(data, !!def.name), this.__status(data, Number(def.price ?? NaN))].map(
            line =>
              line.length
                ? html`
                    <div
                      class="flex items-center text-s text-secondary leading-s"
                      style="gap: 0.5rem; margin-top: 0.125rem"
                    >
                      ${line.map(
                        (detail, index) => html`
                          ${index ? html`<span class="text-tertiary">&bull;</span>` : ''} ${detail}
                        `
                      )}
                    </div>
                  `
                : ''
          )}
        </div>
      </div>
    `;
  }

  private __renderPrice(price: number): TemplateResult {
    return html`
      <span class="whitespace-nowrap" data-testid="price"> ${this.__formatPrice(price)} </span>
    `;
  }

  /** "1,200 JPY": the amount with its currency's own decimals, then its code. */
  private __formatPrice(price: number): string {
    const code = this.currencyCode;
    const parts = code ? currencyFormat(code, this.lang)?.formatToParts(price) : null;
    if (!code || !parts) return formatPrice(price, null, this.lang);
    const amount = parts.filter(part => part.type !== 'currency').map(part => part.value);
    return `${amount.join('').trim()} ${code}`;
  }

  /** A variant's option values, after the name: "M / Black". */
  private __renderOptionValues(data: Data): TemplateResult | string {
    const values = Object.values(data.option_values ?? {});
    if (!values.length) return '';
    return html` &ndash; <span data-testid="option-values">${values.join(' / ')}</span>`;
  }

  /** The second line: the SKU, unless the name already is the SKU. */
  private __identity(data: Data, named: boolean): TemplateResult[] {
    return named ? [html`<span class="truncate" data-testid="sku">${data.sku}</span>`] : [];
  }

  /** The third line: the price, then stock or variants, and flags. */
  private __status(data: Data, price: number): TemplateResult[] {
    const details: TemplateResult[] = [];
    if (Number.isFinite(price)) details.push(this.__renderPrice(price));
    // A parent's stock is its variants'; a template's is only what its products start with.
    if (data.product_type === 'template') {
      if (typeof data.stock_level === 'number')
        details.push(this.__renderStartingStock(data.stock_level));
    } else if (data.product_type !== 'parent') {
      details.push(this.__renderStockIndicator(this.__stockState, data.stock_level));
    }
    if (data.product_type === 'parent' && data.variant_count > 0) {
      details.push(html`
        <foxy-i18n
          data-testid="variant-count"
          infer=""
          key="variant_count"
          .options=${{ count: data.variant_count }}
        >
        </foxy-i18n>
      `);
    }
    if (data.hidden) {
      details.push(html`<foxy-i18n data-testid="hidden" infer="" key="hidden"></foxy-i18n>`);
    }
    return details;
  }

  private __renderStartingStock(level: number): TemplateResult {
    return html`
      <foxy-i18n
        data-testid="starting-stock"
        infer=""
        key="starting_stock"
        .options=${{ count: level }}
      >
      </foxy-i18n>
    `;
  }

  /** How many are left, in the state's colour: "12 in stock", "3 left". */
  private __renderStockIndicator(state: StockState, level: number | null): TemplateResult {
    return html`
      <span
        class="whitespace-nowrap"
        style="color: ${STOCK_TEXT_COLORS[state]}"
        data-testid="stock-indicator"
        data-state=${state}
      >
        <foxy-i18n infer="" key="stock_${state}" .options=${{ count: level ?? 0 }}></foxy-i18n>
      </span>
    `;
  }

  private get __stockState(): StockState {
    return this.data ? productStockState(this.data, this.lowStockThreshold) : 'untracked';
  }
}
