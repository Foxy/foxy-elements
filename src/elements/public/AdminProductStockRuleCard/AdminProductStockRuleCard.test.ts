import type { FetchEvent } from '../NucleonElement/FetchEvent';

import './index';

import { expect, fixture, html, waitUntil } from '@open-wc/testing';
import { AdminProductStockRuleCard } from './AdminProductStockRuleCard';
import { Data } from './types';
import { TwoLineCard } from '../CustomFieldCard/TwoLineCard';
import { NucleonElement } from '../NucleonElement/NucleonElement';
import { createRouter } from '../../../server/index';
import { getTestData } from '../../../testgen/getTestData';
import { I18n } from '../I18n/I18n';

describe('AdminProductStockRuleCard', () => {
  const OriginalResizeObserver = window.ResizeObserver;

  // @ts-expect-error disabling ResizeObserver because it errors in test env
  before(() => (window.ResizeObserver = undefined));
  after(() => (window.ResizeObserver = OriginalResizeObserver));

  it('imports and registers foxy-nucleon element', () => {
    expect(customElements.get('foxy-nucleon')).to.equal(NucleonElement);
  });

  it('imports and registers foxy-i18n element', () => {
    expect(customElements.get('foxy-i18n')).to.equal(I18n);
  });

  it('imports and registers itself as foxy-admin-product-stock-rule-card', () => {
    expect(customElements.get('foxy-admin-product-stock-rule-card')).to.equal(
      AdminProductStockRuleCard
    );
  });

  it('has a default i18n namespace "admin-product-stock-rule-card"', () => {
    expect(AdminProductStockRuleCard.defaultNS).to.equal('admin-product-stock-rule-card');
  });

  it('extends TwoLineCard', () => {
    expect(new AdminProductStockRuleCard()).to.be.instanceOf(TwoLineCard);
  });

  it('names the target by name and SKU, and the units it takes below', async () => {
    const router = createRouter();
    const data = await getTestData<Data>('https://demo.api/hapi/product_stock_rules/0', router);
    data.multiplier = 6;

    const element = await fixture<AdminProductStockRuleCard>(html`
      <foxy-admin-product-stock-rule-card
        .data=${data}
        @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
      >
      </foxy-admin-product-stock-rule-card>
    `);

    await waitUntil(() => element.isBodyReady, '', { timeout: 5000 });
    const title = element.renderRoot.querySelector('[data-testid="title"]');
    const units = element.renderRoot.querySelector('[data-testid="subtitle"] foxy-i18n');
    expect(title).to.include.text('Foxy Tee (TSHIRT)');
    expect(units).to.have.attribute('key', 'units');
    expect(units).to.have.deep.property('options', { count: 6 });
  });

  it('names the target by the id in its link when the target does not load', async () => {
    const router = createRouter();
    const data = await getTestData<Data>('https://demo.api/hapi/product_stock_rules/0', router);
    data._links['fx:target_product'].href = 'https://demo.api/hapi/products/48213';

    const element = await fixture<AdminProductStockRuleCard>(html`
      <foxy-admin-product-stock-rule-card
        .data=${data}
        @fetch=${(evt: FetchEvent) => {
          if (!evt.request.url.endsWith('/products/48213')) return router.handleEvent(evt);
          evt.preventDefault();
          evt.respondWith(Promise.resolve(new Response('{}', { status: 404 })));
        }}
      >
      </foxy-admin-product-stock-rule-card>
    `);

    await waitUntil(() => element.isBodyReady, '', { timeout: 5000 });
    const title = element.renderRoot.querySelector('[data-testid="title"]');
    expect(title).to.include.text('48213');
  });

  it('says a multiplier of 0 takes no units', async () => {
    const router = createRouter();
    const data = await getTestData<Data>('https://demo.api/hapi/product_stock_rules/0', router);
    data.multiplier = 0;

    const element = await fixture<AdminProductStockRuleCard>(html`
      <foxy-admin-product-stock-rule-card
        .data=${data}
        @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
      >
      </foxy-admin-product-stock-rule-card>
    `);

    await waitUntil(() => element.isBodyReady, '', { timeout: 5000 });
    const units = element.renderRoot.querySelector('[data-testid="subtitle"] foxy-i18n');
    expect(units).to.have.attribute('key', 'units_none');
  });
});
