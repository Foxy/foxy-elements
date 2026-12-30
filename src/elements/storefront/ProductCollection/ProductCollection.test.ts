import { expect } from '@open-wc/testing';
import { stub as sinonStub } from 'sinon';
import type { SinonStub } from 'sinon';
import {
  expectTokens,
  mountHtml,
  requestUrl,
  settle,
  unmount,
  until,
} from '../lib/foxy2-test-utils';
import { FIXTURE_STORE, plainMug, productHref, stubCatalog } from '../lib/fixtures';
import type { CatalogStub } from '../lib/fixtures';
import type { ProductCollection } from './ProductCollection';
import type { ProductTile } from '../ProductTile/ProductTile';
import type { FetchEvent } from '../../public/NucleonElement/FetchEvent';
import './index';

let stub: CatalogStub | undefined;
let warn: SinonStub | undefined;
let styles: HTMLStyleElement | undefined;

const mount = (markup: string) => mountHtml<ProductCollection>(markup, 'foxy-product-collection');

/** The catalog's list URL on `FIXTURE_STORE`, with `query` (`?…`) after it. */
const listHref = (query = '') => `https://${FIXTURE_STORE}/s/products${query}`;
const isListRequest = (input: RequestInfo | URL) =>
  new URL(requestUrl(input)).pathname === '/s/products';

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
const listed = (element: ProductCollection) =>
  (element.data?._embedded['fx:products'] ?? []).map(product => product.sku);
const status = (element: ProductCollection) =>
  root(element).querySelector('[role=status]')?.textContent?.trim();

/** Holds each list request whose URL `matches` until `release` is called. */
function holdLists(matches: (url: string) => boolean) {
  const realFetch = window.fetch;
  let release: () => void = () => undefined;
  const held = new Promise<void>(resolve => (release = resolve));
  let waiting = 0;
  window.fetch = async (input, init) => {
    if (isListRequest(input) && matches(requestUrl(input))) {
      waiting++;
      await held;
    }
    return realFetch(input, init);
  };
  return {
    release,
    get waiting() {
      return waiting;
    },
    restore() {
      window.fetch = realFetch;
    },
  };
}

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
  it('lists the products its href names', async () => {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-collection href="${listHref(
        '?tag=mugs&sort=-price'
      )}" currency="USD"></foxy-product-collection>`
    );
    await until(() => names(element).length === 2);
    expect(stub.requests).to.deep.equal(['/s/products?tag=mugs&sort=-price']);
    expect(names(element)).to.deep.equal(['Organic Cotton Tee', 'Engraved Enamel Mug']);
    expect(tiles(element).map(tile => tile.href)).to.deep.equal([
      productHref('TEE-ORG'),
      productHref('MUG-ENM-ENGRAVE'),
    ]);
    expect(root(element).querySelector('.foxy-product-showing')?.textContent?.trim()).to.equal(
      'Showing 2 of 5'
    );
  });

  it('load more appends the next page and hides the button on the last', async () => {
    stub = stubCatalog();
    const href = listHref('?tag=mugs&sort=-price');
    const element = await mount(
      `<foxy-product-collection href="${href}" product-href="/shop/{sku}" currency="USD"></foxy-product-collection>`
    );
    await until(() => names(element).length === 2);

    moreButton(element)!.click();
    await until(() => names(element).length === 4);
    // The catalog writes its links with the query in its own order.
    expect(lastRequest()).to.equal('/s/products?sort=-price&tag=mugs&cursor=2');
    expect(listed(element)).to.deep.equal([
      'TEE-ORG',
      'MUG-ENM-ENGRAVE',
      'MUG-ENM-WHT',
      'COF-HUILA-340',
    ]);
    expect(element.data!._links.next.href).to.equal(listHref('?sort=-price&tag=mugs&cursor=4'));
    expect(element.href).to.equal(href);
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
    expect(element.data!._links).to.not.have.property('next');
    expect(element.href).to.equal(href);
    expect(element.getAttribute('aria-busy')).to.equal('false');
  });

  it('tiles make no requests of their own, after load more too', async () => {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-collection href="${listHref()}" currency="USD" product-href="/shop/{sku}"></foxy-product-collection>`
    );
    await until(() => names(element).length === 2);
    moreButton(element)!.click();
    await until(() => names(element).length === 4);
    await settle();
    expect(stub.requests).to.deep.equal(['/s/products', '/s/products?cursor=2']);
    expect(tiles(element).map(tile => tile.href)).to.deep.equal(
      ['TEE-ORG', 'MUG-ENM-ENGRAVE', 'MUG-ENM-WHT', 'COF-HUILA-340'].map(productHref)
    );
    expect(
      tiles(element)[0].shadowRoot!.querySelector('.foxy-product-price')?.textContent?.trim()
    ).to.equal('$24.95');
  });

  it('answers a tile whose SKU needs encoding from its list', async () => {
    const sku = 'MUG ENM/WHT';
    stub = stubCatalog([{ ...plainMug, sku, _links: { self: { href: productHref(sku) } } }]);
    const element = await mount(
      `<foxy-product-collection href="${listHref()}"></foxy-product-collection>`
    );
    await until(() => names(element).length === 1);
    expect(tiles(element)[0].href).to.equal(`https://${FIXTURE_STORE}/s/products/MUG%20ENM%2FWHT`);
    expect(stub.requests).to.deep.equal(['/s/products']);
  });

  it("fills each tile's product-href from its pattern", async () => {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-collection href="${listHref()}" product-href="/shop/{sku}?from=grid"></foxy-product-collection>`
    );
    await until(() => names(element).length === 2);
    expect(tiles(element).map(tile => tile.getAttribute('product-href'))).to.deep.equal([
      '/shop/TEE-ORG?from=grid',
      '/shop/MUG-ENM-ENGRAVE?from=grid',
    ]);
    expect(
      tiles(element)[1].shadowRoot!.querySelector('.foxy-product-name a')?.getAttribute('href')
    ).to.equal('/shop/MUG-ENM-ENGRAVE?from=grid');
  });

  it('zoom=variants in href gives tiles their variants', async () => {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-collection href="${listHref(
        '?zoom=variants'
      )}" currency="USD" product-href="/shop/{sku}"></foxy-product-collection>`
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
      `<foxy-product-collection href="${listHref()}" show-count show-sort></foxy-product-collection>`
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
  });

  it('sorting loads page 1 of the new order', async () => {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-collection href="${listHref(
        '?tag=mugs&limit=2'
      )}" show-sort></foxy-product-collection>`
    );
    await until(() => names(element).length === 2);
    moreButton(element)!.click();
    await until(() => names(element).length === 4);

    const select = root(element).querySelector<HTMLSelectElement>('.foxy-product-sort select')!;
    select.value = 'price';
    select.dispatchEvent(new Event('change'));
    await until(() => listed(element).length === 2 && names(element).length === 2);
    expect(element.href).to.equal(listHref('?tag=mugs&limit=2&sort=price'));
    expect(lastRequest()).to.equal('/s/products?tag=mugs&limit=2&sort=price');
    expect(root(element).querySelector('.foxy-product-sort select')).to.equal(select);
    expect(select.value).to.equal('price');
  });

  it('has no count or sort control unless asked', async () => {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-collection href="${listHref()}"></foxy-product-collection>`
    );
    await until(() => names(element).length === 2);
    expect(root(element).querySelector('.foxy-product-count')).to.be.null;
    expect(root(element).querySelector('.foxy-product-sort')).to.be.null;
  });

  it('starts over when its href changes', async () => {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-collection href="${listHref()}"></foxy-product-collection>`
    );
    await until(() => names(element).length === 2);
    element.setAttribute('href', listHref('?collection=12'));
    await until(() => lastRequest() === '/s/products?collection=12');
  });

  it('a refresh starts again from page 1', async () => {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-collection href="${listHref('?tag=mugs')}"></foxy-product-collection>`
    );
    await until(() => names(element).length === 2);
    moreButton(element)!.click();
    await until(() => names(element).length === 4);

    element.refresh();
    await until(() => element.in('idle') && listed(element).length === 2);
    expect(lastRequest()).to.equal('/s/products?tag=mugs');
    await until(() => names(element).length === 2);
  });

  it("gives its tiles a refresh's products", async () => {
    stub = stubCatalog();
    const stubbed = window.fetch;
    let price = '24.95';
    window.fetch = async (input, init) => {
      if (!isListRequest(input)) return stubbed(input, init);
      const answer = await (await stubbed(input, init)).json();
      answer._embedded['fx:products'][0].definition.price = price;
      return new Response(JSON.stringify(answer));
    };
    const element = await mount(
      `<foxy-product-collection href="${listHref()}" currency="USD"></foxy-product-collection>`
    );
    const firstPrice = () =>
      tiles(element)[0]?.shadowRoot?.querySelector('.foxy-product-price')?.textContent?.trim();
    await until(() => firstPrice() === '$24.95');

    price = '21.37';
    element.refresh();
    await until(() => firstPrice() === '$21.37');
    window.fetch = stubbed;
    expect(stub.requests).to.deep.equal(['/s/products', '/s/products']);
  });

  it('sends its requests to a host that handles fetch events, the look and load more included', async () => {
    stub = stubCatalog();
    stub.look = { product_url: '/products/{sku}' };
    const answerLikeTheCatalog = window.fetch;
    const fetch = sinonStub(window, 'fetch').rejects(new TypeError('Not this way'));
    const heard: string[] = [];
    const host = document.createElement('div');
    host.addEventListener('fetch', event => {
      const { request } = event as FetchEvent;
      heard.push(`${request.method} ${request.url} ${request.headers.get('FOXY-API-VERSION')}`);
      (event as FetchEvent).respondWith(answerLikeTheCatalog(request.url));
    });
    document.body.append(host);
    try {
      // Given its href before it is on the page, as a script or a template does.
      const element = document.createElement('foxy-product-collection') as ProductCollection;
      element.setAttribute('href', listHref('?tag=mugs'));
      host.append(element);
      await until(() => names(element).length === 2);
      moreButton(element)!.click();
      await until(() => names(element).length === 4);
      const nameLink = () =>
        tiles(element)[3].shadowRoot!.querySelector('.foxy-product-name a')?.getAttribute('href');
      await until(() => nameLink() === '/products/COF-HUILA-340');
      await settle();
      expect(fetch.called).to.be.false;
      expect(Array.from(new Set(heard)).sort()).to.deep.equal([
        `GET https://${FIXTURE_STORE}/s/products/store/settings 1`,
        `GET ${listHref('?tag=mugs')} 1`,
        `GET ${listHref('?tag=mugs&cursor=2')} 1`,
      ]);
    } finally {
      fetch.restore();
      host.remove();
    }
  });

  it('shows only the list of its latest href', async () => {
    stub = stubCatalog();
    const hold = holdLists(url => url.includes('tag=mugs'));
    const element = await mount(
      `<foxy-product-collection href="${listHref('?tag=mugs')}"></foxy-product-collection>`
    );
    await until(() => hold.waiting === 1);
    element.href = listHref('?limit=3');
    await until(() => names(element).length === 3);
    hold.release();
    await settle(50);
    hold.restore();
    expect(element.href).to.equal(listHref('?limit=3'));
    expect(listed(element)).to.deep.equal(['TEE-ORG', 'MUG-ENM-ENGRAVE', 'MUG-ENM-WHT']);
    expect(names(element)).to.have.lengthOf(3);
  });

  it('drops a next page that answers after its href changed', async () => {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-collection href="${listHref('?tag=mugs')}"></foxy-product-collection>`
    );
    await until(() => names(element).length === 2);
    const hold = holdLists(url => url.includes('cursor='));
    moreButton(element)!.click();
    await until(() => hold.waiting === 1);
    element.href = listHref('?limit=3');
    await until(() => names(element).length === 3);
    hold.release();
    await settle(50);
    hold.restore();
    expect(element.href).to.equal(listHref('?limit=3'));
    expect(listed(element)).to.deep.equal(['TEE-ORG', 'MUG-ENM-ENGRAVE', 'MUG-ENM-WHT']);
  });

  it("doesn't follow a next link to another origin", async () => {
    stub = stubCatalog();
    const stubbed = window.fetch;
    window.fetch = async (input, init) => {
      if (!isListRequest(input)) return stubbed(input, init);
      const answer = await (await stubbed(input, init)).json();
      answer._links.next = { href: 'https://catalog.example.net/s/products?cursor=2' };
      return new Response(JSON.stringify(answer));
    };
    const element = await mount(
      `<foxy-product-collection href="${listHref()}"></foxy-product-collection>`
    );
    await until(() => names(element).length === 2);
    await element.updateComplete;
    window.fetch = stubbed;
    expect(moreButton(element)).to.be.null;
  });

  it('keeps what it loaded when the next page fails, and can try again', async () => {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-collection href="${listHref()}"></foxy-product-collection>`
    );
    await until(() => names(element).length === 2);
    const stubbed = window.fetch;
    window.fetch = (input, init) =>
      requestUrl(input).includes('cursor=')
        ? Promise.reject(new TypeError('Failed to fetch'))
        : stubbed(input, init);
    warn = sinonStub(console, 'warn');
    moreButton(element)!.click();
    await until(() => warn!.called);
    await element.updateComplete;
    window.fetch = stubbed;
    expect(names(element)).to.have.lengthOf(2);
    expect(status(element)).to.equal("Products couldn't load. Try again later.");

    moreButton(element)!.click();
    await until(() => names(element).length === 4);
    expect(status(element)).to.equal('');
  });

  it("says so when there's nothing to show", async () => {
    stub = stubCatalog([]);
    const element = await mount(
      `<foxy-product-collection href="${listHref()}"></foxy-product-collection>`
    );
    await until(() => status(element) === 'No products here yet.');
  });

  it("says so when the catalog can't be read and it has no content of its own", async () => {
    stub = stubCatalog();
    const stubbed = window.fetch;
    window.fetch = (input, init) =>
      isListRequest(input)
        ? Promise.reject(new TypeError('Failed to fetch'))
        : stubbed(input, init);
    warn = sinonStub(console, 'warn');
    const element = await mount(
      `<foxy-product-collection href="${listHref()}"></foxy-product-collection>`
    );
    await until(() => status(element) === "Products couldn't load. Try again later.");
    window.fetch = stubbed;
  });

  it("gives its tiles the store's product page when it has no product-href", async () => {
    stub = stubCatalog();
    stub.look = { product_url: '/products/{sku}' };
    const element = await mount(
      `<foxy-product-collection href="${listHref()}"></foxy-product-collection>`
    );
    const nameLink = () =>
      tiles(element)[0]?.shadowRoot?.querySelector('.foxy-product-name a')?.getAttribute('href');
    await until(() => nameLink() === '/products/TEE-ORG');
    expect(tiles(element)[0].hasAttribute('product-href')).to.be.false;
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
      `<foxy-product-collection href="${listHref()}"></foxy-product-collection>`
    );
    await until(() => names(plain).length > 0);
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
      `<div id="frame" style="width: 500px"><foxy-product-collection href="${listHref(
        '?limit=4'
      )}"></foxy-product-collection></div>`,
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
      `<foxy-product-collection href="${listHref()}" product-href="/shop/{sku}" quick-add="never" heading-level="4"></foxy-product-collection>`
    );
    await until(() => names(element).length === 2);
    const tile = tiles(element)[1];
    expect(tile.quickAdd).to.equal('never');
    expect(tile.shadowRoot!.querySelector('h4.foxy-product-name')).to.exist;
  });

  it('passes its tiles a label for their add buttons, and changes it after render', async () => {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-collection href="${listHref()}" product-href="/shop/{sku}" label="Add to bag"></foxy-product-collection>`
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
      `<foxy-product-collection href="${listHref()}" product-href="/shop/{sku}"></foxy-product-collection>`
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
      `<foxy-product-collection href="${listHref(
        '?tag=mugs'
      )}" list-name="Mugs" product-href="/shop/{sku}"></foxy-product-collection>`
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
    // Rendering again reports nothing new.
    element.requestUpdate();
    await element.updateComplete;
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

  it('reports the list again after a sort and a refresh, not after a move', async () => {
    stub = stubCatalog();
    stub.look = { analytics: true };
    const element = await mount(
      `<foxy-product-collection href="${listHref(
        '?collection=12'
      )}" show-sort></foxy-product-collection>`
    );
    const heard: string[] = [];
    element.addEventListener('foxy-product:view-item-list', event =>
      heard.push((event as CustomEvent).detail.item_list_id)
    );
    await until(() => heard.length === 1);
    const select = root(element).querySelector<HTMLSelectElement>('.foxy-product-sort select')!;
    select.value = 'name';
    select.dispatchEvent(new Event('change'));
    await until(() => heard.length === 2);

    element.refresh();
    await until(() => heard.length === 3);

    // The 2.0 sidecart moves the page's content: nothing is new to report.
    const parent = element.parentElement!;
    element.remove();
    parent.append(element);
    await settle();
    expect(heard).to.deep.equal(['12', '12', '12']);
    expect(stub.requests).to.have.lengthOf(3);
  });

  it('pushes nothing to Google with analytics="off", for itself or its tiles', async () => {
    stub = stubCatalog();
    stub.look = { analytics: true };
    const element = await mount(
      `<foxy-product-collection analytics="off" href="${listHref()}" product-href="/shop/{sku}"></foxy-product-collection>`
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
      `<foxy-product-collection href="${listHref()}" product-href="/shop/{sku}"></foxy-product-collection>`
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
    element.productHref = '/shop/{sku}';
    element.showCount = true;
    element.showSort = true;
    element.listName = 'Mugs';
    expect(element.getAttribute('product-href')).to.equal('/shop/{sku}');
    expect(element.hasAttribute('show-count')).to.be.true;
    expect(element.hasAttribute('show-sort')).to.be.true;
    expect(element.getAttribute('list-name')).to.equal('Mugs');
  });
});

describe("foxy-product-collection's fallback content", () => {
  it("shows the merchant's content through the slot until the first page has loaded", async () => {
    stub = stubCatalog();
    const hold = holdLists(() => true);
    const element = await mount(
      `<foxy-product-collection href="${listHref()}"><p>Loading the shop</p></foxy-product-collection>`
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

  it('keeps the fallback and warns once for a 404 and for a network failure', async () => {
    stub = stubCatalog();
    const stubbed = window.fetch;
    window.fetch = (input, init) => {
      const url = requestUrl(input);
      if (url === listHref('?collection=gone')) {
        return Promise.resolve(new Response('{"message":"Not found."}', { status: 404 }));
      }
      if (url === listHref('?collection=down')) {
        return Promise.reject(new TypeError('Failed to fetch'));
      }
      return stubbed(input, init);
    };
    warn = sinonStub(console, 'warn');
    const missing = await mount(
      `<foxy-product-collection href="${listHref(
        '?collection=gone'
      )}"><p>Not here</p></foxy-product-collection>`
    );
    const unread = await mountHtml<ProductCollection>(
      `<foxy-product-collection href="${listHref(
        '?collection=down'
      )}"><p>Back soon</p></foxy-product-collection>`,
      `foxy-product-collection[href$="down"]`
    );
    await until(() => missing.in('fail') && unread.in('fail'));
    await settle();
    window.fetch = stubbed;

    for (const [element, fallback] of [
      [missing, 'Not here'],
      [unread, 'Back soon'],
    ] as const) {
      expect(root(element).querySelector('slot')!.assignedElements()[0].textContent).to.equal(
        fallback
      );
      expect(root(element).querySelector('foxy-product-tile')).to.be.null;
    }
    const said = warn.getCalls().map(call => String(call.args[0]));
    expect(said.filter(text => text.includes(listHref('?collection=gone')))).to.have.lengthOf(1);
    expect(said.filter(text => text.includes(listHref('?collection=down')))).to.have.lengthOf(1);

    // Rendering again says nothing new.
    missing.requestUpdate();
    unread.requestUpdate();
    await missing.updateComplete;
    await unread.updateComplete;
    expect(warn.callCount).to.equal(said.length);
  });

  it("keeps the merchant's content, and asks for nothing, when it has no href", async () => {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-collection><p>No products yet</p></foxy-product-collection>`
    );
    await settle();
    expect(root(element).querySelector('slot')!.assignedElements()[0].textContent).to.equal(
      'No products yet'
    );
    expect(stub.requests).to.deep.equal([]);
  });
});

describe("foxy-product-collection's part tokens", () => {
  async function collection(): Promise<ProductCollection> {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-collection href="${listHref(
        '?tag=mugs'
      )}" currency="USD" show-sort></foxy-product-collection>`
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
