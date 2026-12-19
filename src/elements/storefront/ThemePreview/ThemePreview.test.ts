import { expect } from '@open-wc/testing';
import { stub as sinonStub } from 'sinon';
import type { FetchEvent } from '../../public/NucleonElement/FetchEvent';
import {
  FIXTURE_STORE,
  fixtureProducts,
  plainMug,
  productHref,
  stubCatalog,
} from '../lib/fixtures';
import type { CatalogStub } from '../lib/fixtures';
import {
  mountHtml,
  recordSubmits,
  requestUrl,
  settle,
  unmount,
  until,
} from '../lib/foxy2-test-utils';
import { clearLookCache, fetchLook, SETTINGS_EVENT } from '../lib/look';
import { STORE_THEME_SELECTOR } from '../lib/storeTheme';
import type { ProductCollection } from '../ProductCollection/ProductCollection';
import type { ProductForm } from '../ProductForm/ProductForm';
import { ThemePreview } from './ThemePreview';
import '../ProductCollection/index';
import '../ProductForm/index';
import './index';

const STORE = FIXTURE_STORE;
const SETTINGS = `https://${STORE}/s/products/store/settings`;

let stub: CatalogStub | undefined;

const mount = (markup = '<foxy-theme-preview></foxy-theme-preview>') =>
  mountHtml<ThemePreview>(markup, 'foxy-theme-preview');

const root = (element: ThemePreview) => element.shadowRoot!;

const variable = (element: HTMLElement) =>
  getComputedStyle(element).getPropertyValue('--lumo-primary-color').trim();

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const themed = (color: string) => ({
  theme: { tokens: { 'primary-color': color }, custom_css: null },
});

/**
 * A host page that answers every `fetch` event itself, through `answer`,
 * and records each request it hears, repeats included.
 */
function hostPage(answer: (request: Request) => Promise<Response>) {
  const heard: string[] = [];
  const host = document.createElement('div');
  host.addEventListener('fetch', event => {
    const { request } = event as FetchEvent;
    heard.push(`${request.method} ${request.url} ${request.headers.get('FOXY-API-VERSION')}`);
    (event as FetchEvent).respondWith(answer(request));
  });
  document.body.append(host);
  return { host, heard };
}

/** Appends a preview of `href` under `host`, given its attributes before it is on the page. */
function appendPreview(host: HTMLElement, href: string, attributes = ''): ThemePreview {
  const element = document.createElement('foxy-theme-preview') as ThemePreview;
  for (const name of attributes.split(' ').filter(Boolean)) element.setAttribute(name, '');
  element.setAttribute('href', href);
  host.append(element);
  return element;
}

afterEach(() => {
  stub?.restore();
  stub = undefined;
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
    stub = stubCatalog();
    window.dispatchEvent(
      new CustomEvent(SETTINGS_EVENT, {
        detail: {
          store: STORE,
          settings: { theme: { tokens: { 'border-radius': '999px' }, custom_css: null } },
        },
      })
    );
    const element = await mount(
      `<foxy-theme-preview href="${SETTINGS}" store-theme></foxy-theme-preview>`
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
    stub = stubCatalog();
    window.dispatchEvent(
      new CustomEvent(SETTINGS_EVENT, { detail: { store: STORE, settings: themed('#0f766e') } })
    );
    const plain = await mount(`<foxy-theme-preview href="${SETTINGS}"></foxy-theme-preview>`);
    await settle();
    expect(variable(plain)).to.not.equal('#0f766e');

    plain.setAttribute('store-theme', '');
    await until(() => variable(plain) === '#0f766e');
    expect(plain.matches(STORE_THEME_SELECTOR)).to.equal(true);
  });

  it('applies the theme from the settings its href names', async () => {
    stub = stubCatalog();
    stub.look = themed('#9a3412');
    const element = await mount(
      `<foxy-theme-preview href="${SETTINGS}" store-theme></foxy-theme-preview>`
    );
    await until(() => variable(element) === '#9a3412');
    expect(element.data).to.deep.equal(themed('#9a3412'));
  });

  it('asks a host page for its settings once, store-theme added later included', async () => {
    clearLookCache();
    const fetch = sinonStub(window, 'fetch').rejects(new TypeError('Not this way'));
    try {
      const { host, heard } = hostPage(async () => json(themed('#0b5d3b')));
      const element = appendPreview(host, SETTINGS);
      await until(() => element.data !== null);
      element.setAttribute('store-theme', '');
      await until(() => variable(element) === '#0b5d3b');
      element.removeAttribute('store-theme');
      element.setAttribute('store-theme', '');
      await settle(50);
      expect(heard).to.deep.equal([`GET ${SETTINGS} 1`]);
      expect(fetch.called).to.equal(false);
    } finally {
      fetch.restore();
    }
  });

  it('asks a host page for its settings once when it has store-theme from the start', async () => {
    clearLookCache();
    const fetch = sinonStub(window, 'fetch').rejects(new TypeError('Not this way'));
    try {
      const { host, heard } = hostPage(async () => json(themed('#0b5d3b')));
      const element = appendPreview(host, SETTINGS, 'store-theme');
      await until(() => variable(element) === '#0b5d3b');
      await settle(50);
      expect(heard).to.deep.equal([`GET ${SETTINGS} 1`]);
      expect(fetch.called).to.equal(false);
    } finally {
      fetch.restore();
    }
  });

  it('asks a host page for nothing more when it is upgraded in place with store-theme', async () => {
    const fetch = sinonStub(window, 'fetch').rejects(new TypeError('Not this way'));
    // Counted against the same markup without store-theme: an in-place upgrade asks for href itself more than once.
    const upgrade = async (attributes: string) => {
      clearLookCache();
      const { host, heard } = hostPage(async () => json(themed('#0b5d3b')));
      host.innerHTML = `<foxy-theme-preview href="${SETTINGS}" ${attributes}></foxy-theme-preview>`;
      const element = host.firstElementChild as ThemePreview;
      await until(() => element.data !== null);
      await settle(50);
      host.remove();
      return heard;
    };
    try {
      const plain = await upgrade('');
      const withTheme = await upgrade('store-theme');
      expect(withTheme).to.deep.equal(plain);
      expect(Array.from(new Set(withTheme))).to.deep.equal([`GET ${SETTINGS} 1`]);
      expect(fetch.called).to.equal(false);
    } finally {
      fetch.restore();
    }
  });

  it('keeps the settings the page gives over its own, given before they load', async () => {
    let answer: () => void = () => undefined;
    const { host } = hostPage(
      () => new Promise<Response>(resolve => (answer = () => resolve(json(themed('#9a3412')))))
    );
    const element = appendPreview(host, SETTINGS, 'store-theme');
    await settle();
    window.dispatchEvent(
      new CustomEvent(SETTINGS_EVENT, { detail: { store: STORE, settings: themed('#0f766e') } })
    );
    await until(() => variable(element) === '#0f766e');
    answer();
    await until(() => element.data !== null);
    await settle(50);
    expect(variable(element)).to.equal('#0f766e');
  });

  it('takes the settings the page gives after its own have loaded', async () => {
    const { host } = hostPage(async () => json(themed('#9a3412')));
    const element = appendPreview(host, SETTINGS, 'store-theme');
    await until(() => variable(element) === '#9a3412');
    window.dispatchEvent(
      new CustomEvent(SETTINGS_EVENT, { detail: { store: STORE, settings: themed('#0f766e') } })
    );
    await until(() => variable(element) === '#0f766e');
  });

  for (const [failure, fail] of [
    ['a 404', (resolve: (r: Response) => void) => resolve(json({}, 404))],
    [
      'a network failure',
      (_: unknown, reject: (e: Error) => void) => reject(new TypeError('Failed to fetch')),
    ],
  ] as const) {
    it(`shows the sample while its settings load and after ${failure}, and warns once`, async () => {
      const warn = sinonStub(console, 'warn');
      try {
        let answer: () => void = () => undefined;
        const { host } = hostPage(
          () => new Promise<Response>((resolve, reject) => (answer = () => fail(resolve, reject)))
        );
        const element = appendPreview(host, SETTINGS, 'store-theme');
        await element.updateComplete;
        expect(root(element).querySelector('[data-section="card"]')).to.exist;
        answer();
        await until(() => element.in('fail'));
        await element.updateComplete;
        expect(root(element).querySelector('[data-section="card"]')).to.exist;
        element.requestUpdate();
        await element.updateComplete;
        const warnings = warn.args.filter(([message]) => String(message).includes(SETTINGS));
        expect(warnings).to.have.length(1);
      } finally {
        warn.restore();
      }
    });
  }

  it('makes one request for two previews of the same settings on a page without a host', async () => {
    clearLookCache();
    const asked: string[] = [];
    const fetch = sinonStub(window, 'fetch').callsFake(async input => {
      asked.push(input instanceof Request ? input.url : String(input));
      return json(themed('#0b5d3b'));
    });
    try {
      const first = await mount(
        `<foxy-theme-preview href="${SETTINGS}" store-theme></foxy-theme-preview>`
      );
      const second = await mountHtml<ThemePreview>(
        `<foxy-theme-preview href="${SETTINGS}" store-theme></foxy-theme-preview>`,
        'foxy-theme-preview'
      );
      expect(first).to.not.equal(second);
      await until(() => first.data !== null && second.data !== null);
      await until(() => variable(first) === '#0b5d3b' && variable(second) === '#0b5d3b');
      await settle(50);
      expect(asked).to.deep.equal([SETTINGS]);
    } finally {
      fetch.restore();
    }
  });

  describe('when its href moves to another store', () => {
    const OTHER = 'https://other.example.com/s/products/store/settings';
    const held = new Map<string, () => void>();
    let host: HTMLElement;

    beforeEach(() => {
      held.clear();
      const colors: Record<string, string> = { [SETTINGS]: '#9a3412', [OTHER]: '#0f766e' };
      host = hostPage(
        request =>
          new Promise<Response>(resolve =>
            held.set(request.url, () => resolve(json(themed(colors[request.url]))))
          )
      ).host;
    });

    it("shows the new store's theme only once its settings load", async () => {
      const element = appendPreview(host, SETTINGS, 'store-theme');
      await until(() => held.has(SETTINGS));
      held.get(SETTINGS)!();
      await until(() => variable(element) === '#9a3412');

      element.href = OTHER;
      await until(() => held.has(OTHER));
      await settle(50);
      expect(element.data).to.equal(null);
      expect(variable(element)).to.equal('#9a3412');

      held.get(OTHER)!();
      await until(() => variable(element) === '#0f766e');
      expect(element.data).to.deep.equal(themed('#0f766e'));
    });

    it("ignores the old store's settings when they answer last", async () => {
      const element = appendPreview(host, SETTINGS, 'store-theme');
      await until(() => held.has(SETTINGS));
      element.href = OTHER;
      await until(() => held.has(OTHER));
      held.get(OTHER)!();
      await until(() => variable(element) === '#0f766e');

      held.get(SETTINGS)!();
      await settle(50);
      expect(variable(element)).to.equal('#0f766e');
      expect(element.data).to.deep.equal(themed('#0f766e'));
    });

    it('leaves no shared look waiting when its href is cleared before the settings answer', async () => {
      const element = appendPreview(host, SETTINGS, 'store-theme');
      await until(() => held.has(SETTINGS));
      element.href = '';
      await element.updateComplete;
      const shared = fetchLook(SETTINGS, document.createElement('div'));
      const outcome = await Promise.race([shared, settle(200).then(() => 'still waiting')]);
      expect(outcome).to.not.equal('still waiting');
      expect(Array.from(held.keys())).to.deep.equal([SETTINGS]);
    });
  });

  describe('on a page with a collection, a form and a theme preview of one store', () => {
    const LIST = `https://${STORE}/s/products?limit=2`;
    const PRODUCT = productHref(plainMug.sku);
    const COLOR = '#0b5d3b';

    interface Page {
      preview: ThemePreview;
      form: ProductForm;
      collection: ProductCollection;
    }

    /**
     * Answers the catalog from fixtures and returns that `fetch`. The form's
     * mug has 12 left: "Only 12 left" under the store's threshold of 20,
     * nothing under the default of 5.
     */
    function stubStore(): Window['fetch'] {
      stub = stubCatalog(
        fixtureProducts.map(p => (p === plainMug ? { ...plainMug, stock_level: 12 } : p))
      );
      stub.look = { ...themed(COLOR), product_url: '/products/{sku}', low_stock_threshold: 20 };
      return window.fetch;
    }

    /** Appends the three under `host` in `order`, each given its attributes before it is on the page. */
    function appendPage(host: HTMLElement, order: (keyof Page)[]): Page {
      const create = <T extends HTMLElement>(tag: string, href: string) => {
        const element = document.createElement(tag) as T;
        element.setAttribute('store-theme', '');
        element.setAttribute('href', href);
        return element;
      };
      const page: Page = {
        preview: create<ThemePreview>('foxy-theme-preview', SETTINGS),
        form: create<ProductForm>('foxy-product-form', PRODUCT),
        collection: create<ProductCollection>('foxy-product-collection', LIST),
      };
      order.forEach(name => host.append(page[name]));
      return page;
    }

    /** Writes the three into `host`, already on the page, in `order`: upgraded in place, as a merchant's markup is. */
    function writePage(host: HTMLElement, order: (keyof Page)[]): Page {
      const tags = {
        preview: 'foxy-theme-preview',
        form: 'foxy-product-form',
        collection: 'foxy-product-collection',
      };
      const hrefs = { preview: SETTINGS, form: PRODUCT, collection: LIST };
      host.innerHTML = order
        .map(name => `<${tags[name]} href="${hrefs[name]}" store-theme></${tags[name]}>`)
        .join('');
      return {
        preview: host.querySelector<ThemePreview>(tags.preview)!,
        form: host.querySelector<ProductForm>(tags.form)!,
        collection: host.querySelector<ProductCollection>(tags.collection)!,
      };
    }

    /** Waits until each element shows what the store's settings give it. */
    async function untilEachHasTheStoreLook({ preview, form, collection }: Page): Promise<void> {
      const tileLinks = () =>
        Array.from(collection.shadowRoot!.querySelectorAll('foxy-product-tile')).map(tile =>
          tile.shadowRoot?.querySelector('.foxy-product-name a')?.getAttribute('href')
        );
      const listedLinks = () =>
        (collection.data?._embedded['fx:products'] ?? []).map(
          product => `/products/${encodeURIComponent(product.sku)}`
        );
      await until(() => preview.data !== null);
      await until(() => listedLinks().length === 2);
      await until(() => JSON.stringify(tileLinks()) === JSON.stringify(listedLinks()));
      await until(
        () =>
          form.shadowRoot!.querySelector('.foxy-product-note')?.textContent?.trim() ===
          'Only 12 left'
      );
      await until(() => [preview, form, collection].every(element => variable(element) === COLOR));
      await settle(50);
    }

    for (const order of [
      ['preview', 'form', 'collection'],
      ['form', 'collection', 'preview'],
    ] as (keyof Page)[][]) {
      it(`makes one request per URL without a host, connected as ${order.join(', ')}`, async () => {
        const catalog = stubStore();
        const asked: string[] = [];
        window.fetch = async (input, init) => {
          asked.push(requestUrl(input));
          return catalog(input, init);
        };
        const host = document.createElement('div');
        document.body.append(host);
        await untilEachHasTheStoreLook(writePage(host, order));
        expect(asked.slice().sort()).to.deep.equal([LIST, PRODUCT, SETTINGS].sort());
      });
    }

    for (const [order, settingsHeard] of [
      [['preview', 'form', 'collection'], 1],
      // The form asks for the look first, and the preview then loads its href itself:
      // a host's answers aren't shared, only the network's are.
      [['form', 'collection', 'preview'], 2],
    ] as [(keyof Page)[], number][]) {
      it(`sends every request to a host page, connected as ${order.join(', ')}`, async () => {
        const catalog = stubStore();
        const fetch = sinonStub(window, 'fetch').rejects(new TypeError('Not this way'));
        try {
          const { host, heard } = hostPage(request => catalog(request.url));
          await untilEachHasTheStoreLook(appendPage(host, order));
          expect(fetch.called).to.equal(false);
          expect(heard.slice().sort()).to.deep.equal(
            [
              `GET ${LIST} 1`,
              `GET ${PRODUCT} 1`,
              ...Array<string>(settingsHeard).fill(`GET ${SETTINGS} 1`),
            ].sort()
          );
        } finally {
          fetch.restore();
        }
      });
    }
  });
});
