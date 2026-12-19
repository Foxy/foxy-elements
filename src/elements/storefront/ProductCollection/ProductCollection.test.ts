import { expect } from '@open-wc/testing';
import { stub as sinonStub } from 'sinon';
import type { SinonStub } from 'sinon';
import { expectTokens, mountHtml, settle, unmount, until } from '../lib/foxy2-test-utils';
import { FIXTURE_STORE, stubCatalog } from '../lib/fixtures';
import type { CatalogStub } from '../lib/fixtures';
import type { ProductCollection } from './ProductCollection';
import type { ProductTile } from '../ProductTile/ProductTile';
import './index';

let stub: CatalogStub | undefined;
let warn: SinonStub | undefined;
let styles: HTMLStyleElement | undefined;

const mount = (markup: string) => mountHtml<ProductCollection>(markup, 'foxy-product-collection');

const root = (element: ProductCollection) => element.shadowRoot!;
const tiles = (element: ProductCollection) =>
  Array.from(root(element).querySelectorAll<ProductTile>('foxy-product-tile'));
/** The name of each tile that has rendered. */
const names = (element: ProductCollection) =>
  tiles(element)
    .map(tile => tile.shadowRoot?.querySelector('.foxy-product-name')?.textContent?.trim())
    .filter(Boolean);
const last = <T>(values: T[]) => values[values.length - 1];
const lastRequest = () => last(stub!.requests);
const moreButton = (element: ProductCollection) =>
  root(element).querySelector<HTMLButtonElement>('.foxy-product-more button');

afterEach(() => {
  stub?.restore();
  stub = undefined;
  warn?.restore();
  warn = undefined;
  styles?.remove();
  styles = undefined;
  unmount();
  delete window.dataLayer;
});

describe('foxy-product-collection', () => {
  it('lists tiles a page at a time and loads more', async () => {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-collection store="${FIXTURE_STORE}" tag="mugs" sort="-price" product-href="/shop/{sku}" currency="USD"></foxy-product-collection>`
    );
    await until(() => names(element).length === 2);
    expect(stub.requests[0]).to.equal('/s/products?tag=mugs&sort=-price');
    expect(tiles(element)[0].getAttribute('product-href')).to.equal('/shop/{sku}');
    expect(root(element).querySelector('.foxy-product-showing')?.textContent?.trim()).to.equal(
      'Showing 2 of 5'
    );

    moreButton(element)!.click();
    await until(() => names(element).length === 4);
    expect(stub.requests).to.contain('/s/products?cursor=2');
    // Focus moves to the first tile it loaded.
    await settle();
    const items = root(element).querySelectorAll('.foxy-product-grid > li');
    expect(root(element).activeElement).to.equal(tiles(element)[2]);
    expect(items[2].contains(root(element).activeElement)).to.be.true;
    expect(tiles(element)[2].shadowRoot!.activeElement).to.equal(
      tiles(element)[2].shadowRoot!.querySelector('.foxy-product-name a')
    );

    moreButton(element)!.click();
    await until(() => names(element).length === 5);
    await element.updateComplete;
    expect(moreButton(element)).to.be.null;
    expect(element.getAttribute('aria-busy')).to.equal('false');
  });

  it('lists parents without their variants, and makes no request per tile', async () => {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-collection store="${FIXTURE_STORE}" currency="USD" product-href="/shop/{sku}"></foxy-product-collection>`
    );
    await until(() => names(element).length === 2);
    await settle();
    expect(stub.requests).to.deep.equal(['/s/products']);
    expect(
      tiles(element)[0].shadowRoot!.querySelector('.foxy-product-price')?.textContent?.trim()
    ).to.equal('$24.95');
  });

  it("asks for variants with variant-prices, so a parent's tile shows its range", async () => {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-collection store="${FIXTURE_STORE}" currency="USD" product-href="/shop/{sku}" variant-prices></foxy-product-collection>`
    );
    await until(() => names(element).length === 2);
    await settle();
    expect(stub.requests).to.deep.equal(['/s/products?zoom=variants']);
    expect(
      tiles(element)[0].shadowRoot!.querySelector('.foxy-product-price')?.textContent?.trim()
    ).to.equal('$24.95 – $26.95');
  });

  it('shows a count and a sort control when asked', async () => {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-collection store="${FIXTURE_STORE}" show-count show-sort></foxy-product-collection>`
    );
    await until(() => names(element).length === 2);
    expect(root(element).querySelector('.foxy-product-count')?.textContent?.trim()).to.equal(
      '5 products'
    );
    const select = root(element).querySelector<HTMLSelectElement>('.foxy-product-sort select')!;
    expect(Array.from(select.options).map(o => o.text.trim())).to.deep.equal([
      'Name',
      'Price, low to high',
      'Price, high to low',
      'Newest',
    ]);
    expect(select.value).to.equal('-date_created');

    select.value = 'price';
    select.dispatchEvent(new Event('change'));
    await settle();
    expect(element.getAttribute('sort')).to.equal('price');
    expect(lastRequest()).to.equal('/s/products?sort=price');
    expect(root(element).querySelector('.foxy-product-sort select')).to.equal(select);
  });

  it('has no count or sort control unless asked', async () => {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-collection store="${FIXTURE_STORE}"></foxy-product-collection>`
    );
    await until(() => names(element).length === 2);
    expect(root(element).querySelector('.foxy-product-count')).to.be.null;
    expect(root(element).querySelector('.foxy-product-sort')).to.be.null;
  });

  it('starts over when its query changes', async () => {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-collection store="${FIXTURE_STORE}"></foxy-product-collection>`
    );
    await until(() => names(element).length === 2);
    element.setAttribute('collection', '12');
    await settle();
    expect(lastRequest()).to.equal('/s/products?collection=12');
  });

  it("says so when there's nothing to show", async () => {
    stub = stubCatalog([]);
    const element = await mount(
      `<foxy-product-collection store="${FIXTURE_STORE}"></foxy-product-collection>`
    );
    await until(
      () =>
        root(element).querySelector('[role=status]')?.textContent?.trim() ===
        'No products here yet.'
    );
  });

  it("says so when the catalog can't be read", async () => {
    stub = stubCatalog();
    const stubbed = window.fetch;
    window.fetch = (input, init) =>
      String(input).includes('/s/products?') || String(input).endsWith('/s/products')
        ? Promise.reject(new TypeError('Failed to fetch'))
        : stubbed(input, init);
    warn = sinonStub(console, 'warn');
    const element = await mount(
      `<foxy-product-collection store="${FIXTURE_STORE}"></foxy-product-collection>`
    );
    await until(
      () =>
        root(element).querySelector('[role=status]')?.textContent?.trim() ===
        "Products couldn't load. Try again later."
    );
    window.fetch = stubbed;
  });

  it("gives its tiles the store's product page when it has no product-href", async () => {
    stub = stubCatalog();
    stub.look = { product_url: '/products/{sku}' };
    const element = await mount(
      `<foxy-product-collection store="${FIXTURE_STORE}"></foxy-product-collection>`
    );
    const nameLink = () =>
      tiles(element)[0]?.shadowRoot?.querySelector('.foxy-product-name a')?.getAttribute('href');
    await until(() => nameLink() === '/products/TEE-ORG');
    expect(stub.requests).to.have.lengthOf(1);
  });

  it("gives its tiles the store's theme only with store-theme", async () => {
    stub = stubCatalog();
    stub.look = { theme: { tokens: { 'primary-color': '#0057d9' }, custom_css: null } };
    const themeStyle = () => document.head.querySelector('style[data-foxy-store-theme]');
    const tileButtonColor = (element: ProductCollection) =>
      getComputedStyle(tiles(element)[0].shadowRoot!.querySelector('.foxy-product-name')!)
        .getPropertyValue('--lumo-primary-color')
        .trim();
    const plain = await mount(
      `<foxy-product-collection store="${FIXTURE_STORE}"></foxy-product-collection>`
    );
    await until(() => tiles(plain).length > 0);
    await settle();
    expect(themeStyle()).to.be.null;
    expect(tileButtonColor(plain)).to.not.equal('#0057d9');

    plain.setAttribute('store-theme', '');
    await until(() => themeStyle() !== null);
    expect(tileButtonColor(plain)).to.equal('#0057d9');
  });

  it("grows its columns with its own width, not the window's", async () => {
    stub = stubCatalog();
    const element = await mountHtml<ProductCollection>(
      `<div id="frame" style="width: 500px"><foxy-product-collection store="${FIXTURE_STORE}" limit="4"></foxy-product-collection></div>`,
      'foxy-product-collection'
    );
    await until(() => names(element).length === 4);
    const frame = document.getElementById('frame')!;
    const columns = () =>
      getComputedStyle(root(element).querySelector('.foxy-product-grid')!)
        .gridTemplateColumns.split(' ')
        .filter(Boolean).length;
    // The columns follow the breakpoint attributes the element sets on itself.
    for (const [width, count] of [
      [500, 1],
      [700, 2],
      [800, 3],
      [1100, 4],
    ] as const) {
      frame.style.width = `${width}px`;
      await until(() => columns() === count);
    }
  });

  it('passes its tiles quick-add and heading-level', async () => {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-collection store="${FIXTURE_STORE}" product-href="/shop/{sku}" quick-add="never" heading-level="4"></foxy-product-collection>`
    );
    await until(() => names(element).length === 2);
    const tile = tiles(element)[1];
    expect(tile.quickAdd).to.equal('never');
    expect(tile.shadowRoot!.querySelector('h4.foxy-product-name')).to.exist;
  });

  it('passes its tiles a label for their add buttons, and changes it after render', async () => {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-collection store="${FIXTURE_STORE}" product-href="/shop/{sku}" label="Add to bag"></foxy-product-collection>`
    );
    await until(() => names(element).length === 2);
    expect(tiles(element).map(tile => tile.label)).to.deep.equal(['Add to bag', 'Add to bag']);
    element.setAttribute('label', 'Pick up');
    await until(() => tiles(element).every(tile => tile.label === 'Pick up'));
    element.removeAttribute('label');
    await until(() => tiles(element).every(tile => !tile.hasAttribute('label')));
  });

  it("lets a page style its tiles' parts through tile-* part names", async () => {
    stub = stubCatalog();
    styles = document.createElement('style');
    styles.textContent =
      'foxy-product-collection::part(tile-name) { color: rgb(180, 83, 9); } foxy-product-collection::part(tile-tile) { border-top-width: 5px; }';
    document.head.append(styles);
    const element = await mount(
      `<foxy-product-collection store="${FIXTURE_STORE}" product-href="/shop/{sku}"></foxy-product-collection>`
    );
    await until(() => names(element).length === 2);
    const shadow = tiles(element)[0].shadowRoot!;
    expect(getComputedStyle(shadow.querySelector('.foxy-product-name')!).color).to.equal(
      'rgb(180, 83, 9)'
    );
    expect(getComputedStyle(shadow.querySelector('.foxy-product-tile')!).borderTopWidth).to.equal(
      '5px'
    );
  });

  it('reports each page of results once as a list, and a click through to a product with its place in it', async () => {
    stub = stubCatalog();
    stub.look = { analytics: true };
    const element = await mount(
      `<foxy-product-collection store="${FIXTURE_STORE}" tag="mugs" list-name="Mugs" product-href="/shop/{sku}"></foxy-product-collection>`
    );
    const heard: string[] = [];
    element.addEventListener('foxy-product:view-item-list', event =>
      heard.push(
        (event as CustomEvent).detail.items.map((item: { item_id: string }) => item.item_id).join()
      )
    );
    await until(() => names(element).length === 2);
    await settle();
    const list = { item_list_id: 'mugs', item_list_name: 'Mugs' };
    expect(window.dataLayer).to.deep.equal([
      { ecommerce: null },
      {
        event: 'view_item_list',
        ecommerce: {
          currency: 'USD',
          value: 46.45,
          ...list,
          items: [
            {
              item_id: 'TEE-ORG',
              item_name: 'Organic Cotton Tee',
              item_brand: 'Foxy Goods',
              price: 24.95,
              quantity: 1,
              index: 0,
              ...list,
            },
            {
              item_id: 'MUG-ENM-ENGRAVE',
              item_name: 'Engraved Enamel Mug',
              item_brand: 'Foxy Goods',
              price: 21.5,
              quantity: 1,
              index: 1,
              ...list,
            },
          ],
        },
      },
    ]);

    moreButton(element)!.click();
    await until(() => names(element).length === 4);
    await settle();
    expect(heard).to.deep.equal(['TEE-ORG,MUG-ENM-ENGRAVE', 'MUG-ENM-WHT,COF-HUILA-340']);

    // Keeps the test page from following the link.
    element.addEventListener('click', event => event.preventDefault());
    tiles(element)[2].shadowRoot!.querySelector<HTMLAnchorElement>('.foxy-product-name a')!.click();
    await settle();
    const selected = last(window.dataLayer!) as {
      event: string;
      ecommerce: { items: Array<Record<string, unknown>> };
    };
    expect(selected.event).to.equal('select_item');
    expect(selected.ecommerce.items).to.deep.equal([
      {
        item_id: 'MUG-ENM-WHT',
        item_name: 'Enamel Camp Mug, White',
        item_brand: 'Foxy Goods',
        price: 16.4,
        quantity: 1,
        index: 2,
        ...list,
      },
    ]);
  });

  it('pushes nothing to Google with analytics="off", for itself or its tiles', async () => {
    stub = stubCatalog();
    stub.look = { analytics: true };
    const element = await mount(
      `<foxy-product-collection analytics="off" store="${FIXTURE_STORE}" product-href="/shop/{sku}"></foxy-product-collection>`
    );
    await until(() => names(element).length === 2);
    element.addEventListener('click', event => event.preventDefault());
    tiles(element)[0].shadowRoot!.querySelector<HTMLAnchorElement>('.foxy-product-name a')!.click();
    await settle();
    expect(window.dataLayer).to.be.undefined;
  });

  it('writes no Product JSON-LD for itself or its tiles', async () => {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-collection store="${FIXTURE_STORE}" product-href="/shop/{sku}"></foxy-product-collection>`
    );
    await until(() => names(element).length === 2);
    await settle();
    expect(document.querySelectorAll('script[type="application/ld+json"]')).to.have.lengthOf(0);
    expect(root(element).querySelectorAll('script[type="application/ld+json"]')).to.have.lengthOf(
      0
    );
    for (const tile of tiles(element)) {
      expect(
        tile.shadowRoot!.querySelectorAll('script[type="application/ld+json"]')
      ).to.have.lengthOf(0);
    }
  });

  it('reflects its properties', () => {
    const element = document.createElement('foxy-product-collection') as ProductCollection;
    element.collection = '12';
    element.tag = 'mugs';
    element.sort = '-price';
    element.limit = 8;
    element.productHref = '/shop/{sku}';
    element.variantPrices = true;
    element.showCount = true;
    element.showSort = true;
    element.listName = 'Mugs';
    expect(element.getAttribute('collection')).to.equal('12');
    expect(element.getAttribute('tag')).to.equal('mugs');
    expect(element.getAttribute('sort')).to.equal('-price');
    expect(element.getAttribute('limit')).to.equal('8');
    expect(element.getAttribute('product-href')).to.equal('/shop/{sku}');
    expect(element.hasAttribute('variant-prices')).to.be.true;
    expect(element.hasAttribute('show-count')).to.be.true;
    expect(element.hasAttribute('show-sort')).to.be.true;
    expect(element.getAttribute('list-name')).to.equal('Mugs');
    element.limit = null;
    expect(element.hasAttribute('limit')).to.be.false;
  });
});

describe("foxy-product-collection's fallback content", () => {
  /** Holds the first page's response until `release` is called. */
  function holdCatalog() {
    const realFetch = window.fetch;
    let release: () => void = () => undefined;
    const held = new Promise<void>(resolve => (release = resolve));
    window.fetch = async (input, init) => {
      if (String(input).includes('/s/products?') || String(input).endsWith('/s/products')) {
        await held;
      }
      return realFetch(input, init);
    };
    return {
      release,
      restore() {
        window.fetch = realFetch;
      },
    };
  }

  it("shows the merchant's content through the slot until the first page has loaded", async () => {
    stub = stubCatalog();
    const hold = holdCatalog();
    const element = await mount(
      `<foxy-product-collection store="${FIXTURE_STORE}"><p>Loading the shop</p></foxy-product-collection>`
    );
    const slot = root(element).querySelector('slot')!;
    expect(slot.assignedElements().map(node => node.textContent)).to.deep.equal([
      'Loading the shop',
    ]);
    expect(root(element).querySelector('foxy-product-tile')).to.be.null;

    hold.release();
    await until(() => names(element).length === 2);
    hold.restore();
    expect(root(element).querySelector('slot')).to.be.null;
  });

  it("says the catalog couldn't be read instead of showing the merchant's content once the request fails", async () => {
    stub = stubCatalog();
    const stubbed = window.fetch;
    window.fetch = (input, init) =>
      String(input).includes('/s/products?') || String(input).endsWith('/s/products')
        ? Promise.reject(new TypeError('Failed to fetch'))
        : stubbed(input, init);
    warn = sinonStub(console, 'warn');
    const element = await mount(
      `<foxy-product-collection store="${FIXTURE_STORE}"><p>Loading the shop</p></foxy-product-collection>`
    );
    await until(() => root(element).querySelector('slot') === null);
    window.fetch = stubbed;
    expect(root(element).querySelector('[role=status]')?.textContent?.trim()).to.equal(
      "Products couldn't load. Try again later."
    );
  });

  it('warns when there is no store', async () => {
    warn = sinonStub(console, 'warn');
    await mount(`<foxy-product-collection><p>No store</p></foxy-product-collection>`);
    await settle();
    expect(warn.calledWithMatch('needs a store attribute')).to.be.true;
  });
});

describe("foxy-product-collection's part tokens", () => {
  async function collection(): Promise<ProductCollection> {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-collection store="${FIXTURE_STORE}" tag="mugs" currency="USD" show-sort></foxy-product-collection>`
    );
    await until(() => names(element).length === 2);
    await settle();
    return element;
  }

  it('stands on a backdrop', async () => {
    const element = await collection();
    expectTokens(element.parentElement!, element.parentElement!, [
      {
        token: '--lumo-backdrop-background',
        value: 'rgb(10, 20, 30)',
        selector: 'foxy-product-collection',
        property: 'backgroundColor',
        expected: 'rgb(10, 20, 30)',
      },
      {
        token: '--lumo-backdrop-padding',
        value: '21px',
        selector: 'foxy-product-collection',
        property: 'paddingTop',
        expected: '21px',
      },
      {
        token: '--lumo-backdrop-border-radius',
        value: '13px',
        selector: 'foxy-product-collection',
        property: 'borderTopLeftRadius',
        expected: '13px',
      },
    ]);
    expect(getComputedStyle(element).backgroundColor).to.equal('rgba(0, 0, 0, 0)');
    expect(getComputedStyle(element).paddingTop).to.equal('0px');
  });

  it('passes the card, the field and the button tokens to its tiles and controls', async () => {
    const element = await collection();
    expectTokens(element, tiles(element)[0].shadowRoot!, [
      {
        token: '--lumo-card-border-radius',
        value: '17px',
        selector: '.foxy-product-tile',
        property: 'borderTopLeftRadius',
        expected: '17px',
      },
      {
        token: '--lumo-card-background',
        value: 'rgb(10, 20, 30)',
        selector: '.foxy-product-tile',
        property: 'backgroundColor',
        expected: 'rgb(10, 20, 30)',
      },
    ]);
    expectTokens(element, root(element), [
      {
        token: '--lumo-field-border-radius',
        value: '9px',
        selector: '.foxy-product-sort select',
        property: 'borderTopLeftRadius',
        expected: '9px',
      },
      {
        token: '--lumo-field-chevron-color',
        value: 'rgb(7, 8, 9)',
        selector: '.foxy-product-sort select',
        property: 'backgroundImage',
        expected: /rgb\(7, 8, 9\)/,
      },
      {
        token: '--lumo-button-text-transform',
        value: 'uppercase',
        selector: '.foxy-product-more button',
        property: 'textTransform',
        expected: 'uppercase',
      },
    ]);
  });
});
