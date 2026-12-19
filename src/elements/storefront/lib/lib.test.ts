import { expect } from '@open-wc/testing';
import { stub as sinonStub, useFakeTimers } from 'sinon';
import type { Foxy2Global } from './catalog';
import { fetchProducts, resolveStoreDomain, skuOfProductHref, withCurrency } from './catalog';
import {
  engravedMug,
  FIXTURE_STORE,
  legacyParent,
  plainMug,
  productHref,
  stubCatalog,
  teeParent,
} from './fixtures';
import type { CatalogStub } from './fixtures';
import { until } from './foxy2-test-utils';
import {
  cartFields,
  invalidModifiers,
  livePrice,
  modifierValues,
  offeredModifiers,
  purchasePrice,
  quantityBounds,
} from './choices';
import {
  applyFetchedLook,
  applyLook,
  DEFAULT_LOOK,
  fetchLook,
  followStoreTheme,
  parseLook,
  productPageHref,
  syncLookAttributes,
} from './look';
import { applyStoreTheme, EMPTY_STORE_THEME } from './storeTheme';
import { themes } from './themes';
import { renderMarkdown } from './markdown';
import { forgetFoxy2Session, watchFoxy2Session } from './session';
import {
  hasOptionControls,
  isOneClick,
  optionKey,
  parseChoices,
  keepOffered,
  valueStates,
  variantFor,
} from './options';
import {
  amountIn,
  formatPrice,
  priceRange,
  productName,
  productPrice,
  resolveCurrency,
} from './price';
import type { CatalogProduct } from './types';

let stub: CatalogStub | undefined;

const setFoxy2 = (value: Foxy2Global): void => {
  (window as unknown as { FC?: Foxy2Global }).FC = value;
};

afterEach(() => {
  stub?.restore();
  stub = undefined;
  document.body.innerHTML = '';
  document.head.querySelectorAll('script[data-test]').forEach(s => s.remove());
  delete (window as unknown as { FC?: unknown }).FC;
});

describe('resolveStoreDomain', () => {
  it('prefers the store attribute, without a scheme or trailing slash', () => {
    const element = document.createElement('div');
    element.setAttribute('store', 'https://shop.example.com/');
    setFoxy2({ settings: { storedomain: 'other.foxycart.com' } });
    expect(resolveStoreDomain(element)).to.equal('shop.example.com');
  });

  it('reads a bare store name, with or without a scheme, as a foxycart.com store', () => {
    const element = document.createElement('div');
    element.setAttribute('store', 'demo-goods');
    expect(resolveStoreDomain(element)).to.equal('demo-goods.foxycart.com');
    element.setAttribute('store', 'https://demo-goods/');
    expect(resolveStoreDomain(element)).to.equal('demo-goods.foxycart.com');
  });

  it("uses the domain 2.0's foxycart.js was loaded for", () => {
    setFoxy2({ settings: { storedomain: 'demo-goods.foxycart.com' } });
    expect(resolveStoreDomain(document.createElement('div'))).to.equal('demo-goods.foxycart.com');
  });

  it('reads the loader.js URL before foxycart.js has loaded', () => {
    const script = document.createElement('script');
    script.dataset.test = '';
    script.type = 'text/plain';
    script.src = 'https://cdn.foxycart.com/shop.example.com/loader.js';
    document.head.append(script);
    expect(resolveStoreDomain(document.createElement('div'))).to.equal('shop.example.com');
  });

  it('completes a loader.js URL that names the store by its subdomain', () => {
    const script = document.createElement('script');
    script.dataset.test = '';
    script.type = 'text/plain';
    script.src = 'https://cdn.foxycart.com/demo-goods/loader.js';
    document.head.append(script);
    expect(resolveStoreDomain(document.createElement('div'))).to.equal('demo-goods.foxycart.com');
  });
});

describe('watchFoxy2Session', () => {
  it('waits for the cart again for an element added after it gave up', () => {
    forgetFoxy2Session();
    const clock = useFakeTimers();
    try {
      const events: string[] = [];
      watchFoxy2Session(event => events.push(event));
      clock.tick(15_000);
      const on = sinonStub();
      setFoxy2({ client: { on }, json: { locale_info: { int_curr_symbol: 'EUR' } } });
      clock.tick(1_000);
      expect(on.called).to.equal(false);

      watchFoxy2Session(event => events.push(event));
      expect(on.callCount).to.equal(2);
      expect(events).to.deep.equal(['ready', 'ready']);
    } finally {
      clock.restore();
      forgetFoxy2Session();
    }
  });
});

describe('skuOfProductHref', () => {
  it("reads the SKU from a product's catalog URL", () => {
    expect(skuOfProductHref(productHref('TEE ORG/1'))).to.equal('TEE ORG/1');
    expect(skuOfProductHref('https://shop.example.com/s/products/MUG-ENM-WHT?zoom=x')).to.equal(
      'MUG-ENM-WHT'
    );
  });

  it("is null for any other URL, and for one that isn't a URL", () => {
    expect(skuOfProductHref('https://shop.example.com/s/products')).to.be.null;
    expect(skuOfProductHref('https://shop.example.com/s/products/store/settings')).to.be.null;
    expect(skuOfProductHref('https://shop.example.com/products/TEE-ORG')).to.be.null;
    expect(skuOfProductHref('/s/products/TEE-ORG')).to.be.null;
    expect(skuOfProductHref('https://shop.example.com/s/products/%E0%A4%A')).to.be.null;
    expect(skuOfProductHref('')).to.be.null;
  });
});

describe('fetchProducts', () => {
  it('follows the next link the catalog gives', async () => {
    stub = stubCatalog();
    const first = await fetchProducts(FIXTURE_STORE, { tag: 'mugs', limit: 2 });
    expect(stub.requests[0]).to.equal('/s/products?tag=mugs&limit=2');
    expect(first.next).to.equal('/s/products?cursor=2');
    await fetchProducts(FIXTURE_STORE, {}, first.next);
    expect(stub.requests[1]).to.equal('/s/products?cursor=2');
  });

  it("drops a next link that isn't on the store's own domain", async () => {
    const answer = (next: string) =>
      new Response(JSON.stringify({ total_items: 9, _links: { next: { href: next } } }));
    const fetch = sinonStub(window, 'fetch');
    try {
      fetch.callsFake(async () => answer('https://catalog.example.net/s/products?cursor=2'));
      expect((await fetchProducts(FIXTURE_STORE, {})).next).to.be.null;
      fetch.callsFake(async () => answer('//catalog.example.net/s/products?cursor=2'));
      expect((await fetchProducts(FIXTURE_STORE, {})).next).to.be.null;
      const own = `https://${FIXTURE_STORE}/s/products?cursor=2`;
      fetch.callsFake(async () => answer(own));
      expect((await fetchProducts(FIXTURE_STORE, {})).next).to.equal(own);
    } finally {
      fetch.restore();
    }
  });

  it("asks for each parent's variants when wanted", async () => {
    stub = stubCatalog();
    const page = await fetchProducts(FIXTURE_STORE, { variants: true });
    expect(stub.requests).to.deep.equal(['/s/products?zoom=variants']);
    expect(page.products[0]._embedded?.variants).to.have.lengthOf(6);
  });
});

describe('prices', () => {
  it("uses the currency's own amount when the product sets one", () => {
    expect(amountIn('24.95', { EUR: '22.95' }, 'EUR')).to.equal(22.95);
    expect(amountIn('24.95', { EUR: '22.95' }, 'GBP')).to.equal(24.95);
    expect(amountIn(16.4, undefined, null)).to.equal(16.4);
  });

  it("keeps a list price only when it's higher", () => {
    expect(productPrice(plainMug, null)).to.deep.equal({
      price: 16.4,
      listPrice: 18.9,
      currency: 'USD',
    });
    expect(
      productPrice({ ...plainMug, definition: { price: '9.99', list_price: '9.99' } }, null)
        .listPrice
    ).to.be.null;
  });

  it("computes a parent's range from its variants", () => {
    expect(priceRange(teeParent, null)).to.deep.equal({ min: 24.95, max: 26.95, currency: 'USD' });
    expect(priceRange(teeParent, 'EUR')).to.deep.equal({ min: 22.95, max: 24.8, currency: 'EUR' });
    expect(priceRange(plainMug, null)).to.deep.equal({ min: 16.4, max: 16.4, currency: 'USD' });
  });

  it('leaves free variants out of a range while any variant has a price', () => {
    const [adult, child, infant] = teeParent._embedded!.variants!;
    const priced = (variant: CatalogProduct, price: string) => ({
      ...variant,
      definition: { ...variant.definition, price, prices: {} },
    });
    const tickets = (...prices: string[]) => ({
      ...teeParent,
      _embedded: {
        variants: [adult, child, infant].map((variant, at) => priced(variant, prices[at])),
      },
    });
    expect(priceRange(tickets('68.00', '34.00', '0.00'), null)).to.deep.equal({
      min: 34,
      max: 68,
      currency: 'USD',
    });
    expect(priceRange(tickets('35.00', '0.00', '0'), null)).to.deep.equal({
      min: 35,
      max: 35,
      currency: 'USD',
    });
    expect(priceRange(tickets('0.00', '0.00', '0'), null)).to.deep.equal({
      min: 0,
      max: 0,
      currency: 'USD',
    });
  });

  it('says a price is in the currency the catalog gave it, whatever was asked for', () => {
    // The mug has a EUR price of its own, and none in GBP.
    expect(productPrice(plainMug, 'EUR')).to.deep.equal({
      price: 15.2,
      listPrice: null,
      currency: 'EUR',
    });
    expect(productPrice(plainMug, 'GBP')).to.deep.equal({
      price: 16.4,
      listPrice: 18.9,
      currency: 'USD',
    });
    expect(productPrice({ ...plainMug, currency_code: null }, 'GBP').currency).to.be.null;
  });

  it("never mixes currencies in a parent's range", () => {
    const [first, ...rest] = teeParent._embedded!.variants!;
    const mixed = {
      ...teeParent,
      _embedded: {
        variants: [{ ...first, definition: { ...first.definition, prices: {} } }, ...rest],
      },
    };
    // One variant has no EUR price, so the range is over the USD prices.
    expect(priceRange(mixed, 'EUR')).to.deep.equal({ min: 24.95, max: 26.95, currency: 'USD' });
  });

  it("gives a variant without a currency code its parent's, leaving the product as it was", () => {
    const socks = withCurrency(legacyParent, null);
    expect(socks._embedded?.variants?.map(variant => variant.currency_code)).to.deep.equal([
      'USD',
      'USD',
      'USD',
    ]);
    expect(legacyParent._embedded?.variants?.map(variant => variant.currency_code)).to.deep.equal([
      null,
      null,
      null,
    ]);
    expect(withCurrency({ ...legacyParent, currency_code: 'usd' }, null).currency_code).to.equal(
      'USD'
    );
    expect(withCurrency({ ...legacyParent, currency_code: '$' }, 'EUR').currency_code).to.be.null;
  });

  it('formats in the currency, or as a plain amount when none is known', () => {
    expect(formatPrice(1234.5, 'EUR', 'de-DE')).to.equal('1.234,50 €');
    expect(formatPrice(16.4, null, 'en-US')).to.equal('16.40');
    expect(formatPrice(16.4, 'USD', 'not a locale!')).to.equal('$16.40');
  });

  it('picks the currency from the page, then a cookie, then the 2.0 session', () => {
    const outer = document.createElement('div');
    const element = document.createElement('span');
    outer.append(element);
    document.body.append(outer);
    expect(resolveCurrency(element)).to.be.null;

    setFoxy2({ json: { locale_info: { int_curr_symbol: 'CAD ' } } });
    expect(resolveCurrency(element)).to.equal('CAD');

    document.cookie = 'shop_currency=gbp; path=/';
    outer.setAttribute('currency-cookie', 'shop_currency');
    expect(resolveCurrency(element)).to.equal('GBP');

    outer.setAttribute('currency', 'eur');
    expect(resolveCurrency(element)).to.equal('EUR');
    document.cookie = 'shop_currency=; max-age=0; path=/';
  });

  it('falls back to the 2.0 session when the page may not read cookies', () => {
    const element = document.createElement('span');
    element.setAttribute('currency-cookie', 'shop_currency');
    document.body.append(element);
    setFoxy2({ json: { locale_info: { int_curr_symbol: 'AUD' } } });
    // A sandboxed frame without allow-same-origin throws on any cookie read.
    Object.defineProperty(document, 'cookie', {
      configurable: true,
      get: () => {
        throw new DOMException('The document is sandboxed.', 'SecurityError');
      },
    });

    try {
      expect(resolveCurrency(element)).to.equal('AUD');
    } finally {
      delete (document as unknown as Record<string, unknown>).cookie;
    }
  });

  it("shows the name in the shopper's language when there's a translation", () => {
    expect(productName(teeParent, 'fr-FR')).to.equal('T-shirt en coton bio');
    expect(productName(teeParent, 'fr-CA')).to.equal('T-shirt en coton bio');
    expect(productName(teeParent, 'de-DE')).to.equal('Organic Cotton Tee');
  });
});

describe('options', () => {
  it('builds the option key the cart builds', () => {
    expect(optionKey({ Size: ' M ', color: 'Black' })).to.equal('color=black&size=m');
    expect(optionKey({ size: '2XL', color: 'Natural (undyed)' })).to.equal(
      'color=natural%20(undyed)&size=2xl'
    );
  });

  it('tells missing values from sold-out ones', () => {
    expect(valueStates(teeParent, 0, {})).to.deep.equal(
      new Map([
        ['Black', 'available'],
        ['Natural', 'available'],
        ['Moss', 'sold-out'],
      ])
    );
    expect(valueStates(teeParent, 1, { color: 'Black' })).to.deep.equal(
      new Map([
        ['S', 'available'],
        ['M', 'sold-out'],
        ['L', 'missing'],
        ['2XL', 'available'],
      ])
    );
    expect(valueStates(teeParent, 1, { color: 'Natural' })).to.deep.equal(
      new Map([
        ['S', 'missing'],
        ['M', 'available'],
        ['L', 'available'],
        ['2XL', 'missing'],
      ])
    );
  });

  it('drops a choice that is ruled out or sold out, and never chooses for the shopper', () => {
    expect(keepOffered(teeParent, {})).to.deep.equal({});
    expect(keepOffered(teeParent, { color: 'natural', size: 'L' })).to.deep.equal({
      color: 'Natural',
      size: 'L',
    });
    // S doesn't come in Natural; M is sold out in Black; Moss is sold out altogether.
    expect(keepOffered(teeParent, { color: 'Natural', size: 'S' })).to.deep.equal({
      color: 'Natural',
    });
    expect(keepOffered(teeParent, { color: 'Black', size: 'M' })).to.deep.equal({ color: 'Black' });
    expect(keepOffered(teeParent, { color: 'Moss', size: 'S' })).to.deep.equal({ size: 'S' });
  });

  it('finds the variant for a full set of choices, case-insensitively', () => {
    expect(variantFor(teeParent, { color: 'black', size: '2xl' })?.sku).to.equal('TEE-ORG-BLK-2XL');
    expect(variantFor(teeParent, { color: 'Black' })).to.be.undefined;
    expect(variantFor(teeParent, { color: 'Natural', size: 'S' })).to.be.undefined;
  });

  it('parses preselected values', () => {
    expect(parseChoices('color=Natural&size=L')).to.deep.equal({ color: 'Natural', size: 'L' });
    expect(parseChoices(null)).to.deep.equal({});
  });

  it('offers option controls only when the variants carry option values', () => {
    expect(hasOptionControls(teeParent)).to.equal(true);
    expect(hasOptionControls(legacyParent)).to.equal(false);
  });

  it('knows what one click can buy', () => {
    expect(isOneClick(plainMug)).to.equal(true);
    expect(isOneClick(teeParent._embedded!.variants![0])).to.equal(true);
    expect(isOneClick(teeParent)).to.equal(false);
    expect(isOneClick(engravedMug)).to.equal(false);
    expect(isOneClick({ ...teeParent, variant_count: 0, _embedded: undefined })).to.equal(true);
  });
});

describe('choices', () => {
  const state = {
    choices: { color: 'Black', size: '2XL' },
    variantSku: null,
    modifiers: { gift_wrap: 'Yes' },
    quantity: 1,
  };
  const naturalLarge = { ...state, choices: { color: 'Natural', size: 'L' } };
  const names = (modifiers: Array<{ name: string }>) => modifiers.map(({ name }) => name);

  it("offers the parent's modifiers until a variant is chosen, then the variant's", () => {
    expect(
      names(offeredModifiers(teeParent, { ...state, choices: { color: 'Natural' } }))
    ).to.deep.equal(['gift_wrap']);
    expect(names(offeredModifiers(teeParent, state))).to.deep.equal(['gift_wrap']);
    expect(names(offeredModifiers(teeParent, naturalLarge))).to.deep.equal(['monogram']);
  });

  it("never sends a modifier the chosen variant doesn't declare", () => {
    expect(
      cartFields(teeParent, { ...naturalLarge, modifiers: { gift_wrap: 'Yes', monogram: 'JF' } })
    ).to.deep.equal([
      ['sku', 'TEE-ORG'],
      ['color', 'Natural'],
      ['size', 'L'],
      ['monogram', 'JF'],
    ]);
  });

  it('starts an optional choice on its first value, a required one empty, and keeps what was entered', () => {
    const modifiers = engravedMug.definition.modifiers!;
    expect(modifierValues(modifiers)).to.deep.equal({ gift_wrap: 'No' });
    expect(
      modifierValues(modifiers, { gift_wrap: 'Yes', engraving: 'Joey', monogram: 'JF' })
    ).to.deep.equal({
      engraving: 'Joey',
      gift_wrap: 'Yes',
    });
    expect(modifierValues([{ ...modifiers[1], required: true }])).to.deep.equal({});
  });

  it("drops a choice the new list doesn't declare, as a variant with other values under that name", () => {
    const giftWrap = engravedMug.definition.modifiers!.find(({ name }) => name === 'gift_wrap')!;
    const boxed = { ...giftWrap, values: [{ value: 'Kraft box' }, { value: 'Velvet pouch' }] };
    expect(modifierValues([boxed], { gift_wrap: 'Yes' })).to.deep.equal({ gift_wrap: 'Kraft box' });
    expect(modifierValues([{ ...boxed, required: true }], { gift_wrap: 'Yes' })).to.deep.equal({});
    expect(modifierValues([boxed], { gift_wrap: 'velvet pouch' })).to.deep.equal({
      gift_wrap: 'Velvet pouch',
    });
  });

  it("adds modifier amounts in the shopper's currency", () => {
    expect(livePrice(teeParent, state, null)).to.deep.equal({
      price: 31.45,
      listPrice: null,
      currency: 'USD',
    });
    expect(livePrice(teeParent, state, 'EUR')).to.deep.equal({
      price: 29,
      listPrice: null,
      currency: 'EUR',
    });
    expect(livePrice(teeParent, { ...state, choices: { color: 'Black' } }, null)).to.be.null;
  });

  it("prices in the catalog's currency a product whose modifier has no amount in the shopper's", () => {
    // Natural L's monogram costs 5.00 in the catalog's currency only, though the variant has a EUR price.
    const monogrammed = { ...naturalLarge, modifiers: { monogram: 'JF' } };
    expect(livePrice(teeParent, monogrammed, 'EUR')).to.deep.equal({
      price: 29.95,
      listPrice: null,
      currency: 'USD',
    });
    expect(livePrice(teeParent, { ...naturalLarge, modifiers: {} }, 'EUR')?.currency).to.equal(
      'USD'
    );
    const naturalLargeVariant = teeParent._embedded!.variants!.find(
      ({ sku }) => sku === 'TEE-ORG-NAT-L'
    )!;
    expect(purchasePrice(naturalLargeVariant, 'EUR')).to.deep.equal({
      price: 24.95,
      listPrice: null,
      currency: 'USD',
    });
    const blackSmallVariant = teeParent._embedded!.variants![0];
    expect(purchasePrice(blackSmallVariant, 'EUR').currency).to.equal('EUR');
  });

  it('leaves out empty modifiers and a quantity of one', () => {
    expect(
      cartFields(engravedMug, { ...state, modifiers: { engraving: '  ', gift_wrap: 'Yes' } })
    ).to.deep.equal([
      ['sku', 'MUG-ENM-ENGRAVE'],
      ['gift_wrap', 'Yes'],
    ]);
  });

  it('checks what the cart would refuse', () => {
    expect(invalidModifiers(engravedMug, { ...state, modifiers: {} })).to.deep.equal(
      new Map([['engraving', 'required']])
    );
    expect(
      invalidModifiers(engravedMug, {
        ...state,
        modifiers: { engraving: 'A name longer than twenty' },
      })
    ).to.deep.equal(new Map([['engraving', 'too-long']]));
  });

  it("bounds the quantity by the product's limits and its stock", () => {
    expect(quantityBounds(plainMug)).to.deep.equal({ min: 1, max: 3 });
    expect(quantityBounds(engravedMug)).to.deep.equal({ min: 1, max: Infinity });
    expect(
      quantityBounds({
        ...plainMug,
        stock_level: 40,
        definition: { quantity_min: 2, quantity_max: 12 },
      })
    ).to.deep.equal({ min: 2, max: 12 });
  });
});

describe("the store's look", () => {
  it('keeps only values of the shape the contract allows', () => {
    expect(
      parseLook({
        low_stock_threshold: 3,
        product_url: 'https://shop.example.com/p?sku={sku}',
        analytics: true,
        theme: {
          tokens: { 'primary-color': '#0057d9', 'border-radius': '6px' },
          custom_css: 'foxy-product-form h2 { letter-spacing: 0.02em; }',
        },
      })
    ).to.deep.equal({
      lowStockThreshold: 3,
      productUrl: 'https://shop.example.com/p?sku={sku}',
      analytics: true,
      theme: {
        tokens: { 'primary-color': '#0057d9', 'border-radius': '6px' },
        customCss: 'foxy-product-form h2 { letter-spacing: 0.02em; }',
      },
    });

    const nothing = parseLook(null);
    expect(nothing.theme).to.deep.equal(EMPTY_STORE_THEME);
    expect(
      parseLook({
        low_stock_threshold: -1,
        product_url: 'javascript:alert({sku})',
        analytics: 'true',
        theme: 'dark',
      })
    ).to.deep.equal(nothing);
    for (const product_url of [
      '//evil.example/{sku}',
      '/products/all',
      '/products/{slug}',
      '/p/{sku}"onclick',
      '/p/ {sku}',
    ]) {
      expect(parseLook({ product_url }).productUrl).to.be.null;
    }
    expect(parseLook({ product_url: '/products/{sku}' }).productUrl).to.equal('/products/{sku}');
    expect(nothing.lowStockThreshold).to.equal(5);
  });

  it('ignores the fields of the old look', () => {
    expect(
      parseLook({
        text_color: '#1a2737',
        button_color: '#0057d9',
        button_text: 'Add to bag',
        font: 'serif',
        custom_css: 'p { color: red; }',
      })
    ).to.deep.equal(DEFAULT_LOOK);
  });

  it("drops a token that would leave its declaration and keeps the theme's other tokens", () => {
    const { theme } = parseLook({
      theme: {
        tokens: { 'primary-color': 'red; } body { display: none', 'border-radius': '6px' },
        custom_css: '</style><script>1</script>',
      },
    });
    expect(theme).to.deep.equal({ tokens: { 'border-radius': '6px' }, customCss: null });
  });

  it('is fetched once per store, from beside its catalog', async () => {
    stub = stubCatalog();
    stub.look = { low_stock_threshold: 2 };
    const element = document.createElement('div');
    const [a, b] = await Promise.all([
      fetchLook(FIXTURE_STORE, element),
      fetchLook(FIXTURE_STORE, document.createElement('div')),
    ]);
    expect(a).to.equal(b);
    expect(a.lowStockThreshold).to.equal(2);
  });
});

describe('themes', () => {
  const core = [
    '--lumo-base-color',
    '--lumo-header-text-color',
    '--lumo-body-text-color',
    '--lumo-secondary-text-color',
    '--lumo-tertiary-text-color',
    '--lumo-disabled-text-color',
    '--lumo-primary-color',
    '--lumo-primary-color-50pct',
    '--lumo-primary-color-10pct',
    '--lumo-primary-contrast-color',
    '--lumo-primary-text-color',
    '--lumo-contrast-5pct',
    '--lumo-contrast-10pct',
    '--lumo-contrast-20pct',
    '--lumo-error-text-color',
    '--lumo-success-text-color',
    '--lumo-border-radius-s',
    '--lumo-border-radius',
    '--lumo-border-radius-l',
    '--lumo-font-family',
    '--lumo-size-m',
    '--lumo-space-m',
  ];
  const parts = [
    '--lumo-button-border',
    '--lumo-button-font-family',
    '--lumo-button-font-weight',
    '--lumo-button-letter-spacing',
    '--lumo-button-text-transform',
    '--lumo-button-size',
    '--lumo-button-disabled-background',
    '--lumo-button-disabled-opacity',
    '--lumo-card-background',
    '--lumo-card-border',
    '--lumo-card-border-radius',
    '--lumo-card-box-shadow',
    '--lumo-card-padding',
    '--lumo-card-accent-bar',
    '--lumo-field-background',
    '--lumo-field-border-color',
    '--lumo-field-border-radius',
    '--lumo-field-chevron-color',
    '--lumo-text-field-size',
    '--lumo-option-border-color',
    '--lumo-option-selected-color',
    '--lumo-option-selected-text-color',
    '--lumo-panel-background',
    '--lumo-panel-header-background',
    '--lumo-panel-divider-color',
    '--lumo-description-text-color',
    '--lumo-price-text-color',
    '--lumo-list-price-text-color',
    '--lumo-backdrop-background',
    '--lumo-backdrop-padding',
    '--lumo-backdrop-border-radius',
  ];

  it('are light and dark, each with a value for every editable token (22 core, 31 parts) and nothing else', () => {
    expect(core).to.have.lengthOf(22);
    expect(parts).to.have.lengthOf(31);
    expect(Object.keys(themes)).to.deep.equal(['light', 'dark']);
    for (const theme of Object.values(themes)) {
      expect(Object.keys(theme).sort()).to.deep.equal([...core, ...parts].sort());
      Object.values(theme).forEach(value => expect(value).to.be.a('string').and.not.be.empty);
    }
    expect(themes.light['--lumo-base-color']).to.equal('#FFF');
    expect(themes.dark['--lumo-base-color']).to.equal('hsl(214, 35%, 21%)');
    expect(themes.dark['--lumo-primary-text-color']).to.equal('hsl(214, 100%, 70%)');
  });

  it('write the defaults of parts as references to core tokens, or as fixed values', () => {
    expect(themes.light['--lumo-card-background']).to.equal('var(--lumo-base-color)');
    expect(themes.light['--lumo-card-border']).to.equal('1px solid var(--lumo-contrast-10pct)');
    expect(themes.light['--lumo-card-box-shadow']).to.equal('none');
    expect(themes.light['--lumo-button-font-weight']).to.equal('500');
    expect(themes.light['--lumo-backdrop-background']).to.equal('transparent');
  });

  it('differ only in core tokens: parts follow them', () => {
    const differing = Object.keys(themes.light).filter(
      name =>
        themes.light[name as keyof typeof themes.light] !==
        themes.dark[name as keyof typeof themes.dark]
    );
    expect(differing.length).to.be.greaterThan(0);
    differing.forEach(name => expect(core, name).to.include(name));
    parts.forEach(name =>
      expect(themes.dark[name as keyof typeof themes.dark], name).to.equal(
        themes.light[name as keyof typeof themes.light]
      )
    );
  });
});

describe("an element's look attributes", () => {
  const element = document.createElement('div');
  const variable = (name: string) => element.style.getPropertyValue(name);
  afterEach(() => {
    ['button-color', 'button-radius', 'font'].forEach(name => element.removeAttribute(name));
    syncLookAttributes(element);
  });

  it('derives the tints of a 6-digit hex button colour, and none for one with alpha', () => {
    element.setAttribute('button-color', '#C9A66B');
    syncLookAttributes(element);
    expect(variable('--lumo-primary-color')).to.equal('#C9A66B');
    expect(variable('--lumo-primary-color-50pct')).to.equal('rgba(201, 166, 107, 0.5)');
    expect(variable('--lumo-primary-color-10pct')).to.equal('rgba(201, 166, 107, 0.1)');

    element.setAttribute('button-color', '#C9A66B80');
    syncLookAttributes(element);
    expect(variable('--lumo-primary-color')).to.equal('#C9A66B80');
    expect(variable('--lumo-primary-color-50pct')).to.equal('');
    expect(variable('--lumo-primary-color-10pct')).to.equal('');
  });

  it('caps button-radius as the store theme caps its border radius', () => {
    element.setAttribute('button-radius', '999');
    syncLookAttributes(element);
    expect(variable('--lumo-border-radius')).to.equal(
      'min(999px, calc(var(--lumo-size-l, 2.75rem) / 2))'
    );
  });

  it('leaves font="inherit" to the stylesheet\'s rule, not a variable', () => {
    element.setAttribute('font', 'inherit');
    syncLookAttributes(element);
    expect(variable('--lumo-font-family')).to.equal('');
  });
});

describe('the store theme in the head', () => {
  const styles = () => document.head.querySelectorAll('style[data-foxy-store-theme]');
  const theme = { tokens: { 'primary-color': '#C9A66B' }, customCss: 'p { color: red; }' };
  afterEach(() => applyStoreTheme(FIXTURE_STORE, EMPTY_STORE_THEME));

  it('is applied by an element that has store-theme, once however often', () => {
    const element = document.createElement('div');
    element.setAttribute('store-theme', '');
    applyLook(element, FIXTURE_STORE, { ...DEFAULT_LOOK, theme });
    applyLook(element, FIXTURE_STORE, { ...DEFAULT_LOOK, theme });
    expect(styles()).to.have.length(1);
    expect(styles()[0].textContent).to.contain('--lumo-primary-color: #C9A66B');
  });

  it('is not applied by an element without store-theme', () => {
    applyLook(document.createElement('div'), FIXTURE_STORE, { ...DEFAULT_LOOK, theme });
    expect(styles()).to.have.length(0);
  });

  it('sets no variable on the element itself', () => {
    const element = document.createElement('div');
    element.setAttribute('store-theme', '');
    applyLook(element, FIXTURE_STORE, { ...DEFAULT_LOOK, theme });
    expect(element.getAttribute('style') ?? '').to.equal('');
  });

  it('is followed from the shared request and from settings the page gives', async () => {
    stub = stubCatalog();
    stub.look = { theme: { tokens: { 'primary-color': '#0057d9' } } };
    const element = document.createElement('div');
    document.body.append(element);
    const stop = followStoreTheme(element, FIXTURE_STORE);
    await until(() => styles().length === 1);
    expect(styles()[0].textContent).to.contain('#0057d9');

    window.dispatchEvent(
      new CustomEvent('foxy-product-settings', {
        detail: {
          store: `https://${FIXTURE_STORE}/`,
          settings: { theme: { tokens: { 'primary-color': '#0b5d3b' }, custom_css: null } },
        },
      })
    );
    expect(styles()[0].textContent).to.contain('#0b5d3b');

    stop();
    window.dispatchEvent(
      new CustomEvent('foxy-product-settings', {
        detail: {
          store: FIXTURE_STORE,
          settings: { theme: { tokens: { 'primary-color': 'red' } } },
        },
      })
    );
    expect(styles()[0].textContent).to.contain('#0b5d3b');
  });

  describe('when the settings request fails', () => {
    const settle = () => new Promise(resolve => setTimeout(resolve, 20));
    const failWith = (respond: () => Promise<Response>) => {
      stub = stubCatalog();
      const realFetch = window.fetch;
      window.fetch = (input, init) =>
        String(input instanceof Request ? input.url : input).endsWith('/s/products/store/settings')
          ? respond()
          : realFetch(input, init);
    };

    const failures: [string, () => Promise<Response>][] = [
      ['is blocked', () => Promise.reject(new TypeError('Failed to fetch'))],
      ['answers 500', () => Promise.resolve(new Response('{}', { status: 500 }))],
    ];

    for (const [name, respond] of failures) {
      it(`keeps the style another element wrote when it ${name}`, async () => {
        const warn = sinonStub(console, 'warn');
        try {
          failWith(respond);
          applyStoreTheme(FIXTURE_STORE, theme);
          const element = document.createElement('div');
          element.setAttribute('store-theme', '');
          document.body.append(element);

          const stop = followStoreTheme(element, FIXTURE_STORE);
          applyFetchedLook(element, FIXTURE_STORE);
          await settle();

          expect(styles().length).to.equal(1);
          expect(styles()[0]?.textContent ?? '').to.contain('--lumo-primary-color: #C9A66B');
          stop();
          element.remove();
        } finally {
          warn.restore();
        }
      });
    }

    it('still gives the element the default look', async () => {
      const warn = sinonStub(console, 'warn');
      try {
        failWith(() => Promise.resolve(new Response('{}', { status: 500 })));
        const look = await fetchLook(FIXTURE_STORE, document.createElement('div'));
        expect(look.theme === null).to.equal(true);
        expect(look.lowStockThreshold).to.equal(DEFAULT_LOOK.lowStockThreshold);
      } finally {
        warn.restore();
      }
    });
  });
});

describe("a product's page", () => {
  it('fills in the SKU', () => {
    expect(productPageHref('/p?sku={sku}', { sku: 'TEE ORG' })).to.equal('/p?sku=TEE%20ORG');
    expect(productPageHref(' ', { sku: 'TEE-ORG' })).to.be.null;
  });
});

describe('renderMarkdown', () => {
  const html = (source: string) => {
    const holder = document.createElement('div');
    holder.append(renderMarkdown(source));
    return holder.innerHTML;
  };

  it('renders the Markdown a description uses', () => {
    expect(html('A **bold** and *soft* `code`.\n\n# Fit\n\n1. One\n2. Two')).to.equal(
      '<p>A <strong>bold</strong> and <em>soft</em> <code>code</code>.</p><h2>Fit</h2><ol><li>One</li><li>Two</li></ol>'
    );
  });

  it("drops raw HTML and any link that isn't https", () => {
    expect(
      html(
        '<b onclick="x()">Hi</b> [a](http://x.example) [b](https://x.example/p) [c](javascript:alert(1))'
      )
    ).to.equal('<p>Hi a <a href="https://x.example/p" rel="noopener nofollow">b</a> c</p>');
    expect(html('1 < 2 and <script>alert(1)</script>')).to.equal('<p>1 &lt; 2 and alert(1)</p>');
    expect(html('Line<br/>break<br />here <img src=x onerror=alert(1)>')).to.equal(
      '<p>Linebreakhere</p>'
    );
  });

  it('keeps text that only looks like the start of a tag', () => {
    expect(html('Fits sizes <M or >L, and <XL on request.')).to.equal(
      '<p>Fits sizes &lt;M or &gt;L, and &lt;XL on request.</p>'
    );
  });

  // Old Mac line ends and pasted text: neither splits a line, and `.` stops at both.
  it('reads a heading with a lone carriage return or a line separator in it', () => {
    expect(html('# Care\rWash cold')).to.equal('<h2>Care\rWash cold</h2>');
    expect(html('## Fit\u2028Runs small\nTrue to size.')).to.equal(
      '<h2>Fit\u2028Runs small</h2><p>True to size.</p>'
    );
  });
});
