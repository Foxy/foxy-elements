import { expect } from '@open-wc/testing';
import { stub as sinonStub } from 'sinon';
import type { SinonStub } from 'sinon';
import {
  choose,
  clearFoxy2,
  commit,
  computedColor,
  expectTokens,
  listenLikeFoxy2,
  mountHtml,
  recordSubmits,
  requestUrl,
  setFoxy2,
  settle,
  typeInto,
  unmount,
  until,
} from '../lib/foxy2-test-utils';
import {
  FIXTURE_STORE,
  legacyParent,
  plainMug,
  productHref,
  stubCatalog,
  teeParent,
} from '../lib/fixtures';
import type { CatalogStub } from '../lib/fixtures';
import { clearLookCache } from '../lib/look';
import type { FetchEvent } from '../../public/NucleonElement/FetchEvent';
import { themes } from '../lib/themes';
import type { ProductForm } from './ProductForm';
import './index';

let stub: CatalogStub | undefined;
let warn: SinonStub | undefined;
let styles: HTMLStyleElement | undefined;

// Mounted with drop-downs unless `attributes` names another style: the
// parser keeps the first of a repeated attribute.
async function mount(attributes: string, inner = ''): Promise<ProductForm> {
  stub ??= stubCatalog();
  const element = await mountHtml<ProductForm>(
    `<foxy-product-form lang="en-US" currency="USD" ${attributes} option-style="select">${inner}</foxy-product-form>`,
    'foxy-product-form'
  );
  await until(() => element.shadowRoot!.querySelector('.foxy-product-controls') !== null);
  return element;
}

const root = (element: ProductForm) => element.shadowRoot!;
const control = <T extends HTMLElement = HTMLSelectElement>(
  element: ProductForm,
  label: string
) => {
  const found = Array.from(root(element).querySelectorAll('label')).find(l =>
    l.textContent!.startsWith(label)
  )!;
  return root(element).querySelector<T>(`#${CSS.escape(found.htmlFor)}`)!;
};
const items = (select: HTMLSelectElement) => Array.from(select.options).map(o => o.text.trim());
const addButton = (element: ProductForm) =>
  root(element).querySelector<HTMLButtonElement>('button[type=submit]')!;
const buttonText = (element: ProductForm) => addButton(element).textContent!.trim();
const price = (element: ProductForm) =>
  root(element).querySelector('.foxy-product-summary .foxy-product-price')!.textContent!.trim();
const note = (element: ProductForm) =>
  root(element).querySelector('.foxy-product-note')?.textContent?.trim();

/** Clicks the add button and returns the fields of the cart form it sent, or `null` if it sent none. */
function sent(element: ProductForm, recorder: ReturnType<typeof recordSubmits>): string[] | null {
  const before = recorder.submits.length;
  addButton(element).click();
  return recorder.submits.length > before
    ? recorder.submits[recorder.submits.length - 1].fields
    : null;
}

afterEach(() => {
  stub?.restore();
  stub = undefined;
  warn?.restore();
  warn = undefined;
  styles?.remove();
  styles = undefined;
  unmount();
  clearFoxy2();
  delete window.dataLayer;
});

describe('foxy-product-form', () => {
  it('loads the product its href names', async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}"`);
    expect(root(element).querySelector('h2')?.textContent).to.equal('Organic Cotton Tee');
    expect(stub!.requests).to.deep.equal(['/s/products/TEE-ORG']);
  });

  it("shows the merchant's content through the slot until the product loads, then renders its own", async () => {
    stub = stubCatalog();
    const element = await mountHtml<ProductForm>(
      `<foxy-product-form href="${productHref(
        'TEE-ORG'
      )}"><p>Loading the tee</p></foxy-product-form>`,
      'foxy-product-form'
    );
    const slot = root(element).querySelector('slot')!;
    expect(slot.assignedElements().map(node => node.textContent)).to.deep.equal([
      'Loading the tee',
    ]);
    expect(root(element).querySelector('form')).to.be.null;

    await until(() => root(element).querySelector('.foxy-product-controls') !== null);
    expect(root(element).querySelector('slot')).to.be.null;
    expect(root(element).querySelector('h2')?.textContent).to.equal('Organic Cotton Tee');
    expect(root(element).querySelector('.foxy-product-brand')?.textContent).to.equal('Foxy Goods');
    // The merchant's content is still in the page, but nothing shows it.
    expect(element.querySelector('p')?.assignedSlot).to.be.null;
  });

  it('keeps the fallback and warns once for a 404 and for a network failure', async () => {
    stub = stubCatalog();
    const stubbed = window.fetch;
    window.fetch = (input, init) =>
      requestUrl(input) === productHref('TEE-ORG')
        ? Promise.reject(new TypeError('Failed to fetch'))
        : stubbed(input, init);
    warn = sinonStub(console, 'warn');
    const missing = await mountHtml<ProductForm>(
      `<foxy-product-form href="${productHref('NOPE-1')}"><p>Not here</p></foxy-product-form>`,
      'foxy-product-form'
    );
    const unread = await mountHtml<ProductForm>(
      `<foxy-product-form href="${productHref('TEE-ORG')}"><p>Back soon</p></foxy-product-form>`,
      'foxy-product-form'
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
      expect(root(element).querySelector('.foxy-product-controls')).to.be.null;
    }
    const said = warn.getCalls().map(call => String(call.args[0]));
    expect(
      said.filter(text => text.includes(`No product at ${productHref('NOPE-1')}`))
    ).to.have.lengthOf(1);
    expect(said.filter(text => text.includes(productHref('TEE-ORG')))).to.have.lengthOf(1);

    // Rendering again says nothing new.
    missing.requestUpdate();
    unread.requestUpdate();
    await missing.updateComplete;
    await unread.updateComplete;
    expect(warn.callCount).to.equal(said.length);
  });

  it("keeps the merchant's content, and asks for nothing, when it has no href", async () => {
    stub = stubCatalog();
    const element = await mountHtml<ProductForm>(
      `<foxy-product-form><p>No product yet</p></foxy-product-form>`,
      'foxy-product-form'
    );
    await settle();
    expect(root(element).querySelector('slot')!.assignedElements()[0].textContent).to.equal(
      'No product yet'
    );
    expect(stub.requests).to.deep.equal([]);
  });

  it('shows the price in the add button only when there is room for it beside the label', async () => {
    const element = await mount(`href="${productHref('MUG-ENM-WHT')}"`);
    const box = (selector: string) =>
      root(element).querySelector(selector)!.getBoundingClientRect();
    const priceShown = () =>
      box('.foxy-product-button-price').top < box('.foxy-product-button-text').bottom;
    expect(priceShown()).to.be.true;
    element.style.width = '220px';
    expect(priceShown()).to.be.false;
    expect(buttonText(element)).to.equal('Add to cart · $16.40');
  });

  it("chooses nothing for the shopper, and says what's missing", async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}"`);
    const recorder = recordSubmits();
    expect(price(element)).to.equal('$24.95 – $26.95');
    expect(buttonText(element)).to.equal('Choose a colour');
    expect(addButton(element).disabled).to.be.true;

    await choose(element, control(element, 'Colour'), 'Black');
    expect(buttonText(element)).to.equal('Choose a size');

    await choose(element, control(element, 'Size'), '2XL');
    expect(buttonText(element)).to.equal('Add to cart · $26.95');
    expect(addButton(element).disabled).to.be.false;
    expect(price(element)).to.equal('$26.95');
    expect(sent(element, recorder)).to.deep.equal([
      'sku=TEE-ORG',
      'color=Black',
      'size=2XL',
      'gift_wrap=No',
    ]);
    recorder.stop();
  });

  it('leaves out combinations with no variant and marks sold-out ones, which can not be chosen', async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}" value="color=Black"`);
    expect(items(control(element, 'Colour'))).to.deep.equal([
      'Choose a colour',
      'Black',
      'Natural (undyed)',
      'Moss (sold out)',
    ]);
    // With Black chosen: L doesn't exist, M is sold out.
    const size = control(element, 'Size');
    expect(items(size)).to.deep.equal([
      'Choose a size',
      'S · $24.95',
      'M (sold out) · $24.95',
      '2XL · $26.95',
    ]);
    expect(size.options[2].disabled).to.be.true;
    expect(control(element, 'Colour').options[3].disabled).to.be.true;
  });

  it('drops a later choice the new one rules out', async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}" value="color=Black&size=S"`);
    const recorder = recordSubmits();
    expect(sent(element, recorder)!.slice(0, 3)).to.deep.equal([
      'sku=TEE-ORG',
      'color=Black',
      'size=S',
    ]);
    await choose(element, control(element, 'Colour'), 'Natural');
    // S doesn't come in Natural, so the shopper chooses a size again.
    expect(items(control(element, 'Size'))).to.deep.equal(['Choose a size', 'M', 'L']);
    expect(control(element, 'Size').value).to.equal('');
    expect(buttonText(element)).to.equal('Choose a size');
    recorder.stop();
  });

  it('starts from preselected values, matched without regard to case', async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}" value="color=natural&size=m"`);
    const recorder = recordSubmits();
    expect(sent(element, recorder)!.slice(0, 3)).to.deep.equal([
      'sku=TEE-ORG',
      'color=Natural',
      'size=M',
    ]);
    recorder.stop();
    expect(note(element)).to.equal('Only 4 left');
  });

  it("offers the chosen variant's modifiers, not the parent's", async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}"`);
    const recorder = recordSubmits();
    // Before a variant is chosen: what the parent declares.
    expect(control(element, 'Gift wrap')).to.exist;

    await choose(element, control(element, 'Colour'), 'Natural');
    await choose(element, control(element, 'Size'), 'L');
    // Natural L has a monogram instead of gift wrap.
    expect(
      Array.from(root(element).querySelectorAll('.foxy-product-field-label')).map(l =>
        l.textContent!.replace(/\s+/g, ' ').trim()
      )
    ).to.deep.equal(['Colour', 'Size', 'Monogram (optional, +$5.00)']);
    expect(sent(element, recorder)).to.deep.equal(['sku=TEE-ORG', 'color=Natural', 'size=L']);

    await typeInto(element, control<HTMLInputElement>(element, 'Monogram'), 'JF');
    expect(sent(element, recorder)).to.deep.equal([
      'sku=TEE-ORG',
      'color=Natural',
      'size=L',
      'monogram=JF',
    ]);
    expect(buttonText(element)).to.equal('Add to cart · $29.95');
    expect(root(element).querySelector('.foxy-product-counter')?.textContent?.trim()).to.equal(
      '2 / 3'
    );

    await choose(element, control(element, 'Size'), 'M');
    expect(sent(element, recorder)).to.deep.equal([
      'sku=TEE-ORG',
      'color=Natural',
      'size=M',
      'gift_wrap=No',
    ]);
    recorder.stop();
  });

  it('presets modifiers from value, which the shopper can still change, ignoring what the cart would refuse', async () => {
    const element = await mount(
      `href="${productHref('MUG-ENM-ENGRAVE')}" value="engraving=JF&gift_wrap=yes"`
    );
    const recorder = recordSubmits();
    expect(control<HTMLInputElement>(element, 'Engraving').value).to.equal('JF');
    expect(control(element, 'Gift wrap').value).to.equal('Yes');
    expect(buttonText(element)).to.equal('Add to cart · $32.00');
    expect(sent(element, recorder)).to.deep.equal([
      'sku=MUG-ENM-ENGRAVE',
      'engraving=JF',
      'gift_wrap=Yes',
    ]);
    recorder.stop();

    await choose(element, control(element, 'Gift wrap'), 'No');
    expect(buttonText(element)).to.equal('Add to cart · $27.50');

    element.setAttribute('value', `engraving=${'x'.repeat(21)}&gift_wrap=Maybe`);
    await element.updateComplete;
    expect(control<HTMLInputElement>(element, 'Engraving').value).to.equal('');
    expect(control(element, 'Gift wrap').value).to.equal('No');
  });

  it('starts an optional choice on its first value and adds no None', async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}"`);
    const giftWrap = control(element, 'Gift wrap');
    expect(items(giftWrap)).to.deep.equal(['No thanks', 'Wrap it +$4.50']);
    expect(giftWrap.value).to.equal('No');
  });

  it('sends only what the cart allows', async () => {
    const element = await mount(
      `href="${productHref('TEE-ORG')}" value="color=Black&size=2XL" show-quantity`
    );
    const recorder = recordSubmits();
    await choose(element, control(element, 'Gift wrap'), 'Yes');
    await commit(element, control<HTMLInputElement>(element, 'Quantity'), '2');
    expect(sent(element, recorder)).to.deep.equal([
      'sku=TEE-ORG',
      'color=Black',
      'size=2XL',
      'gift_wrap=Yes',
      'quantity=2',
    ]);
    recorder.stop();
    // The visible controls have no action, so nothing of theirs reaches the cart.
    expect(root(element).querySelector('.foxy-product-controls')!.hasAttribute('action')).to.be
      .false;
  });

  it("adds through a hidden form in the page's body, which 2.0's delegated submit handler takes over and which is gone once submitted", async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}" value="color=Black&size=2XL"`);
    const recorder = recordSubmits();
    const foxy2 = listenLikeFoxy2(FIXTURE_STORE);
    expect(document.querySelector('form[action]')).to.be.null;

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
    expect(element.shadowRoot!.querySelector('form[action]')).to.be.null;
  });

  it('can not add a product that is sold out', async () => {
    stub = stubCatalog([
      {
        ...teeParent,
        is_in_stock: false,
        _embedded: {
          variants: teeParent._embedded!.variants!.map(v => ({ ...v, is_in_stock: false })),
        },
      },
    ]);
    const element = await mount(`href="${productHref('TEE-ORG')}" value="color=Black&size=S"`);
    const recorder = recordSubmits();
    expect(buttonText(element)).to.equal('Sold out');
    expect(addButton(element).disabled).to.be.true;
    expect(note(element)).to.equal('Sold out');
    // The sold-out preselection isn't kept.
    expect(control(element, 'Colour').value).to.equal('');
    expect(sent(element, recorder)).to.be.null;
    recorder.stop();
  });

  it('asks for a required modifier before adding', async () => {
    const element = await mount(`href="${productHref('MUG-ENM-ENGRAVE')}"`);
    const recorder = recordSubmits();
    const input = control<HTMLInputElement>(element, 'Engraving');
    expect(
      root(element)
        .querySelector('.foxy-product-field-label')
        ?.textContent?.replace(/\s+/g, ' ')
        .trim()
    ).to.equal('Engraving (required, +$6.00)');
    expect(input.maxLength).to.equal(20);
    expect(input.placeholder).to.equal('Up to 20 characters');

    expect(sent(element, recorder)).to.be.null;
    await settle();
    expect(
      root(element).querySelector('.foxy-product-error:not([hidden])')?.textContent?.trim()
    ).to.equal('Fill this in to add it to the cart.');
    expect(input.getAttribute('aria-invalid')).to.equal('true');
    expect(root(element).activeElement).to.equal(input);

    await typeInto(element, input, 'Joey');
    expect(sent(element, recorder)).to.deep.equal([
      'sku=MUG-ENM-ENGRAVE',
      'engraving=Joey',
      'gift_wrap=No',
    ]);
    recorder.stop();
    expect(price(element)).to.equal('$27.50 $30.00');
  });

  it('refuses a modifier that is too long', async () => {
    const element = await mount(`href="${productHref('MUG-ENM-ENGRAVE')}"`);
    const recorder = recordSubmits();
    const input = control<HTMLInputElement>(element, 'Engraving');
    // The input's maxlength stops typing; a value set by script, or an autofill, can still be longer.
    await typeInto(element, input, 'x'.repeat(21));
    expect(sent(element, recorder)).to.be.null;
    await settle();
    expect(
      root(element).querySelector('.foxy-product-error:not([hidden])')?.textContent?.trim()
    ).to.equal('Must be 20 characters or fewer.');
    recorder.stop();
  });

  it("keeps the shopper's typing and focus while the price follows it", async () => {
    const element = await mount(`href="${productHref('MUG-ENM-ENGRAVE')}"`);
    const input = control<HTMLInputElement>(element, 'Engraving');
    input.focus();
    await typeInto(element, input, 'Jo');
    expect(control<HTMLInputElement>(element, 'Engraving')).to.equal(input);
    expect(root(element).activeElement).to.equal(input);
    expect(buttonText(element)).to.equal('Add to cart · $27.50');
  });

  it("lists a parent's variants by name when it has no options", async () => {
    const element = await mount(`href="${productHref('SOCK-WOOL')}"`);
    const recorder = recordSubmits();
    expect(items(control(element, 'Choose one'))).to.deep.equal([
      'Merino Hiking Socks - Small',
      'Merino Hiking Socks - Medium (sold out)',
      'Merino Hiking Socks - Large',
    ]);
    expect(sent(element, recorder)).to.deep.equal(['sku=SOCK-WOOL-S']);
    recorder.stop();
    expect(price(element)).to.equal('$18.00');
  });

  it('labels a modifier named "variant" with its own field, not the list of variants', async () => {
    const note = { name: 'variant', label: 'Gift note', type: 'text' as const };
    const [small, ...rest] = legacyParent._embedded!.variants!;
    stub = stubCatalog([
      {
        ...legacyParent,
        _embedded: {
          variants: [{ ...small, definition: { ...small.definition, modifiers: [note] } }, ...rest],
        },
      },
    ]);
    const element = await mount(`href="${productHref('SOCK-WOOL')}"`);
    expect(control(element, 'Gift note').tagName).to.equal('INPUT');
    expect(control(element, 'Choose one').tagName).to.equal('SELECT');
  });

  it('offers options as buttons with option-style="buttons", with a swatch for each colour', async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}" option-style="buttons"`);
    expect(
      Array.from(root(element).querySelectorAll('legend')).map(l => l.textContent!.trim())
    ).to.deep.equal(['Colour', 'Size']);
    const swatches = Array.from(
      root(element).querySelectorAll<HTMLElement>('.foxy-product-swatch-dot')
    );
    expect(swatches.map(dot => dot.style.backgroundColor)).to.contain('rgb(29, 29, 31)');
    root(element).querySelector<HTMLElement>('.foxy-product-swatch')!.click();
    await element.updateComplete;
    expect(buttonText(element)).to.equal('Choose a size');
  });

  it('lists options as rows with option-style="rows", pricing a value once it has one price', async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}" option-style="rows"`);
    const recorder = recordSubmits();
    const rows = (legend: string) =>
      Array.from(root(element).querySelectorAll('fieldset'))
        .find(set => set.querySelector('legend')!.textContent === legend)!
        .querySelectorAll<HTMLLabelElement>('.foxy-product-row');
    rows('Colour')[0].click();
    await element.updateComplete;
    const sizes = Array.from(rows('Size'));
    expect(sizes.every(row => row.querySelector('.foxy-product-row-price'))).to.be.true;
    sizes[0].click();
    await element.updateComplete;
    expect(addButton(element).disabled).to.be.false;
    expect(sent(element, recorder)![0]).to.equal('sku=TEE-ORG');
    recorder.stop();
  });

  it("caps the quantity at what's in stock", async () => {
    const element = await mount(`href="${productHref('MUG-ENM-WHT')}" show-quantity`);
    const recorder = recordSubmits();
    await commit(element, control<HTMLInputElement>(element, 'Quantity'), '8');
    expect(sent(element, recorder)).to.deep.equal(['sku=MUG-ENM-WHT', 'quantity=3']);
    recorder.stop();
    expect(buttonText(element)).to.equal('Add to cart · $49.20');
    expect(note(element)).to.equal('Only 3 left');
  });

  it('steps the quantity with its buttons', async () => {
    const element = await mount(`href="${productHref('MUG-ENM-WHT')}" show-quantity`);
    const recorder = recordSubmits();
    const more = root(element).querySelector<HTMLButtonElement>(
      'button[aria-label="Increase quantity"]'
    )!;
    const fewer = root(element).querySelector<HTMLButtonElement>(
      'button[aria-label="Decrease quantity"]'
    )!;
    expect(fewer.disabled).to.be.true;
    more.click();
    await element.updateComplete;
    expect(sent(element, recorder)).to.deep.equal(['sku=MUG-ENM-WHT', 'quantity=2']);
    recorder.stop();
  });

  it('has no quantity field unless asked for one', async () => {
    const element = await mount(`href="${productHref('MUG-ENM-WHT')}"`);
    expect(root(element).querySelector('.foxy-product-stepper')).to.be.null;
  });

  it("takes the look from attributes and the button's text from label", async () => {
    const element = await mount(
      `href="${productHref(
        'MUG-ENM-WHT'
      )}" button-color="rgb(11, 93, 59)" button-radius="6" label="Add to bag"`
    );
    expect(getComputedStyle(addButton(element)).backgroundColor).to.equal('rgb(11, 93, 59)');
    expect(getComputedStyle(addButton(element)).borderRadius).to.equal('6px');
    expect(buttonText(element)).to.equal('Add to bag · $16.40');
  });

  it('changes its look, button text and option style where it stands, without asking the catalog again', async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}" value="color=Black&size=S"`);
    await settle();
    const recorder = recordSubmits();
    const requests = stub!.requests.length;
    const name = root(element).querySelector('.foxy-product-name');
    const card = root(element).querySelector('.foxy-product-form');
    const form = root(element).querySelector('.foxy-product-controls');

    for (const [attribute, value] of [
      ['theme', 'dark'],
      ['button-color', '#0b5d3b'],
      ['button-text-color', '#fffbe6'],
      ['button-radius', '2'],
      ['text-color', '#7a1f1f'],
      ['accent-color', '#0057d9'],
      ['font', 'serif'],
      ['label', 'Add to bag'],
      ['option-style', 'buttons'],
    ]) {
      element.setAttribute(attribute, value);
    }
    window.dispatchEvent(
      new CustomEvent('foxy-product-settings', {
        detail: {
          store: FIXTURE_STORE,
          settings: { low_stock_threshold: 20 },
        },
      })
    );
    await element.updateComplete;

    const style = getComputedStyle(addButton(element));
    expect(style.backgroundColor).to.equal('rgb(11, 93, 59)');
    expect(style.color).to.equal('rgb(255, 251, 230)');
    expect(style.borderRadius).to.equal('2px');
    expect(getComputedStyle(element).fontFamily).to.contain('Georgia');
    expect(getComputedStyle(name!).color).to.equal('rgb(122, 31, 31)');
    expect(getComputedStyle(card!).backgroundColor).to.equal(
      computedColor(themes.dark['--lumo-base-color'])
    );
    expect(buttonText(element)).to.equal('Add to bag · $24.95');
    expect(root(element).querySelectorAll('.foxy-product-swatch')).to.have.lengthOf(3);
    // The store's new threshold says so of the 17 left.
    expect(note(element)).to.equal('Only 17 left');

    // The same nodes, the shopper's choices kept, and no request.
    expect(root(element).querySelector('.foxy-product-name')).to.equal(name);
    expect(root(element).querySelector('.foxy-product-form')).to.equal(card);
    expect(root(element).querySelector('.foxy-product-controls')).to.equal(form);
    expect(sent(element, recorder)).to.deep.equal([
      'sku=TEE-ORG',
      'color=Black',
      'size=S',
      'gift_wrap=No',
    ]);
    recorder.stop();
    expect(stub!.requests).to.have.lengthOf(requests);

    element.removeAttribute('label');
    await element.updateComplete;
    expect(buttonText(element)).to.equal('Add to cart · $24.95');
  });

  it('shows every price in the currency the catalog says it is in, not the one the page wants', async () => {
    // The page wants CAD, which no product has a price in; the catalog's prices are in USD.
    stub = stubCatalog();
    const element = await mountHtml<ProductForm>(
      `<div currency="CAD"><foxy-product-form lang="en-US" href="${productHref(
        'TEE-ORG'
      )}" option-style="select"></foxy-product-form></div>`,
      'foxy-product-form'
    );
    await until(() => root(element).querySelector('.foxy-product-controls') !== null);
    expect(price(element)).to.equal('$24.95 – $26.95');
    await choose(element, control(element, 'Colour'), 'Black');
    expect(items(control(element, 'Size'))).to.contain('2XL · $26.95');
    await choose(element, control(element, 'Size'), '2XL');
    expect(buttonText(element)).to.equal('Add to cart · $26.95');
    expect(items(control(element, 'Gift wrap'))).to.deep.equal(['No thanks', 'Wrap it +$4.50']);
  });

  it('reports the product as viewed once, and an add with the chosen variant, quantity and value', async () => {
    const handlers: Record<string, () => void> = {};
    setFoxy2({
      json: { item_count: 1 },
      client: { on: (event: string, handler: () => void) => (handlers[event] = handler) },
    });
    stub = stubCatalog();
    stub.look = { analytics: true };
    const viewed = sinonStub();
    document.body.addEventListener('foxy-product:view-item', viewed);
    const element = await mount(`href="${productHref('TEE-ORG')}" show-quantity`);
    await until(() => handlers['cart-submit.done'] !== undefined);
    await settle();
    expect(window.dataLayer).to.deep.equal([
      { ecommerce: null },
      {
        event: 'view_item',
        ecommerce: {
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
        },
      },
    ]);

    const recorder = recordSubmits();
    await choose(element, control(element, 'Colour'), 'Black');
    await choose(element, control(element, 'Size'), '2XL');
    await choose(element, control(element, 'Gift wrap'), 'Yes');
    await commit(element, control<HTMLInputElement>(element, 'Quantity'), '2');
    element.setAttribute('label', 'Add to bag');
    await element.updateComplete;
    addButton(element).click();
    // The cart refused it: nothing is reported.
    handlers['cart-submit.done']();
    await settle();
    expect(window.dataLayer).to.have.lengthOf(2);

    addButton(element).click();
    recorder.stop();
    (window as unknown as { FC: { json: { item_count: number } } }).FC.json.item_count = 3;
    handlers['cart-submit.done']();
    await settle();
    expect(window.dataLayer!.slice(2)).to.deep.equal([
      { ecommerce: null },
      {
        event: 'add_to_cart',
        ecommerce: {
          currency: 'USD',
          value: 62.9,
          items: [
            {
              item_id: 'TEE-ORG',
              item_name: 'Organic Cotton Tee',
              item_variant: 'TEE-ORG-BLK-2XL',
              item_brand: 'Foxy Goods',
              price: 31.45,
              quantity: 2,
            },
          ],
        },
      },
    ]);
    // Choosing a variant, and every re-render, left it at one view.
    expect(viewed.callCount).to.equal(1);
    document.body.removeEventListener('foxy-product:view-item', viewed);
  });

  it('lets one rule restyle the price and the list price through Lumo variables', async () => {
    styles = document.createElement('style');
    styles.textContent =
      'foxy-product-form { --lumo-header-text-color: rgb(180, 83, 9); --lumo-secondary-text-color: rgb(20, 20, 200); }';
    document.head.append(styles);
    const element = await mount(`href="${productHref('MUG-ENM-WHT')}"`);
    const shown = root(element).querySelector('.foxy-product-summary .foxy-product-price')!;
    const was = shown.querySelector('.foxy-product-list-price')!;
    expect(getComputedStyle(shown).color).to.equal('rgb(180, 83, 9)');
    expect(getComputedStyle(was).color).to.equal('rgb(20, 20, 200)');
  });

  it('can be restyled through its variables', async () => {
    const element = await mount(`href="${productHref('MUG-ENM-WHT')}"`);
    element.style.setProperty('--lumo-primary-contrast-color', 'rgb(250, 240, 200)');
    expect(getComputedStyle(addButton(element)).color).to.equal('rgb(250, 240, 200)');
  });

  it('offers a long list of plain values in a drop-down even as buttons', async () => {
    const sizes = ['5', '5.5', '6', '6.5', '7', '7.5', '8', '8.5', '9'];
    const options = [{ name: 'size', label: 'Size', values: sizes.map(value => ({ value })) }];
    const variants = sizes.map((size, index) => ({
      ...teeParent._embedded!.variants![0],
      sku: `SHOE-${index}`,
      option_values: { size },
      definition: { ...teeParent._embedded!.variants![0].definition, options },
    }));
    stub = stubCatalog([
      { ...teeParent, definition: { ...teeParent.definition, options }, _embedded: { variants } },
    ]);
    const element = await mountHtml<ProductForm>(
      `<foxy-product-form lang="en-US" href="${productHref(
        'TEE-ORG'
      )}" option-style="buttons"></foxy-product-form>`,
      'foxy-product-form'
    );
    await until(() => root(element).querySelector('.foxy-product-controls') !== null);
    expect(items(control(element, 'Size'))).to.have.lengthOf(10);
    expect(root(element).querySelector('.foxy-product-pill')).to.be.null;
  });

  it('exposes its card, name, price, controls and button as parts', async () => {
    const element = await mount(`href="${productHref('MUG-ENM-WHT')}"`);
    for (const part of ['form', 'name', 'brand', 'price', 'note', 'controls', 'button']) {
      expect(root(element).querySelector(`[part~="${part}"]`), part).to.exist;
    }
  });
});

describe("foxy-product-form's requests", () => {
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });

  const nameOf = (element: ProductForm) => root(element).querySelector('h2')?.textContent;

  it('makes one request for two elements with the same href', async () => {
    stub = stubCatalog();
    const first = await mountHtml<ProductForm>(
      `<foxy-product-form href="${productHref('TEE-ORG')}"></foxy-product-form>`,
      'foxy-product-form'
    );
    const second = await mountHtml<ProductForm>(
      `<foxy-product-form href="${productHref('TEE-ORG')}"></foxy-product-form>`,
      'foxy-product-form'
    );
    expect(first).to.not.equal(second);
    await until(() => nameOf(first) === 'Organic Cotton Tee' && nameOf(second) === nameOf(first));
    expect(stub.requests).to.deep.equal(['/s/products/TEE-ORG']);
  });

  it('sends its requests to a host that handles fetch events, the look included', async () => {
    clearLookCache();
    const fetch = sinonStub(window, 'fetch').rejects(new TypeError('Not this way'));
    const heard: string[] = [];
    const host = document.createElement('div');
    host.addEventListener('fetch', event => {
      const { request } = event as FetchEvent;
      heard.push(`${request.method} ${request.url} ${request.headers.get('FOXY-API-VERSION')}`);
      const body = request.url.endsWith('/store/settings') ? { low_stock_threshold: 5 } : teeParent;
      (event as FetchEvent).respondWith(Promise.resolve(json(body)));
    });
    document.body.append(host);
    try {
      // Given its href before it is on the page, as a script or a template does.
      const element = document.createElement('foxy-product-form') as ProductForm;
      element.setAttribute('href', productHref('TEE-ORG'));
      host.append(element);
      await until(() => nameOf(element) === 'Organic Cotton Tee');
      await settle();
      expect(fetch.called).to.be.false;
      expect(heard.sort()).to.deep.equal([
        `GET ${productHref('TEE-ORG')} 1`,
        `GET https://${FIXTURE_STORE}/s/products/store/settings 1`,
      ]);
    } finally {
      fetch.restore();
      clearLookCache();
    }
  });

  it('shows only the product of its latest href', async () => {
    clearLookCache();
    const fetch = sinonStub(window, 'fetch').rejects(new TypeError('Not this way'));
    const tee: { answer?: () => void } = {};
    const host = document.createElement('div');
    host.addEventListener('fetch', event => {
      const { request } = event as FetchEvent;
      if (request.url.endsWith('/store/settings')) {
        (event as FetchEvent).respondWith(Promise.resolve(json({})));
      } else if (request.url === productHref('TEE-ORG')) {
        // The first product answers last.
        const answer = new Promise<Response>(
          resolve => (tee.answer = () => resolve(json(teeParent)))
        );
        (event as FetchEvent).respondWith(answer);
      } else {
        (event as FetchEvent).respondWith(Promise.resolve(json(plainMug)));
      }
    });
    document.body.append(host);
    try {
      const element = document.createElement('foxy-product-form') as ProductForm;
      host.append(element);
      element.setAttribute('href', productHref('TEE-ORG'));
      await until(() => tee.answer !== undefined);
      element.setAttribute('href', productHref('MUG-ENM-WHT'));
      await until(() => nameOf(element) === 'Enamel Camp Mug, White');
      tee.answer!();
      await settle(50);
      expect(nameOf(element)).to.equal('Enamel Camp Mug, White');
      expect(element.product?.sku).to.equal('MUG-ENM-WHT');
    } finally {
      fetch.restore();
      clearLookCache();
    }
  });

  it("takes the page's settings for its store whatever the case of the host they name", async () => {
    clearLookCache();
    const asked: string[] = [];
    const fetch = sinonStub(window, 'fetch').callsFake(async input => {
      const url = input instanceof Request ? input.url : String(input);
      asked.push(url);
      return url.endsWith('/store/settings') ? json({}) : json(teeParent);
    });
    try {
      window.dispatchEvent(
        new CustomEvent('foxy-product-settings', {
          detail: {
            store: 'Shop.Example.com',
            settings: { theme: { tokens: { 'primary-color': '#9a3412' }, custom_css: null } },
          },
        })
      );
      const element = await mountHtml<ProductForm>(
        `<foxy-product-form href="https://Shop.Example.com/s/products/TEE-ORG" store-theme></foxy-product-form>`,
        'foxy-product-form'
      );
      await until(() => nameOf(element) === 'Organic Cotton Tee');
      await until(
        () =>
          getComputedStyle(element).getPropertyValue('--lumo-primary-color').trim() === '#9a3412'
      );
      await settle();
      expect(asked.filter(url => url.endsWith('/store/settings'))).to.deep.equal([]);
    } finally {
      fetch.restore();
      clearLookCache();
      document.head.querySelectorAll('style[data-foxy-store-theme]').forEach(s => s.remove());
    }
  });

  it("keeps the theme of its latest href's store when the old store's look answers last", async () => {
    clearLookCache();
    const fetch = sinonStub(window, 'fetch').rejects(new TypeError('Not this way'));
    const oldStore = productHref('TEE-ORG');
    const newStore = 'https://other.example.com/s/products/TEE-ORG';
    let answerOldLook: () => void = () => undefined;
    const host = document.createElement('div');
    host.addEventListener('fetch', event => {
      const { request } = event as FetchEvent;
      if (request.url === `https://${FIXTURE_STORE}/s/products/store/settings`) {
        const look = json({ theme: { tokens: { 'primary-color': '#9a3412' }, custom_css: null } });
        (event as FetchEvent).respondWith(
          new Promise(resolve => (answerOldLook = () => resolve(look)))
        );
      } else if (request.url.endsWith('/store/settings')) {
        const look = json({ theme: { tokens: { 'primary-color': '#0f766e' }, custom_css: null } });
        (event as FetchEvent).respondWith(Promise.resolve(look));
      } else {
        (event as FetchEvent).respondWith(Promise.resolve(json(teeParent)));
      }
    });
    document.body.append(host);
    const primaryColor = (element: HTMLElement) =>
      getComputedStyle(element).getPropertyValue('--lumo-primary-color').trim();
    try {
      const element = document.createElement('foxy-product-form') as ProductForm;
      element.setAttribute('store-theme', '');
      element.setAttribute('href', oldStore);
      host.append(element);
      await until(() => nameOf(element) === 'Organic Cotton Tee');
      element.setAttribute('href', newStore);
      await until(() => primaryColor(element) === '#0f766e');
      answerOldLook();
      await settle(50);
      expect(primaryColor(element)).to.equal('#0f766e');
    } finally {
      fetch.restore();
      clearLookCache();
      document.head.querySelectorAll('style[data-foxy-store-theme]').forEach(s => s.remove());
    }
  });

  describe('from a catalog on another scheme and port', () => {
    const href = 'http://localhost:3000/s/products/TEE-ORG';
    const settingsHref = 'http://localhost:3000/s/products/store/settings';
    const primaryColor = (element: HTMLElement) =>
      getComputedStyle(element).getPropertyValue('--lumo-primary-color').trim();

    let asked: string[];
    let fetch: SinonStub;

    beforeEach(() => {
      clearLookCache();
      asked = [];
      fetch = sinonStub(window, 'fetch').callsFake(async input => {
        const url = input instanceof Request ? input.url : String(input);
        asked.push(url);
        if (url === settingsHref) {
          return json({ theme: { tokens: { 'primary-color': '#0f766e' }, custom_css: null } });
        }
        return url === href ? json(teeParent) : json({ message: 'Not found.' }, 404);
      });
    });

    afterEach(() => {
      fetch.restore();
      clearLookCache();
      document.head.querySelectorAll('style[data-foxy-store-theme]').forEach(s => s.remove());
    });

    it('requests its look beside its href, not on https', async () => {
      const element = await mountHtml<ProductForm>(
        `<foxy-product-form href="${href}" store-theme></foxy-product-form>`,
        'foxy-product-form'
      );
      await until(() => nameOf(element) === 'Organic Cotton Tee');
      await until(() => primaryColor(element) === '#0f766e');
      await settle();
      expect(asked.filter(url => url.endsWith('/store/settings'))).to.deep.equal([settingsHref]);
      expect(asked.filter(url => url.startsWith('https:'))).to.deep.equal([]);
    });

    it("takes the page's settings for its href's host, port included", async () => {
      window.dispatchEvent(
        new CustomEvent('foxy-product-settings', {
          detail: {
            store: 'localhost:3000',
            settings: { theme: { tokens: { 'primary-color': '#9a3412' }, custom_css: null } },
          },
        })
      );
      const element = await mountHtml<ProductForm>(
        `<foxy-product-form href="${href}" store-theme></foxy-product-form>`,
        'foxy-product-form'
      );
      await until(() => nameOf(element) === 'Organic Cotton Tee');
      await until(() => primaryColor(element) === '#9a3412');
      await settle();
      expect(asked).to.deep.equal([href]);
    });
  });
});

describe("foxy-product-form's options", () => {
  it("gives each radio its value, or the variant's SKU", async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}" option-style="buttons"`);
    const values = (set: number) => {
      const fieldset = root(element).querySelectorAll('fieldset')[set];
      return Array.from(fieldset.querySelectorAll<HTMLInputElement>('input[type=radio]')).map(
        radio => radio.value
      );
    };
    expect(values(0)).to.deep.equal(['Black', 'Natural', 'Moss']);
    expect(values(1)).to.deep.equal(['S', 'M', 'L', '2XL']);

    stub!.restore();
    stub = undefined;
    unmount();
    const socks = await mount(`href="${productHref('SOCK-WOOL')}" option-style="rows"`);
    expect(
      Array.from(root(socks).querySelectorAll<HTMLInputElement>('input[type=radio]')).map(
        radio => radio.value
      )
    ).to.deep.equal(legacyParent._embedded!.variants!.map(variant => variant.sku));
  });
});

describe("foxy-product-form's part tokens", () => {
  const SHADOW = '0 4px 5px rgb(1, 2, 3)';

  it('restyles the add button, the disabled one included', async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}"`);
    expect(addButton(element).disabled).to.be.true;
    expectTokens(element, root(element), [
      {
        token: '--lumo-button-border',
        value: '3px dashed rgb(1, 2, 3)',
        selector: 'button[type=submit]',
        property: 'borderTopWidth',
        expected: '3px',
      },
      {
        token: '--lumo-button-font-family',
        value: 'Georgia, serif',
        selector: 'button[type=submit]',
        property: 'fontFamily',
        expected: /Georgia/,
      },
      {
        token: '--lumo-button-font-weight',
        value: '700',
        selector: 'button[type=submit]',
        property: 'fontWeight',
        expected: '700',
      },
      {
        token: '--lumo-button-letter-spacing',
        value: '2px',
        selector: 'button[type=submit]',
        property: 'letterSpacing',
        expected: '2px',
      },
      {
        token: '--lumo-button-text-transform',
        value: 'uppercase',
        selector: 'button[type=submit]',
        property: 'textTransform',
        expected: 'uppercase',
      },
      {
        token: '--lumo-button-size',
        value: '60px',
        selector: 'button[type=submit]',
        property: 'minHeight',
        expected: '60px',
      },
      {
        token: '--lumo-button-disabled-background',
        value: 'rgb(9, 8, 7)',
        selector: 'button[type=submit]',
        property: 'backgroundColor',
        expected: 'rgb(9, 8, 7)',
      },
      {
        token: '--lumo-button-disabled-opacity',
        value: '0.4',
        selector: 'button[type=submit]',
        property: 'opacity',
        expected: '0.4',
      },
    ]);
  });

  it('restyles the card', async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}"`);
    expectTokens(element, root(element), [
      {
        token: '--lumo-card-background',
        value: 'rgb(10, 20, 30)',
        selector: '.foxy-product-form',
        property: 'backgroundColor',
        expected: 'rgb(10, 20, 30)',
      },
      {
        token: '--lumo-card-border',
        value: '4px solid rgb(1, 2, 3)',
        selector: '.foxy-product-form',
        property: 'borderTopWidth',
        expected: '4px',
      },
      {
        token: '--lumo-card-border-radius',
        value: '17px',
        selector: '.foxy-product-form',
        property: 'borderTopLeftRadius',
        expected: '17px',
      },
      {
        token: '--lumo-card-box-shadow',
        value: SHADOW,
        selector: '.foxy-product-form',
        property: 'boxShadow',
        expected: /rgb\(1, 2, 3\)/,
      },
      {
        token: '--lumo-card-padding',
        value: '33px',
        selector: '.foxy-product-form',
        property: 'paddingTop',
        expected: '33px',
      },
      {
        token: '--lumo-card-accent-bar',
        value: 'linear-gradient(rgb(1, 2, 3), rgb(1, 2, 3))',
        selector: '.foxy-product-form',
        property: 'backgroundImage',
        expected: /linear-gradient/,
      },
    ]);
  });

  it('takes a token from a wrapper, as a page sets it', async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}"`);
    expectTokens(element.parentElement!, root(element), [
      {
        token: '--lumo-card-border-radius',
        value: '17px',
        selector: '.foxy-product-form',
        property: 'borderTopLeftRadius',
        expected: '17px',
      },
      {
        token: '--lumo-button-text-transform',
        value: 'uppercase',
        selector: 'button[type=submit]',
        property: 'textTransform',
        expected: 'uppercase',
      },
    ]);
  });

  it('restyles the fields, the drop-down chevron and the quantity stepper', async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}" show-quantity`);
    expectTokens(element, root(element), [
      {
        token: '--lumo-field-background',
        value: 'rgb(10, 20, 30)',
        selector: 'select.foxy-product-input',
        property: 'backgroundColor',
        expected: 'rgb(10, 20, 30)',
      },
      {
        token: '--lumo-field-background',
        value: 'rgb(10, 20, 30)',
        selector: '.foxy-product-stepper input',
        property: 'backgroundColor',
        expected: 'rgb(10, 20, 30)',
      },
      {
        token: '--lumo-field-border-color',
        value: 'rgb(1, 2, 3)',
        selector: 'select.foxy-product-input',
        property: 'borderTopColor',
        expected: 'rgb(1, 2, 3)',
      },
      {
        token: '--lumo-field-border-radius',
        value: '9px',
        selector: 'select.foxy-product-input',
        property: 'borderTopLeftRadius',
        expected: '9px',
      },
      {
        token: '--lumo-field-border-radius',
        value: '9px',
        selector: '.foxy-product-stepper',
        property: 'borderTopLeftRadius',
        expected: '9px',
      },
      {
        token: '--lumo-field-chevron-color',
        value: 'rgb(7, 8, 9)',
        selector: 'select.foxy-product-input',
        property: 'backgroundImage',
        expected: /rgb\(7, 8, 9\)/,
      },
      {
        token: '--lumo-text-field-size',
        value: '50px',
        selector: 'select.foxy-product-input',
        property: 'height',
        expected: '50px',
      },
      {
        token: '--lumo-text-field-size',
        value: '50px',
        selector: '.foxy-product-stepper button',
        property: 'height',
        expected: '50px',
      },
    ]);
  });

  it('restyles option pills: their border, and the selected one', async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}" option-style="buttons"`);
    // Colours are swatches, so the pills are the sizes.
    root(element)
      .querySelector<HTMLInputElement>(
        'input.foxy-product-radio:not(:disabled) + .foxy-product-pill'
      )!
      .click();
    await element.updateComplete;
    const selected = 'input.foxy-product-radio:checked + .foxy-product-pill';
    expectTokens(element, root(element), [
      {
        token: '--lumo-option-border-color',
        value: 'rgb(1, 2, 3)',
        selector: 'input.foxy-product-radio:not(:checked) + .foxy-product-pill',
        property: 'borderTopColor',
        expected: 'rgb(1, 2, 3)',
      },
      {
        token: '--lumo-option-selected-color',
        value: 'rgb(4, 5, 6)',
        selector: selected,
        property: 'backgroundColor',
        expected: 'rgb(4, 5, 6)',
      },
      {
        token: '--lumo-option-selected-color',
        value: 'rgb(4, 5, 6)',
        selector: selected,
        property: 'borderTopColor',
        expected: 'rgb(4, 5, 6)',
      },
      {
        token: '--lumo-option-selected-text-color',
        value: 'rgb(7, 8, 9)',
        selector: selected,
        property: 'color',
        expected: 'rgb(7, 8, 9)',
      },
    ]);
  });

  it('restyles the radio of an option row', async () => {
    const element = await mount(`href="${productHref('SOCK-WOOL')}" option-style="rows"`);
    root(element).querySelector<HTMLInputElement>('input.foxy-product-radio')!.click();
    await element.updateComplete;
    expectTokens(element, root(element), [
      {
        token: '--lumo-option-border-color',
        value: 'rgb(1, 2, 3)',
        selector: 'input.foxy-product-radio:not(:checked) + .foxy-product-row',
        pseudo: '::before',
        property: 'borderTopColor',
        expected: 'rgb(1, 2, 3)',
      },
      {
        token: '--lumo-option-selected-color',
        value: 'rgb(4, 5, 6)',
        selector: 'input.foxy-product-radio:checked + .foxy-product-row',
        pseudo: '::before',
        property: 'borderTopColor',
        expected: 'rgb(4, 5, 6)',
      },
    ]);
  });

  it('restyles the price and the list price', async () => {
    const element = await mount(`href="${productHref('MUG-ENM-WHT')}"`);
    expectTokens(element, root(element), [
      {
        token: '--lumo-price-text-color',
        value: 'rgb(1, 2, 3)',
        selector: '.foxy-product-summary .foxy-product-price',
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
    ]);
  });

  it('follows the core tokens when no part token is set', async () => {
    const element = await mount(`href="${productHref('TEE-ORG')}" show-quantity`);
    const style = (selector: string) => getComputedStyle(root(element).querySelector(selector)!);
    expect(style('.foxy-product-form').backgroundColor).to.equal(
      computedColor(themes.light['--lumo-base-color'])
    );
    expect(style('button[type=submit]').fontWeight).to.equal('500');
    expect(style('button[type=submit]').textTransform).to.equal('none');
    expect(style('button[type=submit]').opacity).to.equal('1');
    expect(style('.foxy-product-form').borderTopStyle).to.equal('solid');
    expect(style('.foxy-product-form').boxShadow).to.equal('none');
    expectTokens(element, root(element), [
      {
        token: '--lumo-base-color',
        value: 'rgb(10, 20, 30)',
        selector: '.foxy-product-form',
        property: 'backgroundColor',
        expected: 'rgb(10, 20, 30)',
      },
      {
        token: '--lumo-base-color',
        value: 'rgb(10, 20, 30)',
        selector: 'select.foxy-product-input',
        property: 'backgroundColor',
        expected: 'rgb(10, 20, 30)',
      },
      {
        token: '--lumo-contrast-20pct',
        value: 'rgb(1, 2, 3)',
        selector: 'select.foxy-product-input',
        property: 'borderTopColor',
        expected: 'rgb(1, 2, 3)',
      },
      {
        token: '--lumo-contrast-10pct',
        value: 'rgb(4, 5, 6)',
        selector: '.foxy-product-form',
        property: 'borderTopColor',
        expected: 'rgb(4, 5, 6)',
      },
      {
        token: '--lumo-contrast-5pct',
        value: 'rgb(7, 8, 9)',
        selector: 'button[type=submit]',
        property: 'backgroundColor',
        expected: 'rgb(7, 8, 9)',
      },
      {
        token: '--lumo-border-radius-s',
        value: '11px',
        selector: 'select.foxy-product-input',
        property: 'borderTopLeftRadius',
        expected: '11px',
      },
      {
        token: '--lumo-border-radius-l',
        value: '19px',
        selector: '.foxy-product-form',
        property: 'borderTopLeftRadius',
        expected: '19px',
      },
      {
        token: '--lumo-space-l',
        value: '31px',
        selector: '.foxy-product-form',
        property: 'paddingTop',
        expected: '31px',
      },
      {
        token: '--lumo-size-m',
        value: '55px',
        selector: 'button[type=submit]',
        property: 'minHeight',
        expected: '55px',
      },
      {
        token: '--lumo-font-family',
        value: 'Georgia, serif',
        selector: 'button[type=submit]',
        property: 'fontFamily',
        expected: /Georgia/,
      },
    ]);
  });
});
