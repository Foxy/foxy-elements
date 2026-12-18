import type { FetchEvent } from '../NucleonElement/FetchEvent';
import type { InternalResourcePickerControl } from '../../internal/InternalResourcePickerControl/InternalResourcePickerControl';
import type { InternalNumberControl } from '../../internal/InternalNumberControl/InternalNumberControl';

import './index';

import { expect, fixture, html, waitUntil } from '@open-wc/testing';
import { AdminProductStockRuleForm } from './AdminProductStockRuleForm';
import { Data } from './types';
import type { Data as ProductData } from '../AdminProductForm/types';
import { productLabel } from '../AdminProductForm/listing';
import { InternalForm } from '../../internal/InternalForm/InternalForm';
import { createRouter } from '../../../server/index';
import { getTestData } from '../../../testgen/getTestData';

describe('AdminProductStockRuleForm', () => {
  it('imports and registers foxy-internal-resource-picker-control', () => {
    expect(customElements.get('foxy-internal-resource-picker-control')).to.exist;
  });

  it('imports and registers foxy-internal-number-control', () => {
    expect(customElements.get('foxy-internal-number-control')).to.exist;
  });

  it('imports and registers foxy-admin-product-card', () => {
    expect(customElements.get('foxy-admin-product-card')).to.exist;
  });

  it('imports and registers itself as foxy-admin-product-stock-rule-form', () => {
    expect(customElements.get('foxy-admin-product-stock-rule-form')).to.equal(
      AdminProductStockRuleForm
    );
  });

  it('has a default i18n namespace "admin-product-stock-rule-form"', () => {
    expect(AdminProductStockRuleForm.defaultNS).to.equal('admin-product-stock-rule-form');
  });

  it('extends InternalForm', () => {
    expect(new AdminProductStockRuleForm()).to.be.instanceOf(InternalForm);
  });

  it('has a reactive property "products"', () => {
    expect(AdminProductStockRuleForm).to.have.deep.nested.property('properties.products', {});
    expect(new AdminProductStockRuleForm()).to.have.property('products', null);
  });

  it('requires a target product', () => {
    const errors = AdminProductStockRuleForm.v8n.map(rule => rule({} as Data, {} as Data));
    expect(errors).to.include('target:v8n_required');
  });

  it('refuses a negative or fractional multiplier and accepts 0', () => {
    const check = (multiplier: number) =>
      AdminProductStockRuleForm.v8n.map(rule =>
        rule({ target_product_id: 1, multiplier } as Data, {} as Data)
      );

    expect(check(-1)).to.include('multiplier:v8n_invalid');
    expect(check(1.5)).to.include('multiplier:v8n_invalid');
    expect(check(0).filter(v => v !== true)).to.deep.equal([]);
    expect(check(6).filter(v => v !== true)).to.deep.equal([]);
  });

  it('offers only products that can hold stock in the target picker', async () => {
    const element = await fixture<AdminProductStockRuleForm>(html`
      <foxy-admin-product-stock-rule-form products="https://demo.api/hapi/products">
      </foxy-admin-product-stock-rule-form>
    `);

    const picker =
      element.renderRoot.querySelector<InternalResourcePickerControl>('[infer="target"]')!;

    const params = new URLSearchParams();
    picker.extendFilter?.(params);

    expect(picker).to.have.attribute('first', 'https://demo.api/hapi/products');
    expect(picker).to.have.attribute('item', 'foxy-admin-product-card');
    expect(params.get('product_type:not')).to.equal('template');
  });

  it('shows prices in the target picker in its currency', async () => {
    const element = await fixture<AdminProductStockRuleForm>(html`
      <foxy-admin-product-stock-rule-form currency-code="USD"></foxy-admin-product-stock-rule-form>
    `);
    const picker =
      element.renderRoot.querySelector<InternalResourcePickerControl>('[infer="target"]')!;
    expect(element.currencyCode).to.equal('USD');
    expect(picker.itemProps).to.deep.equal({ '.currencyCode': 'USD' });
  });

  it('lets the target picker be searched by SKU', async () => {
    const element = await fixture<AdminProductStockRuleForm>(html`
      <foxy-admin-product-stock-rule-form products="https://demo.api/hapi/products">
      </foxy-admin-product-stock-rule-form>
    `);
    const picker =
      element.renderRoot.querySelector<InternalResourcePickerControl>('[infer="target"]')!;
    expect(picker.searchFields).to.deep.equal(['sku']);
  });

  it('stores the picked product as target_product_id', async () => {
    const element = await fixture<AdminProductStockRuleForm>(html`
      <foxy-admin-product-stock-rule-form products="https://demo.api/hapi/stores/0/products">
      </foxy-admin-product-stock-rule-form>
    `);

    const picker =
      element.renderRoot.querySelector<InternalResourcePickerControl>('[infer="target"]')!;

    picker.setValue('https://demo.api/hapi/products/3');
    expect(element.form.target_product_id).to.equal(3);
    expect(picker.getValue()).to.equal('https://demo.api/hapi/products/3');
  });

  it("shows the target beside the store's products, wherever their collection sits", async () => {
    for (const products of [
      'https://demo.api/hapi/products?store_id=0',
      'https://demo.api/hapi/stores/0/products?limit=20',
    ]) {
      const element = await fixture<AdminProductStockRuleForm>(html`
        <foxy-admin-product-stock-rule-form products=${products}>
        </foxy-admin-product-stock-rule-form>
      `);
      const picker =
        element.renderRoot.querySelector<InternalResourcePickerControl>('[infer="target"]')!;

      element.edit({ target_product_id: 3 });
      expect(picker.getValue(), products).to.equal('https://demo.api/hapi/products/3');
    }
  });

  it('defaults the multiplier to 1', async () => {
    const element = await fixture<AdminProductStockRuleForm>(html`
      <foxy-admin-product-stock-rule-form></foxy-admin-product-stock-rule-form>
    `);

    const control =
      element.renderRoot.querySelector<InternalNumberControl>('[infer="multiplier"]')!;

    expect(control.getValue()).to.equal(1);
    control.setValue(4);
    expect(element.form.multiplier).to.equal(4);
  });

  it('describes a saved rule in its title', async () => {
    const router = createRouter();
    const data = await getTestData<Data>('https://demo.api/hapi/product_stock_rules/0', router);
    const element = await fixture<AdminProductStockRuleForm>(html`
      <foxy-admin-product-stock-rule-form
        .data=${data}
        @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
      >
      </foxy-admin-product-stock-rule-form>
    `);

    await waitUntil(() => element.headerTitleOptions.context === 'rule', '', { timeout: 5000 });
    const target = await getTestData<ProductData>(data._links['fx:target_product'].href, router);
    expect(element.headerTitleOptions).to.include({ count: 1, name: productLabel(target) });

    element.data = { ...data, multiplier: 0 };
    await element.requestUpdate();
    expect(element.headerTitleOptions).to.include({ context: 'rule_none' });
    expect(element.headerTitleOptions).to.not.have.property('count');
  });

  it('shows the picked product by its name and SKU', async () => {
    const element = await fixture<AdminProductStockRuleForm>(html`
      <foxy-admin-product-stock-rule-form></foxy-admin-product-stock-rule-form>
    `);
    const picker =
      element.renderRoot.querySelector<InternalResourcePickerControl>('[infer="target"]')!;
    const product = { sku: 'TEE-S', definition: { name: 'Tee' } };
    expect(picker.getDisplayValueOptions?.(product as never)).to.deep.equal({
      label: 'Tee (TEE-S)',
    });
  });

  it('makes a saved rule read-only except for deleting it', async () => {
    const router = createRouter();
    const data = await getTestData<Data>('https://demo.api/hapi/product_stock_rules/0', router);
    const element = await fixture<AdminProductStockRuleForm>(html`
      <foxy-admin-product-stock-rule-form
        .data=${data}
        @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
      >
      </foxy-admin-product-stock-rule-form>
    `);

    expect(element.readonlySelector.matches('general', true)).to.be.true;
    expect(element.readonlySelector.matches('delete', true)).to.be.false;
    expect(new AdminProductStockRuleForm().readonlySelector.matches('general', true)).to.be.false;
  });
});
