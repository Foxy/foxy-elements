import type { FetchEvent } from '../NucleonElement/FetchEvent';

import './index';

import { expect, fixture, html, waitUntil } from '@open-wc/testing';
import { ProductCard } from './ProductCard';
import { Data } from './types';
import { InternalCard } from '../../internal/InternalCard/InternalCard';
import { NucleonElement } from '../NucleonElement/NucleonElement';
import { createRouter } from '../../../server/index';
import { getByTestId } from '../../../testgen/getByTestId';
import { getTestData } from '../../../testgen/getTestData';

describe('ProductCard', () => {
  const OriginalResizeObserver = window.ResizeObserver;

  // @ts-expect-error disabling ResizeObserver because it errors in test env
  before(() => (window.ResizeObserver = undefined));
  after(() => (window.ResizeObserver = OriginalResizeObserver));

  it('imports and registers foxy-internal-card element', () => {
    expect(customElements.get('foxy-internal-card')).to.equal(InternalCard);
  });

  it('imports and registers foxy-nucleon element', () => {
    expect(customElements.get('foxy-nucleon')).to.equal(NucleonElement);
  });

  it('imports and registers itself as foxy-product-card', () => {
    expect(customElements.get('foxy-product-card')).to.equal(ProductCard);
  });

  it('has a default i18n namespace "product-card"', () => {
    expect(ProductCard.defaultNS).to.equal('product-card');
  });

  it('extends InternalCard', () => {
    expect(new ProductCard()).to.be.instanceOf(InternalCard);
  });

  describe('rendered content', () => {
    async function renderWith(data: Partial<Data> & { id: number }): Promise<ProductCard> {
      const router = createRouter();
      const href = `https://demo.api/hapi/products/${data.id}`;
      const base = await getTestData<Data>(href, router);
      const merged = {
        ...base,
        ...data,
        definition: { ...(base.definition as Record<string, unknown>), ...(data.definition ?? {}) },
      } as Data;

      const element = await fixture<ProductCard>(html`
        <foxy-product-card .data=${merged} @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}>
        </foxy-product-card>
      `);
      await waitUntil(() => element.isBodyReady);
      return element;
    }

    it("shows a variant's option values in its name", async () => {
      const element = await renderWith({ id: 2, option_values: { color: 'Blue', size: 'S' } });
      const values = await getByTestId(element, 'option-values');
      expect(values?.textContent?.trim()).to.equal('Blue / S');
      expect(values!.parentElement).to.equal(await getByTestId(element, 'name'));
    });

    it('marks a hidden product, and only a hidden one', async () => {
      const hidden = await renderWith({ id: 3, hidden: true });
      expect(await getByTestId(hidden, 'hidden')).to.exist;
      const listed = await renderWith({ id: 0, hidden: false });
      expect(await getByTestId(listed, 'hidden')).to.not.exist;
      expect(await getByTestId(listed, 'option-values')).to.not.exist;
    });

    it('renders the product name from definition.name', async () => {
      const element = await renderWith({ id: 0, definition: { name: 'Acme Widget' } as any });
      expect((await getByTestId(element, 'name'))?.textContent?.trim()).to.equal('Acme Widget');
    });

    it('falls back to SKU when definition.name is missing', async () => {
      const element = await renderWith({
        id: 0,
        sku: 'NO-NAME-SKU',
        definition: { name: undefined } as any,
      });
      expect((await getByTestId(element, 'name'))?.textContent?.trim()).to.equal('NO-NAME-SKU');
    });

    it("doesn't repeat the SKU under a product shown by its SKU", async () => {
      const element = await renderWith({
        id: 0,
        sku: 'TPL-COFFEE-340',
        definition: { name: undefined } as any,
        compiled_definition: undefined,
      } as any);
      expect(element.renderRoot.querySelector('[data-testid="sku"]')).to.not.exist;
    });

    it('renders the SKU', async () => {
      const element = await renderWith({ id: 0, sku: 'WIDGET-001' });
      expect((await getByTestId(element, 'sku'))?.textContent?.trim()).to.equal('WIDGET-001');
    });

    it('tags only templates, next to the name', async () => {
      const element = await renderWith({ id: 0, product_type: 'template' });
      const badge = await getByTestId(element, 'type-badge');
      expect(badge).to.have.attribute('data-type', 'template');
      expect(badge).to.have.attribute('key', 'type_template');
      expect(badge!.previousElementSibling).to.equal(await getByTestId(element, 'name'));
      for (const type of ['standalone', 'parent', 'variant'] as const) {
        const element = await renderWith({ id: 0, product_type: type });
        expect(await getByTestId(element, 'type-badge'), type).to.not.exist;
      }
    });

    it('renders a price element when definition.price is set', async () => {
      const element = await renderWith({ id: 0, definition: { price: 19.99 } as any });
      expect(await getByTestId(element, 'price')).to.exist;
    });

    it("puts the currency's code after the price, with that currency's own decimals", async () => {
      const element = await renderWith({
        id: 0,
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

    it('puts the price first on the line with the stock', async () => {
      const element = await renderWith({
        id: 0,
        product_type: 'standalone',
        definition: { price: 19.99 } as any,
      });
      const price = await getByTestId(element, 'price');
      const stock = await getByTestId(element, 'stock-indicator');
      expect(stock!.parentElement).to.equal(price!.parentElement);
      expect(price!.parentElement!.firstElementChild).to.equal(price);
    });

    it('shows a placeholder when the image is missing or fails to load', async () => {
      const without = await renderWith({
        id: 0,
        compiled_definition: undefined,
        definition: { images: [] },
      } as any);
      expect(await getByTestId(without, 'thumbnail')).to.not.exist;
      expect(await getByTestId(without, 'thumbnail-placeholder')).to.exist;

      const broken = await renderWith({
        id: 0,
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

    it('omits the price element when definition.price is undefined', async () => {
      const element = await renderWith({ id: 0, definition: { price: undefined } as any });
      expect(await getByTestId(element, 'price')).to.not.exist;
    });
  });

  describe('stock indicator', () => {
    async function getState(stock_level: number | null): Promise<string | null> {
      const router = createRouter();
      const base = await getTestData<Data>('https://demo.api/hapi/products/0', router);
      const data = { ...base, stock_level } as Data;
      const element = await fixture<ProductCard>(html`
        <foxy-product-card .data=${data} @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}>
        </foxy-product-card>
      `);
      await waitUntil(() => element.isBodyReady);
      return (await getByTestId(element, 'stock-indicator'))?.getAttribute('data-state') ?? null;
    }

    it('is "in_stock" when stock_level > threshold', async () => {
      expect(await getState(42)).to.equal('in_stock');
    });

    it('is "low_stock" when 0 < stock_level <= 5', async () => {
      expect(await getState(3)).to.equal('low_stock');
    });

    it('is "out_of_stock" when stock_level === 0', async () => {
      expect(await getState(0)).to.equal('out_of_stock');
    });

    it("words a template's stock as what its products start with, not as stock for sale", async () => {
      const router = createRouter();
      const base = await getTestData<Data>('https://demo.api/hapi/products/0', router);
      const render = async (stock_level: number | null) => {
        const data = { ...base, product_type: 'template', stock_level } as Data;
        const element = await fixture<ProductCard>(html`
          <foxy-product-card .data=${data} @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}>
          </foxy-product-card>
        `);
        await waitUntil(() => element.isBodyReady);
        return element;
      };

      const withStock = await render(10);
      const starting = await getByTestId(withStock, 'starting-stock');
      expect(starting).to.have.attribute('key', 'starting_stock');
      expect(starting).to.have.deep.property('options', { count: 10 });
      expect(await getByTestId(withStock, 'stock-indicator')).to.not.exist;

      const without = await render(null);
      expect(await getByTestId(without, 'starting-stock')).to.not.exist;
      expect(await getByTestId(without, 'stock-indicator')).to.not.exist;
    });

    it('is "untracked" when stock_level is null', async () => {
      expect(await getState(null)).to.equal('untracked');
    });

    it('says how many are left', async () => {
      const router = createRouter();
      const base = await getTestData<Data>('https://demo.api/hapi/products/0', router);
      const element = await fixture<ProductCard>(html`
        <foxy-product-card .data=${{ ...base, stock_level: 3 } as Data}></foxy-product-card>
      `);
      await waitUntil(() => element.isBodyReady);
      const label = (await getByTestId(element, 'stock-indicator'))!.querySelector('foxy-i18n');
      expect(label).to.have.attribute('key', 'stock_low_stock');
      expect(label).to.have.deep.property('options', { count: 3 });
    });

    it("leaves a parent's stock to its variants", async () => {
      const router = createRouter();
      const base = await getTestData<Data>('https://demo.api/hapi/products/0', router);
      const element = await fixture<ProductCard>(html`
        <foxy-product-card
          .data=${{ ...base, product_type: 'parent', stock_level: 3 } as Data}
        ></foxy-product-card>
      `);
      await waitUntil(() => element.isBodyReady);
      expect(await getByTestId(element, 'stock-indicator')).to.not.exist;
    });
  });

  describe('variant count', () => {
    async function withVariantCount(product_type: Data['product_type'], variant_count: number) {
      const router = createRouter();
      const base = await getTestData<Data>('https://demo.api/hapi/products/0', router);
      const data = { ...base, product_type, variant_count } as Data;
      const element = await fixture<ProductCard>(html`
        <foxy-product-card .data=${data} @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}>
        </foxy-product-card>
      `);
      await waitUntil(() => element.isBodyReady);
      return element;
    }

    it('shows the variant count badge for parent with variants', async () => {
      const element = await withVariantCount('parent', 3);
      expect(await getByTestId(element, 'variant-count')).to.exist;
    });

    it('hides the variant count badge for parent with zero variants', async () => {
      const element = await withVariantCount('parent', 0);
      expect(await getByTestId(element, 'variant-count')).to.not.exist;
    });

    it('hides the variant count badge for standalone products', async () => {
      const element = await withVariantCount('standalone', 0);
      expect(await getByTestId(element, 'variant-count')).to.not.exist;
    });
  });
});
