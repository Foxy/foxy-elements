import type { FetchEvent } from '../NucleonElement/FetchEvent';

import './index';

import { expect, fixture, html, waitUntil } from '@open-wc/testing';
import { AdminProductCard } from './AdminProductCard';
import { Data } from './types';
import { InternalCard } from '../../internal/InternalCard/InternalCard';
import { NucleonElement } from '../NucleonElement/NucleonElement';
import { createRouter } from '../../../server/index';
import { getByTestId } from '../../../testgen/getByTestId';
import { getTestData } from '../../../testgen/getTestData';

type Overrides = Partial<Data> & { id?: number };
type Attributes = { wide?: boolean; hideTemplateTag?: boolean; currencyCode?: string };

describe('AdminProductCard', () => {
  const OriginalResizeObserver = window.ResizeObserver;

  // @ts-expect-error disabling ResizeObserver because it errors in test env
  before(() => (window.ResizeObserver = undefined));
  after(() => (window.ResizeObserver = OriginalResizeObserver));

  async function renderWith(
    data: Overrides = {},
    attributes: Attributes = {},
    onFetch?: (evt: FetchEvent) => void
  ): Promise<AdminProductCard> {
    const router = createRouter();
    const href = `https://demo.api/hapi/products/${data.id ?? 0}`;
    const base = await getTestData<Data>(href, router);
    const merged = {
      ...base,
      ...data,
      definition: { ...(base.definition as Record<string, unknown>), ...(data.definition ?? {}) },
    } as Data;

    const element = await fixture<AdminProductCard>(html`
      <foxy-admin-product-card
        .data=${merged}
        ?wide=${attributes.wide}
        ?hide-template-tag=${attributes.hideTemplateTag}
        currency-code=${attributes.currencyCode ?? ''}
        @fetch=${(evt: FetchEvent) => (onFetch ?? (e => router.handleEvent(e)))(evt)}
      >
      </foxy-admin-product-card>
    `);
    await waitUntil(() => element.isBodyReady);
    return element;
  }

  it('imports and registers foxy-internal-card element', () => {
    expect(customElements.get('foxy-internal-card')).to.equal(InternalCard);
  });

  it('imports and registers foxy-nucleon element', () => {
    expect(customElements.get('foxy-nucleon')).to.equal(NucleonElement);
  });

  it('imports and registers itself as foxy-admin-product-card', () => {
    expect(customElements.get('foxy-admin-product-card')).to.equal(AdminProductCard);
  });

  it('has a default i18n namespace "admin-product-card"', () => {
    expect(AdminProductCard.defaultNS).to.equal('admin-product-card');
  });

  it('extends InternalCard', () => {
    expect(new AdminProductCard()).to.be.instanceOf(InternalCard);
  });

  it('has default property values', () => {
    const element = new AdminProductCard();
    expect(element).to.have.property('wide', false);
    expect(element).to.have.property('hideTemplateTag', false);
    expect(element).to.have.property('lowStockThreshold', 5);
    expect(element).to.have.property('currencyCode', null);
  });

  describe('thumbnail', () => {
    it('shows the image when there is one', async () => {
      const element = await renderWith({
        compiled_definition: { images: [{ src: 'https://demo.api/a.png' }] },
      } as any);
      expect(await getByTestId(element, 'thumbnail')).to.have.attribute(
        'src',
        'https://demo.api/a.png'
      );
      expect(await getByTestId(element, 'thumbnail-placeholder')).to.not.exist;
    });

    it('shows a placeholder when the image is missing or fails to load', async () => {
      const without = await renderWith({
        compiled_definition: undefined,
        definition: { images: [] },
      } as any);
      expect(await getByTestId(without, 'thumbnail')).to.not.exist;
      expect(await getByTestId(without, 'thumbnail-placeholder')).to.exist;

      const broken = await renderWith({
        compiled_definition: undefined,
        definition: { images: [{ src: 'https://demo.api/missing.png' }] },
      } as any);
      const img = await getByTestId(broken, 'thumbnail');
      expect(img).to.exist;
      img!.dispatchEvent(new Event('error'));
      await broken.requestUpdate();
      expect(await getByTestId(broken, 'thumbnail')).to.not.exist;
      expect(await getByTestId(broken, 'thumbnail-placeholder')).to.exist;
    });

    it('puts a badge on the image of parents only', async () => {
      const parent = await renderWith({ product_type: 'parent' });
      expect(await getByTestId(parent, 'parent-badge')).to.exist;
      for (const type of ['standalone', 'variant', 'template'] as const) {
        const element = await renderWith({ product_type: type });
        expect(await getByTestId(element, 'parent-badge'), type).to.not.exist;
      }
    });
  });

  describe('name', () => {
    it('renders the product name from definition.name', async () => {
      const element = await renderWith({
        compiled_definition: undefined,
        definition: { name: 'Acme Widget' },
      } as any);
      expect((await getByTestId(element, 'name'))?.textContent?.trim()).to.equal('Acme Widget');
    });

    it('falls back to SKU when definition.name is missing', async () => {
      const element = await renderWith({
        sku: 'NO-NAME-SKU',
        compiled_definition: undefined,
        definition: { name: undefined },
      } as any);
      expect((await getByTestId(element, 'name'))?.textContent?.trim()).to.equal('NO-NAME-SKU');
    });

    it("shows a variant's option values in its name", async () => {
      const element = await renderWith({
        compiled_definition: undefined,
        definition: { name: 'Shirt' },
        option_values: { color: 'Blue', size: 'S' },
      } as any);
      const values = await getByTestId(element, 'option-values');
      expect(values?.textContent?.trim()).to.equal('Blue / S');
      expect(values!.parentElement).to.equal(await getByTestId(element, 'name'));
    });

    it('leaves out option values that the name already contains', async () => {
      const element = await renderWith({
        compiled_definition: undefined,
        definition: { name: 'Shirt Blue' },
        option_values: { color: 'Blue', size: 'S' },
      } as any);
      expect((await getByTestId(element, 'option-values'))?.textContent?.trim()).to.equal('S');

      const all = await renderWith({
        compiled_definition: undefined,
        definition: { name: 'Shirt Blue S' },
        option_values: { color: 'Blue', size: 'S' },
      } as any);
      expect(await getByTestId(all, 'option-values')).to.not.exist;
    });

    it('tags only templates, next to the name', async () => {
      const element = await renderWith({ product_type: 'template' });
      const badge = await getByTestId(element, 'type-badge');
      expect(badge).to.exist;
      expect(badge!.querySelector('foxy-i18n')).to.have.attribute('key', 'type_template');
      expect(badge!.previousElementSibling!.contains(await getByTestId(element, 'name'))).to.be
        .true;
      for (const type of ['standalone', 'parent', 'variant'] as const) {
        const element = await renderWith({ product_type: type });
        expect(await getByTestId(element, 'type-badge'), type).to.not.exist;
      }
    });

    it('leaves out the template tag with hide-template-tag', async () => {
      const element = await renderWith({ product_type: 'template' }, { hideTemplateTag: true });
      expect(await getByTestId(element, 'type-badge')).to.not.exist;
    });
  });

  describe('second line', () => {
    it('renders the price, and omits it when there is none', async () => {
      const priced = await renderWith({
        compiled_definition: undefined,
        definition: { price: 19.99 },
      } as any);
      expect(await getByTestId(priced, 'price')).to.exist;
      const unpriced = await renderWith({
        compiled_definition: undefined,
        definition: { price: undefined },
      } as any);
      expect(await getByTestId(unpriced, 'price')).to.not.exist;
    });

    it("puts the currency's code after the price, with that currency's own decimals", async () => {
      const element = await renderWith({
        compiled_definition: undefined,
        definition: { price: '1200' },
      } as any);
      const price = async () => (await getByTestId(element, 'price'))?.textContent?.trim();
      expect(await price(), 'no currency known').to.equal('1,200.00');

      element.currencyCode = 'JPY';
      await element.requestUpdate();
      expect(await price()).to.equal('1,200 JPY');

      element.currencyCode = 'KWD';
      element.data = { ...element.data!, definition: { price: '1.235' } } as Data;
      await element.requestUpdate();
      expect(await price()).to.equal('1.235 KWD');
    });

    it('shows the SKU after the price when narrow, and as a column when wide', async () => {
      const narrow = await renderWith({ sku: 'WIDGET-001' });
      expect((await getByTestId(narrow, 'sku'))?.textContent?.trim()).to.equal('WIDGET-001');
      expect(await getByTestId(narrow, 'sku-column')).to.not.exist;

      const wide = await renderWith({ sku: 'WIDGET-001' }, { wide: true });
      expect(await getByTestId(wide, 'sku')).to.not.exist;
      expect((await getByTestId(wide, 'sku-column'))?.textContent).to.contain('WIDGET-001');
    });

    it('puts a bullet before the SKU only after a price or a variant count', async () => {
      const bullet = async (data: Partial<Data>) =>
        getByTestId(await renderWith({ sku: 'WIDGET-001', ...data }), 'sku-separator');

      expect(await bullet({ definition: { price: undefined } } as any)).to.not.exist;
      expect(await bullet({ definition: { price: '12.34' } } as any)).to.exist;
      expect(await bullet({ product_type: 'parent', variant_count: 3 })).to.exist;
    });

    it('shows the variant count for a parent with variants, instead of a price', async () => {
      const element = await renderWith({ product_type: 'parent', variant_count: 3 });
      const count = await getByTestId(element, 'variant-count');
      expect(count).to.have.attribute('key', 'variant_count');
      expect(count).to.have.deep.property('options', { count: 3 });
      expect(await getByTestId(element, 'price')).to.not.exist;
    });

    it('marks a hidden product, and only a hidden one', async () => {
      const hidden = await renderWith({ hidden: true });
      expect(await getByTestId(hidden, 'hidden')).to.have.attribute('key', 'hidden');
      const listed = await renderWith({ hidden: false });
      expect(await getByTestId(listed, 'hidden')).to.not.exist;
    });
  });

  describe('stock when narrow', () => {
    async function getState(stock_level: number | null): Promise<string | null> {
      const element = await renderWith({
        product_type: 'standalone',
        stock_level,
        stock_owner_id: stock_level === null ? null : 0,
      });
      return (await getByTestId(element, 'stock-dot'))?.getAttribute('data-state') ?? null;
    }

    it('shows a dot in the state "in_stock" when stock_level > threshold', async () => {
      expect(await getState(42)).to.equal('in_stock');
    });

    it('shows a dot in the state "low_stock" when 0 < stock_level <= 5', async () => {
      expect(await getState(3)).to.equal('low_stock');
    });

    it('shows a dot in the state "out_of_stock" when stock_level === 0', async () => {
      expect(await getState(0)).to.equal('out_of_stock');
    });

    it('shows a dot in the state "untracked" when no stock is counted', async () => {
      expect(await getState(null)).to.equal('untracked');
    });

    it('labels the dot with the state', async () => {
      const element = await renderWith({ product_type: 'standalone', stock_level: 0 });
      const dot = await getByTestId(element, 'stock-dot');
      expect(dot).to.have.attribute('role', 'img');
      expect(dot).to.have.attribute('aria-label');
    });

    it('shows no dot for a template', async () => {
      const element = await renderWith({ product_type: 'template', stock_level: 10 });
      expect(await getByTestId(element, 'stock-dot')).to.not.exist;
    });
  });

  describe('stock when wide', () => {
    it('renders the SKU column and the stock column', async () => {
      const element = await renderWith(
        { product_type: 'standalone', stock_level: 3 },
        { wide: true }
      );
      expect(await getByTestId(element, 'sku-column')).to.exist;
      expect(await getByTestId(element, 'stock-column')).to.exist;
    });

    it('says how many are left', async () => {
      const element = await renderWith(
        { product_type: 'standalone', stock_level: 3, stock_level_initial: null },
        { wide: true }
      );
      const column = (await getByTestId(element, 'stock-column'))!;
      const label = column.querySelector('foxy-i18n');
      expect(label).to.have.attribute('key', 'stock_details');
      expect(label).to.have.deep.property('options', { count: 3, total: null });
      expect(column.querySelector('[data-testid="stock-dot"]')).to.have.attribute(
        'data-state',
        'low_stock'
      );
    });

    it('says how many are left of the starting count, when there is one', async () => {
      const element = await renderWith(
        { product_type: 'standalone', stock_level: 12, stock_level_initial: 20 },
        { wide: true }
      );
      const label = (await getByTestId(element, 'stock-column'))!.querySelector('foxy-i18n');
      expect(label).to.have.attribute('key', 'stock_details_of');
      expect(label).to.have.deep.property('options', { count: 12, total: 20 });
    });

    it('names the state when none are left', async () => {
      const element = await renderWith(
        { product_type: 'standalone', stock_level: 0 },
        { wide: true }
      );
      const label = (await getByTestId(element, 'stock-column'))!.querySelector('foxy-i18n');
      expect(label).to.have.attribute('key', 'state_out_of_stock');
    });

    it('says that stock is not tracked for a product or a variant with none', async () => {
      for (const product_type of ['standalone', 'variant'] as const) {
        const element = await renderWith(
          { product_type, stock_level: null, stock_owner_id: null },
          { wide: true }
        );
        const column = (await getByTestId(element, 'stock-column'))!;
        const label = column.querySelector('foxy-i18n');
        expect(label, product_type).to.have.attribute('key', 'state_untracked');
        expect(await getByTestId(element, 'stock-dot'), product_type).to.have.attribute(
          'data-state',
          'untracked'
        );
      }
    });

    it("leaves the stock blank for a variant that sells from its parent's stock", async () => {
      for (const wide of [true, false]) {
        const element = await renderWith(
          { product_type: 'variant', stock_level: null, stock_owner_id: 1 },
          { wide }
        );
        expect(await getByTestId(element, 'stock-dot'), `wide: ${wide}`).to.not.exist;
      }
    });

    it('leaves the stock blank for a template and for a variant that is not made yet', async () => {
      const template = await renderWith(
        { product_type: 'template', stock_level: null, stock_owner_id: null },
        { wide: true }
      );
      expect(await getByTestId(template, 'stock-dot')).to.not.exist;

      const pending = await renderWith(
        { product_type: 'variant', stock_level: null, stock_owner_id: undefined },
        { wide: true }
      );
      expect(await getByTestId(pending, 'stock-dot')).to.not.exist;
    });
  });

  describe('variant stock of a parent', () => {
    let urlCounter = 0;
    const nextUrl = () => `https://demo.api/hapi/products/9${++urlCounter}/variants`;

    /** Answers the variants requests by the filters in them, and counts them. */
    function stubVariants(counts: { low: number; out: number; in: number }) {
      const requests: string[] = [];
      const onFetch = (evt: FetchEvent) => {
        const url = new URL(evt.request.url);
        const params = url.searchParams;
        let total_items = counts.in;
        if (params.has('stock_level:lessthanorequal')) {
          total_items = params.has('stock_level:greaterthan') ? counts.low : counts.out;
        }
        requests.push(evt.request.url);
        evt.respondWith(Promise.resolve(new Response(JSON.stringify({ total_items }))));
      };
      return { requests, onFetch };
    }

    function parent(url: string, overrides: Overrides = {}): Overrides {
      return {
        product_type: 'parent',
        stock_level: null,
        stock_owner_id: null,
        variant_count: 3,
        _links: { 'fx:product_variants': { href: url } },
        ...overrides,
      } as Overrides;
    }

    async function waitForStock(element: AdminProductCard) {
      await waitUntil(() => !!element.renderRoot.querySelector('[data-testid="variant-stock"]'));
      return (await getByTestId(element, 'variant-stock'))!;
    }

    const keys = (root: Element) =>
      Array.from(root.querySelectorAll('foxy-i18n')).map(el => [
        el.getAttribute('key'),
        (el as any).options.count,
      ]);

    it('shows how many are low and out, in the error color', async () => {
      const stub = stubVariants({ low: 2, out: 1, in: 5 });
      const element = await renderWith(parent(nextUrl()), { wide: true }, stub.onFetch);
      const stock = await waitForStock(element);
      expect(keys(stock)).to.deep.equal([
        ['variants_low', 2],
        ['variants_out', 1],
      ]);
      expect(stock.querySelector('[data-testid="stock-dot"]')).to.have.attribute(
        'data-state',
        'out_of_stock'
      );
    });

    it('shows low alone as low stock', async () => {
      const stub = stubVariants({ low: 2, out: 0, in: 5 });
      const element = await renderWith(parent(nextUrl()), { wide: true }, stub.onFetch);
      const stock = await waitForStock(element);
      expect(keys(stock)).to.deep.equal([['variants_low', 2]]);
      expect(stock.querySelector('[data-testid="stock-dot"]')).to.have.attribute(
        'data-state',
        'low_stock'
      );
    });

    it('shows how many are in stock when none are low or out', async () => {
      const stub = stubVariants({ low: 0, out: 0, in: 3 });
      const element = await renderWith(parent(nextUrl()), { wide: true }, stub.onFetch);
      const stock = await waitForStock(element);
      expect(keys(stock)).to.deep.equal([['variants_in', 3]]);
      expect(stock.querySelector('[data-testid="stock-dot"]')).to.have.attribute(
        'data-state',
        'in_stock'
      );
    });

    it('says that stock is not tracked when no variant has a count', async () => {
      const stub = stubVariants({ low: 0, out: 0, in: 0 });
      const url = nextUrl();
      const wide = await renderWith(parent(url), { wide: true }, stub.onFetch);
      await waitUntil(() => !!wide.renderRoot.querySelector('[data-testid="stock-dot"]'));
      const label = (await getByTestId(wide, 'stock-column'))!.querySelector('foxy-i18n');
      expect(label).to.have.attribute('key', 'state_untracked');
      expect(await getByTestId(wide, 'variant-count')).to.exist;

      const narrow = await renderWith(parent(url), {}, stub.onFetch);
      await waitUntil(() => !!narrow.renderRoot.querySelector('[data-testid="stock-dot"]'));
      expect(await getByTestId(narrow, 'stock-dot')).to.have.attribute('data-state', 'untracked');
    });

    it('says that stock is not tracked for a parent with no variants and no stock', async () => {
      const stub = stubVariants({ low: 0, out: 0, in: 0 });
      const overrides = parent(nextUrl(), { variant_count: 0 });
      const element = await renderWith(overrides, { wide: true }, stub.onFetch);
      const label = (await getByTestId(element, 'stock-column'))!.querySelector('foxy-i18n');
      expect(label).to.have.attribute('key', 'state_untracked');
      expect(stub.requests).to.have.length(0);
    });

    it('asks with the low-stock threshold and one item per page', async () => {
      const stub = stubVariants({ low: 1, out: 1, in: 0 });
      const element = await renderWith(parent(nextUrl()), { wide: true }, stub.onFetch);
      element.lowStockThreshold = 7;
      await waitForStock(element);
      await waitUntil(() => stub.requests.length >= 4);
      const urls = stub.requests.map(request => new URL(request));
      expect(urls.every(url => url.searchParams.get('limit') === '1')).to.be.true;
      expect(urls.some(url => url.searchParams.get('stock_level:lessthanorequal') === '7')).to.be
        .true;
    });

    it('shows a dot for the worst state when narrow', async () => {
      const stub = stubVariants({ low: 0, out: 2, in: 1 });
      const element = await renderWith(parent(nextUrl()), {}, stub.onFetch);
      await waitUntil(() => !!element.renderRoot.querySelector('[data-testid="stock-dot"]'));
      expect(await getByTestId(element, 'stock-dot')).to.have.attribute(
        'data-state',
        'out_of_stock'
      );
    });

    it('does not ask for a parent with its own stock, no variants, or no link', async () => {
      const stub = stubVariants({ low: 1, out: 1, in: 1 });
      const url = nextUrl();
      await renderWith(parent(url, { stock_level: 4 }), { wide: true }, stub.onFetch);
      await renderWith(parent(url, { variant_count: 0 }), { wide: true }, stub.onFetch);
      await renderWith(parent(url, { _links: {} } as any), { wide: true }, stub.onFetch);
      await renderWith({ product_type: 'standalone', stock_level: null }, {}, stub.onFetch);
      expect(stub.requests).to.have.length(0);
    });

    it('asks once per variants URL, until the cache is cleared', async () => {
      const stub = stubVariants({ low: 2, out: 1, in: 0 });
      const url = nextUrl();

      const first = await renderWith(parent(url), { wide: true }, stub.onFetch);
      await waitForStock(first);
      expect(stub.requests).to.have.length(2);

      const second = await renderWith(parent(url), { wide: true }, stub.onFetch);
      await waitForStock(second);
      expect(stub.requests).to.have.length(2);

      AdminProductCard.clearVariantStockCache();

      const third = await renderWith(parent(url), { wide: true }, stub.onFetch);
      await waitForStock(third);
      expect(stub.requests).to.have.length(4);
    });

    it('shows nothing and may ask again when the request fails', async () => {
      const url = nextUrl();
      const failing = (evt: FetchEvent) =>
        evt.respondWith(Promise.resolve(new Response(null, { status: 500 })));
      const element = await renderWith(parent(url), { wide: true }, failing);
      await new Promise(resolve => setTimeout(resolve, 50));
      expect(await getByTestId(element, 'variant-stock')).to.not.exist;
      expect(await getByTestId(element, 'stock-dot'), 'not known').to.not.exist;

      const stub = stubVariants({ low: 1, out: 0, in: 0 });
      const retry = await renderWith(parent(url), { wide: true }, stub.onFetch);
      await waitForStock(retry);
      expect(stub.requests.length).to.be.greaterThan(0);
    });
  });
});
