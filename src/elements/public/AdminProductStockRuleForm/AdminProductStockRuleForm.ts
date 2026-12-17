import type { PropertyDeclarations } from 'lit-element';
import type { NucleonElement } from '../NucleonElement/NucleonElement';
import type { HALJSONResource, NucleonV8N } from '../NucleonElement/types';
import type { TemplateResult } from 'lit-html';
import type { Data as ProductData } from '../AdminProductForm/types';
import type { Data } from './types';

import { TranslatableMixin } from '../../../mixins/translatable';
import { BooleanSelector, getResourceId } from '@foxy.io/sdk/core';
import { InternalForm } from '../../internal/InternalForm/InternalForm';
import { ifDefined } from 'lit-html/directives/if-defined';
import { productLabel } from '../AdminProductList/listing';
import { html } from 'lit-html';

const NS = 'admin-product-stock-rule-form';
const Base = TranslatableMixin(InternalForm, NS);

/**
 * Form element for a product stock rule (`fx:product_stock_rule`). Create it by
 * POSTing to the source product's `fx:product_stock_rules` link. The API can't
 * change a rule once it exists, so a saved rule can only be deleted.
 *
 * @element foxy-admin-product-stock-rule-form
 * @since 1.62.0
 */
export class AdminProductStockRuleForm extends Base<Data> {
  static get properties(): PropertyDeclarations {
    return {
      ...super.properties,
      products: {},
      currencyCode: { attribute: 'currency-code' },
    };
  }

  static get v8n(): NucleonV8N<Data> {
    return [
      ({ target_product_id: v }) => !!v || 'target:v8n_required',
      ({ multiplier: v }) =>
        v === undefined || (Number.isInteger(v) && v >= 0) || 'multiplier:v8n_invalid',
    ];
  }

  /** Link to the store's `fx:products` collection, used by the target picker. */
  products: string | null = null;

  /** ISO 4217 code of the store's currency, shown after the prices in the target picker. */
  currencyCode: string | null = null;

  private __targetLoaderId = 'targetLoader';

  // The picker works in hrefs; the rule stores target_product_id. A product's
  // href is /products/{id} beside /stores/{id}.
  private readonly __targetGetValue = () => {
    const id = this.form.target_product_id;
    if (!id) return undefined;
    const target = this.data?._links['fx:target_product']?.href;
    if (target) return target;
    if (this.products) return new URL(`../../products/${id}`, this.products).toString();
  };

  private readonly __targetSetValue = (href: string) => {
    const id = getResourceId(href);
    this.edit({ target_product_id: typeof id === 'number' ? id : undefined });
  };

  private readonly __targetDisplayValueOptions = (resource: HALJSONResource) => {
    return { label: productLabel(resource as unknown as ProductData) };
  };

  // A template's stock is only the stock new products start with, so it can't be a target.
  private readonly __extendTargetFilter = (params: URLSearchParams) => {
    params.set('product_type:not', 'template');
  };

  /** Says what a saved rule does, such as "Takes 2 units from Blue tee (TEE-BLUE)". */
  get headerTitleOptions(): Record<string, unknown> {
    const options = super.headerTitleOptions;
    const name = productLabel(this.__target);
    if (!this.data || !name) return options;
    const count = this.data.multiplier;
    return count === 0
      ? { ...options, name, context: 'rule_none' }
      : { ...options, name, count, context: 'rule' };
  }

  get readonlySelector(): BooleanSelector {
    return this.data ? new BooleanSelector('not=delete') : super.readonlySelector;
  }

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

      ${this.renderHeader()}

      <foxy-internal-summary-control infer="general">
        <foxy-internal-resource-picker-control
          layout="summary-item"
          first=${ifDefined(this.products ?? undefined)}
          infer="target"
          item="foxy-admin-product-card"
          .itemProps=${{ '.currencyCode': this.currencyCode }}
          .getValue=${this.__targetGetValue}
          .setValue=${this.__targetSetValue}
          .getDisplayValueOptions=${this.__targetDisplayValueOptions}
          .extendFilter=${this.__extendTargetFilter}
          .searchFields=${['sku']}
        >
        </foxy-internal-resource-picker-control>

        <foxy-internal-number-control
          layout="summary-item"
          infer="multiplier"
          step="1"
          min="0"
          .getValue=${() => this.form.multiplier ?? 1}
        >
        </foxy-internal-number-control>
      </foxy-internal-summary-control>

      ${super.renderBody()}
    `;
  }

  private get __target() {
    type Loader = NucleonElement<ProductData>;
    return this.renderRoot.querySelector<Loader>(`#${this.__targetLoaderId}`)?.data;
  }
}
