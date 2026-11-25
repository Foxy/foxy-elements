import type { TemplateResult } from 'lit-html';
import type { NucleonElement } from '../NucleonElement/NucleonElement';
import type { Data as ProductData } from '../ProductForm/types';
import type { Data } from './types';

import { TranslatableMixin } from '../../../mixins/translatable';
import { TwoLineCard } from '../CustomFieldCard/TwoLineCard';
import { ifDefined } from 'lit-html/directives/if-defined';
import { html } from 'lit-html';

const NS = 'product-stock-rule-card';
const Base = TranslatableMixin(TwoLineCard, NS);

/**
 * Card element displaying a product stock rule (`fx:product_stock_rule`): the
 * product whose stock a purchase takes from, and how many units it takes.
 *
 * @element foxy-product-stock-rule-card
 * @since 1.62.0
 */
export class ProductStockRuleCard extends Base<Data> {
  private __targetLoaderId = 'targetLoader';

  renderBody(): TemplateResult {
    return html`
      <foxy-nucleon
        infer=""
        class="hidden"
        href=${ifDefined(this.data?._links['fx:target_product'].href)}
        id=${this.__targetLoaderId}
        @update=${() => this.requestUpdate()}
      >
      </foxy-nucleon>

      ${super.renderBody({
        title: () => html`${this.__targetName}`,
        subtitle: data => html`
          <foxy-i18n
            infer=""
            key=${data.multiplier === 0 ? 'units_none' : 'units'}
            .options=${{ count: data.multiplier }}
          >
          </foxy-i18n>
        `,
      })}
    `;
  }

  get isBodyReady(): boolean {
    return super.isBodyReady && !!this.__target;
  }

  /** The target's name with its SKU, the SKU alone without a name, or the name alone when it's the SKU. */
  private get __targetName(): string {
    const target = this.__target;
    const name = target?.compiled_definition?.name || target?.definition?.name || '';
    const sku = target?.sku ?? '';
    return name && sku && name !== sku ? `${name} (${sku})` : name || sku;
  }

  private get __target() {
    type Loader = NucleonElement<ProductData>;
    return this.renderRoot.querySelector<Loader>(`#${this.__targetLoaderId}`)?.data;
  }
}
