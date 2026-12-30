import type { FetchEvent } from '../NucleonElement/FetchEvent';

import './index';

import { expect, fixture, html, waitUntil } from '@open-wc/testing';
import { AdminProductTagCard } from './AdminProductTagCard';
import { Data } from './types';
import { InternalCard } from '../../internal/InternalCard/InternalCard';
import { NucleonElement } from '../NucleonElement/NucleonElement';
import { createRouter } from '../../../server/index';
import { getByTestId } from '../../../testgen/getByTestId';
import { getTestData } from '../../../testgen/getTestData';

describe('AdminProductTagCard', () => {
  it('imports and registers foxy-internal-card element', () => {
    expect(customElements.get('foxy-internal-card')).to.equal(InternalCard);
  });

  it('imports and registers foxy-nucleon element', () => {
    expect(customElements.get('foxy-nucleon')).to.equal(NucleonElement);
  });

  it('imports and registers itself as foxy-admin-product-tag-card', () => {
    expect(customElements.get('foxy-admin-product-tag-card')).to.equal(AdminProductTagCard);
  });

  it('has a default i18n namespace "admin-product-tag-card"', () => {
    expect(AdminProductTagCard.defaultNS).to.equal('admin-product-tag-card');
  });

  it('extends InternalCard', () => {
    expect(new AdminProductTagCard()).to.be.instanceOf(InternalCard);
  });

  it('renders the tag as #tag', async () => {
    const router = createRouter();
    const href = 'https://demo.api/hapi/product_tags/0';
    const data = await getTestData<Data>(href, router);
    const element = await fixture<AdminProductTagCard>(html`
      <foxy-admin-product-tag-card .data=${data} @fetch=${(e: FetchEvent) => router.handleEvent(e)}>
      </foxy-admin-product-tag-card>
    `);
    await waitUntil(() => element.isBodyReady);
    const text = (await getByTestId(element, 'tag'))?.textContent?.replace('\u200b', '').trim();
    expect(text).to.equal(`#${data.tag}`);

    element.data = { ...data, tag: '#sale' };
    await element.requestUpdate();
    const saved = (await getByTestId(element, 'tag'))?.textContent?.replace('\u200b', '').trim();
    expect(saved, 'one # only').to.equal('#sale');
  });
});
