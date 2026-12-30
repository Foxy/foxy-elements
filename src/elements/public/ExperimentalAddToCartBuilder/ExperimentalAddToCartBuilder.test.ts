import type { ExperimentalAddToCartSnippet } from './types';
import type { NucleonElement } from '../NucleonElement/NucleonElement';
import type { FetchEvent } from '../NucleonElement/FetchEvent';

import './index';

import {
  ExperimentalAddToCartBuilder as Builder,
  resetDeprecationWarning,
} from './ExperimentalAddToCartBuilder';
import { expect, fixture, waitUntil } from '@open-wc/testing';
import { InternalForm } from '../../internal/InternalForm/InternalForm';
import { createRouter } from '../../../server';
import { getTestData } from '../../../testgen/getTestData';
import { html } from 'lit-html';
import { ifDefined } from 'lit-html/directives/if-defined';

import dedent from 'dedent';

async function waitForIdle(element: Builder) {
  await waitUntil(
    () => {
      const loaders = element.renderRoot.querySelectorAll<NucleonElement<any>>('foxy-nucleon');
      return [...loaders].every(loader => loader.in('idle'));
    },
    '',
    { timeout: 5000 }
  );
}

describe('ExperimentalAddToCartBuilder', () => {
  const OriginalResizeObserver = window.ResizeObserver;

  // @ts-expect-error disabling ResizeObserver because it errors in test env
  before(() => (window.ResizeObserver = undefined));
  after(() => (window.ResizeObserver = OriginalResizeObserver));

  const originalWarn = console.warn;
  let warnings: unknown[][] = [];

  beforeEach(() => {
    warnings = [];
    resetDeprecationWarning();
    console.warn = (...args: unknown[]) => void warnings.push(args);
  });

  afterEach(() => {
    console.warn = originalWarn;
  });

  it('warns once that it is deprecated', () => {
    new Builder().connectedCallback();
    new Builder().connectedCallback();

    expect(warnings).to.have.length(1);
    expect(String(warnings[0][0])).to.include(
      'foxy-experimental-add-to-cart-builder is deprecated'
    );
  });

  it('imports and defines foxy-internal-resource-picker-control', () => {
    expect(customElements.get('foxy-internal-resource-picker-control')).to.exist;
  });

  it('imports and defines foxy-internal-editable-list-control', () => {
    expect(customElements.get('foxy-internal-editable-list-control')).to.exist;
  });

  it('imports and defines foxy-internal-summary-control', () => {
    expect(customElements.get('foxy-internal-summary-control')).to.exist;
  });

  it('imports and defines foxy-internal-switch-control', () => {
    expect(customElements.get('foxy-internal-switch-control')).to.exist;
  });

  it('imports and defines foxy-internal-select-control', () => {
    expect(customElements.get('foxy-internal-select-control')).to.exist;
  });

  it('imports and defines foxy-internal-text-control', () => {
    expect(customElements.get('foxy-internal-text-control')).to.exist;
  });

  it('imports and defines foxy-internal-form', () => {
    expect(customElements.get('foxy-internal-form')).to.exist;
  });

  it('imports and defines foxy-template-set-card', () => {
    expect(customElements.get('foxy-template-set-card')).to.exist;
  });

  it('imports and defines foxy-copy-to-clipboard', () => {
    expect(customElements.get('foxy-copy-to-clipboard')).to.exist;
  });

  it('imports and defines foxy-nucleon', () => {
    expect(customElements.get('foxy-nucleon')).to.exist;
  });

  it('imports and defines itself as foxy-experimental-add-to-cart-builder', () => {
    expect(customElements.get('foxy-experimental-add-to-cart-builder')).to.equal(Builder);
  });

  it('extends InternalForm', () => {
    expect(new Builder()).to.be.instanceOf(InternalForm);
  });

  it('has a default i18n namespace "experimental-add-to-cart-builder"', () => {
    expect(Builder).to.have.property('defaultNS', 'experimental-add-to-cart-builder');
    expect(new Builder()).to.have.property('ns', 'experimental-add-to-cart-builder');
  });

  it('has a reactive property/attribute "defaultDomain"', () => {
    expect(Builder).to.have.nested.property('properties.defaultDomain');
    expect(Builder).to.have.nested.property('properties.defaultDomain.attribute', 'default-domain');

    expect(new Builder()).to.have.property('defaultDomain', null);
  });

  it('has a reactive property/attribute "encodeHelper"', () => {
    expect(Builder).to.have.nested.property('properties.encodeHelper');
    expect(Builder).to.have.nested.property('properties.encodeHelper.attribute', 'encode-helper');

    expect(new Builder()).to.have.property('encodeHelper', null);
  });

  it('has a reactive property/attribute "localeCodes"', () => {
    expect(Builder).to.have.nested.property('properties.localeCodes');
    expect(Builder).to.have.nested.property('properties.localeCodes.attribute', 'locale-codes');

    expect(new Builder()).to.have.property('localeCodes', null);
  });

  it('has a reactive property/attribute "store"', () => {
    expect(Builder).to.have.nested.property('properties.store');
    expect(new Builder()).to.have.property('store', null);
  });

  it('renders summary control for items', async () => {
    const element = await fixture<Builder>(
      html`<foxy-experimental-add-to-cart-builder></foxy-experimental-add-to-cart-builder>`
    );

    const control = element.renderRoot.querySelector(
      'foxy-internal-summary-control[infer="items"]'
    );

    expect(control).to.exist;
  });

  it('renders summary control for each one of the items inside of the items summary', async () => {
    const element = await fixture<Builder>(
      html`<foxy-experimental-add-to-cart-builder></foxy-experimental-add-to-cart-builder>`
    );

    element.edit({
      items: [
        { name: 'first item', price: 1, quantity: 1, custom_options: [] },
        { name: 'second item', price: 2, quantity: 2, custom_options: [] },
      ],
    });

    await element.requestUpdate();
    const items = element.renderRoot.querySelectorAll(
      '[infer="items"] foxy-internal-summary-control[infer="item-group"]'
    );

    expect(items).to.have.length(2);

    expect(items[0]).to.have.attribute('layout', 'details');
    expect(items[0]).to.have.attribute('label', 'first item');
    expect(items[0]).to.have.attribute('open');

    expect(items[1]).to.have.attribute('layout', 'details');
    expect(items[1]).to.have.attribute('label', 'second item');
    expect(items[1]).to.not.have.attribute('open');
  });

  it('renders internal item control for each one of the items inside of the item summary', async () => {
    const router = createRouter();
    const element = await fixture<Builder>(
      html`
        <foxy-experimental-add-to-cart-builder
          default-domain="foxycart.com"
          encode-helper="https://demo.api/virtual/encode"
          locale-codes="https://demo.api/hapi/property_helpers/7"
          store="https://demo.api/hapi/stores/0"
          @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
        >
        </foxy-experimental-add-to-cart-builder>
      `
    );

    element.edit({
      items: [
        { name: 'first item', price: 1, quantity: 1, custom_options: [] },
        { name: 'second item', price: 2, quantity: 2, custom_options: [] },
      ],
    });

    await element.requestUpdate();
    const defaultItemCategory = await getTestData('./hapi/item_categories/0');
    const items = element.renderRoot.querySelectorAll(
      '[infer="items"] [infer="item-group"] foxy-internal-experimental-add-to-cart-builder-item-control[infer="item"]'
    );

    expect(items).to.have.length(2);
    await waitForIdle(element);
    await element.requestUpdate();

    for (let index = 0; index < items.length; ++index) {
      expect(items[index]).to.have.deep.property('defaultItemCategory', defaultItemCategory);
      expect(items[index]).to.not.have.attribute('use-cart-validation');
      expect(items[index]).to.have.attribute('currency-code', 'AUD');
      expect(items[index]).to.have.attribute('store', 'https://demo.api/hapi/stores/0');
      expect(items[index]).to.have.attribute('index', String(index));
      expect(items[index]).to.have.attribute(
        'item-categories',
        'https://demo.api/hapi/item_categories?store_id=0'
      );
    }
  });

  it('removes item when "remove" event is dispatched', async () => {
    const element = await fixture<Builder>(
      html`<foxy-experimental-add-to-cart-builder></foxy-experimental-add-to-cart-builder>`
    );

    element.edit({
      items: [
        { name: 'first item', price: 1, quantity: 1, custom_options: [] },
        { name: 'second item', price: 2, quantity: 2, custom_options: [] },
      ],
    });

    await element.requestUpdate();
    const item = element.renderRoot.querySelector('[infer="item"]');
    item?.dispatchEvent(new CustomEvent('remove'));

    await element.requestUpdate();
    expect(element).to.have.deep.nested.property('form.items', [
      { name: 'second item', price: 2, quantity: 2, custom_options: [] },
    ]);
  });

  it('renders Add Product button', async () => {
    const element = await fixture<Builder>(
      html`<foxy-experimental-add-to-cart-builder></foxy-experimental-add-to-cart-builder>`
    );

    const label = element.renderRoot.querySelector('foxy-i18n[infer="add-product"][key="caption"]');
    const button = label?.closest('foxy-internal-button');

    expect(button).to.exist;
    expect(element.form.items).to.have.length(1);

    button?.dispatchEvent(new CustomEvent('click'));
    expect(element.form.items).to.have.length(2);

    expect(button).to.not.have.attribute('disabled');
    element.disabled = true;
    await element.requestUpdate();
    expect(button).to.have.attribute('disabled');
  });

  it('renders summary control for preview', async () => {
    const element = await fixture<Builder>(
      html`<foxy-experimental-add-to-cart-builder></foxy-experimental-add-to-cart-builder>`
    );

    const control = element.renderRoot.querySelector(
      'foxy-internal-summary-control[infer="preview"]'
    );

    expect(control).to.exist;
  });

  it('renders SKU Required message when appropriate', async () => {
    const router = createRouter();

    await router.handleRequest(
      new Request('https://demo.api/hapi/stores/0', {
        method: 'PATCH',
        body: JSON.stringify({ use_cart_validation: true }),
      })
    )?.handlerPromise;

    const element1 = await fixture<Builder>(
      html`
        <foxy-experimental-add-to-cart-builder
          default-domain="foxycart.com"
          encode-helper="https://demo.api/virtual/encode"
          locale-codes="https://demo.api/hapi/property_helpers/7"
          store="https://demo.api/hapi/stores/0"
          @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
        >
        </foxy-experimental-add-to-cart-builder>
      `
    );

    await waitForIdle(element1);
    await element1.requestUpdate();

    const spinnerSelector = 'foxy-spinner[infer="unavailable"][state="paused"]';
    const labelSelector = 'foxy-i18n[infer="unavailable"][key="paused_code_required"]';
    expect(element1.renderRoot.querySelector(spinnerSelector)).to.exist;
    expect(element1.renderRoot.querySelector(labelSelector)).to.exist;

    await router.handleRequest(
      new Request('https://demo.api/hapi/stores/0', {
        method: 'PATCH',
        body: JSON.stringify({ use_cart_validation: false }),
      })
    )?.handlerPromise;

    const element2 = await fixture<Builder>(
      html`
        <foxy-experimental-add-to-cart-builder
          default-domain="foxycart.com"
          encode-helper="https://demo.api/virtual/encode"
          locale-codes="https://demo.api/hapi/property_helpers/7"
          store="https://demo.api/hapi/stores/0"
          @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
        >
        </foxy-experimental-add-to-cart-builder>
      `
    );

    await waitForIdle(element2);
    await element2.requestUpdate();
    expect(element2.renderRoot.querySelector(spinnerSelector)).to.not.exist;
    expect(element2.renderRoot.querySelector(labelSelector)).to.not.exist;
  });

  it('renders HTML Entities Unsupported message when appropriate', async () => {
    const router = createRouter();

    await router.handleRequest(
      new Request('https://demo.api/hapi/stores/0', {
        method: 'PATCH',
        body: JSON.stringify({ use_cart_validation: true }),
      })
    )?.handlerPromise;

    const element1 = await fixture<Builder>(
      html`
        <foxy-experimental-add-to-cart-builder
          default-domain="foxycart.com"
          encode-helper="https://demo.api/virtual/encode"
          locale-codes="https://demo.api/hapi/property_helpers/7"
          store="https://demo.api/hapi/stores/0"
          @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
        >
        </foxy-experimental-add-to-cart-builder>
      `
    );

    element1.edit({ items: [{ name: 'Test&quot;', code: 'TEST', price: 25, custom_options: [] }] });
    await waitForIdle(element1);
    await element1.requestUpdate();

    const spinnerSelector = 'foxy-spinner[infer="unavailable"][state="error"]';
    const labelSelector = 'foxy-i18n[infer="unavailable"][key="error_html_entities_present"]';
    expect(element1.renderRoot.querySelector(spinnerSelector)).to.exist;
    expect(element1.renderRoot.querySelector(labelSelector)).to.exist;

    await router.handleRequest(
      new Request('https://demo.api/hapi/stores/0', {
        method: 'PATCH',
        body: JSON.stringify({ use_cart_validation: false }),
      })
    )?.handlerPromise;

    const element2 = await fixture<Builder>(
      html`
        <foxy-experimental-add-to-cart-builder
          default-domain="foxycart.com"
          encode-helper="https://demo.api/virtual/encode"
          locale-codes="https://demo.api/hapi/property_helpers/7"
          store="https://demo.api/hapi/stores/0"
          @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
        >
        </foxy-experimental-add-to-cart-builder>
      `
    );

    await waitForIdle(element2);
    await element2.requestUpdate();
    expect(element2.renderRoot.querySelector(spinnerSelector)).to.not.exist;
    expect(element2.renderRoot.querySelector(labelSelector)).to.not.exist;
  });

  it('renders Double Quotes Unsupported message when appropriate', async () => {
    const router = createRouter();

    await router.handleRequest(
      new Request('https://demo.api/hapi/stores/0', {
        method: 'PATCH',
        body: JSON.stringify({ use_cart_validation: true }),
      })
    )?.handlerPromise;

    const element1 = await fixture<Builder>(
      html`
        <foxy-experimental-add-to-cart-builder
          default-domain="foxycart.com"
          encode-helper="https://demo.api/virtual/encode"
          locale-codes="https://demo.api/hapi/property_helpers/7"
          store="https://demo.api/hapi/stores/0"
          @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
        >
        </foxy-experimental-add-to-cart-builder>
      `
    );

    element1.edit({ items: [{ name: 'Test"', code: 'TEST', price: 25, custom_options: [] }] });
    await waitForIdle(element1);
    await element1.requestUpdate();

    const spinnerSelector = 'foxy-spinner[infer="unavailable"][state="error"]';
    const labelSelector = 'foxy-i18n[infer="unavailable"][key="error_double_quotes_present"]';
    expect(element1.renderRoot.querySelector(spinnerSelector)).to.exist;
    expect(element1.renderRoot.querySelector(labelSelector)).to.exist;

    await router.handleRequest(
      new Request('https://demo.api/hapi/stores/0', {
        method: 'PATCH',
        body: JSON.stringify({ use_cart_validation: false }),
      })
    )?.handlerPromise;

    const element2 = await fixture<Builder>(
      html`
        <foxy-experimental-add-to-cart-builder
          default-domain="foxycart.com"
          encode-helper="https://demo.api/virtual/encode"
          locale-codes="https://demo.api/hapi/property_helpers/7"
          store="https://demo.api/hapi/stores/0"
          @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
        >
        </foxy-experimental-add-to-cart-builder>
      `
    );

    await waitForIdle(element2);
    await element2.requestUpdate();
    expect(element2.renderRoot.querySelector(spinnerSelector)).to.not.exist;
    expect(element2.renderRoot.querySelector(labelSelector)).to.not.exist;
  });

  it('renders Special Characters Present message when appropriate', async () => {
    const router = createRouter();

    await router.handleRequest(
      new Request('https://demo.api/hapi/stores/0', {
        method: 'PATCH',
        body: JSON.stringify({ use_cart_validation: true }),
      })
    )?.handlerPromise;

    const element1 = await fixture<Builder>(
      html`
        <foxy-experimental-add-to-cart-builder
          default-domain="foxycart.com"
          encode-helper="https://demo.api/virtual/encode"
          locale-codes="https://demo.api/hapi/property_helpers/7"
          store="https://demo.api/hapi/stores/0"
          @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
        >
        </foxy-experimental-add-to-cart-builder>
      `
    );

    element1.edit({
      items: [
        {
          name: 'Test',
          code: 'TEST',
          price: 25,
          custom_options: [{ name: 'foo&', value: 'bar' }],
        },
      ],
    });

    await waitForIdle(element1);
    await element1.requestUpdate();

    const labelSelector = 'foxy-i18n[infer="unavailable"][key="error_special_characters_present"]';
    expect(element1.renderRoot.querySelector(labelSelector)).to.exist;

    await router.handleRequest(
      new Request('https://demo.api/hapi/stores/0', {
        method: 'PATCH',
        body: JSON.stringify({ use_cart_validation: false }),
      })
    )?.handlerPromise;

    const element2 = await fixture<Builder>(
      html`
        <foxy-experimental-add-to-cart-builder
          default-domain="foxycart.com"
          encode-helper="https://demo.api/virtual/encode"
          locale-codes="https://demo.api/hapi/property_helpers/7"
          store="https://demo.api/hapi/stores/0"
          @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
        >
        </foxy-experimental-add-to-cart-builder>
      `
    );

    await waitForIdle(element2);
    await element2.requestUpdate();
    expect(element2.renderRoot.querySelector(labelSelector)).to.not.exist;
  });

  it('renders Configurable Price Unsupported message when appropriate', async () => {
    const router = createRouter();

    await router.handleRequest(
      new Request('https://demo.api/hapi/stores/0', {
        method: 'PATCH',
        body: JSON.stringify({ use_cart_validation: true }),
      })
    )?.handlerPromise;

    const element1 = await fixture<Builder>(
      html`
        <foxy-experimental-add-to-cart-builder
          default-domain="foxycart.com"
          encode-helper="https://demo.api/virtual/encode"
          locale-codes="https://demo.api/hapi/property_helpers/7"
          store="https://demo.api/hapi/stores/0"
          @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
        >
        </foxy-experimental-add-to-cart-builder>
      `
    );

    element1.edit({
      items: [
        {
          name: 'Test',
          code: 'TEST',
          price: 25,
          price_configurable: true,
          custom_options: [],
        },
      ],
    });

    await waitForIdle(element1);
    await element1.requestUpdate();

    const labelSelector = 'foxy-i18n[infer="unavailable"][key="error_price_configurable"]';
    expect(element1.renderRoot.querySelector(labelSelector)).to.exist;

    await router.handleRequest(
      new Request('https://demo.api/hapi/stores/0', {
        method: 'PATCH',
        body: JSON.stringify({ use_cart_validation: false }),
      })
    )?.handlerPromise;

    const element2 = await fixture<Builder>(
      html`
        <foxy-experimental-add-to-cart-builder
          default-domain="foxycart.com"
          encode-helper="https://demo.api/virtual/encode"
          locale-codes="https://demo.api/hapi/property_helpers/7"
          store="https://demo.api/hapi/stores/0"
          @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
        >
        </foxy-experimental-add-to-cart-builder>
      `
    );

    await waitForIdle(element2);
    await element2.requestUpdate();
    expect(element2.renderRoot.querySelector(labelSelector)).to.not.exist;
  });

  it('renders Duplicate Custom Options Unsupported message when appropriate', async () => {
    const router = createRouter();

    await router.handleRequest(
      new Request('https://demo.api/hapi/stores/0', {
        method: 'PATCH',
        body: JSON.stringify({ use_cart_validation: true }),
      })
    )?.handlerPromise;

    const element1 = await fixture<Builder>(
      html`
        <foxy-experimental-add-to-cart-builder
          default-domain="foxycart.com"
          encode-helper="https://demo.api/virtual/encode"
          locale-codes="https://demo.api/hapi/property_helpers/7"
          store="https://demo.api/hapi/stores/0"
          @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
        >
        </foxy-experimental-add-to-cart-builder>
      `
    );

    element1.edit({
      items: [
        {
          name: 'Test',
          code: 'TEST',
          price: 25,
          custom_options: [
            { name: 'foo', value: 'bar' },
            { name: 'foo', value: 'baz' },
          ],
        },
      ],
    });

    await waitForIdle(element1);
    await element1.requestUpdate();

    const labelSelector =
      'foxy-i18n[infer="unavailable"][key="error_duplicate_custom_option_names"]';
    expect(element1.renderRoot.querySelector(labelSelector)).to.exist;

    await router.handleRequest(
      new Request('https://demo.api/hapi/stores/0', {
        method: 'PATCH',
        body: JSON.stringify({ use_cart_validation: false }),
      })
    )?.handlerPromise;

    const element2 = await fixture<Builder>(
      html`
        <foxy-experimental-add-to-cart-builder
          default-domain="foxycart.com"
          encode-helper="https://demo.api/virtual/encode"
          locale-codes="https://demo.api/hapi/property_helpers/7"
          store="https://demo.api/hapi/stores/0"
          @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
        >
        </foxy-experimental-add-to-cart-builder>
      `
    );

    await waitForIdle(element2);
    await element2.requestUpdate();
    expect(element2.renderRoot.querySelector(labelSelector)).to.not.exist;
  });

  it('renders Configurable Value In Custom Options Unsupported message when appropriate', async () => {
    const router = createRouter();

    await router.handleRequest(
      new Request('https://demo.api/hapi/stores/0', {
        method: 'PATCH',
        body: JSON.stringify({ use_cart_validation: true }),
      })
    )?.handlerPromise;

    const element1 = await fixture<Builder>(
      html`
        <foxy-experimental-add-to-cart-builder
          default-domain="foxycart.com"
          encode-helper="https://demo.api/virtual/encode"
          locale-codes="https://demo.api/hapi/property_helpers/7"
          store="https://demo.api/hapi/stores/0"
          @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
        >
        </foxy-experimental-add-to-cart-builder>
      `
    );

    element1.edit({
      items: [
        {
          name: 'Test',
          code: 'TEST',
          price: 25,
          custom_options: [{ name: 'foo', value: 'bar', value_configurable: true }],
        },
      ],
    });

    await waitForIdle(element1);
    await element1.requestUpdate();

    const labelSelector = 'foxy-i18n[infer="unavailable"][key="error_option_value_configurable"]';
    expect(element1.renderRoot.querySelector(labelSelector)).to.exist;

    await router.handleRequest(
      new Request('https://demo.api/hapi/stores/0', {
        method: 'PATCH',
        body: JSON.stringify({ use_cart_validation: false }),
      })
    )?.handlerPromise;

    const element2 = await fixture<Builder>(
      html`
        <foxy-experimental-add-to-cart-builder
          default-domain="foxycart.com"
          encode-helper="https://demo.api/virtual/encode"
          locale-codes="https://demo.api/hapi/property_helpers/7"
          store="https://demo.api/hapi/stores/0"
          @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
        >
        </foxy-experimental-add-to-cart-builder>
      `
    );

    await waitForIdle(element2);
    await element2.requestUpdate();
    expect(element2.renderRoot.querySelector(labelSelector)).to.not.exist;
  });

  it('renders iframe with preview when preview is available', async () => {
    const router = createRouter();
    const element = await fixture<Builder>(
      html`
        <foxy-experimental-add-to-cart-builder
          default-domain="foxycart.com"
          encode-helper="https://demo.api/virtual/encode"
          locale-codes="https://demo.api/hapi/property_helpers/7"
          store="https://demo.api/hapi/stores/0"
          @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
        >
        </foxy-experimental-add-to-cart-builder>
      `
    );

    await waitForIdle(element);
    element.edit({ items: [{ name: 'item', price: 1, quantity: 1, custom_options: [] }] });
    await element.requestUpdate();

    const iframe = element.renderRoot.querySelector('[infer="preview"] iframe');
    expect(iframe).to.exist;
    expect(iframe).to.have.attribute('srcdoc');
    expect(iframe?.getAttribute('srcdoc')).to.include('<form ');
  });

  it('renders source code for preview when preview is available', async () => {
    const router = createRouter();
    const element = await fixture<Builder>(
      html`
        <foxy-experimental-add-to-cart-builder
          default-domain="foxycart.com"
          encode-helper="https://demo.api/virtual/encode"
          locale-codes="https://demo.api/hapi/property_helpers/7"
          store="https://demo.api/hapi/stores/0"
          @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
        >
        </foxy-experimental-add-to-cart-builder>
      `
    );

    await waitForIdle(element);
    element.edit({ items: [{ name: 'item', price: 1, quantity: 1, custom_options: [] }] });
    await element.requestUpdate();

    const code = element.renderRoot.querySelector('[infer="preview"] code');
    expect(code).to.exist;
    expect(code?.textContent).to.include('<form ');
  });

  it('renders Copy button for preview source when preview is available', async () => {
    const router = createRouter();
    const element = await fixture<Builder>(
      html`
        <foxy-experimental-add-to-cart-builder
          default-domain="foxycart.com"
          encode-helper="https://demo.api/virtual/encode"
          locale-codes="https://demo.api/hapi/property_helpers/7"
          store="https://demo.api/hapi/stores/0"
          @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
        >
        </foxy-experimental-add-to-cart-builder>
      `
    );

    await waitForIdle(element);
    element.edit({ items: [{ name: 'item', price: 1, quantity: 1, custom_options: [] }] });
    await element.requestUpdate();

    const button = element.renderRoot.querySelector('[infer="preview"] foxy-copy-to-clipboard');
    expect(button).to.exist;
    expect(button).to.have.attribute('infer', 'copy-to-clipboard');
    expect(button).to.have.attribute('text');
    expect(button?.getAttribute('text')).to.include('<form ');
  });

  it('renders link with cart URL when preview is available', async () => {
    const router = createRouter();
    const element = await fixture<Builder>(
      html`
        <foxy-experimental-add-to-cart-builder
          default-domain="foxycart.com"
          encode-helper="https://demo.api/virtual/encode"
          locale-codes="https://demo.api/hapi/property_helpers/7"
          store="https://demo.api/hapi/stores/0"
          @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
        >
        </foxy-experimental-add-to-cart-builder>
      `
    );

    await waitForIdle(element);
    element.edit({ items: [{ name: 'item', price: 1, quantity: 1, custom_options: [] }] });
    await element.requestUpdate();

    const link = element.renderRoot.querySelector('[infer="link"] a');
    expect(link).to.exist;
    expect(link).to.have.attribute('target', '_blank');
    expect(link).to.have.attribute('href');
    expect(link?.getAttribute('href')).to.include('.foxycart.com/cart?');
  });

  it('renders Copy button for cart URL when preview is available', async () => {
    const router = createRouter();
    const element = await fixture<Builder>(
      html`
        <foxy-experimental-add-to-cart-builder
          default-domain="foxycart.com"
          encode-helper="https://demo.api/virtual/encode"
          locale-codes="https://demo.api/hapi/property_helpers/7"
          store="https://demo.api/hapi/stores/0"
          @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
        >
        </foxy-experimental-add-to-cart-builder>
      `
    );

    await waitForIdle(element);
    element.edit({ items: [{ name: 'item', price: 1, quantity: 1, custom_options: [] }] });
    await element.requestUpdate();

    const button = element.renderRoot.querySelector('[infer="link"] foxy-copy-to-clipboard');
    expect(button).to.exist;
    expect(button).to.have.attribute('infer', 'copy-to-clipboard');
    expect(button).to.have.attribute('text');
    expect(button?.getAttribute('text')).to.include('.foxycart.com/cart?');
  });

  it('renders summary control for cart settings', async () => {
    const element = await fixture<Builder>(
      html`<foxy-experimental-add-to-cart-builder></foxy-experimental-add-to-cart-builder>`
    );

    const control = element.renderRoot.querySelector(
      'foxy-internal-summary-control[infer="cart-settings"]'
    );

    expect(control).to.exist;
  });

  it('renders text control for coupon code in cart settings', async () => {
    const element = await fixture<Builder>(
      html`<foxy-experimental-add-to-cart-builder></foxy-experimental-add-to-cart-builder>`
    );

    const control = element.renderRoot.querySelector(
      '[infer="cart-settings"] foxy-internal-text-control[infer="coupon"]'
    );

    expect(control).to.exist;
    expect(control).to.have.attribute('layout', 'summary-item');
  });

  it('renders resource picker control for template set in cart settings', async () => {
    const router = createRouter();
    const element = await fixture<Builder>(
      html`
        <foxy-experimental-add-to-cart-builder
          default-domain="foxycart.com"
          encode-helper="https://demo.api/virtual/encode"
          locale-codes="https://demo.api/hapi/property_helpers/7"
          store="https://demo.api/hapi/stores/0"
          @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
        >
        </foxy-experimental-add-to-cart-builder>
      `
    );

    await waitForIdle(element);
    await element.requestUpdate();
    const control = element.renderRoot.querySelector(
      '[infer="cart-settings"] foxy-internal-resource-picker-control[infer="template-set-uri"]'
    );

    expect(control).to.exist;
    expect(control).to.have.attribute('layout', 'summary-item');
    expect(control).to.have.attribute('first', 'https://demo.api/hapi/template_sets?store_id=0');
    expect(control).to.have.attribute('item', 'foxy-template-set-card');
  });

  it('renders select control for "empty" parameter in cart settings', async () => {
    const element = await fixture<Builder>(
      html`<foxy-experimental-add-to-cart-builder></foxy-experimental-add-to-cart-builder>`
    );

    const control = element.renderRoot.querySelector(
      '[infer="cart-settings"] foxy-internal-select-control[infer="empty"]'
    );

    expect(control).to.exist;
    expect(control).to.have.attribute('layout', 'summary-item');
    expect(control).to.have.deep.property('options', [
      { label: 'option_false', value: 'false' },
      { label: 'option_true', value: 'true' },
      { label: 'option_reset', value: 'reset' },
    ]);
  });

  it('renders select control for "cart" parameter in cart settings', async () => {
    const element = await fixture<Builder>(
      html`<foxy-experimental-add-to-cart-builder></foxy-experimental-add-to-cart-builder>`
    );

    const control = element.renderRoot.querySelector(
      '[infer="cart-settings"] foxy-internal-select-control[infer="cart"]'
    );

    expect(control).to.exist;
    expect(control).to.have.attribute('layout', 'summary-item');
    expect(control).to.have.deep.property('options', [
      { label: 'option_add', value: 'add' },
      { label: 'option_checkout', value: 'checkout' },
      { label: 'option_redirect', value: 'redirect' },
    ]);
  });

  it('renders text control for "redirect" parameter in cart settings', async () => {
    const element = await fixture<Builder>(
      html`<foxy-experimental-add-to-cart-builder></foxy-experimental-add-to-cart-builder>`
    );

    element.edit({ cart: 'redirect' });
    await element.requestUpdate();
    const control = element.renderRoot.querySelector(
      '[infer="cart-settings"] foxy-internal-text-control[infer="redirect"]'
    );

    expect(control).to.exist;
    expect(control).to.have.attribute('layout', 'summary-item');
  });

  it('hides redirect control in cart settings when "cart" parameter is "redirect"', async () => {
    const element = await fixture<Builder>(
      html`<foxy-experimental-add-to-cart-builder></foxy-experimental-add-to-cart-builder>`
    );

    element.edit({ cart: 'checkout' });
    await element.requestUpdate();
    let control = element.renderRoot.querySelector('[infer="cart-settings"] [infer="redirect"]');
    expect(control).to.not.exist;

    element.edit({ cart: 'redirect' });
    await element.requestUpdate();
    control = element.renderRoot.querySelector('[infer="cart-settings"] [infer="redirect"]');
    expect(control).to.exist;
  });

  const testDate1 = new Date(2055, 2, 6);
  const testDate2 = new Date(2065, 4, 12);

  const testCases: {
    name: string;
    form: ExperimentalAddToCartSnippet['props'];
    html: string;
    link?: string;
  }[] = [
    {
      name: 'simple product with just name and price',
      form: { items: [{ name: 'Test0', price: 15, custom_options: [] }] },
      link: 'https://acme.foxycart.com/cart?name=Test0&price=15AUD',
      html: dedent`
        <form action="https://acme.foxycart.com/cart" method="post" target="_blank">
          <input type="hidden" name="name" value="Test0">
          <input type="hidden" name="price" value="15AUD">
          <label>
            <span>preview.quantity_label</span>
            <input type="number" name="quantity" min="1" value="1">
          </label>
          <button type="submit">preview.submit_caption_cart</button>
        </form>
      `,
    },
    {
      name: 'complex product without custom options',
      form: {
        items: [
          {
            name: 'Test1',
            item_category_uri: 'https://demo.api/hapi/item_categories/1',
            price: 25,
            price_configurable: true,
            code: 'CODETEST1',
            parent_code: 'PARENTCODETEST1',
            image: 'https://picsum.photos/200/300',
            url: 'https://example.com',
            sub_enabled: true,
            sub_frequency: '2y',
            discount_details: 'allunits|1-10|2-20',
            discount_type: 'quantity_amount',
            discount_name: 'TestDiscount',
            quantity: 3,
            quantity_max: 10,
            quantity_min: 2,
            weight: 10,
            length: 20,
            width: 30,
            height: 40,
            custom_options: [],
          },
        ],
      },
      html: dedent`
        <form action="https://acme.foxycart.com/cart" method="post" target="_blank">
          <input type="hidden" name="name" value="Test1">
          <label>
            <span>preview.price_label</span>
            <input required name="price" value="25.00">
          </label>
          <input type="hidden" name="category" value="CATEGORY_1">
          <input type="hidden" name="code" value="CODETEST1">
          <input type="hidden" name="parent_code" value="PARENTCODETEST1">
          <input type="hidden" name="image" value="https://picsum.photos/200/300">
          <input type="hidden" name="url" value="https://example.com">
          <input type="hidden" name="sub_frequency" value="2y">
          <input type="hidden" name="discount_quantity_amount" value="TestDiscount{allunits|1-10|2-20}">
          <label>
            <span>preview.quantity_label</span>
            <input type="number" name="quantity" min="2" max="10" value="3">
          </label>
          <input type="hidden" name="quantity_min" value="2">
          <input type="hidden" name="quantity_max" value="10">
          <input type="hidden" name="length" value="20.000">
          <input type="hidden" name="width" value="30.000">
          <input type="hidden" name="height" value="40.000">
          <input type="hidden" name="weight" value="10.000">
          <button type="submit">preview.submit_caption_cart</button>
        </form>
      `,
    },
    {
      name: 'complex product with DD subscription start date format',
      form: {
        items: [
          {
            name: 'Test2',
            price: 25,
            sub_enabled: true,
            sub_frequency: '2y',
            sub_startdate_format: 'dd',
            sub_startdate: 12,
            custom_options: [],
          },
        ],
      },
      link: 'https://acme.foxycart.com/cart?name=Test2&price=25AUD&sub_frequency=2y&sub_startdate=12',
      html: dedent`
        <form action="https://acme.foxycart.com/cart" method="post" target="_blank">
          <input type="hidden" name="name" value="Test2">
          <input type="hidden" name="price" value="25AUD">
          <input type="hidden" name="sub_frequency" value="2y">
          <input type="hidden" name="sub_startdate" value="12">
          <label>
            <span>preview.quantity_label</span>
            <input type="number" name="quantity" min="1" value="1">
          </label>
          <button type="submit">preview.submit_caption_cart</button>
        </form>
      `,
    },
    {
      name: 'complex product with duration subscription start/end date format',
      form: {
        items: [
          {
            name: 'Test3',
            price: 30,
            sub_enabled: true,
            sub_frequency: '1m',
            sub_startdate_format: 'duration',
            sub_startdate: '3d',
            sub_enddate_format: 'duration',
            sub_enddate: '2y',
            custom_options: [],
          },
        ],
      },
      link: 'https://acme.foxycart.com/cart?name=Test3&price=30AUD&sub_frequency=1m&sub_startdate=3d&sub_enddate=2y',
      html: dedent`
        <form action="https://acme.foxycart.com/cart" method="post" target="_blank">
          <input type="hidden" name="name" value="Test3">
          <input type="hidden" name="price" value="30AUD">
          <input type="hidden" name="sub_frequency" value="1m">
          <input type="hidden" name="sub_startdate" value="3d">
          <input type="hidden" name="sub_enddate" value="2y">
          <label>
            <span>preview.quantity_label</span>
            <input type="number" name="quantity" min="1" value="1">
          </label>
          <button type="submit">preview.submit_caption_cart</button>
        </form>
      `,
    },
    {
      name: 'complex product with YYYYMMDD subscription start/end date format',
      form: {
        items: [
          {
            name: 'Test3',
            price: 30,
            sub_enabled: true,
            sub_frequency: '1m',
            sub_startdate_format: 'yyyymmdd',
            sub_startdate: testDate1.getTime(),
            sub_enddate_format: 'yyyymmdd',
            sub_enddate: testDate2.getTime(),
            custom_options: [],
          },
        ],
      },
      link: 'https://acme.foxycart.com/cart?name=Test3&price=30AUD&sub_frequency=1m&sub_startdate=20550306&sub_enddate=20650512',
      html: dedent`
        <form action="https://acme.foxycart.com/cart" method="post" target="_blank">
          <input type="hidden" name="name" value="Test3">
          <input type="hidden" name="price" value="30AUD">
          <input type="hidden" name="sub_frequency" value="1m">
          <input type="hidden" name="sub_startdate" value="20550306">
          <input type="hidden" name="sub_enddate" value="20650512">
          <label>
            <span>preview.quantity_label</span>
            <input type="number" name="quantity" min="1" value="1">
          </label>
          <button type="submit">preview.submit_caption_cart</button>
        </form>
      `,
    },
    {
      name: 'complex product with expiration timestamp',
      form: {
        items: [
          {
            name: 'Test4',
            price: 35,
            expires_format: 'timestamp',
            expires_value: 2687914800,
            custom_options: [],
          },
        ],
      },
      link: 'https://acme.foxycart.com/cart?name=Test4&price=35AUD&expires=2687914800',
      html: dedent`
        <form action="https://acme.foxycart.com/cart" method="post" target="_blank">
          <input type="hidden" name="name" value="Test4">
          <input type="hidden" name="price" value="35AUD">
          <input type="hidden" name="expires" value="2687914800">
          <label>
            <span>preview.quantity_label</span>
            <input type="number" name="quantity" min="1" value="1">
          </label>
          <button type="submit">preview.submit_caption_cart</button>
        </form>
      `,
    },
    {
      name: 'complex product with expiration duration (minutes)',
      form: {
        items: [
          {
            name: 'Test5',
            price: 40,
            expires_format: 'minutes',
            expires_value: 15,
            custom_options: [],
          },
        ],
      },
      link: 'https://acme.foxycart.com/cart?name=Test5&price=40AUD&expires=15',
      html: dedent`
        <form action="https://acme.foxycart.com/cart" method="post" target="_blank">
          <input type="hidden" name="name" value="Test5">
          <input type="hidden" name="price" value="40AUD">
          <input type="hidden" name="expires" value="15">
          <button type="submit">preview.submit_caption_cart</button>
        </form>
      `,
    },
    {
      name: 'complex product with custom options',
      form: {
        items: [
          {
            name: 'Test6',
            price: 45,
            custom_options: [
              { name: 'Option1', value: 'Option1DefaultValue', value_configurable: true },
              { name: 'Option2', value: 'Option2Value1' },
              { name: 'Option2', value: 'Option2Value2', price: 5 },
              { name: 'Option2', value: 'Option2Value3', price: 5, replace_price: true },
              { name: 'Option2', value: 'Option2Value4', price: -5 },
              { name: 'Option2', value: 'Option2Value5', weight: 5 },
              { name: 'Option2', value: 'Option2Value6', weight: 5, replace_weight: true },
              { name: 'Option2', value: 'Option2Value7', weight: -5 },
              { name: 'Option2', value: 'Option2Value8', code: 'FOOBAR' },
              { name: 'Option2', value: 'Option2Value9', code: 'FOOBAR', replace_code: true },
              {
                name: 'Option2',
                value: 'Option2Value10',
                item_category_uri: 'https://demo.api/hapi/item_categories/1',
              },
              {
                name: 'Option2',
                value: 'Option2Value11',
                price: 5,
                weight: -10,
                replace_weight: true,
                code: 'FOOBAR',
                item_category_uri: 'https://demo.api/hapi/item_categories/1',
              },
            ],
          },
        ],
      },
      html: dedent`
        <form action="https://acme.foxycart.com/cart" method="post" target="_blank">
          <input type="hidden" name="name" value="Test6">
          <input type="hidden" name="price" value="45AUD">
          <label>
            <span>preview.quantity_label</span>
            <input type="number" name="quantity" min="1" value="1">
          </label>
          <label>
            <span>Option1:</span>
            <input name="Option1" value="Option1DefaultValue">
          </label>
          <label>
            <span>Option2:</span>
            <select name="Option2">
              <option value="Option2Value1">Option2Value1</option>
              <option value="Option2Value2{p+5AUD}">Option2Value2</option>
              <option value="Option2Value3{p:5AUD}">Option2Value3</option>
              <option value="Option2Value4{p-5AUD}">Option2Value4</option>
              <option value="Option2Value5{w+5}">Option2Value5</option>
              <option value="Option2Value6{w:5}">Option2Value6</option>
              <option value="Option2Value7{w-5}">Option2Value7</option>
              <option value="Option2Value8{c+FOOBAR}">Option2Value8</option>
              <option value="Option2Value9{c:FOOBAR}">Option2Value9</option>
              <option value="Option2Value10{y:CATEGORY_1}">Option2Value10</option>
              <option value="Option2Value11{p+5AUD|w:10|y:CATEGORY_1|c+FOOBAR}">Option2Value11</option>
            </select>
          </label>
          <button type="submit">preview.submit_caption_cart</button>
        </form>
      `,
    },
    {
      name: 'simple product with cart options',
      form: {
        template_set_uri: 'https://demo.api/hapi/template_sets/1',
        redirect: 'https://example.com',
        coupon: 'TEST-COUPON-CODE',
        empty: 'reset',
        cart: 'checkout',
        items: [{ name: 'Test7', price: 50, custom_options: [] }],
      },
      link: 'https://acme.foxycart.com/cart?template_set=TEST&cart=checkout&redirect=https%3A%2F%2Fexample.com&coupon=TEST-COUPON-CODE&empty=reset&name=Test7&price=50CAD',
      html: dedent`
        <form action="https://acme.foxycart.com/cart" method="post" target="_blank">
          <input type="hidden" name="template_set" value="TEST">
          <input type="hidden" name="empty" value="reset">
          <input type="hidden" name="cart" value="checkout">
          <input type="hidden" name="redirect" value="https://example.com">
          <input type="hidden" name="coupon" value="TEST-COUPON-CODE">
          <input type="hidden" name="name" value="Test7">
          <input type="hidden" name="price" value="50CAD">
          <label>
            <span>preview.quantity_label</span>
            <input type="number" name="quantity" min="1" value="1">
          </label>
          <button type="submit">preview.submit_caption_checkout</button>
        </form>
      `,
    },
    {
      name: 'multiple simple products',
      form: {
        items: [
          { name: 'Test8Product1', price: 55, custom_options: [] },
          { name: 'Test8Product2', price: 60, custom_options: [] },
        ],
      },
      link: 'https://acme.foxycart.com/cart?name=Test8Product1&price=55AUD&2%3Aname=Test8Product2&2%3Aprice=60AUD',
      html: dedent`
        <form action="https://acme.foxycart.com/cart" method="post" target="_blank">
          <fieldset>
            <legend>Test8Product1</legend>
            <input type="hidden" name="name" value="Test8Product1">
            <input type="hidden" name="price" value="55AUD">
            <label>
              <span>preview.quantity_label</span>
              <input type="number" name="quantity" min="1" value="1">
            </label>
          </fieldset>
          <fieldset>
            <legend>Test8Product2</legend>
            <input type="hidden" name="2:name" value="Test8Product2">
            <input type="hidden" name="2:price" value="60AUD">
            <label>
              <span>preview.quantity_label</span>
              <input type="number" name="2:quantity" min="1" value="1">
            </label>
          </fieldset>
          <button type="submit">preview.submit_caption_cart</button>
        </form>
      `,
    },
    {
      name: 'multiple complex products with custom options',
      form: {
        items: [
          {
            name: 'Test9Product1',
            price: 65,
            sub_enabled: true,
            sub_frequency: '1m',
            sub_enddate_format: 'duration',
            sub_enddate: '2y',
            custom_options: [
              {
                name: 'Option1',
                value: 'Option1DefaultValue',
                value_configurable: true,
                required: true,
              },
            ],
          },
          {
            name: 'Test9Product2',
            price: 70,
            image: 'https://picsum.photos/200/300',
            url: 'https://example.com',
            custom_options: [
              { name: 'Option2', value: 'Option2Value1' },
              { name: 'Option2', value: 'Option2Value2', price: 5 },
              { name: 'Option2', value: 'Option2Value3', price: 5, replace_price: true },
            ],
          },
        ],
      },
      html: dedent`
        <form action="https://acme.foxycart.com/cart" method="post" target="_blank">
          <fieldset>
            <legend>Test9Product1</legend>
            <input type="hidden" name="name" value="Test9Product1">
            <input type="hidden" name="price" value="65AUD">
            <input type="hidden" name="sub_frequency" value="1m">
            <input type="hidden" name="sub_enddate" value="2y">
            <label>
              <span>preview.quantity_label</span>
              <input type="number" name="quantity" min="1" value="1">
            </label>
            <label>
              <span>Option1:</span>
              <input name="Option1" value="Option1DefaultValue" placeholder="preview.required" required>
            </label>
          </fieldset>
          <fieldset>
            <legend>Test9Product2</legend>
            <input type="hidden" name="2:name" value="Test9Product2">
            <input type="hidden" name="2:price" value="70AUD">
            <input type="hidden" name="2:image" value="https://picsum.photos/200/300">
            <input type="hidden" name="2:url" value="https://example.com">
            <label>
              <span>preview.quantity_label</span>
              <input type="number" name="2:quantity" min="1" value="1">
            </label>
            <label>
              <span>Option2:</span>
              <select name="2:Option2">
                <option value="Option2Value1">Option2Value1</option>
                <option value="Option2Value2{p+5AUD}">Option2Value2</option>
                <option value="Option2Value3{p:5AUD}">Option2Value3</option>
              </select>
            </label>
          </fieldset>
          <button type="submit">preview.submit_caption_cart</button>
        </form>
      `,
    },
  ];

  for (const testCase of testCases) {
    it(`generates form and link for ${testCase.name}`, async () => {
      const router = createRouter();
      const element = await fixture<Builder>(
        html`
          <foxy-experimental-add-to-cart-builder
            default-domain="foxycart.com"
            encode-helper="https://demo.api/virtual/encode"
            locale-codes="https://demo.api/hapi/property_helpers/7"
            store="https://demo.api/hapi/stores/0"
            @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
          >
          </foxy-experimental-add-to-cart-builder>
        `
      );

      await waitForIdle(element);
      element.edit(testCase.form);
      await element.requestUpdate();
      await waitForIdle(element);

      const form = element.renderRoot.querySelector('[infer="preview"] code');
      const link = element.renderRoot.querySelector('[infer="link"] a');
      const linkCopyButton = element.renderRoot.querySelector(
        '[infer="link"] foxy-copy-to-clipboard'
      );
      const formCopyButton = element.renderRoot.querySelector(
        '[infer="preview"] foxy-copy-to-clipboard'
      );

      expect(form?.textContent).to.equal(testCase.html);
      expect(link?.getAttribute('href')).to.equal(testCase.link);
      expect(linkCopyButton?.getAttribute('text')).to.equal(testCase.link);
      expect(formCopyButton?.getAttribute('text')).to.equal(testCase.html);
    });
  }

  describe('items form output', () => {
    const SCRIPT_URL = 'https://example.com/foxy-items-form.js';

    const create = async (itemsFormScript: string | null, useCartValidation = false) => {
      const router = createRouter();

      await router.handleRequest(
        new Request('https://demo.api/hapi/stores/0', {
          method: 'PATCH',
          body: JSON.stringify({ use_cart_validation: useCartValidation }),
        })
      )?.handlerPromise;

      const element = await fixture<Builder>(
        html`
          <foxy-experimental-add-to-cart-builder
            default-domain="foxycart.com"
            encode-helper="https://demo.api/virtual/encode"
            locale-codes="https://demo.api/hapi/property_helpers/7"
            store="https://demo.api/hapi/stores/0"
            items-form-script=${ifDefined(itemsFormScript ?? void 0)}
            @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
          >
          </foxy-experimental-add-to-cart-builder>
        `
      );

      await waitForIdle(element);
      return element;
    };

    const selectItemsForm = async (element: Builder, items: any[]) => {
      element.edit({ items });
      const control = element.renderRoot.querySelector<any>('[infer="preview"] [infer="output"]');
      control.setValue('items-form');
      await element.requestUpdate();
      await waitForIdle(element);
    };

    const mug = {
      name: 'Enamel mug',
      price: 12.34,
      code: 'MUG-ENAMEL-12',
      quantity: 2,
      custom_options: [],
    };

    it('has a reactive property/attribute "itemsFormScript"', () => {
      expect(Builder).to.have.nested.property('properties.itemsFormScript');
      expect(Builder).to.have.nested.property(
        'properties.itemsFormScript.attribute',
        'items-form-script'
      );

      expect(new Builder()).to.have.property('itemsFormScript', null);
    });

    it('does not render the output choice without items-form-script', async () => {
      const element = await create(null);
      const control = element.renderRoot.querySelector('[infer="preview"] [infer="output"]');
      expect(control).to.not.exist;
    });

    it('renders the output choice with items-form-script', async () => {
      const element = await create(SCRIPT_URL);
      const control = element.renderRoot.querySelector('[infer="preview"] [infer="output"]');

      expect(control).to.exist;
      expect(control).to.have.attribute('layout', 'summary-item');
      expect(control).to.have.deep.property('options', [
        { label: 'option_html_form', value: 'html-form' },
        { label: 'option_items_form', value: 'items-form' },
      ]);
    });

    it('keeps the HTML form by default', async () => {
      const element = await create(SCRIPT_URL);
      element.edit({ items: [mug] });
      await element.requestUpdate();

      const iframe = element.renderRoot.querySelector('[infer="preview"] iframe');
      expect(iframe?.getAttribute('srcdoc')).to.include('<form ');
      expect(element.renderRoot.querySelector('[infer="preview"] code')?.textContent).to.include(
        '<form '
      );
    });

    it('renders a sandboxed preview and the snippet in the items form output', async () => {
      const element = await create(SCRIPT_URL);
      await selectItemsForm(element, [mug, { ...mug, name: 'Tea towel', code: 'TOWEL-LINEN-01' }]);

      const iframe = element.renderRoot.querySelector('[infer="preview"] iframe')!;
      const sandbox = iframe.getAttribute('sandbox')!;
      expect(sandbox.split(' ')).to.include.members([
        'allow-scripts',
        'allow-forms',
        'allow-popups',
      ]);
      expect(sandbox).to.not.include('allow-same-origin');
      expect(iframe.getAttribute('srcdoc')).to.include(
        `<script type="module" src="${SCRIPT_URL}">`
      );
      expect(iframe.getAttribute('srcdoc')).to.include('foxy-items-form-preview-height');
      expect(iframe.getAttribute('srcdoc')).to.include("getPropertyValue('--lumo-base-color')");

      const code = element.renderRoot.querySelector('[infer="preview"] code')!.textContent!;
      expect(code).to.include(`<script type="module" src="${SCRIPT_URL}"></script>`);
      expect(code).to.include(
        '<foxy-items-form store-theme store="acme.foxycart.com" currency="aud" cart="add">'
      );
      expect(code).to.include(
        '<foxy-item name="Enamel mug" price="12.34" code="MUG-ENAMEL-12" quantity="2"></foxy-item>'
      );
      expect(code).to.include('name="Tea towel"');
      expect(code).to.include('</foxy-items-form>');

      const button = element.renderRoot.querySelector('[infer="preview"] foxy-copy-to-clipboard');
      expect(button).to.have.attribute('text', code);
    });

    describe('store settings', () => {
      // Stands in for the items form script: records what reaches the frame, in order.
      const standIn = `
        const log = [];
        addEventListener('foxy-product-settings', evt => log.push(['event', evt.detail]));
        customElements.define('foxy-items-form', class extends HTMLElement {
          connectedCallback() {
            log.push(['connected']);
            parent.postMessage({ type: 'stand-in-log', log }, '*');
          }
        });
      `;
      const STAND_IN_URL = `data:text/javascript;charset=utf-8,${encodeURIComponent(standIn)}`;

      const settings = {
        low_stock_threshold: 3,
        product_url: null,
        analytics: false,
        theme: {
          tokens: { 'primary-color': '#0a7d5a', 'font-family': 'a</script><b>\u2028b' },
          custom_css: '</style><script>alert(1)</script>\u2029',
        },
      };

      const render = async (storeSettings: Record<string, unknown> | null) => {
        const element = await create(STAND_IN_URL);
        element.storeSettings = storeSettings;
        await selectItemsForm(element, [mug]);
        return element;
      };

      const readFrameLog = (element: Builder) => {
        return new Promise<any[]>(resolve => {
          const iframe = element.renderRoot.querySelector<HTMLIFrameElement>('#itemsFormPreview')!;
          const listener = (evt: MessageEvent) => {
            if (evt.source !== iframe.contentWindow || evt.data?.type !== 'stand-in-log') return;
            window.removeEventListener('message', listener);
            resolve(evt.data.log);
          };
          window.addEventListener('message', listener);
          // Setting srcdoc again, even to the same markup, loads the frame again.
          iframe.setAttribute('srcdoc', iframe.srcdoc);
        });
      };

      it('has a non-attribute property "storeSettings" defaulting to null', () => {
        expect(new Builder()).to.have.property('storeSettings', null);
        expect(Builder).to.have.nested.property('properties.storeSettings.attribute', false);
      });

      it('leaves the preview without a settings script when storeSettings is null', async () => {
        const element = await render(null);
        const iframe = element.renderRoot.querySelector('#itemsFormPreview')!;
        expect(iframe.getAttribute('srcdoc')).to.not.include('CustomEvent');
        expect(await readFrameLog(element)).to.deep.equal([['connected']]);
      });

      it('gives the preview the settings for the snippet store before the items form connects', async () => {
        const element = await render(settings);
        const iframe = element.renderRoot.querySelector('#itemsFormPreview')!;
        expect(iframe.getAttribute('srcdoc')).to.include('foxy-product-settings');
        expect(iframe.getAttribute('sandbox')).to.not.include('allow-same-origin');

        const log = await readFrameLog(element);
        expect(log).to.deep.equal([
          ['event', { store: 'acme.foxycart.com', settings }],
          ['connected'],
        ]);
      });

      it('escapes the settings so no value can end the script', async () => {
        const element = await render(settings);
        const srcdoc = element.renderRoot
          .querySelector('#itemsFormPreview')!
          .getAttribute('srcdoc')!;
        expect(srcdoc).to.include('\\u003c/script>');
        expect(srcdoc).to.not.include('\u2028');
        expect(srcdoc).to.not.include('\u2029');
        expect(srcdoc).to.not.include('alert(1)</script>');
        // The snippet's script, the settings script, the height script and the theme script: no more.
        expect(srcdoc.match(/<\/script>/g)).to.have.length(4);
      });
    });

    it('maps checkout and optional item fields', async () => {
      const element = await create(SCRIPT_URL);
      element.edit({ cart: 'checkout', coupon: 'SPRING-10' });
      await selectItemsForm(element, [
        { ...mug, quantity: 1, quantity_min: 1, quantity_max: 5, weight: 0.5, expires_value: 60 },
      ]);

      const code = element.renderRoot.querySelector('[infer="preview"] code')!.textContent!;
      expect(code).to.include('cart="checkout"');
      expect(code).to.include('<input type="hidden" name="coupon" value="SPRING-10">');
      expect(code).to.include('quantity_max="5"');
      expect(code).to.include('weight="0.500"');
      expect(code).to.include('expires="60"');
      expect(code).to.not.include('quantity_min');
    });

    it('escapes merchant-typed values in the snippet', async () => {
      const element = await create('https://example.com/items.js?a=1&b="2"');
      await selectItemsForm(element, [{ ...mug, name: 'Mug "12 oz" <b>', code: 'MUG&<12>' }]);

      const code = element.renderRoot.querySelector('[infer="preview"] code')!.textContent!;
      expect(code).to.include('name="Mug &quot;12 oz&quot; &lt;b&gt;"');
      expect(code).to.include('code="MUG&amp;&lt;12&gt;"');
      expect(code).to.include('src="https://example.com/items.js?a=1&amp;b=&quot;2&quot;"');
      expect(code).to.not.include('<b>');
    });

    it('shows an unavailable message when the store uses HMAC cart validation', async () => {
      const element = await create(SCRIPT_URL, true);
      await selectItemsForm(element, [mug]);

      const preview = element.renderRoot.querySelector('[infer="preview"]')!;
      const message = preview.querySelector('foxy-i18n[infer="unavailable"]');
      expect(preview.querySelector('foxy-spinner[infer="unavailable"]')).to.exist;
      expect(message).to.have.attribute('key', 'items_form_hmac');
      expect(preview.querySelector('code')).to.not.exist;
      expect(preview.querySelector('iframe')).to.not.exist;
    });

    it('shows an unavailable message when an item has custom options', async () => {
      const element = await create(SCRIPT_URL);
      await selectItemsForm(element, [
        { ...mug, custom_options: [{ name: 'Color', value: 'Green' }] },
      ]);

      const preview = element.renderRoot.querySelector('[infer="preview"]')!;
      const message = preview.querySelector('foxy-i18n[infer="unavailable"]');
      expect(message).to.have.attribute('key', 'items_form_options');
      expect(preview.querySelector('code')).to.not.exist;
    });

    it('shows an unavailable message when an item has a custom amount', async () => {
      const element = await create(SCRIPT_URL);
      await selectItemsForm(element, [{ ...mug, price_configurable: true }]);

      const preview = element.renderRoot.querySelector('[infer="preview"]')!;
      const message = preview.querySelector('foxy-i18n[infer="unavailable"]');
      expect(message).to.have.attribute('key', 'items_form_open_price');
    });

    it('shows an unavailable message when an item has no code', async () => {
      const element = await create(SCRIPT_URL);
      await selectItemsForm(element, [{ ...mug, code: '' }]);

      const preview = element.renderRoot.querySelector('[infer="preview"]')!;
      const message = preview.querySelector('foxy-i18n[infer="unavailable"]');
      expect(message).to.have.attribute('key', 'paused_code_required');
    });

    it('sets the preview height from messages sent by the preview frame only', async () => {
      const element = await create(SCRIPT_URL);
      await selectItemsForm(element, [mug]);

      const iframe = element.renderRoot.querySelector<HTMLIFrameElement>(
        '[infer="preview"] iframe'
      )!;
      const send = (source: MessageEventSource | null, height: unknown) => {
        const data = { type: 'foxy-items-form-preview-height', height };
        window.dispatchEvent(new MessageEvent('message', { data, source }));
      };

      send(iframe.contentWindow, 321);
      expect(iframe.style.height).to.equal('321px');

      send(window, 123);
      expect(iframe.style.height).to.equal('321px');

      send(iframe.contentWindow, 99999);
      expect(iframe.style.height).to.equal('4000px');

      send(iframe.contentWindow, -5);
      expect(iframe.style.height).to.equal('0px');

      send(iframe.contentWindow, 'abc');
      expect(iframe.style.height).to.equal('0px');
    });
  });

  it('renders default slot', async () => {
    const element = await fixture<Builder>(
      html`<foxy-experimental-add-to-cart-builder></foxy-experimental-add-to-cart-builder>`
    );

    const slot = element.renderRoot.querySelector('slot:not([name])');
    expect(slot).to.exist;
  });

  describe('current user scope', () => {
    const create = async (scope = '') => {
      const router = createRouter();
      const element = await fixture<Builder>(html`
        <foxy-experimental-add-to-cart-builder
          current-user-scope=${scope}
          href="https://demo.api/hapi/experimental_add_to_cart_snippets/0"
          store="https://demo.api/hapi/stores/0"
          encode-helper="https://demo.api/virtual/encode"
          locale-codes="https://demo.api/hapi/property_helpers/7"
          default-domain="foxycart.com"
          @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
        >
        </foxy-experimental-add-to-cart-builder>
      `);

      await waitUntil(() => !!element.data, '', { timeout: 5000 });
      await element.requestUpdate();
      return element;
    };

    const getItemControl = async (element: Builder) => {
      const selector = '[infer="items"] [infer="item-group"] [infer="item"]';
      const control = element.renderRoot.querySelector<any>(selector)!;
      await control.requestUpdate();
      return control;
    };

    const isHidden = async (root: Element | DocumentFragment, selector: string) => {
      const control = root.querySelector<any>(selector)!;
      await control.requestUpdate();
      return control.hidden as boolean;
    };

    const getOptionDialog = async (element: Builder) => {
      const item = await getItemControl(element);
      const list = item.renderRoot.querySelector('[infer="custom-options"]');
      await list.requestUpdate();
      const dialog = list.renderRoot.querySelector('foxy-form-dialog');
      await dialog.requestUpdate();
      return dialog;
    };

    it('keeps selectors unchanged without a scope and with store_full_access', async () => {
      const element = await create();

      [null, 'store_full_access'].forEach(scope => {
        element.currentUserScope = scope;
        expect(element.hiddenSelector.toString()).to.equal(
          'header:copy-id header:copy-json undo submit create'
        );
        expect(element.readonlySelector.toString()).to.equal('');
      });
    });

    it('stays editable with stores_read', async () => {
      const element = await create('stores_read');
      expect(element.readonlySelector.toString()).to.equal('');
      expect(element.hiddenSelector.matches('delete', true)).to.be.false;
    });

    it('hides the template set picker without templates_read', async () => {
      const selector = '[infer="cart-settings"] [infer="template-set-uri"]';
      const element = await create('stores_read');
      expect(await isHidden(element.renderRoot, selector)).to.be.true;

      element.currentUserScope = 'stores_read templates_read';
      await element.requestUpdate();
      expect(await isHidden(element.renderRoot, selector)).to.be.false;
    });

    it('hides item category pickers without item_categories_read', async () => {
      const selector = '[infer="basics-group"] [infer="item-category-uri"]';
      const element = await create('stores_read');
      expect(await isHidden((await getItemControl(element)).renderRoot, selector)).to.be.true;
      expect((await getOptionDialog(element)).hiddenSelector.matches('category-group', true)).to.be
        .true;

      element.currentUserScope = 'stores_read item_categories_read';
      await element.requestUpdate();
      expect(await isHidden((await getItemControl(element)).renderRoot, selector)).to.be.false;
      expect((await getOptionDialog(element)).hiddenSelector.matches('category-group', true)).to.be
        .false;
    });

    const getPreviewState = (element: Builder) => {
      const preview = element.renderRoot.querySelector('[infer="preview"]')!;
      const spinner = preview.querySelector('foxy-spinner[infer="unavailable"]');
      const message = preview.querySelector('foxy-i18n[infer="unavailable"]');
      return { spinner, message, iframe: preview.querySelector('iframe') };
    };

    const waitForLoaders = async (element: Builder) => {
      await waitUntil(
        () => {
          const loaders = element.renderRoot.querySelectorAll<NucleonElement<any>>('foxy-nucleon');
          return [...loaders].every(loader => !loader.in('busy'));
        },
        '',
        { timeout: 5000 }
      );

      await element.requestUpdate();
    };

    it('shows an access error instead of loading forever with the area scope', async () => {
      const element = await create('stores_read payment_settings_read');
      await waitForLoaders(element);
      const { spinner, message } = getPreviewState(element);

      expect(spinner).to.have.attribute('state', 'error');
      expect(message).to.have.attribute('key', 'error_access_denied');
    });

    it('builds the code with stores_read templates_read item_categories_read', async () => {
      const element = await create('stores_read templates_read item_categories_read');
      await waitUntil(
        async () => {
          await element.requestUpdate();
          return !!getPreviewState(element).iframe;
        },
        '',
        { timeout: 5000 }
      );

      expect(getPreviewState(element).message).to.not.exist;
    });

    it('shows an access error for linked item categories without item_categories_read', async () => {
      const element = await create('stores_read templates_read');
      await waitForLoaders(element);
      expect(getPreviewState(element).message).to.have.attribute('key', 'error_access_denied');

      element.edit({
        items: element.form.items!.map(item => ({
          ...item,
          item_category_uri: undefined,
          custom_options: item.custom_options.map(o => ({ ...o, item_category_uri: undefined })),
        })),
      });

      await waitUntil(
        async () => {
          await element.requestUpdate();
          return !!getPreviewState(element).iframe;
        },
        '',
        { timeout: 5000 }
      );
    });
  });
});
