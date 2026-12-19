import './index';

import { expect, fixture, html, waitUntil } from '@open-wc/testing';
import { AdminProductForm } from './AdminProductForm';
import {
  ImageTooLargeError,
  LIMITS,
  combinationKey,
  defaultSkuPattern,
  optionValuesPattern,
  skuForCombination,
} from './catalog';
import { Data, ProductDefinition } from './types';
import { variantStockCache } from '../AdminProductCard/variant-stock';
import type { FetchEvent } from '../NucleonElement/FetchEvent';
import type { LitElement } from 'lit-element';

import { ifDefined } from 'lit-html/directives/if-defined';

import { InternalForm } from '../../internal/InternalForm/InternalForm';
import { NucleonElement } from '../NucleonElement/NucleonElement';
import { createRouter } from '../../../server/index';
import { getByTestId } from '../../../testgen/getByTestId';
import { getTestData } from '../../../testgen/getTestData';

/**
 * Waits for the dialogs in `root` that are closing, such as after Save, to finish: a dialog
 * says it's hidden, which is when the controls take what it edited, once it has left the screen.
 */
async function dialogsClosed(root: ParentNode) {
  type Dialog = HTMLElement & {
    updateComplete: Promise<unknown>;
    __connected: boolean;
    __visible: boolean;
  };
  const dialogs = Array.from(
    root.querySelectorAll<Dialog>('foxy-internal-admin-product-form-dialog, foxy-form-dialog')
  );
  const closing = () => dialogs.some(dialog => dialog.__connected && !dialog.__visible);
  if (!closing()) return;
  await waitUntil(() => !closing(), 'the dialog closes', { timeout: 3000 });
  await Promise.all(dialogs.map(dialog => dialog.updateComplete));
  await new Promise(resolve => setTimeout(resolve));
}

describe('AdminProductForm', () => {
  it('imports and registers foxy-internal-async-list-control', () => {
    expect(customElements.get('foxy-internal-async-list-control')).to.exist;
  });

  it('imports and registers foxy-internal-resource-picker-control', () => {
    expect(customElements.get('foxy-internal-resource-picker-control')).to.exist;
  });

  it('imports and registers foxy-internal-summary-control', () => {
    expect(customElements.get('foxy-internal-summary-control')).to.exist;
  });

  it('imports and registers foxy-internal-text-control', () => {
    expect(customElements.get('foxy-internal-text-control')).to.exist;
  });

  it('imports and registers foxy-internal-number-control', () => {
    expect(customElements.get('foxy-internal-number-control')).to.exist;
  });

  it('imports and registers foxy-internal-form', () => {
    expect(customElements.get('foxy-internal-form')).to.exist;
  });

  it('imports and registers itself as foxy-admin-product-form', () => {
    expect(customElements.get('foxy-admin-product-form')).to.equal(AdminProductForm);
  });

  it('imports and registers foxy-admin-product-tag-card', () => {
    expect(customElements.get('foxy-admin-product-tag-card')).to.exist;
  });

  it('imports and registers foxy-admin-product-tag-form', () => {
    expect(customElements.get('foxy-admin-product-tag-form')).to.exist;
  });

  it('imports and registers foxy-admin-product-card', () => {
    expect(customElements.get('foxy-admin-product-card')).to.exist;
  });

  it('imports and registers foxy-internal-admin-product-form-images-control', () => {
    expect(customElements.get('foxy-internal-admin-product-form-images-control')).to.exist;
  });

  it('imports and registers foxy-internal-text-area-control', () => {
    expect(customElements.get('foxy-internal-text-area-control')).to.exist;
  });

  it('has a default i18n namespace "admin-product-form"', () => {
    expect(AdminProductForm.defaultNS).to.equal('admin-product-form');
  });

  it('extends InternalForm', () => {
    expect(new AdminProductForm()).to.be.instanceOf(InternalForm);
  });

  it('extends NucleonElement', () => {
    expect(new AdminProductForm()).to.be.instanceOf(NucleonElement);
  });

  describe('v8n', () => {
    function run(form: Partial<Data>): (string | true)[] {
      const host = new AdminProductForm();
      return AdminProductForm.v8n.map(rule => rule(form as Data, host));
    }

    it('flags missing SKU', () => {
      expect(run({ definition: { name: 'X', price: 1 } as any })).to.include('sku:v8n_required');
    });

    it('flags overly long SKU', () => {
      expect(run({ sku: 'x'.repeat(256), definition: { name: 'X', price: 1 } as any })).to.include(
        'sku:v8n_too_long'
      );
    });

    it('flags missing definition.name', () => {
      expect(run({ sku: 'X', definition: { price: 1 } as any })).to.include('name:v8n_required');
    });

    it('takes a product with no name of its own when it inherits one', () => {
      const host = new AdminProductForm();
      host.parentProduct = { compiled_definition: { name: 'Yamaha Revstar' } } as Data;
      const form = { sku: 'REVSTAR-01-SUNBURST', definition: {} } as Data;
      expect(AdminProductForm.v8n.map(rule => rule(form, host))).to.not.include(
        'name:v8n_required'
      );

      host.parentProduct = { compiled_definition: {} } as Data;
      expect(AdminProductForm.v8n.map(rule => rule(form, host))).to.include('name:v8n_required');
    });

    it('flags negative definition.price', () => {
      expect(run({ sku: 'X', definition: { name: 'X', price: -5 } as any })).to.include(
        'price:v8n_negative'
      );
    });

    it('passes for a valid product', () => {
      const errors = run({ sku: 'X', definition: { name: 'X', price: 9.99 } as any }).filter(
        e => e !== true
      );
      expect(errors).to.deep.equal([]);
    });

    it('treats null/undefined price as valid (lets users clear price)', () => {
      const errors = run({ sku: 'X', definition: { name: 'X' } as any }).filter(e => e !== true);
      expect(errors).to.deep.equal([]);
    });
  });

  describe('rendered structure', () => {
    // Render the empty/idle template (no .data, no href) — same pattern as
    // ItemForm.test. This exercises the static structure of the template
    // (controls, property bindings, section placeholders) without
    // triggering real sub-collection fetches from the internal async-list
    // and resource-picker controls.

    it('renders stock rules as a section of their own after Inventory, giving the form the products to pick from', async () => {
      const element = await fixture<AdminProductForm>(html`
        <foxy-admin-product-form
          parent="https://demo.api/hapi/stores/0/products"
        ></foxy-admin-product-form>
      `);
      expect(
        element.renderRoot.querySelector('[data-testid="section-stock-rules"]'),
        'none for a product not yet created'
      ).to.not.exist;

      element.data = await getTestData<Data>('https://demo.api/hapi/products/0', createRouter());
      await element.requestUpdate();
      const section = element.renderRoot.querySelector('[data-testid="section-stock-rules"]')!;
      const inventory = element.renderRoot.querySelector('[data-testid="section-inventory"]')!;
      expect(section.parentElement, 'a top-level section').to.equal(inventory.parentElement);
      expect(inventory.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).to.be
        .ok;
      expect(inventory.querySelector('[infer="stock-rules"]'), 'not in Inventory').to.not.exist;

      const list = section.querySelector(
        'foxy-internal-async-list-control[infer="stock-rules"]'
      ) as HTMLElement & { formProps: Record<string, unknown> };
      expect(list, 'collapsible').to.have.attribute('layout', 'details');
      // A rule's dialog names it, so its form shows no header or dates of its own.
      expect(element.hiddenSelector.matches('stock-rules:dialog:header', true)).to.be.true;
      expect(element.hiddenSelector.matches('stock-rules:dialog:timestamps', true)).to.be.true;
      expect(element.hiddenSelector.matches('stock-rules', true), 'the list itself shows').to.be
        .false;
      expect(list).to.have.attribute('item', 'foxy-admin-product-stock-rule-card');
      expect(list).to.have.attribute('form', 'foxy-admin-product-stock-rule-form');
      expect(list.formProps).to.deep.equal({
        'products': 'https://demo.api/hapi/stores/0/products',
        '.currencyCode': null,
      });
      element.currencyCode = 'USD';
      await element.requestUpdate();
      expect(list.formProps).to.have.property('.currencyCode', 'USD');
    });

    it('lists the transactions a product was bought in, newest first, if it can be bought', async () => {
      const router = createRouter();
      const element = await fixture<AdminProductForm>(html`
        <foxy-admin-product-form @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}>
        </foxy-admin-product-form>
      `);
      expect(element.hiddenSelector.matches('transactions', true), 'none before the first save').to
        .be.true;

      // Setting href loads the product, so data set before it would be replaced.
      element.href = 'https://demo.api/hapi/products/0';
      await waitUntil(() => element.in({ idle: 'snapshot' }), '', { timeout: 5000 });
      const data = element.data!;
      element.data = { ...data, product_type: 'standalone' };
      element.getTransactionPageHref = href => `/transactions/${href.split('/').pop()}`;
      await element.requestUpdate();
      const section = element.renderRoot.querySelector('[data-testid="section-transactions"]')!;
      const logs = element.renderRoot.querySelector('[data-testid="section-logs"]')!;
      expect(section.compareDocumentPosition(logs) & Node.DOCUMENT_POSITION_FOLLOWING, 'above Logs')
        .to.be.ok;

      const list = section.querySelector(
        'foxy-internal-async-list-control[infer="transactions"]'
      ) as HTMLElement & {
        getPageHref: (href: string) => string;
        extendFilter: (params: URLSearchParams) => void;
      };
      expect(list).to.not.have.attribute('layout');
      expect(list).to.have.attribute('item', 'foxy-transaction-card');
      const first = new URL(list.getAttribute('first')!);
      expect(first.pathname.endsWith('/stores/0/transactions')).to.be.true;
      expect(first.searchParams.get('items:product_id')).to.equal('0');
      expect(first.searchParams.get('zoom')).to.equal('items');
      expect(list.getPageHref('https://demo.api/hapi/transactions/7')).to.equal('/transactions/7');
      const params = new URLSearchParams();
      list.extendFilter(params);
      expect(params.get('order')).to.equal('transaction_date desc');

      for (const type of ['parent', 'template'] as const) {
        element.data = { ...data, product_type: type };
        await element.requestUpdate();
        expect(element.hiddenSelector.matches('transactions', true), type).to.be.true;
      }
      element.data = { ...data, product_type: 'variant' };
      await element.requestUpdate();
      expect(element.hiddenSelector.matches('transactions', true), 'variant').to.be.false;
    });

    it("lists the saved product's log, newest first, with filters", async () => {
      const router = createRouter();
      const element = await fixture<AdminProductForm>(html`
        <foxy-admin-product-form @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}>
        </foxy-admin-product-form>
      `);
      expect(element.hiddenSelector.matches('logs', true), 'none before the first save').to.be.true;

      element.href = 'https://demo.api/hapi/products/0';
      await waitUntil(() => element.in({ idle: 'snapshot' }), '', { timeout: 5000 });
      await element.requestUpdate();
      const list = element.renderRoot.querySelector(
        '[data-testid="section-logs"] foxy-internal-async-list-control[infer="logs"]'
      ) as HTMLElement & {
        filters: { path: string }[];
        extendFilter: (params: URLSearchParams) => void;
      };
      expect(list, 'always open').to.not.have.attribute('layout');
      expect(list).to.have.attribute('item', 'foxy-admin-product-log-card');
      expect(list).to.have.attribute('first', element.data!._links['fx:product_logs'].href);
      expect(list, 'read-only').to.not.have.attribute('form');
      expect(list.filters.map(filter => filter.path)).to.deep.equal([
        'type',
        'source',
        'date_created',
      ]);

      const params = new URLSearchParams();
      list.extendFilter(params);
      expect(params.get('order')).to.equal('date_created desc');
      const ordered = new URLSearchParams('order=date_created');
      list.extendFilter(ordered);
      expect(ordered.get('order'), "keeps the filter's own order").to.equal('date_created');
    });

    it('binds the list price control to definition.list_price', async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      const ctrl = element.renderRoot.querySelector(
        'foxy-internal-number-control[infer="list-price"]'
      );
      expect(ctrl).to.have.attribute('property', 'definition.list_price');
    });

    it("shows a variant's inherited values as placeholders", async () => {
      const router = createRouter();
      const element = await fixture<AdminProductForm>(html`
        <foxy-admin-product-form
          href="https://demo.api/hapi/products/2"
          @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
        >
        </foxy-admin-product-form>
      `);
      await waitUntil(() => element.in({ idle: 'snapshot' }), '', { timeout: 5000 });
      await element.requestUpdate();

      const parent = await getTestData<Data>('https://demo.api/hapi/products/1', router);

      const price = element.renderRoot.querySelector('foxy-internal-number-control[infer="price"]');
      const inheritedPrice = parent.compiled_definition?.price;
      if (inheritedPrice !== undefined) {
        expect(price).to.have.attribute('placeholder', String(inheritedPrice));
      }
    });

    it('starts a new product with its basics and catalog place, and shows the rest once saved', async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      const root = element.renderRoot;
      const shown = (el: Element | null) => !!el && getComputedStyle(el).display !== 'none';
      const control = (infer: string) => root.querySelector(`[infer="${infer}"]`);
      const section = (key: string) => root.querySelector(`[data-testid="section-${key}"]`);
      const rows = ['kind', 'template', 'name', 'sku', 'price', 'description'];
      const catalog = ['category', 'collection', 'hidden'];
      const later = ['list-price', 'weight', 'brand', 'images'];
      const laterSections = ['properties', 'modifiers', 'variants', 'inventory'];

      const check = async (isNew: boolean) => {
        for (const infer of later) {
          await waitUntil(
            () => shown(control(infer)) !== isNew,
            `${infer} ${isNew ? 'hidden' : 'shown'}`
          );
        }
        for (const key of laterSections) {
          expect(shown(section(key)), key).to.equal(!isNew);
        }
        for (const infer of [...rows.slice(1), ...catalog]) {
          expect(shown(control(infer)), infer).to.be.true;
        }
        expect(shown(section('catalog'))).to.be.true;
      };

      await check(true);
      expect(shown(control('kind')), 'a new product picks its type').to.be.true;
      type Section = HTMLElement & { label: string; helperText: string };
      const catalogSection = () => section('catalog') as Section;
      expect(catalogSection().label, 'no title while new').to.equal('');
      expect(catalogSection().helperText).to.equal('');
      const note = () => root.querySelector('[data-testid="new-product-note"]');
      expect(note(), 'says what comes after the first save').to.include.text('new_product_note');
      expect(note(), 'as an info notice').to.have.attribute('role', 'note');
      expect(note()).to.have.class('bg-primary-10');
      expect(note()!.nextElementSibling, 'at the bottom, above the buttons').to.have.property(
        'localName',
        'foxy-internal-timestamps-control'
      );
      element.edit({ product_type: 'template' });
      await element.requestUpdate();
      expect(note()).to.include.text('new_template_note');
      element.edit({ product_type: 'standalone' });
      await element.requestUpdate();

      // Once saved, the whole form.
      element.data = await getTestData<Data>('https://demo.api/hapi/products/0', createRouter());
      element.href = 'https://demo.api/hapi/products/0';
      await element.requestUpdate();
      await check(false);
      expect(catalogSection().label).to.equal('sections.catalog.title');
      expect(catalogSection().helperText).to.equal('sections.catalog.description');
      expect(note(), 'nothing left to wait for').to.not.exist;

      // A new variant needs its options, images and stock from the start.
      const variant = await fixture<AdminProductForm>(html`
        <foxy-admin-product-form
          .parentProduct=${{ product_type: 'parent', compiled_definition: {} } as unknown as Data}
        ></foxy-admin-product-form>
      `);
      expect(variant.hiddenSelector.matches('images', true)).to.be.false;
      expect(variant.hiddenSelector.matches('inventory', true)).to.be.false;
    });

    it('renders each section as an always-open section summary, titled but for general and the lists', async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      const sections = Array.from(
        element.renderRoot.querySelectorAll<HTMLElement & { label: string; helperText: string }>(
          '[data-testid^="section-"]'
        )
      ).filter(section => section.localName === 'foxy-internal-summary-control');

      expect(sections.map(section => section.dataset.testid)).to.deep.equal([
        'section-general',
        'section-properties',
        'section-modifiers',
        'section-variants',
        'section-catalog',
        'section-inventory',
      ]);
      expect(element.renderRoot.querySelector('[infer="variants"]')).to.not.exist;

      for (const section of sections) {
        const key = section.dataset.testid!.replace('section-', '');
        // General is the product itself; the lists draw their own titles, as images do.
        // Catalog is untitled while the product is new, as it is here.
        const titled = !['general', 'modifiers', 'properties', 'catalog'].includes(key);
        // Every title has a description under it.
        const described = titled;
        expect(section).to.have.attribute('layout', 'section');
        expect(section.label, key).to.equal(titled ? `sections.${key}.title` : '');
        expect(section.helperText, key).to.equal(described ? `sections.${key}.description` : '');
      }
    });

    it('titles the form with the saved name and SKU, not unsaved edits', async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      const title = () => element.headerTitleOptions as { context: string; name?: string };
      expect(title().context).to.equal('new');

      const saved = (data: Record<string, unknown>) =>
        ({ _links: { self: { href: 'https://demo.api/hapi/products/0' } }, ...data } as Data);

      element.data = saved({ sku: 'WIDGET-001', definition: { name: 'Acme Widget' } });
      expect(title()).to.include({ context: 'name_sku', name: 'Acme Widget', sku: 'WIDGET-001' });

      element.edit({ sku: 'WIDGET-002', definition: { name: 'Acme Gadget' } });
      expect(title()).to.include({ name: 'Acme Widget', sku: 'WIDGET-001' });

      element.data = saved({
        sku: 'WIDGET-001-RED',
        definition: {},
        compiled_definition: { name: 'Acme Widget' },
      });
      expect(title()).to.include({ context: 'name_sku', name: 'Acme Widget' });

      element.data = saved({ sku: '', definition: { name: 'Acme Widget' } });
      expect(title().context).to.equal('name');

      element.data = saved({ sku: 'WIDGET-001', definition: {} });
      expect(title().context).to.equal('sku');

      element.data = saved({ sku: '', definition: {} });
      expect(title().context).to.equal('existing');
    });

    it('picks a product or a template with a Type select, the template to start from below it', async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      const group = element.renderRoot.querySelector('[data-testid="kind"]') as HTMLElement & {
        label: string;
        helperText: string;
      };
      expect(group.localName).to.equal('foxy-internal-summary-control');
      expect(group).to.not.have.attribute('layout');
      expect(group.label).to.equal('');
      expect(group.helperText).to.equal('');
      const children = Array.from(group.children);
      expect(children.map(child => child.getAttribute('infer'))).to.deep.equal([
        'kind',
        'template',
      ]);
      expect(children[1].localName).to.equal('foxy-internal-resource-picker-control');
      type Select = HTMLElement & {
        setValue: (v: string) => void;
        getValue: () => string;
        options: { value: string; label: string }[];
        helperText: string;
      };
      const kind = () => group.querySelector('[infer="kind"]') as Select;
      expect(kind().localName).to.equal('foxy-internal-select-control');
      expect(kind()).to.have.attribute('layout', 'summary-item');
      expect(kind(), 'its description behind a (?) icon').to.have.attribute(
        'helper-text-as-tooltip'
      );
      expect(kind().options).to.deep.equal([
        { value: 'standalone', label: 'option_product' },
        { value: 'template', label: 'option_template' },
      ]);

      // A product by default, described as one.
      const title = () =>
        element.renderRoot.querySelector('foxy-i18n[infer="header"]')!.getAttribute('options')!;
      const templatePicker = () =>
        element.renderRoot.querySelector(
          'foxy-internal-resource-picker-control[infer="template"]'
        ) as HTMLElement & { hidden: boolean };
      expect(kind().getValue()).to.equal('standalone');
      expect(kind().helperText).to.equal('general.kind.helper_text_product');
      expect(templatePicker().parentElement, 'under Type, not in Catalog').to.equal(group);
      expect(JSON.parse(title()).context).to.equal('new');
      expect(templatePicker().hidden).to.be.false;

      // A template: titled and described as one, with no template of its own to pick.
      element.edit({ inherit_from_id: 4 });
      kind().setValue('template');
      await element.requestUpdate();
      expect(element.form.product_type).to.equal('template');
      expect(element.form.inherit_from_id, 'the template picked goes').to.be.null;
      expect(kind().getValue()).to.equal('template');
      expect(kind().helperText).to.equal('general.kind.helper_text_template');
      expect(JSON.parse(title()).context).to.equal('new_template');
      expect(element.hiddenSelector.matches('general:template', true)).to.be.true;
      await waitUntil(() => templatePicker().hidden, 'the Template picker hides');

      kind().setValue('standalone');
      await element.requestUpdate();
      expect(element.form.product_type).to.equal('standalone');
      expect(JSON.parse(title()).context).to.equal('new');
      await waitUntil(() => !templatePicker().hidden, 'and comes back');
    });

    describe('properties', () => {
      type Props = HTMLElement & {
        updateComplete: Promise<unknown>;
        renderRoot: ShadowRoot;
      };
      type Row = Props & { getValue: () => string };

      async function mount(readonly = false) {
        const element = await fixture<AdminProductForm>(
          html`<foxy-admin-product-form ?readonly=${readonly}></foxy-admin-product-form>`
        );
        // A saved product: a new one leaves Properties for after its first save.
        element.data = await getTestData<Data>('https://demo.api/hapi/products/0', createRouter());
        element.edit({
          definition: {
            name: 'Tee',
            properties: { material: 'Organic cotton', care: ['Machine wash', 'Line dry'] },
          },
        });
        const control = element.renderRoot.querySelector(
          'foxy-internal-admin-product-form-properties-control[infer="properties"]'
        ) as Props;
        const settle = async () => {
          await element.requestUpdate();
          await control.updateComplete;
          await dialog().updateComplete;
          await dialogsClosed(control.renderRoot);
        };
        const dialog = () =>
          control.renderRoot.querySelector('[data-testid="property-dialog"]') as Props & {
            open: boolean;
            hide: (cancelled?: boolean) => Promise<void>;
          };
        const all = (id: string) =>
          [control.renderRoot, dialog().renderRoot].flatMap(root =>
            Array.from(root.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`))
          );
        const type = async (id: string, index: number, value: string) => {
          const row = all(id)[index] as Row;
          await row.updateComplete;
          const input = row.renderRoot.querySelector('input')!;
          input.value = value;
          input.dispatchEvent(new Event('input'));
          await settle();
        };
        const click = async (id: string, index = 0) => {
          all(id)[index].click();
          await settle();
          await settle();
        };
        const props = () => element.form.definition?.properties;
        // The values are the shared editable list: typed into its input, added with Enter.
        const list = () =>
          dialog().renderRoot.querySelector('[data-testid="property-value-list"]') as Props & {
            getValue: () => string[];
          };
        const values = () => list().getValue();
        const addValue = async (text: string) => {
          await list().updateComplete;
          // The last input adds; the ones before it edit values in place.
          const inputs = list().renderRoot.querySelectorAll('input');
          const input = inputs[inputs.length - 1];
          input.value = text;
          input.dispatchEvent(new InputEvent('input'));
          input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
          await settle();
          await settle();
        };
        const handles = () =>
          Array.from(list().renderRoot.querySelectorAll<HTMLElement>('[data-testid="handle"]'));
        const format = () =>
          all('property-format')[0] as HTMLElement & {
            getValue: () => string;
            setValue: (value: string) => void;
          };
        const setFormat = async (value: 'single' | 'multiple') => {
          format().setValue(value);
          await settle();
          await settle();
        };
        await element.requestUpdate();
        await control.updateComplete;
        return {
          element,
          control,
          dialog,
          all,
          type,
          click,
          settle,
          props,
          list,
          values,
          addValue,
          handles,
          format,
          setFormat,
        };
      }

      it('lists each property with its values', async () => {
        const { all } = await mount();
        expect(all('property').map(row => row.dataset.name)).to.deep.equal(['material', 'care']);
        expect(all('property-name').map(n => n.textContent!.trim())).to.deep.equal([
          'material',
          'care',
        ]);
        expect(all('property-values').map(n => n.textContent!.trim())).to.deep.equal([
          'Organic cotton',
          'Machine wash, Line dry',
        ]);
        // As a two-line card: the values wrap when narrow, and are body-sized on one line when wide.
        const subtitle = all('property-values')[0];
        expect(subtitle).to.have.class('sm-text-m');
        expect(subtitle).to.have.class('sm-truncate');
        expect(subtitle).to.not.have.class('truncate');
        expect(subtitle.parentElement).to.have.class('sm-flex');

        // Always open, titled and described as a section is.
        const list = all('properties')[0] as HTMLElement & { label: string; helperText: string };
        expect(list).to.not.have.attribute('layout');
        expect(list.label).to.equal('label');
        expect(list.helperText).to.equal('helper_text');
      });

      it('edits a property in place, on Save', async () => {
        const { all, type, click, props, dialog, list, values, addValue, format, setFormat } =
          await mount();
        await click('property-open', 0);
        expect(dialog().open).to.be.true;
        // Stored as a string, it opens as a single value, below Name in the same group.
        expect(format().getValue()).to.equal('single');
        expect(format().parentElement!.dataset.testid).to.equal('property-fields');
        // The single value has a group of its own, without a title.
        const single = all('property-value')[0].closest('foxy-internal-summary-control')!;
        expect(single.getAttribute('data-testid')).to.equal('property-single-value');
        expect((single as HTMLElement & { label: string }).label).to.equal('');
        expect(list(), 'no list for a single value').to.not.exist;
        expect(
          (all('property-value')[0] as HTMLElement & { getValue: () => string }).getValue()
        ).to.equal('Organic cotton');

        await setFormat('multiple');
        expect(list().localName).to.equal('foxy-internal-editable-list-control');
        expect(all('property-value'), 'the list replaces the value row').to.be.empty;
        expect(values()).to.deep.equal(['Organic cotton']);
        await type('property-name-field', 0, ' fabric ');
        await addValue('Linen');
        expect(values()).to.deep.equal(['Organic cotton', 'Linen']);
        expect(props()).to.have.property('material', 'Organic cotton');

        await click('save-button');
        expect(dialog().open).to.be.false;
        expect(props()).to.deep.equal({
          fabric: ['Organic cotton', 'Linen'],
          care: ['Machine wash', 'Line dry'],
        });
        expect(Object.keys(props()!)).to.deep.equal(['fabric', 'care']);
        expect(all('property-values')[0].textContent!.trim()).to.equal('Organic cotton, Linen');
      });

      it('drops the edits on Cancel', async () => {
        const { type, click, props, dialog } = await mount();
        await click('property-open', 1);
        await type('property-name-field', 0, 'upkeep');
        await dialog().hide(true);
        expect(props()).to.deep.equal({
          material: 'Organic cotton',
          care: ['Machine wash', 'Line dry'],
        });
      });

      it('adds a property last, a single value stored as a string', async () => {
        const { type, click, props, dialog, format } = await mount();
        await click('add-property');
        expect(dialog().open).to.be.true;
        expect(dialog()).to.have.attribute('header', 'new_property');
        expect(format().getValue(), 'a new one starts single').to.equal('single');
        await type('property-name-field', 0, 'fit');
        await type('property-value', 0, 'Slim');
        await click('save-button');
        expect(Object.keys(props()!)).to.deep.equal(['material', 'care', 'fit']);
        expect(props()!.fit).to.equal('Slim');
      });

      it('keeps Save closed while the name is wrong, and shows why', async () => {
        const { type, click, props, dialog, all } = await mount();
        await click('add-property');
        await click('save-button');
        expect(dialog().open).to.be.true;
        expect(all('property-name-field-error')[0]).to.include.text('v8n_name_required');

        await type('property-name-field', 0, 'MATERIAL');
        expect(all('property-name-field-error')[0]).to.include.text('v8n_name_taken');
        await type('property-value', 0, 'Wool');
        await click('save-button');
        expect(dialog().open).to.be.true;

        await type('property-name-field', 0, 'weave');
        await click('save-button');
        expect(dialog().open).to.be.false;
        expect(props()!.weave).to.equal('Wool');
      });

      it('removes a property by swipe or from its dialog, and the last one removes properties', async () => {
        const { element, click, props, dialog } = await mount();
        await click('property-remove', 0);
        expect(props()).to.deep.equal({ care: ['Machine wash', 'Line dry'] });

        await click('property-open', 0);
        await click('remove-property');
        expect(dialog().open).to.be.false;
        expect(element.form.definition).to.not.have.property('properties');
        expect(element.form.definition?.name).to.equal('Tee');
      });

      it('saves a property with an empty value as an empty string', async () => {
        const { type, click, props, dialog } = await mount();
        await click('add-property');
        await type('property-name-field', 0, 'gift');
        await click('save-button');
        expect(dialog().open).to.be.false;
        expect(props()!.gift).to.equal('');
      });

      it('reorders values by their drag handles, keeps duplicates, and removes one from the draft only', async () => {
        const { click, props, list, values, addValue, handles, settle } = await mount();
        await click('property-open', 1);
        expect(list().hasAttribute('sortable')).to.be.true;
        expect(handles()).to.have.length(2);

        handles()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
        await settle();
        await settle();
        expect(values()).to.deep.equal(['Line dry', 'Machine wash']);
        expect(props()!.care, 'only the draft moves').to.deep.equal(['Machine wash', 'Line dry']);

        const edit = list().renderRoot.querySelector<HTMLInputElement>(
          '[data-testid="item-input"]'
        )!;
        edit.value = 'Dry clean';
        edit.dispatchEvent(new Event('change'));
        await settle();
        expect(values(), 'edited in place').to.deep.equal(['Dry clean', 'Machine wash']);
        edit.value = 'Line dry';
        edit.dispatchEvent(new Event('change'));
        await settle();

        await addValue('Line dry');
        expect(values(), 'a value may repeat').to.deep.equal([
          'Line dry',
          'Machine wash',
          'Line dry',
        ]);

        const remove = list().renderRoot.querySelectorAll<HTMLButtonElement>('li button')[2];
        remove.click();
        await settle();
        expect(values()).to.deep.equal(['Line dry', 'Machine wash']);
        expect(props()!.care).to.deep.equal(['Machine wash', 'Line dry']);

        await click('save-button');
        expect(props()!.care).to.deep.equal(['Line dry', 'Machine wash']);
      });

      it('keeps a multi-value one as a list, even with one value, and a single one as a string', async () => {
        const { element, click, props, format, setFormat, values, addValue, settle } =
          await mount();
        element.edit({ definition: { ...element.form.definition, properties: { fit: ['Slim'] } } });
        await settle();
        await click('property-open', 0);
        expect(format().getValue()).to.equal('multiple');
        await click('save-button');
        expect(props()!.fit, 'still a list').to.deep.equal(['Slim']);

        await click('property-open', 0);
        await addValue('Regular');
        expect(values()).to.deep.equal(['Slim', 'Regular']);
        await setFormat('single');
        await click('save-button');
        expect(props()!.fit, 'the first value, as a string').to.equal('Slim');
      });

      it('offers no edits when read-only', async () => {
        const { all } = await mount(true);
        expect(all('add-property')).to.have.length(0);
        expect(all('property-swipe')).to.have.length(0);
        expect(all('property-remove')).to.have.length(0);
        const buttons = all('property-open') as HTMLButtonElement[];
        expect(buttons).to.have.length(2);
        buttons.forEach(button => expect(button.disabled).to.be.true);
      });
    });

    it("lists a template's products, filtered by inherit_from_id", async () => {
      // The API doesn't return a resource's id, so the form reads it from the self link.
      const router = createRouter();
      const element = await fixture<AdminProductForm>(html`
        <foxy-admin-product-form
          href="https://demo.api/hapi/products/4"
          parent="https://demo.api/hapi/stores/0/products"
          @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
        >
        </foxy-admin-product-form>
      `);
      await waitUntil(() => element.in({ idle: 'snapshot' }), '', { timeout: 5000 });
      const template = { ...element.data } as Partial<Data>;
      delete template.id;
      element.data = template as Data;
      await element.requestUpdate();

      const list = element.renderRoot.querySelector(
        'foxy-internal-async-list-control[infer="template-products"]'
      );
      expect(list).to.have.attribute(
        'first',
        'https://demo.api/hapi/stores/0/products?inherit_from_id=4'
      );
      expect(element.hiddenSelector.matches('template-products', true)).to.be.false;
      expect(element.hiddenSelector.matches('stock-rules', true)).to.be.true;
    });

    it('binds the name control to definition.name via property attribute', async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      const ctrl = element.renderRoot.querySelector(
        'foxy-internal-text-control[infer="name"]'
      ) as HTMLElement | null;
      expect(ctrl).to.exist;
      expect(ctrl?.getAttribute('property')).to.equal('definition.name');
    });

    it('binds the price control to definition.price via property attribute', async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      const ctrl = element.renderRoot.querySelector(
        'foxy-internal-number-control[infer="price"]'
      ) as HTMLElement | null;
      expect(ctrl).to.exist;
      expect(ctrl?.getAttribute('property')).to.equal('definition.price');
    });

    it('lists the name, SKU and weight, then the prices in a group of their own', async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      const basics = (await getByTestId(element, 'basics'))!;
      const prices = (await getByTestId(element, 'prices')) as HTMLElement & {
        label: string;
        helperText: string;
      };
      expect(prices.previousElementSibling).to.equal(basics);
      expect(prices.label, 'no title').to.equal('');
      expect(prices.helperText).to.equal('');
      // The same infer as the basics, so the rows keep their general:* paths.
      expect(prices).to.have.attribute('infer', 'general');

      const rows = (group: HTMLElement) => Array.from(group.querySelectorAll(':scope > [infer]'));
      for (const [group, infers] of [
        [basics, ['name', 'sku', 'weight']],
        [prices, ['price', 'list-price', 'other-currencies']],
      ] as const) {
        expect(group.localName).to.equal('foxy-internal-summary-control');
        expect(group).to.not.have.attribute('layout');
        expect(rows(group).map(node => node.getAttribute('infer'))).to.deep.equal(infers);
      }
      // The other currencies row draws its own button, so it has no layout.
      for (const control of [...rows(basics), ...rows(prices)]) {
        if (control.getAttribute('infer') === 'other-currencies') continue;
        expect(control, control.getAttribute('infer')!).to.have.attribute('layout', 'summary-item');
      }
    });

    it('leaves out a price, list price or weight that is emptied, so it inherits again', async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      element.edit({
        definition: { name: 'Bourbon Barrel Stout', price: 14.95, list_price: 17.5 },
      });
      const control = (infer: string) =>
        element.renderRoot.querySelector(
          `foxy-internal-number-control[infer="${infer}"]`
        ) as HTMLElement & { setValue: (value: number) => void };

      control('price').setValue(NaN);
      control('list-price').setValue(16.25);
      expect(element.form.definition).to.deep.equal({
        name: 'Bourbon Barrel Stout',
        list_price: 16.25,
      });
    });

    describe('organization', () => {
      type Picker = HTMLElement & { helperText: string; placeholder: string };

      const picker = (element: AdminProductForm) =>
        element.renderRoot.querySelector(
          'foxy-internal-resource-picker-control[infer="category"]'
        ) as Picker;

      // The inherited category's text, with what it was given, in place of the translation.
      const showOptions = (element: AdminProductForm) =>
        Object.defineProperty(element, 't', {
          configurable: true,
          value: (key: string, options?: { category?: string }) =>
            options?.category ? `${key}(${options.category})` : key,
        });

      it('lists the brand, category, collection and catalog listing as rows of one untitled group', async () => {
        const element = await fixture<AdminProductForm>(
          html`<foxy-admin-product-form></foxy-admin-product-form>`
        );
        const group = (await getByTestId(element, 'organization')) as HTMLElement & {
          label: string;
          helperText: string;
        };
        expect(group.localName).to.equal('foxy-internal-summary-control');
        expect(group).to.not.have.attribute('layout');
        expect(group.label).to.equal('');
        expect(group.helperText).to.equal('');
        const rows = Array.from(group.querySelectorAll(':scope > [infer]'));
        expect(rows.map(child => child.getAttribute('infer'))).to.deep.equal([
          'brand',
          'category',
          'collection',
          'hidden',
        ]);
        for (const child of Array.from(group.querySelectorAll('[infer]')).slice(0, 3)) {
          expect(child).to.have.attribute('layout', 'summary-item');
        }
        // Each row explains itself behind a (?) icon.
        for (const child of rows) {
          const key = child.getAttribute('infer');
          expect(child, `${key}`).to.have.attribute('helper-text-as-tooltip');
        }
      });

      it('says where an inherited category comes from, on its row and in secondary text', async () => {
        const element = await fixture<AdminProductForm>(html`
          <foxy-admin-product-form
            item-categories="https://demo.api/hapi/stores/0/item_categories"
          ></foxy-admin-product-form>
        `);
        showOptions(element);

        element.parentProduct = {
          product_type: 'template',
          compiled_definition: { category_code: 'TICKETS' },
        } as Data;
        await element.requestUpdate();
        expect(picker(element).placeholder).to.equal('general.category.from_template(TICKETS)');
        expect(picker(element).helperText).to.equal('helper_text');

        element.parentProduct = {
          product_type: 'parent',
          compiled_definition: { category_code: 'TICKETS' },
        } as Data;
        await element.requestUpdate();
        expect(picker(element).placeholder).to.equal('general.category.from_parent(TICKETS)');

        element.edit({ definition: { category_code: 'VIP-TICKETS' } });
        await element.requestUpdate();
        expect(picker(element).placeholder).to.not.include('TICKETS');
      });

      it("names an inherited category by the store's item category, or by its code", async () => {
        const router = createRouter();
        const requests: string[] = [];
        const categories = {
          total_items: 2,
          _embedded: {
            'fx:item_categories': [
              { code: 'WHOLE-BEAN', name: 'Whole bean coffee' },
              { code: 'GIFT-WRAP', name: 'Gift wrap' },
            ],
          },
        };
        const element = await fixture<AdminProductForm>(html`
          <foxy-admin-product-form
            href="https://demo.api/hapi/products/0"
            @fetch=${(evt: FetchEvent) => {
              if (!evt.request.url.includes('/item_categories')) return router.handleEvent(evt);
              requests.push(evt.request.url);
              evt.preventDefault();
              evt.respondWith(Promise.resolve(new Response(JSON.stringify(categories))));
            }}
          ></foxy-admin-product-form>
        `);
        await waitUntil(() => element.in({ idle: 'snapshot' }), '', { timeout: 5000 });
        showOptions(element);
        expect(requests).to.have.length(1);
        expect(requests[0]).to.include('https://demo.api/hapi/stores/0/item_categories?');

        element.parentProduct = {
          product_type: 'template',
          compiled_definition: { category_code: 'WHOLE-BEAN' },
        } as Data;
        await element.requestUpdate();
        expect(picker(element).placeholder).to.equal(
          'general.category.from_template(Whole bean coffee)'
        );

        element.parentProduct = {
          product_type: 'template',
          compiled_definition: { category_code: 'HOLIDAY-GIFTS' },
        } as Data;
        await element.requestUpdate();
        expect(picker(element).placeholder).to.equal(
          'general.category.from_template(HOLIDAY-GIFTS)'
        );
      });

      it("takes a category compiled in that nothing it inherits from sets as its collection's", async () => {
        const router = createRouter();
        const product = await getTestData<Data>('https://demo.api/hapi/products/0', router);
        const element = await fixture<AdminProductForm>(html`
          <foxy-admin-product-form
            .data=${{
              ...product,
              definition: { ...product.definition, category_code: undefined },
              compiled_definition: { ...product.definition, category_code: 'APPAREL' },
            }}
          ></foxy-admin-product-form>
        `);
        showOptions(element);
        await element.requestUpdate();
        expect(picker(element).placeholder).to.equal('general.category.from_collection(APPAREL)');
      });

      it("shows a collection after its ancestors' names", async () => {
        const router = createRouter();
        const element = await fixture<AdminProductForm>(html`
          <foxy-admin-product-form
            href="https://demo.api/hapi/products/1"
            product-collections="https://demo.api/hapi/product_collections"
            @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
          ></foxy-admin-product-form>
        `);
        await waitUntil(() => element.in({ idle: 'snapshot' }), '', { timeout: 5000 });
        const collections = element.renderRoot.querySelector(
          'foxy-internal-resource-picker-control[infer="collection"]'
        ) as HTMLElement & { getDisplayValueOptions: (c: unknown) => { label: string } };
        const apparel = await getTestData('https://demo.api/hapi/product_collections/1', router);
        expect(collections.getDisplayValueOptions(apparel)).to.deep.equal({
          label: 'All Products › Apparel',
        });
      });
    });

    it('binds the SKU control directly (top-level field, no nested property)', async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      const ctrl = element.renderRoot.querySelector(
        'foxy-internal-text-control[infer="sku"]'
      ) as HTMLElement | null;
      expect(ctrl).to.exist;
      expect(ctrl?.getAttribute('property')).to.be.null;
    });

    describe('item category', () => {
      type Picker = HTMLElement & {
        getValue: () => string | undefined;
        setValue: (href: string) => Promise<void>;
        getDisplayValueOptions: (resource: unknown) => { label?: string };
        searchFields: string[];
        placeholder: string;
      };

      const categories = 'https://demo.api/hapi/stores/0/item_categories';

      async function render(onFetch: (evt: FetchEvent) => void = () => void 0) {
        const element = await fixture<AdminProductForm>(html`
          <foxy-admin-product-form
            item-categories=${categories}
            @fetch=${onFetch}
          ></foxy-admin-product-form>
        `);
        const picker = element.renderRoot.querySelector(
          'foxy-internal-resource-picker-control[infer="category"]'
        ) as Picker;
        return { element, picker };
      }

      it("picks from the store's item categories, searched by name or code", async () => {
        const { picker } = await render();
        expect(picker.getAttribute('first')).to.equal(categories);
        expect(picker.getAttribute('item')).to.equal('foxy-item-category-card');
        expect(picker.searchFields).to.deep.equal(['name', 'code']);
        expect(customElements.get('foxy-item-category-card')).to.exist;
      });

      it('stores the code of the category picked, and nothing once cleared', async () => {
        const { element, picker } = await render(evt => {
          evt.preventDefault();
          evt.respondWith(Promise.resolve(new Response(JSON.stringify({ code: 'WHOLE-BEAN' }))));
        });
        element.edit({ definition: { name: 'Colombia Huila' } });

        await picker.setValue(`${categories}/5874`);
        expect(element.form.definition).to.deep.equal({
          name: 'Colombia Huila',
          category_code: 'WHOLE-BEAN',
        });
        expect(picker.getValue()).to.equal(`${categories}?code=WHOLE-BEAN&limit=1`);

        await picker.setValue('');
        expect(element.form.definition).to.deep.equal({ name: 'Colombia Huila' });
        expect(picker.getValue()).to.be.undefined;
      });

      it('keeps the category when the one picked fails to load', async () => {
        const { element, picker } = await render(evt => {
          evt.preventDefault();
          evt.respondWith(Promise.resolve(new Response('{}', { status: 500 })));
        });
        element.edit({ definition: { category_code: 'WHOLE-BEAN' } });
        await picker.setValue(`${categories}/5874`);
        expect(element.form.definition?.category_code).to.equal('WHOLE-BEAN');
      });

      it("shows the category's name, or the code when no category has it", async () => {
        const { element, picker } = await render();
        element.edit({ definition: { category_code: 'WHOLE-BEAN' } });
        const found = { _embedded: { 'fx:item_categories': [{ name: 'Whole bean coffee' }] } };
        expect(picker.getDisplayValueOptions(found)).to.deep.equal({ label: 'Whole bean coffee' });
        expect(picker.getDisplayValueOptions({ _embedded: {} })).to.deep.equal({
          label: 'WHOLE-BEAN',
        });
      });

      it('shows the inherited category in place of an empty one', async () => {
        const { element, picker } = await render();
        element.parentProduct = { compiled_definition: { category_code: 'TICKETS' } } as Data;
        await element.requestUpdate();
        expect(picker.placeholder).to.include('from_parent');
      });

      it("falls back to the item categories of the product's store", async () => {
        const router = createRouter();
        const data = await getTestData<Data>('https://demo.api/hapi/products/0', router);
        const element = await fixture<AdminProductForm>(html`
          <foxy-admin-product-form
            .data=${data}
            @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
          ></foxy-admin-product-form>
        `);
        const picker = element.renderRoot.querySelector(
          'foxy-internal-resource-picker-control[infer="category"]'
        )!;
        expect(picker.getAttribute('first')).to.equal(
          `${data._links['fx:store'].href}/item_categories`
        );
      });
    });

    it('lists the collection picker by path, so each collection follows its parent', async () => {
      const element = await fixture<AdminProductForm>(html`
        <foxy-admin-product-form
          product-collections="https://demo.api/hapi/product_collections"
        ></foxy-admin-product-form>
      `);
      const picker = element.renderRoot.querySelector(
        'foxy-internal-resource-picker-control[infer="collection"]'
      ) as HTMLElement | null;
      expect(picker?.getAttribute('first')).to.equal(
        'https://demo.api/hapi/product_collections?order=path+asc'
      );
      expect(picker).to.have.deep.property('searchFields', ['name', 'path']);
    });

    it('hides tags/events/stock-rules sections on an unsaved product', async () => {
      // No href => unsaved.
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      expect(element.hiddenSelector.matches('tags', true)).to.be.true;
      expect(element.hiddenSelector.matches('stock-rules', true)).to.be.true;
      expect(element.hiddenSelector.matches('template-products', true)).to.be.true;
      expect(element.hiddenSelector.matches('transactions', true)).to.be.true;
      expect(element.hiddenSelector.matches('general:kind', true)).to.be.false;
    });

    it('fixes the kind once saved, and keeps templates off variants', async () => {
      const data = {
        product_type: 'variant',
        _links: { self: { href: 'https://demo.api/hapi/products/2' } },
      } as unknown as Data;
      const element = await fixture<AdminProductForm>(html`
        <foxy-admin-product-form
          href="https://demo.api/hapi/products/2"
          .data=${data}
        ></foxy-admin-product-form>
      `);
      expect(element.hiddenSelector.matches('general:kind', true)).to.be.true;
      expect(element.hiddenSelector.matches('general:template', true)).to.be.true;
    });
  });

  describe("the store's currency", () => {
    async function mount(currency?: string) {
      const element = await fixture<AdminProductForm>(html`
        <foxy-admin-product-form
          lang="en-US"
          currency-code=${ifDefined(currency)}
        ></foxy-admin-product-form>
      `);
      element.edit({ sku: 'GTR-REVSTAR-01', definition: { name: 'Revstar', price: 1999.99 } });
      await element.requestUpdate();
      const price = element.renderRoot.querySelector(
        'foxy-internal-number-control[infer="price"]'
      ) as LitElement & { label: string };
      return { element, price };
    }

    it("shows the weight unit of the product's item category after the weight, and none when it is unknown", async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      const weight = () =>
        element.renderRoot.querySelector(
          'foxy-internal-number-control[infer="weight"]'
        ) as LitElement & { label: string; suffix: string | null };
      expect(weight().suffix).to.be.null;
      (element as unknown as { __categories: Map<string, unknown> }).__categories = new Map([
        ['DEFAULT', { default_weight_unit: 'LBS' }],
        ['beans', { default_weight_unit: 'KGS' }],
      ]);
      await element.requestUpdate();
      expect(weight().suffix, 'the default category').to.equal('lb');
      expect(weight().label, 'the label stays plain').to.equal('label');
      element.edit({ definition: { ...element.form.definition, category_code: 'beans' } });
      await element.requestUpdate();
      expect(weight().suffix).to.equal('kg');
    });

    it('shows the price as the list price placeholder, or the inherited list price', async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      const listPrice = () =>
        (
          element.renderRoot.querySelector('[infer="list-price"]') as HTMLElement & {
            placeholder: string;
          }
        ).placeholder;
      element.edit({ definition: { name: 'Tee', price: 18 } });
      await element.requestUpdate();
      expect(listPrice(), 'its own price').to.equal('18');

      element.parentProduct = {
        product_type: 'parent',
        compiled_definition: { name: 'Tee', price: 15, list_price: 20 },
      } as unknown as Data;
      element.edit({ definition: { name: 'Tee' } });
      await element.requestUpdate();
      expect(listPrice(), 'the inherited list price').to.equal('20');

      // Its own price replaces the inherited pricing, list price included.
      element.edit({ definition: { name: 'Tee', price: 18 } });
      await element.requestUpdate();
      expect(listPrice()).to.equal('18');
    });

    it('explains the list price behind a (?) icon, and the price not at all', async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      const control = (infer: string) =>
        element.renderRoot.querySelector(
          `foxy-internal-number-control[infer="${infer}"]`
        ) as HTMLElement & { helperText: string };
      expect(control('list-price').helperText).to.equal('helper_text');
      expect(control('list-price')).to.have.attribute('helper-text-as-tooltip');
      expect(control('price').helperText).to.equal('');
      element.parentProduct = {
        product_type: 'template',
        compiled_definition: { name: 'Coffee', price: 18.75 },
      } as unknown as Data;
      await element.requestUpdate();
      expect(control('price').helperText, 'not even when it inherits one').to.equal('');
    });

    it('shows the currency after the prices, and none when it is unknown', async () => {
      const { element, price } = await mount('USD');
      const listPrice = element.renderRoot.querySelector(
        'foxy-internal-number-control[infer="list-price"]'
      ) as HTMLElement & { suffix: string | null };
      expect((price as unknown as { suffix: string }).suffix).to.equal('USD');
      expect(listPrice.suffix).to.equal('USD');
      expect(price.label, 'the label stays plain').to.equal('label');
      const { price: plain } = await mount();
      expect((plain as unknown as { suffix: string | null }).suffix).to.be.null;
    });
  });

  describe('brand, GTIN and MPN', () => {
    type Control = LitElement & { placeholder: string; setValue: (value: string) => void };

    async function mount(definition: Record<string, unknown> = {}, parent?: Partial<Data>) {
      const element = await fixture<AdminProductForm>(html`
        <foxy-admin-product-form .parentProduct=${parent ?? null}></foxy-admin-product-form>
      `);
      element.edit({ sku: 'COF-ETH-YIRG-340', definition });
      await element.requestUpdate();
      const root = element.renderRoot;
      const section = () =>
        root.querySelector('[data-testid="identifiers"]') as LitElement & {
          label: string;
          helperText: string;
        };
      await section().updateComplete;
      // Brand opens Catalog; the codes open Inventory.
      const fields = () =>
        Array.from(
          root.querySelectorAll(
            ['brand', 'gtin', 'mpn'].map(key => `foxy-internal-text-control[infer="${key}"]`).join()
          )
        ) as Control[];
      return { element, section, fields };
    }

    it('opens Inventory with the codes, and Catalog with the brand, always shown', async () => {
      const { element, section, fields } = await mount();
      expect(section().localName).to.equal('foxy-internal-summary-control');
      expect(section()).to.not.have.attribute('layout');
      expect(section().label).to.equal('');
      expect(section().helperText).to.equal('');
      expect(section().parentElement).to.have.attribute('data-testid', 'section-inventory');
      expect(section().previousElementSibling).to.be.null;
      expect(section().renderRoot.querySelector('summary')).to.not.exist;
      expect(
        Array.from(section().children).map(field => field.getAttribute('infer'))
      ).to.deep.equal(['gtin', 'mpn']);

      const organization = element.renderRoot.querySelector('[data-testid="organization"]')!;
      expect(organization.firstElementChild).to.have.attribute('infer', 'brand');
      expect(fields().map(field => field.getAttribute('infer'))).to.deep.equal([
        'brand',
        'gtin',
        'mpn',
      ]);
    });

    it('adds them as summary rows, each explained behind a (?) icon', async () => {
      const { element, fields } = await mount();
      for (const field of fields()) {
        const key = field.getAttribute('infer')!;
        expect(field, key).to.have.attribute('layout', 'summary-item');
        expect(field, key).to.have.property('helperTextAsTooltip', true);
        expect((field as unknown as { helperText: string }).helperText, key).to.equal(
          'helper_text'
        );
        expect(element.renderRoot.querySelector(`[data-testid="help-${key}"]`), key).to.not.exist;
      }
    });

    it('keeps product fields from password managers', async () => {
      const { element, fields } = await mount();
      await Promise.all(fields().map(field => field.updateComplete));
      await element.requestUpdate();
      const controls = Array.from(
        element.renderRoot.querySelectorAll<LitElement>(
          'foxy-internal-text-control[infer="name"], foxy-internal-text-control[infer="sku"], foxy-internal-number-control[infer="price"], foxy-internal-text-control[infer="gtin"], foxy-internal-text-area-control[infer="description"]'
        )
      );
      expect(controls).to.have.length(5);
      for (const control of controls) {
        const field = () => control.renderRoot.querySelector('input, textarea');
        const key = control.getAttribute('infer')!;
        await waitUntil(() => field()?.getAttribute('data-form-type') === 'other', key);
        const input = field()!;
        expect(input.getAttribute('autocomplete'), key).to.equal('off');
        expect(input.hasAttribute('data-1p-ignore')).to.be.true;
        expect(input.getAttribute('data-lpignore')).to.equal('true');
        expect(input.hasAttribute('data-bwignore')).to.be.true;
      }
    });

    it('saves each in the definition, leaving out an emptied one, and shows inherited ones as placeholders', async () => {
      const parent = {
        product_type: 'template',
        compiled_definition: { name: 'Coffee', brand: 'Foxy Roasting Co.' },
      } as unknown as Partial<Data>;
      const { element, fields } = await mount({ name: 'Ethiopia Yirgacheffe Kochere' }, parent);
      const [brand, gtin, mpn] = fields();
      await brand.updateComplete;
      expect(brand.placeholder).to.equal('Foxy Roasting Co.');

      gtin.setValue(' 00850006493012 ');
      gtin.dispatchEvent(new FocusEvent('focusout', { bubbles: true, composed: true }));
      mpn.setValue('KOCH-340-W');
      expect(element.form.definition).to.include({ gtin: '00850006493012', mpn: 'KOCH-340-W' });
      mpn.setValue(' ');
      expect(element.form.definition).to.not.have.property('mpn');
      expect(element.form.definition).to.not.have.property('brand');
    });

    it('keeps the spaces typed between words, and trims the value once the field is left', async () => {
      const { element, fields } = await mount({ name: 'Ethiopia Yirgacheffe Kochere' });
      const mpn = fields()[2];
      await mpn.updateComplete;
      const input = () => mpn.renderRoot.querySelector('input')!;

      for (const key of 'KOCH 340 W ') {
        input().value += key;
        input().dispatchEvent(new Event('input'));
        await element.requestUpdate();
        await mpn.updateComplete;
      }
      expect(input().value).to.equal('KOCH 340 W ');

      input().dispatchEvent(new FocusEvent('focusout', { bubbles: true, composed: true }));
      expect(element.form.definition).to.include({ mpn: 'KOCH 340 W' });

      input().value += ' ';
      input().dispatchEvent(new Event('input'));
      // On the row itself: the input's own Enter would go on to save the product.
      mpn.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      expect(element.form.definition, 'trimmed before Enter saves').to.include({
        mpn: 'KOCH 340 W',
      });
    });

    it('leaves a saved value with outer spaces as it is when its field is passed through', async () => {
      const data = await getTestData<Data>('https://demo.api/hapi/products/0', createRouter());
      const element = await fixture<AdminProductForm>(html`
        <foxy-admin-product-form></foxy-admin-product-form>
      `);
      element.data = { ...data, definition: { ...data.definition, mpn: 'KOCH-340-W ' } };
      await element.requestUpdate();
      const mpn = element.renderRoot.querySelector('foxy-internal-text-control[infer="mpn"]')!;

      mpn.dispatchEvent(new FocusEvent('focusout', { bubbles: true, composed: true }));
      mpn.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      expect(element.form.definition).to.include({ mpn: 'KOCH-340-W ' });
      expect(element.in({ idle: { snapshot: 'clean' } }), 'nothing to save').to.be.true;
    });
  });

  describe('images', () => {
    it('renders the description and images controls', async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      const root = element.renderRoot;

      const description = root.querySelector('[data-testid="description"]') as HTMLElement & {
        label: string;
        helperText: string;
      };
      expect(description.localName).to.equal('foxy-internal-summary-control');
      expect(description).to.have.attribute('infer', '');
      expect(description).to.not.have.attribute('layout');
      expect(description.label).to.equal('');
      expect(description.helperText).to.equal('');
      const area = description.querySelector(':scope > [infer="description"]')!;
      expect(area.localName).to.equal('foxy-internal-text-area-control');
      expect(area).to.have.attribute('layout', 'summary-item');
      expect(area).to.have.attribute('property', 'definition.description');
      expect(area).to.have.attribute('rows', '6');
      expect(root.querySelector('foxy-internal-admin-product-form-images-control[infer="images"]'))
        .to.exist;
    });

    it('uploads an image through fx:create_upload_url and a signed form post', async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      const createUploadUrl = 'https://demo.api/s/admin/products/1/create_upload_url';
      const uploadUrl = 'https://uploads.example.test/';
      const uploadFields = {
        'key': '01J0ZK4M7Q.png',
        'Content-Type': 'image/png',
        'Policy': 'eyJleHBpcmF0aW9uIjoiMjAyNi0xMS0xOVQwMDoxNTowMFoifQ==',
        'X-Amz-Signature': '9f2c4e61b7a05d3388c1e4f7a2b6d09c5e7f1a3b',
      };
      const imageUrl = 'https://images.example.test/01J0ZK4M7Q.png';
      const product = await getTestData<Data>('https://demo.api/hapi/products/0', createRouter());
      element.data = {
        ...product,
        _links: { ...product._links, 'fx:create_upload_url': { href: createUploadUrl } },
      } as Data;

      // The form's tag and variant lists fetch too; only the upload link matters here.
      const apiRequests: Request[] = [];
      element.addEventListener('fetch', (evt: Event) => {
        const fetchEvent = evt as FetchEvent;
        fetchEvent.preventDefault();
        if (fetchEvent.request.url !== createUploadUrl) {
          fetchEvent.respondWith(Promise.resolve(new Response(null, { status: 404 })));
          return;
        }
        apiRequests.push(fetchEvent.request);
        fetchEvent.respondWith(
          Promise.resolve(
            new Response(
              JSON.stringify({
                upload_url: uploadUrl,
                upload_fields: uploadFields,
                max_bytes: 10485760,
                image_url: imageUrl,
              })
            )
          )
        );
      });

      const originalFetch = window.fetch;
      const puts: { url: string; init?: RequestInit }[] = [];
      window.fetch = (async (url: string, init?: RequestInit) => {
        puts.push({ url, init });
        return new Response(null, { status: 200 });
      }) as typeof window.fetch;

      const file = new File(['png'], 'tee-front.png', { type: 'image/png' });
      try {
        expect(await element.uploadImage(file)).to.equal(imageUrl);
      } finally {
        window.fetch = originalFetch;
      }

      expect(apiRequests).to.have.length(1);
      expect(apiRequests[0].url).to.equal(createUploadUrl);
      expect(apiRequests[0].method).to.equal('POST');
      expect(await apiRequests[0].json()).to.deep.equal({ type: 'image/png', size: 3 });

      expect(puts).to.have.length(1);
      expect(puts[0].url).to.equal(uploadUrl);
      expect(puts[0].init?.method).to.equal('POST');
      const sent = Array.from((puts[0].init?.body as FormData).entries());
      expect(
        sent.map(([name]) => name),
        'every field, then the file'
      ).to.deep.equal([...Object.keys(uploadFields), 'file']);
      expect(sent.slice(0, -1).map(([, value]) => value)).to.deep.equal(
        Object.values(uploadFields)
      );
      expect(sent[sent.length - 1][1]).to.be.instanceOf(File);
      expect((sent[sent.length - 1][1] as File).name).to.equal('tee-front.png');
    });

    it('refuses an image over 10 MB before asking for somewhere to put it', async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      const product = await getTestData<Data>('https://demo.api/hapi/products/0', createRouter());
      element.data = {
        ...product,
        _links: {
          ...product._links,
          'fx:create_upload_url': { href: 'https://demo.api/s/admin/products/0/create_upload_url' },
        },
      } as Data;

      let asked = 0;
      element.addEventListener('fetch', (evt: Event) => {
        const fetchEvent = evt as FetchEvent;
        fetchEvent.preventDefault();
        if (fetchEvent.request.url.endsWith('/create_upload_url')) asked += 1;
        fetchEvent.respondWith(Promise.resolve(new Response(null, { status: 404 })));
      });

      // One byte over the limit.
      const file = new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'tee-poster.png', {
        type: 'image/png',
      });
      let error: unknown = null;
      try {
        await element.uploadImage(file);
      } catch (err) {
        error = err;
      }

      expect(error).to.be.instanceOf(ImageTooLargeError);
      expect((error as Error).message).to.equal('Images can be at most 10 MB.');
      expect(asked).to.equal(0);
    });

    it('says an image is too large when the API answers 413, and uploads nothing', async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      const product = await getTestData<Data>('https://demo.api/hapi/products/0', createRouter());
      element.data = {
        ...product,
        _links: {
          ...product._links,
          'fx:create_upload_url': { href: 'https://demo.api/s/admin/products/0/create_upload_url' },
        },
      } as Data;
      element.addEventListener('fetch', (evt: Event) => {
        const fetchEvent = evt as FetchEvent;
        fetchEvent.preventDefault();
        const tooLarge = fetchEvent.request.url.endsWith('/create_upload_url');
        fetchEvent.respondWith(
          Promise.resolve(new Response(null, { status: tooLarge ? 413 : 404 }))
        );
      });

      const originalFetch = window.fetch;
      // Uploads go to storage as a form; the add dialog loads other things through fetch too.
      let sent = 0;
      window.fetch = (async (input: RequestInfo, init?: RequestInit) => {
        if (init?.body instanceof FormData) {
          sent += 1;
          return new Response(null, { status: 204 });
        }
        return originalFetch(input, init);
      }) as typeof window.fetch;

      try {
        const control = element.renderRoot.querySelector(
          'foxy-internal-admin-product-form-images-control'
        ) as HTMLElement & { requestUpdate: () => Promise<unknown>; renderRoot: ShadowRoot };
        await element.requestUpdate();
        await control.requestUpdate();
        const { find } = await openAdd(control as ImagesControl);
        const input = find<HTMLInputElement>('add-images-input')!;
        const picked = new DataTransfer();
        picked.items.add(new File(['jpg'], 'tee-flat.jpg', { type: 'image/jpeg' }));
        input.files = picked.files;
        input.dispatchEvent(new Event('change'));

        await waitUntil(() => !!control.renderRoot.querySelector('[role="alert"]'));
        expect(control.renderRoot.querySelector('[role="alert"]')).to.include.text(
          'error_too_large'
        );
      } finally {
        window.fetch = originalFetch;
      }
      expect(sent).to.equal(0);
    });

    it('refuses to upload for a product without fx:create_upload_url', async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      const product = await getTestData<Data>('https://demo.api/hapi/products/0', createRouter());
      // The mock product has an upload link.
      const links = { ...product._links };
      delete links['fx:create_upload_url'];
      element.data = { ...product, _links: links } as Data;
      let error: unknown = null;

      try {
        await element.uploadImage(new File(['png'], 'tee.png', { type: 'image/png' }));
      } catch (err) {
        error = err;
      }

      expect(error).to.be.instanceOf(Error);
    });

    type ImagesControl = HTMLElement & {
      updateComplete: Promise<unknown>;
      requestUpdate: () => Promise<unknown>;
      renderRoot: ShadowRoot;
    };

    const front = { src: 'https://images.example.test/tee-front.jpg', alt: 'Black tee, front' };
    const back = { src: 'https://images.example.test/tee-back.jpg', alt: 'Black tee, back' };
    const detail = { src: 'https://images.example.test/tee-hem.jpg', alt: 'Hem stitching' };

    type AddDialog = HTMLElement & {
      open: boolean;
      alert: boolean;
      closable: boolean;
      header: string;
      renderRoot: ShadowRoot;
    };

    /** Opens the add dialog, which draws outside the form, and finds what is in it. */
    async function openAdd(control: ImagesControl) {
      const dialog = control.renderRoot.querySelector(
        '[data-testid="images-add-dialog"]'
      ) as AddDialog;
      const find = <T extends HTMLElement = HTMLElement>(testid: string) =>
        dialog.renderRoot.querySelector<T>(`[data-testid="${testid}"]`);
      const opener = control.renderRoot.querySelector<HTMLElement>('[data-testid="images-add"]')!;
      opener.click();
      await waitUntil(() => dialog.open && !!find('images-url-input'), 'the add dialog opens');

      /** Types in the URL field, a summary item, and presses Enter if asked. */
      const typeUrl = async (value: string, enter = false) => {
        const field = find('images-url-input') as HTMLElement & {
          renderRoot: ShadowRoot;
          updateComplete: Promise<unknown>;
        };
        await field.updateComplete;
        const input = field.renderRoot.querySelector('input')!;
        input.value = value;
        input.dispatchEvent(new Event('input'));
        if (enter) {
          const init = { key: 'Enter', bubbles: true, composed: true, cancelable: true };
          input.dispatchEvent(new KeyboardEvent('keydown', init));
        }
        await control.requestUpdate();
        await (dialog as unknown as ImagesControl).updateComplete;
      };

      return { dialog, find, opener, typeUrl };
    }

    /** A form with three images. */
    async function withImages(uploadLink = false) {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      const product = await getTestData<Data>('https://demo.api/hapi/products/0', createRouter());
      // The mock product has an upload link; these tests add their own when they want one.
      const linksWithoutUpload = { ...product._links };
      delete linksWithoutUpload['fx:create_upload_url'];
      element.data = {
        ...product,
        definition: { ...product.definition, images: [front, back, detail] },
        _links: uploadLink
          ? {
              ...product._links,
              'fx:create_upload_url': {
                href: 'https://demo.api/s/admin/products/0/create_upload_url',
              },
            }
          : linksWithoutUpload,
      } as Data;
      await element.requestUpdate();

      const control = element.renderRoot.querySelector(
        'foxy-internal-admin-product-form-images-control'
      ) as ImagesControl;
      await control.updateComplete;
      const all = (testid: string) =>
        Array.from(
          control.renderRoot.querySelectorAll<HTMLButtonElement>(`[data-testid="${testid}"]`)
        );
      const settle = async () => {
        await element.requestUpdate();
        await control.requestUpdate();
      };
      return { element, control, all, settle };
    }

    it('shows the images as a grid of square tiles, with an Add tile last', async () => {
      const { element, control, all } = await withImages();
      const grid = control.renderRoot.querySelector<HTMLElement>('[data-testid="images"]')!;
      expect(grid.localName).to.equal('div');
      expect(getComputedStyle(grid).display).to.equal('grid');
      const title = control.renderRoot.querySelector('[data-testid="images-title"]')!;
      expect(title).to.include.text('label');
      expect(title.compareDocumentPosition(grid) & Node.DOCUMENT_POSITION_FOLLOWING).to.be.ok;
      // One row of a summary, as the Description field is, with the title as its label.
      const box = control.renderRoot.querySelector('[data-testid="images-box"]') as HTMLElement & {
        label: string;
        layout: string | null;
      };
      expect(box.localName).to.equal('foxy-internal-summary-control');
      expect(box.label).to.equal('');
      expect(box.layout).to.be.null;
      const row = title.parentElement!;
      expect(row.parentElement, "the row is the box's child").to.equal(box);
      expect(row.contains(grid)).to.be.true;
      expect(title).to.have.class('text-m');

      const tiles = Array.from(grid.children);
      expect(tiles.slice(0, 3)).to.deep.equal(all('image-tile'));
      const add = all('images-add')[0];
      expect(tiles[3], 'then the Add tile').to.equal(add);
      expect(add.localName).to.equal('button');
      expect(add).to.have.attribute('aria-haspopup', 'dialog');
      expect(add.textContent!.trim(), 'just "Add"').to.equal('add_button');
      expect(getComputedStyle(add).fontSize, 'body text').to.equal(
        getComputedStyle(element.renderRoot.querySelector('foxy-internal-text-control')!).fontSize
      );
      expect(getComputedStyle(add).fontWeight).to.equal('500');
      expect(add.querySelector('[data-testid="images-add-icon"]')).to.exist;

      // Tests run without translations, so show the options each string is given.
      Object.defineProperty(control, 't', {
        value: (key: string, options?: unknown) => key + JSON.stringify(options ?? {}),
      });
      await control.requestUpdate();

      for (const [index, tile] of all('image-tile').entries()) {
        const box = tile.getBoundingClientRect();
        expect(box.width, 'square').to.be.closeTo(box.height, 1);
        const image = tile.querySelector('[data-testid="image"]')!;
        expect(image.localName, 'the image opens its dialog').to.equal('button');
        expect(image.querySelector('img')).to.exist;
        expect(image.textContent!.trim(), 'no alt text or URL on it').to.equal('');
        const alt = [front, back, detail][index].alt!;
        expect(image.getAttribute('aria-label'), 'its alt text for screen readers').to.contain(alt);

        // A grip that shows it can be dragged, and an x that deletes it.
        const grip = tile.querySelector('[data-testid="image-grip"]')!;
        expect(grip).to.have.attribute('aria-hidden', 'true');
        expect(getComputedStyle(grip).pointerEvents, 'clicks pass to the image').to.equal('none');
        const remove = tile.querySelector('[data-testid="image-remove"]')!;
        expect(remove.localName).to.equal('button');
        expect(remove.getAttribute('aria-label')).to.contain(alt);
        expect(image.contains(remove), 'not a button in a button').to.be.false;
      }
      expect(all('image-alt')).to.have.length(0);
      expect(all('image-url')).to.have.length(0);
      const addBox = add.getBoundingClientRect();
      expect(addBox.width, 'as big as an image').to.be.closeTo(
        all('image')[0].getBoundingClientRect().width,
        1
      );
    });

    it('deletes an image with the x on its tile, without opening its dialog', async () => {
      const { element, control, all } = await withImages();
      const dialog = control.renderRoot.querySelector(
        '[data-testid="images-edit-dialog"]'
      ) as AddDialog;
      all('image-remove')[1].click();
      expect(element.form.definition?.images).to.deep.equal([front, detail]);
      expect(dialog.open).to.be.false;
    });

    it('shows only the Add tile with no images', async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      const product = await getTestData<Data>('https://demo.api/hapi/products/0', createRouter());
      element.data = { ...product, definition: { ...product.definition, images: [] } } as Data;
      await element.requestUpdate();
      const control = element.renderRoot.querySelector(
        'foxy-internal-admin-product-form-images-control'
      ) as ImagesControl;
      await control.updateComplete;
      const grid = control.renderRoot.querySelector('[data-testid="images"]')!;
      expect(
        Array.from(grid.children).map(child => child.getAttribute('data-testid'))
      ).to.deep.equal(['images-add']);
    });

    it('drags an image to a new place, showing where it would land until the drop', async () => {
      const { element, control, all, settle } = await withImages();
      const tiles = () => all('image-tile') as HTMLElement[];
      const grid = control.renderRoot.querySelector<HTMLElement>('[data-testid="images"]')!;
      const centre = (tile: HTMLElement) => {
        const box = tile.getBoundingClientRect();
        return { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 };
      };
      const drag = (type: string, at = { clientX: 0, clientY: 0 }) =>
        new DragEvent(type, {
          bubbles: true,
          cancelable: true,
          ...at,
          dataTransfer: new DataTransfer(),
        });

      for (const tile of tiles()) expect(tile).to.have.attribute('draggable', 'true');
      const first = centre(tiles()[0]);
      tiles()[2].dispatchEvent(drag('dragstart'));
      await control.requestUpdate();
      expect(tiles()[2]).to.have.class('pd-dragging');

      const over = drag('dragover', first);
      grid.dispatchEvent(over);
      expect(over.defaultPrevented, 'the grid takes the drop').to.be.true;
      await control.requestUpdate();
      // The tiles show the order a drop there gives, the dragged one faded where it would land.
      expect(all('image').map(image => image.getAttribute('aria-label'))).to.deep.equal(
        [detail, front, back].map(image => `${image.alt}. drag`)
      );
      expect(tiles()[0]).to.have.class('pd-dragging');
      expect(element.form.definition?.images, 'nothing changes until the drop').to.deep.equal([
        front,
        back,
        detail,
      ]);

      grid.dispatchEvent(drag('drop', first));
      expect(element.form.definition?.images).to.deep.equal([detail, front, back]);
      await settle();
      expect(control.renderRoot.querySelector('.pd-dragging')).to.not.exist;

      // Something else dragged over the images, such as a file, is not theirs to take.
      const foreign = drag('dragover', first);
      grid.dispatchEvent(foreign);
      expect(foreign.defaultPrevented).to.be.false;
    });

    it('moves an image with the arrow keys on its tile', async () => {
      const { element, control, all, settle } = await withImages();
      const tiles = () => all('image') as HTMLElement[];
      const key = (target: HTMLElement, name: string) => {
        const evt = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
        target.dispatchEvent(evt);
        return evt;
      };

      tiles()[0].focus();
      expect(key(tiles()[0], 'ArrowRight').defaultPrevented).to.be.true;
      expect(element.form.definition?.images).to.deep.equal([back, front, detail]);
      await settle();
      expect(control.renderRoot.activeElement, 'focus follows the image').to.equal(tiles()[1]);

      key(tiles()[1], 'ArrowDown');
      expect(element.form.definition?.images).to.deep.equal([back, detail, front]);
      await settle();

      key(tiles()[2], 'ArrowLeft');
      expect(element.form.definition?.images).to.deep.equal([back, front, detail]);
      await settle();

      key(tiles()[1], 'ArrowUp');
      expect(element.form.definition?.images).to.deep.equal([front, back, detail]);
      await settle();

      key(tiles()[0], 'ArrowLeft');
      key(tiles()[2], 'ArrowRight');
      expect(element.form.definition?.images, 'nothing past either end').to.deep.equal([
        front,
        back,
        detail,
      ]);
      expect(key(tiles()[1], 'Home').defaultPrevented, 'other keys pass').to.be.false;
    });

    it('shows the grip only while a tile is hovered or holds focus', async () => {
      const { control, all } = await withImages();
      expect(getComputedStyle(all('image-grip')[0]).opacity, 'hidden at rest').to.equal('0');

      // Test pages run as background tabs, where a synthetic pointer doesn't change :hover,
      // so read the rule that reveals the grip instead.
      const root = control.shadowRoot as ShadowRoot & { adoptedStyleSheets: CSSStyleSheet[] };
      const sheets = [
        ...root.adoptedStyleSheets,
        ...Array.from(root.querySelectorAll('style'), style => style.sheet!),
      ];
      const reveal = sheets
        .flatMap(sheet => Array.from(sheet.cssRules))
        .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule)
        .find(rule => rule.selectorText.includes(':hover .pd-tile-grip'));

      expect(reveal?.selectorText).to.include('.pd-tile:focus-within .pd-tile-grip');
      expect(reveal?.style.opacity).to.equal('1');
    });

    it('slides the tiles to their new places when the order changes', async () => {
      const { control, all } = await withImages();
      const frontTile = all('image-tile')[0];
      all('image')[0].dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })
      );
      await control.updateComplete;

      expect(all('image-tile')[1], 'the same tile, moved').to.equal(frontTile);
      expect(frontTile.getAnimations(), 'sliding from where it was').to.have.length(1);
      expect(all('image-tile')[0].getAnimations(), 'and the one it swapped with').to.have.length(1);
      expect(all('image-tile')[2].getAnimations(), 'not one that stayed').to.have.length(0);
    });

    it('marks the first image as the main one, and says the order can be dragged', async () => {
      const { element, control, all, settle } = await withImages();
      const main = all('image-main');
      expect(main, 'on one tile').to.have.length(1);
      expect(all('image-tile')[0].contains(main[0]), 'the first').to.be.true;
      expect(main[0].textContent!.trim()).to.equal('main');
      expect(all('images-hint')[0].textContent!.trim()).to.equal('reorder_hint');

      element.readonly = true;
      await settle();
      await control.requestUpdate();
      expect(all('image-main'), 'still the main one when read-only').to.have.length(1);
      expect(all('images-hint'), 'with nothing to drag').to.have.length(0);

      element.readonly = false;
      element.edit({ definition: { ...element.form.definition, images: [front] } });
      await settle();
      await control.requestUpdate();
      expect(all('image-main'), 'one image has no order').to.have.length(0);
      expect(all('images-hint')).to.have.length(0);
    });

    it('offers no dragging for a single image, which still opens', async () => {
      const { element, control, all, settle } = await withImages();
      element.edit({ definition: { ...element.form.definition, images: [front] } });
      await settle();
      await control.updateComplete;
      expect(all('image-tile')[0], 'nothing to drag').to.have.attribute('draggable', 'false');
      expect(all('image-grip'), 'so no grip').to.have.length(0);
      expect(all('image-remove'), 'but it can be deleted').to.have.length(1);
      const tile = all('image')[0];
      expect(tile.getAttribute('aria-label')).to.equal(front.alt);
      const evt = new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true });
      tile.dispatchEvent(evt);
      expect(evt.defaultPrevented).to.be.false;
      expect(tile.localName, 'it opens as usual').to.equal('button');
    });

    it("opens an image's dialog from its tile, and edits its URL, alt text and removal", async () => {
      const { element, control, all, settle } = await withImages();
      expect(control.renderRoot.querySelector('input, textarea'), 'no fields in the grid').to.not
        .exist;

      const dialog = control.renderRoot.querySelector(
        '[data-testid="images-edit-dialog"]'
      ) as AddDialog;
      expect(dialog.localName).to.equal('foxy-form-dialog');
      expect(dialog.header).to.equal('edit');
      const find = <T extends HTMLElement = HTMLElement>(testid: string) =>
        dialog.renderRoot.querySelector<T>(`[data-testid="${testid}"]`);
      type Field = HTMLElement & { renderRoot: ShadowRoot; updateComplete: Promise<unknown> };
      const type = async (testid: string, tag: string, value: string) => {
        const field = find<Field>(testid)!;
        await field.updateComplete;
        const input = field.renderRoot.querySelector<HTMLInputElement>(tag)!;
        input.value = value;
        input.dispatchEvent(new Event('input'));
        await control.requestUpdate();
        await (dialog as unknown as ImagesControl).updateComplete;
      };
      const open = async (index: number) => {
        all('image')[index].click();
        await waitUntil(() => dialog.open && !!find('images-edit-done'), 'the dialog opens');
      };
      const value = async (testid: string, tag: string) => {
        const field = find<Field>(testid)!;
        await field.updateComplete;
        return field.renderRoot.querySelector<HTMLInputElement>(tag)!.value;
      };

      await open(1);
      expect(await value('images-url-input', 'input')).to.equal(back.src);
      expect(await value('images-alt-input', 'textarea')).to.equal(back.alt);
      expect(find<HTMLImageElement>('images-edit-preview')!.getAttribute('src')).to.equal(back.src);

      await type('images-url-input', 'input', 'http://cdn.example.test/tee-back.jpg');
      find('images-edit-done')!.click();
      await control.requestUpdate();
      await (dialog as unknown as ImagesControl).updateComplete;
      expect(find('images-url-error')).to.include.text('url_invalid');
      expect(dialog.open, 'stays open on a refused URL').to.be.true;

      await type('images-url-input', 'input', 'https://cdn.example.test/tee-back-2.jpg');
      await type('images-alt-input', 'textarea', '  Black tee, back, on a hanger ');
      find('images-edit-done')!.click();
      expect(dialog.open).to.be.false;
      await settle();
      expect(element.form.definition?.images).to.deep.equal([
        front,
        { src: 'https://cdn.example.test/tee-back-2.jpg', alt: 'Black tee, back, on a hanger' },
        detail,
      ]);
      expect(all('image')[1].getAttribute('aria-label')).to.contain('Black tee, back, on a hanger');
      await waitUntil(() => !find('images-edit-done'), 'the dialog leaves', { timeout: 5000 });

      // Closing leaves the image as it was.
      await open(0);
      await type('images-alt-input', 'textarea', 'Changed my mind');
      (dialog as unknown as { hide: (cancelled?: boolean) => Promise<void> }).hide(true);
      await settle();
      expect(element.form.definition?.images?.[0]).to.deep.equal(front);
      await waitUntil(() => !find('images-edit-done'), 'the dialog leaves', { timeout: 5000 });

      await open(2);
      expect(find('images-edit-remove')).to.have.attribute('theme', 'error');
      find('images-edit-remove')!.click();
      expect(dialog.open).to.be.false;
      await settle();
      expect(element.form.definition?.images?.map(image => image.src)).to.deep.equal([
        front.src,
        'https://cdn.example.test/tee-back-2.jpg',
      ]);
    });

    it('names an image with no alt text, and opens nothing when the form is read-only', async () => {
      const { element, control, all, settle } = await withImages();
      element.edit({ definition: { ...element.form.definition, images: [{ src: front.src }] } });
      await settle();
      expect(all('image')[0].getAttribute('aria-label')).to.equal('no_alt');

      element.readonly = true;
      await settle();
      await control.requestUpdate();
      const tile = all('image')[0];
      expect(tile.localName, 'a picture, not a button').to.equal('div');
      expect(tile).to.have.attribute('role', 'img');
      expect(tile).to.not.have.attribute('draggable');
      expect(all('image-remove'), 'nothing to delete').to.have.length(0);
      expect(all('image-grip'), 'or drag').to.have.length(0);
      expect(all('images-add'), 'and nothing to add').to.have.length(0);
    });

    it('comes after the name, SKU and price, and before the description', async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      const general = element.renderRoot.querySelector('[data-testid="section-general"]')!;
      const images = general.querySelector(':scope > [infer="images"]')!;
      expect(images.previousElementSibling).to.have.attribute('data-testid', 'prices');
      expect(images.nextElementSibling).to.have.attribute('data-testid', 'description');
    });

    it('lays out Properties, Modifiers, Variants, Catalog with Tags, then Inventory', async () => {
      const router = createRouter();
      const element = await fixture<AdminProductForm>(html`
        <foxy-admin-product-form
          href="https://demo.api/hapi/products/0"
          @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
        >
        </foxy-admin-product-form>
      `);
      await waitUntil(() => element.in({ idle: 'snapshot' }), '', { timeout: 5000 });
      await element.requestUpdate();
      const root = element.renderRoot;
      const general = root.querySelector('[data-testid="section-general"]')!;
      const order = Array.from(general.children)
        .map(child => child.getAttribute('data-testid') ?? child.getAttribute('infer'))
        .filter(key => ['basics', 'prices', 'description', 'images'].includes(key ?? ''));
      expect(order).to.deep.equal(['basics', 'prices', 'images', 'description']);
      expect(general.querySelector('[data-testid="identifiers"]')).to.not.exist;
      expect(general.querySelector('[data-testid="organization"]')).to.not.exist;
      expect(general.querySelector('[infer="properties"]')).to.not.exist;
      expect(general.querySelector('[infer="tags"]')).to.not.exist;

      const sections = Array.from(
        root.querySelectorAll<HTMLElement>('[data-testid^="section-"]')
      ).map(section => section.dataset.testid);
      expect(sections).to.deep.equal([
        'section-general',
        'section-properties',
        'section-modifiers',
        'section-variants',
        'section-catalog',
        'section-inventory',
        'section-stock-rules',
        'section-transactions',
        'section-logs',
      ]);

      const tags = root.querySelector(
        '[data-testid="section-catalog"] > [infer="tags"]'
      ) as HTMLElement & { helperText: string };
      expect(tags.localName).to.equal('foxy-internal-async-list-control');
      expect(tags, 'collapsed until opened').to.have.attribute('layout', 'details');
      expect(tags, 'Add a tag +').to.have.attribute('create-icon');
      expect(root.querySelector('[infer="stock-rules"]'), 'Add a product +').to.have.attribute(
        'create-icon'
      );
      expect(root.querySelector('[data-testid="section-properties"] > [infer="properties"]')).to
        .exist;

      const catalog = root.querySelector('[data-testid="section-catalog"]')!;
      const groups = Array.from(catalog.children).map(
        child => child.getAttribute('data-testid') ?? child.getAttribute('infer')
      );
      expect(groups, 'its group, then Tags').to.deep.equal(['organization', 'tags']);
      const inventory = root.querySelector('[data-testid="section-inventory"]')!;
      expect(
        Array.from(inventory.children)
          .map(child => child.getAttribute('data-testid'))
          .slice(0, 2),
        'the codes, then the stock'
      ).to.deep.equal(['identifiers', 'stock']);
    });

    it('keeps files picked for a new product, and says its save uploads them', async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      // A new variant: a new product of any other kind leaves Images for after its first save.
      element.parentProduct = { product_type: 'parent', definition: {} } as unknown as Data;
      await element.requestUpdate();
      const control = element.renderRoot.querySelector(
        'foxy-internal-admin-product-form-images-control'
      ) as ImagesControl;
      await control.updateComplete;
      const all = (testid: string) =>
        Array.from(control.renderRoot.querySelectorAll<HTMLElement>(`[data-testid="${testid}"]`));

      expect(control.renderRoot.querySelector('[data-testid="images-note"]'), 'no note').to.not
        .exist;

      const { find } = await openAdd(control);
      expect(find('add-images'), 'the drop zone is there').to.exist;
      expect(find('save-first')).to.not.exist;
      const input = find<HTMLInputElement>('add-images-input')!;
      const picked = new DataTransfer();
      picked.items.add(new File(['jpg'], 'tee-flat.jpg', { type: 'image/jpeg' }));
      picked.items.add(
        new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'huge.png', { type: 'image/png' })
      );
      input.files = picked.files;
      input.dispatchEvent(new Event('change'));
      await element.requestUpdate();
      await control.requestUpdate();

      expect(element.queuedImages.map(image => image.file.name)).to.deep.equal(['tee-flat.jpg']);
      expect(element.hasChanges, 'a queued file is a change').to.be.true;
      expect(control.renderRoot.querySelector('[role="alert"]')).to.include.text('error_too_large');
      const rows = all('image-queued');
      expect(rows).to.have.length(1);
      expect(rows[0].querySelector('[data-testid="image-pending-name"]')).to.include.text(
        'tee-flat.jpg'
      );
      expect(rows[0].querySelector('[data-testid="image-pending-state"]')).to.include.text(
        'upload_on_save'
      );
      expect(rows[0].querySelector('img')!.getAttribute('src')).to.match(/^blob:/);
      expect(all('image-queued-remove')[0].parentElement, 'an x on its tile').to.equal(rows[0]);

      all('image-queued-remove')[0].click();
      await element.requestUpdate();
      await control.requestUpdate();
      expect(element.queuedImages).to.have.length(0);
      expect(all('image-queued')).to.have.length(0);
      expect(element.hasChanges).to.be.false;
    });

    /** A new product's form on the demo API, and storage that answers with `status`. */
    async function newProduct(storageStatus: number) {
      const router = createRouter();
      const requests: string[] = [];
      const element = await fixture<AdminProductForm>(html`
        <foxy-admin-product-form
          parent="https://demo.api/hapi/products"
          @fetch=${(evt: FetchEvent) => {
            requests.push(`${evt.request.method} ${new URL(evt.request.url).pathname}`);
            router.handleEvent(evt);
          }}
        >
        </foxy-admin-product-form>
      `);
      const stored: FormData[] = [];
      const originalFetch = window.fetch;
      window.fetch = (async (_url: string, init?: RequestInit) => {
        stored.push(init!.body as FormData);
        return new Response(null, { status: storageStatus });
      }) as typeof window.fetch;
      const restore = () => (window.fetch = originalFetch);
      return { element, router, requests, stored, restore };
    }

    it('creates a new product, then uploads its queued files and adds them, in one save', async () => {
      const { element, router, requests, stored, restore } = await newProduct(204);
      try {
        element.edit({ sku: 'TEE-NEW', definition: { name: 'New tee' } });
        element.queueImages([
          new File(['jpg'], 'tee-flat.jpg', { type: 'image/jpeg' }),
          new File(['jpg'], 'tee-fold.jpg', { type: 'image/jpeg' }),
        ]);
        element.submit();
        await waitUntil(() => element.in({ idle: 'snapshot' }), '', { timeout: 5000 });

        expect(requests.filter(r => !r.startsWith('GET'))).to.deep.equal([
          'POST /hapi/products',
          `POST ${new URL(element.href).pathname}/create_upload_url`,
          `POST ${new URL(element.href).pathname}/create_upload_url`,
          `PATCH ${new URL(element.href).pathname}`,
        ]);
        expect(stored.map(form => (form.get('file') as File).name)).to.deep.equal([
          'tee-flat.jpg',
          'tee-fold.jpg',
        ]);
        const images = element.data!.definition.images!;
        expect(images).to.have.length(2);
        for (const image of images) {
          expect(image.src).to.match(/^https:\/\/picsum\.photos\/seed\//);
          expect(image.alt, 'the starting alt text').to.be.a('string').and.not.be.empty;
        }
        const saved = await getTestData<Data>(element.href, router);
        expect(saved.definition.images).to.deep.equal(images);
        expect(element.queuedImages).to.have.length(0);
        expect(element.failedImageUploads).to.deep.equal([]);
        expect(element.hasChanges).to.be.false;
      } finally {
        restore();
      }
    });

    it('creates a new product even when its queued files fail, and names them', async () => {
      const { element, restore } = await newProduct(500);
      try {
        element.edit({ sku: 'TEE-FAIL', definition: { name: 'New tee' } });
        element.queueImages([new File(['jpg'], 'tee-flat.jpg', { type: 'image/jpeg' })]);
        element.submit();
        await waitUntil(() => element.in({ idle: 'snapshot' }), '', { timeout: 5000 });

        expect(element.data!.sku, 'created').to.equal('TEE-FAIL');
        expect(element.data!.definition.images ?? []).to.have.length(0);
        expect(element.failedImageUploads).to.deep.equal(['tee-flat.jpg']);
        expect(element.queuedImages).to.have.length(0);

        await element.requestUpdate();
        const control = element.renderRoot.querySelector(
          'foxy-internal-admin-product-form-images-control'
        ) as ImagesControl;
        await control.requestUpdate();
        expect(control.renderRoot.querySelector('[role="alert"]')).to.include.text(
          'error_upload_after_save'
        );
      } finally {
        restore();
      }
    });

    it('shows the images a product inherits, and saves its own copy on any change', async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      element.parentProduct = {
        product_type: 'parent',
        sku: 'TEE',
        compiled_definition: { name: 'Tee', images: [front, back, detail] },
      } as unknown as Data;
      await element.requestUpdate();
      const control = element.renderRoot.querySelector(
        'foxy-internal-admin-product-form-images-control'
      ) as ImagesControl;
      await control.updateComplete;
      const tiles = () =>
        Array.from(control.renderRoot.querySelectorAll<HTMLElement>('[data-testid="image"]'));
      const settle = async () => {
        await element.requestUpdate();
        await control.requestUpdate();
      };

      // The parent's, as its own would show, with no note about them.
      expect(element.form.definition?.images, 'none of its own').to.be.undefined;
      expect(tiles().map(tile => tile.getAttribute('aria-label'))).to.deep.equal(
        [front, back, detail].map(image => `${image.alt}. drag`)
      );
      expect(control.renderRoot.querySelector('[data-testid="images-note"]')).to.not.exist;

      // Deleting one keeps the others as its own copy, which no longer follows the parent.
      control.renderRoot.querySelectorAll<HTMLElement>('[data-testid="image-remove"]')[1].click();
      expect(element.form.definition?.images).to.deep.equal([front, detail]);
      await settle();
      expect(tiles()).to.have.length(2);

      // No way back from the images themselves: the form's header resets everything.
      expect(control.renderRoot.querySelector('[data-testid="images-reset"]')).to.not.exist;

      // Undone, it follows the parent again, and a reorder copies it too.
      element.undo();
      await settle();
      expect(element.form.definition?.images).to.be.undefined;
      expect(tiles()).to.have.length(3);
      const key = new KeyboardEvent('keydown', {
        key: 'ArrowRight',
        bubbles: true,
        cancelable: true,
      });
      tiles()[0].dispatchEvent(key);
      expect(element.form.definition?.images).to.deep.equal([back, front, detail]);

      // Removing every image is its own choice too: an empty list doesn't inherit.
      element.edit({ definition: { ...element.form.definition, images: [] } });
      await settle();
      expect(tiles(), "none, not the parent's").to.have.length(0);
    });

    it('adds the images picked to the end, with a starting alt text', async () => {
      const { element, control, settle } = await withImages(true);

      const uploaded: File[] = [];
      element.uploadImage = async (file: File) => {
        uploaded.push(file);
        if (file.type === 'text/plain') throw new Error('Not an image.');
        return `https://images.example.test/${file.name}`;
      };

      const { dialog, find } = await openAdd(control);
      const zone = find('add-images')!;
      expect(zone.localName, 'a click anywhere in the zone picks files').to.equal('label');
      expect(zone).to.include.text('drop_title');
      expect(zone).to.include.text('drop_hint');
      const input = find<HTMLInputElement>('add-images-input')!;
      expect(zone.contains(input)).to.be.true;
      expect(input.multiple).to.be.true;
      expect(input.accept).to.equal('image/jpeg,image/png,image/gif,image/webp');
      const picked = new DataTransfer();
      picked.items.add(new File(['jpg'], 'tee-flat.jpg', { type: 'image/jpeg' }));
      picked.items.add(new File(['txt'], 'care-notes.txt', { type: 'text/plain' }));
      input.files = picked.files;
      input.dispatchEvent(new Event('change'));
      expect(dialog.open, 'closes once files are picked').to.be.false;

      await waitUntil(() => uploaded.length === 2);
      await settle();
      const name = element.form.definition?.name;
      expect(element.form.definition?.images).to.deep.equal([
        front,
        back,
        detail,
        { src: 'https://images.example.test/tee-flat.jpg', alt: name ? 'alt_default' : '' },
      ]);
      await waitUntil(() => !!control.renderRoot.querySelector('[role="alert"]'));
      expect(control.renderRoot.querySelector('[role="alert"]')).to.include.text('error_upload');
    });

    it('shows a tile for each file while it uploads, one at a time, in the order picked', async () => {
      const { element, control, all, settle } = await withImages(true);
      const pending: { resolve: (src: string) => void; reject: (err: Error) => void }[] = [];
      element.uploadImage = () =>
        new Promise<string>((resolve, reject) => pending.push({ resolve, reject }));

      const { find } = await openAdd(control);
      const input = find<HTMLInputElement>('add-images-input')!;
      const picked = new DataTransfer();
      picked.items.add(new File(['jpg'], 'tee-flat.jpg', { type: 'image/jpeg' }));
      picked.items.add(new File(['jpg'], 'tee-fold.jpg', { type: 'image/jpeg' }));
      input.files = picked.files;
      input.dispatchEvent(new Event('change'));
      await waitUntil(() => pending.length === 1, 'the first upload starts');
      await settle();

      const rows = () => all('image-pending');
      const state = () =>
        rows().map(row => [
          row.querySelector('[data-testid="image-pending-name"]')!.textContent!.trim(),
          row.querySelector('[data-testid="image-pending-state"]')!.textContent!.trim(),
        ]);
      expect(state()).to.deep.equal([
        ['tee-flat.jpg', 'uploading'],
        ['tee-fold.jpg', 'waiting'],
      ]);
      expect(rows()[0]).to.have.attribute('role', 'status');
      expect(rows()[0].querySelector('img')!.getAttribute('src'), 'a local preview').to.match(
        /^blob:/
      );
      expect(all('image').length, 'after the images').to.equal(3);
      const grid = control.renderRoot.querySelector('[data-testid="images"]')!;
      const children = Array.from(grid.children);
      expect(children.indexOf(rows()[0])).to.equal(3);
      expect(children[children.length - 1], 'the Add tile stays last').to.equal(
        all('images-add')[0]
      );
      expect(all('images-add')[0], 'the button keeps its words').to.include.text('add');

      pending[0].resolve('https://images.example.test/tee-flat.jpg');
      await waitUntil(() => pending.length === 2, 'the second upload starts');
      await settle();
      expect(element.form.definition?.images?.[3]?.src).to.equal(
        'https://images.example.test/tee-flat.jpg'
      );
      expect(state()).to.deep.equal([['tee-fold.jpg', 'uploading']]);

      pending[1].reject(new Error('Storage is down.'));
      await waitUntil(() => rows().length === 0, 'no rows left');
      await settle();
      expect(element.form.definition?.images).to.have.length(4);
      expect(control.renderRoot.querySelector('[role="alert"]')).to.include.text('error_upload');
    });

    it('leaves the files picked out of another product the form loads meanwhile', async () => {
      const { element, control, all, settle } = await withImages(true);
      const pending: ((src: string) => void)[] = [];
      element.uploadImage = () => new Promise<string>(resolve => pending.push(resolve));

      const { find } = await openAdd(control);
      const input = find<HTMLInputElement>('add-images-input')!;
      const picked = new DataTransfer();
      picked.items.add(new File(['jpg'], 'tee-flat.jpg', { type: 'image/jpeg' }));
      picked.items.add(new File(['jpg'], 'tee-fold.jpg', { type: 'image/jpeg' }));
      input.files = picked.files;
      input.dispatchEvent(new Event('change'));
      await waitUntil(() => pending.length === 1, 'the first upload starts');

      const other = await getTestData<Data>('https://demo.api/hapi/products/1', createRouter());
      element.data = other;
      pending[0]('https://images.example.test/tee-flat.jpg');
      await waitUntil(() => all('image-pending').length === 0, 'no rows left');
      await settle();
      expect(pending, 'the second file is not uploaded for the other product').to.have.length(1);
      expect(element.form.definition?.images).to.deep.equal(other.definition.images);
    });

    it('uploads images dropped on the drop zone, and lights it up while files are over it', async () => {
      const { element, control, settle } = await withImages(true);
      const uploaded: string[] = [];
      element.uploadImage = async (file: File) => {
        uploaded.push(file.name);
        return `https://images.example.test/${file.name}`;
      };

      const { dialog, find } = await openAdd(control);
      const zone = () => find('add-images')!;
      const files = new DataTransfer();
      files.items.add(new File(['png'], 'tee-tag.png', { type: 'image/png' }));
      const drag = (type: string, dataTransfer = files) =>
        new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer });

      const text = new DataTransfer();
      text.setData('text/plain', 'not a file');
      const foreign = drag('dragenter', text);
      zone().dispatchEvent(foreign);
      expect(foreign.defaultPrevented, 'only files are taken').to.be.false;

      const enter = drag('dragenter');
      zone().dispatchEvent(enter);
      expect(enter.defaultPrevented).to.be.true;
      await control.requestUpdate();
      await (dialog as unknown as ImagesControl).updateComplete;
      expect(zone()).to.have.class('border-primary');
      expect(getComputedStyle(zone()).borderTopWidth, 'a thin border').to.equal('1px');

      zone().dispatchEvent(drag('drop'));
      expect(dialog.open, 'closes once files are dropped').to.be.false;
      await waitUntil(() => uploaded.length === 1);
      await settle();
      expect(uploaded).to.deep.equal(['tee-tag.png']);
      expect(element.form.definition?.images?.[3]?.src).to.equal(
        'https://images.example.test/tee-tag.png'
      );
    });

    it('uploads images dropped on the Images box, and lights it up while files are over it', async () => {
      const { element, control, settle } = await withImages(true);
      const uploaded: string[] = [];
      element.uploadImage = async (file: File) => {
        uploaded.push(file.name);
        return `https://images.example.test/${file.name}`;
      };

      const box = control.renderRoot.querySelector<HTMLElement>('[data-testid="images-drop"]')!;
      const grid = control.renderRoot.querySelector('[data-testid="images"]')!;
      expect(box.contains(grid), 'the whole box, the grid included').to.be.true;
      const files = new DataTransfer();
      files.items.add(new File(['png'], 'tee-tag.png', { type: 'image/png' }));
      const drag = (type: string, dataTransfer = files) =>
        new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer });

      const text = new DataTransfer();
      text.setData('text/plain', 'not a file');
      const foreign = drag('dragenter', text);
      box.dispatchEvent(foreign);
      expect(foreign.defaultPrevented, 'only files are taken').to.be.false;

      const enter = drag('dragenter');
      grid.dispatchEvent(enter);
      expect(enter.defaultPrevented).to.be.true;
      await control.requestUpdate();
      expect(box).to.have.class('pd-files-over');

      grid.dispatchEvent(drag('drop'));
      await control.requestUpdate();
      expect(box).to.not.have.class('pd-files-over');
      await waitUntil(() => uploaded.length === 1);
      await settle();
      expect(element.form.definition?.images?.[3]?.src).to.equal(
        'https://images.example.test/tee-tag.png'
      );
    });

    it('takes no dropped files where it cannot upload them', async () => {
      const { control } = await withImages(false);
      const box = control.renderRoot.querySelector<HTMLElement>('[data-testid="images-drop"]')!;
      const files = new DataTransfer();
      files.items.add(new File(['png'], 'tee-tag.png', { type: 'image/png' }));
      const enter = new DragEvent('dragenter', {
        bubbles: true,
        cancelable: true,
        dataTransfer: files,
      });
      box.dispatchEvent(enter);
      expect(enter.defaultPrevented, 'no upload link, no drop').to.be.false;
    });

    it('adds an image by its URL in a foxy-form-dialog alert, without an upload link', async () => {
      const { element, control, all, settle } = await withImages();
      const opener = all('images-add')[0];
      expect(opener).to.include.text('add');
      expect(opener.localName, 'the Add tile').to.equal('button');
      expect(opener).to.have.class('pd-add');
      expect(opener).to.have.attribute('aria-haspopup', 'dialog');
      const closed = control.renderRoot.querySelector(
        '[data-testid="images-add-dialog"]'
      ) as AddDialog;
      expect(closed.localName).to.equal('foxy-form-dialog');
      expect(closed.open, 'closed until asked for').to.be.false;

      const { dialog, find, typeUrl } = await openAdd(control);
      expect(dialog.alert).to.be.true;
      expect(dialog.closable).to.be.true;
      expect(dialog.header).to.equal('add');
      expect(find('add-images'), 'no upload without the link').to.not.exist;

      const field = find('images-url-input')!;
      expect(field.localName).to.equal('foxy-internal-text-control');
      expect(field).to.have.attribute('layout', 'summary-item');
      const summary = field.parentElement as HTMLElement & { label: string; helperText: string };
      expect(summary.localName, 'a row of a summary').to.equal('foxy-internal-summary-control');
      expect(summary.label, 'with no title').to.equal('');
      expect(summary.helperText, 'or description').to.equal('');
      const add = find<HTMLElement & { disabled: boolean }>('images-url-add')!;
      expect(add).to.have.attribute('theme', 'primary');
      expect(add).to.include.text('url_add');
      expect(add.disabled, 'nothing to add yet').to.be.true;

      // The API takes https only, with a host.
      for (const refused of ['http://cdn.example.test/tee.jpg', 'https:///tee.jpg', 'tee.jpg']) {
        await typeUrl(refused, true);
        expect(find('images-url-error'), refused).to.include.text('url_invalid');
        expect(element.form.definition?.images).to.have.length(3);
      }

      await typeUrl('https://cdn.example.test/products/tee-folded.jpg');
      expect(find('images-url-error'), 'typing clears the error').to.not.exist;
      expect(add.disabled).to.be.false;
      await typeUrl('https://cdn.example.test/products/tee-folded.jpg', true);
      await settle();
      expect(element.form.definition?.images?.[3]).to.deep.equal({
        src: 'https://cdn.example.test/products/tee-folded.jpg',
        alt: element.form.definition?.name ? 'alt_default' : '',
      });
      expect(dialog.open).to.be.false;
    });

    it('takes an image URL with its Add button, below an "or", and starts clean each time', async () => {
      const { element, control, settle } = await withImages(true);

      let { find, dialog, typeUrl } = await openAdd(control);
      expect(find('add-images'), 'uploading is offered in the same dialog').to.exist;
      expect(find('images-or')).to.include.text('or');
      await typeUrl('  https://cdn.example.test/tee-tag.png ');

      // Alt text, in a summary of its own under the URL.
      type Area = HTMLElement & {
        layout: string;
        label: string;
        placeholder: string;
        renderRoot: ShadowRoot;
        updateComplete: Promise<unknown>;
      };
      const alt = find<Area>('images-alt-input')!;
      expect(alt.localName).to.equal('foxy-internal-text-area-control');
      expect(alt.layout).to.equal('summary-item');
      expect(alt.label).to.equal('alt_label');
      expect(alt.placeholder, 'the alt text it gets if left blank').to.equal(
        element.form.definition?.name ? 'alt_default' : ''
      );
      const altSummary = alt.parentElement as HTMLElement & { label: string; helperText: string };
      expect(altSummary.localName).to.equal('foxy-internal-summary-control');
      expect(altSummary).to.not.equal(find('images-url-input')!.parentElement);
      expect(altSummary.label).to.equal('');
      expect(altSummary.helperText).to.equal('');
      await alt.updateComplete;
      const area = alt.renderRoot.querySelector('textarea')!;
      area.value = '  Swing tag, front  ';
      area.dispatchEvent(new Event('input'));
      await control.requestUpdate();

      find('images-url-add')!.click();
      await settle();
      expect(element.form.definition?.images?.[3]).to.deep.equal({
        src: 'https://cdn.example.test/tee-tag.png',
        alt: 'Swing tag, front',
      });
      expect(dialog.open).to.be.false;
      await waitUntil(() => !find('images-url-input'), 'the dialog leaves', { timeout: 5000 });

      ({ find, dialog, typeUrl } = await openAdd(control));
      const field = find('images-url-input') as HTMLElement & { renderRoot: ShadowRoot };
      await waitUntil(() => !!field.renderRoot.querySelector('input'));
      expect(field.renderRoot.querySelector('input')!.value, 'an empty field').to.equal('');
      const altField = find('images-alt-input') as HTMLElement & { renderRoot: ShadowRoot };
      await waitUntil(() => !!altField.renderRoot.querySelector('textarea'));
      expect(altField.renderRoot.querySelector('textarea')!.value).to.equal('');
    });

    it('offers an image URL on a new product, which has nothing to upload to', async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      // A new variant: a new product of any other kind leaves Images for after its first save.
      element.parentProduct = { product_type: 'parent', definition: {} } as unknown as Data;
      await element.requestUpdate();
      const control = element.renderRoot.querySelector(
        'foxy-internal-admin-product-form-images-control'
      ) as ImagesControl;
      await control.updateComplete;
      const { typeUrl } = await openAdd(control);
      await typeUrl('https://cdn.example.test/new-tee.jpg', true);
      expect(element.form.definition?.images).to.deep.equal([
        { src: 'https://cdn.example.test/new-tee.jpg', alt: '' },
      ]);
    });

    it('shows every preview through getThumbnailUrl, then the image, then a placeholder', async () => {
      const { element, control, all, settle } = await withImages();
      const thumb = (src: string) => `https://img.example.test/80/${encodeURIComponent(src)}`;
      element.getThumbnailUrl = thumb;
      await settle();

      const img = () => all('image')[1].querySelector('img')!;
      expect(img().getAttribute('src')).to.equal(thumb(back.src));

      img().dispatchEvent(new Event('error'));
      expect(img().getAttribute('src'), 'the image itself').to.equal(back.src);
      img().dispatchEvent(new Event('error'));
      expect(img().getAttribute('src')).to.match(/^data:image\/svg\+xml/);
      img().dispatchEvent(new Event('error'));
      expect(img().getAttribute('src'), 'stays on the placeholder').to.match(/^data:image\/svg/);

      element.getThumbnailUrl = null;
      await settle();
      expect(control.renderRoot.querySelectorAll('img')[2].getAttribute('src')).to.equal(
        detail.src
      );
    });
  });

  describe('options, modifiers and links', () => {
    type Control = HTMLElement & {
      updateComplete: Promise<unknown>;
      requestUpdate: () => Promise<unknown>;
      renderRoot: ShadowRoot;
      // What the options control offers other controls.
      layout: 'editor' | null;
      openEditor: (index: number, opener: HTMLElement, focusNewValue?: boolean) => Promise<void>;
      addOption: (opener: HTMLElement) => Promise<void>;
    };

    async function load(
      id: number,
      attrs: { defaultDomain: string } = {
        defaultDomain: 'foxycart.com',
      }
    ) {
      const router = createRouter();
      const element = await fixture<AdminProductForm>(html`
        <foxy-admin-product-form
          href="https://demo.api/hapi/products/${id}"
          parent="https://demo.api/hapi/stores/0/products"
          default-domain=${attrs.defaultDomain}
          @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
        >
        </foxy-admin-product-form>
      `);
      await waitUntil(() => element.in({ idle: 'snapshot' }), '', { timeout: 5000 });
      await element.requestUpdate();
      return { element, router };
    }

    // A control re-renders after the form does, so wait for both before querying it again.
    async function settle(element: AdminProductForm, ctrl: Control) {
      await element.requestUpdate();
      await ctrl.requestUpdate?.();
      await ctrl.updateComplete;
      // An option's editor draws in a dialog, which opens a moment after it's asked to.
      const dialog = ctrl.renderRoot?.querySelector?.('foxy-internal-admin-product-form-dialog') as
        | (HTMLElement & { updateComplete: Promise<unknown> })
        | null;
      if (dialog) {
        await new Promise(resolve => setTimeout(resolve));
        await dialog.updateComplete;
      }
      if (ctrl.renderRoot) await dialogsClosed(ctrl.renderRoot);
    }

    /** Where an option's editor draws: its dialog's window. */
    const editorRoot = (options: Control) =>
      (
        options.renderRoot.querySelector(
          'foxy-internal-admin-product-form-dialog'
        ) as HTMLElement & {
          renderRoot: ShadowRoot;
        }
      ).renderRoot;

    /** The options the open option dialog edits, apart from the form's until Save or Create. */
    const working = (options: Control) =>
      (options as unknown as { __draft: NonNullable<Data['definition']['options']> | null })
        .__draft;

    /** A text row of the option dialog, such as `option-name`: its value, and whether it's marked. */
    const textRow = (options: Control, testid: string) => {
      const row = byTestId(options.renderRoot, testid)[0] as HTMLElement & {
        getValue: () => string;
        renderRoot: ShadowRoot;
      };
      return {
        row,
        value: () => row.getValue(),
        invalid: () => row.parentElement!.dataset.invalid === 'true',
        error: () => byTestId(options.renderRoot, `${testid}-error`)[0]?.textContent!.trim(),
        type: async (element: AdminProductForm, value: string) => {
          await (row as unknown as LitElement).updateComplete;
          const input = row.renderRoot.querySelector('input')!;
          input.value = value;
          input.dispatchEvent(new Event('input'));
          await settle(element, options);
        },
      };
    };

    /** The value dialog's window. */
    const valueRoot = (options: Control) =>
      (options.renderRoot.querySelector('[data-testid="option-value-dialog"]') as Control)
        .renderRoot;

    /** The edited option's values, with the value the value dialog edits in its place. */
    const valuesOf = (options: Control) => {
      const values = [...working(options)![0].values];
      const { __valueDraft: draft, __valueIndex: at } = options as unknown as {
        __valueDraft: (typeof values)[number] | null;
        __valueIndex: number | null;
      };
      if (draft) values[at ?? values.length] = draft;
      return values;
    };

    /** Opens the value dialog on the value at `index` of the option the dialog edits. */
    async function openValue(element: AdminProductForm, options: Control, index: number) {
      byTestId(editorRoot(options), 'option-value-open')[index].click();
      await settle(element, options);
    }

    /** Opens the value dialog on a new value, types it, and creates it. */
    async function createValue(element: AdminProductForm, options: Control, value: string) {
      byTestId(editorRoot(options), 'add-option-value')[0].click();
      await settle(element, options);
      await textRow(options, 'value-value').type(element, value);
      await saveValue(element, options);
    }

    /** Presses the value dialog's Save or Create. */
    async function saveValue(element: AdminProductForm, options: Control) {
      (valueRoot(options).querySelector('[data-testid="save-button"]') as HTMLElement).click();
      await settle(element, options);
    }

    /** Presses the modifier dialog's Save or Create, or its value dialog's. */
    async function saveModifier(
      element: AdminProductForm,
      modifiers: Control,
      testid = 'modifier-dialog'
    ) {
      const dialog = modifiers.renderRoot.querySelector(`[data-testid="${testid}"]`) as Control;
      (dialog.renderRoot.querySelector('[data-testid="save-button"]') as HTMLElement).click();
      await settle(element, modifiers);
    }

    /** The modifier dialog's window, or its value dialog's. */
    const modifierRoot = (modifiers: Control, testid = 'modifier-dialog') =>
      (modifiers.renderRoot.querySelector(`[data-testid="${testid}"]`) as Control).renderRoot;

    /** Presses the option dialog's Save or Create. */
    async function saveOption(element: AdminProductForm, options: Control) {
      byTestId(options.renderRoot, 'save-button')[0].click();
      await settle(element, options);
    }

    async function control(element: AdminProductForm, selector: string) {
      const found = element.renderRoot.querySelector(selector) as Control | null;
      await found?.updateComplete;
      return found;
    }

    /** The dialog that asks before a save deletes variants. It's in the form, closed, until then. */
    const confirmation = (element: AdminProductForm) =>
      element.renderRoot.querySelector('[data-testid="delete-confirmation"]') as LitElement & {
        open: boolean;
      };

    /** Waits for the delete confirmation to open, and returns what it shows. */
    async function asked(element: AdminProductForm) {
      await waitUntil(() => confirmation(element).open, 'asks first', { timeout: 3000 });
      return confirmation(element).renderRoot;
    }

    /** Finds by test id in `root`, and in the windows its product form dialogs draw in. */
    const byTestId = (root: ParentNode, id: string) => {
      const roots: ParentNode[] = [root];
      root.querySelectorAll('foxy-internal-admin-product-form-dialog').forEach(dialog => {
        const window = (dialog as HTMLElement & { renderRoot?: ShadowRoot }).renderRoot;
        if (window) roots.push(window);
      });
      return roots.flatMap(r =>
        Array.from(r.querySelectorAll(`[data-testid="${id}"]`))
      ) as HTMLElement[];
    };

    // What focus returns to when an option editor closes.
    const opener = () => document.createElement('button');

    it('offers options on a standalone or parent, and not on a variant or template', async () => {
      const options = 'foxy-internal-admin-product-form-options-control';
      expect((await load(0)).element.renderRoot.querySelector(options)).to.exist;
      expect((await load(1)).element.renderRoot.querySelector(options)).to.exist;
      expect((await load(2)).element.renderRoot.querySelector(options)).to.not.exist;
      expect((await load(4)).element.renderRoot.querySelector(options)).to.not.exist;
    });

    it('adds and edits options and their values', async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      element.edit({ definition: { name: 'Organic Cotton Tee' } });
      const options = (await control(element, 'foxy-internal-admin-product-form-options-control'))!;

      void options.addOption(opener());
      await settle(element, options);
      await textRow(options, 'option-name').type(element, 'size');

      await createValue(element, options, 'M');
      byTestId(editorRoot(options), 'add-option-value')[0].click();
      await settle(element, options);
      await textRow(options, 'value-value').type(element, '2XL');
      // Price and weight are rows like the rest, kept as typed until Save.
      await textRow(options, 'value-price-mod').type(element, ' 2.35 ');
      await textRow(options, 'value-weight-mod').type(element, '0.');
      expect(textRow(options, 'value-weight-mod').value(), 'a decimal can be typed').to.equal('0.');
      await textRow(options, 'value-weight-mod').type(element, '0.15');
      await saveValue(element, options);
      // Its row in the option dialog sums the amounts up too.
      expect(byTestId(editorRoot(options), 'option-value-amounts')[1].textContent!.trim()).to.equal(
        'amounts_price · amounts_weight'
      );

      expect(element.form.definition?.options, 'nothing in the form until Create').to.be.undefined;
      expect(working(options)).to.deep.equal([
        {
          name: 'size',
          values: [{ value: 'M' }, { value: '2XL', price_mod: '2.35', weight_mod: 0.15 }],
        },
      ]);

      expect(byTestId(valueRoot(options), 'value-actions'), 'no move buttons').to.be.empty;

      await saveOption(element, options);
      expect(element.form.definition?.options?.[0].values.map(v => v.value)).to.deep.equal([
        'M',
        '2XL',
      ]);
      expect(element.form.definition?.name).to.equal('Organic Cotton Tee');
    });

    it('makes the fields that stopped a save stand out once a save was tried', async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      element.edit({ definition: { price: '1999.99' } });
      await element.requestUpdate();
      const row = (infer: string) =>
        element.renderRoot.querySelector(`foxy-internal-summary-control [infer="${infer}"]`)!;
      expect(row('name')).to.not.have.class('pd-invalid');

      element.submit();
      await element.requestUpdate();
      expect(row('name')).to.have.class('pd-invalid');
      expect(row('sku')).to.have.class('pd-invalid');
      expect(row('price')).to.not.have.class('pd-invalid');

      element.edit({ sku: 'REVSTAR-01' });
      await element.requestUpdate();
      expect(row('sku')).to.not.have.class('pd-invalid');
    });

    it('waits for the next save before marking fields after Discard, a save or another product', async () => {
      const { element, router } = await load(0);
      const row = (infer: string) =>
        element.renderRoot.querySelector(`foxy-internal-summary-control [infer="${infer}"]`)!;
      const clearSku = async () => {
        element.edit({ sku: '' });
        await element.requestUpdate();
      };
      const trySave = async () => {
        element.submit();
        await element.requestUpdate();
        expect(row('sku'), 'marked once a save is tried').to.have.class('pd-invalid');
      };

      await clearSku();
      await trySave();
      element.discard();
      await clearSku();
      expect(row('sku'), 'after Discard').to.not.have.class('pd-invalid');

      await trySave();
      element.edit({ sku: 'TSHIRT-OLIVE-M' });
      element.submit();
      await waitUntil(() => element.in({ idle: { snapshot: 'clean' } }), 'saved', {
        timeout: 5000,
      });
      await clearSku();
      expect(row('sku'), 'after a save').to.not.have.class('pd-invalid');

      await trySave();
      element.data = await getTestData<Data>('https://demo.api/hapi/products/1', router);
      await clearSku();
      expect(row('sku'), 'on another product').to.not.have.class('pd-invalid');
    });

    it("marks a new option's empty fields only once they are left, or Create or a save is tried", async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      const options = (await control(element, 'foxy-internal-admin-product-form-options-control'))!;
      await settle(element, options);
      const root = options.renderRoot;
      // With no parameter name of its own, a missing name shows on the display name.
      const name = () => textRow(options, 'option-label');

      void options.addOption(opener());
      await settle(element, options);
      expect(name().invalid(), 'fresh name').to.be.false;
      expect(byTestId(root, 'option-values-error'), 'no values yet, unmarked').to.be.empty;

      name().row.dispatchEvent(new FocusEvent('focusout', { bubbles: true, composed: true }));
      await settle(element, options);
      expect(name().invalid(), 'name left empty').to.be.true;
      expect(name().error()).to.include('v8n_');
      expect(byTestId(root, 'option-values-error'), 'values not reached yet').to.be.empty;

      // Create shows what is still missing, and waits.
      const dialog = options.renderRoot.querySelector(
        '[data-testid="option-dialog"]'
      ) as Control & {
        open: boolean;
      };
      await saveOption(element, options);
      expect(dialog.open, 'still open').to.be.true;
      expect(byTestId(root, 'option-values-error')[0]).to.include.text('v8n_');
      expect(element.form.definition?.options, 'not created').to.be.undefined;
    });

    it('shows the options as chips that open their editor in the options dialog', async () => {
      const { element } = await load(1);
      const options = (await control(element, 'foxy-internal-admin-product-form-options-control'))!;
      // Tests run without translations, so show the options each string is given.
      Object.defineProperty(options, 't', {
        value: (key: string, options?: unknown) => key + JSON.stringify(options ?? {}),
      });
      await settle(element, options);
      const root = options.renderRoot;

      // The first row of the box under the chips, above the SKU pattern: its label, then a chip per option.
      const box = root.querySelector('[data-testid="options-box"]') as HTMLElement & {
        label: string;
      };
      expect(box.localName).to.equal('foxy-internal-summary-control');
      expect(box.label).to.equal('');
      const row = root.querySelector('[data-testid="options-row"]') as HTMLElement;
      expect(box.contains(row)).to.be.true;
      const sku = root.querySelector('[data-testid="sku-pattern"]')!;
      expect(row.compareDocumentPosition(sku) & Node.DOCUMENT_POSITION_FOLLOWING, 'above SKU').to.be
        .ok;
      expect(row).to.include.text('label');
      expect(byTestId(row, 'options-helper')[0]).to.include.text('row_helper_text{"limit":3}');
      expect(root.querySelector('.pd-row-button'), 'no chevron row').to.not.exist;
      expect(root.textContent, 'no "x of y used"').to.not.include('used');

      const chips = byTestId(row, 'option-chip-open');
      expect(chips.map(chip => chip.textContent!.trim())).to.deep.equal(['Colour', 'Size']);
      expect(chips[0]).to.have.attribute('aria-haspopup', 'dialog');
      const removes = byTestId(row, 'option-chip-remove');
      expect(removes.map(r => r.getAttribute('aria-label'))).to.deep.equal([
        'remove_named{"name":"Colour"}',
        'remove_named{"name":"Size"}',
      ]);
      const add = byTestId(row, 'add-option-chip')[0];
      expect(add.previousElementSibling, 'the add chip comes last').to.equal(
        byTestId(row, 'option-chip')[1]
      );
      // The list draws in the dialog's window.
      expect(root.querySelector('[data-testid="option"]')).to.not.exist;

      const dialog = byTestId(root, 'option-dialog')[0] as HTMLElement & {
        open: boolean;
        alert: boolean;
        wide: boolean;
        header: string;
      };
      expect(dialog.localName).to.equal('foxy-internal-admin-product-form-dialog');
      chips[1].click();
      await settle(element, options);
      expect(dialog.open).to.be.true;
      expect(dialog.alert, 'a modal').to.be.true;
      expect(dialog.wide, 'of regular width').to.be.false;
      expect(dialog.header).to.equal('option_header');

      // Only the clicked option, with no list of the others.
      const window = editorRoot(options);
      expect(byTestId(window, 'option-editor')).to.have.length(1);
      expect(byTestId(window, 'option-name')).to.have.length(1);
      expect(textRow(options, 'option-name').value(), "the clicked option's editor").to.equal(
        'size'
      );
      expect(byTestId(window, 'add-option'), 'no add button in it').to.be.empty;

      // No moving in it: the chips do that.
      expect(byTestId(window, 'option-actions')).to.be.empty;
      // Titled as images are, so Reorder can sit on the title's line.
      const title = byTestId(window, 'option-values-title')[0];
      expect(title).to.have.class('text-l');
      expect(title).to.include.text('values_label');
      expect(window.textContent).to.not.include('values_helper_text');

      // Remove looks as a form's Delete does, and removes the option at once.
      const remove = byTestId(window, 'remove-option')[0];
      expect(remove.localName).to.equal('foxy-internal-button');
      expect(remove).to.have.attribute('theme', 'error');
      expect(remove).to.include.text('remove');
      remove.click();
      await settle(element, options);
      expect(dialog.open).to.be.false;
      expect(element.form.definition!.options!.map(o => o.name)).to.deep.equal(['color']);
    });

    it('reorders values as images are: Reorder, then drag a row or use the arrow keys', async () => {
      const { element } = await load(1);
      const options = (await control(element, 'foxy-internal-admin-product-form-options-control'))!;
      const shown = options.openEditor(1, opener());
      await settle(element, options);
      const window = editorRoot(options);
      const rows = () => byTestId(window, 'option-value');
      const order = () => working(options)![1].values.map(v => v.value);
      expect(order()).to.deep.equal(['S', 'M', 'L', '2XL']);
      expect(rows()[0]).to.not.have.attribute('draggable');

      const toggle = byTestId(window, 'option-values-edit-toggle')[0];
      expect(toggle).to.include.text('reorder');
      toggle.click();
      await settle(element, options);
      expect(toggle).to.have.attribute('aria-pressed', 'true');
      expect(toggle).to.include.text('done');
      expect(rows()[0]).to.have.attribute('draggable', 'true');
      expect(byTestId(window, 'option-value-open'), 'rows open nothing while reordering').to.be
        .empty;

      const list = byTestId(window, 'option-values')[0];
      // The rows move while the dialog slides in. Showing it can settle before the slide ends,
      // so measure them once nothing in the dialog moves.
      await shown;
      await waitUntil(
        () => window.querySelector('[role="dialog"]')!.getAnimations().length === 0,
        'the dialog stops moving',
        { timeout: 5000 }
      );
      const tops = rows().map(row => row.getBoundingClientRect().top);
      const transfer = new DataTransfer();
      const drag = (type: string, target: HTMLElement, clientY = 0) =>
        target.dispatchEvent(
          new DragEvent(type, { dataTransfer: transfer, bubbles: true, cancelable: true, clientY })
        );
      drag('dragstart', rows()[0]);
      await settle(element, options);
      drag('dragover', list, tops[2] + 4);
      await settle(element, options);
      expect(rows()[1].style.transform, 'M slides up').to.include('-100%');
      expect(order(), 'nothing moves before the drop').to.deep.equal(['S', 'M', 'L', '2XL']);
      drag('drop', list, tops[2] + 4);
      await settle(element, options);
      expect(order()).to.deep.equal(['M', 'L', 'S', '2XL']);
      expect(element.form.definition!.options![1].values[0].value, 'the option waits').to.equal(
        'S'
      );

      rows()[3].focus();
      rows()[3].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
      await settle(element, options);
      expect(order()).to.deep.equal(['M', 'L', '2XL', 'S']);
      expect(window.activeElement, 'the moved row keeps focus').to.equal(rows()[2]);

      toggle.click();
      await settle(element, options);
      expect(byTestId(window, 'option-value-open'), 'rows open values again').to.have.length(4);
    });

    it('reorders options by dragging a chip onto another, or with Alt and an arrow key', async () => {
      const { element } = await load(1);
      const options = (await control(element, 'foxy-internal-admin-product-form-options-control'))!;
      await settle(element, options);
      const chips = () => byTestId(options.renderRoot, 'option-chip');
      const names = () => element.form.definition!.options!.map(o => o.name);
      expect(chips()[0]).to.have.attribute('draggable', 'true');

      // As with images, the chips the dragged one passes slide out of its way until the drop.
      const transfer = new DataTransfer();
      const [colourAt, sizeAt] = chips().map(chip => chip.getBoundingClientRect());
      const drag = (type: string, target: HTMLElement, clientX = 0) =>
        target.dispatchEvent(
          new DragEvent(type, {
            dataTransfer: transfer,
            bubbles: true,
            cancelable: true,
            clientX,
            clientY: colourAt.top + colourAt.height / 2,
          })
        );
      const list = byTestId(options.renderRoot, 'option-chips')[0];
      // Where the slide ends, not where its transition has got to, which depends on frames.
      const shift = (chip: HTMLElement) => new DOMMatrix(chip.style.transform).m41;
      drag('dragstart', chips()[0]);
      await settle(element, options);
      expect(chips()[0]).to.have.class('pd-option-chip-dragging');
      drag('dragover', list, sizeAt.right - 2);
      await settle(element, options);
      expect(chips()[1]).to.have.class('pd-option-chip-sorting');
      expect(shift(chips()[1]), 'Size slides to where Colour was').to.be.closeTo(
        colourAt.left - sizeAt.left,
        1
      );
      expect(shift(chips()[0]), 'Colour sits after it').to.be.above(0);
      expect(names(), 'nothing moves before the drop').to.deep.equal(['color', 'size']);

      drag('drop', list, sizeAt.right - 2);
      await settle(element, options);
      expect(names(), 'taken at once').to.deep.equal(['size', 'color']);
      expect(chips().map(chip => chip.style.transform)).to.deep.equal(['', '']);
      expect(chips().some(chip => chip.classList.contains('pd-option-chip-sorting'))).to.be.false;

      const colour = chips()[1].querySelector('button')!;
      colour.focus();
      colour.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowLeft', altKey: true, bubbles: true })
      );
      await settle(element, options);
      expect(names()).to.deep.equal(['color', 'size']);
      expect(options.renderRoot.activeElement, 'the moved chip keeps focus').to.equal(
        chips()[0].querySelector('button')
      );

      // A plain arrow key moves nothing.
      chips()[0]
        .querySelector('button')!
        .dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      await settle(element, options);
      expect(names()).to.deep.equal(['color', 'size']);
    });

    it('removes an option from its chip, and adds one from the add chip up to the limit', async () => {
      const { element } = await load(1);
      const options = (await control(element, 'foxy-internal-admin-product-form-options-control'))!;
      await settle(element, options);
      const root = options.renderRoot;
      const dialog = byTestId(root, 'option-dialog')[0] as HTMLElement & {
        open: boolean;
        hide: () => Promise<void>;
      };

      byTestId(root, 'option-chip-remove')[0].click();
      await settle(element, options);
      expect(element.form.definition!.options!.map(o => o.name)).to.deep.equal(['size']);
      expect(dialog.open, 'removing needs no dialog').to.be.false;

      const add = () => byTestId(root, 'add-option-chip')[0] as HTMLButtonElement;
      add().click();
      await settle(element, options);
      expect(dialog.open).to.be.true;
      expect(element.form.definition!.options, 'added on Create').to.have.length(1);
      expect(working(options)).to.have.length(2);
      expect(byTestId(root, 'option-editor'), 'its editor open').to.have.length(1);

      element.edit({
        definition: {
          ...element.form.definition,
          options: [
            ...element.form.definition!.options!.slice(0, 1),
            { name: 'fit', values: [{ value: 'Slim' }] },
            { name: 'cut', values: [{ value: 'Crew' }] },
          ],
        },
      });
      await settle(element, options);
      expect(add().disabled, 'at the limit').to.be.true;
    });

    it('edits the name and label as rows of a summary list, where Enter saves', async () => {
      const { element } = await load(1);
      const options = (await control(element, 'foxy-internal-admin-product-form-options-control'))!;
      void options.openEditor(1, opener());
      await settle(element, options);

      const list = byTestId(options.renderRoot, 'option-fields')[0] as HTMLElement & {
        label: string;
      };
      expect(list.localName).to.equal('foxy-internal-summary-control');
      expect(list.label).to.equal('');
      // "Name" is the display name, then the parameter name made from it.
      const label = textRow(options, 'option-label');
      const name = textRow(options, 'option-name');
      expect(label.row.compareDocumentPosition(name.row) & Node.DOCUMENT_POSITION_FOLLOWING).to.be
        .ok;
      for (const { row } of [name, label]) {
        expect(row.localName).to.equal('foxy-internal-text-control');
        expect(row).to.have.attribute('layout', 'summary-item');
        expect(list.contains(row)).to.be.true;
        expect((row as unknown as { helperText: string }).helperText, 'no description').to.equal(
          ''
        );
      }
      expect(label.value()).to.equal('Size');

      await label.type(element, 'Sizes ');
      expect(element.form.definition!.options![1].label, 'not yet').to.equal('Size');
      const input = label.row.renderRoot.querySelector('input')!;
      const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true });
      input.dispatchEvent(enter);
      await settle(element, options);
      expect(element.in('busy'), 'no product save').to.be.false;
      expect(element.form.definition!.options![1].label, 'saved, trimmed').to.equal('Sizes');
    });

    it("leaves an IME's Enter and a button's Enter alone in a summary list", async () => {
      const { element } = await load(1);
      const options = (await control(element, 'foxy-internal-admin-product-form-options-control'))!;
      void options.openEditor(1, opener());
      await settle(element, options);
      const label = textRow(options, 'option-label');
      await label.type(element, 'サイズ');
      const input = label.row.renderRoot.querySelector('input')!;
      const init = { key: 'Enter', bubbles: true, composed: true, cancelable: true };

      const submit = element.submit.bind(element);
      let submits = 0;
      element.submit = (...args) => {
        submits++;
        submit(...args);
      };
      input.dispatchEvent(new KeyboardEvent('keydown', { ...init, isComposing: true }));
      expect(submits, 'no product save').to.equal(0);
      await settle(element, options);
      expect(element.form.definition!.options![1].label, 'while composing').to.equal('Size');

      const clear = input.parentElement!.querySelector('button')!;
      const enter = new KeyboardEvent('keydown', init);
      clear.dispatchEvent(enter);
      await settle(element, options);
      expect(enter.defaultPrevented, 'the button takes it').to.be.false;
      expect(element.form.definition!.options![1].label, 'on the clear button').to.equal('Size');
    });

    it("makes a new option's parameter name from its name, unless one is typed", async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      const options = (await control(element, 'foxy-internal-admin-product-form-options-control'))!;
      const create = async (label: string, name?: string) => {
        void options.addOption(opener());
        await settle(element, options);
        await textRow(options, 'option-label').type(element, label);
        if (name) await textRow(options, 'option-name').type(element, name);
        await createValue(element, options, 'M');
      };

      await create('Gift Size');
      const name = textRow(options, 'option-name');
      expect(name.value(), 'nothing typed').to.equal('');
      expect((name.row as unknown as { placeholder: string }).placeholder).to.equal('gift_size');
      await saveOption(element, options);
      expect(element.form.definition!.options![0]).to.deep.include({
        name: 'gift_size',
        label: 'Gift Size',
      });

      await create('Fabric', 'cloth');
      await saveOption(element, options);
      expect(element.form.definition!.options![1]).to.deep.include({
        name: 'cloth',
        label: 'Fabric',
      });
    });

    it('lists values as rows that open their own dialog, focused on a new one', async () => {
      const { element } = await load(1);
      const options = (await control(element, 'foxy-internal-admin-product-form-options-control'))!;
      void options.openEditor(1, opener());
      await settle(element, options);

      const list = byTestId(editorRoot(options), 'option-values')[0];
      expect(list.localName).to.equal('foxy-internal-summary-control');
      const rows = byTestId(list, 'option-value');
      expect(rows.map(row => row.textContent!.replace(/\s+/g, ' ').trim())).to.deep.equal([
        'S',
        'M',
        'L',
        '2XL amounts_price · amounts_weight',
      ]);
      expect(byTestId(list, 'value-value'), 'no fields in the list').to.be.empty;

      // As with images, Remove sits behind each row in swipe actions.
      const swipes = byTestId(list, 'option-value-swipe');
      expect(swipes.map(swipe => swipe.localName)).to.deep.equal(
        Array(4).fill('foxy-swipe-actions')
      );
      const remove = byTestId(swipes[0], 'option-value-remove')[0];
      expect(remove).to.have.attribute('slot', 'action');
      expect(remove).to.include.text('remove');
      remove.click();
      await settle(element, options);
      expect(
        working(options)![1].values.map(v => v.value),
        'in the dialog only'
      ).to.deep.equal(['M', 'L', '2XL']);
      expect(element.form.definition!.options![1].values).to.have.length(4);
      expect(byTestId(editorRoot(options), 'removed-value')[0]).to.include.text('S');
      byTestId(editorRoot(options), 'undo-value')[0].click();
      await settle(element, options);

      const dialog = options.renderRoot.querySelector(
        '[data-testid="option-value-dialog"]'
      ) as Control & {
        open: boolean;
        header: string;
      };
      await openValue(element, options, 1);
      expect(dialog.open).to.be.true;
      expect((dialog as unknown as { wide: boolean }).wide, 'of regular width').to.be.false;
      expect(dialog.header).to.equal('value_header');
      expect(dialog).to.have.attribute('save-key', 'save');
      expect(textRow(options, 'value-value').value()).to.equal('M');
      await (dialog as unknown as { hide: (c: boolean) => Promise<void> }).hide(true);
      await settle(element, options);

      // The field takes focus once the dialog has shown, which waits for its transition, or
      // for a fallback of 2s when the page draws no frames.
      const shown = new Promise(resolve =>
        dialog.addEventListener('show', resolve, { once: true })
      );
      byTestId(list, 'add-option-value')[0].click();
      await settle(element, options);
      expect(dialog.header).to.equal('new_value');
      expect(dialog).to.have.attribute('save-key', 'create');
      await shown;
      await waitUntil(
        () => valueRoot(options).activeElement?.getAttribute('data-testid') === 'value-value',
        'the new value takes focus',
        { timeout: 5000 }
      );
    });

    it("shows a value's hex color as its swatch, and nothing for any other text", async () => {
      const { element } = await load(1);
      const colour = element.form.definition!.options![0];
      element.edit({
        definition: {
          ...element.form.definition,
          options: [
            {
              ...colour,
              values: [
                { value: 'Blue', color: '#2f5d9e' },
                { value: 'Red', color: '#b32' },
                { value: 'Natural', color: 'red; background-image: url(https://example.com/x)' },
              ],
            },
            ...element.form.definition!.options!.slice(1),
          ],
        },
      });
      const options = (await control(element, 'foxy-internal-admin-product-form-options-control'))!;
      void options.openEditor(0, opener());
      await settle(element, options);

      const swatches = byTestId(editorRoot(options), 'option-value').map(row =>
        row.querySelector<HTMLElement>('.pd-swatch-color')
      );
      expect(swatches[0]?.style.background).to.include('rgb(47, 93, 158)');
      expect(swatches[1]?.style.background).to.include('rgb(187, 51, 34)');
      expect(swatches[2], 'not a color').to.be.null;
    });

    it("keeps a value's edits in its dialog until Save, and Enter saves", async () => {
      const { element } = await load(1);
      const options = (await control(element, 'foxy-internal-admin-product-form-options-control'))!;
      void options.openEditor(1, opener());
      await settle(element, options);

      await openValue(element, options, 1);
      const label = textRow(options, 'value-label');
      await label.type(element, 'Medium ');
      expect(working(options)![1].values[1].label, 'not yet').to.be.undefined;
      (valueRoot(options).querySelector('#close-button') as HTMLElement).click();
      await settle(element, options);
      expect(working(options)![1].values[1].label, 'cancelled').to.be.undefined;

      await openValue(element, options, 1);
      await textRow(options, 'value-label').type(element, 'Medium ');
      const input = textRow(options, 'value-label').row.renderRoot.querySelector('input')!;
      input.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true })
      );
      await settle(element, options);
      expect(element.in('busy'), 'no product save').to.be.false;
      expect(working(options)![1].values[1].label, 'saved, trimmed').to.equal('Medium');
      expect(element.form.definition!.options![1].values[1].label, 'the option waits').to.be
        .undefined;
    });

    it('says by the button that an option has a mistake, shown in its row in the dialog', async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      element.edit({
        sku: 'TEE',
        definition: {
          name: 'Tee',
          options: [
            { name: 'size', values: [{ value: 'M' }] },
            { name: 'quantity', label: 'Quantity', values: [{ value: 'M' }] },
          ],
        },
      });
      const options = (await control(element, 'foxy-internal-admin-product-form-options-control'))!;
      await settle(element, options);
      const section = element.renderRoot.querySelector('[data-testid="section-variants"]')!;
      expect(section.contains(options)).to.be.true;
      expect(byTestId(options.renderRoot, 'options-need-fixing')).to.have.length(1);

      const chips = byTestId(options.renderRoot, 'option-chip');
      expect(getComputedStyle(chips[0]).borderTopWidth, 'a thin border').to.equal('1px');
      expect(chips[0]).to.not.have.class('pd-option-chip-invalid');
      expect(chips[1]).to.have.class('pd-option-chip-invalid');
      expect(chips[1].getAttribute('title')).to.include('v8n_name_reserved');

      byTestId(options.renderRoot, 'option-chip-open')[1].click();
      await settle(element, options);
      const dialog = byTestId(options.renderRoot, 'option-dialog')[0] as HTMLElement & {
        open: boolean;
      };
      await waitUntil(() => dialog.open, '', { timeout: 5000 });
      expect(textRow(options, 'option-name').value()).to.equal('quantity');
    });

    it('drops a removed option from the chips, with nothing else left in its place', async () => {
      const { element, options } = await withSwatches();
      const dialog = byTestId(options.renderRoot, 'option-dialog')[0] as HTMLElement & {
        hide: (cancelled?: boolean) => Promise<void>;
      };
      await dialog.hide(true);
      byTestId(options.renderRoot, 'option-chip-remove')[0].click();
      await settle(element, options);
      expect(element.form.definition!.options).to.be.undefined;
      expect(byTestId(options.renderRoot, 'option-chip')).to.be.empty;
      expect(byTestId(options.renderRoot, 'removed-option')).to.be.empty;
    });

    it('adds an option from the button with none yet, in a New option dialog with Create', async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      const options = (await control(element, 'foxy-internal-admin-product-form-options-control'))!;
      await settle(element, options);
      const button = byTestId(options.renderRoot, 'add-options')[0];
      expect(button).to.include.text('add_options');
      expect(byTestId(button, 'add-options-icon'), 'a + after the words').to.have.length(1);
      expect(byTestId(options.renderRoot, 'option-chip'), 'no chips yet').to.be.empty;
      expect(byTestId(options.renderRoot, 'sku-pattern'), 'no SKU pattern yet').to.be.empty;

      button.click();
      await settle(element, options);
      const dialog = byTestId(options.renderRoot, 'option-dialog')[0] as HTMLElement & {
        open: boolean;
        header: string;
        hide: (cancelled?: boolean) => Promise<void>;
      };
      expect(dialog.open).to.be.true;
      expect(dialog.header).to.equal('new_option');
      expect(dialog).to.have.attribute('save-key', 'create');
      expect(element.form.definition?.options, 'nothing in the form yet').to.be.undefined;
      expect(byTestId(options.renderRoot, 'option-editor'), 'its editor open').to.have.length(1);
      expect(byTestId(options.renderRoot, 'remove-option'), 'nothing to remove yet').to.be.empty;

      // Cancel adds nothing.
      await dialog.hide(true);
      await settle(element, options);
      expect(element.form.definition?.options, 'left as it was added').to.be.undefined;
      expect(byTestId(options.renderRoot, 'option-chip')).to.have.length(0);
    });

    it("marks every missing option field once a save is tried, and a modifier's on Create", async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      // A saved product: a new one leaves its modifiers for after its first save.
      const product = await getTestData<Data>('https://demo.api/hapi/products/0', createRouter());
      element.data = { ...product, definition: { name: product.definition.name } } as Data;
      await element.requestUpdate();
      const options = (await control(element, 'foxy-internal-admin-product-form-options-control'))!;
      const modifiers = (await control(
        element,
        'foxy-internal-admin-product-form-modifiers-control'
      ))!;
      void options.addOption(opener());
      await settle(element, options);
      expect(textRow(options, 'option-label').invalid()).to.be.false;

      element.submit();
      await settle(element, options);
      expect(textRow(options, 'option-label').invalid()).to.be.true;
      expect(textRow(options, 'option-name').invalid(), 'not on the generated one').to.be.false;
      expect(byTestId(options.renderRoot, 'option-values-error')).to.have.length(1);
      await (
        options.renderRoot.querySelector('[data-testid="option-dialog"]') as Control & {
          hide: (cancelled: boolean) => Promise<void>;
        }
      ).hide(true);

      // A new modifier's dialog marks what is missing once Create is tried.
      byTestId(modifiers.renderRoot, 'add-modifier')[0].click();
      await settle(element, modifiers);
      expect(textRow(modifiers, 'modifier-label').invalid()).to.be.false;
      await saveModifier(element, modifiers);
      expect(textRow(modifiers, 'modifier-label').invalid()).to.be.true;
      expect(element.form.definition?.modifiers, 'not created').to.be.undefined;
    });

    it('leaves a new value unmarked until it is left, and creates it on Create', async () => {
      const { element, options } = await withSwatches();
      byTestId(editorRoot(options), 'add-option-value')[0].click();
      await settle(element, options);
      const value = textRow(options, 'value-value');
      expect(value.invalid()).to.be.false;

      value.row.dispatchEvent(new FocusEvent('focusout', { bubbles: true, composed: true }));
      await settle(element, options);
      expect(value.invalid()).to.be.true;
      expect(working(options)![0].values, 'not in the option yet').to.have.length(2);

      await value.type(element, 'Natural Sunburst');
      await saveValue(element, options);
      expect(working(options)![0].values.map(v => v.value)).to.deep.equal([
        'Swift Blue',
        'Hot Merlot',
        'Natural Sunburst',
      ]);
      expect(byTestId(editorRoot(options), 'option-value')).to.have.length(3);
    });

    async function withSwatches(uploadLink = true) {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      const product = await getTestData<Data>('https://demo.api/hapi/products/0', createRouter());
      // The mock product has an upload link.
      const linksWithoutUpload = { ...product._links };
      delete linksWithoutUpload['fx:create_upload_url'];
      const finish = {
        name: 'finish',
        label: 'Finish',
        values: [
          { value: 'Swift Blue', sku_code: 'SWB', color: '#1f7a8c' },
          { value: 'Hot Merlot', sku_code: 'HML', price_mod: '79.50' },
        ],
      };
      element.data = {
        ...product,
        definition: { ...product.definition, options: [finish] },
        _links: uploadLink
          ? {
              ...product._links,
              'fx:create_upload_url': {
                href: 'https://demo.api/s/admin/products/0/create_upload_url',
              },
            }
          : linksWithoutUpload,
      } as Data;
      await element.requestUpdate();
      const options = (await control(element, 'foxy-internal-admin-product-form-options-control'))!;
      void options.openEditor(0, opener());
      await settle(element, options);
      const values = () => valuesOf(options);
      return { element, options, values };
    }

    async function withPricedValue(
      definition: Record<string, unknown>,
      value: Record<string, unknown>
    ) {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      const product = await getTestData<Data>('https://demo.api/hapi/products/0', createRouter());
      element.data = {
        ...product,
        definition: {
          ...product.definition,
          ...definition,
          options: [{ name: 'finish', values: [value] }],
        },
      } as unknown as Data;
      await element.requestUpdate();
      const options = (await control(element, 'foxy-internal-admin-product-form-options-control'))!;
      void options.openEditor(0, opener());
      await settle(element, options);
      await openValue(element, options, 0);
      return { element, options };
    }

    it('adds a row per product currency under Price change', async () => {
      const { element, options } = await withPricedValue(
        { prices: { EUR: '10.00' } },
        { value: 'Hot Merlot' }
      );
      await textRow(options, 'value-price-mod-EUR').type(element, '1.80');
      await saveValue(element, options);
      expect(working(options)![0].values[0]).to.deep.equal({
        value: 'Hot Merlot',
        price_mods: { EUR: '1.80' },
      });
    });

    it('shows a wrong price change in a currency', async () => {
      const { element, options } = await withPricedValue(
        { prices: { EUR: '10.00' } },
        { value: 'Hot Merlot' }
      );
      const price = textRow(options, 'value-price-mod-EUR');
      await price.type(element, 'abc');
      expect(price.invalid()).to.be.true;
      expect(price.error()).to.include('v8n_amount_invalid');
    });

    it('keeps a saved price change for a currency without a product price', async () => {
      const { element, options } = await withPricedValue(
        { prices: { EUR: '10.00' } },
        { value: 'Hot Merlot', price_mods: { GBP: '1.50' } }
      );
      expect(textRow(options, 'value-price-mod-GBP').value()).to.equal('1.50');
      await textRow(options, 'value-price-mod-GBP').type(element, '');
      await saveValue(element, options);
      expect(working(options)![0].values[0]).to.deep.equal({ value: 'Hot Merlot' });
    });

    it('has no extra rows without currencies', async () => {
      const { options } = await withPricedValue({ prices: undefined }, { value: 'Hot Merlot' });
      expect(
        byTestId(valueRoot(options), 'value-amounts')[0].querySelectorAll(
          '[data-testid^="value-price-mod-"]'
        )
      ).to.be.empty;
    });

    it('lays a value out as a summary list of its fields, then its swatch, then Remove', async () => {
      const { element, options } = await withSwatches();
      await openValue(element, options, 1);
      const row = byTestId(valueRoot(options), 'value-editor')[0];

      // Summary lists of rows: the value's names, then its amounts, then its swatch.
      const rowsOf = (list: HTMLElement) =>
        Array.from(list.children).map(child => {
          const node = child.querySelector('[data-testid]') ?? child;
          return (node as HTMLElement).dataset.testid;
        });
      const list = (testid: string) => byTestId(row, testid)[0];
      for (const testid of ['value-fields', 'value-amounts', 'value-swatch']) {
        expect(list(testid).localName, testid).to.equal('foxy-internal-summary-control');
      }
      expect(rowsOf(list('value-fields'))).to.deep.equal([
        'value-value',
        'value-label',
        'value-sku-code',
      ]);
      expect(rowsOf(list('value-amounts')), 'untitled').to.deep.equal([
        'value-price-mod',
        'value-weight-mod',
      ]);
      expect((list('value-amounts') as HTMLElement & { label: string }).label).to.equal('');
      expect(textRow(options, 'value-price-mod').value()).to.equal('79.50');

      // The swatch: Color, then the image, two rows of one list under the "Swatch" title.
      expect(byTestId(row, 'value-swatch-title')[0]).to.include.text('swatch');
      const swatch = list('value-swatch');
      expect(rowsOf(swatch)).to.deep.equal(['value-color', 'value-image']);
      const color = byTestId(swatch, 'value-color')[0];
      expect(color.localName).to.equal('input');
      expect(color).to.have.attribute('type', 'color');

      // The image is added and shown as product images are, one at most, as a row.
      const image = byTestId(swatch, 'value-image')[0] as HTMLElement & {
        limit: number;
        queue: boolean;
      };
      expect(image.localName).to.equal('foxy-internal-admin-product-form-images-control');
      expect(image).to.have.attribute('layout', 'summary-item');
      expect(image.limit).to.equal(1);
      expect(image.queue).to.be.false;

      // Remove looks as the option dialog's does; nothing moves the value from here.
      const remove = byTestId(row, 'remove-value')[0];
      expect(remove).to.have.attribute('theme', 'error');
      expect(byTestId(row, 'value-actions')).to.be.empty;

      // Nothing in a row is wider than the row, so the list never scrolls sideways.
      const box = row.getBoundingClientRect();
      for (const node of Array.from(row.querySelectorAll('input:not(.sr-only), button, label'))) {
        expect(node.getBoundingClientRect().right).to.be.at.most(Math.ceil(box.right));
      }
    });

    it("shows what is wrong with a value's price, in its row and in its dialog", async () => {
      const { element, options, values } = await withSwatches();
      const [blue, merlot] = values();
      element.edit({
        definition: {
          ...element.form.definition,
          options: [{ name: 'finish', values: [blue, { ...merlot, price_mod: 'about 80' }] }],
        },
      });
      // The dialog edits a copy, so it opens again on the changed option.
      void options.openEditor(0, opener());
      await settle(element, options);
      const rows = byTestId(editorRoot(options), 'option-value');
      expect(byTestId(rows[1], 'option-value-error')[0]).to.include.text('v8n_amount_invalid');

      await openValue(element, options, 1);
      const price = textRow(options, 'value-price-mod');
      expect(price.invalid()).to.be.true;
      expect(price.error()).to.include('v8n_amount_invalid');
    });

    it("picks a value's swatch color in the browser's color input, and clears it", async () => {
      const { element, options, values } = await withSwatches();
      const input = () => byTestId(valueRoot(options), 'value-color')[0] as HTMLInputElement;
      const text = () => byTestId(valueRoot(options), 'value-color-text')[0].textContent!.trim();
      const clear = () => byTestId(valueRoot(options), 'value-color-clear')[0];
      const pick = async (color: string) => {
        input().value = color;
        input().dispatchEvent(new Event('input'));
        await settle(element, options);
      };

      await openValue(element, options, 1);
      expect(input().type).to.equal('color');
      expect(valueRoot(options).querySelector(`label[for="${input().id}"]`)).to.include.text(
        'color_label'
      );
      expect(text(), 'no color yet').to.equal('no_color');
      expect(clear()).to.have.attribute('hidden');

      await pick('#6b1f2e');
      expect(values()[1]).to.deep.equal({
        value: 'Hot Merlot',
        sku_code: 'HML',
        price_mod: '79.50',
        color: '#6b1f2e',
      });
      expect(text()).to.equal('#6b1f2e');
      await saveValue(element, options);

      await openValue(element, options, 0);
      expect(input().value).to.equal('#1f7a8c');
      expect(clear()).to.not.have.attribute('hidden');
      clear().click();
      await settle(element, options);
      expect(values()[0], 'no color leaves the field out').to.deep.equal({
        value: 'Swift Blue',
        sku_code: 'SWB',
      });
    });

    it('shows a short hex color in the color input as its long form', async () => {
      const { element, options, values } = await withSwatches();
      const [blue, merlot] = values();
      element.edit({
        definition: {
          ...element.form.definition,
          options: [{ name: 'finish', values: [{ ...blue, color: '#ABC' }, merlot] }],
        },
      });
      void options.openEditor(0, opener());
      await settle(element, options);
      await openValue(element, options, 0);
      const input = byTestId(valueRoot(options), 'value-color')[0] as HTMLInputElement;
      expect(input.value).to.equal('#aabbcc');
      expect(byTestId(valueRoot(options), 'value-color-text')[0]).to.include.text('#ABC');
    });

    /** The value dialog's swatch image control, and its add dialog opened. */
    async function openSwatchAdd(element: AdminProductForm, options: Control) {
      const images = byTestId(valueRoot(options), 'value-image')[0] as Control;
      await images.updateComplete;
      const dialog = images.renderRoot.querySelector(
        '[data-testid="images-add-dialog"]'
      ) as Control & {
        open: boolean;
      };
      const find = <T extends HTMLElement = HTMLElement>(testid: string) =>
        dialog.renderRoot?.querySelector<T>(`[data-testid="${testid}"]`) ?? null;
      images.renderRoot.querySelector<HTMLElement>('[data-testid="images-add"]')!.click();
      await waitUntil(() => dialog.open && !!find('images-url-input'), 'the add dialog opens');
      const typeUrl = async (value: string) => {
        const field = find('images-url-input') as Control;
        await field.updateComplete;
        const input = field.renderRoot.querySelector('input')!;
        input.value = value;
        input.dispatchEvent(new Event('input'));
        await settle(element, options);
      };
      return { images, dialog, find, typeUrl };
    }

    it("uploads a value's swatch image as product images upload, one at most", async () => {
      const { element, options, values } = await withSwatches();
      const imageUrl = 'https://images.example.test/01K2TQ9W3E.png';
      const uploaded: File[] = [];
      element.uploadImage = async (file: File) => {
        uploaded.push(file);
        return imageUrl;
      };

      await openValue(element, options, 0);
      const { images, find } = await openSwatchAdd(element, options);
      const input = find<HTMLInputElement>('add-images-input')!;
      expect(input.type).to.equal('file');
      expect(input.multiple, 'one swatch image').to.be.false;
      const picked = new DataTransfer();
      picked.items.add(new File(['png'], 'swift-blue.png', { type: 'image/png' }));
      picked.items.add(new File(['png'], 'second.png', { type: 'image/png' }));
      input.files = picked.files;
      input.dispatchEvent(new Event('change'));
      await waitUntil(() => !!values()[0].image);

      expect(
        uploaded.map(file => file.name),
        'only as many as it takes'
      ).to.deep.equal(['swift-blue.png']);
      expect(values()[0].image!.src).to.equal(imageUrl);
      expect(element.form.definition!.images ?? [], 'not a product image').to.not.deep.include({
        src: imageUrl,
      });
      await settle(element, options);
      expect(images.renderRoot.querySelector('[data-testid="images-add"]'), 'full').to.not.exist;

      // Delete behind the image's row clears the swatch image.
      images.renderRoot.querySelector<HTMLElement>('[data-testid="image-remove"]')!.click();
      await settle(element, options);
      expect(values()[0].image).to.be.undefined;
    });

    it("says so when a value's image fails to upload, and keeps the value as it was", async () => {
      const { element, options, values } = await withSwatches();
      element.uploadImage = async () => {
        throw new Error('Image upload failed with 403.');
      };

      await openValue(element, options, 1);
      const { images, find } = await openSwatchAdd(element, options);
      const input = find<HTMLInputElement>('add-images-input')!;
      const picked = new DataTransfer();
      picked.items.add(new File(['gif'], 'hot-merlot.gif', { type: 'image/gif' }));
      input.files = picked.files;
      input.dispatchEvent(new Event('change'));

      await waitUntil(() => (images.renderRoot.textContent ?? '').includes('error_upload'));
      expect(values()[1].image).to.be.undefined;
    });

    it("gives a value's swatch an image by URL, as product images take one", async () => {
      const { element, options, values } = await withSwatches(false);
      await openValue(element, options, 1);
      const { dialog, find, typeUrl } = await openSwatchAdd(element, options);

      await typeUrl('http://cdn.example.test/merlot.png');
      find('images-url-add')!.click();
      await settle(element, options);
      expect(find('images-url-error')).to.include.text('url_invalid');
      expect(values()[1].image).to.be.undefined;

      await typeUrl('https://cdn.example.test/swatches/hot-merlot.png');
      find('images-url-add')!.click();
      await settle(element, options);
      expect(values()[1].image!.src).to.equal('https://cdn.example.test/swatches/hot-merlot.png');
      expect(dialog.open).to.be.false;

      // Cancel drops it with the rest of the value's edits.
      (valueRoot(options).querySelector('#close-button') as HTMLElement).click();
      await settle(element, options);
      expect(working(options)![0].values[1].image).to.be.undefined;
    });

    it('offers no swatch image upload until the product can take one', async () => {
      const { element, options } = await withSwatches(false);
      await openValue(element, options, 0);
      const { find } = await openSwatchAdd(element, options);
      expect(find('add-images-input')).to.not.exist;
      expect(find('save-first')).to.exist;
    });

    it('refuses a reserved option name before it reaches the API', async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      element.edit({
        sku: 'TEE-ORG',
        definition: { name: 'Tee', options: [{ name: 'quantity', values: [{ value: 'M' }] }] },
      });
      expect(element.errors).to.include('options:v8n_invalid');

      const options = (await control(element, 'foxy-internal-admin-product-form-options-control'))!;
      void options.openEditor(0, opener());
      await settle(element, options);
      const name = textRow(options, 'option-name');
      expect(name.invalid()).to.be.true;
      expect(name.error()).to.equal('v8n_name_reserved');

      element.edit({
        definition: { name: 'Tee', options: [{ name: 'size', values: [{ value: 'M' }] }] },
      });
      expect(element.errors).to.not.include('options:v8n_invalid');
    });

    it("picks a variant's value for each of its parent's options", async () => {
      const { element } = await load(2);
      // An untitled group between the prices and Images.
      const group = element.renderRoot.querySelector(
        '[data-testid="option-values"]'
      ) as HTMLElement & { label: string; helperText: string };
      expect(group.label).to.equal('');
      expect(group.helperText).to.equal('');
      expect(group.previousElementSibling).to.have.attribute('data-testid', 'prices');
      expect(group.nextElementSibling).to.have.attribute('infer', 'images');
      const selects = Array.from(
        element.renderRoot.querySelectorAll(
          'foxy-internal-summary-control[infer="option-values"] foxy-internal-select-control'
        )
      ) as (HTMLElement & {
        label: string;
        options: { rawLabel: string; value: string }[];
        getValue: () => string | undefined;
        setValue: (v: string) => void;
      })[];

      expect(selects.map(s => s.label)).to.deep.equal(['Colour', 'Size']);
      expect(selects[0].options.map(o => o.rawLabel)).to.deep.equal([
        'Blue',
        'Red',
        'Natural (undyed)',
      ]);
      expect(selects.map(s => s.getValue())).to.deep.equal(['Blue', 'S']);

      selects[1].setValue('2XL');
      expect(element.form.option_values).to.deep.equal({ color: 'Blue', size: '2XL' });

      element.edit({ option_values: { color: 'blue' } });
      expect(selects[0].getValue(), 'matched case-insensitively').to.equal('Blue');
      expect(element.errors).to.include('option-values:size:v8n_required');
      expect(element.errors).to.not.include('option-values:color:v8n_required');
    });

    it('asks a new variant for option values when given its parent', async () => {
      const parent = await getTestData<Data>('https://demo.api/hapi/products/1', createRouter());
      const element = await fixture<AdminProductForm>(html`
        <foxy-admin-product-form .parentProduct=${parent}></foxy-admin-product-form>
      `);
      element.edit({ sku: 'TSHIRT-NAT-M' });
      await element.requestUpdate();
      expect(
        element.renderRoot.querySelectorAll(
          'foxy-internal-summary-control[infer="option-values"] foxy-internal-select-control'
        )
      ).to.have.length(2);
      expect(element.renderRoot.querySelector('foxy-internal-admin-product-form-options-control'))
        .to.not.exist;
      expect(element.errors).to.include('option-values:color:v8n_required');
    });

    it('resets everything a variant changes from its parent from the header, keeping its own additions', async () => {
      const { element } = await load(2);
      const button = () =>
        element.renderRoot.querySelector<HTMLElement>('[data-testid="reset-overrides"]');
      const parent = element.parentProduct!;
      const inherited = (parent.compiled_definition ?? parent.definition) as Record<
        string,
        unknown
      >;
      const inheritedModifier = (inherited.modifiers as { name: string }[])[0].name;

      // Change what the parent has, and add what it doesn't.
      const ownAddition = { name: 'monogram', label: 'Monogram', type: 'text' };
      element.edit({
        definition: {
          ...element.form.definition,
          name: 'Blue tee, small',
          price: 9.5,
          images: [{ src: 'https://images.example.test/blue.jpg', alt: 'Blue' }],
          mpn: 'TEE-BLUE-S',
          modifiers: [{ name: inheritedModifier, remove: true }, ownAddition],
        } as Data['definition'],
      });
      await element.requestUpdate();
      expect(button()).to.include.text('header.reset_parent');
      expect(button()).to.have.attribute('theme', 'tertiary-inline');

      button()!.click();
      await element.requestUpdate();
      const definition = element.form.definition as Record<string, unknown>;
      expect(definition).to.not.have.property('name');
      expect(definition).to.not.have.property('price');
      expect(definition).to.not.have.property('images');
      expect(definition.modifiers, 'its own modifier stays').to.deep.equal([ownAddition]);
      if (inherited.mpn === undefined) expect(definition.mpn).to.equal('TEE-BLUE-S');
      expect(button(), 'nothing left to reset').to.not.exist;

      element.readonly = true;
      element.undo();
      await element.requestUpdate();
      expect(button(), 'not on a read-only form').to.not.exist;
    });

    it('puts slotted header actions on the reset line, and the line only when there are any', async () => {
      const { element } = await load(2);
      const line = () =>
        element.renderRoot.querySelector('h2 slot[name="header:actions:after"]')?.parentElement;
      expect(line(), 'nothing slotted').to.not.exist;

      const action = document.createElement('button');
      action.slot = 'header:actions:after';
      element.append(action);
      await waitUntil(() => !!line(), undefined, { timeout: 5000 });

      element.edit({
        definition: { ...element.form.definition, price: 9.5 } as Data['definition'],
      });
      await element.requestUpdate();
      const reset = element.renderRoot.querySelector('[data-testid="reset-overrides"]');
      expect(reset?.parentElement).to.equal(line());

      action.remove();
      await waitUntil(() => !line(), undefined, { timeout: 5000 });
    });

    it('lists inherited modifiers as its own, and removes or changes one here by name', async () => {
      const { element } = await load(2);
      const modifiers = (await control(
        element,
        'foxy-internal-admin-product-form-modifiers-control'
      ))!;
      await settle(element, modifiers);
      const root = modifiers.renderRoot;
      const own = () => element.form.definition?.modifiers ?? [];

      const list = byTestId(root, 'modifiers')[0];
      expect(list.localName).to.equal('foxy-internal-summary-control');
      const inherited = byTestId(root, 'modifier-inherited');
      expect(inherited.map(row => row.dataset.name)).to.deep.equal(['gift_wrap']);
      expect(byTestId(root, 'modifier').map(row => row.dataset.name)).to.deep.equal(['engraving']);
      // Alike: no switch, no badge saying where it comes from, and Remove behind the row.
      expect(inherited[0].querySelector('[role="switch"]')).to.not.exist;
      expect(byTestId(root, 'modifier-source')).to.be.empty;
      expect(inherited[0].parentElement!.localName).to.equal('foxy-swipe-actions');

      const engraving = {
        name: 'engraving',
        label: 'Engraving',
        type: 'text',
        max_length: 20,
        price_mod: '6.00',
      };
      byTestId(inherited[0].parentElement!, 'modifier-remove')[0].click();
      expect(own()).to.deep.equal([engraving, { name: 'gift_wrap', remove: true }]);
      await settle(element, modifiers);
      expect(byTestId(root, 'modifier-inherited'), 'gone, as a removed own one is').to.be.empty;
      expect(byTestId(root, 'stale')).to.be.empty;
      element.undo();
      await settle(element, modifiers);
      expect(own()).to.have.length(1);

      // Its row opens a copy; Save without a change writes nothing, so it keeps following.
      const dialog = root.querySelector('[data-testid="modifier-dialog"]') as Control & {
        open: boolean;
        header: string;
      };
      const openInherited = async () => {
        byTestId(byTestId(root, 'modifier-inherited')[0], 'modifier-open')[0].click();
        await settle(element, modifiers);
      };
      await openInherited();
      expect(dialog.open).to.be.true;
      expect(dialog.header).to.equal('modifier_header');
      const name = textRow(modifiers, 'modifier-name');
      await (name.row as unknown as Control).updateComplete;
      expect(name.row.renderRoot.querySelector('input')!.disabled, 'keeps its name').to.be.true;
      await saveModifier(element, modifiers);
      expect(own(), 'nothing changed').to.have.length(1);

      await openInherited();
      await textRow(modifiers, 'modifier-label').type(element, 'Gift wrapping');
      expect(own(), 'not before Save').to.have.length(1);
      await saveModifier(element, modifiers);
      expect(own()[1]).to.deep.include({ name: 'gift_wrap', label: 'Gift wrapping' });
      expect(byTestId(root, 'modifier-override').map(row => row.dataset.name)).to.deep.equal([
        'gift_wrap',
      ]);

      // Remove in its dialog takes it off this product, changed or not.
      byTestId(byTestId(root, 'modifier-override')[0], 'modifier-open')[0].click();
      await settle(element, modifiers);
      const remove = byTestId(modifierRoot(modifiers), 'remove-modifier')[0];
      expect(remove).to.have.attribute('theme', 'error');
      remove.click();
      await settle(element, modifiers);
      expect(dialog.open).to.be.false;
      expect(own()).to.deep.equal([engraving, { name: 'gift_wrap', remove: true }]);
      expect(byTestId(root, 'modifier-override')).to.be.empty;

      // And so does an inherited one's, unchanged.
      element.undo();
      await settle(element, modifiers);
      await openInherited();
      byTestId(modifierRoot(modifiers), 'remove-modifier')[0].click();
      await settle(element, modifiers);
      expect(own()).to.deep.equal([engraving, { name: 'gift_wrap', remove: true }]);
    });

    it('keeps following an inherited modifier whose amounts are numbers, saved unchanged', async () => {
      const router = createRouter();
      const parent = await getTestData<Data>('https://demo.api/hapi/products/1', router);
      // The API takes an amount as a number as well as a decimal string.
      const note = {
        name: 'gift_note',
        label: 'Gift note',
        type: 'text',
        max_length: 120,
        price_mod: 1.5,
        price_mods: { EUR: 1.35 },
      };
      const wrap = {
        name: 'wrap_style',
        label: 'Wrap style',
        type: 'select',
        values: [{ value: 'Kraft' }, { value: 'Linen', price_mod: 4.5, price_mods: { EUR: 4.2 } }],
      };
      const definition = {
        ...parent.definition,
        modifiers: [...parent.definition.modifiers!, note, wrap],
      };
      const request = new Request('https://demo.api/hapi/products/1', {
        method: 'PATCH',
        body: JSON.stringify({ definition }),
      });
      await (router.handleRequest(request) as { handlerPromise: Promise<Response> }).handlerPromise;
      const element = await fixture<AdminProductForm>(html`
        <foxy-admin-product-form
          href="https://demo.api/hapi/products/2"
          parent="https://demo.api/hapi/stores/0/products"
          @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
        >
        </foxy-admin-product-form>
      `);
      await waitUntil(() => element.in({ idle: 'snapshot' }), '', { timeout: 5000 });
      await element.requestUpdate();
      const modifiers = (await control(
        element,
        'foxy-internal-admin-product-form-modifiers-control'
      ))!;
      await settle(element, modifiers);

      const open = async (name: string) => {
        const row = byTestId(modifiers.renderRoot, 'modifier-inherited').find(
          inherited => inherited.dataset.name === name
        )!;
        byTestId(row, 'modifier-open')[0].click();
        await settle(element, modifiers);
      };
      const own = () => (element.form.definition?.modifiers ?? []).map(modifier => modifier.name);
      await open('gift_note');
      await saveModifier(element, modifiers);
      expect(own()).to.deep.equal(['engraving']);

      // A value saved in its own dialog unchanged changes nothing either.
      await open('wrap_style');
      byTestId(modifierRoot(modifiers), 'modifier-value-open')[1].click();
      await settle(element, modifiers);
      await saveModifier(element, modifiers, 'modifier-value-dialog');
      await saveModifier(element, modifiers);
      expect(own()).to.deep.equal(['engraving']);
    });

    it('adds a modifier of its own in a dialog, as a list or text, and reorders its own', async () => {
      const { element } = await load(0);
      const modifiers = (await control(
        element,
        'foxy-internal-admin-product-form-modifiers-control'
      ))!;
      await settle(element, modifiers);
      const root = modifiers.renderRoot;
      const names = () => (element.form.definition?.modifiers ?? []).map(m => m.name);
      expect(byTestId(root, 'modifier-inherited')).to.have.length(0);
      expect(names()).to.deep.equal(['engraving', 'recipient', 'delivery']);

      const dialog = root.querySelector('[data-testid="modifier-dialog"]') as Control & {
        open: boolean;
        header: string;
      };
      byTestId(root, 'add-modifier')[0].click();
      await settle(element, modifiers);
      expect(dialog.header).to.equal('new_modifier');
      expect(dialog).to.have.attribute('save-key', 'create');
      await textRow(modifiers, 'modifier-label').type(element, 'Gift Wrap');
      expect(
        (textRow(modifiers, 'modifier-name').row as unknown as { placeholder: string }).placeholder
      ).to.equal('gift_wrap');

      // A choice from a list asks for values; Create waits for one.
      const type = byTestId(modifierRoot(modifiers), 'modifier-type')[0] as Control;
      await type.updateComplete;
      const select = type.renderRoot.querySelector('select')!;
      select.value = 'select';
      select.dispatchEvent(new Event('change'));
      await settle(element, modifiers);
      await saveModifier(element, modifiers);
      expect(dialog.open, 'no values yet').to.be.true;
      expect(byTestId(modifierRoot(modifiers), 'modifier-values-error')).to.have.length(1);

      byTestId(modifierRoot(modifiers), 'add-modifier-value')[0].click();
      await settle(element, modifiers);
      await textRow(modifiers, 'value-value').type(element, 'Yes');
      await saveModifier(element, modifiers, 'modifier-value-dialog');
      await saveModifier(element, modifiers);
      expect(dialog.open).to.be.false;
      expect(element.form.definition?.modifiers?.[3]).to.deep.equal({
        name: 'gift_wrap',
        label: 'Gift Wrap',
        type: 'select',
        values: [{ value: 'Yes' }],
      });

      // Own modifiers reorder as images do, from the list's title line.
      expect(byTestId(root, 'modifiers-title')[0]).to.include.text('title');
      expect(byTestId(root, 'modifiers-description')[0]).to.include.text('description');
      const toggle = byTestId(root, 'modifiers-edit-toggle')[0];
      expect(toggle.parentElement!.contains(byTestId(root, 'modifiers-title')[0])).to.be.true;
      toggle.click();
      await settle(element, modifiers);
      const sortable = byTestId(root, 'modifier');
      expect(sortable.every(row => row.getAttribute('draggable') === 'true')).to.be.true;
      sortable[3].focus();
      sortable[3].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
      await settle(element, modifiers);
      expect(names()).to.deep.equal(['engraving', 'recipient', 'gift_wrap', 'delivery']);
    });

    it("edits a choice's values in their own dialog, as rows of summary lists", async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      // A saved product: a new one leaves its modifiers for after its first save.
      const product = await getTestData<Data>('https://demo.api/hapi/products/0', createRouter());
      element.data = { ...product, definition: { name: product.definition.name } } as Data;
      await element.requestUpdate();
      element.edit({
        sku: 'REVSTAR-01',
        definition: {
          name: 'Yamaha Revstar',
          modifiers: [
            {
              name: 'tailpiece',
              type: 'select',
              values: [
                { value: 'Stop tailpiece' },
                { value: 'Bigsby tremolo', price_mod: '189.95', category_code: 'HARDWARE' },
              ],
            },
          ],
        },
      });
      const modifiers = (await control(
        element,
        'foxy-internal-admin-product-form-modifiers-control'
      ))!;
      await settle(element, modifiers);
      const root = modifiers.renderRoot;
      byTestId(root, 'modifier-open')[0].click();
      await settle(element, modifiers);

      const window = modifierRoot(modifiers);
      const rows = byTestId(window, 'modifier-value');
      expect(rows).to.have.length(2);
      expect(byTestId(rows[1], 'modifier-value-details')[0].textContent!.trim()).to.equal(
        'amounts_price · details_category'
      );
      expect(byTestId(window, 'modifier-value-swipe')).to.have.length(2);

      byTestId(rows[1], 'modifier-value-open')[0].click();
      await settle(element, modifiers);
      const valueWindow = modifierRoot(modifiers, 'modifier-value-dialog');
      for (const testid of [
        'modifier-value-fields',
        'modifier-value-amounts',
        'modifier-value-category',
      ]) {
        expect(byTestId(valueWindow, testid)[0].localName, testid).to.equal(
          'foxy-internal-summary-control'
        );
      }
      expect(textRow(modifiers, 'value-category-code').value()).to.equal('HARDWARE');
      await textRow(modifiers, 'weight-mod').type(element, '0.45');
      await saveModifier(element, modifiers, 'modifier-value-dialog');
      const tailpiece = element.form.definition?.modifiers?.[0] as {
        values: { weight_mod?: number }[];
      };
      expect(tailpiece.values[1].weight_mod, 'the modifier waits for its Save').to.be.undefined;
      await saveModifier(element, modifiers);
      expect(element.form.definition?.modifiers?.[0]).to.deep.equal({
        name: 'tailpiece',
        type: 'select',
        values: [
          { value: 'Stop tailpiece' },
          {
            value: 'Bigsby tremolo',
            price_mod: '189.95',
            category_code: 'HARDWARE',
            weight_mod: 0.45,
          },
        ],
      });
    });

    it('adds rows for modifiers', async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      const product = await getTestData<Data>('https://demo.api/hapi/products/0', createRouter());
      element.data = { ...product, definition: { name: product.definition.name } } as Data;
      await element.requestUpdate();
      element.edit({
        definition: {
          name: 'Yamaha Revstar',
          prices: { EUR: '10.00' },
          modifiers: [
            { name: 'note', type: 'text' },
            { name: 'tailpiece', type: 'select', values: [{ value: 'Bigsby tremolo' }] },
          ],
        },
      });
      const modifiers = (await control(
        element,
        'foxy-internal-admin-product-form-modifiers-control'
      ))!;
      await settle(element, modifiers);
      const open = byTestId(modifiers.renderRoot, 'modifier-open');

      open[0].click();
      await settle(element, modifiers);
      await textRow(modifiers, 'modifier-price-mod-EUR').type(element, '0.50');
      await saveModifier(element, modifiers);
      expect((element.form.definition?.modifiers?.[0] as any).price_mods).to.deep.equal({
        EUR: '0.50',
      });

      byTestId(modifiers.renderRoot, 'modifier-open')[1].click();
      await settle(element, modifiers);
      byTestId(
        byTestId(modifierRoot(modifiers), 'modifier-value')[0],
        'modifier-value-open'
      )[0].click();
      await settle(element, modifiers);
      await textRow(modifiers, 'modifier-value-price-mod-EUR').type(element, '2.00');
      await saveModifier(element, modifiers, 'modifier-value-dialog');
      await saveModifier(element, modifiers);
      expect((element.form.definition?.modifiers?.[1] as any).values[0].price_mods).to.deep.equal({
        EUR: '2.00',
      });
    });

    it('binds a hidden switch, left off templates', async () => {
      const { element } = await load(3);
      const hidden = element.renderRoot.querySelector(
        'foxy-internal-switch-control[infer="hidden"]'
      ) as HTMLElement & { getValue: () => unknown };
      expect(hidden.getValue()).to.be.true;
      expect(element.hiddenSelector.matches('general:hidden', true)).to.be.false;
      expect((hidden as unknown as { helperText: string }).helperText).to.equal('helper_text');
      const template = (await load(4)).element;
      expect(template.hiddenSelector.matches('general:hidden', true)).to.be.true;
      expect(template.renderRoot.querySelector('foxy-internal-switch-control[infer="hidden"]')).to
        .not.exist;
    });

    it('tracks stock behind a switch, and shows the count and low-stock alert only while on', async () => {
      const { element } = await load(2);
      element.edit({ stock_level: 7 });
      await element.requestUpdate();

      const stock = () => element.renderRoot.querySelector('[data-testid="stock"]')!;
      const alertGroup = () => element.renderRoot.querySelector('[data-testid="low-stock-alert"]');
      const alert = () => alertGroup()?.querySelector('[infer="low-stock-alert"]') ?? null;
      const fields = () => Array.from(stock().children).map(child => child.getAttribute('infer'));
      const toggle = () =>
        stock().querySelector(
          'foxy-internal-switch-control[infer="track-stock"]'
        ) as HTMLElement & {
          getValue: () => boolean;
          setValue: (on: boolean) => void;
        };

      // Tracking and the count; then the low-stock alert in an untitled group of its own.
      expect(fields(), 'the switch first').to.deep.equal(['track-stock', 'stock-level']);
      const group = alertGroup() as HTMLElement & { label: string; helperText: string };
      expect(group.localName).to.equal('foxy-internal-summary-control');
      expect(group.label).to.equal('');
      expect(group.helperText).to.equal('');
      expect(group.previousElementSibling, 'right under the count').to.equal(stock());
      expect(alert()).to.exist;
      expect(toggle().getValue()).to.be.true;

      toggle().setValue(false);
      await element.requestUpdate();
      expect(element.form.stock_level, 'not tracked').to.be.null;
      expect(fields()).to.deep.equal(['track-stock']);
      expect(alert(), 'no alert without stock').to.not.exist;

      toggle().setValue(true);
      await element.requestUpdate();
      expect(element.form.stock_level, 'back to the saved count').to.equal(
        element.data!.stock_level ?? 0
      );
      expect(fields()).to.have.length(2);
      expect(alert()).to.exist;

      // Emptying the count keeps tracking on, at none.
      const level = stock().querySelector(
        'foxy-internal-number-control[infer="stock-level"]'
      ) as HTMLElement & { setValue: (value: number | undefined) => void };
      level.setValue(undefined);
      await element.requestUpdate();
      expect(element.form.stock_level).to.equal(0);
      expect(toggle().getValue()).to.be.true;
    });

    it('turns the low-stock alert on and off with a switch above its count', async () => {
      const { element } = await load(2);
      element.edit({ stock_level: 7 });
      await element.requestUpdate();

      const section = () =>
        element.renderRoot.querySelector('[data-testid="low-stock-alert"]') as HTMLElement & {
          label: string;
          helperText: string;
        };
      const rows = () => Array.from(section().children).map(child => child.getAttribute('infer'));
      const toggle = () =>
        section().querySelector('[infer="low-stock-alert"]') as HTMLElement & {
          getValue: () => boolean;
          setValue: (on: boolean) => void;
        };
      const threshold = () => element.form.definition?.low_stock_threshold;

      expect(section().label, 'untitled').to.equal('');
      expect(section().helperText).to.equal('');
      expect(rows()).to.deep.equal(['low-stock-alert', 'low-stock-threshold']);
      expect(toggle().getValue()).to.be.true;

      // Off is a threshold of 0, which counts as never low.
      toggle().setValue(false);
      await element.requestUpdate();
      expect(threshold()).to.equal(0);
      expect(rows()).to.deep.equal(['low-stock-alert']);

      // On with nothing saved, it uses the inherited or the store's count.
      toggle().setValue(true);
      await element.requestUpdate();
      expect(threshold()).to.be.undefined;
      expect(rows()).to.deep.equal(['low-stock-alert', 'low-stock-threshold']);
      const count = section().querySelector('[infer="low-stock-threshold"]')!;
      expect(count).to.have.attribute('min', '1');
    });

    it('starts a new product with stock not tracked', async () => {
      const element = await fixture<AdminProductForm>(
        html`<foxy-admin-product-form></foxy-admin-product-form>`
      );
      const stock = element.renderRoot.querySelector(
        'foxy-internal-summary-control[infer="stock"]'
      )!;
      expect(Array.from(stock.children).map(child => child.getAttribute('infer'))).to.deep.equal([
        'track-stock',
      ]);
      expect(element.renderRoot.querySelector('[infer="low-stock-alert"]')).to.not.exist;
    });

    it("shows a parent's options, then the variants to make, in one Variants section", async () => {
      const { element } = await load(1);
      const section = element.renderRoot.querySelector('[data-testid="section-variants"]')!;
      const options = section.querySelector('foxy-internal-admin-product-form-options-control')!;
      expect(options).to.exist;
      expect(section.querySelector('[data-testid="variant-dialog"]')).to.not.exist;
      // The saved variants head the section, then the options.
      const list = section.querySelector('[data-testid="variants-list"]');
      expect(section.firstElementChild).to.equal(list ?? options);
      if (list) expect(list.nextElementSibling).to.equal(options);
      expect(
        element.renderRoot.querySelectorAll('foxy-internal-admin-product-form-options-control')
      ).to.have.length(1);
      expect(element.renderRoot.querySelector('[data-testid="section-options"]')).to.not.exist;

      const [color, size] = element.form.definition!.options!;
      element.edit({
        definition: {
          ...element.form.definition,
          options: [color, { ...size, values: [...size.values, { value: '3XL' }] }],
        },
      });
      await element.requestUpdate();
      const pending = section.querySelector('[data-testid="pending-list"]')!;
      expect(pending).to.exist;
      expect(options.compareDocumentPosition(pending) & Node.DOCUMENT_POSITION_FOLLOWING).to.be.ok;

      const plain = (await load(0)).element;
      const plainSection = plain.renderRoot.querySelector('[data-testid="section-variants"]')!;
      expect(plainSection.querySelector('foxy-internal-admin-product-form-options-control')).to
        .exist;
      expect(plainSection.querySelector('[data-testid="pending-list"]')).to.not.exist;
      expect(plainSection.querySelector('[data-testid="make-new"]')).to.not.exist;

      for (const id of [2, 4]) {
        const other = (await load(id)).element;
        expect(other.renderRoot.querySelector('[data-testid="section-variants"]'), `${id}`).to.not
          .exist;
      }
    });

    it('heads the Variants section with the saved variants, and drops the section title', async () => {
      const { element } = await load(1);
      Object.defineProperty(element, 't', {
        value: (key: string, options?: unknown) => key + JSON.stringify(options ?? {}),
      });
      element.requestUpdate();
      await element.updateComplete;

      const section = element.renderRoot.querySelector('[data-testid="section-variants"]')!;
      const list = section.querySelector<HTMLElement & { label: string; helperText: string }>(
        '[data-testid="variants-list"]'
      )!;
      const options = section.querySelector('foxy-internal-admin-product-form-options-control')!;
      expect(section.firstElementChild).to.equal(list);
      expect(list.compareDocumentPosition(options) & Node.DOCUMENT_POSITION_FOLLOWING).to.be.ok;
      expect(list.label).to.equal(
        `variants-list.label_count${JSON.stringify({ count: element.data!.variant_count })}`
      );
      expect(list.helperText).to.contain('sections.variants.description');
      expect(section.getAttribute('label')).to.equal('');
      expect(section.getAttribute('helper-text')).to.equal('');
      expect(section.querySelector('[data-testid="variants-summary"]')).to.not.exist;
    });

    it('adds the low and out of stock counts to the list description when there are any', async () => {
      const { element } = await load(1);
      Object.defineProperty(element, 't', {
        value: (key: string, options?: unknown) => key + JSON.stringify(options ?? {}),
      });
      const list = () =>
        element.renderRoot.querySelector<HTMLElement & { helperText: string }>(
          '[data-testid="variants-list"]'
        )!;

      const stock = element as unknown as { __variantStock: unknown };
      stock.__variantStock = { low: 0, out: 0, in: 0 };
      element.requestUpdate();
      await element.updateComplete;
      expect(list().helperText).to.not.contain('summary_');

      stock.__variantStock = { low: 2, out: 1, in: 0 };
      element.requestUpdate();
      await element.updateComplete;
      expect(list().helperText).to.contain('sections.variants.summary_low{"count":2}');
      expect(list().helperText).to.contain(' \u00b7 sections.variants.summary_out{"count":1}');
    });

    it('keeps the section title and description without options or variants', async () => {
      const { element } = await load(0);
      const section = element.renderRoot.querySelector('[data-testid="section-variants"]')!;
      expect(section.querySelector('[data-testid="variants-list"]')).to.not.exist;
      expect(section.getAttribute('label')).to.not.equal('');
      expect(section.getAttribute('helper-text')).to.not.equal('');
    });

    it("tells only a template's kind in the subtitle, its stock or not", async () => {
      const { element } = await load(4);
      const inventory = element.renderRoot.querySelector('[data-testid="section-inventory"]') as
        | (HTMLElement & { label: string; helperText: string })
        | null;
      expect(inventory!.label, 'titled').to.equal('sections.inventory.title');
      expect(inventory!.helperText, 'described').to.equal('sections.inventory.description');
      expect(inventory!.querySelector('[data-testid="section-summary"]')).to.not.exist;

      element.edit({ stock_level: 10 });
      await element.requestUpdate();
      expect(element.headerSubtitleKey, 'never sold, so no stock').to.equal('subtitle_template');
      expect(element.headerSubtitleOptions).to.include({
        type: 'header.subtitle_template',
        stock: '',
      });

      element.edit({ stock_level: null });
      await element.requestUpdate();
      expect(element.headerSubtitleKey).to.equal('subtitle_template');
    });

    it("tells a variant's stock in the subtitle when it's tracked, and only its kind when not", async () => {
      const { element } = await load(2);
      element.edit({ stock_level: 12 });
      await element.requestUpdate();
      expect(element.headerSubtitleKey).to.equal('subtitle_with_stock');
      const options = element.headerSubtitleOptions as { type: string; stock: string };
      expect(options.type).to.equal('header.subtitle_variant');
      expect(options.stock, 'no "Tracked" before it').to.equal('sections.inventory.in_stock');

      element.edit({ stock_level: null });
      await element.requestUpdate();
      expect(element.headerSubtitleKey, 'untracked').to.equal('subtitle_variant');
      expect((element.headerSubtitleOptions as { stock: string }).stock).to.equal('');
    });

    it("fills a new product's placeholders from the template picked, and empties them when it goes", async () => {
      const router = createRouter();
      const element = await fixture<AdminProductForm>(html`
        <foxy-admin-product-form
          parent="https://demo.api/hapi/products"
          @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
        >
        </foxy-admin-product-form>
      `);
      const template = await getTestData<Data>('https://demo.api/hapi/products/4', router);
      expect(template.product_type, 'the demo template').to.equal('template');
      const picker = element.renderRoot.querySelector(
        'foxy-internal-resource-picker-control[infer="template"]'
      ) as HTMLElement & { getValue: () => string | undefined; setValue: (href: string) => void };
      const name = () =>
        (
          element.renderRoot.querySelector('[infer="name"]') as HTMLElement & {
            placeholder: string;
          }
        ).placeholder;
      const before = name();

      picker.setValue('https://demo.api/hapi/products/4');
      expect(picker.getValue(), 'its href beside the list').to.equal(
        'https://demo.api/hapi/products/4'
      );
      await waitUntil(() => element.parentProduct?.sku === template.sku, 'the template loads');
      await element.requestUpdate();
      expect(name()).to.equal(template.definition.name);

      picker.setValue('');
      await element.requestUpdate();
      await element.requestUpdate();
      expect(element.parentProduct, 'nothing to inherit').to.be.null;
      expect(name()).to.equal(before);
    });

    it("finds a template beside a store's product list as well", async () => {
      const element = await fixture<AdminProductForm>(html`
        <foxy-admin-product-form parent="https://demo.api/hapi/stores/0/products?limit=5">
        </foxy-admin-product-form>
      `);
      element.edit({ inherit_from_id: 4 });
      await element.requestUpdate();
      const picker = element.renderRoot.querySelector(
        'foxy-internal-resource-picker-control[infer="template"]'
      ) as HTMLElement & { getValue: () => string | undefined };
      expect(picker.getValue()).to.equal('https://demo.api/hapi/products/4');
    });

    it('searches the template picker by SKU', async () => {
      const { element } = await load(0);
      const picker = element.renderRoot.querySelector(
        'foxy-internal-resource-picker-control[infer="template"]'
      ) as HTMLElement & { searchFields: string[] };
      expect(picker.searchFields).to.deep.equal(['sku']);
    });

    it('asks to delete in a dialog that gives focus back when it closes', async () => {
      const { element } = await load(1);
      const [color, size] = element.data!.definition.options!;
      const withoutRed = { ...color, values: color.values.filter(v => v.value !== 'Red') };
      element.edit({ definition: { ...element.form.definition, options: [withoutRed, size] } });
      await element.requestUpdate();

      const save = document.createElement('button');
      document.body.append(save);

      try {
        save.focus();
        element.submit();
        const dialog = await asked(element);
        expect(confirmation(element)).to.have.attribute('alert');
        expect(confirmation(element)).to.have.attribute('closable');

        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        await waitUntil(() => !confirmation(element).open, 'closes on Escape', { timeout: 3000 });
        expect(document.activeElement).to.equal(save);
        expect(byTestId(dialog, 'delete-cancel')).to.have.length(1);
      } finally {
        save.remove();
      }
    });

    it('asks before saving a change that deletes the variants using a removed value', async () => {
      const { element, router } = await load(1);
      const saved = element.data!.definition.options!;
      const [color, size] = saved;
      const withoutRed = { ...color, values: color.values.filter(v => v.value !== 'Red') };
      element.edit({ definition: { ...element.form.definition, options: [withoutRed, size] } });
      await element.requestUpdate();

      expect(element.variantsToDelete, 'looked up on Save').to.be.empty;
      expect(element.errors).to.include('options:v8n_confirm_delete');

      element.submit();
      const dialog = await asked(element);
      expect(element.variantsToDelete.map(v => v.sku)).to.deep.equal(['TSHIRT-RED-L']);
      expect(element.in({ idle: { snapshot: 'dirty' } }), 'nothing is saved yet').to.be.true;
      expect(
        byTestId(dialog, 'deleting').map(li => li.textContent!.replace(/\s+/g, ' ').trim())
      ).to.have.length(1);
      expect(byTestId(dialog, 'deleting')[0].textContent).to.contain('TSHIRT-RED-L');

      // Going back saves nothing and keeps the edit.
      byTestId(dialog, 'delete-cancel')[0].click();
      await waitUntil(() => !confirmation(element).open, 'closes', { timeout: 3000 });
      expect(element.errors).to.include('options:v8n_confirm_delete');
      // Removing more lists more.
      element.edit({ definition: { ...element.form.definition, options: [withoutRed] } });
      element.submit();
      await asked(element);
      expect(element.variantsToDelete.map(v => v.sku).sort()).to.deep.equal([
        'TSHIRT-BLUE-S',
        'TSHIRT-RED-L',
      ]);
      byTestId(confirmation(element).renderRoot, 'delete-cancel')[0].click();
      await waitUntil(() => !confirmation(element).open, 'closes', { timeout: 3000 });
      // Adding values or changing labels deletes nothing, and saves without asking.
      element.edit({
        definition: {
          ...element.form.definition,
          options: [
            { ...color, label: 'Color', values: [...color.values, { value: 'Black' }] },
            size,
          ],
        },
      });
      await element.requestUpdate();
      expect(element.variantsToDelete).to.have.length(0);
      expect(element.errors).to.not.include('options:v8n_confirm_delete');
      // Agreeing saves.
      element.edit({ definition: { ...element.form.definition, options: [withoutRed, size] } });
      element.submit();
      byTestId(await asked(element), 'delete-confirm')[0].click();
      await waitUntil(() => element.in({ idle: { snapshot: 'clean' } }), '', { timeout: 5000 });
      const product = await getTestData<Data>('https://demo.api/hapi/products/1', router);
      expect(product.definition.options![0].values.map(v => v.value)).to.not.include('Red');
    });

    it('saves once agreed to delete a variant whose SKU has a space', async () => {
      const router = createRouter();
      const request = new Request('https://demo.api/hapi/products/3', {
        method: 'PATCH',
        body: JSON.stringify({ sku: 'TSHIRT RED L' }),
      });
      await (router.handleRequest(request) as { handlerPromise: Promise<Response> }).handlerPromise;
      const element = await fixture<AdminProductForm>(html`
        <foxy-admin-product-form
          href="https://demo.api/hapi/products/1"
          parent="https://demo.api/hapi/stores/0/products"
          @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
        >
        </foxy-admin-product-form>
      `);
      await waitUntil(() => element.in({ idle: 'snapshot' }), '', { timeout: 5000 });
      const [color, size] = element.data!.definition.options!;
      const withoutRed = { ...color, values: color.values.filter(v => v.value !== 'Red') };
      element.edit({ definition: { ...element.form.definition, options: [withoutRed, size] } });

      element.submit();
      const dialog = await asked(element);
      expect(element.variantsToDelete.map(v => v.sku)).to.deep.equal(['TSHIRT RED L']);
      byTestId(dialog, 'delete-confirm')[0].click();
      await waitUntil(() => element.in({ idle: { snapshot: 'clean' } }), 'saves', {
        timeout: 5000,
      });
    });

    it('lets a product with variants gain options, which the save makes again', async () => {
      const options = async (id: number) => {
        const { element } = await load(id);
        const options = (await control(
          element,
          'foxy-internal-admin-product-form-options-control'
        ))!;
        await settle(element, options);
        return options;
      };
      const withVariants = await options(1);
      expect(byTestId(withVariants.renderRoot, 'add-option-chip')[0]).to.not.have.attribute(
        'disabled'
      );
      expect(byTestId(withVariants.renderRoot, 'options-locked')).to.have.length(0);
      const without = await options(0);
      expect(byTestId(without.renderRoot, 'add-options')[0]).to.not.have.attribute('disabled');
    });

    it('keeps a removed value in sight, with how many variants go with it, until undone or saved', async () => {
      const { element } = await load(1);
      const options = (await control(element, 'foxy-internal-admin-product-form-options-control'))!;
      await settle(element, options);
      const root = options.renderRoot;
      expect(byTestId(root, 'option-editor'), 'saved options start closed').to.have.length(0);
      expect(byTestId(root, 'option-chip')).to.not.be.empty;

      void options.openEditor(0, opener());
      await settle(element, options);
      const color = element.data!.definition.options![0];
      const red = color.values.findIndex(v => v.value === 'Red');
      await openValue(element, options, red);
      expect(byTestId(valueRoot(options), 'value-used-by'), 'no "used by" line').to.be.empty;
      await saveValue(element, options);

      // Removing a value in its dialog closes it, and doesn't wait for its Save.
      const remove = async () => {
        await openValue(element, options, red);
        byTestId(valueRoot(options), 'remove-value')[0].click();
        await settle(element, options);
      };
      await remove();
      await waitUntil(
        () => byTestId(root, 'removed-value')[0]?.textContent?.includes('removed_used') === true,
        'the count of variants it deletes',
        { timeout: 5000 }
      );
      expect(element.variantsToDelete, 'nothing until Save').to.have.length(0);

      byTestId(root, 'undo-value')[0].click();
      await settle(element, options);
      expect(working(options)![0].values.map(v => v.value)).to.deep.equal(
        color.values.map(v => v.value)
      );

      await remove();
      await saveOption(element, options);
      element.submit();
      await asked(element);
      expect(element.variantsToDelete.map(v => v.sku)).to.deep.equal(['TSHIRT-RED-L']);
    });

    it('fixes a new variant as a variant: no kind or template to choose', async () => {
      const parent = await getTestData<Data>('https://demo.api/hapi/products/1', createRouter());
      const element = await fixture<AdminProductForm>(html`
        <foxy-admin-product-form .parentProduct=${parent}></foxy-admin-product-form>
      `);
      expect(element.hiddenSelector.matches('general:kind', true)).to.be.true;
      expect(element.hiddenSelector.matches('general:template', true)).to.be.true;
    });

    describe('variants list', () => {
      const products = 'https://demo.api/hapi/products';
      const send = async (router: ReturnType<typeof createRouter>, url: string, body?: unknown) => {
        const init = body
          ? { method: url.includes('?') ? 'POST' : 'PATCH', body: JSON.stringify(body) }
          : {};
        const result = router.handleRequest(new Request(url, init));
        return (result as { handlerPromise: Promise<Response> }).handlerPromise;
      };

      /** The tee product with 2 options and `count` saved variants, and what the form requested. */
      async function loadWith(
        count: number,
        { variantCount = count, levels = [] as number[] } = {}
      ) {
        variantStockCache.clear();
        const router = createRouter();
        const colours = ['Blue', 'Red', 'Natural', 'Black', 'Green', 'White', 'Yellow'];
        const sizes = ['S', 'M', 'L', '2XL'];
        await send(router, `${products}/1`, {
          definition: {
            options: [
              { name: 'color', values: colours.map(value => ({ value })) },
              { name: 'size', values: sizes.map(value => ({ value })) },
            ],
          },
        });

        const made = [
          ['Blue', 'S'],
          ['Red', 'L'],
        ];
        const rest = colours
          .flatMap(c => sizes.map(s => [c, s]))
          .filter(([c, s]) => !made.some(([mc, ms]) => mc === c && ms === s));
        for (const [index, [color, size]] of rest.slice(0, count - 2).entries()) {
          await send(router, `${products}?inherit_from_id=1&product_type=variant`, {
            sku: `TEE-${color}-${size}`.toUpperCase(),
            option_values: { color, size },
            ...(index in levels ? { stock_level: levels[index] } : {}),
          });
        }
        await send(router, `${products}/1`, { variant_count: variantCount });

        const requests: Request[] = [];
        const element = await fixture<AdminProductForm>(html`
          <foxy-admin-product-form
            href="${products}/1"
            parent="https://demo.api/hapi/stores/0/products"
            @fetch=${(evt: FetchEvent) => {
              requests.push(evt.request.clone());
              router.handleEvent(evt);
            }}
          >
          </foxy-admin-product-form>
        `);
        await waitUntil(() => element.in({ idle: 'snapshot' }), '', { timeout: 5000 });
        await element.requestUpdate();
        return { element, router, requests };
      }

      type List = HTMLElement & {
        label: string;
        helperText: string;
        createHandler: ((opener: HTMLElement) => void) | null;
        updateComplete: Promise<unknown>;
        renderRoot: ShadowRoot;
        first: string;
        limit: number;
        bulkActions: { name: string; onClick: (selection: Data[]) => Promise<void> }[];
        filters: { label: string; path: string; type: string; list?: { value: string }[] }[];
        extendFilter: (params: URLSearchParams) => void;
        formProps: Record<string, unknown>;
      };

      const listOf = (element: AdminProductForm) =>
        element.renderRoot.querySelector<List>('[data-testid="variants-list"]');

      const cardsOf = (list: List) =>
        Array.from(
          (
            list.renderRoot.querySelector('foxy-collection-page') as HTMLElement & {
              renderRoot: ParentNode;
            }
          )?.renderRoot.querySelectorAll('foxy-admin-product-card') ?? []
        );

      async function listed(list: List, count: number) {
        await waitUntil(() => cardsOf(list).length === count, `${count} cards`, { timeout: 5000 });
      }

      it('lists the saved variants 20 at a time', async () => {
        const { element } = await loadWith(25);
        const list = listOf(element)!;

        expect(list).to.have.attribute('infer', 'variants-list');
        expect(list.getAttribute('first')).to.equal(
          element.data!._links['fx:product_variants'].href
        );
        expect(list).to.have.attribute('item', 'foxy-admin-product-card');
        expect(list.limit).to.equal(20);

        await listed(list, 20);
        const pagination = list.renderRoot.querySelector('foxy-pagination')!;
        const page = list.renderRoot.querySelector('foxy-collection-page') as HTMLElement & {
          data: { total_items: number; _links: Record<string, unknown> };
        };
        expect(page.data.total_items).to.equal(25);
        expect(page.data._links).to.have.property('next');
        expect(pagination.getAttribute('first')).to.contain('limit=20');
      });

      it('opens a variant in the variant form', async () => {
        const { element } = await loadWith(25);
        const list = listOf(element)!;
        await listed(list, 20);

        const card = cardsOf(list)[0];
        (card.closest('button') as HTMLButtonElement).click();
        await list.updateComplete;

        const dialog = list.renderRoot.querySelector('#form') as HTMLElement & {
          form: string;
          props: Record<string, unknown>;
          open: boolean;
        };
        await waitUntil(() => dialog.open, 'an open dialog', { timeout: 3000 });
        expect(dialog.form).to.equal('foxy-admin-product-form');
        expect(dialog.props['.parentProduct']).to.equal(element.data);
        expect(dialog.props.ns).to.equal(list.formProps.ns);
      });

      it('removes selected variants at once, and reloads', async () => {
        const { element, requests } = await loadWith(25);
        const list = listOf(element)!;
        await listed(list, 20);

        const page = list.renderRoot.querySelector('foxy-collection-page') as HTMLElement & {
          data: { total_items: number; _embedded: { 'fx:products': Data[] } };
        };
        const selection = page.data._embedded['fx:products'].slice(0, 2);
        const action = list.bulkActions.find(a => a.name === 'remove')!;
        const before = requests.length;
        await action.onClick(selection);

        const deletes = requests.slice(before).filter(r => r.method === 'DELETE');
        expect(deletes.map(r => r.url)).to.deep.equal(
          selection.map(variant => variant._links.self.href)
        );

        await waitUntil(
          () =>
            (list.renderRoot.querySelector('foxy-collection-page') as typeof page).data
              ?.total_items === 23,
          'reloaded with 23',
          { timeout: 5000 }
        );
      });

      it('reloads the list, and tells the form, when a variant is deleted from its row', async () => {
        const { element, router, requests } = await loadWith(25);
        const list = listOf(element)!;
        await listed(list, 20);

        const card = cardsOf(list)[0] as HTMLElement & {
          delete: () => Promise<unknown>;
          parent: string;
        };
        const href = card.getAttribute('href')!;
        await send(router, `${products}/1`, { variant_count: 24 });
        // A delete is shared with the page it was listed on, which the variants link names too.
        const variants = element.data!._links['fx:product_variants'].href;
        expect(card.parent.split('?')[0]).to.equal(variants.split('?')[0]);
        await card.delete();

        expect(requests.some(r => r.method === 'DELETE' && r.url === href)).to.be.true;
        await waitUntil(
          () =>
            (
              list.renderRoot.querySelector('foxy-collection-page') as HTMLElement & {
                data?: { total_items: number };
              }
            ).data?.total_items === 24,
          'reloaded with 24',
          { timeout: 5000 }
        );
        await waitUntil(() => element.data!.variant_count === 24, 'the form knows', {
          timeout: 5000,
        });
      });

      /** The reads of the product's variants, whatever their filters. */
      const variantReads = (element: AdminProductForm, requests: Request[]) => {
        const link = new URL(element.data!._links['fx:product_variants'].href);
        return requests
          .filter(r => r.method === 'GET')
          .map(r => new URL(r.url))
          .filter(
            url =>
              url.pathname === link.pathname &&
              url.searchParams.get('inherit_from_id') === link.searchParams.get('inherit_from_id')
          );
      };

      const optionsOf = (element: AdminProductForm) =>
        element.renderRoot.querySelector(
          'foxy-internal-admin-product-form-options-control'
        ) as HTMLElement & { variantCounts: Map<string, number | null> };

      it('counts the limit from variant_count, with no request for every variant', async () => {
        const { element, requests } = await loadWith(25, { variantCount: 240 });
        await listed(listOf(element)!, 20);

        // The last 3 combinations nobody made yet.
        element.tickCombinations([
          { color: 'Yellow', size: 'M' },
          { color: 'Yellow', size: 'L' },
          { color: 'Yellow', size: '2XL' },
        ]);
        expect(element.pendingCombinations).to.have.length(3);
        expect(element.variantLimitLeft).to.equal(7);

        const reads = variantReads(element, requests);
        expect(reads.filter(url => Number(url.searchParams.get('limit') ?? 20) > 20)).to.be.empty;
        expect(reads.filter(url => Number(url.searchParams.get('offset') ?? 0) > 0)).to.be.empty;
      });

      it('summarises stock from counts', async () => {
        const levels = [0, 0, 3, 4, 40];
        const { element, router, requests } = await loadWith(25, { levels });
        const count = async (query: string) => {
          const url = `${element.data!._links['fx:product_variants'].href}&limit=1&${query}`;
          return (await (await send(router, url)).json()).total_items as number;
        };
        const low = await count('stock_level:greaterthan=0&stock_level:lessthanorequal=5');
        const out = await count('stock_level:lessthanorequal=0');
        expect(low, 'a low variant to count').to.be.at.least(2);
        expect(out, 'an out of stock variant to count').to.be.at.least(2);

        await waitUntil(() => !!element.variantStock, 'the stock counts', { timeout: 5000 });
        expect(element.variantStock).to.deep.equal({ low, out, in: 0 });

        const list = listOf(element)!;
        await waitUntil(() => list.helperText.includes('summary_out'), 'the description', {
          timeout: 3000,
        });
        expect(list.helperText).to.contain('summary_low');
        expect(list.label).to.contain('label_count');

        const stockReads = variantReads(element, requests).filter(url =>
          [...url.searchParams.keys()].some(key => key.startsWith('stock_level:'))
        );
        expect(stockReads).to.have.length(2);
        expect(stockReads.every(url => url.searchParams.get('limit') === '1')).to.be.true;
      });

      it('says how many variants a removed value deletes, from a count', async () => {
        const { element, requests } = await loadWith(25);
        const list = listOf(element)!;
        await listed(list, 20);

        const definition = element.data!.definition;
        const [color, size] = definition.options!;
        element.edit({
          definition: {
            ...definition,
            options: [{ ...color, values: color.values.filter(v => v.value !== 'Black') }, size],
          },
        });
        await element.updateComplete;

        const counts = optionsOf(element);
        // Black comes in 4 sizes.
        await waitUntil(() => counts.variantCounts.get('color\u0000Black') === 4, 'a count of 4', {
          timeout: 5000,
        });
        expect([...counts.variantCounts.keys()]).to.deep.equal(['color\u0000Black']);

        const pattern = optionValuesPattern({ color: 'Black' });
        const asked = variantReads(element, requests).filter(
          url => url.searchParams.get('option_values') === pattern
        );
        expect(asked).to.have.length(1);
        expect(asked[0].searchParams.get('limit')).to.equal('1');
      });

      it('refreshes the counts after a variant is deleted in its dialog', async () => {
        const { element, router, requests } = await loadWith(25);
        const list = listOf(element)!;
        await listed(list, 20);
        await waitUntil(() => !!element.variantStock, 'the stock counts', { timeout: 5000 });
        const stockReads = () =>
          variantReads(element, requests).filter(url =>
            [...url.searchParams.keys()].some(key => key.startsWith('stock_level:'))
          ).length;
        const before = stockReads();

        const card = cardsOf(list)[0] as HTMLElement & { delete: () => Promise<unknown> };
        // The demo API doesn't keep variant_count, which the real one does.
        await send(router, `${products}/1`, { variant_count: 24 });
        await card.delete();

        await waitUntil(() => element.data!.variant_count === 24, 'the product read again', {
          timeout: 5000,
        });
        await waitUntil(() => stockReads() > before, 'the stock counted again', { timeout: 5000 });
        expect(element.variantLimitLeft).to.equal(226);
        expect(listOf(element)!.label).to.contain('label_count');
      });

      it('never loads every variant when the form opens', async () => {
        const { element, requests } = await loadWith(25);
        await listed(listOf(element)!, 20);
        await waitUntil(() => !!element.variantStock, 'the stock counts', { timeout: 5000 });

        const reads = variantReads(element, requests);
        expect(reads).to.not.be.empty;
        expect(reads.filter(url => Number(url.searchParams.get('limit') ?? 20) > 20)).to.be.empty;
        expect(reads.filter(url => Number(url.searchParams.get('offset') ?? 0) > 0)).to.be.empty;
      });

      it("filters by option values in the API's order", async () => {
        const { element, requests } = await loadWith(25);
        const list = listOf(element)!;
        await listed(list, 20);

        expect(list.filters.map(f => f.path)).to.deep.equal([
          'sku',
          'stock_level',
          'option:color',
          'option:size',
        ]);
        expect(
          list.filters.find(f => f.path === 'option:color')!.list!.map(v => v.value)
        ).to.include('Black');

        const params = new URLSearchParams({ 'option:color': 'Black', 'option:size': 'M' });
        list.extendFilter(params);
        expect(params.getAll('option_values')).to.deep.equal([
          optionValuesPattern({ size: 'M', color: 'Black' }),
        ]);
        expect([...params.keys()].filter(k => k.startsWith('option:'))).to.be.empty;

        const control = list as unknown as { filter: string };
        control.filter = 'option:color=Black&option:size=M';
        await list.updateComplete;
        await waitUntil(
          () =>
            requests.some(r => {
              const url = new URL(r.url);
              return url.searchParams.has('option_values');
            }),
          'a filtered page request',
          { timeout: 5000 }
        );
        const url = new URL(
          requests.filter(r => new URL(r.url).searchParams.has('option_values')).pop()!.url
        );
        expect(url.searchParams.getAll('option_values')).to.deep.equal([
          optionValuesPattern({ size: 'M', color: 'Black' }),
        ]);
        expect([...url.searchParams.keys()].filter(k => k.startsWith('option:'))).to.be.empty;
      });

      it("offers no 'not equal' for an option, which the API can't filter by", async () => {
        const { element } = await loadWith(25);
        const list = listOf(element)!;
        await listed(list, 20);
        const filters = list.filters as { path: string; negatable?: boolean }[];
        const byOption = filters.filter(f => f.path.startsWith('option:'));
        expect(byOption).to.have.length(2);
        expect(byOption.every(f => f.negatable === false)).to.be.true;
        expect(filters.find(f => f.path === 'sku')!.negatable).to.not.equal(false);
      });

      it('has no filters with 20 variants or fewer', async () => {
        const { element } = await loadWith(20);
        const list = listOf(element)!;
        await listed(list, 20);
        expect(list.filters).to.be.empty;
      });

      it('shows the first 20 deletions and how many more', async () => {
        const { element } = await loadWith(25);
        Object.defineProperty(element, 't', {
          value: (key: string, options?: unknown) => key + JSON.stringify(options ?? {}),
        });
        const definition = element.data!.definition;
        // Taking the size away deletes all 25. The fixture's product has no name of its own.
        element.edit({
          definition: { ...definition, name: 'Tee', options: [definition.options![0]] },
        });
        element.submit();

        const dialog = await asked(element);
        expect(byTestId(dialog, 'deleting')).to.have.length(20);
        const more = byTestId(dialog, 'deleting-more');
        expect(more).to.have.length(1);
        expect(more[0].textContent).to.contain('delete-variants.more{"count":5}');
        expect(byTestId(dialog, 'delete-confirm')[0].textContent).to.contain('"count":25');
      });
    });

    describe('combinations', () => {
      const naturalM = { color: 'Natural', size: 'M' };
      const optionsOf = (element: AdminProductForm) => element.form.definition!.options!;
      const material = {
        name: 'material',
        values: [{ value: 'Cotton' }, { value: 'Linen' }],
      };

      /** The product's active variants, as the API has them now. */
      async function variantsOf(router: ReturnType<typeof createRouter>, id = 1) {
        const url = `https://demo.api/hapi/products?inherit_from_id=${id}&product_type=variant&limit=200`;
        const page = await getTestData<{ _embedded: { 'fx:products': Data[] } }>(url, router);
        return page._embedded['fx:products'].filter(v => !v.deleted_at);
      }

      /** Changes a product in the demo API, as an edit elsewhere would. */
      async function patch(router: ReturnType<typeof createRouter>, id: number, body: unknown) {
        const init = { method: 'PATCH', body: JSON.stringify(body) };
        const url = `https://demo.api/hapi/products/${id}`;
        await router.handleRequest(new Request(url, init))?.handlerPromise;
      }

      /** Records what the form sends, reads aside, and answers the requests `fail` picks with 500. */
      function record(
        element: AdminProductForm,
        fail: (request: Request) => boolean | Response = () => false
      ) {
        const sent: Request[] = [];
        // Captured on the form itself, so this runs before the demo router answers.
        element.addEventListener(
          'fetch',
          evt => {
            const { request } = evt as FetchEvent;
            if (request.method === 'GET') return;
            sent.push(request.clone());
            const answer = fail(request);
            if (answer) {
              const response =
                answer instanceof Response ? answer : new Response('{}', { status: 500 });
              (evt as FetchEvent).respondWith(Promise.resolve(response));
            }
          },
          { capture: true }
        );
        return sent;
      }

      /** Records the reads of the product's variants the form makes. */
      function recordReads(element: AdminProductForm) {
        const reads: URL[] = [];
        element.addEventListener(
          'fetch',
          evt => {
            const url = new URL((evt as FetchEvent).request.url);
            if ((evt as FetchEvent).request.method !== 'GET') return;
            if (url.searchParams.get('product_type') === 'variant') reads.push(url);
          },
          { capture: true }
        );
        return reads;
      }

      const line = (request: Request) => `${request.method} ${new URL(request.url).pathname}`;

      /** Saves, agreeing to the deletions if asked, and waits until all of it is done. */
      async function save(element: AdminProductForm) {
        element.submit();
        await element.requestUpdate();
        // Save looks up the variants an edit deletes before it asks.
        await waitUntil(
          () =>
            confirmation(element).open ||
            (element.in({ idle: 'snapshot' }) && !element.combinationsSaving),
          '',
          { timeout: 5000 }
        );
        await new Promise(resolve => setTimeout(resolve, 100));
        if (confirmation(element).open) {
          byTestId(confirmation(element).renderRoot, 'delete-confirm')[0].click();
        }
        await waitUntil(() => element.in({ idle: 'snapshot' }) && !element.combinationsSaving, '', {
          timeout: 5000,
        });
      }

      it('ticks and unticks a combination, and counts it as a change', async () => {
        const { element } = await load(1);
        expect(element.hasChanges).to.be.false;

        element.tickCombination(naturalM);
        expect(element.pendingCombinations).to.deep.equal([{ values: naturalM }]);
        expect(element.hasChanges).to.be.true;

        element.untickCombination(naturalM);
        expect(element.pendingCombinations).to.be.empty;
        expect(element.hasChanges).to.be.false;
      });

      it('drops pending ticks whose value is removed', async () => {
        const { element } = await load(1);
        element.tickCombination(naturalM);

        const color = optionsOf(element)[0];
        const values = color.values.filter(v => v.value !== 'Natural' && v.value !== 'Red');
        element.edit({
          definition: {
            ...element.form.definition,
            options: [{ ...color, values }, ...optionsOf(element).slice(1)],
          },
        });

        expect(element.pendingCombinations).to.be.empty;
      });

      it('deletes only the variants that really hold a removed value', async () => {
        const router = createRouter();
        const [color, size] = (await getTestData<Data>('https://demo.api/hapi/products/1', router))
          .definition.options!;
        const sizes = ['M', 'XM', 'M_L'];
        await patch(router, 1, {
          definition: {
            name: 'Foxy Tee',

            options: [
              color,
              { ...size, values: [...size.values, ...sizes.slice(1).map(value => ({ value }))] },
            ],
          },
        });
        const variants = 'https://demo.api/hapi/products?inherit_from_id=1&product_type=variant';
        for (const value of sizes) {
          const body = JSON.stringify({
            sku: `TSHIRT-BLUE-${value}`,
            option_values: { color: 'Blue', size: value },
          });
          await router.handleRequest(new Request(variants, { method: 'POST', body }))
            ?.handlerPromise;
        }
        await patch(router, 1, { variant_count: 5 });

        const element = await fixture<AdminProductForm>(html`
          <foxy-admin-product-form
            href="https://demo.api/hapi/products/1"
            parent="https://demo.api/hapi/stores/0/products"
            @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
          >
          </foxy-admin-product-form>
        `);
        await waitUntil(() => element.in({ idle: 'snapshot' }), '', { timeout: 5000 });

        // A lookup by value can match more than the value, as `_` does in the API: answer with
        // every Blue variant whose size starts with M.
        const lookups: URL[] = [];
        element.addEventListener(
          'fetch',
          evt => {
            const { request } = evt as FetchEvent;
            const url = new URL(request.url);
            if (request.method !== 'GET' || !url.searchParams.has('option_values')) return;
            if (url.searchParams.get('limit') === '1') return;
            lookups.push(url);
            const all = new URL(variants);
            all.searchParams.set('sku', 'TSHIRT-BLUE-*M*');
            all.searchParams.set('limit', '200');
            (evt as FetchEvent).respondWith(
              router.handleRequest(new Request(all.toString()))!.handlerPromise
            );
          },
          { capture: true }
        );
        const sent = record(element);

        const current = element.form.definition!.options!;
        element.edit({
          definition: {
            ...element.form.definition,
            options: [
              current[0],
              { ...current[1], values: current[1].values.filter(v => v.value !== 'M') },
            ],
          },
        });
        element.submit();
        const dialog = await asked(element);

        expect(lookups).to.have.length(1);
        expect(lookups[0].searchParams.get('option_values')).to.equal(
          optionValuesPattern({ size: 'M' })
        );
        expect(element.variantsToDelete.map(v => v.sku)).to.deep.equal(['TSHIRT-BLUE-M']);
        expect(byTestId(dialog, 'deleting').map(li => li.textContent)).to.have.length(1);
        expect(byTestId(dialog, 'deleting')[0].textContent).to.contain('TSHIRT-BLUE-M');

        byTestId(dialog, 'delete-confirm')[0].click();
        await waitUntil(() => element.in({ idle: { snapshot: 'clean' } }), '', { timeout: 5000 });

        // The API deletes the variants of a removed value as the product saves.
        expect(sent.map(line)).to.deep.equal(['PATCH /hapi/products/1']);
        expect((await variantsOf(router)).map(v => v.sku).sort()).to.deep.equal(
          ['TSHIRT-BLUE-M_L', 'TSHIRT-BLUE-S', 'TSHIRT-BLUE-XM', 'TSHIRT-RED-L'].sort()
        );
      });

      it('fetches nothing at save when no value or option is removed', async () => {
        const { element } = await load(1);
        const reads = recordReads(element);
        const sent = record(element);
        const [color, size] = optionsOf(element);

        element.tickCombination(naturalM);
        element.edit({
          definition: {
            ...element.form.definition,
            name: 'Foxy Tee 2',
            options: [
              { ...color, label: 'Colour', values: [...color.values, { value: 'Black' }] },
              size,
            ],
          },
        });
        await save(element);

        // Natural M, and Black in each size.
        expect(sent.map(line)).to.deep.equal([
          'PATCH /hapi/products/1',
          ...Array(5).fill('POST /hapi/products'),
        ]);
        // Counts ask for 1 at a time; the list, 20.
        expect(reads.filter(url => Number(url.searchParams.get('limit') ?? 20) > 20)).to.be.empty;
      });

      it('shows an error and saves nothing when the variants lookup fails, then saves on the next try', async () => {
        const { element } = await load(1);
        let failing = true;
        element.addEventListener(
          'fetch',
          evt => {
            const { request } = evt as FetchEvent;
            const url = new URL(request.url);
            const lookup =
              url.searchParams.has('option_values') && url.searchParams.get('limit') !== '1';
            if (!failing || request.method !== 'GET' || !lookup) return;
            (evt as FetchEvent).respondWith(Promise.resolve(new Response('{}', { status: 500 })));
          },
          { capture: true }
        );
        const sent = record(element);
        const [color, size] = optionsOf(element);
        element.edit({
          definition: {
            ...element.form.definition,
            options: [{ ...color, values: color.values.filter(v => v.value !== 'Red') }, size],
          },
        });

        element.submit();
        await waitUntil(() => element.status?.key === 'variants_lookup_failed', 'the error', {
          timeout: 5000,
        });
        await element.requestUpdate();
        expect(element.status!.type).to.equal('error');
        expect(byTestId(element.renderRoot, 'status')).to.have.length(1);
        expect(confirmation(element).open, 'not asked').to.be.false;
        expect(element.in('busy')).to.be.false;
        expect(sent).to.be.empty;

        failing = false;
        await save(element);
        expect(element.status).to.be.null;
        expect(sent.map(line)).to.deep.equal(['PATCH /hapi/products/1']);
        expect(element.in({ idle: { snapshot: 'clean' } })).to.be.true;
      });

      it('asks before deleting variants even when the product reads no variant count', async () => {
        const { element } = await load(1);
        element.data = { ...element.data!, variant_count: 0 };
        expect(element.form.variant_count).to.equal(0);
        const [color, size] = optionsOf(element);
        element.edit({
          definition: {
            ...element.form.definition,
            options: [{ ...color, values: color.values.filter(v => v.value !== 'Red') }, size],
          },
        });

        element.submit();
        const dialog = await asked(element);
        expect(byTestId(dialog, 'delete-confirm')).to.have.length(1);
        expect(element.variantsToDelete.map(v => v.sku)).to.deep.equal(['TSHIRT-RED-L']);
      });

      describe('with 100 variants', () => {
        /** Product 1 with 25 colours in 4 sizes, every combination made. */
        async function loadHundred() {
          const router = createRouter();
          const product = await getTestData<Data>('https://demo.api/hapi/products/1', router);
          const [color, size] = product.definition.options!;
          const others = Array.from({ length: 23 }, (_, i) => `Shade ${i + 3}`);
          const colours = ['Blue', 'Red', ...others];
          await patch(router, 1, {
            definition: {
              ...product.definition,
              options: [{ ...color, values: colours.map(value => ({ value })) }, size],
            },
          });
          const variants = 'https://demo.api/hapi/products?inherit_from_id=1&product_type=variant';
          for (const c of colours) {
            for (const { value: s } of size.values) {
              if ((c === 'Blue' && s === 'S') || (c === 'Red' && s === 'L')) continue;
              const sku = `TSHIRT-${c}-${s}`.toUpperCase().replace(/ /g, '');
              const body = JSON.stringify({ sku, option_values: { color: c, size: s } });
              await router.handleRequest(new Request(variants, { method: 'POST', body }))
                ?.handlerPromise;
            }
          }
          await patch(router, 1, { variant_count: 100 });

          const element = await fixture<AdminProductForm>(html`
            <foxy-admin-product-form
              href="https://demo.api/hapi/products/1"
              parent="https://demo.api/hapi/stores/0/products"
              @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
            >
            </foxy-admin-product-form>
          `);
          await waitUntil(() => element.in({ idle: 'snapshot' }), '', { timeout: 5000 });
          return { element, router };
        }

        async function saveAll(element: AdminProductForm, router: ReturnType<typeof createRouter>) {
          const sent = record(element);
          element.submit();
          const dialog = await asked(element);
          expect(byTestId(dialog, 'deleting')).to.have.length(20);
          expect(element.variantsToDelete).to.have.length(100);
          expect(element.variantLimitLeft).to.equal(250);
          expect(element.errors).to.not.include('combinations:v8n_too_many');
          byTestId(dialog, 'delete-confirm')[0].click();
          await waitUntil(() => element.in({ idle: { snapshot: 'clean' } }), 'saved', {
            timeout: 20000,
          });
          expect(sent.filter(r => r.method === 'DELETE')).to.have.length(100);
          expect(sent.filter(r => r.method === 'PATCH')).to.have.length(1);
          expect(sent.filter(r => r.method === 'POST')).to.be.empty;
          expect(await variantsOf(router)).to.be.empty;
        }

        it('saves an option swapped for another', async () => {
          const { element, router } = await loadHundred();
          const [color] = optionsOf(element);
          const fit = {
            name: 'fit',
            values: [{ value: 'Slim' }, { value: 'Regular' }, { value: 'Relaxed' }],
          };
          element.edit({ definition: { ...element.form.definition, options: [color, fit] } });
          await saveAll(element, router);
          expect(element.data!.definition.options!.map(o => o.name)).to.deep.equal([
            'color',
            'fit',
          ]);
        });

        it("saves a change of an option's name", async () => {
          const { element, router } = await loadHundred();
          const [color, size] = optionsOf(element);
          element.edit({
            definition: {
              ...element.form.definition,
              options: [color, { ...size, name: 'garment_size' }],
            },
          });
          await saveAll(element, router);
          expect(element.data!.definition.options!.map(o => o.name)).to.deep.equal([
            'color',
            'garment_size',
          ]);
        });
      });

      describe('adding an option to live variants', () => {
        const addMaterial = (element: AdminProductForm) =>
          element.edit({
            definition: {
              ...element.form.definition,
              options: [...optionsOf(element), material],
            },
          });

        const image = { src: 'https://example.com/blue.png', alt: 'Blue tee' };

        it('re-makes one combination per new value for each, carrying its own fields, once Save looks them up', async () => {
          const { element, router } = await load(1);
          await patch(router, 2, { definition: { price: '30.00', images: [image] } });

          addMaterial(element);
          expect(element.pendingCombinations, 'not known before Save').to.be.empty;

          element.submit();
          await asked(element);
          const pending = element.pendingCombinations;
          expect(pending).to.have.length(4);
          expect(pending.every(p => p.remade)).to.be.true;
          const fromBlueS = pending.filter(p => p.values.color === 'Blue');
          expect(fromBlueS).to.have.length(2);
          expect(fromBlueS.every(p => p.carry?.price === '30.00')).to.be.true;
          expect(element.variantsToDelete.map(v => v.sku).sort()).to.deep.equal([
            'TSHIRT-BLUE-S',
            'TSHIRT-RED-L',
          ]);
        });

        it('says how many variants the save re-makes, and lists none as deleted', async () => {
          const { element } = await load(1);
          // Tests run without translations, so show the options each string is given.
          Object.defineProperty(element, 't', {
            value: (key: string, options?: unknown) => key + JSON.stringify(options ?? {}),
          });
          addMaterial(element);
          element.submit();

          const dialog = await asked(element);
          const remade = byTestId(dialog, 'confirm-remade');
          expect(remade).to.have.length(1);
          expect(remade[0].textContent).to.contain('delete-variants.remade');
          expect(remade[0].textContent).to.contain('"from":2');
          expect(remade[0].textContent).to.contain('"to":4');
          expect(byTestId(dialog, 'deleting')).to.be.empty;
        });

        it('fetches every variant at save when an option is added, and re-makes each with its fields', async () => {
          const { element, router } = await load(1);
          await patch(router, 2, { definition: { price: '30.00', images: [image] } });
          const reads = recordReads(element);
          const sent = record(element);

          addMaterial(element);
          await save(element);

          const all = reads.filter(url => Number(url.searchParams.get('limit') ?? 20) > 20);
          expect(all).to.have.length(1);
          expect(all[0].searchParams.has('option_values')).to.be.false;

          expect(sent.slice(0, 2).map(line).sort()).to.deep.equal([
            'DELETE /hapi/products/2',
            'DELETE /hapi/products/3',
          ]);
          expect(sent.slice(2).map(line)).to.deep.equal([
            'PATCH /hapi/products/1',
            ...Array(4).fill('POST /hapi/products'),
          ]);

          const bodies = await Promise.all(sent.slice(3).map(request => request.json()));
          const blue = bodies.filter(body => body.option_values.color === 'Blue');
          expect(blue).to.have.length(2);
          expect(blue.every(body => body.definition?.price === '30.00')).to.be.true;
          expect(blue.every(body => body.definition?.images?.[0]?.src === image.src)).to.be.true;
          expect(bodies.every(body => !('stock_level' in body))).to.be.true;

          const made = await variantsOf(router);
          expect(made).to.have.length(4);
          expect(made.every(v => v.stock_level === null)).to.be.true;
          expect(element.pendingCombinations).to.be.empty;
        });

        it('brings deleted combinations back as pending when the product fails to save', async () => {
          const { element, router } = await load(1);
          await patch(router, 2, { definition: { price: '30.00' } });
          const sent = record(element, request => request.method === 'PATCH');

          addMaterial(element);
          element.submit();
          byTestId(await asked(element), 'delete-confirm')[0].click();
          await waitUntil(() => element.in('fail'), 'the save fails', { timeout: 5000 });

          expect(sent.map(line).sort()).to.deep.equal([
            'DELETE /hapi/products/2',
            'DELETE /hapi/products/3',
            'PATCH /hapi/products/1',
          ]);
          const pending = element.pendingCombinations;
          expect(pending).to.have.length(4);
          const fromBlueS = pending.filter(p => p.values.color === 'Blue');
          expect(fromBlueS.every(p => p.carry?.price === '30.00')).to.be.true;
          expect(await variantsOf(router)).to.be.empty;
        });

        it('refuses to save past the variant limit', async () => {
          const { element } = await load(1);
          const limit = LIMITS.variants;
          // Validation runs on the edit, so the limit is lowered before it.
          LIMITS.variants = 3;

          try {
            const sent = record(element);
            addMaterial(element);
            // The 2 saved variants go, and what they grow into isn't known before Save.
            expect(element.variantLimitLeft).to.equal(3);

            element.submit();
            // The 4 combinations that re-make them are.
            await waitUntil(() => element.variantLimitLeft === -1, 'looked up', { timeout: 5000 });
            await element.requestUpdate();
            await new Promise(resolve => setTimeout(resolve, 100));

            expect(element.errors).to.include('combinations:v8n_too_many');
            expect(confirmation(element).open, 'not asked').to.be.false;
            expect(sent).to.be.empty;
            expect(element.in({ idle: { snapshot: 'dirty' } })).to.be.true;
          } finally {
            LIMITS.variants = limit;
          }
        });

        it('counts the variants an added option deletes as gone, near the limit', async () => {
          const { element, router } = await load(1);
          await patch(router, 1, { variant_count: 249 });
          element.refresh();
          await waitUntil(() => element.data?.variant_count === 249, '', { timeout: 5000 });
          expect(element.variantLimitLeft).to.equal(1);

          addMaterial(element);
          expect(element.variantLimitLeft).to.equal(250);
          element.tickCombination({ color: 'Natural', size: 'M', material: 'Cotton' });
          expect(element.variantLimitLeft).to.equal(249);
        });

        it('leaves nothing pending once the option is removed again', async () => {
          const { element } = await load(1);
          addMaterial(element);
          element.edit({
            definition: {
              ...element.form.definition,
              options: optionsOf(element).filter(o => o.name !== 'material'),
            },
          });

          expect(element.pendingCombinations).to.be.empty;
          expect(element.variantsToDelete).to.be.empty;
        });

        it('keeps a re-made combination unticked through later edits', async () => {
          const { element } = await load(1);
          addMaterial(element);
          element.submit();
          await asked(element);
          const values = { color: 'Blue', size: 'S', material: 'Cotton' };
          element.untickCombination(values);
          expect(element.pendingCombinations).to.have.length(3);
          byTestId(confirmation(element).renderRoot, 'delete-cancel')[0].click();
          await waitUntil(() => !confirmation(element).open, 'closes', { timeout: 3000 });

          element.edit({
            definition: {
              ...element.form.definition,
              options: optionsOf(element).map(o =>
                o.name === 'material' ? { ...o, label: 'Fabric' } : o
              ),
            },
          });
          element.submit();
          await asked(element);

          expect(element.pendingCombinations).to.have.length(3);
          element.tickCombination(values);
          expect(element.pendingCombinations).to.have.length(4);
        });
      });

      describe('renaming a value', () => {
        const rename = (element: AdminProductForm, from: string, to: string) =>
          element.edit({
            definition: {
              ...element.form.definition,
              options: optionsOf(element).map(o =>
                o.name === 'color'
                  ? {
                      ...o,
                      values: o.values.map(v => (v.value === from ? { ...v, value: to } : v)),
                    }
                  : o
              ),
            },
          });

        it('re-makes the variants of a renamed value under the new name', async () => {
          const { element, router } = await load(1);
          await patch(router, 3, { definition: { price: '25.00', name: 'Red tee' } });
          const reads = recordReads(element);

          rename(element, 'Red', 'Crimson');
          expect(element.pendingCombinations, 'not known before Save').to.be.empty;
          element.submit();
          await asked(element);

          const lookups = reads.filter(
            url => url.searchParams.has('option_values') && url.searchParams.get('limit') !== '1'
          );
          expect(lookups.map(url => url.searchParams.get('option_values'))).to.deep.equal([
            optionValuesPattern({ color: 'Red' }),
          ]);
          expect(element.pendingCombinations).to.deep.equal([
            {
              values: { color: 'Crimson', size: 'L' },
              carry: { price: '25.00', name: 'Red tee', hidden: true },
              remade: true,
            },
          ]);
          expect(element.variantsToDelete.map(v => v.sku)).to.deep.equal(['TSHIRT-RED-L']);

          const sent = record(element);
          byTestId(confirmation(element).renderRoot, 'delete-confirm')[0].click();
          await waitUntil(() => element.in({ idle: { snapshot: 'clean' } }), '', { timeout: 5000 });
          const body = await sent.find(request => request.method === 'POST')!.json();
          expect(body.option_values).to.deep.equal({ color: 'Crimson', size: 'L' });
          expect(body.hidden).to.be.true;
          expect(body.definition).to.deep.equal({ price: '25.00', name: 'Red tee' });
        });

        it('does nothing for a change of case alone', async () => {
          const { element } = await load(1);
          rename(element, 'Blue', 'blue');

          expect(element.pendingCombinations).to.be.empty;
          expect(element.variantsToDelete).to.be.empty;
          expect(element.errors).to.not.include('options:v8n_confirm_delete');
        });
      });

      it('counts the variants left under the limit', async () => {
        const { element } = await load(1);
        expect(element.variantLimitLeft).to.equal(248);

        element.tickCombination(naturalM);
        expect(element.variantLimitLeft).to.equal(247);

        const limit = LIMITS.variants;
        LIMITS.variants = 4;
        try {
          const fresh = (await load(1)).element;
          expect(fresh.variantLimitLeft).to.equal(2);
          fresh.tickCombinations([
            naturalM,
            { color: 'Natural', size: 'L' },
            { color: 'Red', size: 'S' },
          ]);
          expect(fresh.pendingCombinations, 'all or none').to.be.empty;
        } finally {
          LIMITS.variants = limit;
        }
      });

      it('counts the variants a removed value deletes as gone', async () => {
        const { element } = await load(1);
        const [color, size] = optionsOf(element);
        element.edit({
          definition: {
            ...element.form.definition,
            options: [{ ...color, values: color.values.filter(v => v.value !== 'Red') }, size],
          },
        });
        await element.updateComplete;
        // Red L is the one variant using Red.
        await waitUntil(() => element.variantLimitLeft === 249, 'counted', { timeout: 5000 });
      });

      it('makes ticked combinations after the product saves', async () => {
        const { element, router } = await load(1);
        const sent = record(element);
        const options = optionsOf(element);

        element.tickCombination(naturalM);
        element.edit({ definition: { ...element.form.definition, name: 'Foxy Tee 2' } });
        await save(element);

        expect(sent.map(line)).to.deep.equal(['PATCH /hapi/products/1', 'POST /hapi/products']);
        const query = new URL(sent[1].url).searchParams;
        expect(query.get('inherit_from_id')).to.equal('1');
        expect(query.get('product_type')).to.equal('variant');

        const body = await sent[1].json();
        const sku = skuForCombination(defaultSkuPattern(options), 'TSHIRT', options, naturalM);
        expect(body).to.deep.equal({ sku, option_values: naturalM });
        expect(element.pendingCombinations).to.be.empty;
        await element.updateComplete;
        expect(element.in({ idle: { snapshot: 'clean' } }), 'nothing left to save').to.be.true;
        expect((await variantsOf(router)).map(v => v.sku).sort()).to.deep.equal(
          [sku, 'TSHIRT-BLUE-S', 'TSHIRT-RED-L'].sort()
        );
      });

      it('treats a combination that already exists as made', async () => {
        const { element } = await load(1);
        const duplicate = new Response(
          JSON.stringify({
            _embedded: {
              'fx:errors': [
                {
                  logref: 'id-1',
                  message:
                    'The option values {"color":"Blue","size":"S"} are the same as the variant TSHIRT-BLUE-S.',
                },
              ],
            },
          }),
          { status: 400 }
        );
        const sent = record(element, request => request.method === 'POST' && duplicate);

        element.tickCombination({ color: 'Blue', size: 'S' });
        expect(element.pendingCombinations).to.have.length(1);
        await save(element);

        expect(sent.map(line)).to.deep.equal(['POST /hapi/products']);
        expect(element.failedCombinations).to.be.empty;
        expect(element.pendingCombinations).to.be.empty;
        await element.updateComplete;
        expect(element.in({ idle: { snapshot: 'clean' } })).to.be.true;
      });

      it('uses the edited SKU pattern', async () => {
        const { element } = await load(1);
        const sent = record(element);
        element.skuPattern = '{parent}/{size}/{color}';
        element.tickCombination(naturalM);
        await save(element);

        expect(sent.map(line)).to.deep.equal(['POST /hapi/products']);
        expect((await sent[0].json()).sku).to.equal('TSHIRT/M/NAT');
      });

      it("keeps a combination it couldn't make pending, and makes only that on the next save", async () => {
        const { element, router } = await load(1);
        let failing = true;
        let posts = 0;
        const sent = record(element, request => {
          if (request.method !== 'POST') return false;
          posts++;
          return failing && posts === 2;
        });
        const naturalL = { color: 'Natural', size: 'L' };

        element.tickCombinations([naturalM, naturalL]);
        element.edit({ definition: { ...element.form.definition, name: 'Foxy Tee 2' } });
        await save(element);

        expect(element.data!.definition.name).to.equal('Foxy Tee 2');
        await element.updateComplete;
        expect(element.in({ idle: { snapshot: 'dirty' } }), 'Save to try again').to.be.true;
        expect(element.hiddenSelector.matches('submit', true)).to.be.false;
        expect(element.failedCombinations).to.deep.equal(['Natural (undyed), L']);
        expect(element.pendingCombinations).to.deep.equal([{ values: naturalL }]);
        expect(await variantsOf(router)).to.have.length(3);

        failing = false;
        sent.length = 0;
        await save(element);

        expect(sent.map(line)).to.deep.equal(['POST /hapi/products']);
        expect((await sent[0].json()).option_values).to.deep.equal(naturalL);
        expect(element.failedCombinations).to.be.empty;
        expect(element.pendingCombinations).to.be.empty;
        expect(await variantsOf(router)).to.have.length(4);
      });

      it('reads the product again, not every variant, when a variant is deleted elsewhere', async () => {
        const { element, router } = await load(1);
        const reads = recordReads(element);
        const link = element.data!._links['fx:product_variants'].href;
        const href = 'https://demo.api/hapi/products/3';
        const patch = { method: 'PATCH', body: JSON.stringify({ variant_count: 1 }) };

        await router.handleRequest(new Request(href, { method: 'DELETE' }))?.handlerPromise;
        await router.handleRequest(new Request(element.href, patch))?.handlerPromise;
        // What the variant's own dialog tells the others after deleting it.
        NucleonElement.Rumour(element.group).share({ source: href, data: null, related: [link] });

        await waitUntil(() => element.data!.variant_count === 1, '', { timeout: 5000 });
        expect(element.variantLimitLeft).to.equal(249);
        expect(
          reads.filter(url => Number(url.searchParams.get('limit') ?? 20) > 20),
          'not loaded'
        ).to.be.empty;
      });

      it('reads the product again once for shares made while it saves', async () => {
        const { element, router } = await load(1);
        let release: () => void = () => undefined;
        const held = new Promise<void>(resolve => (release = resolve));
        element.addEventListener(
          'fetch',
          evt => {
            const { request } = evt as FetchEvent;
            if (request.method !== 'PATCH') return;
            const copy = request.clone();
            (evt as FetchEvent).respondWith(
              held.then(() => router.handleRequest(copy)!.handlerPromise)
            );
          },
          { capture: true }
        );
        let refreshes = 0;
        const refresh = element.refresh.bind(element);
        Object.defineProperty(element, 'refresh', {
          configurable: true,
          value: () => {
            refreshes++;
            return refresh();
          },
        });

        element.edit({ definition: { ...element.form.definition, name: 'Foxy Tee 2' } });
        element.submit();
        await waitUntil(() => element.in('busy'), '', { timeout: 5000 });
        const link = element.data!._links['fx:product_variants'].href;
        for (const source of [
          'https://demo.api/hapi/products/2',
          'https://demo.api/hapi/products/3',
        ]) {
          NucleonElement.Rumour(element.group).share({ source, data: null, related: [link] });
        }
        expect(refreshes, 'not while busy').to.equal(0);

        release();
        await waitUntil(() => element.in('idle') && refreshes > 0, '', { timeout: 5000 });
        await new Promise(resolve => setTimeout(resolve, 100));
        expect(refreshes).to.equal(1);
      });

      it('offers Save and Undo for a tick alone', async () => {
        const { element } = await load(1);
        expect(element.hiddenSelector.matches('submit', true)).to.be.true;

        element.tickCombination(naturalM);
        expect(element.in({ idle: { snapshot: 'dirty' } })).to.be.true;
        expect(element.hiddenSelector.matches('submit', true)).to.be.false;
        expect(element.hiddenSelector.matches('undo', true)).to.be.false;

        element.untickCombination(naturalM);
        expect(element.in({ idle: { snapshot: 'clean' } }), 'nothing left to save').to.be.true;

        element.tickCombination(naturalM);
        element.undo();
        expect(element.pendingCombinations).to.be.empty;
        expect(element.in({ idle: { snapshot: 'clean' } })).to.be.true;
      });

      it("won't save combinations with a SKU pattern that doesn't fit the options", async () => {
        const { element } = await load(1);
        const sent = record(element);
        element.tickCombination(naturalM);
        element.skuPattern = '{nope}';
        element.submit();
        await element.requestUpdate();

        expect(element.errors).to.include('combinations:v8n_pattern_placeholder');
        expect(element.in('busy')).to.be.false;
        expect(sent).to.be.empty;
      });

      it('drops pending changes when the data of another product is set', async () => {
        const { element, router } = await load(1);
        element.tickCombination(naturalM);

        element.data = await getTestData<Data>('https://demo.api/hapi/products/0', router);

        expect(element.pendingCombinations).to.be.empty;
      });

      it('drops pending changes and the SKU pattern when another product loads', async () => {
        const { element } = await load(1);
        element.tickCombination(naturalM);
        element.skuPattern = '{parent}-{color}-{size}';

        element.href = 'https://demo.api/hapi/products/0';

        expect(element.pendingCombinations).to.be.empty;
        expect(element.skuPattern).to.equal('');
      });

      it('clears pending changes and the SKU pattern on undo and discard', async () => {
        const { element } = await load(1);

        for (const clear of [() => element.undo(), () => element.discard()]) {
          element.tickCombination(naturalM);
          element.skuPattern = '{parent}-{color}-{size}';
          clear();

          expect(element.pendingCombinations).to.be.empty;
          expect(element.skuPattern).to.equal('');
          expect(element.hasChanges).to.be.false;
        }
      });

      it('keeps a tick whose variant is made elsewhere, and reads the product again', async () => {
        const { element, router } = await load(1);
        element.tickCombination(naturalM);
        const variants = element.data!._links['fx:product_variants'].href;

        const body = JSON.stringify({ sku: 'TSHIRT-NAT-M', option_values: naturalM });
        await router.handleRequest(new Request(variants, { method: 'POST', body }))?.handlerPromise;
        const patch = { method: 'PATCH', body: JSON.stringify({ variant_count: 3 }) };
        await router.handleRequest(new Request(element.href, patch))?.handlerPromise;
        // What the variant's own dialog tells the others after making it.
        NucleonElement.Rumour(element.group).share({
          source: 'https://nucleon.element/void',
          data: null,
          related: [variants],
        });

        await waitUntil(() => element.data!.variant_count === 3, '', { timeout: 5000 });
        // The API refuses the duplicate on save, which the form takes as made.
        expect(element.pendingCombinations).to.have.length(1);
      });

      it('edits the SKU pattern in the options box, showing only what is wrong with it', async () => {
        const { element } = await load(1);
        const options = (await control(
          element,
          'foxy-internal-admin-product-form-options-control'
        ))!;
        await settle(element, options);
        const error = () => byTestId(options.renderRoot, 'sku-pattern-error')[0];
        const field = byTestId(options.renderRoot, 'sku-pattern')[0] as Control;
        await field.updateComplete;
        const input = field.renderRoot.querySelector('input')!;
        const type = async (value: string) => {
          input.value = value;
          input.dispatchEvent(new InputEvent('input'));
          await settle(element, options);
        };

        await type('{parent}/{size}/{color}');
        expect(element.skuPattern).to.equal('{parent}/{size}/{color}');
        expect(error()).to.not.exist;
        // No example SKU under the field.
        expect(field.parentElement!.textContent!.trim()).to.equal('');

        await type('{parent}-{size}');
        expect(error().textContent).to.contain('v8n_pattern_ambiguous');
      });

      describe('new on save', () => {
        type Row = HTMLElement & { data: Data | null };
        type List = HTMLElement & {
          renderRoot: ShadowRoot;
          limit: number;
          bulkActions: { name: string; onClick: (selection: Data[]) => Promise<void> }[];
        };
        type Switch = HTMLElement & {
          getValue: () => boolean;
          setValue: (on: boolean) => void;
        };

        const pendingList = (element: AdminProductForm) =>
          element.renderRoot.querySelector<List>('[data-testid="pending-list"]');
        const makeNew = (element: AdminProductForm) =>
          element.renderRoot.querySelector<Switch>('[data-testid="make-new"]');
        const pageOf = (list: List) =>
          list.renderRoot.querySelector('foxy-collection-page') as HTMLElement & {
            renderRoot: ShadowRoot;
            data: { total_items: number; _links: { next: { href: string } } } | null;
          };
        const rowsOf = (list: List | null) =>
          Array.from(
            (list && pageOf(list)?.renderRoot.querySelectorAll<Row>('foxy-admin-product-card')) ??
              []
          ).filter(row => row.data);

        /** Waits for the pending list to show `count` rows. */
        async function rows(element: AdminProductForm, count: number) {
          await element.requestUpdate();
          await waitUntil(() => rowsOf(pendingList(element)).length === count, `${count} rows`, {
            timeout: 5000,
          });
          return rowsOf(pendingList(element));
        }

        const addValues = (element: AdminProductForm, name: string, ...values: string[]) =>
          element.edit({
            definition: {
              ...element.form.definition,
              options: optionsOf(element).map(o =>
                o.name === name
                  ? { ...o, values: [...o.values, ...values.map(value => ({ value }))] }
                  : o
              ),
            },
          });

        const in3XL = (color: string) => ({ color, size: '3XL' });

        it('makes the new combinations of an added value by default', async () => {
          const { element } = await load(1);
          expect(pendingList(element)).to.not.exist;

          addValues(element, 'size', '3XL');
          expect(element.pendingCombinations).to.deep.equal(
            ['Blue', 'Red', 'Natural'].map(color => ({ values: in3XL(color) }))
          );

          const listed = await rows(element, 3);
          const list = pendingList(element)!;
          expect(list).to.have.attribute('infer', 'pending-list');
          expect(list).to.have.attribute('first', 'foxy://admin-product-form/pending');
          expect(list).to.have.attribute('item', 'foxy-admin-product-card');
          expect(list).to.have.attribute('hide-create-button');
          expect(list).to.not.have.attribute('form');
          expect(list.limit).to.equal(20);

          const options = optionsOf(element);
          const blue = in3XL('Blue');
          const row = listed[0].data!;
          expect(row._links.self.href).to.equal(
            `foxy://admin-product-form/pending/${encodeURIComponent(combinationKey(blue))}`
          );
          expect(row.sku).to.equal(
            skuForCombination(defaultSkuPattern(options), 'TSHIRT', options, blue)
          );
          expect(row.option_values).to.deep.equal(blue);
          expect(row.definition.name).to.equal('Foxy Tee');
          expect(row.definition.images).to.deep.equal([element.form.definition!.images![0]]);

          element.skuPattern = '{parent}/{size}/{color}';
          await element.requestUpdate();
          await waitUntil(
            () => rowsOf(pendingList(element))[0]?.data?.sku === 'TSHIRT/3XL/BLU',
            'rows follow the pattern',
            { timeout: 5000 }
          );
        });

        it('makes none when the switch is off, and makes them again when on', async () => {
          const { element } = await load(1);
          addValues(element, 'size', '3XL');
          await element.requestUpdate();
          expect(makeNew(element)!.getValue()).to.be.true;

          makeNew(element)!.setValue(false);
          await element.requestUpdate();
          expect(element.pendingCombinations).to.be.empty;
          expect(pendingList(element)).to.not.exist;
          expect(makeNew(element)!.getValue()).to.be.false;
          expect(element.hasChanges, 'the value is still added').to.be.true;

          makeNew(element)!.setValue(true);
          await element.requestUpdate();
          expect(element.pendingCombinations).to.have.length(3);
          await rows(element, 3);
        });

        it('turns the switch back on after undo', async () => {
          const { element } = await load(1);
          addValues(element, 'size', '3XL');
          await element.requestUpdate();
          makeNew(element)!.setValue(false);
          element.undo();
          addValues(element, 'size', '3XL');
          await element.requestUpdate();
          expect(makeNew(element)!.getValue()).to.be.true;
          expect(element.pendingCombinations).to.have.length(3);
        });

        it('hides the switch when nothing new would be made', async () => {
          const { element } = await load(1);
          const [color, size] = optionsOf(element);
          const edits = [
            { name: 'Foxy Tee 2' },
            { options: [color, { ...size, label: 'Fit' }] },
            // A rename re-makes the variants of the old value instead.
            {
              options: [
                {
                  ...color,
                  values: color.values.map(v =>
                    v.value === 'Red' ? { ...v, value: 'Crimson' } : v
                  ),
                },
                size,
              ],
            },
            { options: [{ ...color, values: color.values.filter(v => v.value !== 'Red') }, size] },
            {
              options: [
                {
                  ...color,
                  values: color.values.map(v => ({ ...v, value: v.value.toUpperCase() })),
                },
                size,
              ],
            },
          ];

          for (const edit of edits) {
            element.edit({ definition: { ...element.data!.definition, ...edit } });
            await element.requestUpdate();
            expect(makeNew(element), JSON.stringify(edit)).to.not.exist;
            expect(byTestId(element.renderRoot, 'make-new-too-many')).to.be.empty;
            expect(element.pendingCombinations).to.be.empty;
          }
        });

        it("doesn't build combinations that can't fit", async () => {
          const router = createRouter();
          const element = await fixture<AdminProductForm>(html`
            <foxy-admin-product-form
              parent="https://demo.api/hapi/products"
              @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
            >
            </foxy-admin-product-form>
          `);
          // Tests run without translations, so show the options each string is given.
          Object.defineProperty(element, 't', {
            value: (key: string, options?: unknown) => key + JSON.stringify(options ?? {}),
          });
          const options = ['a', 'b', 'c'].map(name => ({
            name,
            values: Array.from({ length: 100 }, (_, i) => ({ value: `${name}${i + 1}` })),
          }));

          const started = performance.now();
          element.edit({ sku: 'BIG', definition: { name: 'Big', options } });
          await element.requestUpdate();
          const took = performance.now() - started;

          expect(makeNew(element)).to.not.exist;
          const note = byTestId(element.renderRoot, 'make-new-too-many');
          expect(note).to.have.length(1);
          expect(note[0].textContent).to.contain('"count":1000000');
          expect(note[0].textContent).to.contain('"left":250');
          expect(element.pendingCombinations).to.be.empty;
          expect(pendingList(element)).to.not.exist;
          expect(took).to.be.below(500);
        });

        it('makes every combination of a new product when they fit', async () => {
          const router = createRouter();
          const element = await fixture<AdminProductForm>(html`
            <foxy-admin-product-form
              parent="https://demo.api/hapi/products"
              @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
            >
            </foxy-admin-product-form>
          `);
          const options = [
            { name: 'color', values: [{ value: 'Red' }, { value: 'Blue' }] },
            { name: 'size', values: [{ value: 'S' }, { value: 'M' }, { value: 'L' }] },
          ];
          element.edit({ sku: 'MUG', definition: { name: 'Mug', options } });
          await element.requestUpdate();
          expect(makeNew(element)).to.exist;
          expect(element.pendingCombinations).to.have.length(6);
        });

        it('remembers "don\'t make" until the value changes', async () => {
          const { element } = await load(1);
          addValues(element, 'size', '3XL');
          const listed = await rows(element, 3);

          const swipe = listed[0].closest('foxy-swipe-actions')!;
          const action = swipe.querySelector<HTMLElement>('[data-testclass="action"]')!;
          expect(action.querySelector('foxy-i18n')).to.have.attribute('key', 'dont_make');
          action.click();
          expect(element.pendingCombinations.map(p => p.values.color)).to.deep.equal([
            'Red',
            'Natural',
          ]);
          const left = await rows(element, 2);

          const list = pendingList(element)!;
          expect(list.bulkActions.map(a => a.name)).to.deep.equal(['dont_make']);
          await list.bulkActions[0].onClick([left[0].data!]);
          expect(element.pendingCombinations).to.deep.equal([{ values: in3XL('Natural') }]);

          makeNew(element)!.setValue(false);
          makeNew(element)!.setValue(true);
          expect(element.pendingCombinations, 'not back on a toggle').to.have.length(1);

          addValues(element, 'color', 'Black');
          expect(element.pendingCombinations, 'Black in 5 sizes, Natural in 3XL').to.have.length(6);

          const renamed = optionsOf(element).map(o =>
            o.name === 'size'
              ? { ...o, values: o.values.map(v => (v.value === '3XL' ? { value: 'XXXL' } : v)) }
              : o
          );
          element.edit({ definition: { ...element.form.definition, options: renamed } });
          expect(element.pendingCombinations, 'back once 3XL changes').to.have.length(8);
        });

        it('makes a declined combination again when it is added one by one', async () => {
          const { element } = await load(1);
          addValues(element, 'size', '3XL');
          element.untickCombination(in3XL('Blue'));
          await element.requestUpdate();
          makeNew(element)!.setValue(false);
          element.tickCombination(in3XL('Blue'));
          expect(element.pendingCombinations).to.deep.equal([{ values: in3XL('Blue') }]);
        });

        it('takes options that have no values yet, or a value not typed in', async () => {
          const { element } = await load(1);
          const [color, size] = optionsOf(element);
          const edits = [
            [color, size, { name: 'fit' }],
            [color, { ...size, values: [...size.values, {}] }],
          ] as unknown as NonNullable<Data['definition']['options']>[];

          for (const options of edits) {
            element.edit({ definition: { ...element.form.definition, options } });
            await element.requestUpdate();
            expect(element.pendingCombinations).to.be.empty;
          }
        });

        it('lists the saved variants first, then the variants to make above the switch', async () => {
          const { element } = await load(1);
          addValues(element, 'size', '3XL');
          await element.requestUpdate();
          const section = element.renderRoot.querySelector('[data-testid="section-variants"]')!;
          const order = ['variants-list', 'pending-list', 'make-new'].map(
            id => section.querySelector(`[data-testid="${id}"]`)!
          );
          order.forEach((node, index) => expect(node, `${index}`).to.exist);
          for (let i = 1; i < order.length; i++) {
            const follows = order[i - 1].compareDocumentPosition(order[i]);
            expect(follows & Node.DOCUMENT_POSITION_FOLLOWING, `${i}`).to.be.ok;
          }
        });

        it('fits the new combinations in the room the removed values leave', async () => {
          const { element, router } = await load(1);
          Object.defineProperty(element, 't', {
            value: (key: string, options?: unknown) => key + JSON.stringify(options ?? {}),
          });
          // Taken as how many variants use M, which the demo API has none of.
          let usingM = 3;
          element.addEventListener(
            'fetch',
            evt => {
              const url = new URL((evt as FetchEvent).request.url);
              if (url.searchParams.get('option_values') !== optionValuesPattern({ size: 'M' }))
                return;
              const body = JSON.stringify({ total_items: usingM });
              (evt as FetchEvent).respondWith(Promise.resolve(new Response(body)));
            },
            { capture: true }
          );
          await patch(router, 1, { variant_count: 250 });
          element.refresh();
          await waitUntil(() => element.data?.variant_count === 250, '', { timeout: 5000 });

          const [color, size] = optionsOf(element);
          element.edit({
            definition: {
              ...element.form.definition,
              options: [
                color,
                { ...size, values: [...size.values.filter(v => v.value !== 'M'), { value: 'XL' }] },
              ],
            },
          });
          await waitUntil(() => !!makeNew(element), 'the 3 XLs fit where the 3 Ms were', {
            timeout: 5000,
          });
          expect(element.pendingCombinations).to.have.length(3);

          usingM = 2;
          element.discard();
          await element.updateComplete;
          element.edit({
            definition: {
              ...element.form.definition,
              options: [
                color,
                { ...size, values: [...size.values.filter(v => v.value !== 'M'), { value: 'XL' }] },
              ],
            },
          });
          await waitUntil(() => byTestId(element.renderRoot, 'make-new-too-many').length > 0, '', {
            timeout: 5000,
          });
          expect(makeNew(element)).to.not.exist;
          const note = byTestId(element.renderRoot, 'make-new-too-many')[0];
          expect(note.textContent).to.contain('"count":3');
          expect(note.textContent).to.contain('"left":2');
          expect(element.pendingCombinations).to.be.empty;
        });

        it('stops the save at Save, showing the too-many note, when the lookup leaves no room for the new combinations shown', async () => {
          const { element, router } = await load(1);
          Object.defineProperty(element, 't', {
            value: (key: string, options?: unknown) => key + JSON.stringify(options ?? {}),
          });
          // Taken as how many variants use Blue, of which the demo API has one: the room the lookup
          // leaves is one short of the 39 combinations shown before it.
          element.addEventListener(
            'fetch',
            evt => {
              const url = new URL((evt as FetchEvent).request.url);
              const pattern = optionValuesPattern({ color: 'Blue' });
              if (url.searchParams.get('option_values') !== pattern) return;
              if (url.searchParams.get('limit') !== '1') return;
              const body = JSON.stringify({ total_items: 29 });
              (evt as FetchEvent).respondWith(Promise.resolve(new Response(body)));
            },
            { capture: true }
          );
          await patch(router, 1, { variant_count: 240 });
          element.refresh();
          await waitUntil(() => element.data?.variant_count === 240, '', { timeout: 5000 });

          const [color, size] = optionsOf(element);
          const sizes = Array.from({ length: 13 }, (_, i) => ({ value: `${i + 3}XL` }));
          element.edit({
            definition: {
              ...element.form.definition,
              options: [
                {
                  ...color,
                  values: color.values.map(v => (v.value === 'Blue' ? { value: 'Navy' } : v)),
                },
                { ...size, values: [...size.values, ...sizes] },
              ],
            },
          });
          await waitUntil(() => !!makeNew(element), 'the 39 fit where the 29 were', {
            timeout: 5000,
          });

          element.submit();
          await waitUntil(
            () => !!(element as unknown as { __lookup: unknown }).__lookup,
            'looked up',
            {
              timeout: 5000,
            }
          );
          await new Promise(resolve => setTimeout(resolve, 300));
          await element.requestUpdate();

          expect(confirmation(element).open, 'not asked').to.be.false;
          const note = byTestId(element.renderRoot, 'make-new-too-many')[0];
          expect(note.textContent).to.contain('"count":39');
          expect(note.textContent).to.contain('"left":38');
        });

        it('pages the pending list 20 at a time', async () => {
          const { element } = await load(1);
          addValues(element, 'size', ...Array.from({ length: 15 }, (_, i) => `${i + 3}XL`));
          expect(element.pendingCombinations).to.have.length(45);

          await rows(element, 20);
          const page = pageOf(pendingList(element)!);
          expect(page.data!.total_items).to.equal(45);
          expect(new URL(page.data!._links.next.href).searchParams.get('offset')).to.equal('20');

          const pagination = pendingList(element)!.renderRoot.querySelector('foxy-pagination') as
            | (HTMLElement & { renderRoot: ShadowRoot })
            | null;
          const buttons = Array.from(
            pagination!.renderRoot.querySelectorAll<HTMLElement>('foxy-internal-button')
          );
          const last = buttons.find(b => b.querySelector('[key="last"]'))!;
          last.click();
          await rows(element, 5);
        });

        it('counts pending as an unsaved change', async () => {
          const { element } = await load(1);
          expect(element.hasChanges).to.be.false;
          element.tickCombination(naturalM);
          expect(element.hasChanges).to.be.true;
          element.untickCombination(naturalM);
          expect(element.hasChanges).to.be.false;

          addValues(element, 'size', '3XL');
          expect(element.pendingCombinations).to.have.length(3);
          expect(element.hasChanges).to.be.true;
        });

        it('saves pending combinations on a new product', async () => {
          const router = createRouter();
          const element = await fixture<AdminProductForm>(html`
            <foxy-admin-product-form
              parent="https://demo.api/hapi/products"
              @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
            >
            </foxy-admin-product-form>
          `);
          const sent = record(element);
          const options = [{ name: 'color', values: [{ value: 'Red' }, { value: 'Blue' }] }];
          element.edit({ sku: 'MUG', definition: { name: 'Mug', options } });
          expect(element.pendingCombinations).to.have.length(2);

          element.submit();
          await waitUntil(
            () => element.in({ idle: 'snapshot' }) && !element.combinationsSaving,
            '',
            {
              timeout: 5000,
            }
          );

          expect(sent.map(line)).to.deep.equal(Array(3).fill('POST /hapi/products'));
          const id = Number(new URL(element.href).pathname.split('/').pop());
          expect(new URL(sent[1].url).searchParams.get('inherit_from_id')).to.equal(String(id));
          const skus = ['Red', 'Blue'].map(color =>
            skuForCombination(defaultSkuPattern(options), 'MUG', options, { color })
          );
          expect((await variantsOf(router, id)).map(v => v.sku).sort()).to.deep.equal(skus.sort());
          expect(element.pendingCombinations).to.be.empty;
        });

        it('makes added values of a saved product on save', async () => {
          const { element, router } = await load(1);
          const sent = record(element);
          addValues(element, 'size', '3XL');
          await save(element);

          expect(sent.map(line)).to.deep.equal([
            'PATCH /hapi/products/1',
            ...Array(3).fill('POST /hapi/products'),
          ]);
          expect(await variantsOf(router)).to.have.length(5);
          expect(element.pendingCombinations).to.be.empty;
          await element.updateComplete;
          expect(element.in({ idle: { snapshot: 'clean' } })).to.be.true;
        });

        describe('add variants', () => {
          type AddDialog = LitElement & {
            open: boolean;
            renderRoot: ShadowRoot;
            saveDisabled: boolean;
            hide: (cancelled?: boolean) => Promise<void>;
          };

          // The list's Create button, or a new product's own row, which has no list.
          const trigger = (element: AdminProductForm) =>
            element.renderRoot
              .querySelector<HTMLElement & { renderRoot: ShadowRoot }>(
                '[data-testid="variants-list"]'
              )
              ?.renderRoot.querySelector('foxy-i18n[key="create_button_text"]')
              ?.closest<HTMLElement>('foxy-internal-button') ??
            element.renderRoot.querySelector<HTMLElement>('[data-testid="add-variants"]');
          const dialog = (element: AdminProductForm) =>
            element.renderRoot.querySelector<AddDialog>('[data-testid="add-variants-dialog"]')!;
          const chips = (element: AdminProductForm, name?: string) =>
            Array.from(
              dialog(element).renderRoot.querySelectorAll<HTMLButtonElement>(
                '[data-testid="add-variants-chip"]'
              )
            ).filter(chip => !name || chip.dataset.option === name);
          const chip = (element: AdminProductForm, name: string, value: string) =>
            chips(element, name).find(c => c.dataset.value === value)!;
          const submit = (element: AdminProductForm) =>
            dialog(element).renderRoot.querySelector<HTMLElement>('[data-testid="save-button"]')!;
          const result = (element: AdminProductForm) =>
            byTestId(element.renderRoot, 'add-variants-result')[0];

          const open = async (element: AdminProductForm) => {
            await element.requestUpdate();
            trigger(element)!.click();
            await waitUntil(() => dialog(element).open, 'the dialog', { timeout: 3000 });
            await dialog(element).updateComplete;
          };
          // The dialog redraws after the form has, so wait for both.
          const settle = async (element: AdminProductForm) => {
            await element.updateComplete;
            await dialog(element).updateComplete;
          };
          const pick = async (element: AdminProductForm, name: string, ...values: string[]) => {
            if (!dialog(element).open) await open(element);
            for (const value of values) {
              chip(element, name, value).click();
              await settle(element);
            }
          };

          it("hides the list's Create button when there is nothing to pick", async () => {
            const { element } = await load(1);
            expect(trigger(element)).to.exist;
            element.edit({
              definition: {
                ...element.form.definition,
                options: element.form.definition!.options!.map(o => ({ ...o, values: [] })),
              },
            });
            await settle(element);
            expect(trigger(element)).to.not.exist;
          });

          it('labels each group and value as the shopper sees them', async () => {
            const { element } = await load(1);
            const definition = JSON.parse(
              JSON.stringify(element.form.definition)
            ) as ProductDefinition;
            const size = definition.options!.find(o => o.name === 'size')!;
            size.label = 'Shirt size';
            size.values[0].label = 'Small (S)';
            element.edit({ definition });
            await open(element);

            const groups = Array.from(
              dialog(element).renderRoot.querySelectorAll<HTMLElement>('[role="group"]')
            );
            const sizes = groups.find(g => g.querySelector('[data-option="size"]'))!;
            const heading = dialog(element).renderRoot.getElementById(
              sizes.getAttribute('aria-labelledby')!
            )!;
            expect(heading.textContent!.trim()).to.equal('Shirt size');
            expect(chip(element, 'size', size.values[0].value).textContent).to.contain('Small (S)');
            expect(chip(element, 'size', size.values[1].value).textContent).to.contain(
              size.values[1].value
            );
          });

          it("opens a dialog from the list's Create button, and lists each option as a group of chips", async () => {
            const { element } = await load(1);
            await element.requestUpdate();
            expect(trigger(element)).to.exist;
            expect(dialog(element)).to.have.attribute('infer', 'add-variants');
            expect(dialog(element).open).to.be.false;

            await open(element);
            expect(chips(element, 'color').map(c => c.dataset.value)).to.deep.equal([
              'Blue',
              'Red',
              'Natural',
            ]);
            expect(chips(element, 'size').length).to.be.greaterThan(1);
            expect(chips(element).every(c => c.getAttribute('aria-pressed') === 'false')).to.be
              .true;
          });

          it('sets aria-pressed and the count when a chip is clicked', async () => {
            const { element } = await load(1);
            Object.defineProperty(element, 't', {
              value: (key: string, options?: unknown) => key + JSON.stringify(options ?? {}),
            });
            await open(element);
            const count = () => byTestId(element.renderRoot, 'add-variants-count')[0].textContent!;
            expect(count()).to.contain('"count":0');

            await pick(element, 'size', 'S');
            await pick(element, 'color', 'Blue', 'Red');
            expect(chip(element, 'size', 'S')).to.have.attribute('aria-pressed', 'true');
            expect(chip(element, 'size', 'M')).to.have.attribute('aria-pressed', 'false');
            expect(count()).to.contain('"count":2');

            chip(element, 'color', 'Red').click();
            await settle(element);
            expect(chip(element, 'color', 'Red')).to.have.attribute('aria-pressed', 'false');
            expect(count()).to.contain('"count":1');
          });

          it('disables Add until something is picked', async () => {
            const { element } = await load(1);
            await open(element);
            expect(submit(element)).to.have.attribute('disabled');
            await pick(element, 'size', 'S');
            expect(submit(element)).to.have.attribute('disabled');
            await pick(element, 'color', 'Blue');
            expect(submit(element)).to.not.have.attribute('disabled');
            chip(element, 'color', 'Blue').click();
            await settle(element);
            expect(submit(element)).to.have.attribute('disabled');
          });

          it('disables the button and the chips while the form is disabled', async () => {
            const { element } = await load(1);
            await open(element);
            expect(chips(element).every(c => !c.disabled)).to.be.true;
            element.disabled = true;
            await settle(element);
            expect(trigger(element)).to.have.attribute('disabled');
            expect(chips(element).every(c => c.disabled)).to.be.true;
          });

          it('adds the chosen slice, skipping variants that exist', async () => {
            const { element } = await load(1);
            await open(element);
            expect(submit(element)).to.have.attribute('disabled');

            // Blue in S exists, and Red in L isn't in the slice.
            await pick(element, 'size', 'S', 'M');
            await pick(element, 'color', 'Blue', 'Red', 'Natural');
            expect(submit(element)).to.not.have.attribute('disabled');
            const reads = recordReads(element);
            submit(element).click();
            await waitUntil(() => !!result(element), 'a result', { timeout: 5000 });

            const keys = element.pendingCombinations.map(p => combinationKey(p.values)).sort();
            const expected = [
              { color: 'Red', size: 'S' },
              { color: 'Natural', size: 'S' },
              { color: 'Blue', size: 'M' },
              { color: 'Red', size: 'M' },
              { color: 'Natural', size: 'M' },
            ].map(combinationKey);
            expect(keys).to.deep.equal(expected.sort());

            const asks = reads
              .map(url => url.searchParams.get('option_values'))
              .filter(Boolean)
              .sort();
            expect(asks).to.deep.equal(
              [optionValuesPattern({ size: 'S' }), optionValuesPattern({ size: 'M' })].sort()
            );
          });

          it('closes after everything was added', async () => {
            const { element } = await load(1);
            await pick(element, 'size', 'M');
            await pick(element, 'color', 'Natural');
            submit(element).click();
            await waitUntil(() => !dialog(element).open, 'the dialog to close', { timeout: 5000 });
            expect(element.pendingCombinations).to.deep.equal([{ values: naturalM }]);
          });

          it('closes when the rest was added, though some already existed', async () => {
            const { element } = await load(1);
            await pick(element, 'size', 'S');
            await pick(element, 'color', 'Blue', 'Natural');
            submit(element).click();
            await waitUntil(() => !dialog(element).open, 'the dialog to close', { timeout: 5000 });
            expect(element.pendingCombinations).to.deep.equal([
              { values: { color: 'Natural', size: 'S' } },
            ]);
          });

          it('stays open when nothing new was added', async () => {
            const { element } = await load(1);
            await pick(element, 'size', 'S');
            await pick(element, 'color', 'Blue');
            submit(element).click();
            await waitUntil(() => !!result(element), 'a result', { timeout: 5000 });
            await settle(element);
            expect(dialog(element).open).to.be.true;
            expect(element.pendingCombinations).to.be.empty;
          });

          it('stays open with the result when the picks do not fit the room left', async () => {
            const { element } = await load(1);
            Object.defineProperty(element, 'variantLimitLeft', {
              configurable: true,
              get: () => 1,
            });
            await pick(element, 'size', 'M');
            await pick(element, 'color', 'Red', 'Natural');
            submit(element).click();
            await waitUntil(() => !!result(element), 'a result', { timeout: 5000 });
            await settle(element);
            expect(element.pendingCombinations).to.be.empty;
            expect(dialog(element).open).to.be.true;
          });

          it('opens with no picks, even after a previous add', async () => {
            const { element } = await load(1);
            await pick(element, 'size', 'S');
            await pick(element, 'color', 'Blue', 'Natural');
            submit(element).click();
            await waitUntil(() => !!result(element), 'a result', { timeout: 5000 });
            await dialog(element).hide(true);
            await waitUntil(() => !dialog(element).open, 'the dialog to close');

            await open(element);
            expect(chips(element).every(c => c.getAttribute('aria-pressed') === 'false')).to.be
              .true;
            expect(result(element)).to.not.exist;
            expect(submit(element)).to.have.attribute('disabled');
          });

          it('shows a message and ticks nothing when the lookup fails', async () => {
            const { element } = await load(1);
            element.addEventListener(
              'fetch',
              evt => {
                const { request } = evt as FetchEvent;
                const url = new URL(request.url);
                const lookup =
                  url.searchParams.has('option_values') && url.searchParams.get('limit') !== '1';
                if (request.method !== 'GET' || !lookup) return;
                (evt as FetchEvent).respondWith(
                  Promise.resolve(new Response('{}', { status: 500 }))
                );
              },
              { capture: true }
            );
            await pick(element, 'size', 'S', 'M');
            await pick(element, 'color', 'Blue', 'Natural');
            submit(element).click();
            await waitUntil(
              () => element.status?.key === 'variants_add_lookup_failed',
              'the error',
              {
                timeout: 5000,
              }
            );
            await element.requestUpdate();
            await dialog(element).updateComplete;

            expect(element.status!.type).to.equal('error');
            expect(byTestId(element.renderRoot, 'status')).to.have.length(1);
            expect(element.pendingCombinations).to.be.empty;
            expect(result(element)).to.not.exist;
            expect(dialog(element).open).to.be.true;
            expect(submit(element)).to.not.have.attribute('disabled');
          });

          it('makes a combination again that was set not to be made', async () => {
            const { element } = await load(1);
            element.tickCombination(naturalM);
            element.untickCombination(naturalM);
            expect(element.pendingCombinations).to.be.empty;
            await element.requestUpdate();
            await pick(element, 'size', 'M');
            await pick(element, 'color', 'Natural');
            submit(element).click();
            await waitUntil(() => !dialog(element).open, 'the dialog to close', { timeout: 5000 });
            expect(element.pendingCombinations).to.deep.equal([{ values: naturalM }]);
          });

          it('reports what already exists', async () => {
            const { element } = await load(1);
            Object.defineProperty(element, 't', {
              value: (key: string, options?: unknown) => key + JSON.stringify(options ?? {}),
            });
            await element.requestUpdate();
            await pick(element, 'size', 'S');
            await pick(element, 'color', 'Blue', 'Natural');
            submit(element).click();
            await waitUntil(() => !!result(element), 'a result', { timeout: 5000 });
            const text = result(element)!.textContent!;
            expect(text).to.contain('result_added{"count":1}');
            expect(text).to.contain('result_existing{"count":1}');
            expect(element.pendingCombinations).to.deep.equal([
              { values: { color: 'Natural', size: 'S' } },
            ]);
          });

          it('says only what exists when nothing new was added', async () => {
            const { element } = await load(1);
            Object.defineProperty(element, 't', {
              value: (key: string, options?: unknown) => key + JSON.stringify(options ?? {}),
            });
            await element.requestUpdate();
            await pick(element, 'size', 'S');
            await pick(element, 'color', 'Blue');
            submit(element).click();
            await waitUntil(() => !!result(element), 'a result', { timeout: 5000 });
            const text = result(element)!.textContent!;
            expect(text).to.not.contain('result_added');
            expect(text).to.contain('result_existing{"count":1}');
          });

          it('disables Add for a slice over the limit', async () => {
            const { element } = await load(1);
            const values = (prefix: string) =>
              Array.from({ length: 30 }, (_, i) => ({ value: `${prefix}${i}` }));
            element.edit({
              definition: {
                ...element.form.definition,
                options: [
                  { name: 'color', values: values('c') },
                  { name: 'size', values: values('s') },
                  { name: 'fit', values: values('f') },
                ],
              },
            });
            await element.requestUpdate();
            for (const name of ['color', 'size', 'fit']) {
              await pick(element, name, ...values(name[0]).map(v => v.value));
            }
            expect(submit(element)).to.have.attribute('disabled');
            expect(byTestId(element.renderRoot, 'add-variants-too-large')).to.have.length(1);
          });

          it('keeps what a re-made variant carries when its combination is also picked', async () => {
            const { element, router } = await load(1);
            await patch(router, 2, { definition: { price: '30.00' } });
            const sent = record(element);
            element.edit({
              definition: {
                ...element.form.definition,
                options: [...optionsOf(element), material],
              },
            });
            await element.requestUpdate();
            for (const option of optionsOf(element)) {
              await pick(element, option.name, ...option.values.map(v => v.value));
            }
            submit(element).click();
            await waitUntil(() => !!result(element), 'a result', { timeout: 5000 });
            await save(element);

            const posts = sent.filter(request => request.method === 'POST');
            const bodies = await Promise.all(posts.map(request => request.json()));
            const every = optionsOf(element).reduce((n, o) => n * o.values.length, 1);
            expect(bodies, 'each combination once').to.have.length(every);
            // Blue in S is the priced variant: one re-make for each material.
            const priced = bodies.filter(body => body.definition?.price === '30.00');
            expect(priced.map(body => body.option_values.color)).to.deep.equal(['Blue', 'Blue']);
            expect(priced.map(body => body.option_values.size)).to.deep.equal(['S', 'S']);
          });

          it('makes the slice of a product with no saved values without asking the API', async () => {
            const router = createRouter();
            const element = await fixture<AdminProductForm>(html`
              <foxy-admin-product-form
                parent="https://demo.api/hapi/products"
                @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
              >
              </foxy-admin-product-form>
            `);
            const options = [
              { name: 'color', values: [{ value: 'Red' }, { value: 'Blue' }] },
              { name: 'size', values: [{ value: 'S' }, { value: 'M' }] },
            ];
            element.edit({ sku: 'MUG', definition: { name: 'Mug', options } });
            await element.requestUpdate();
            makeNew(element)!.setValue(false);
            await element.requestUpdate();
            expect(element.pendingCombinations).to.be.empty;

            await pick(element, 'color', 'Red', 'Blue');
            await pick(element, 'size', 'M');
            const asked: string[] = [];
            // The pending list answers from memory, over its own scheme.
            element.addEventListener(
              'fetch',
              evt => {
                const { url } = (evt as FetchEvent).request;
                if (!url.startsWith('foxy://')) asked.push(url);
              },
              { capture: true }
            );
            submit(element).click();
            await waitUntil(() => !dialog(element).open, 'the dialog to close', { timeout: 5000 });
            expect(asked, asked.join()).to.be.empty;
            expect(
              element.pendingCombinations.map(p => combinationKey(p.values)).sort()
            ).to.deep.equal(
              [
                { color: 'Red', size: 'M' },
                { color: 'Blue', size: 'M' },
              ]
                .map(combinationKey)
                .sort()
            );
          });
        });

        it('says when the product is at the variant limit', async () => {
          const { element } = await load(1);
          let left = 1;
          Object.defineProperty(element, 'variantLimitLeft', {
            configurable: true,
            get: () => left,
          });
          await element.requestUpdate();
          expect(byTestId(element.renderRoot, 'pending-limit')).to.be.empty;

          left = 0;
          await element.requestUpdate();
          expect(byTestId(element.renderRoot, 'pending-limit')).to.have.length(1);
        });

        it('names what the last save failed to do, and warns while carried fields wait', async () => {
          const { element, router } = await load(1);
          Object.defineProperty(element, 't', {
            value: (key: string, options?: unknown) => key + JSON.stringify(options ?? {}),
          });
          await element.requestUpdate();
          const root = element.renderRoot;
          expect(byTestId(root, 'pending-failed')).to.be.empty;

          element.failedCombinations = ['Natural (undyed), L'];
          await element.requestUpdate();
          expect(byTestId(root, 'pending-failed')[0].textContent).to.contain(
            '"list":"Natural (undyed), L"'
          );

          expect(byTestId(root, 'pending-carry-warning')).to.be.empty;
          await patch(router, 2, { definition: { price: '30.00' } });
          element.edit({
            definition: { ...element.form.definition, options: [...optionsOf(element), material] },
          });
          // What they carry is known once Save looks them up.
          element.submit();
          await asked(element);
          await element.requestUpdate();
          expect(byTestId(root, 'pending-carry-warning')).to.have.length(1);
        });
      });
    });
  });

  describe('other currencies', () => {
    type Part = HTMLElement & {
      updateComplete: Promise<unknown>;
      renderRoot: ShadowRoot;
      getValue: () => string;
      setValue: (value: string) => void;
    };

    /** A saved standalone product, or a variant of a parent that sells at 20, on the demo API. */
    async function mount(
      options: {
        id?: number;
        definition?: Record<string, unknown>;
        attrs?: string;
        localeCodes?: boolean;
        /** Locale codes of the store's template sets; they are served instead of the demo ones. */
        sets?: string[];
        /** Holds back every page of template sets after the first until it resolves. */
        hold?: Promise<void>;
        /** How many pages of template sets are asked for, newest last. */
        pageLog?: string[];
        /** The options of the parent of variant 2. */
        options?: unknown[];
        /** Makes the locale code helper fail with a 500. */
        failHelper?: boolean;
        /** Serves the product as a template. */
        template?: boolean;
      } = {}
    ) {
      const router = createRouter();
      const requests: string[] = [];
      const bodies: Record<string, unknown>[] = [];
      const element = await fixture<AdminProductForm>(html`
        <foxy-admin-product-form
          href="https://demo.api/hapi/products/${options.id ?? 0}"
          parent="https://demo.api/hapi/stores/0/products"
          currency-code=${ifDefined(options.sets ? 'USD' : undefined)}
          locale-codes=${ifDefined(
            options.localeCodes || options.sets
              ? 'https://demo.api/hapi/property_helpers/7'
              : undefined
          )}
          hiddencontrols=${ifDefined(options.attrs)}
          @fetch=${(evt: FetchEvent) => {
            const { pathname } = new URL(evt.request.url);
            if (
              options.template &&
              evt.request.method === 'GET' &&
              pathname.endsWith('/products/0')
            ) {
              evt.preventDefault();
              evt.respondWith(
                getTestData<Data>('https://demo.api/hapi/products/0', router).then(
                  data => new Response(JSON.stringify({ ...data, product_type: 'template' }))
                )
              );
              return;
            }
            if (options.sets && evt.request.method === 'GET') {
              const url = new URL(evt.request.url);
              const offset = Number(url.searchParams.get('offset') ?? 0);
              if (pathname.endsWith('/template_sets')) options.pageLog?.push(String(offset));
              const limit = Number(url.searchParams.get('limit') ?? options.sets.length);
              if (pathname.endsWith('/property_helpers/7')) options.pageLog?.push('helper');
              if (options.failHelper && pathname.endsWith('/property_helpers/7')) {
                evt.preventDefault();
                evt.respondWith(Promise.resolve(new Response('{}', { status: 500 })));
                return;
              }
              let body: Record<string, unknown> | null = null;
              if (pathname.endsWith('/property_helpers/7')) {
                body = {
                  values: {
                    en_US: 'English (Currency: USD:$)',
                    en_GB: 'English (Currency: GBP:&pound;)',
                    de_DE: 'German (Currency: EUR:&euro;)',
                    xx_XX: 'Other (Currency: ZZZ:z)',
                  },
                };
              } else if (pathname.endsWith('/template_sets')) {
                body = {
                  total_items: options.sets.length,
                  _embedded: {
                    'fx:template_sets': options.sets
                      .slice(offset, offset + limit)
                      .map(locale_code => ({ locale_code })),
                  },
                };
              }
              if (body) {
                evt.preventDefault();
                const reply = () => new Response(JSON.stringify(body));
                evt.respondWith(
                  offset > 0 && options.hold ? options.hold.then(reply) : Promise.resolve(reply())
                );
                return;
              }
            }
            requests.push(`${evt.request.method} ${new URL(evt.request.url).pathname}`);
            if (evt.request.method === 'PATCH') {
              void evt.request
                .clone()
                .json()
                .then(body => bodies.push(body));
            }
            router.handleEvent(evt);
          }}
        >
        </foxy-admin-product-form>
      `);
      await waitUntil(() => element.in({ idle: 'snapshot' }), '', { timeout: 5000 });
      if (options.id === 2) {
        element.parentProduct = {
          product_type: 'parent',
          compiled_definition: {
            ...{ name: 'Tee', price: 20, prices: { EUR: '17.40' } },
            ...(options.options ? { options: options.options } : {}),
          },
        } as unknown as Data;
      }
      if (options.definition) {
        element.edit({ definition: { ...element.form.definition, ...options.definition } });
      }
      await element.requestUpdate();

      const control = () =>
        element.renderRoot.querySelector(
          'foxy-internal-admin-product-form-currencies-control'
        ) as Part | null;
      const dialog = () =>
        control()!.renderRoot.querySelector('[data-testid="currencies-dialog"]') as Part & {
          open: boolean;
          hide: (cancelled?: boolean) => Promise<void>;
        };
      const settle = async () => {
        await element.requestUpdate();
        await control()?.updateComplete;
        await dialog()?.updateComplete;
        await dialogsClosed(control()!.renderRoot);
      };
      // The row, and with it the dialog, shows once the template sets have loaded.
      const all = (id: string) =>
        [control()?.renderRoot, dialog()?.renderRoot].flatMap(root =>
          root ? Array.from(root.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)) : []
        );
      const click = async (id: string) => {
        await waitUntil(() => all(id).length > 0, `${id} shows`);
        all(id)[0].click();
        await settle();
        await settle();
      };
      const type = async (id: string, value: string) => {
        const row = all(id)[0] as Part;
        await row.updateComplete;
        const input = row.renderRoot.querySelector('input')!;
        input.value = value;
        input.dispatchEvent(new Event('input'));
        await settle();
      };
      const row = () => control()?.renderRoot.querySelector('[data-testid="other-currencies"]');
      /** Opens the dialog and the picker, and waits until every template set is read. */
      const pick = async () => {
        await click('other-currencies');
        await click('currency-add');
        await waitUntil(() => all('currency-loading').length === 0, 'the currencies load');
        await settle();
      };
      const listed = () =>
        Array.from(
          dialog().renderRoot.querySelectorAll<HTMLElement>('[data-testid^="currency-option-"]')
        ).map(option => option.dataset.testid!.replace('currency-option-', ''));
      return {
        ...{ element, router, requests, bodies, control, dialog, all, click, type, settle, row },
        ...{ pick, listed },
      };
    }

    it('shows the summary of saved prices', async () => {
      const { row } = await mount({ definition: { prices: { EUR: '17.40' } } });
      expect(row()).to.exist;
      expect(row()).to.include.text('EUR 17.40');
    });

    it('is hidden with one currency and no saved prices', async () => {
      const { row, control } = await mount();
      await waitUntil(() => !!control()?.hasAttribute('data-empty'), 'the row leaves no box');
      expect(row()).to.not.exist;
      expect(getComputedStyle(control()!).display).to.equal('none');
    });

    it('is hidden by hiddencontrols and loads nothing', async () => {
      const { control, requests } = await mount({
        attrs: 'other-currencies',
        localeCodes: true,
        definition: { prices: { EUR: '17.40' } },
      });
      expect(control()).to.not.exist;
      expect(requests.filter(r => r.includes('template_sets'))).to.be.empty;
    });

    it('saves edits on Done and Save', async () => {
      const { element, bodies, click, type, dialog } = await mount({
        definition: { prices: { EUR: '17.40' } },
      });
      await click('other-currencies');
      expect(dialog().open).to.be.true;
      await type('currency-price-EUR', '18.00');
      await click('save-button');
      expect(dialog().open).to.be.false;
      expect(element.form.definition?.prices?.EUR).to.equal('18.00');

      element.submit();
      await waitUntil(() => bodies.length > 0, 'the product is saved', { timeout: 5000 });
      expect((bodies[0].definition as { prices: Record<string, string> }).prices.EUR).to.equal(
        '18.00'
      );
    });

    it('keeps an amount without the spaces typed around it, as price changes are kept', async () => {
      const { element, click, type } = await mount({
        definition: { prices: { EUR: '17.40' } },
      });
      await click('other-currencies');
      await type('currency-price-EUR', ' 18.25 ');
      await click('save-button');
      expect(element.form.definition?.prices?.EUR).to.equal('18.25');
    });

    it('drops edits on Cancel', async () => {
      const { element, click, type, dialog, settle } = await mount({
        definition: { prices: { EUR: '17.40' } },
      });
      await click('other-currencies');
      await type('currency-price-EUR', '18.00');
      await dialog().hide(true);
      await settle();
      expect(element.form.definition?.prices?.EUR).to.equal('17.40');
    });

    it('keeps Done closed while an amount is negative, and shows why', async () => {
      const { element, click, type, dialog, all } = await mount({
        definition: { prices: { EUR: '17.40' } },
      });
      await click('other-currencies');
      await type('currency-price-EUR', '-1');
      await click('save-button');
      expect(dialog().open).to.be.true;
      expect(all('currency-price-EUR-error')[0]).to.include.text('v8n_negative');
      expect(element.form.definition?.prices?.EUR).to.equal('17.40');
    });

    it('removes a currency from both maps', async () => {
      const { element, click, dialog, settle } = await mount({
        definition: { prices: { EUR: '17.40' }, list_prices: { EUR: '19.90' } },
      });
      await click('other-currencies');
      await click('currency-remove-EUR');
      await click('save-button');
      await settle();
      // With nothing saved and no template set in another currency, the row and its dialog go.
      expect(dialog()?.open ?? false).to.be.false;
      expect(element.form.definition).to.not.have.property('prices');
      expect(element.form.definition).to.not.have.property('list_prices');
    });

    it('keeps a price when a variant sets only another currency', async () => {
      const { element, click, type } = await mount({ id: 2 });
      expect(element.form.definition).to.not.have.property('price');
      await click('other-currencies');
      await type('currency-price-EUR', '18.00');
      await click('save-button');
      expect(element.form.definition).to.deep.include({ price: 20, prices: { EUR: '18.00' } });
      expect(element.form.definition).to.not.have.property('list_prices');
    });

    it('keeps every inherited amount the dialog showed when a variant sets one currency', async () => {
      const { element, click, type, settle } = await mount({ id: 2 });
      // EUR is a number, which the API may send.
      element.parentProduct = {
        product_type: 'parent',
        compiled_definition: {
          name: 'Tee',
          price: 20,
          list_price: 24.95,
          prices: { EUR: 17.4, GBP: '14.85' },
          list_prices: { EUR: '19.90' },
        },
      } as unknown as Data;
      await settle();
      await click('other-currencies');
      await type('currency-price-GBP', '15.10');
      await click('save-button');
      expect(element.form.definition).to.deep.include({
        price: 20,
        list_price: 24.95,
        prices: { EUR: '17.4', GBP: '15.10' },
        list_prices: { EUR: '19.90' },
      });
    });

    it('leaves a variant that inherits its prices alone when Done changes nothing', async () => {
      const { element, click } = await mount({ id: 2 });
      await click('other-currencies');
      await click('save-button');
      expect(element.form.definition).to.not.have.property('price');
      expect(element.form.definition).to.not.have.property('prices');
    });

    it('gives a variant no price of its own when its List price is cleared', async () => {
      const { element, settle } = await mount({ id: 2 });
      const listPrice = element.renderRoot.querySelector(
        'foxy-internal-number-control[infer="list-price"]'
      ) as Part;
      await listPrice.updateComplete;
      listPrice.setValue('');
      await settle();
      expect(element.form.definition).to.not.have.property('price');
      expect(element.form.definition).to.not.have.property('list_price');
    });

    it('offers no Remove on currencies a variant inherits', async () => {
      const { click, all } = await mount({ id: 2 });
      await click('other-currencies');
      expect(all('currency-row-EUR')).to.have.length(1);
      expect(all('currency-remove-EUR')).to.be.empty;
    });

    it('keeps a price when a variant sets only a list price', async () => {
      const { element, settle } = await mount({ id: 2 });
      const listPrice = element.renderRoot.querySelector(
        'foxy-internal-number-control[infer="list-price"]'
      ) as Part;
      await listPrice.updateComplete;
      const input = listPrice.renderRoot.querySelector('input')!;
      input.value = '25';
      input.dispatchEvent(new Event('input'));
      await settle();
      expect(element.form.definition).to.deep.include({ price: 20, list_price: 25 });
    });

    it('lists template set currencies without the store one or saved ones', async () => {
      const { pick, listed } = await mount({
        sets: ['en_US', 'en_GB', 'de_DE'],
        definition: { prices: { EUR: '17.40' } },
      });
      await pick();
      expect(listed()).to.deep.equal(['GBP']);
    });

    it('adds an empty row and focuses its price', async () => {
      const { pick, click, all, settle } = await mount({ sets: ['en_US', 'en_GB'] });
      await pick();
      await click('currency-option-GBP');
      await settle();
      expect(all('currency-row-GBP')).to.have.length(1);

      const field = all('currency-price-GBP')[0] as Part;
      await field.updateComplete;
      const input = field.renderRoot.querySelector('input')!;
      await waitUntil(() => {
        let active: Element | null = document.activeElement;
        while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
        return active === input;
      }, 'the price is focused');
    });

    it('filters by search', async () => {
      const { pick, listed, dialog, settle } = await mount({ sets: ['en_US', 'en_GB', 'de_DE'] });
      await pick();
      expect(listed()).to.have.members(['GBP', 'EUR']);

      const search = dialog().renderRoot.querySelector<HTMLInputElement>(
        '[data-testid="currency-search"]'
      )!;
      search.value = 'gb';
      search.dispatchEvent(new Event('input'));
      await settle();
      expect(listed()).to.deep.equal(['GBP']);
    });

    it('offers Remove on a currency added to a variant that inherits its prices', async () => {
      const { pick, click, all, settle } = await mount({ id: 2, sets: ['en_US', 'en_GB'] });
      await pick();
      await click('currency-option-GBP');
      await settle();
      expect(all('currency-remove-GBP')).to.have.length(1);
      expect(all('currency-remove-EUR')).to.be.empty;
    });

    it('marks and keeps an odd saved key', async () => {
      const { element, click, all, settle, dialog } = await mount({
        sets: ['en_US', 'en_GB'],
        definition: { prices: { eur: '1', X1: '2' } },
      });
      await click('other-currencies');
      await waitUntil(() => all('currency-not-sold-X1').length === 1, 'the mark shows');
      expect(all('currency-not-sold-eur')).to.have.length(1);

      await click('save-button');
      await settle();
      expect(dialog().open).to.be.false;
      expect(element.form.definition?.prices).to.deep.equal({ eur: '1', X1: '2' });
    });

    it('loads every page on open, so the not-sold mark can show', async () => {
      const pageLog: string[] = [];
      const { click, all } = await mount({
        // 21 template sets: two pages of 20 and 1, the same currency throughout
        sets: Array(21).fill('en_GB'),
        pageLog,
        definition: { prices: { X1: '2' } },
      });
      await click('other-currencies');
      await waitUntil(() => all('currency-not-sold-X1').length === 1, 'every page loads', {
        timeout: 5000,
      });
      expect(pageLog.slice(-2)).to.deep.equal(['0', '20']);
    });

    it('offers the picker on a template', async () => {
      const { row, pick, listed } = await mount({ template: true, sets: ['en_US', 'en_GB'] });
      await waitUntil(() => !!row(), 'the row shows');
      await pick();
      expect(listed()).to.deep.equal(['GBP']);
    });

    it('keeps saved amounts the API sends as numbers', async () => {
      const { element, click, type, dialog, settle } = await mount({
        definition: { prices: { EUR: 17.4, GBP: 0 } },
      });
      await click('other-currencies');
      await click('save-button');
      expect(dialog().open).to.be.false;
      expect(element.form.definition?.prices).to.deep.equal({ EUR: 17.4, GBP: 0 });

      await click('other-currencies');
      await type('currency-price-EUR', '18.00');
      await click('save-button');
      await settle();
      expect(element.form.definition?.prices).to.deep.equal({ EUR: '18.00', GBP: '0' });
    });

    it('refuses an amount in exponent form', async () => {
      const { click, type, dialog } = await mount({ definition: { prices: { EUR: '17.40' } } });
      await click('other-currencies');
      await type('currency-price-EUR', '1e3');
      await click('save-button');
      expect(dialog().open).to.be.true;
    });

    it('closes only the picker on Escape', async () => {
      const { click, all, dialog, settle } = await mount({ sets: ['en_US', 'en_GB'] });
      await click('other-currencies');
      await click('currency-add');
      const search = all('currency-search')[0];
      search.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true })
      );
      await settle();
      await settle();
      expect(all('currency-picker')).to.be.empty;
      expect(dialog().open).to.be.true;
      expect(all('currency-add')).to.have.length(1);
    });

    it('focuses the search field when the picker opens', async () => {
      const { click, dialog, settle } = await mount({ sets: ['en_US', 'en_GB'] });
      await click('other-currencies');
      await click('currency-add');
      await settle();
      const search = dialog().renderRoot.querySelector('[data-testid="currency-search"]');
      await waitUntil(() => {
        let active: Element | null = document.activeElement;
        while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
        return active === search;
      }, 'the search field is focused');
    });

    it('lists the first page of currencies before the last one arrives', async () => {
      let release!: () => void;
      const hold = new Promise<void>(resolve => (release = resolve));
      const { click, listed, all } = await mount({
        sets: ['en_GB', ...Array(20).fill('en_US')],
        hold,
      });
      await click('other-currencies');
      await click('currency-add');
      await waitUntil(() => listed().includes('GBP'), 'the first page is listed');
      expect(all('currency-loading')).to.have.length(1);
      release();
      await waitUntil(() => all('currency-loading').length === 0, 'the last page loads');
    });

    /** The count a warning line states. */
    const warning = (all: (id: string) => HTMLElement[], code: string) =>
      all(`currency-warning-${code}`)[0]?.dataset.count;

    it('warns when option values miss a currency', async () => {
      const { click, all } = await mount({
        definition: {
          prices: { EUR: '17.40' },
          options: [
            {
              name: 'size',
              values: [
                { value: 's', price_mod: '0' },
                { value: 'm', price_mod: '2' },
                { value: 'l', price_mod: '3', price_mods: { EUR: '3' } },
                { value: 'xl' },
              ],
            },
          ],
        },
      });
      await click('other-currencies');
      expect(all('currency-warning-EUR')[0].getAttribute('role')).to.equal('status');
      expect(warning(all, 'EUR')).to.equal('2');
    });

    it('warns on a variant for its own values only', async () => {
      const { element, click, all } = await mount({
        id: 2,
        options: [
          {
            name: 'size',
            values: [
              { value: 's', price_mod: '1' },
              { value: 'm' },
              { value: 'l', price_mod: '3' },
            ],
          },
        ],
      });
      element.edit({ option_values: { size: 'S' }, definition: { prices: { EUR: '1' } } });
      await element.requestUpdate();
      await click('other-currencies');
      expect(warning(all, 'EUR')).to.equal('1');
    });

    it('shows saved rows when currencies fail to load', async () => {
      const pageLog: string[] = [];
      const { element, click, type, all, settle } = await mount({
        sets: ['en_US', 'de_DE'],
        failHelper: true,
        pageLog,
        definition: { prices: { EUR: '17.40' } },
      });
      await click('other-currencies');
      expect(all('currency-row-EUR')).to.have.length(1);
      await click('currency-add');
      await waitUntil(() => all('currency-error').length === 1, 'the error shows');
      expect(all('currency-row-EUR')).to.have.length(1);

      const before = pageLog.filter(entry => entry === 'helper').length;
      all('currency-retry')[0].click();
      await settle();
      await waitUntil(
        () => pageLog.filter(entry => entry === 'helper').length > before,
        'the helper is fetched again'
      );
      await type('currency-price-EUR', '18.00');
      await click('save-button');
      expect(element.form.definition?.prices?.EUR).to.equal('18.00');
    });
  });
});
