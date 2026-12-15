import { expect } from '@open-wc/testing';
import { stub as sinonStub } from 'sinon';
import type { SinonStub } from 'sinon';
import {
  clearFoxy2,
  computedColor,
  expectTokens,
  listenLikeFoxy2,
  mountHtml,
  recordSubmits,
  setFoxy2,
  settle,
  unmount,
  until,
} from '../lib/foxy2-test-utils';
import { engravedMug, FIXTURE_STORE, plainMug, stubCatalog, teeParent } from '../lib/fixtures';
import type { CatalogStub } from '../lib/fixtures';
import { themes } from '../lib/themes';
import type { CatalogProduct } from '../lib/types';
import type { ProductLink } from './ProductLink';
import './index';

let stub: CatalogStub | undefined;
let warn: SinonStub | undefined;

const mount = (markup: string) => mountHtml<ProductLink>(markup, 'foxy-product-link');

const link = (element: HTMLElement) =>
  element.shadowRoot!.querySelector<HTMLAnchorElement>(
    'a.foxy-product-button, a.foxy-product-text-link'
  );

const quietly = () => {
  warn = sinonStub(console, 'warn');
  return warn;
};

afterEach(() => {
  stub?.restore();
  stub = undefined;
  warn?.restore();
  warn = undefined;
  unmount();
  clearFoxy2();
  delete window.dataLayer;
  delete window.gtag;
});

describe('foxy-product-link', () => {
  it('renders a cart link by SKU in its shadow root, before the catalog answers', async () => {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-link store="${FIXTURE_STORE}" sku="MUG-ENM-WHT"></foxy-product-link>`
    );
    expect(element.shadowRoot).to.exist;
    expect(link(element)?.href).to.equal(`https://${FIXTURE_STORE}/cart?sku=MUG-ENM-WHT`);
    expect(link(element)?.rel).to.equal('nofollow');
    expect(link(element)?.textContent?.trim()).to.equal('Add to cart');
    expect(link(element)?.getAttribute('part')).to.equal('link');
  });

  it('shows the price after its text once the catalog answers, unless told not to', async () => {
    stub = stubCatalog();
    quietly();
    const unknown = await mount(
      `<foxy-product-link store="${FIXTURE_STORE}" sku="COF-HUILA-340x" currency="USD"></foxy-product-link>`
    );
    const known = await mount(
      `<foxy-product-link store="${FIXTURE_STORE}" sku="MUG-ENM-WHT" currency="USD"></foxy-product-link>`
    );
    await settle();
    expect(link(known)?.textContent).to.equal('Add to cart · $16.40 $18.90');
    // An unknown SKU keeps the plain link, without a price.
    expect(link(unknown)?.textContent).to.equal('Add to cart');

    known.setAttribute('show-price', 'false');
    await known.updateComplete;
    expect(link(known)?.textContent).to.equal('Add to cart');
    known.removeAttribute('show-price');
    known.setAttribute('label', 'Get the mug');
    await known.updateComplete;
    expect(link(known)?.textContent).to.equal('Get the mug');
  });

  it('can be a plain text link', async () => {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-link store="${FIXTURE_STORE}" sku="MUG-ENM-WHT" appearance="text" label="Add a mug" show-price currency="USD"></foxy-product-link>`
    );
    await settle();
    expect(link(element)?.classList.contains('foxy-product-text-link')).to.be.true;
    expect(link(element)?.textContent).to.equal('Add a mug · $16.40 $18.90');
    expect(getComputedStyle(link(element)!).backgroundColor).to.equal('rgba(0, 0, 0, 0)');
  });

  it('leaves the price out of a button too narrow for it, keeping the label on one line', async () => {
    stub = stubCatalog();
    const element = await mount(
      `<div id="frame" style="width: 420px"><foxy-product-link store="${FIXTURE_STORE}" sku="MUG-ENM-WHT" currency="USD" theme="bookshop"></foxy-product-link></div>`
    );
    await settle();
    const frame = document.getElementById('frame')!;
    const root = element.shadowRoot!;
    const box = (selector: string) => root.querySelector(selector)!.getBoundingClientRect();
    const lineHeight = () =>
      parseFloat(getComputedStyle(root.querySelector('.foxy-product-label')!).lineHeight);
    const priceShown = () =>
      box('.foxy-product-button-price').top < box('.foxy-product-button-text').bottom;

    expect(priceShown()).to.be.true;
    expect(box('.foxy-product-button-price').top).to.equal(box('.foxy-product-label').top);

    frame.style.width = '200px';
    expect(priceShown()).to.be.false;
    expect(box('.foxy-product-label').height).to.be.at.most(lineHeight());
    expect(box('.foxy-product-button').width).to.be.at.most(200);
    // Still in the link's text, for screen readers.
    expect(link(element)?.textContent).to.equal('Add to cart · $16.40 $18.90');

    // Too narrow for the label alone, it wraps rather than being cut off.
    frame.style.width = '100px';
    expect(box('.foxy-product-label').height).to.be.greaterThan(lineHeight());
    expect(box('.foxy-product-button-text').height).to.equal(box('.foxy-product-label').height);

    frame.style.width = '420px';
    expect(priceShown()).to.be.true;
  });

  it('adds a quantity and goes to checkout when asked', async () => {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-link store="${FIXTURE_STORE}" sku="TEE-ORG-BLK-S" quantity="3" checkout label="Buy now"></foxy-product-link>`
    );
    expect(link(element)?.href).to.equal(
      `https://${FIXTURE_STORE}/cart?sku=TEE-ORG-BLK-S&quantity=3&cart=checkout`
    );
    expect(link(element)?.textContent).to.equal('Buy now');
  });

  it('shows what its quantity costs, as the cart will charge it', async () => {
    stub = stubCatalog();
    // 3 × $16.40 is $49.20; 3 × $18.90, the list price, is $56.70.
    const element = await mount(
      `<foxy-product-link store="${FIXTURE_STORE}" sku="MUG-ENM-WHT" quantity="3" currency="USD"></foxy-product-link>`
    );
    await settle();
    expect(link(element)?.textContent).to.equal('Add to cart · $49.20 $56.70');

    element.setAttribute('sku', 'MUG-ENM-ENGRAVE');
    element.setAttribute('value', 'engraving=Jo');
    element.setAttribute('quantity', '2');
    await settle();
    expect(link(element)?.href).to.contain('quantity=2');
    expect(link(element)?.textContent).to.equal('Add to cart · $55.00 $60.00');
  });

  it("rounds what its quantity costs to the currency's own decimals", async () => {
    const dinars = {
      ...plainMug.definition,
      price: '1.235',
      list_price: undefined,
      prices: undefined,
    };
    stub = stubCatalog([{ ...plainMug, currency_code: 'KWD', definition: dinars }]);
    const element = await mount(
      `<foxy-product-link store="${FIXTURE_STORE}" sku="MUG-ENM-WHT" quantity="3" lang="en-US"></foxy-product-link>`
    );
    await settle();
    // 3 × 1.235 is 3.705; rounded to cents first, it would read 3.710.
    const total = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'KWD' }).format(
      3.705
    );
    expect(link(element)?.textContent).to.equal(`Add to cart · ${total}`);
  });

  it('shows the price, struck-through list price and currency amount', async () => {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-link store="${FIXTURE_STORE}" sku="MUG-ENM-WHT" show-price currency="EUR" lang="en-US"></foxy-product-link>`
    );
    await settle();
    const root = element.shadowRoot!;
    // EUR has its own price but no list price there, so only the price shows.
    expect(root.querySelector('.foxy-product-price')?.textContent).to.equal('€15.20');
    expect(link(element)?.textContent).to.equal('Add to cart · €15.20');

    element.removeAttribute('currency');
    await element.updateComplete;
    expect(root.querySelector('.foxy-product-price')?.textContent).to.equal('$16.40 $18.90');
    expect(root.querySelector('s')?.getAttribute('aria-label')).to.equal('Was $18.90');
    expect(root.querySelector('s')?.getAttribute('part')).to.equal('list-price');
    expect(root.querySelector('.foxy-product-price')?.getAttribute('part')).to.equal('price');
  });

  it('shows the price in the currency the catalog says it is in, not the one the page wants', async () => {
    stub = stubCatalog();
    // The mug has no GBP price, and the catalog says its price is in USD.
    const element = await mount(
      `<foxy-product-link store="${FIXTURE_STORE}" sku="MUG-ENM-WHT" currency="GBP"></foxy-product-link>`
    );
    await settle();
    expect(stub.requests).to.deep.equal(['/s/products/MUG-ENM-WHT']);
    expect(link(element)?.textContent).to.equal('Add to cart · $16.40 $18.90');
  });

  it("shows a plain amount when the catalog doesn't say which currency the price is in", async () => {
    stub = stubCatalog([{ ...plainMug, currency_code: undefined }]);
    const element = await mount(
      `<foxy-product-link store="${FIXTURE_STORE}" sku="MUG-ENM-WHT" currency="GBP"></foxy-product-link>`
    );
    await settle();
    expect(link(element)?.textContent).to.equal('Add to cart · 16.40 18.90');
  });

  it('is sold out without an href, so nothing can add it', async () => {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-link store="${FIXTURE_STORE}" sku="COF-HUILA-340"></foxy-product-link>`
    );
    await settle();
    expect(link(element)?.hasAttribute('href')).to.be.false;
    expect(link(element)?.getAttribute('aria-disabled')).to.equal('true');
    expect(link(element)?.textContent).to.equal('Sold out');
  });

  describe('a product it cannot add in one click', () => {
    it("shows the merchant's fallback for a parent's SKU, and the console says to name a variant", async () => {
      stub = stubCatalog();
      const warning = quietly();
      const element = await mount(
        `<foxy-product-link store="${FIXTURE_STORE}" sku="TEE-ORG"><a href="/tee">See the tee</a></foxy-product-link>`
      );
      await settle();
      const slot = element.shadowRoot!.querySelector('slot')!;
      expect(slot.assignedElements()).to.have.lengthOf(1);
      expect(slot.assignedElements()[0].outerHTML).to.equal('<a href="/tee">See the tee</a>');
      expect(element.shadowRoot!.querySelector('a[href*="/cart"]')).to.be.null;
      expect(warning.calledWithMatch("Point the link at one variant's SKU (such as TEE-ORG-BLK-S)"))
        .to.be.true;
    });

    it('treats a required modifier like a parent', async () => {
      stub = stubCatalog();
      quietly();
      const element = await mount(
        `<foxy-product-link store="${FIXTURE_STORE}" sku="MUG-ENM-ENGRAVE"><a href="/mug">See the mug</a></foxy-product-link>`
      );
      await settle();
      expect(link(element)).to.be.null;
      expect(element.shadowRoot!.querySelector('slot')!.assignedElements()[0].textContent).to.equal(
        'See the mug'
      );
    });

    it("says what to choose, without going anywhere, for a parent's SKU when the merchant wrote nothing inside it", async () => {
      stub = stubCatalog();
      quietly();
      const element = await mount(
        `<foxy-product-link store="${FIXTURE_STORE}" sku="TEE-ORG">
    </foxy-product-link>`
      );
      await settle();
      expect(link(element)?.textContent).to.equal('Choose colour and size');
      expect(link(element)?.hasAttribute('href')).to.be.false;
      expect(link(element)?.getAttribute('aria-disabled')).to.equal('true');
      expect(link(element)!.getBoundingClientRect().height).to.be.greaterThan(32);
    });

    it("sends a parent's SKU to the product's page when the store says where that is", async () => {
      stub = stubCatalog();
      stub.look = { product_url: '/products/{sku}' };
      quietly();
      const element = await mount(
        `<foxy-product-link store="${FIXTURE_STORE}" sku="TEE-ORG"></foxy-product-link>`
      );
      await settle();
      expect(link(element)?.getAttribute('href')).to.equal('/products/TEE-ORG');
      expect(link(element)?.textContent).to.equal('Choose colour and size');
      expect(link(element)?.hasAttribute('aria-disabled')).to.be.false;
    });
  });

  describe('a variant with a required modifier', () => {
    // A variant's definition carries its parent's options, which its own
    // option values have already chosen; only the gift box is left.
    const [blackSmall] = teeParent._embedded!.variants!;
    const boxed: CatalogProduct = {
      ...blackSmall,
      definition: {
        ...blackSmall.definition,
        modifiers: [
          {
            name: 'gift_box',
            label: 'Gift box',
            type: 'select',
            required: true,
            values: [{ value: 'Kraft' }, { value: 'Black linen', price_mod: '3.75' }],
          },
        ],
      },
    };
    const mountBoxed = async (attributes = '') => {
      stub = stubCatalog([boxed, engravedMug]);
      quietly();
      const element = await mount(
        `<foxy-product-link store="${FIXTURE_STORE}" sku="TEE-ORG-BLK-S" currency="USD" ${attributes}></foxy-product-link>`
      );
      await settle();
      return element;
    };

    it("asks only for what is missing, and goes to the product's page when the store says where that is", async () => {
      stub = stubCatalog([boxed]);
      stub.look = { product_url: '/products/{sku}' };
      quietly();
      const element = await mount(
        `<foxy-product-link store="${FIXTURE_STORE}" sku="TEE-ORG-BLK-S"></foxy-product-link>`
      );
      await settle();
      expect(link(element)?.textContent).to.equal('Choose a gift box');
      expect(link(element)?.getAttribute('href')).to.equal('/products/TEE-ORG-BLK-S');
    });

    it('adds in one click with the modifier preset by value, priced with it', async () => {
      const element = await mountBoxed(`value="gift_box=black linen"`);
      expect(link(element)?.href).to.equal(
        `https://${FIXTURE_STORE}/cart?sku=TEE-ORG-BLK-S&gift_box=Black+linen`
      );
      expect(link(element)?.textContent).to.equal('Add to cart · $28.70');
    });

    it('ignores a preset the cart would refuse', async () => {
      const element = await mountBoxed(`value="gift_box=Velvet&colour=Red"`);
      expect(link(element)?.textContent).to.equal('Choose a gift box');
      expect(link(element)?.hasAttribute('href')).to.be.false;
    });

    it("takes a text modifier's preset, within its length", async () => {
      stub = stubCatalog([engravedMug]);
      const element = await mount(
        `<foxy-product-link store="${FIXTURE_STORE}" sku="MUG-ENM-ENGRAVE" currency="USD" value="engraving=Jo%20%26%20Sam"></foxy-product-link>`
      );
      await settle();
      expect(link(element)?.href).to.equal(
        `https://${FIXTURE_STORE}/cart?sku=MUG-ENM-ENGRAVE&engraving=Jo+%26+Sam`
      );
      expect(link(element)?.textContent).to.equal('Add to cart · $27.50 $30.00');

      quietly();
      element.setAttribute('value', `engraving=${'x'.repeat(21)}`);
      await element.updateComplete;
      expect(link(element)?.textContent).to.equal('Choose an engraving');
    });
  });

  it('keeps the plain link when the catalog has no such product', async () => {
    stub = stubCatalog();
    const warning = quietly();
    const element = await mount(
      `<foxy-product-link store="${FIXTURE_STORE}" sku="UNLISTED-1"></foxy-product-link>`
    );
    await settle();
    expect(link(element)?.href).to.equal(`https://${FIXTURE_STORE}/cart?sku=UNLISTED-1`);
    expect(warning.calledWithMatch('No product')).to.be.true;
  });

  it('keeps the plain link when the catalog cannot be read', async () => {
    stub = stubCatalog();
    const stubbed = window.fetch;
    window.fetch = (input, init) =>
      String(input).includes('/s/products/')
        ? Promise.reject(new TypeError('Failed to fetch'))
        : stubbed(input, init);
    quietly();
    const element = await mount(
      `<foxy-product-link store="${FIXTURE_STORE}" sku="MUG-ENM-WHT"></foxy-product-link>`
    );
    await settle();
    window.fetch = stubbed;
    expect(link(element)?.href).to.equal(`https://${FIXTURE_STORE}/cart?sku=MUG-ENM-WHT`);
    expect(link(element)?.textContent).to.equal('Add to cart');
  });

  it("shows the merchant's content through the slot while it has no SKU", async () => {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-link store="${FIXTURE_STORE}"><a href="/shop">Shop</a></foxy-product-link>`
    );
    expect(link(element)).to.be.null;
    expect(element.shadowRoot!.querySelector('slot')!.assignedElements()).to.have.lengthOf(1);

    element.setAttribute('sku', 'MUG-ENM-WHT');
    await element.updateComplete;
    expect(link(element)).to.exist;
    expect(element.shadowRoot!.querySelector('slot')).to.be.null;
  });

  it("takes the store from 2.0's settings when there's no attribute", async () => {
    setFoxy2({ settings: { storedomain: FIXTURE_STORE } });
    stub = stubCatalog();
    const element = await mount(`<foxy-product-link sku="MUG-ENM-WHT"></foxy-product-link>`);
    expect(link(element)?.href).to.equal(`https://${FIXTURE_STORE}/cart?sku=MUG-ENM-WHT`);
  });

  it('reflects its properties', () => {
    const element = document.createElement('foxy-product-link') as ProductLink;
    element.sku = 'MUG-ENM-WHT';
    element.quantity = 2;
    element.checkout = true;
    element.showPrice = true;
    expect(element.getAttribute('sku')).to.equal('MUG-ENM-WHT');
    expect(element.getAttribute('quantity')).to.equal('2');
    expect(element.hasAttribute('checkout')).to.be.true;
    expect(element.hasAttribute('show-price')).to.be.true;
    element.showPrice = false;
    expect(element.getAttribute('show-price')).to.equal('false');
  });
});

describe('foxy-product-link adding to the cart', () => {
  it("is picked up by 2.0's delegated submit handler when it is clicked", async () => {
    stub = stubCatalog();
    const foxy2 = listenLikeFoxy2(FIXTURE_STORE);
    const element = await mount(
      `<foxy-product-link store="${FIXTURE_STORE}" sku="MUG-ENM-WHT" show-price></foxy-product-link>`
    );
    await settle();
    // A click on the price inside the link still reaches the link.
    element.shadowRoot!.querySelector<HTMLElement>('.foxy-product-price')!.click();
    foxy2.stop();
    // The shadow root hides the link from 2.0's click handler: it sees the form instead.
    expect(foxy2.clicked).to.deep.equal([]);
    expect(foxy2.submitted).to.have.lengthOf(1);
    expect(foxy2.submitted[0].action).to.equal(`https://${FIXTURE_STORE}/cart`);
  });

  it('sends the add as a hidden form in the page, which is removed once it is submitted', async () => {
    stub = stubCatalog();
    const recorder = recordSubmits();
    const element = await mount(
      `<foxy-product-link store="${FIXTURE_STORE}" sku="TEE-ORG-BLK-S" quantity="2" checkout></foxy-product-link>`
    );
    await settle();
    link(element)!.click();
    recorder.stop();

    expect(recorder.submits).to.have.lengthOf(1);
    const [sent] = recorder.submits;
    expect(sent.action).to.equal(`https://${FIXTURE_STORE}/cart`);
    expect(sent.method).to.equal('post');
    expect(sent.inBody).to.be.true;
    expect(sent.allHidden).to.be.true;
    expect(sent.fields).to.deep.equal(['sku=TEE-ORG-BLK-S', 'quantity=2', 'cart=checkout']);
    expect(sent.form.isConnected).to.be.false;
    expect(document.querySelector('form[action*="/cart"]')).to.be.null;
  });

  it("sends a preset modifier's value with the add", async () => {
    stub = stubCatalog([engravedMug]);
    const recorder = recordSubmits();
    const element = await mount(
      `<foxy-product-link store="${FIXTURE_STORE}" sku="MUG-ENM-ENGRAVE" value="engraving=Jo%20%26%20Sam"></foxy-product-link>`
    );
    await settle();
    link(element)!.click();
    recorder.stop();
    expect(recorder.submits[0].fields).to.deep.equal(['sku=MUG-ENM-ENGRAVE', 'engraving=Jo & Sam']);
  });

  it("leaves a click with a modifier key to the browser, which follows the link's own href", async () => {
    stub = stubCatalog();
    const recorder = recordSubmits();
    const element = await mount(
      `<foxy-product-link store="${FIXTURE_STORE}" sku="MUG-ENM-WHT"></foxy-product-link>`
    );
    await settle();
    let prevented: boolean | undefined;
    // Stops the test page from following the link once the element has had its say.
    const guard = (event: Event) => {
      prevented = event.defaultPrevented;
      event.preventDefault();
    };
    document.addEventListener('click', guard);
    link(element)!.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, ctrlKey: true })
    );
    document.removeEventListener('click', guard);
    recorder.stop();
    expect(prevented).to.be.false;
    expect(recorder.submits).to.deep.equal([]);
  });

  it('does not send an add from a link that is sold out or still needs choices', async () => {
    stub = stubCatalog();
    quietly();
    const recorder = recordSubmits();
    const soldOut = await mount(
      `<foxy-product-link store="${FIXTURE_STORE}" sku="COF-HUILA-340"></foxy-product-link>`
    );
    const parent = await mount(
      `<foxy-product-link store="${FIXTURE_STORE}" sku="TEE-ORG"></foxy-product-link>`
    );
    await settle();
    link(soldOut)!.click();
    link(parent)!.click();
    recorder.stop();
    expect(recorder.submits).to.deep.equal([]);
  });
});

describe("foxy-product-link's look", () => {
  const background = (element: HTMLElement) => getComputedStyle(link(element)!).backgroundColor;
  const lumoPrimary = computedColor('var(--lumo-primary-color)');
  const darkPrimary = computedColor(themes.dark['--lumo-primary-color']);
  const variable = (element: HTMLElement, name: string) =>
    getComputedStyle(element).getPropertyValue(name).trim();

  it('is Lumo\'s look by default, and dark on any page with theme="dark"', async () => {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-link store="${FIXTURE_STORE}" sku="MUG-ENM-WHT"></foxy-product-link>`
    );
    await settle();
    const style = getComputedStyle(link(element)!);
    expect(style.backgroundColor).to.equal(lumoPrimary);
    expect(style.color).to.equal(computedColor('var(--lumo-primary-contrast-color)'));
    expect(style.textTransform).to.equal('none');

    element.setAttribute('theme', 'dark');
    expect(style.backgroundColor).to.equal(darkPrimary);
    expect(variable(element, '--lumo-base-color')).to.equal(themes.dark['--lumo-base-color']);

    // A text link takes the dark theme's accent text.
    element.setAttribute('appearance', 'text');
    await element.updateComplete;
    await element.updateComplete;
    const text = getComputedStyle(link(element)!);
    expect(text.backgroundColor).to.equal('rgba(0, 0, 0, 0)');
    expect(text.color).to.equal(computedColor(themes.dark['--lumo-primary-text-color']));

    // Any other theme is the default look.
    element.setAttribute('theme', 'cart');
    expect(getComputedStyle(link(element)!).color).to.equal(
      computedColor('var(--lumo-primary-text-color)')
    );
    expect(variable(element, '--lumo-base-color')).to.not.equal(themes.dark['--lumo-base-color']);
  });

  const themeStyle = () => document.head.querySelector('style[data-foxy-store-theme]');
  const themeOf = (color: string) => ({ tokens: { 'primary-color': color }, custom_css: null });
  const lookRequestCount = () => {
    const counter = { count: 0, stop: () => undefined as void };
    const stubbed = window.fetch;
    window.fetch = (input, init) => {
      if (String(input).endsWith('/s/products/store/settings')) counter.count++;
      return stubbed(input, init);
    };
    counter.stop = () => {
      window.fetch = stubbed;
    };
    return counter;
  };

  afterEach(() => themeStyle()?.remove());

  it("applies the store's theme only to an element that has store-theme", async () => {
    stub = stubCatalog();
    stub.look = { theme: themeOf('#0057d9') };
    const without = await mount(
      `<foxy-product-link store="${FIXTURE_STORE}" sku="MUG-ENM-WHT"></foxy-product-link>`
    );
    await settle();
    expect(themeStyle()).to.be.null;
    expect(background(without)).to.equal(lumoPrimary);
    unmount();

    const element = await mount(
      `<foxy-product-link store-theme store="${FIXTURE_STORE}" sku="MUG-ENM-WHT"></foxy-product-link>`
    );
    await until(() => background(element) === 'rgb(0, 87, 217)');
    expect(document.head.querySelectorAll('style[data-foxy-store-theme]')).to.have.length(1);
  });

  it('applies the theme from the look it already has when store-theme is added later', async () => {
    stub = stubCatalog();
    stub.look = { theme: themeOf('#0057d9') };
    const element = await mount(
      `<foxy-product-link store="${FIXTURE_STORE}" sku="MUG-ENM-WHT"></foxy-product-link>`
    );
    await settle();
    expect(themeStyle()).to.be.null;
    const counter = lookRequestCount();
    element.setAttribute('store-theme', '');
    await until(() => background(element) === 'rgb(0, 87, 217)');
    counter.stop();
    expect(counter.count).to.equal(0);
  });

  it('asks for the store settings once, however many elements have store-theme', async () => {
    stub = stubCatalog();
    stub.look = { theme: themeOf('#0057d9') };
    const counter = lookRequestCount();
    const element = await mount(
      `<foxy-product-link store-theme store="${FIXTURE_STORE}" sku="MUG-ENM-WHT"></foxy-product-link><foxy-product-link store-theme store="${FIXTURE_STORE}" sku="TEE-ORG-BLK-S"></foxy-product-link>`
    );
    await settle();
    counter.stop();
    expect(counter.count).to.equal(1);
    expect(background(element)).to.equal('rgb(0, 87, 217)');
  });

  it('takes settings the page gives it, in place and without a request', async () => {
    stub = stubCatalog();
    stub.look = { theme: themeOf('#0057d9') };
    const element = await mount(
      `<foxy-product-link store-theme store="${FIXTURE_STORE}" sku="MUG-ENM-WHT" show-price="false"></foxy-product-link>`
    );
    await until(() => background(element) === 'rgb(0, 87, 217)');
    const requests = stub.requests.length;
    const lookRequests = sinonStub(window, 'fetch').callsFake(async () => new Response('{}'));

    window.dispatchEvent(
      new CustomEvent('foxy-product-settings', {
        detail: {
          store: `https://${FIXTURE_STORE}/`,
          settings: { add_to_cart_button_text: 'Add to bag', theme: themeOf('#0b5d3b') },
        },
      })
    );
    await element.updateComplete;
    expect(background(element)).to.equal('rgb(11, 93, 59)');
    expect(link(element)?.textContent).to.equal('Add to bag');

    // What isn't in the new settings goes back to the default; another store's are ignored.
    window.dispatchEvent(
      new CustomEvent('foxy-product-settings', { detail: { store: FIXTURE_STORE, settings: {} } })
    );
    window.dispatchEvent(
      new CustomEvent('foxy-product-settings', {
        detail: { store: 'other.foxycart.com', settings: { theme: themeOf('#ff0000') } },
      })
    );
    await element.updateComplete;
    expect(background(element)).to.equal(lumoPrimary);
    expect(link(element)?.textContent).to.equal('Add to cart');

    // An element added later starts from them too.
    window.dispatchEvent(
      new CustomEvent('foxy-product-settings', {
        detail: { store: FIXTURE_STORE, settings: { theme: themeOf('#0b5d3b') } },
      })
    );
    const later = await mount(
      `<foxy-product-link store-theme store="${FIXTURE_STORE}" sku="MUG-ENM-WHT"></foxy-product-link>`
    );
    await until(() => background(later) === 'rgb(11, 93, 59)');
    const asked = lookRequests.callCount;
    lookRequests.restore();
    expect(asked).to.equal(0);
    expect(stub.requests.length).to.equal(requests);
  });

  it("isn't overwritten by a request for the store's settings that answers after the page gave its own", async () => {
    stub = stubCatalog();
    stub.look = { theme: themeOf('#0057d9') };
    const element = await mount(
      `<foxy-product-link store-theme store="${FIXTURE_STORE}" sku="MUG-ENM-WHT"></foxy-product-link>`
    );
    window.dispatchEvent(
      new CustomEvent('foxy-product-settings', {
        detail: { store: FIXTURE_STORE, settings: { theme: themeOf('#0b5d3b') } },
      })
    );
    await settle();
    expect(background(element)).to.equal('rgb(11, 93, 59)');
  });

  it("lets an attribute win over the store's theme", async () => {
    stub = stubCatalog();
    stub.look = { theme: themeOf('#0057d9') };
    await mount(
      `<div>
        <foxy-product-link store-theme id="attribute" store="${FIXTURE_STORE}" sku="MUG-ENM-WHT" button-color="rgb(11, 93, 59)" label="Buy the mug"></foxy-product-link>
      </div>
      <foxy-product-link store-theme id="store" store="${FIXTURE_STORE}" sku="MUG-ENM-WHT"></foxy-product-link>`
    );
    await settle();
    const get = (id: string) => document.getElementById(id)! as ProductLink;
    expect(background(get('store'))).to.equal('rgb(0, 87, 217)');
    expect(background(get('attribute'))).to.equal('rgb(11, 93, 59)');
    expect(link(get('attribute'))?.textContent).to.equal('Buy the mug');
  });

  it("shows the store's add-to-cart text unless the element has a label", async () => {
    stub = stubCatalog();
    stub.look = { add_to_cart_button_text: 'Add to bag' };
    await mount(
      `<foxy-product-link id="label" store="${FIXTURE_STORE}" sku="MUG-ENM-WHT" label="Buy the mug" show-price="false"></foxy-product-link>
      <foxy-product-link id="store" store="${FIXTURE_STORE}" sku="MUG-ENM-WHT" show-price="false"></foxy-product-link>`
    );
    await settle();
    const get = (id: string) => document.getElementById(id)! as ProductLink;
    expect(link(get('store'))?.textContent).to.equal('Add to bag');
    expect(link(get('label'))?.textContent).to.equal('Buy the mug');
  });

  it("puts the store's CSS in the head, not in the shadow root", async () => {
    stub = stubCatalog();
    stub.look = {
      theme: {
        tokens: { 'primary-color': 'rgb(201, 166, 107)' },
        custom_css: '.foxy-product-label { letter-spacing: 2px; }',
      },
    };
    const element = await mount(
      `<foxy-product-link store-theme store="${FIXTURE_STORE}" sku="MUG-ENM-WHT"></foxy-product-link>`
    );
    await until(() => themeStyle() !== null);
    expect(variable(element, '--lumo-primary-color')).to.equal('rgb(201, 166, 107)');
    expect(background(element)).to.equal('rgb(201, 166, 107)');
    expect(element.shadowRoot!.querySelector('style[data-foxy-store-theme]')).to.be.null;
    // Rules for the elements' classes don't reach into the shadow root.
    expect(
      getComputedStyle(element.shadowRoot!.querySelector('.foxy-product-label')!).letterSpacing
    ).to.not.equal('2px');

    // The page's tokens win over the dark theme's, which is set on the element itself.
    element.setAttribute('theme', 'dark');
    expect(background(element)).to.equal('rgb(201, 166, 107)');
  });

  it("treats the store's settings as untrusted", async () => {
    stub = stubCatalog();
    stub.look = {
      add_to_cart_button_text: '<b>Add</b>',
      theme: {
        tokens: { 'primary-color': 'red; background: url(https://x.example/a.png)' },
        custom_css:
          "</style><script>window.foxyLookRan = true</script><b id='foxy-look-markup'>x</b>",
      },
    };
    const element = await mount(
      `<foxy-product-link store-theme store="${FIXTURE_STORE}" sku="MUG-ENM-WHT" show-price="false"></foxy-product-link>`
    );
    await settle();
    expect(background(element)).to.equal(lumoPrimary);
    expect(link(element)?.textContent).to.equal('Add to cart');
    expect(document.getElementById('foxy-look-markup')).to.be.null;
    expect(element.shadowRoot!.getElementById('foxy-look-markup')).to.be.null;
    expect((window as { foxyLookRan?: boolean }).foxyLookRan).to.be.undefined;
    expect(themeStyle()).to.be.null;
  });

  it('keeps the defaults, quietly, when the look can not be fetched', async () => {
    stub = stubCatalog();
    const stubbed = window.fetch;
    window.fetch = (input, init) =>
      String(input).endsWith('/s/products/store/settings')
        ? Promise.reject(new TypeError('Failed to fetch'))
        : stubbed(input, init);
    const warning = quietly();
    const element = await mount(
      `<foxy-product-link store="${FIXTURE_STORE}" sku="MUG-ENM-WHT" currency="USD"></foxy-product-link>`
    );
    await settle();
    window.fetch = stubbed;
    expect(background(element)).to.equal(lumoPrimary);
    expect(link(element)?.textContent).to.equal('Add to cart · $16.40 $18.90');
    expect(warning.callCount).to.equal(1);
  });
});

describe('the themes foxy-product-link publishes', () => {
  it('lists every editable token for light and dark, and the dark ones are what the element uses', async () => {
    const published = (
      customElements.get('foxy-product-link') as unknown as {
        themes: Record<string, Record<string, string>>;
      }
    ).themes;
    expect(published).to.equal(themes);
    expect(Object.keys(published)).to.deep.equal(['light', 'dark']);
    expect(Object.keys(published.light)).to.deep.equal(Object.keys(published.dark));

    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-link theme="dark" store="${FIXTURE_STORE}" sku="MUG-ENM-WHT"></foxy-product-link>`
    );
    await settle();
    const style = getComputedStyle(element);
    // Each token that differs from the default is in force.
    for (const [name, value] of Object.entries(published.dark)) {
      if (published.light[name] === value) continue;
      expect(style.getPropertyValue(name).trim(), name).to.equal(value);
    }
    element.removeAttribute('theme');
    for (const [name, value] of Object.entries(published.dark)) {
      if (published.light[name] === value) continue;
      expect(style.getPropertyValue(name).trim(), name).to.not.equal(value);
    }
  });

  it('draws the list price struck through, in the secondary text colour', async () => {
    stub = stubCatalog();
    const element = await mount(
      `<p><foxy-product-link appearance="text" store="${FIXTURE_STORE}" sku="MUG-ENM-WHT"></foxy-product-link></p>`
    );
    await settle();
    const was = element.shadowRoot!.querySelector('.foxy-product-price .foxy-product-list-price')!;
    expect(was.textContent).to.equal('$18.90');
    // The price is the link's text; the list price is quieter.
    expect(getComputedStyle(was).color).to.equal(computedColor('var(--lumo-secondary-text-color)'));
    expect(getComputedStyle(was).textDecorationLine).to.equal('line-through');
  });

  it("draws a button's list price in the button's text colour, so it stays readable", async () => {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-link button-color="#0057d9" store="${FIXTURE_STORE}" sku="MUG-ENM-WHT" show-price currency="USD"></foxy-product-link>`
    );
    await settle();
    const was = element.shadowRoot!.querySelector(
      '.foxy-product-button-price .foxy-product-list-price'
    )!;
    expect(was.textContent).to.equal('$18.90');
    expect(getComputedStyle(was).color).to.equal(getComputedStyle(link(element)!).color);
    expect(getComputedStyle(was).opacity).to.equal('1');
  });
});

describe('foxy-product-link after a 2.0 add', () => {
  it("keeps the shopper's focus, re-rendering only for a new currency", async () => {
    const handlers: Record<string, () => void> = {};
    setFoxy2({
      json: { locale_info: { int_curr_symbol: 'USD ' } },
      client: { on: (event: string, handler: () => void) => (handlers[event] = handler) },
    });
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-link store="${FIXTURE_STORE}" sku="MUG-ENM-WHT" show-price></foxy-product-link>`
    );
    await until(() => handlers['cart-submit.done'] !== undefined);
    await settle();
    const before = link(element)!;
    before.focus();

    handlers['cart-submit.done']();
    await element.updateComplete;
    expect(link(element)).to.equal(before);
    expect(element.shadowRoot!.activeElement).to.equal(before);

    (
      window as unknown as { FC: { json: { locale_info: { int_curr_symbol: string } } } }
    ).FC.json.locale_info.int_curr_symbol = 'EUR ';
    handlers['cart-submit.done']();
    await element.updateComplete;
    expect(element.shadowRoot!.querySelector('.foxy-product-price')?.textContent).to.equal(
      '€15.20'
    );
  });
});

describe("foxy-product-link's analytics", () => {
  const added = {
    currency: 'USD',
    value: 32.8,
    items: [
      {
        item_id: 'MUG-ENM-WHT',
        item_name: 'Enamel Camp Mug, White',
        item_brand: 'Foxy Goods',
        price: 16.4,
        quantity: 2,
      },
    ],
  };

  /** A page with 2.0's foxycart.js, whose cart takes the next add when `takes`. */
  async function withFoxy2(markup: string) {
    const handlers: Record<string, () => void> = {};
    setFoxy2({
      json: { item_count: 3 },
      client: { on: (event: string, handler: () => void) => (handlers[event] = handler) },
    });
    const recorder = recordSubmits();
    const element = await mount(markup);
    await until(() => handlers['cart-submit.done'] !== undefined);
    await settle();
    return {
      element,
      recorder,
      async add(takes: boolean) {
        link(element)!.click();
        if (takes) {
          (window as unknown as { FC: { json: { item_count: number } } }).FC.json.item_count += 2;
        }
        handlers['cart-submit.done']();
        await settle();
      },
    };
  }

  afterEach(() => {
    document.body.removeEventListener('foxy-product:add-to-cart', onAdd);
    heard = [];
  });

  let heard: unknown[] = [];
  const onAdd = (event: Event) => heard.push((event as CustomEvent).detail);

  it('tells the page of an add once the cart took it, and Google only when the store says to', async () => {
    stub = stubCatalog();
    document.body.addEventListener('foxy-product:add-to-cart', onAdd);
    const { add, recorder } = await withFoxy2(
      `<foxy-product-link store="${FIXTURE_STORE}" sku="MUG-ENM-WHT" quantity="2"></foxy-product-link>`
    );
    await add(true);
    recorder.stop();
    expect(heard).to.deep.equal([added]);
    expect(window.dataLayer).to.be.undefined;
  });

  it('tells the page of nothing when the cart did not take the add', async () => {
    stub = stubCatalog();
    document.body.addEventListener('foxy-product:add-to-cart', onAdd);
    const { add, recorder } = await withFoxy2(
      `<foxy-product-link store="${FIXTURE_STORE}" sku="MUG-ENM-WHT"></foxy-product-link>`
    );
    await add(false);
    recorder.stop();
    expect(heard).to.deep.equal([]);
  });

  it('pushes add_to_cart to the dataLayer, clearing ecommerce first, when the store has analytics on', async () => {
    stub = stubCatalog();
    stub.look = { analytics: true };
    const { add, recorder } = await withFoxy2(
      `<foxy-product-link store="${FIXTURE_STORE}" sku="MUG-ENM-WHT" quantity="2"></foxy-product-link>`
    );
    await add(false);
    expect(window.dataLayer).to.be.undefined;
    await add(true);
    recorder.stop();
    expect(window.dataLayer).to.deep.equal([
      { ecommerce: null },
      { event: 'add_to_cart', ecommerce: added },
    ]);
  });

  it("goes through gtag instead when the page has Google's own tag, so nothing is counted twice", async () => {
    stub = stubCatalog();
    const gtag = sinonStub();
    window.gtag = gtag;
    window.dataLayer = [];
    const { add, recorder } = await withFoxy2(
      `<foxy-product-link analytics store="${FIXTURE_STORE}" sku="MUG-ENM-WHT" quantity="2"></foxy-product-link>`
    );
    await add(true);
    recorder.stop();
    expect(gtag.args).to.deep.equal([['event', 'add_to_cart', added]]);
    expect(window.dataLayer).to.deep.equal([]);
  });

  it('pushes nothing with analytics="off", whatever the store says', async () => {
    stub = stubCatalog();
    stub.look = { analytics: true };
    document.body.addEventListener('foxy-product:add-to-cart', onAdd);
    const { add, recorder } = await withFoxy2(
      `<foxy-product-link analytics="off" store="${FIXTURE_STORE}" sku="MUG-ENM-WHT"></foxy-product-link>`
    );
    await add(true);
    recorder.stop();
    expect(heard).to.have.lengthOf(1);
    expect(window.dataLayer).to.be.undefined;
  });
});

describe("foxy-product-link's part tokens", () => {
  it('restyles the button, which has no card', async () => {
    stub = stubCatalog();
    const element = await mount(
      `<foxy-product-link store="${FIXTURE_STORE}" sku="MUG-ENM-WHT" currency="USD"></foxy-product-link>`
    );
    const selector = 'a.foxy-product-button';
    expectTokens(element, element.shadowRoot!, [
      {
        token: '--lumo-button-border',
        value: '3px dashed rgb(1, 2, 3)',
        selector,
        property: 'borderTopWidth',
        expected: '3px',
      },
      {
        token: '--lumo-button-font-family',
        value: 'Georgia, serif',
        selector,
        property: 'fontFamily',
        expected: /Georgia/,
      },
      {
        token: '--lumo-button-font-weight',
        value: '700',
        selector,
        property: 'fontWeight',
        expected: '700',
      },
      {
        token: '--lumo-button-letter-spacing',
        value: '2px',
        selector,
        property: 'letterSpacing',
        expected: '2px',
      },
      {
        token: '--lumo-button-text-transform',
        value: 'uppercase',
        selector,
        property: 'textTransform',
        expected: 'uppercase',
      },
      {
        token: '--lumo-button-size',
        value: '60px',
        selector,
        property: 'minHeight',
        expected: '60px',
      },
    ]);
    expect(element.shadowRoot!.querySelector('.foxy-product-card')).to.be.null;
  });
});
