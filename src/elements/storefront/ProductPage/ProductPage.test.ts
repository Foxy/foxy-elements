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
  requestUrl,
  settle,
  typeInto,
  unmount,
  until,
} from '../lib/foxy2-test-utils';
import {
  asData,
  FIXTURE_STORE,
  plainMug,
  productHref,
  stubCatalog,
  teeParent,
} from '../lib/fixtures';
import type { CatalogStub } from '../lib/fixtures';
import { themes } from '../lib/themes';
import type { CatalogProduct } from '../lib/types';
import type { ProductPage } from './ProductPage';
import './index';

let stub: CatalogStub | undefined;
let warn: SinonStub | undefined;
let staticBlock: HTMLScriptElement | undefined;

async function mount(attributes: string): Promise<ProductPage> {
  stub ??= stubCatalog();
  const element = await mountHtml<ProductPage>(
    `<foxy-product-page lang="en-US" currency="USD" ${attributes}><p>Loading</p></foxy-product-page>`,
    'foxy-product-page'
  );
  await until(() => root(element).querySelector('.foxy-product-controls') !== null);
  return element;
}

const root = (element: ProductPage) => element.shadowRoot!;
const addButton = (element: ProductPage) =>
  root(element).querySelector<HTMLButtonElement>('button[type=submit]')!;
const buttonText = (element: ProductPage) => addButton(element).textContent!.trim();
const text = (element: ProductPage, selector: string) =>
  root(element).querySelector(selector)?.textContent?.trim();
const values = (element: ProductPage, legend: string) => {
  const set = Array.from(root(element).querySelectorAll('fieldset')).find(f =>
    f.querySelector('legend')!.textContent!.trim().startsWith(legend)
  )!;
  return Array.from(set.querySelectorAll('label'));
};
const pick = async (element: ProductPage, legend: string, value: string) => {
  values(element, legend)
    .find(label => label.textContent!.trim() === value)!
    .click();
  await element.updateComplete;
};
const details = (element: ProductPage) =>
  Array.from(root(element).querySelectorAll('.foxy-product-details dt')).map(
    dt => `${dt.textContent}: ${dt.nextElementSibling!.textContent}`
  );

/** Clicks the add button and returns the fields of the cart form it sent, or `null` if it sent none. */
function sent(element: ProductPage, recorder: ReturnType<typeof recordSubmits>): string[] | null {
  const before = recorder.submits.length;
  addButton(element).click();
  return recorder.submits.length > before
    ? recorder.submits[recorder.submits.length - 1].fields
    : null;
}

const jsonLdBlocks = () =>
  Array.from(document.querySelectorAll<HTMLScriptElement>('script[type="application/ld+json"]'));
const pageUrl = () => location.href.split('#')[0];
const productId = () => `${pageUrl()}#product`;

afterEach(() => {
  stub?.restore();
  stub = undefined;
  warn?.restore();
  warn = undefined;
  staticBlock?.remove();
  staticBlock = undefined;
  unmount();
  clearFoxy2();
  history.replaceState(null, '', location.pathname);
  delete window.dataLayer;
});

describe('foxy-product-page', () => {
  it('loads the product its href names', async () => {
    const element = await mount(`href="${productHref('MUG-ENM-WHT')}"`);
    expect(text(element, 'h1')).to.equal('Enamel Camp Mug, White');
    expect(stub!.requests).to.deep.equal(['/s/products/MUG-ENM-WHT']);
  });

  it('shows the product in its shadow root: photos, brand, name, price range and details', async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}"`);
    expect(element.shadowRoot).to.exist;
    expect(text(element, 'h1')).to.equal('Organic Cotton Tee');
    expect(text(element, '.foxy-product-brand')).to.equal('Foxy Goods');
    expect(text(element, '.foxy-product-summary .foxy-product-price')).to.equal('$24.95 – $26.95');
    expect(root(element).querySelector('.foxy-product-note')!.hasAttribute('hidden')).to.be.true;
    expect(root(element).querySelector<HTMLImageElement>('.foxy-product-hero img')?.alt).to.equal(
      'Black organic cotton tee'
    );
    expect(details(element)).to.deep.equal([
      'Brand: Foxy Goods',
      'SKU: TEE-ORG',
      'GTIN: 00850006493012',
      'Material: Organic cotton',
      'Made in: Portugal, Spain',
    ]);
  });

  it("shows the merchant's content through the slot until the product loads", async () => {
    stub = stubCatalog();
    const element = await mountHtml<ProductPage>(
      `<foxy-product-page href="${productHref(
        'TEE-ORG'
      )}"><p>Loading the tee</p></foxy-product-page>`,
      'foxy-product-page'
    );
    expect(
      root(element)
        .querySelector('slot')!
        .assignedElements()
        .map(node => node.textContent)
    ).to.deep.equal(['Loading the tee']);
    expect(root(element).querySelector('h1')).to.be.null;

    await until(() => root(element).querySelector('h1') !== null);
    expect(root(element).querySelector('slot')).to.be.null;
    expect(element.querySelector('p')?.assignedSlot).to.be.null;
  });

  it("keeps the merchant's content for an unknown SKU", async () => {
    stub = stubCatalog();
    warn = sinonStub(console, 'warn');
    const element = await mountHtml<ProductPage>(
      `<foxy-product-page href="${productHref('NOPE-1')}"><p>Not here</p></foxy-product-page>`,
      'foxy-product-page'
    );
    await settle();
    expect(root(element).querySelector('slot')!.assignedElements()[0].textContent).to.equal(
      'Not here'
    );
    expect(root(element).querySelector('h1')).to.be.null;
    expect(warn.calledWithMatch(`No product at ${productHref('NOPE-1')}`)).to.be.true;
  });

  it("keeps the merchant's content when the catalog cannot be read", async () => {
    stub = stubCatalog();
    const stubbed = window.fetch;
    window.fetch = (input, init) =>
      requestUrl(input).includes('/s/products/')
        ? Promise.reject(new TypeError('Failed to fetch'))
        : stubbed(input, init);
    warn = sinonStub(console, 'warn');
    const element = await mountHtml<ProductPage>(
      `<foxy-product-page href="${productHref('TEE-ORG')}"><p>Back soon</p></foxy-product-page>`,
      'foxy-product-page'
    );
    await settle();
    window.fetch = stubbed;
    expect(root(element).querySelector('slot')!.assignedElements()[0].textContent).to.equal(
      'Back soon'
    );
    expect(root(element).querySelector('h1')).to.be.null;
  });

  it('switches photos from keyboard-operable thumbnails', async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}"`);
    const thumbs = Array.from(
      root(element).querySelectorAll<HTMLButtonElement>('.foxy-product-thumbs button')
    );
    expect(thumbs.map(b => b.getAttribute('aria-label'))).to.deep.equal([
      'Show photo 1',
      'Show photo 2',
    ]);
    thumbs[1].click();
    await element.updateComplete;
    expect(root(element).querySelector<HTMLImageElement>('.foxy-product-hero img')?.src).to.equal(
      teeParent.definition.images![1].src
    );
    const current = root(element).querySelectorAll('.foxy-product-thumbs button')[1];
    expect(current.getAttribute('aria-current')).to.equal('true');
  });

  it('shows a photo while its thumbnail is hovered or focused', async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}"`);
    const thumbs = Array.from(
      root(element).querySelectorAll<HTMLButtonElement>('.foxy-product-thumbs button')
    );
    thumbs[1].dispatchEvent(new PointerEvent('pointerenter'));
    await element.updateComplete;
    expect(root(element).querySelector<HTMLImageElement>('.foxy-product-hero img')?.src).to.equal(
      teeParent.definition.images![1].src
    );
    // The thumbnails weren't rebuilt, or the hover would end.
    expect(root(element).querySelectorAll('.foxy-product-thumbs button')[1]).to.equal(thumbs[1]);
    thumbs[0].focus();
    await element.updateComplete;
    expect(thumbs[0].getAttribute('aria-current')).to.equal('true');
  });

  it("offers options as labelled swatches and pills, and says what's missing on the button", async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}"`);
    const recorder = recordSubmits();
    expect(values(element, 'Colour').map(l => l.textContent!.trim())).to.deep.equal([
      'Black',
      'Natural (undyed)',
      'Moss (sold out)',
    ]);
    expect(values(element, 'Colour')[0].classList.contains('foxy-product-swatch')).to.be.true;
    expect((values(element, 'Colour')[2].control as HTMLInputElement).disabled).to.be.true;
    expect(buttonText(element)).to.equal('Choose a colour');
    expect(addButton(element).disabled).to.be.true;

    await pick(element, 'Colour', 'Black');
    // L doesn't come in Black, so it isn't there; M is sold out.
    expect(values(element, 'Size').map(l => l.textContent!.trim())).to.deep.equal([
      'S',
      'M (sold out)',
      '2XL',
    ]);
    expect(buttonText(element)).to.equal('Choose a size');
    expect(text(element, 'fieldset legend .foxy-product-hint')).to.equal('Black');

    await pick(element, 'Size', 'S');
    expect(buttonText(element)).to.equal('Add to cart · $24.95');
    expect(text(element, '.foxy-product-note')).to.equal('In stock');
    expect(text(element, '.foxy-product-summary .foxy-product-price')).to.equal('$24.95');
    expect(details(element)[1]).to.equal('SKU: TEE-ORG-BLK-S');
    expect(sent(element, recorder)).to.deep.equal([
      'sku=TEE-ORG',
      'color=Black',
      'size=S',
      'gift_wrap=No',
    ]);
    recorder.stop();

    await pick(element, 'Colour', 'Natural (undyed)');
    expect(buttonText(element)).to.equal('Choose a size');
  });

  it("caps the quantity stepper at the chosen variant's stock", async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}" value="color=Natural&size=M"`);
    const recorder = recordSubmits();
    expect(text(element, '.foxy-product-note')).to.equal('Only 4 left');
    const more = root(element).querySelector<HTMLButtonElement>(
      'button[aria-label="Increase quantity"]'
    )!;
    for (let i = 0; i < 3; i++) {
      more.click();
      await element.updateComplete;
    }
    expect(more.disabled).to.be.true;
    expect(sent(element, recorder)).to.contain('quantity=4');
    recorder.stop();
    expect(buttonText(element)).to.equal('Add to cart · $99.80');
  });

  it("uses the chosen variant's own low-stock threshold over the store's", async () => {
    const withThreshold = (sku: string, low_stock_threshold: number) => (v: CatalogProduct) =>
      v.sku === sku ? { ...v, definition: { ...v.definition, low_stock_threshold } } : v;
    stub = stubCatalog([
      {
        ...teeParent,
        _embedded: {
          // Natural M has 4 left, Black S has 17; the store's threshold is 5.
          variants: teeParent
            ._embedded!.variants!.map(withThreshold('TEE-ORG-NAT-M', 3))
            .map(withThreshold('TEE-ORG-BLK-S', 20)),
        },
      },
    ]);
    const element = await mount(`href="${productHref('TEE-ORG')}" value="color=Natural&size=M"`);
    expect(text(element, '.foxy-product-note')).to.equal('In stock');
    await pick(element, 'Colour', 'Black');
    await pick(element, 'Size', 'S');
    expect(text(element, '.foxy-product-note')).to.equal('Only 17 left');
  });

  it("switches to the chosen variant's modifiers", async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}" value="color=Natural&size=M"`);
    const recorder = recordSubmits();
    expect(sent(element, recorder)).to.contain('gift_wrap=No');
    await pick(element, 'Size', 'L');
    expect(sent(element, recorder)).to.deep.equal(['sku=TEE-ORG', 'color=Natural', 'size=L']);
    recorder.stop();
    expect(text(element, '.foxy-product-field-label')!.replace(/\s+/g, ' ')).to.equal(
      'Monogram (optional, +$5.00)'
    );
  });

  it("adds through a hidden form in the page's body, which 2.0 takes over and which is gone once submitted", async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}" value="color=Black&size=2XL"`);
    const recorder = recordSubmits();
    const foxy2 = listenLikeFoxy2(FIXTURE_STORE);
    addButton(element).click();
    foxy2.stop();
    recorder.stop();

    expect(recorder.submits).to.have.lengthOf(1);
    const [form] = recorder.submits;
    expect(form.action).to.equal(`https://${FIXTURE_STORE}/cart`);
    expect(form.method).to.equal('post');
    expect(form.inBody).to.be.true;
    expect(form.allHidden).to.be.true;
    expect(form.fields).to.deep.equal(['sku=TEE-ORG', 'color=Black', 'size=2XL', 'gift_wrap=No']);
    expect(foxy2.submitted).to.deep.equal([form.form]);
    expect(form.form.isConnected).to.be.false;
    expect(document.querySelector('form[action]')).to.be.null;
  });

  it('sends the quantity and a typed modifier with the add', async () => {
    const element = await mount(`href="${productHref('MUG-ENM-ENGRAVE')}"`);
    const recorder = recordSubmits();
    await typeInto(
      element,
      root(element).querySelector<HTMLInputElement>('input[type=text]')!,
      'Joey'
    );
    root(element)
      .querySelector<HTMLButtonElement>('button[aria-label="Increase quantity"]')!
      .click();
    await element.updateComplete;
    expect(sent(element, recorder)).to.deep.equal([
      'sku=MUG-ENM-ENGRAVE',
      'engraving=Joey',
      'gift_wrap=No',
      'quantity=2',
    ]);
    recorder.stop();
  });

  it("keeps the shopper's choices when 2.0 moves the page into its sidecart wrapper", async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}" value="color=Black&size=2XL"`);
    const recorder = recordSubmits();
    const wrapper = document.createElement('div');
    document.body.append(wrapper);
    wrapper.append(element);
    await settle();
    expect(buttonText(element)).to.equal('Add to cart · $26.95');
    expect(sent(element, recorder)).to.deep.equal([
      'sku=TEE-ORG',
      'color=Black',
      'size=2XL',
      'gift_wrap=No',
    ]);
    recorder.stop();
  });

  it('renders the description as text, never as markup', async () => {
    stub = stubCatalog([
      {
        ...plainMug,
        definition: {
          ...plainMug.definition,
          description:
            'Steel with **enamel**.\n\n<img src="https://x.example/p.png" onerror="alert(1)"><script>alert(1)</script>\n\n[Care](https://shop.example.com/care) and [bad](javascript:alert(1))',
        },
      },
    ]);
    const element = await mount(`href="${productHref('MUG-ENM-WHT')}"`);
    const description = root(element).querySelector('.foxy-product-description')!;
    expect(description.querySelector('strong')?.textContent).to.equal('enamel');
    expect(description.querySelector('img, script')).to.be.null;
    expect(
      Array.from(description.querySelectorAll('a')).map(a => a.getAttribute('href'))
    ).to.deep.equal(['https://shop.example.com/care']);
    expect(description.textContent).to.contain('bad');
  });

  it('renders headings, lists, tables and links from the description', async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}"`);
    const description = root(element).querySelector('.foxy-product-description')!;
    expect(description.querySelector('h2')?.textContent).to.equal('Care');
    expect(Array.from(description.querySelectorAll('li')).map(li => li.textContent)).to.deep.equal([
      'Machine wash cold',
      'Hang to dry',
    ]);
    expect(Array.from(description.querySelectorAll('th')).map(th => th.textContent)).to.deep.equal([
      'Size',
      'Chest (in)',
    ]);
    expect(description.querySelectorAll('tbody tr')).to.have.lengthOf(2);
  });

  it('works for a product with nothing to choose', async () => {
    const element = await mount(`href="${productHref('MUG-ENM-WHT')}"`);
    const recorder = recordSubmits();
    expect(root(element).querySelector('fieldset')).to.be.null;
    expect(text(element, '.foxy-product-summary .foxy-product-price')).to.equal('$16.40 $18.90');
    expect(text(element, '.foxy-product-note')).to.equal('Only 3 left');
    expect(buttonText(element)).to.equal('Add to cart · $16.40');
    expect(sent(element, recorder)).to.deep.equal(['sku=MUG-ENM-WHT']);
    recorder.stop();
    expect(root(element).querySelector('.foxy-product-thumbs')).to.be.null;
  });

  it('works for a product with modifiers', async () => {
    const element = await mount(`href="${productHref('MUG-ENM-ENGRAVE')}"`);
    const recorder = recordSubmits();
    expect(sent(element, recorder)).to.be.null;
    await settle();
    expect(text(element, '.foxy-product-error:not([hidden])')).to.equal(
      'Fill this in to add it to the cart.'
    );
    await typeInto(
      element,
      root(element).querySelector<HTMLInputElement>('input[type=text]')!,
      'Joey'
    );
    expect(sent(element, recorder)).to.deep.equal([
      'sku=MUG-ENM-ENGRAVE',
      'engraving=Joey',
      'gift_wrap=No',
    ]);
    recorder.stop();
    expect(buttonText(element)).to.equal('Add to cart · $27.50');
  });

  it("can't add a sold-out product", async () => {
    const element = await mount(`href="${productHref('COF-HUILA-340')}"`);
    expect(buttonText(element)).to.equal('Sold out');
    expect(addButton(element).disabled).to.be.true;
    expect(text(element, '.foxy-product-note')).to.equal('Sold out');
  });

  it('is dark with theme="dark": dark panels and light text', async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}" theme="dark"`);
    const main = () => root(element).querySelector('.foxy-product-main')!;
    const name = () => root(element).querySelector('.foxy-product-name')!;
    const details = () => root(element).querySelector('.foxy-product-details')!;
    expect(getComputedStyle(main()).backgroundColor).to.equal(
      computedColor(themes.dark['--lumo-base-color'])
    );
    expect(getComputedStyle(name()).color).to.equal(
      computedColor(themes.dark['--lumo-header-text-color'])
    );
    expect(getComputedStyle(details()).color).to.equal(
      computedColor(themes.dark['--lumo-body-text-color'])
    );

    // Light, or any other value, is the default look.
    element.setAttribute('theme', 'light');
    expect(getComputedStyle(main()).backgroundColor).to.equal(
      computedColor('var(--lumo-base-color)')
    );
    element.setAttribute('theme', 'market');
    expect(getComputedStyle(main()).backgroundColor).to.equal(
      computedColor('var(--lumo-base-color)')
    );
  });

  it("keeps the photos and the shopper's choices when its look changes", async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}"`);
    const recorder = recordSubmits();
    await pick(element, 'Colour', 'Black');
    const hero = root(element).querySelector('.foxy-product-hero img');
    const requests = stub!.requests.length;

    element.setAttribute('theme', 'market');
    element.setAttribute('button-radius', '0');
    element.setAttribute('label', 'Add to basket');
    element.setAttribute('option-style', 'rows');
    await element.updateComplete;

    expect(root(element).querySelector('.foxy-product-hero img')).to.equal(hero);
    expect(root(element).querySelectorAll('.foxy-product-row').length).to.be.greaterThan(0);
    values(element, 'Size')[0].click();
    await element.updateComplete;
    expect(sent(element, recorder)).to.contain('color=Black');
    recorder.stop();
    expect(stub!.requests).to.have.lengthOf(requests);
  });

  it("presets the chosen variant's modifiers from value, with its options", async () => {
    const element = await mount(
      `href="${productHref('TEE-ORG')}" value="color=Black&size=S&gift_wrap=Yes"`
    );
    const recorder = recordSubmits();
    expect(buttonText(element)).to.equal('Add to cart · $29.45');
    expect(sent(element, recorder)).to.deep.equal([
      'sku=TEE-ORG',
      'color=Black',
      'size=S',
      'gift_wrap=Yes',
    ]);
    recorder.stop();
  });

  it('reports the product as viewed once, however often it re-renders', async () => {
    const viewed: unknown[] = [];
    const onView = (event: Event) => viewed.push((event as CustomEvent).detail);
    document.body.addEventListener('foxy-product:view-item', onView);
    const element = await mount(`href="${productHref('MUG-ENM-WHT')}" analytics`);
    element.setAttribute('heading-level', '2');
    element.setAttribute('value', 'x=y');
    await settle();
    document.body.removeEventListener('foxy-product:view-item', onView);
    const detail = {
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
    };
    expect(viewed).to.deep.equal([detail]);
    expect(window.dataLayer).to.deep.equal([
      { ecommerce: null },
      { event: 'view_item', ecommerce: detail },
    ]);
  });

  it('puts the photos beside what is bought from a medium width of its own, and stacks them below it', async () => {
    stub = stubCatalog();
    const element = await mountHtml<ProductPage>(
      `<div id="frame" style="width: 1180px"><foxy-product-page href="${productHref(
        'TEE-ORG'
      )}"></foxy-product-page></div>`,
      'foxy-product-page'
    );
    await until(() => root(element).querySelector('.foxy-product-hero img') !== null);
    const frame = document.getElementById('frame')!;
    const box = (selector: string) =>
      root(element).querySelector(selector)!.getBoundingClientRect();
    const share = () =>
      box('.foxy-product-gallery').width /
      (box('.foxy-product-gallery').width + box('.foxy-product-info').width);

    // Wide: about three fifths for the photos, and the photo no taller than its cap.
    await until(() => element.hasAttribute('lg'));
    expect(box('.foxy-product-info').left).to.be.greaterThan(box('.foxy-product-gallery').right);
    expect(share()).to.be.closeTo(0.6, 0.05);
    expect(box('.foxy-product-hero').height).to.be.at.most(640);
    expect(getComputedStyle(root(element).querySelector('.foxy-product-info')!).position).to.equal(
      'sticky'
    );

    // Medium: half each.
    frame.style.width = '800px';
    // The breakpoints are the element's attributes, which follow its width.
    await until(() => !element.hasAttribute('lg') && element.hasAttribute('md'));
    expect(box('.foxy-product-info').left).to.be.greaterThan(box('.foxy-product-gallery').right);
    expect(share()).to.be.closeTo(0.5, 0.05);

    // Narrow: one column, whatever the window's width.
    frame.style.width = '560px';
    await until(() => !element.hasAttribute('md'));
    expect(box('.foxy-product-info').top).to.be.greaterThan(box('.foxy-product-gallery').bottom);
    expect(box('.foxy-product-info').width).to.equal(box('.foxy-product-gallery').width);
    expect(getComputedStyle(root(element).querySelector('.foxy-product-info')!).position).to.equal(
      'static'
    );
  });

  it('shows the main photo at its own shape across the column, with nothing around it, up to its cap', async () => {
    const hero = async (width: number, height: number) => {
      stub?.restore();
      unmount();
      const images = [
        { src: 'https://images.example.com/mug-shape.jpg', alt: 'Enamel camp mug', width, height },
      ];
      stub = stubCatalog([{ ...plainMug, definition: { ...plainMug.definition, images } }]);
      const element = await mountHtml<ProductPage>(
        `<div style="width: 560px"><foxy-product-page href="${productHref(
          'MUG-ENM-WHT'
        )}"></foxy-product-page></div>`,
        'foxy-product-page'
      );
      await until(() => root(element).querySelector('.foxy-product-hero img') !== null);
      return root(element).querySelector<HTMLElement>('.foxy-product-hero')!;
    };

    const wide = await hero(1600, 900);
    const { width } = wide.getBoundingClientRect();
    expect(width).to.equal(wide.parentElement!.getBoundingClientRect().width);
    expect(wide.getBoundingClientRect().height).to.be.closeTo((width * 900) / 1600, 1);
    expect(getComputedStyle(wide).backgroundColor).to.equal('rgba(0, 0, 0, 0)');
    expect(getComputedStyle(wide).paddingTop).to.equal('0px');

    const square = await hero(1000, 1000);
    expect(square.getBoundingClientRect().height).to.be.closeTo(
      square.getBoundingClientRect().width,
      1
    );

    // Taller than the cap at the column's width: as tall as the cap, and narrower, centred.
    const tall = await hero(900, 1600);
    const cap = Math.min(innerHeight * 0.7, 640);
    const frame = tall.getBoundingClientRect();
    const column = tall.parentElement!.getBoundingClientRect();
    expect(frame.height).to.be.closeTo(cap, 1);
    expect(frame.width).to.be.closeTo((cap * 900) / 1600, 1);
    expect(frame.left - column.left).to.be.closeTo(column.right - frame.right, 1);
    expect(tall.querySelector('img')!.getBoundingClientRect().height).to.be.closeTo(cap, 1);
  });

  it('lists the details with each label as wide as it needs, its value close beside it, and every other row tinted', async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}" description-layout="none"`);
    const rows = Array.from(
      root(element).querySelectorAll<HTMLElement>('.foxy-product-detail-list > div')
    );
    expect(rows.length).to.be.greaterThan(2);
    for (const row of rows) {
      const term = row.querySelector('dt')!.getBoundingClientRect();
      const value = row.querySelector('dd')!.getBoundingClientRect();
      expect(value.top).to.equal(term.top);
      expect(value.left - term.right).to.equal(16);
      // "Material", the longest label, sets the column.
      expect(term.width).to.be.lessThan(80);
    }
    expect(
      new Set(rows.map(row => row.querySelector('dd')!.getBoundingClientRect().left)).size
    ).to.equal(1);
    expect(getComputedStyle(rows[0]).backgroundColor).to.equal(
      computedColor('var(--lumo-contrast-5pct)')
    );
    expect(getComputedStyle(rows[1]).backgroundColor).to.equal('rgba(0, 0, 0, 0)');
  });

  it('shows a product it is handed with no request for it, and again when handed an edited one', async () => {
    stub = stubCatalog();
    const element = await mountHtml<ProductPage>(
      `<foxy-product-page lang="en-US" currency="USD"></foxy-product-page>`,
      'foxy-product-page'
    );
    element.data = asData({
      ...plainMug,
      definition: { ...plainMug.definition, description: 'Steel with a glossy enamel coat.' },
    });
    await until(() => root(element).querySelector('.foxy-product-controls') !== null);
    expect(element.href).to.equal(productHref('MUG-ENM-WHT'));
    expect(text(element, '.foxy-product-description')).to.equal('Steel with a glossy enamel coat.');

    element.data = asData({
      ...plainMug,
      definition: { ...plainMug.definition, description: 'Glazed by hand in small batches.' },
    });
    await element.updateComplete;
    expect(text(element, '.foxy-product-description')).to.equal('Glazed by hand in small batches.');
    expect(stub.requests.filter(request => request.includes('MUG-ENM-WHT'))).to.deep.equal([]);
  });

  it("brings back the merchant's content, not a product it was handed before it started", async () => {
    stub = stubCatalog();
    const element = document.createElement('foxy-product-page') as ProductPage;
    element.setAttribute('lang', 'en-US');
    element.innerHTML = '<p>Coming soon</p>';
    element.data = asData(plainMug);
    document.body.append(element);
    await until(() => root(element).querySelector('.foxy-product-controls') !== null);

    element.data = null;
    await element.updateComplete;
    expect(root(element).querySelector('slot')!.assignedElements()[0].textContent).to.equal(
      'Coming soon'
    );
    expect(root(element).querySelector('.foxy-product-controls')).to.be.null;
  });

  it('gives what is bought the whole width when the product has no photo', async () => {
    stub = stubCatalog([{ ...plainMug, definition: { ...plainMug.definition, images: [] } }]);
    const element = await mountHtml<ProductPage>(
      `<div style="width: 1180px"><foxy-product-page href="${productHref(
        'MUG-ENM-WHT'
      )}"></foxy-product-page></div>`,
      'foxy-product-page'
    );
    await until(() => root(element).querySelector('.foxy-product-controls') !== null);
    const main = root(element).querySelector('.foxy-product-main')!.getBoundingClientRect();
    const info = root(element).querySelector('.foxy-product-info')!.getBoundingClientRect();
    expect(
      getComputedStyle(root(element).querySelector('.foxy-product-gallery')!).display
    ).to.equal('none');
    expect(info.left - main.left).to.be.lessThan(48);
    expect(info.width).to.equal(560);
  });

  it('puts the collections first as chips, then the name, then the brand', async () => {
    stub = stubCatalog([
      {
        ...teeParent,
        collections: [
          { id: 12, name: 'Clothing' },
          { id: 31, name: 'Tees' },
        ],
      },
    ]);
    const element = await mount(`href="${productHref('TEE-ORG')}"`);
    const order = Array.from(root(element).querySelector('.foxy-product-summary')!.children).map(
      child => child.classList[0]
    );
    expect(order).to.deep.equal([
      'foxy-product-chips',
      'foxy-product-name',
      'foxy-product-brand',
      'foxy-product-price-row',
    ]);
    expect(
      Array.from(root(element).querySelectorAll('.foxy-product-chip')).map(chip => [
        chip.tagName,
        chip.textContent,
      ])
    ).to.deep.equal([
      ['SPAN', 'Clothing'],
      ['SPAN', 'Tees'],
    ]);
    expect(
      parseFloat(getComputedStyle(root(element).querySelector('.foxy-product-name')!).fontSize)
    ).to.be.greaterThan(
      parseFloat(getComputedStyle(root(element).querySelector('.foxy-product-brand')!).fontSize)
    );

    element.setAttribute('collection-href', '/shop?collection={id}');
    await element.updateComplete;
    expect(
      Array.from(root(element).querySelectorAll<HTMLAnchorElement>('a.foxy-product-chip')).map(
        chip => chip.getAttribute('href')
      )
    ).to.deep.equal(['/shop?collection=12', '/shop?collection=31']);
  });

  it('has no chips for a product in no collection', async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}"`);
    expect(root(element).querySelector('.foxy-product-chips')).to.be.null;
  });

  it('exposes its card, gallery, name, price, controls and button as parts', async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}" description-layout="none"`);
    for (const part of [
      'main',
      'gallery',
      'name',
      'price',
      'controls',
      'button',
      'description',
      'details',
    ]) {
      expect(root(element).querySelector(`[part~="${part}"]`), part).to.exist;
    }
  });

  it('reflects its properties', () => {
    const element = document.createElement('foxy-product-page') as ProductPage;
    element.descriptionLayout = 'tabs';
    element.collectionHref = '/shop?collection={id}';
    element.headingLevel = 2;
    expect(element.getAttribute('description-layout')).to.equal('tabs');
    expect(element.getAttribute('collection-href')).to.equal('/shop?collection={id}');
    expect(element.getAttribute('heading-level')).to.equal('2');
  });
});

describe('foxy-product-page description-layout', () => {
  // Four top-level headings, a short lead before them, and a sub-heading kept inside its section.
  const sectioned = (description: string): CatalogProduct => ({
    ...plainMug,
    definition: { ...plainMug.definition, description },
  });
  const FOUR = [
    'Steel with a glossy enamel coat.',
    '## Size',
    'Holds 12 oz.',
    '### Lid',
    'Sold apart.',
    '## Care',
    '- Hand wash',
    '## Delivery',
    'Ships in 2 days.',
    '## Returns',
    'Within 30 days.',
  ].join('\n\n');

  async function page(attributes: string, description = FOUR, width = 1100): Promise<ProductPage> {
    stub = stubCatalog([sectioned(description)]);
    const element = await mountHtml<ProductPage>(
      `<div id="frame" style="width: ${width}px"><foxy-product-page lang="en-US" href="${productHref(
        'MUG-ENM-WHT'
      )}" ${attributes}></foxy-product-page></div>`,
      'foxy-product-page'
    );
    await until(() => root(element).querySelector('.foxy-product-controls') !== null);
    return element;
  }
  const tabs = (element: ProductPage) =>
    Array.from(root(element).querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  const panels = (element: ProductPage) =>
    Array.from(root(element).querySelectorAll<HTMLElement>('[role="tabpanel"]'));
  const key = async (target: HTMLElement, name: string) => {
    target.dispatchEvent(
      new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })
    );
    await settle();
  };

  it('gives the tab list nothing to scroll down to', async () => {
    const element = await page(`description-layout="tabs"`);
    const list = root(element).querySelector<HTMLElement>('.foxy-product-tablist')!;
    expect(list.scrollHeight).to.equal(list.clientHeight);
  });

  it('makes sections of three or more headings by default', async () => {
    const element = await page('');
    expect(element.descriptionLayout).to.equal('auto');
    expect(
      root(element).querySelector('.foxy-product-sections')?.getAttribute('data-layout')
    ).to.equal('tabs');
  });

  it('shows the description as written with none', async () => {
    const element = await page(`description-layout="none"`);
    expect(root(element).querySelector('.foxy-product-sections')).to.be.null;
    expect(
      Array.from(root(element).querySelectorAll('.foxy-product-description h2')).map(
        h => h.textContent
      )
    ).to.deep.equal(['Size', 'Care', 'Delivery', 'Returns']);
    expect(text(element, '.foxy-product-details h2')).to.equal('Details');
  });

  it('makes accessible tabs of the top-level headings, with the details last and a short lead by the price', async () => {
    const element = await page(`description-layout="tabs"`);
    expect(tabs(element).map(tab => tab.textContent!.trim())).to.deep.equal([
      'Size',
      'Care',
      'Delivery',
      'Returns',
      'Details',
    ]);
    expect(text(element, '.foxy-product-summary .foxy-product-lead')).to.equal(
      'Steel with a glossy enamel coat.'
    );
    expect(root(element).querySelector('.foxy-product-details')).to.be.null;
    // The sub-heading stays inside its section.
    expect(panels(element)[0].querySelector('h3')?.textContent).to.equal('Lid');

    const [first, second, , , last] = tabs(element);
    expect(first.getAttribute('aria-selected')).to.equal('true');
    expect([first.tabIndex, second.tabIndex]).to.deep.equal([0, -1]);
    expect(panels(element)[0].hasAttribute('hidden')).to.be.false;
    expect(panels(element)[1].getAttribute('hidden')).to.equal('until-found');
    expect(panels(element)[1].offsetHeight).to.equal(0);
    expect(panels(element)[1].getAttribute('aria-labelledby')).to.equal(second.id);
    expect(second.getAttribute('aria-controls')).to.equal(panels(element)[1].id);
    // Kept in the page, so search engines and find in page reach every section.
    expect(panels(element)[4].textContent).to.contain('MUG-ENM-WHT');

    first.focus();
    await key(first, 'ArrowRight');
    expect(root(element).activeElement).to.equal(second);
    expect(second.getAttribute('aria-selected')).to.equal('true');
    expect(panels(element)[0].getAttribute('hidden')).to.equal('until-found');
    await key(second, 'End');
    expect(root(element).activeElement).to.equal(last);
    await key(last, 'ArrowRight');
    expect(root(element).activeElement).to.equal(first);
    await key(first, 'ArrowLeft');
    expect(root(element).activeElement).to.equal(last);
    await key(last, 'Home');
    expect(root(element).activeElement).to.equal(first);

    tabs(element)[2].click();
    await element.updateComplete;
    expect(panels(element)[2].hasAttribute('hidden')).to.be.false;
    // A re-render keeps the shopper's section.
    element.setAttribute('label', 'Add to bag');
    await element.updateComplete;
    expect(tabs(element)[2].getAttribute('aria-selected')).to.equal('true');
  });

  it("puts the details list in a section of the merchant's that is already called Details", async () => {
    const element = await page(`description-layout="tabs"`, FOUR.replace('## Size', '## Details'));
    expect(tabs(element).map(tab => tab.textContent!.trim())).to.deep.equal([
      'Details',
      'Care',
      'Delivery',
      'Returns',
    ]);
    expect(panels(element)[0].querySelector('dl')?.textContent).to.contain('MUG-ENM-WHT');
  });

  it("shows a hidden tab's text when find in page reaches it", async () => {
    const element = await page(`description-layout="tabs"`);
    panels(element)[3].dispatchEvent(new Event('beforematch'));
    await element.updateComplete;
    expect(tabs(element)[3].getAttribute('aria-selected')).to.equal('true');
  });

  it('makes an accordion of native disclosures, the first open', async () => {
    const element = await page(`description-layout="accordion"`);
    const sections = Array.from(
      root(element).querySelectorAll<HTMLDetailsElement>('details.foxy-product-section')
    );
    expect(sections.map(section => section.querySelector('summary h2')?.textContent)).to.deep.equal(
      ['Size', 'Care', 'Delivery', 'Returns', 'Details']
    );
    expect(sections.map(section => section.open)).to.deep.equal([true, false, false, false, false]);
  });

  it('leaves the details apart, and the text before the first heading a section, with fewer than three headings', async () => {
    const element = await page(
      `description-layout="tabs"`,
      'Steel with a glossy enamel coat.\n\nRolled rim.\n\n## Care\n\nHand wash.'
    );
    expect(tabs(element).map(tab => tab.textContent!.trim())).to.deep.equal([
      'Description',
      'Care',
    ]);
    expect(root(element).querySelector('.foxy-product-lead')).to.be.null;
    expect(text(element, '.foxy-product-details h2')).to.equal('Details');
  });

  it('shows a description with nothing to split as written, even when asked for tabs', async () => {
    const element = await page(`description-layout="tabs"`, 'Steel with a glossy enamel coat.');
    expect(root(element).querySelector('.foxy-product-sections')).to.be.null;
    expect(text(element, '.foxy-product-description')).to.equal('Steel with a glossy enamel coat.');
  });

  it('with auto, does nothing under three headings, and otherwise switches between tabs and an accordion with its width', async () => {
    const few = await page(
      `description-layout="auto"`,
      'Intro.\n\n## Care\n\nHand wash.\n\n## Delivery\n\nTwo days.'
    );
    expect(root(few).querySelector('.foxy-product-sections')).to.be.null;

    unmount();
    const element = await page(`description-layout="auto"`);
    const layout = () =>
      root(element).querySelector('.foxy-product-sections')?.getAttribute('data-layout');
    expect(layout()).to.equal('tabs');
    tabs(element)[1].click();
    await element.updateComplete;
    document.getElementById('frame')!.style.width = '480px';
    await until(() => layout() === 'accordion');
    // The open section is the one that was chosen.
    expect(
      root(element).querySelector<HTMLDetailsElement>('details[open] summary')?.textContent?.trim()
    ).to.equal('Care');
    document.getElementById('frame')!.style.width = '1100px';
    await until(() => layout() === 'tabs');
  });
});

describe("foxy-product-page's Product JSON-LD", () => {
  const blocks = () => jsonLdBlocks().map(block => JSON.parse(block.textContent!));

  it("creates one block in the document's head, with the page's address and #product as its @id", async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}"`);
    void element;
    const [block] = jsonLdBlocks();
    expect(jsonLdBlocks()).to.have.lengthOf(1);
    expect(block.parentElement).to.equal(document.head);
    expect(block.type).to.equal('application/ld+json');
    expect(JSON.parse(block.textContent!)).to.deep.equal({
      '@context': 'https://schema.org',
      '@type': 'Product',
      '@id': productId(),
      'name': 'Organic Cotton Tee',
      'sku': 'TEE-ORG',
      'image': teeParent.definition.images!.map(image => image.src),
      'brand': { '@type': 'Brand', 'name': 'Foxy Goods' },
      'gtin': '00850006493012',
      'url': pageUrl(),
      'offers': {
        '@type': 'AggregateOffer',
        'priceCurrency': 'USD',
        'lowPrice': '24.95',
        'highPrice': '26.95',
        'offerCount': 6,
        'availability': 'https://schema.org/InStock',
      },
    });
  });

  it("leaves a #hash out of the block's @id", async () => {
    history.replaceState(null, '', `${location.pathname}${location.search}#reviews`);
    await mount(`href="${productHref('MUG-ENM-WHT')}"`);
    expect(blocks()[0]['@id']).to.equal(productId());
    expect(blocks()[0]['@id']).to.not.contain('#reviews');
  });

  it('writes nothing until the product has loaded, nor for an unknown SKU', async () => {
    stub = stubCatalog();
    warn = sinonStub(console, 'warn');
    const element = await mountHtml<ProductPage>(
      `<foxy-product-page href="${productHref('NOPE-1')}"></foxy-product-page>`,
      'foxy-product-page'
    );
    expect(jsonLdBlocks()).to.have.lengthOf(0);
    await settle();
    expect(jsonLdBlocks()).to.have.lengthOf(0);
    // A product that is there does get one.
    element.setAttribute('href', productHref('MUG-ENM-WHT'));
    await until(() => jsonLdBlocks().length === 1);
  });

  it('updates the same block to describe the variant once one is chosen', async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}"`);
    const [block] = jsonLdBlocks();
    expect(blocks()[0].offers['@type']).to.equal('AggregateOffer');

    await pick(element, 'Colour', 'Black');
    await pick(element, 'Size', '2XL');
    expect(jsonLdBlocks()).to.deep.equal([block]);
    const data = blocks()[0];
    expect(data['@id']).to.equal(productId());
    expect(data.sku).to.equal('TEE-ORG-BLK-2XL');
    expect(data.name).to.equal('Organic Cotton Tee - 2XL / Black');
    expect(data.offers).to.deep.equal({
      '@type': 'Offer',
      'priceCurrency': 'USD',
      'price': '26.95',
      'availability': 'https://schema.org/InStock',
      'url': pageUrl(),
    });

    // Choosing another variant updates it again; a sold-out one says so.
    await pick(element, 'Size', 'S');
    expect(jsonLdBlocks()).to.deep.equal([block]);
    expect(blocks()[0].sku).to.equal('TEE-ORG-BLK-S');
    expect(blocks()[0].offers.price).to.equal('24.95');
  });

  it('goes back to describing the parent when a choice is cleared', async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}" value="color=Black&size=S"`);
    expect(blocks()[0].sku).to.equal('TEE-ORG-BLK-S');
    await pick(element, 'Colour', 'Natural (undyed)');
    expect(blocks()[0].sku).to.equal('TEE-ORG');
    expect(blocks()[0].offers['@type']).to.equal('AggregateOffer');
  });

  it('marks a sold-out product out of stock', async () => {
    await mount(`href="${productHref('COF-HUILA-340')}"`);
    expect(blocks()[0].offers.availability).to.equal('https://schema.org/OutOfStock');
  });

  it('writes a name that can not close the script', async () => {
    stub = stubCatalog([
      { ...teeParent, definition: { ...teeParent.definition, name: '</script><b>x' } },
    ]);
    const element = await mount(`href="${productHref('TEE-ORG')}"`);
    void element;
    expect(document.querySelector('b')).to.be.null;
    expect(jsonLdBlocks()[0].textContent).to.not.contain('</script>');
    expect(blocks()[0].name).to.equal('</script><b>x');
  });

  it("updates a block of the page's own with the same @id instead of adding another, and puts it back as it was", async () => {
    const original = JSON.stringify({ '@id': productId(), 'name': 'Written by the merchant' });
    staticBlock = document.createElement('script');
    staticBlock.type = 'application/ld+json';
    staticBlock.textContent = original;
    document.head.append(staticBlock);

    const element = await mount(`href="${productHref('MUG-ENM-WHT')}"`);
    expect(jsonLdBlocks()).to.deep.equal([staticBlock]);
    expect(JSON.parse(staticBlock.textContent!).name).to.equal('Enamel Camp Mug, White');
    expect(JSON.parse(staticBlock.textContent!).sku).to.equal('MUG-ENM-WHT');

    element.remove();
    expect(jsonLdBlocks()).to.deep.equal([staticBlock]);
    expect(staticBlock.textContent).to.equal(original);
  });

  it('leaves a block with another @id alone, and adds its own', async () => {
    const original = JSON.stringify({
      '@type': 'Organization',
      '@id': 'https://shop.example.com/#org',
    });
    staticBlock = document.createElement('script');
    staticBlock.type = 'application/ld+json';
    staticBlock.textContent = original;
    document.head.append(staticBlock);

    const element = await mount(`href="${productHref('MUG-ENM-WHT')}"`);
    expect(jsonLdBlocks()).to.have.lengthOf(2);
    expect(staticBlock.textContent).to.equal(original);

    element.remove();
    expect(jsonLdBlocks()).to.deep.equal([staticBlock]);
    expect(staticBlock.textContent).to.equal(original);
  });

  it('removes its own block when the element leaves the page', async () => {
    const element = await mount(`href="${productHref('MUG-ENM-WHT')}"`);
    expect(jsonLdBlocks()).to.have.lengthOf(1);
    element.remove();
    expect(jsonLdBlocks()).to.have.lengthOf(0);
  });

  it('writes its block again when the element is moved to another parent', async () => {
    // A narrow frame, so the element's resize handling does not render it again by itself.
    stub = stubCatalog();
    const element = await mountHtml<ProductPage>(
      `<div style="width: 400px"><foxy-product-page href="${productHref(
        'MUG-ENM-WHT'
      )}"></foxy-product-page></div>`,
      'foxy-product-page'
    );
    await until(() => jsonLdBlocks().length === 1);
    const wrapper = document.createElement('div');
    wrapper.style.width = '400px';
    document.body.append(wrapper);
    wrapper.append(element);
    await settle(100);
    expect(jsonLdBlocks()).to.have.lengthOf(1);
  });
});

describe("foxy-product-page's part tokens", () => {
  const SECTIONED = [
    'Steel with a glossy enamel coat.',
    '## Size',
    'Holds 12 oz.',
    '## Care',
    '- Hand wash',
    '## Delivery',
    'Ships in 2 days.',
    '| A | B |\n| - | - |\n| 1 | 2 |',
  ].join('\n\n');

  async function page(attributes: string): Promise<ProductPage> {
    stub = stubCatalog([
      { ...plainMug, definition: { ...plainMug.definition, description: SECTIONED } },
    ]);
    const element = await mountHtml<ProductPage>(
      `<div style="width: 1100px"><foxy-product-page lang="en-US" href="${productHref(
        'MUG-ENM-WHT'
      )}" ${attributes}></foxy-product-page></div>`,
      'foxy-product-page'
    );
    await until(() => root(element).querySelector('.foxy-product-controls') !== null);
    return element;
  }

  it('puts the page on a backdrop', async () => {
    const element = await page('');
    expectTokens(element.parentElement!, element.parentElement!, [
      {
        token: '--lumo-backdrop-background',
        value: 'rgb(10, 20, 30)',
        selector: 'foxy-product-page',
        property: 'backgroundColor',
        expected: 'rgb(10, 20, 30)',
      },
      {
        token: '--lumo-backdrop-padding',
        value: '21px',
        selector: 'foxy-product-page',
        property: 'paddingTop',
        expected: '21px',
      },
      {
        token: '--lumo-backdrop-border-radius',
        value: '13px',
        selector: 'foxy-product-page',
        property: 'borderTopLeftRadius',
        expected: '13px',
      },
    ]);
    // No backdrop is the default: nothing behind the page.
    expect(getComputedStyle(element).backgroundColor).to.equal('rgba(0, 0, 0, 0)');
    expect(getComputedStyle(element).paddingTop).to.equal('0px');
  });

  it('restyles the cards of the page, whatever their size', async () => {
    const element = await page('description-layout="none"');
    for (const selector of [
      '.foxy-product-main',
      '.foxy-product-description',
      '.foxy-product-details',
    ]) {
      expectTokens(element, root(element), [
        {
          token: '--lumo-card-background',
          value: 'rgb(10, 20, 30)',
          selector,
          property: 'backgroundColor',
          expected: 'rgb(10, 20, 30)',
        },
        {
          token: '--lumo-card-border',
          value: '4px solid rgb(1, 2, 3)',
          selector,
          property: 'borderTopWidth',
          expected: '4px',
        },
        {
          token: '--lumo-card-border-radius',
          value: '17px',
          selector,
          property: 'borderTopLeftRadius',
          expected: '17px',
        },
        {
          token: '--lumo-card-box-shadow',
          value: '0 4px 5px rgb(1, 2, 3)',
          selector,
          property: 'boxShadow',
          expected: /rgb\(1, 2, 3\)/,
        },
        {
          token: '--lumo-card-padding',
          value: '33px',
          selector,
          property: 'paddingTop',
          expected: '33px',
        },
        {
          token: '--lumo-card-accent-bar',
          value: 'linear-gradient(rgb(1, 2, 3), rgb(1, 2, 3))',
          selector,
          property: 'backgroundImage',
          expected: /linear-gradient/,
        },
      ]);
    }
  });

  it('restyles the description, the details list and the tables in them', async () => {
    const element = await page('description-layout="none"');
    expectTokens(element, root(element), [
      {
        token: '--lumo-description-text-color',
        value: 'rgb(1, 2, 3)',
        selector: '.foxy-product-description',
        property: 'color',
        expected: 'rgb(1, 2, 3)',
      },
      {
        token: '--lumo-panel-background',
        value: 'rgb(4, 5, 6)',
        selector: '.foxy-product-detail-list > div:nth-child(odd)',
        property: 'backgroundColor',
        expected: 'rgb(4, 5, 6)',
      },
      {
        token: '--lumo-panel-background',
        value: 'rgb(4, 5, 6)',
        selector: '.foxy-product-description thead tr',
        property: 'backgroundColor',
        expected: 'rgb(4, 5, 6)',
      },
      {
        token: '--lumo-panel-divider-color',
        value: 'rgb(7, 8, 9)',
        selector: '.foxy-product-description tbody tr',
        property: 'borderTopColor',
        expected: 'rgb(7, 8, 9)',
      },
    ]);
  });

  it('restyles the options panel', async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}"`);
    expectTokens(element, root(element), [
      {
        token: '--lumo-panel-background',
        value: 'rgb(4, 5, 6)',
        selector: '.foxy-product-choices',
        property: 'backgroundColor',
        expected: 'rgb(4, 5, 6)',
      },
    ]);
  });

  it('restyles tabs', async () => {
    const element = await page('description-layout="tabs"');
    expectTokens(element, root(element), [
      {
        token: '--lumo-panel-header-background',
        value: 'rgb(4, 5, 6)',
        selector: '.foxy-product-tablist',
        property: 'backgroundColor',
        expected: 'rgb(4, 5, 6)',
      },
      {
        token: '--lumo-panel-divider-color',
        value: 'rgb(7, 8, 9)',
        selector: '.foxy-product-tablist',
        property: 'boxShadow',
        expected: 'rgb(7, 8, 9) 0px -1px 0px 0px inset',
      },
      {
        token: '--lumo-description-text-color',
        value: 'rgb(1, 2, 3)',
        selector: '.foxy-product-sections',
        property: 'color',
        expected: 'rgb(1, 2, 3)',
      },
      {
        token: '--lumo-card-padding',
        value: '33px',
        selector: '.foxy-product-sections',
        property: 'paddingLeft',
        expected: '33px',
      },
    ]);
  });

  it('restyles an accordion', async () => {
    const element = await page('description-layout="accordion"');
    expectTokens(element, root(element), [
      {
        token: '--lumo-panel-header-background',
        value: 'rgb(4, 5, 6)',
        selector: '.foxy-product-section summary',
        property: 'backgroundColor',
        expected: 'rgb(4, 5, 6)',
      },
      {
        token: '--lumo-panel-divider-color',
        value: 'rgb(7, 8, 9)',
        selector: '.foxy-product-section + .foxy-product-section',
        property: 'borderTopColor',
        expected: 'rgb(7, 8, 9)',
      },
      {
        token: '--lumo-field-chevron-color',
        value: 'rgb(1, 2, 3)',
        selector: '.foxy-product-section summary',
        pseudo: '::after',
        property: 'backgroundColor',
        expected: 'rgb(1, 2, 3)',
      },
    ]);
  });

  it('follows the core tokens when no part token is set', async () => {
    const element = await page('description-layout="tabs"');
    expectTokens(element, root(element), [
      {
        token: '--lumo-base-color',
        value: 'rgb(10, 20, 30)',
        selector: '.foxy-product-main',
        property: 'backgroundColor',
        expected: 'rgb(10, 20, 30)',
      },
      {
        token: '--lumo-contrast-10pct',
        value: 'rgb(7, 8, 9)',
        selector: '.foxy-product-tablist',
        property: 'boxShadow',
        expected: 'rgb(7, 8, 9) 0px -1px 0px 0px inset',
      },
      {
        token: '--lumo-body-text-color',
        value: 'rgb(1, 2, 3)',
        selector: '.foxy-product-sections',
        property: 'color',
        expected: 'rgb(1, 2, 3)',
      },
      {
        token: '--lumo-header-text-color',
        value: 'rgb(4, 5, 6)',
        selector: '.foxy-product-summary .foxy-product-price',
        property: 'color',
        expected: 'rgb(4, 5, 6)',
      },
    ]);
  });
});
