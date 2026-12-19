import { expect } from '@open-wc/testing';
import { stub as sinonStub } from 'sinon';
import type { SinonStub } from 'sinon';
import {
  clearFoxy2,
  expectTokens,
  listenLikeFoxy2,
  mountHtml,
  recordSubmits,
  requestUrl,
  setFoxy2,
  settle,
  unmount,
  until,
} from '../lib/foxy2-test-utils';
import {
  asData,
  FIXTURE_STORE,
  listed,
  plainMug,
  productHref,
  stubCatalog,
  teeParent,
} from '../lib/fixtures';
import type { CatalogStub } from '../lib/fixtures';
import type { ProductTile } from './ProductTile';
import './index';

let stub: CatalogStub | undefined;
let warn: SinonStub | undefined;

async function mount(attributes: string, currency = 'USD'): Promise<ProductTile> {
  stub ??= stubCatalog();
  const element = await mountHtml<ProductTile>(
    `<foxy-product-tile lang="en-US" currency="${currency}" ${attributes}></foxy-product-tile>`,
    'foxy-product-tile'
  );
  await until(() => element.shadowRoot!.querySelector('article') !== null);
  await settle();
  return element;
}

const root = (element: ProductTile) => element.shadowRoot!;
const text = (element: ProductTile, selector: string) =>
  root(element).querySelector(selector)?.textContent?.trim();
const action = (element: ProductTile) =>
  root(element).querySelector<HTMLAnchorElement>('a.foxy-product-button');
const jsonLdBlocks = (element: ProductTile) => [
  ...Array.from(document.querySelectorAll('script[type="application/ld+json"]')),
  ...Array.from(root(element).querySelectorAll('script[type="application/ld+json"]')),
];

afterEach(() => {
  stub?.restore();
  stub = undefined;
  warn?.restore();
  warn = undefined;
  unmount();
  clearFoxy2();
  delete window.dataLayer;
});

describe('foxy-product-tile', () => {
  it('loads the product its href names', async () => {
    const element = await mount(`href="${productHref('MUG-ENM-WHT')}"`);
    expect(text(element, 'h3')).to.equal('Enamel Camp Mug, White');
    expect(stub!.requests).to.deep.equal(['/s/products/MUG-ENM-WHT']);
  });

  it('shows a product in its shadow root: photo, name, brand, stock note and price', async () => {
    const element = await mount(`href="${productHref('MUG-ENM-WHT')}" product-href="/shop/{sku}"`);
    expect(element.shadowRoot).to.exist;
    expect(text(element, 'h3')).to.equal('Enamel Camp Mug, White');
    expect(text(element, '.foxy-product-brand')).to.equal('Foxy Goods');
    expect(text(element, '.foxy-product-note')).to.equal('Only 3 left');
    expect(root(element).querySelector('img')?.getAttribute('width')).to.equal('1000');
    expect(text(element, '.foxy-product-price')).to.equal('$16.40 $18.90');
    expect(action(element)?.href).to.equal(`https://${FIXTURE_STORE}/cart?sku=MUG-ENM-WHT`);
    expect(root(element).querySelector('h3 a')?.getAttribute('href')).to.equal('/shop/MUG-ENM-WHT');
  });

  it("adds a simple product in one click, as a form in the page that 2.0's submit handler takes over", async () => {
    const element = await mount(`href="${productHref('MUG-ENM-WHT')}" product-href="/shop/{sku}"`);
    const recorder = recordSubmits();
    const foxy2 = listenLikeFoxy2(FIXTURE_STORE);
    action(element)!.click();
    foxy2.stop();
    recorder.stop();

    expect(recorder.submits).to.have.lengthOf(1);
    const [sent] = recorder.submits;
    expect(sent.action).to.equal(`https://${FIXTURE_STORE}/cart`);
    expect(sent.method).to.equal('post');
    expect(sent.fields).to.deep.equal(['sku=MUG-ENM-WHT']);
    expect(sent.inBody).to.be.true;
    expect(sent.allHidden).to.be.true;
    expect(sent.form.isConnected).to.be.false;
    // The shadow root hides the link from 2.0's click handler; it sees the form.
    expect(foxy2.clicked).to.deep.equal([]);
    expect(foxy2.submitted).to.deep.equal([sent.form]);
  });

  it('draws a placeholder photo for a product with no photos', async () => {
    stub = stubCatalog([{ ...plainMug, definition: { ...plainMug.definition, images: [] } }]);
    const element = await mount(`href="${productHref(plainMug.sku)}"`);
    const frame = root(element).querySelector<HTMLElement>('[part="media"]')!;
    expect(frame.querySelector('img')).to.equal(null);
    expect(getComputedStyle(frame).backgroundImage).to.include('data:image/svg+xml');
  });

  it('draws no placeholder behind a photo', async () => {
    const element = await mount(`href="${productHref(plainMug.sku)}"`);
    const frame = root(element).querySelector<HTMLElement>('[part="media"]')!;
    expect(frame.querySelector('img')).to.not.equal(null);
    expect(getComputedStyle(frame).backgroundImage).to.equal('none');
  });

  it('exposes its card, photo frame, name, brand, price, note and button as parts', async () => {
    const element = await mount(`href="${productHref('MUG-ENM-WHT')}" product-href="/shop/{sku}"`);
    for (const part of ['tile', 'media', 'name', 'brand', 'price', 'note', 'button']) {
      expect(root(element).querySelector(`[part~="${part}"]`), part).to.exist;
    }
  });

  it("uses the product's own low-stock threshold over the store's", async () => {
    // The mug has 3 left and the store's threshold is 5.
    stub = stubCatalog([
      { ...plainMug, definition: { ...plainMug.definition, low_stock_threshold: 2 } },
    ]);
    const element = await mount(`href="${productHref('MUG-ENM-WHT')}"`);
    expect(root(element).querySelector('.foxy-product-note')).to.be.null;
  });

  it('links a parent to its page, with its price range and no button', async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}" product-href="/shop/{sku}"`);
    expect(text(element, '.foxy-product-price')).to.equal('$24.95 – $26.95');
    expect(root(element).querySelector('h3 a')?.getAttribute('href')).to.equal('/shop/TEE-ORG');
    expect(root(element).querySelector('.foxy-product-tile-media')?.getAttribute('href')).to.equal(
      '/shop/TEE-ORG'
    );
    expect(root(element).querySelector('.foxy-product-tile-action, .foxy-product-button')).to.be
      .null;
  });

  it('links a product with a required modifier to its page, with no button', async () => {
    const element = await mount(
      `href="${productHref('MUG-ENM-ENGRAVE')}" product-href="/shop/{sku}"`
    );
    expect(root(element).querySelector('h3 a')?.getAttribute('href')).to.equal(
      '/shop/MUG-ENM-ENGRAVE'
    );
    expect(root(element).querySelector('.foxy-product-button')).to.be.null;
  });

  it('warns once when a product needs choices and the tile has nowhere to send the shopper', async () => {
    warn = sinonStub(console, 'warn');
    await mount(`href="${productHref('TEE-ORG')}"`);
    expect(warn.calledWithMatch('TEE-ORG needs choices; give foxy-product-tile a product-href')).to
      .be.true;
  });

  it('shows a parent given without its variants at its own price, with no request', async () => {
    stub = stubCatalog();
    const element = await mountHtml<ProductTile>(
      `<foxy-product-tile currency="USD" product-href="/shop/{sku}"></foxy-product-tile>`,
      'foxy-product-tile'
    );
    element.data = asData(listed(teeParent));
    await element.updateComplete;
    await settle();
    expect(stub.requests).to.deep.equal([]);
    expect(text(element, '.foxy-product-price')).to.equal('$24.95');
    expect(root(element).querySelector('h3 a')?.getAttribute('href')).to.equal('/shop/TEE-ORG');
    // Handing it a product sets its href to the product's own link.
    expect(element.href).to.equal(productHref('TEE-ORG'));
  });

  it('says a sold-out product is sold out, with no button and its name still linked', async () => {
    const element = await mount(
      `href="${productHref('COF-HUILA-340')}" product-href="/shop/{sku}"`
    );
    expect(text(element, '.foxy-product-note')).to.equal('Sold out');
    expect(root(element).querySelector('.foxy-product-button')).to.be.null;
    expect(root(element).querySelector('h3 a')?.getAttribute('href')).to.equal(
      '/shop/COF-HUILA-340'
    );
  });

  it('only links, with no button, when quick-add is never', async () => {
    const element = await mount(
      `href="${productHref('MUG-ENM-WHT')}" product-href="/shop/{sku}" quick-add="never"`
    );
    expect(root(element).querySelector('h3 a')?.getAttribute('href')).to.equal('/shop/MUG-ENM-WHT');
    expect(root(element).querySelector('.foxy-product-button')).to.be.null;
  });

  it('shows the default add button text without a label', async () => {
    const element = await mount(`href="${productHref('MUG-ENM-WHT')}" product-href="/shop/{sku}"`);
    expect(action(element)?.textContent?.trim()).to.equal('Add to cart');
  });

  it('shows the label as the add button text', async () => {
    const element = await mount(
      `href="${productHref('MUG-ENM-WHT')}" product-href="/shop/{sku}" label="Add to bag"`
    );
    expect(action(element)?.textContent?.trim()).to.equal('Add to bag');
  });

  it('updates the add button text when the label changes after render', async () => {
    const element = await mount(`href="${productHref('MUG-ENM-WHT')}" product-href="/shop/{sku}"`);
    element.setAttribute('label', 'Add to bag');
    await until(() => action(element)?.textContent?.trim() === 'Add to bag');
    element.removeAttribute('label');
    await until(() => action(element)?.textContent?.trim() === 'Add to cart');
  });

  it('writes no Product JSON-LD, anywhere', async () => {
    const element = await mount(
      `href="${productHref('TEE-ORG')}" product-href="https://shop.example.com/p/{sku}"`
    );
    expect(jsonLdBlocks(element)).to.deep.equal([]);
    // A price is still there; the structured data is the product page's to write.
    expect(text(element, '.foxy-product-price')).to.equal('$24.95 – $26.95');
  });

  it("shows a plain amount when the catalog doesn't say which currency the price is in", async () => {
    stub = stubCatalog([{ ...plainMug, currency_code: null }]);
    const element = await mount(`href="${productHref('MUG-ENM-WHT')}"`);
    expect(text(element, '.foxy-product-price')).to.equal('16.40 18.90');
  });

  it("links to the store's own product page when it has no product-href, and to its product-href when it has one", async () => {
    stub = stubCatalog();
    stub.look = { product_url: 'https://shop.example.com/p/{sku}' };
    const element = await mount(`href="${productHref('TEE-ORG')}"`);
    const name = () => root(element).querySelector('.foxy-product-name a')?.getAttribute('href');
    await until(() => name() === 'https://shop.example.com/p/TEE-ORG');

    element.setAttribute('product-href', '/shop/{sku}');
    await element.updateComplete;
    expect(name()).to.equal('/shop/TEE-ORG');
  });

  it('sets the name heading level from heading-level', async () => {
    const element = await mount(`href="${productHref('MUG-ENM-WHT')}" heading-level="5"`);
    expect(root(element).querySelector('h5.foxy-product-name')).to.exist;
    expect(root(element).querySelector('h3')).to.be.null;
  });

  it('shows the colours a product comes in, up to five and how many more', async () => {
    const colors = ['#1d1d1f', '#e8dcc4', '#5b6b3a', '#7a1f1f', '#0057d9', '#b45309', '#f4d35e'];
    const options = [
      { name: 'size', label: 'Size', values: [{ value: 'S' }, { value: 'M' }] },
      {
        name: 'color',
        label: 'Colour',
        values: colors.map((color, index) => ({ value: `Shade ${index + 1}`, color })),
      },
    ];
    stub = stubCatalog([{ ...teeParent, definition: { ...teeParent.definition, options } }]);
    const element = await mount(`href="${productHref('TEE-ORG')}"`);
    const list = root(element).querySelector('.foxy-product-tile-swatches')!;
    expect(list.getAttribute('aria-label')).to.equal('Colour');
    expect(list.querySelectorAll('.foxy-product-tile-swatch')).to.have.lengthOf(5);
    expect(
      getComputedStyle(list.querySelector('.foxy-product-tile-swatch')!).backgroundColor
    ).to.equal('rgb(29, 29, 31)');
    expect(list.textContent!.replace(/\s+/g, '')).to.equal(
      'Shade1Shade2Shade3Shade4Shade5+2and2more'
    );
    // Name, brand, colours, then the price.
    const order = Array.from(root(element).querySelector('.foxy-product-tile-body')!.children).map(
      child => child.className.split(' ')[0]
    );
    expect(order.slice(0, 4)).to.deep.equal([
      'foxy-product-name',
      'foxy-product-brand',
      'foxy-product-tile-swatches',
      'foxy-product-tile-price',
    ]);
  });

  it('shows no colours for a product without them', async () => {
    const element = await mount(`href="${productHref('MUG-ENM-WHT')}"`);
    expect(root(element).querySelector('.foxy-product-tile-swatches')).to.be.null;
  });

  it('reflects its properties', () => {
    const element = document.createElement('foxy-product-tile') as ProductTile;
    element.productHref = '/shop/{sku}';
    element.quickAdd = 'never';
    element.label = 'Add to bag';
    element.headingLevel = 2;
    expect(element.getAttribute('product-href')).to.equal('/shop/{sku}');
    expect(element.getAttribute('quick-add')).to.equal('never');
    expect(element.getAttribute('label')).to.equal('Add to bag');
    expect(element.getAttribute('heading-level')).to.equal('2');
  });
});

describe("foxy-product-tile's fallback content", () => {
  it("shows the merchant's content through the slot until the product loads, then its own", async () => {
    stub = stubCatalog();
    const element = await mountHtml<ProductTile>(
      `<foxy-product-tile href="${productHref(
        'MUG-ENM-WHT'
      )}" product-href="/shop/{sku}"><a href="/shop/MUG-ENM-WHT">Enamel mug</a></foxy-product-tile>`,
      'foxy-product-tile'
    );
    const slot = root(element).querySelector('slot')!;
    expect(slot.assignedElements().map(node => node.textContent)).to.deep.equal(['Enamel mug']);
    expect(root(element).querySelector('article')).to.be.null;

    await until(() => root(element).querySelector('article') !== null);
    expect(root(element).querySelector('slot')).to.be.null;
  });

  it("keeps the merchant's content when the SKU is not in the catalog", async () => {
    stub = stubCatalog();
    warn = sinonStub(console, 'warn');
    const element = await mountHtml<ProductTile>(
      `<foxy-product-tile href="${productHref('NOPE-1')}"><span>Gone</span></foxy-product-tile>`,
      'foxy-product-tile'
    );
    await settle();
    expect(root(element).querySelector('slot')!.assignedElements()[0].textContent).to.equal('Gone');
    expect(root(element).querySelector('article')).to.be.null;
  });

  it("keeps the merchant's content when the catalog cannot be read", async () => {
    stub = stubCatalog();
    const stubbed = window.fetch;
    window.fetch = (input, init) =>
      requestUrl(input).includes('/s/products/')
        ? Promise.reject(new TypeError('Failed to fetch'))
        : stubbed(input, init);
    warn = sinonStub(console, 'warn');
    const element = await mountHtml<ProductTile>(
      `<foxy-product-tile href="${productHref(
        'MUG-ENM-WHT'
      )}"><span>Back soon</span></foxy-product-tile>`,
      'foxy-product-tile'
    );
    await settle();
    window.fetch = stubbed;
    expect(root(element).querySelector('slot')!.assignedElements()[0].textContent).to.equal(
      'Back soon'
    );
  });
});

describe("foxy-product-tile's analytics", () => {
  it('tells the page when a shopper goes from it to the product, and Google when asked', async () => {
    const element = await mount(
      `href="${productHref('TEE-ORG')}" product-href="/shop/{sku}" analytics`
    );
    const heard: unknown[] = [];
    // Keeps the test page from following the link.
    element.addEventListener('click', event => event.preventDefault());
    document.body.addEventListener(
      'foxy-product:select-item',
      event => heard.push((event as CustomEvent).detail),
      { once: true }
    );
    root(element).querySelector<HTMLAnchorElement>('.foxy-product-name a')!.click();
    await settle();
    const detail = {
      currency: 'USD',
      value: 24.95,
      items: [
        {
          item_id: 'TEE-ORG',
          item_name: 'Organic Cotton Tee',
          item_brand: 'Foxy Goods',
          price: 24.95,
          quantity: 1,
        },
      ],
    };
    expect(heard).to.deep.equal([detail]);
    expect(window.dataLayer).to.deep.equal([
      { ecommerce: null },
      { event: 'select_item', ecommerce: detail },
    ]);
  });

  it('tells the page of a one-click add once the cart took it', async () => {
    const handlers: Record<string, () => void> = {};
    setFoxy2({
      json: { item_count: 1 },
      client: { on: (event: string, handler: () => void) => (handlers[event] = handler) },
    });
    const heard: unknown[] = [];
    const onAdd = (event: Event) => heard.push((event as CustomEvent).detail);
    document.body.addEventListener('foxy-product:add-to-cart', onAdd);
    const element = await mount(`href="${productHref('MUG-ENM-WHT')}"`);
    await until(() => handlers['cart-submit.done'] !== undefined);
    const recorder = recordSubmits();
    action(element)!.click();
    recorder.stop();
    (window as unknown as { FC: { json: { item_count: number } } }).FC.json.item_count = 2;
    handlers['cart-submit.done']();
    await settle();
    document.body.removeEventListener('foxy-product:add-to-cart', onAdd);
    expect(heard).to.deep.equal([
      {
        currency: 'USD',
        value: 16.4,
        items: [
          {
            item_id: 'MUG-ENM-WHT',
            item_name: 'Enamel Camp Mug, White',
            item_brand: 'Foxy Goods',
            price: 16.4,
            quantity: 1,
          },
        ],
      },
    ]);
  });
});

describe("foxy-product-tile's part tokens", () => {
  it('restyles the card, the button and the price', async () => {
    const element = await mount(`href="${productHref('MUG-ENM-WHT')}" product-href="/shop/{sku}"`);
    const card = '.foxy-product-tile';
    expectTokens(element, root(element), [
      {
        token: '--lumo-card-background',
        value: 'rgb(10, 20, 30)',
        selector: card,
        property: 'backgroundColor',
        expected: 'rgb(10, 20, 30)',
      },
      {
        token: '--lumo-card-border',
        value: '4px solid rgb(1, 2, 3)',
        selector: card,
        property: 'borderTopWidth',
        expected: '4px',
      },
      {
        token: '--lumo-card-border-radius',
        value: '17px',
        selector: card,
        property: 'borderTopLeftRadius',
        expected: '17px',
      },
      {
        token: '--lumo-card-box-shadow',
        value: '0 4px 5px rgb(1, 2, 3)',
        selector: card,
        property: 'boxShadow',
        expected: /rgb\(1, 2, 3\)/,
      },
      {
        token: '--lumo-card-accent-bar',
        value: 'linear-gradient(rgb(1, 2, 3), rgb(1, 2, 3))',
        selector: card,
        property: 'backgroundImage',
        expected: /linear-gradient/,
      },
      {
        token: '--lumo-price-text-color',
        value: 'rgb(1, 2, 3)',
        selector: '.foxy-product-tile-price',
        property: 'color',
        expected: 'rgb(1, 2, 3)',
      },
      {
        token: '--lumo-list-price-text-color',
        value: 'rgb(4, 5, 6)',
        selector: '.foxy-product-list-price',
        property: 'color',
        expected: 'rgb(4, 5, 6)',
      },
      {
        token: '--lumo-button-text-transform',
        value: 'uppercase',
        selector: 'a.foxy-product-button',
        property: 'textTransform',
        expected: 'uppercase',
      },
      {
        token: '--lumo-button-border',
        value: '3px dashed rgb(1, 2, 3)',
        selector: 'a.foxy-product-button',
        property: 'borderTopWidth',
        expected: '3px',
      },
    ]);
  });
});
