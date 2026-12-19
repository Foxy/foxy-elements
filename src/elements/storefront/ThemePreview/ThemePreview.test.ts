import { expect } from '@open-wc/testing';
import { stub as sinonStub } from 'sinon';
import { mountHtml, recordSubmits, settle, unmount, until } from '../lib/foxy2-test-utils';
import { clearLookCache, SETTINGS_EVENT } from '../lib/look';
import { STORE_THEME_SELECTOR } from '../lib/storeTheme';
import { ThemePreview } from './ThemePreview';
import './index';

const STORE = 'example.foxycart.com';

const mount = (markup = '<foxy-theme-preview></foxy-theme-preview>') =>
  mountHtml<ThemePreview>(markup, 'foxy-theme-preview');

const root = (element: ThemePreview) => element.shadowRoot!;

const variable = (element: HTMLElement) =>
  getComputedStyle(element).getPropertyValue('--lumo-primary-color').trim();

afterEach(() => {
  unmount();
  clearLookCache();
  document.head.querySelectorAll('style[data-foxy-store-theme]').forEach(style => style.remove());
});

describe('foxy-theme-preview', () => {
  it('registers as foxy-theme-preview', async () => {
    expect(customElements.get('foxy-theme-preview')).to.equal(ThemePreview);
  });

  it('renders every section without a network request', async () => {
    const fetch = sinonStub(window, 'fetch');
    try {
      const element = await mount();
      for (const section of ['text', 'buttons', 'card', 'options', 'fields', 'panel', 'forms']) {
        expect(root(element).querySelector(`[data-section="${section}"]`), section).to.exist;
      }
      expect(fetch.called).to.equal(false);
    } finally {
      fetch.restore();
    }
  });

  it("exposes the real elements' part names", async () => {
    const element = await mount();
    // Every part a real element names for the same thing: product link, tile, form, page and collection.
    for (const part of [
      'tile',
      'media',
      'name',
      'brand',
      'price',
      'list-price',
      'note',
      'button',
      'link',
      'more',
      'option',
      'value',
      'field',
      'label',
      'input',
      'error',
      'stepper',
      'sections',
      'tab',
      'panel',
      'form',
    ]) {
      expect(root(element).querySelector(`[part~="${part}"]`), part).to.exist;
    }
  });

  it('lets custom CSS reach a part through ::part', async () => {
    const style = document.createElement('style');
    style.textContent =
      'foxy-theme-preview::part(tile) { border-top-width: 7px; border-style: solid; }';
    document.head.append(style);
    try {
      const element = await mount();
      const tile = root(element).querySelector('[part~="tile"]')!;
      expect(getComputedStyle(tile).borderTopWidth).to.equal('7px');
    } finally {
      style.remove();
    }
  });

  it('shows a struck-through list price beside the price', async () => {
    const element = await mount('<foxy-theme-preview currency="EUR"></foxy-theme-preview>');
    const struck = root(element).querySelector('[part~="price"] s')!;
    expect(struck.textContent).to.contain('€');
    expect(root(element).querySelector('[part~="price"]')!.textContent).to.contain('€');
  });

  it('marks one option selected and one field invalid', async () => {
    const element = await mount();
    expect(root(element).querySelectorAll('.foxy-product-radio:checked')).to.have.lengthOf(1);
    expect(
      root(element).querySelectorAll('.foxy-product-input[aria-invalid="true"]')
    ).to.have.lengthOf(1);
  });

  it('renders a disabled primary button', async () => {
    const element = await mount();
    const button = root(element).querySelector<HTMLButtonElement>(
      'button.foxy-product-button[disabled]'
    )!;
    expect(button).to.exist;
    expect(button.classList.contains('foxy-product-button-secondary')).to.equal(false);
  });

  it('renders Vaadin form controls as the donation form uses them', async () => {
    const element = await mount();
    for (const tag of [
      'vaadin-text-field',
      'vaadin-text-area',
      'vaadin-checkbox',
      'foxy-internal-button[theme="primary"]',
    ]) {
      expect(root(element).querySelector(tag), tag).to.exist;
    }
  });

  it('never navigates or submits', async () => {
    const element = await mount();
    const { submits, stop } = recordSubmits();
    const before = location.href;
    try {
      const targets = root(element).querySelectorAll<HTMLElement>(
        'a, button, foxy-internal-button'
      );
      expect(targets.length).to.be.greaterThan(5);
      expect(root(element).querySelector('form')).to.equal(null);
      root(element)
        .querySelectorAll('button')
        .forEach(button => expect(button.type).to.equal('button'));
      targets.forEach(target => {
        if (target instanceof HTMLAnchorElement) {
          expect(['#', null]).to.include(target.getAttribute('href'));
        }
        const click = new MouseEvent('click', { bubbles: true, cancelable: true, composed: true });
        target.dispatchEvent(click);
        // A click that is not cancelled would follow the link or submit its form.
        if (!(target as HTMLButtonElement).disabled) expect(click.defaultPrevented).to.equal(true);
      });
      await settle();
      expect(submits).to.have.lengthOf(0);
      expect(location.href).to.equal(before);
    } finally {
      stop();
    }
  });

  it('keeps its form controls inside the form with a pill border radius', async () => {
    window.dispatchEvent(
      new CustomEvent(SETTINGS_EVENT, {
        detail: {
          store: STORE,
          settings: { theme: { tokens: { 'border-radius': '999px' }, custom_css: null } },
        },
      })
    );
    const element = await mount(
      `<foxy-theme-preview store="${STORE}" store-theme></foxy-theme-preview>`
    );
    const form = root(element).querySelector<HTMLElement>('[data-section="forms"]')!;
    await until(() =>
      getComputedStyle(form).getPropertyValue('--lumo-border-radius').includes('999px')
    );
    await settle();
    const edge = form.getBoundingClientRect().right;
    for (const tag of ['vaadin-text-field', 'vaadin-text-area', 'foxy-internal-button']) {
      const control = root(element).querySelector<HTMLElement>(tag)!;
      expect(control.getBoundingClientRect().right, tag).to.be.at.most(edge);
    }
    const input =
      root(element).querySelector('vaadin-text-field')!.querySelector('input') ??
      root(element).querySelector('vaadin-text-field')!.shadowRoot!.querySelector('input')!;
    expect(input.getBoundingClientRect().width).to.be.greaterThan(100);
  });

  it('pads every card alike and lines the first tab up with the text under it', async () => {
    const element = await mount();
    const card = root(element).querySelector<HTMLElement>('[data-section="forms"]')!;
    const body = root(element).querySelector<HTMLElement>('.foxy-product-tile-body')!;
    expect(getComputedStyle(body).paddingLeft).to.equal(getComputedStyle(card).paddingLeft);
    expect(getComputedStyle(body).paddingBottom).to.equal(getComputedStyle(card).paddingBottom);

    const start = (box: HTMLElement) =>
      box.getBoundingClientRect().left + parseFloat(getComputedStyle(box).paddingLeft);
    const tab = root(element).querySelector<HTMLElement>('.foxy-product-tab')!;
    const panel = root(element).querySelector<HTMLElement>('.foxy-product-panel')!;
    expect(start(tab)).to.be.closeTo(start(panel), 0.5);
  });

  it('gives the tab list and the panel nothing to scroll', async () => {
    const element = await mount();
    for (const selector of ['.foxy-product-tablist', '.foxy-product-panel']) {
      const box = root(element).querySelector<HTMLElement>(selector)!;
      expect(box.scrollHeight, selector).to.equal(box.clientHeight);
      expect(box.scrollWidth, selector).to.equal(box.clientWidth);
    }
  });

  it('marks the sample tabs up as a tab list, with the selected one controlling the panel', async () => {
    const element = await mount();
    const list = root(element).querySelector('.foxy-product-tablist')!;
    expect(list).to.have.attribute('role', 'tablist');
    const tabs = Array.from(list.querySelectorAll('.foxy-product-tab'));
    expect(tabs.map(tab => tab.getAttribute('role'))).to.deep.equal(['tab', 'tab']);

    const selected = tabs.find(tab => tab.getAttribute('aria-selected') === 'true')!;
    const panel = root(element).getElementById(selected.getAttribute('aria-controls')!)!;
    expect(panel).to.have.class('foxy-product-panel');
    expect(panel).to.have.attribute('role', 'tabpanel');
    expect(panel).to.have.attribute('aria-labelledby', selected.id);
    expect(selected.id).to.not.be.empty;
  });

  it('applies the store theme with store-theme', async () => {
    window.dispatchEvent(
      new CustomEvent(SETTINGS_EVENT, {
        detail: {
          store: STORE,
          settings: { theme: { tokens: { 'primary-color': '#0f766e' }, custom_css: null } },
        },
      })
    );
    const plain = await mount(`<foxy-theme-preview store="${STORE}"></foxy-theme-preview>`);
    await settle();
    expect(variable(plain)).to.not.equal('#0f766e');

    plain.setAttribute('store-theme', '');
    await until(() => variable(plain) === '#0f766e');
    expect(plain.matches(STORE_THEME_SELECTOR)).to.equal(true);
  });

  it('follows the same store theme when store has a scheme', async () => {
    window.dispatchEvent(
      new CustomEvent(SETTINGS_EVENT, {
        detail: {
          store: STORE,
          settings: { theme: { tokens: { 'primary-color': '#9a3412' }, custom_css: null } },
        },
      })
    );
    const element = await mount(
      `<foxy-theme-preview store="https://${STORE}/" store-theme></foxy-theme-preview>`
    );
    await until(() => variable(element) === '#9a3412');
  });
});
