import type { FetchEvent } from '../NucleonElement/FetchEvent';

import './index';

import { expect, fixture, html, waitUntil } from '@open-wc/testing';
import { AdminProductCollectionCard } from './AdminProductCollectionCard';
import { Data } from './types';
import { InternalCard } from '../../internal/InternalCard/InternalCard';
import { NucleonElement } from '../NucleonElement/NucleonElement';
import { createRouter } from '../../../server/index';
import { getTestData } from '../../../testgen/getTestData';

describe('AdminProductCollectionCard', () => {
  const OriginalResizeObserver = window.ResizeObserver;

  // @ts-expect-error disabling ResizeObserver because it errors in test env
  before(() => (window.ResizeObserver = undefined));
  after(() => (window.ResizeObserver = OriginalResizeObserver));

  it('imports and registers itself as foxy-admin-product-collection-card', () => {
    expect(customElements.get('foxy-admin-product-collection-card')).to.equal(
      AdminProductCollectionCard
    );
  });

  it('has a default i18n namespace "admin-product-collection-card"', () => {
    expect(AdminProductCollectionCard.defaultNS).to.equal('admin-product-collection-card');
  });

  it('extends InternalCard', () => {
    expect(new AdminProductCollectionCard()).to.be.instanceOf(InternalCard);
  });

  it('extends NucleonElement', () => {
    expect(new AdminProductCollectionCard()).to.be.instanceOf(NucleonElement);
  });

  it('renders the collection name and slug', async () => {
    const router = createRouter();
    const href = 'https://demo.api/hapi/product_collections/1';
    const data = await getTestData<Data>(href, router);
    const element = await fixture<AdminProductCollectionCard>(html`
      <foxy-admin-product-collection-card
        .data=${data}
        @fetch=${(e: FetchEvent) => router.handleEvent(e)}
      ></foxy-admin-product-collection-card>
    `);
    await waitUntil(() => element.isBodyReady);
    // Just check the strings appear.
    expect(element.renderRoot.textContent).to.contain(data.name);
    expect(element.renderRoot.textContent).to.contain(data.slug);
  });

  it('shows the collection image on the right, and nothing without one', async () => {
    const router = createRouter();
    const data = await getTestData<Data>('https://demo.api/hapi/product_collections/1', router);
    const render = (image: string | null) =>
      fixture<AdminProductCollectionCard>(html`
        <foxy-admin-product-collection-card
          .data=${{ ...data, image }}
        ></foxy-admin-product-collection-card>
      `);
    const thumbnail = (element: AdminProductCollectionCard) =>
      element.renderRoot.querySelector('[data-testid="thumbnail"]');

    const withImage = await render('https://images.example.test/a.jpg');
    await waitUntil(() => withImage.isBodyReady);
    expect(thumbnail(withImage)).to.have.attribute('src', 'https://images.example.test/a.jpg');
    const tree = withImage.renderRoot.querySelector('[data-testid="tree"]')!;
    expect(tree.nextElementSibling).to.equal(thumbnail(withImage));

    const without = await render(null);
    await waitUntil(() => without.isBodyReady);
    expect(thumbnail(without)).to.not.exist;
  });

  it("hides a collection's image that fails to load, and shows the next collection's", async () => {
    const router = createRouter();
    const data = await getTestData<Data>('https://demo.api/hapi/product_collections/1', router);
    const element = await fixture<AdminProductCollectionCard>(html`
      <foxy-admin-product-collection-card
        .data=${{ ...data, image: 'https://images.example.test/missing.jpg' }}
      ></foxy-admin-product-collection-card>
    `);
    await waitUntil(() => element.isBodyReady);
    const thumbnail = () =>
      element.renderRoot.querySelector<HTMLImageElement>('[data-testid="thumbnail"]');

    thumbnail()!.dispatchEvent(new Event('error'));
    await element.requestUpdate();
    expect(thumbnail()?.hidden ?? true, 'the failed image').to.be.true;

    // A 1x1 GIF, which loads without a network.
    const image = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    element.data = { ...data, name: 'Mugs', image };
    await element.requestUpdate();
    expect(thumbnail()).to.have.attribute('src', image);
    expect(thumbnail()!.hidden, 'the next one').to.be.false;
  });

  it('indents a collection by its depth only when asked to, with a line instead of its path', async () => {
    const router = createRouter();
    const data = await getTestData<Data>('https://demo.api/hapi/product_collections/1', router);
    const nested = { ...data, name: 'T-Shirts', path: '/apparel/mens/t-shirts' };
    const element = await fixture<AdminProductCollectionCard>(html`
      <foxy-admin-product-collection-card .data=${nested}></foxy-admin-product-collection-card>
    `);
    await waitUntil(() => element.isBodyReady);
    const tree = () => element.renderRoot.querySelector('[data-testid="tree"]') as HTMLElement;
    const title = () => element.renderRoot.querySelector('[data-testid="title"]')!;

    expect(element.indent, 'off by default').to.be.false;
    expect(tree().dataset.depth).to.equal('2');
    const subtitle = () => element.renderRoot.querySelector('[data-testid="subtitle"]')!;
    expect(parseFloat(getComputedStyle(tree()).marginLeft)).to.equal(0);
    expect(getComputedStyle(tree()).borderLeftWidth).to.equal('0px');
    expect(subtitle().textContent!.trim()).to.equal('/apparel/mens/t-shirts');

    element.setAttribute('indent', '');
    await element.requestUpdate();
    // The text sits as far from its line as list rows are padded; the line sits where the
    // parent's text starts.
    // Set here, as the tests run without the theme that defines it.
    element.style.setProperty('--lumo-border-radius', '0.25em');
    element.style.padding = 'calc(0.625em + (var(--lumo-border-radius) / 4) - 1px)';
    const step = parseFloat(getComputedStyle(element).paddingLeft);
    expect(step, 'a real padding to compare against').to.be.greaterThan(5);
    const titleAt = async (path: string) => {
      element.data = { ...nested, path };
      await element.requestUpdate();
      return title().getBoundingClientRect().left;
    };
    const [top, child, grandchild] = [
      await titleAt('/a'),
      await titleAt('/a/b'),
      await titleAt('/a/b/c'),
    ];
    // The text also sits a step after its 1px line, so each level steps in by a step and 1px.
    expect(Math.round(child - top)).to.equal(Math.round(step + 1));
    expect(Math.round(grandchild - top)).to.equal(Math.round(2 * (step + 1)));
    const line = tree().getBoundingClientRect().left;
    expect(Math.round(line - child), 'line under the parent').to.equal(0);
    expect(Math.round(grandchild - (line + 1)), 'gap after the line').to.equal(Math.round(step));
    expect(getComputedStyle(tree()).borderLeftWidth).to.equal('1px');
    expect(getComputedStyle(tree()).borderLeftStyle).to.equal('dashed');
    expect(title().textContent!.trim()).to.equal('T-Shirts');
    expect(subtitle().textContent!.trim()).to.equal(`/${nested.slug}`);

    element.data = { ...nested, path: '/apparel' };
    await element.requestUpdate();
    expect(getComputedStyle(tree()).borderLeftWidth, 'no line at the top level').to.equal('0px');
  });
});
