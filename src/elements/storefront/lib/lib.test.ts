import { expect } from '@open-wc/testing';
import type { Foxy2Global } from './catalog';
import { fetchProduct, fetchProducts, resolveStoreDomain } from './catalog';
import {
  engravedMug,
  FIXTURE_STORE,
  legacyParent,
  plainMug,
  stubCatalog,
  teeParent,
} from './fixtures';
import type { CatalogStub } from './fixtures';
import {
  cartFields,
  invalidModifiers,
  livePrice,
  modifierValues,
  offeredModifiers,
  quantityBounds,
} from './choices';
import {
  applyCustomCss,
  applyLook,
  DEFAULT_LOOK,
  fetchLook,
  parseLook,
  productPageHref,
} from './look';
import { themes } from './themes';
import { renderMarkdown } from './markdown';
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

describe('fetchProduct', () => {
  it('makes one request per SKU however many elements ask', async () => {
    stub = stubCatalog();
    const [a, b] = await Promise.all([
      fetchProduct(FIXTURE_STORE, 'TEE-ORG'),
      fetchProduct(FIXTURE_STORE, 'TEE-ORG'),
    ]);
    expect(a?.sku).to.equal('TEE-ORG');
    expect(b).to.equal(a);
    expect(stub.requests).to.deep.equal(['/s/products/TEE-ORG']);
  });

  it('answers null for an unknown SKU', async () => {
    stub = stubCatalog();
    expect(await fetchProduct(FIXTURE_STORE, 'NOPE-1')).to.be.null;
  });

  it('follows the next link the catalog gives', async () => {
    stub = stubCatalog();
    const first = await fetchProducts(FIXTURE_STORE, { tag: 'mugs', limit: 2 });
    expect(stub.requests[0]).to.equal('/s/products?tag=mugs&limit=2');
    expect(first.next).to.equal('/s/products?cursor=2');
    await fetchProducts(FIXTURE_STORE, {}, first.next);
    expect(stub.requests[1]).to.equal('/s/products?cursor=2');
  });

  it("asks for each parent's variants when wanted, and remembers a parent that came with them", async () => {
    stub = stubCatalog();
    const page = await fetchProducts(FIXTURE_STORE, { variants: true });
    expect(stub.requests).to.deep.equal(['/s/products?zoom=variants']);
    expect(page.products[0]._embedded?.variants).to.have.lengthOf(6);
    await fetchProduct(FIXTURE_STORE, 'TEE-ORG');
    expect(stub.requests).to.have.lengthOf(1);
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

  it("gives a variant without a currency code its parent's", async () => {
    stub = stubCatalog();
    const socks = await fetchProduct(FIXTURE_STORE, 'SOCK-WOOL');
    expect(socks?._embedded?.variants?.map(variant => variant.currency_code)).to.deep.equal([
      'USD',
      'USD',
      'USD',
    ]);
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
        text_color: '#1a2737',
        button_color: '#0057d9cc',
        button_text_color: '#FFF',
        button_radius: 999,
        button_text: ' Add to bag ',
        font: 'system',
        custom_css: 'foxy-product-form h2 { letter-spacing: 0.02em; }',
        theme: 'dark',
        product_url: 'https://shop.example.com/p?sku={sku}',
        analytics: true,
      })
    ).to.deep.equal({
      lowStockThreshold: 3,
      textColor: '#1a2737',
      buttonColor: '#0057d9cc',
      buttonTextColor: '#FFF',
      buttonRadius: 999,
      buttonText: 'Add to bag',
      font: 'system',
      customCss: 'foxy-product-form h2 { letter-spacing: 0.02em; }',
      theme: 'dark',
      productUrl: 'https://shop.example.com/p?sku={sku}',
      analytics: true,
    });

    const nothing = parseLook(null);
    expect(
      parseLook({
        low_stock_threshold: -1,
        text_color: 'red',
        button_color: 'var(--x)',
        button_text_color: '#12',
        button_radius: 1000,
        button_text: 'Add\tnow',
        font: 'toString',
        custom_css: 12,
        theme: 'cart',
        product_url: 'javascript:alert({sku})',
        analytics: 'true',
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

  it('is fetched once per store, from beside its catalog', async () => {
    stub = stubCatalog();
    stub.look = { low_stock_threshold: 2, button_text: 'Add to bag' };
    const [a, b] = await Promise.all([fetchLook(FIXTURE_STORE), fetchLook(FIXTURE_STORE)]);
    expect(a).to.equal(b);
    expect(a.buttonText).to.equal('Add to bag');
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

describe('applyLook', () => {
  const element = document.createElement('div');
  const variable = (name: string) => element.style.getPropertyValue(name);
  afterEach(() => {
    applyLook(element, FIXTURE_STORE, DEFAULT_LOOK);
    expect(element.getAttribute('style') ?? '').to.equal('');
  });

  it('sets nothing for a store with nothing saved', () => {
    applyLook(element, FIXTURE_STORE, DEFAULT_LOOK);
    expect(element.getAttribute('style') ?? '').to.equal('');
    expect(element.dataset.foxyStoreTheme).to.be.undefined;
  });

  it('maps the text colour to the header and body text colours', () => {
    applyLook(element, FIXTURE_STORE, { ...DEFAULT_LOOK, textColor: '#1a2737' });
    expect(variable('--lumo-header-text-color')).to.equal('#1a2737');
    expect(variable('--lumo-body-text-color')).to.equal('#1a2737');
  });

  it('maps a hex button colour to the primary colour, its tints and the accent text', () => {
    applyLook(element, FIXTURE_STORE, { ...DEFAULT_LOOK, buttonColor: '#C9A66B' });
    expect(variable('--lumo-primary-color')).to.equal('#C9A66B');
    expect(variable('--lumo-primary-color-50pct')).to.equal('rgba(201, 166, 107, 0.5)');
    expect(variable('--lumo-primary-color-10pct')).to.equal('rgba(201, 166, 107, 0.1)');
    expect(variable('--lumo-primary-text-color')).to.equal('#C9A66B');
  });

  it("doesn't derive tints from a colour with an alpha channel", () => {
    applyLook(element, FIXTURE_STORE, { ...DEFAULT_LOOK, buttonColor: '#C9A66B80' });
    expect(variable('--lumo-primary-color')).to.equal('#C9A66B80');
    expect(variable('--lumo-primary-color-50pct')).to.equal('');
    expect(variable('--lumo-primary-color-10pct')).to.equal('');
  });

  it('maps the button text colour, radius and font', () => {
    applyLook(element, FIXTURE_STORE, {
      ...DEFAULT_LOOK,
      buttonTextColor: '#102030',
      buttonRadius: 6,
      font: 'serif',
    });
    expect(variable('--lumo-primary-contrast-color')).to.equal('#102030');
    expect(variable('--lumo-border-radius')).to.equal('6px');
    expect(variable('--lumo-font-family')).to.contain('Georgia');
    expect(element.dataset.foxyStoreFont).to.be.undefined;
  });

  it("leaves the page's font to the stylesheet", () => {
    applyLook(element, FIXTURE_STORE, { ...DEFAULT_LOOK, font: 'inherit' });
    expect(variable('--lumo-font-family')).to.equal('');
    expect(element.dataset.foxyStoreFont).to.equal('inherit');
  });

  it('marks only a dark theme, and takes the mark back', () => {
    applyLook(element, FIXTURE_STORE, { ...DEFAULT_LOOK, theme: 'dark' });
    expect(element.dataset.foxyStoreTheme).to.equal('dark');
    applyLook(element, FIXTURE_STORE, { ...DEFAULT_LOOK, theme: 'light' });
    expect(element.dataset.foxyStoreTheme).to.be.undefined;
    applyLook(element, FIXTURE_STORE, { ...DEFAULT_LOOK, theme: 'dark' });
    applyLook(element, FIXTURE_STORE, DEFAULT_LOOK);
    expect(element.dataset.foxyStoreTheme).to.be.undefined;
  });

  it('is replaced, not added to, by the next look', () => {
    applyLook(element, FIXTURE_STORE, { ...DEFAULT_LOOK, buttonColor: '#C9A66B', buttonRadius: 4 });
    applyLook(element, FIXTURE_STORE, { ...DEFAULT_LOOK, buttonRadius: 8 });
    expect(variable('--lumo-primary-color')).to.equal('');
    expect(variable('--lumo-border-radius')).to.equal('8px');
  });

  it("is kept under the element's own look attributes", () => {
    element.setAttribute('button-color', '#0b5d3b');
    applyLook(element, FIXTURE_STORE, { ...DEFAULT_LOOK, buttonColor: '#C9A66B' });
    expect(variable('--lumo-primary-color')).to.equal('#0b5d3b');
    element.removeAttribute('button-color');
    applyLook(element, FIXTURE_STORE, { ...DEFAULT_LOOK, buttonColor: '#C9A66B' });
    expect(variable('--lumo-primary-color')).to.equal('#C9A66B');
  });

  it("puts the store's CSS in the head once, and takes it out with the look", () => {
    applyLook(element, FIXTURE_STORE, { ...DEFAULT_LOOK, customCss: 'p { color: red; }' });
    applyLook(element, FIXTURE_STORE, { ...DEFAULT_LOOK, customCss: 'p { color: red; }' });
    expect(document.head.querySelectorAll('style[data-foxy-store-css]')).to.have.length(1);
    applyCustomCss(FIXTURE_STORE, null);
    expect(document.head.querySelectorAll('style[data-foxy-store-css]')).to.have.length(0);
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
});
