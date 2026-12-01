import type { PropertyDeclarations } from 'lit-element';
import type { TemplateResult } from 'lit-html';
import type { Data } from './types';

import { TranslatableMixin } from '../../../mixins/translatable';
import { ConfigurableMixin } from '../../../mixins/configurable';
import { InternalCard } from '../../internal/InternalCard/InternalCard';
import { ifDefined } from 'lit-html/directives/if-defined';
import {
  STOCK_COLORS,
  currencyFormat,
  formatPrice,
  productStockState,
} from '../ProductList/listing';
import { html } from 'lit-html';

const NS = 'product-card';
const Base = ConfigurableMixin(TranslatableMixin(InternalCard, NS));

type StockState = 'in_stock' | 'low_stock' | 'out_of_stock' | 'untracked';

/**
 * Card element displaying a Foxy Product as a catalog list row.
 *
 * Shows a thumbnail, the name with a tag for templates and variants, the price
 * with its currency, and below the SKU, option values, how many are in stock
 * and, for parents, how many variants there are.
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
    };
  }

  /** ISO 4217 code of the price's currency, shown after it. When unset, the price is shown alone. */
  currencyCode: string | null = null;

  /** The store's low-stock number, used when the product has none of its own. */
  lowStockThreshold = 5;

  // 1x1 transparent placeholder so broken/missing image URLs don't trigger
  // alt-text rendering or layout shifts. Inlined to avoid an extra request.
  private static readonly __placeholder =
    'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="40" height="40"%3E%3Crect width="40" height="40" fill="%23E8E8E8"/%3E%3C/svg%3E';

  renderBody(): TemplateResult {
    const data = this.data;
    // As tall as the thumbnail, so the spinner's states have room.
    if (!data) return html`<div class="h-s" aria-hidden="true"></div>`;

    // What the product actually is, inheritance applied; a variant's own definition may hold only a name.
    const def = data.compiled_definition ?? data.definition ?? {};
    const name = def.name || data.sku;
    const thumbnailSrc = def.images?.[0]?.src;

    return html`
      <div class="flex items-start" style="gap: 0.75rem">
        <img
          class="relative h-s w-s object-cover rounded-s bg-contrast-20 flex-shrink-0 shadow-xs"
          src=${ifDefined(thumbnailSrc)}
          alt=""
          data-testid="thumbnail"
          @error=${(evt: Event) => {
            const img = evt.currentTarget as HTMLImageElement;
            img.src = ProductCard.__placeholder;
          }}
        />

        <div class="flex-1 min-w-0">
          <div class="flex items-center" style="gap: 0.5rem">
            <div class="flex-1 min-w-0 flex items-center" style="gap: 0.5rem">
              <span class="truncate text-m font-medium" data-testid="name">${name}</span>
              ${data.product_type === 'template' || data.product_type === 'variant'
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
            ${this.__renderPrice(Number(def.price ?? NaN))}
          </div>

          <div
            class="flex items-center text-s text-secondary leading-s"
            style="gap: 0.5rem; margin-top: 0.125rem"
          >
            ${this.__details(data, !!def.name).map(
              (detail, index) => html`
                ${index ? html`<span class="text-tertiary">&bull;</span>` : ''} ${detail}
              `
            )}
          </div>
        </div>
      </div>
    `;
  }

  private __renderPrice(price: number): TemplateResult | string {
    if (!Number.isFinite(price)) return '';
    return html`
      <span class="text-m text-tertiary whitespace-nowrap" data-testid="price">
        ${this.__formatPrice(price)}
      </span>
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

  /** What goes under the name, in order: the SKU, option values, flags, stock and variants. */
  private __details(data: Data, named: boolean): TemplateResult[] {
    const details: TemplateResult[] = [];
    if (named) details.push(html`<span class="truncate" data-testid="sku">${data.sku}</span>`);
    if (data.option_values && Object.keys(data.option_values).length) {
      details.push(html`
        <span class="truncate" data-testid="option-values">
          ${Object.values(data.option_values).join(' / ')}
        </span>
      `);
    }
    if (data.hidden) {
      details.push(html`<foxy-i18n data-testid="hidden" infer="" key="hidden"></foxy-i18n>`);
    }
    if (data.inherit_from_id && data.product_type !== 'variant') {
      details.push(
        html`<foxy-i18n data-testid="uses-template" infer="" key="uses_template"></foxy-i18n>`
      );
    }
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

  /** A dot in the state's colour, then how many are left: "12 in stock", "3 left". */
  private __renderStockIndicator(state: StockState, level: number | null): TemplateResult {
    return html`
      <span
        class="inline-flex items-center"
        style="gap: 0.25rem"
        data-testid="stock-indicator"
        data-state=${state}
      >
        <span
          class="inline-block rounded-full"
          style="width: 0.5rem; height: 0.5rem; background: ${STOCK_COLORS[state]}"
        ></span>
        <foxy-i18n infer="" key="stock_${state}" .options=${{ count: level ?? 0 }}></foxy-i18n>
      </span>
    `;
  }

  private get __stockState(): StockState {
    return this.data ? productStockState(this.data, this.lowStockThreshold) : 'untracked';
  }
}
