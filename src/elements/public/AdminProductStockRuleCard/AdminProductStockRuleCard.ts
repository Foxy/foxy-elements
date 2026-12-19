import type { TemplateResult } from 'lit-html';
import type { NucleonElement } from '../NucleonElement/NucleonElement';
import type { Data as ProductData } from '../AdminProductForm/types';
import type { Data } from './types';

import { TranslatableMixin } from '../../../mixins/translatable';
import { TwoLineCard } from '../CustomFieldCard/TwoLineCard';
import { productLabel } from '../AdminProductForm/listing';
import { getResourceId } from '@foxy.io/sdk/core';
import { ifDefined } from 'lit-html/directives/if-defined';
import { html } from 'lit-html';

const NS = 'admin-product-stock-rule-card';
const Base = TranslatableMixin(TwoLineCard, NS);

/**
 * Card element displaying a product stock rule (`fx:product_stock_rule`): the
 * product whose stock a purchase takes from, and how many units it takes.
 *
 * @element foxy-admin-product-stock-rule-card
 * @since 1.62.0
 */
export class AdminProductStockRuleCard extends Base<Data> {
  private __targetLoaderId = 'targetLoader';

  renderBody(): TemplateResult {
    return html`
      <foxy-nucleon
        infer=""
        class="hidden"
        href=${ifDefined(this.data?._links['fx:target_product']?.href)}
        id=${this.__targetLoaderId}
        @update=${() => this.requestUpdate()}
      >
      </foxy-nucleon>

      ${super.renderBody({
        title: data => {
          // A target that doesn't load is still named, by its id.
          const href = data._links['fx:target_product']?.href;
          return html`${productLabel(this.__targetLoader?.data) ||
          (href ? getResourceId(href) : '')}`;
        },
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
    const target = this.__targetLoader;
    return super.isBodyReady && (!!target?.data || !!target?.in('fail'));
  }

  private get __targetLoader() {
    type Loader = NucleonElement<ProductData>;
    return this.renderRoot.querySelector<Loader>(`#${this.__targetLoaderId}`);
  }
}
