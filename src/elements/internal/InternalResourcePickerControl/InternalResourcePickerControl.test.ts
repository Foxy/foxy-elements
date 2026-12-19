import './index';

import { InternalResourcePickerControlForm as Form } from './InternalResourcePickerControlForm';
import { InternalResourcePickerControl as Control } from './InternalResourcePickerControl';
import { expect, fixture, html, waitUntil } from '@open-wc/testing';
import { NucleonElement } from '../../public/NucleonElement/NucleonElement';
import { FetchEvent } from '../../public/NucleonElement/FetchEvent';
import { FormDialog } from '../../public/FormDialog/FormDialog';
import { Type } from '../../public/QueryBuilder/types';
import { stub } from 'sinon';
import { createRouter } from '../../../server';
import { getTestData } from '../../../testgen/getTestData';

async function waitForIdle(element: Control) {
  await waitUntil(
    () => {
      const loaders = element.renderRoot.querySelectorAll<NucleonElement<any>>('foxy-nucleon');
      return [...loaders].every(loader => loader.in('idle'));
    },
    '',
    { timeout: 5000 }
  );
}

describe('InternalResourcePickerControl', () => {
  it('imports and defines foxy-internal-button element', () => {
    expect(customElements.get('foxy-internal-button')).to.exist;
  });

  it('imports and defines foxy-internal-editable-control element', () => {
    expect(customElements.get('foxy-internal-resource-picker-control')).to.exist;
  });

  it('imports and defines foxy-internal-async-list-control element', () => {
    expect(customElements.get('foxy-internal-async-list-control')).to.exist;
  });

  it('imports and defines foxy-internal-form element', () => {
    expect(customElements.get('foxy-internal-form')).to.exist;
  });

  it('imports and defines foxy-copy-to-clipboard element', () => {
    expect(customElements.get('foxy-copy-to-clipboard')).to.exist;
  });

  it('imports and defines foxy-form-dialog element', () => {
    expect(customElements.get('foxy-form-dialog')).to.exist;
  });

  it('imports and defines foxy-nucleon element', () => {
    expect(customElements.get('foxy-nucleon')).to.exist;
  });

  it('imports and defines foxy-i18n element', () => {
    expect(customElements.get('foxy-i18n')).to.exist;
  });

  it('defines itself as foxy-internal-resource-picker-control', () => {
    expect(customElements.get('foxy-internal-resource-picker-control')).to.equal(Control);
  });

  it('extends foxy-internal-editable-control', () => {
    expect(new Control()).to.be.instanceOf(customElements.get('foxy-internal-editable-control'));
  });

  it('has a reactive property "getDisplayValueOptions"', () => {
    expect(Control).to.have.deep.nested.property('properties.getDisplayValueOptions', {
      attribute: false,
    });

    const resource = { _links: { self: { href: 'https://demo.api/virtual/empty' } } };
    expect(new Control().getDisplayValueOptions(resource)).to.deep.equal({ resource });
  });

  it('has a reactive property "showCopyIdButton"', () => {
    expect(new Control()).to.have.property('showCopyIdButton', false);
    expect(Control).to.have.deep.nested.property('properties.showCopyIdButton', {
      attribute: 'show-copy-id-button',
      type: Boolean,
    });
  });

  it('has a reactive property "virtualHost"', () => {
    expect(Control).to.have.deep.nested.property('properties.virtualHost', {});
    expect(new Control()).to.have.property('virtualHost').that.is.a('string');
  });

  it('has a reactive property "getItemUrl"', () => {
    expect(Control).to.have.deep.nested.property('properties.getItemUrl', { attribute: false });
    expect(new Control()).to.have.property('getItemUrl', null);
  });

  it('has a reactive property "formProps"', () => {
    expect(Control).to.have.deep.nested.property('properties.formProps', { type: Object });
    expect(new Control()).to.have.deep.property('formProps', {});
  });

  it('has a reactive property "filters"', () => {
    expect(Control).to.have.deep.nested.property('properties.filters', { type: Array });
    expect(new Control()).to.have.deep.property('filters', []);
  });

  it('has a reactive property "extendFilter"', () => {
    expect(new Control()).to.have.property('extendFilter', null);
    expect(Control).to.have.deep.nested.property('properties.extendFilter', {
      type: Function,
      attribute: false,
    });
  });

  it('has a reactive property "layout"', () => {
    expect(Control).to.have.deep.nested.property('properties.layout', {});
    expect(new Control()).to.have.deep.property('layout', null);
  });

  it('has a reactive property "first"', () => {
    expect(Control).to.have.deep.nested.property('properties.first', {});
    expect(new Control()).to.have.deep.property('first', null);
  });

  it('has a reactive property "item"', () => {
    expect(Control).to.have.deep.nested.property('properties.item', {});
    expect(new Control()).to.have.deep.property('item', null);
  });

  it('has a reactive property "itemProps"', () => {
    expect(Control).to.have.deep.nested.property('properties.itemProps', { attribute: false });
    expect(new Control()).to.have.deep.property('itemProps', {});
  });

  it('passes itemProps to the picked item and to the items in the dialog', async () => {
    const control = await fixture<Control>(html`
      <foxy-internal-resource-picker-control
        infer=""
        first="https://demo.api/hapi/customers"
        item="foxy-customer-card"
        .itemProps=${{ 'data-foo': 'bar' }}
      >
      </foxy-internal-resource-picker-control>
    `);

    const item = control.renderRoot.querySelector('button foxy-customer-card')!;
    expect(item).to.have.attribute('data-foo', 'bar');
    const dialog = control.renderRoot.querySelector('foxy-form-dialog')!;
    const props = (dialog as unknown as { props: Record<string, Record<string, unknown>> }).props;
    expect(props['.selectionProps']['.itemProps']).to.deep.equal({ 'data-foo': 'bar' });
  });

  it('has a reactive property "form"', () => {
    expect(Control).to.have.deep.nested.property('properties.form', {});
    expect(new Control()).to.have.deep.property('form', null);
  });

  it('renders label in standalone layout', async () => {
    const control = await fixture<Control>(html`
      <foxy-internal-resource-picker-control></foxy-internal-resource-picker-control>
    `);

    expect(control.renderRoot).to.include.text('label');

    control.label = 'Foo bar';
    await control.requestUpdate();

    expect(control.renderRoot).to.not.include.text('label');
    expect(control.renderRoot).to.include.text('Foo bar');
  });

  it('renders label in summary item layout', async () => {
    const control = await fixture<Control>(html`
      <foxy-internal-resource-picker-control
        layout="summary-item"
      ></foxy-internal-resource-picker-control>
    `);

    expect(control.renderRoot).to.include.text('label');

    control.label = 'Foo bar';
    await control.requestUpdate();

    expect(control.renderRoot).to.not.include.text('label');
    expect(control.renderRoot).to.include.text('Foo bar');
  });

  it('renders helper text in standalone layout', async () => {
    const control = await fixture<Control>(html`
      <foxy-internal-resource-picker-control></foxy-internal-resource-picker-control>
    `);

    expect(control.renderRoot).to.include.text('helper_text');

    control.helperText = 'Test helper text';
    await control.requestUpdate();

    expect(control.renderRoot).to.not.include.text('helper_text');
    expect(control.renderRoot).to.include.text('Test helper text');
  });

  it('render helper text in summary item layout', async () => {
    const control = await fixture<Control>(html`
      <foxy-internal-resource-picker-control
        layout="summary-item"
      ></foxy-internal-resource-picker-control>
    `);

    expect(control.renderRoot).to.include.text('helper_text');

    control.helperText = 'Test helper text';
    await control.requestUpdate();

    expect(control.renderRoot).to.not.include.text('helper_text');
    expect(control.renderRoot).to.include.text('Test helper text');
  });

  it('renders error text  in standalone layout if available', async () => {
    let control = await fixture<Control>(html`
      <foxy-internal-resource-picker-control></foxy-internal-resource-picker-control>
    `);

    expect(control.renderRoot).to.not.include.text('Test error message');

    customElements.define(
      'x-test-control',
      class extends Control {
        protected get _errorMessage() {
          return 'Test error message';
        }
      }
    );

    control = await fixture<Control>(html`<x-test-control></x-test-control>`);
    expect(control.renderRoot).to.include.text('Test error message');
  });

  it('renders error text in summary item layout if available', async () => {
    let control = await fixture<Control>(html`
      <foxy-internal-resource-picker-control
        layout="summary-item"
      ></foxy-internal-resource-picker-control>
    `);

    expect(control.renderRoot).to.not.include.text('Test error message');

    customElements.define(
      'x-test-control-2',
      class extends Control {
        protected get _errorMessage() {
          return 'Test error message';
        }
      }
    );

    control = await fixture<Control>(html`<x-test-control-2></x-test-control-2>`);
    expect(control.renderRoot).to.include.text('Test error message');
  });

  it('renders a form dialog that sends changes to host Nucleon on submit', async () => {
    let value = '';

    const control = await fixture<Control>(html`
      <foxy-internal-resource-picker-control
        infer=""
        first="https://demo.api/hapi/customers"
        item="foxy-customer-card"
        .getValue=${() => value}
        .setValue=${(newValue: string) => (value = newValue)}
        .filters=${[{ type: Type.String, path: 'first_name', label: 'first_name_label' }]}
      >
      </foxy-internal-resource-picker-control>
    `);

    const dialog = control.renderRoot.querySelector('foxy-form-dialog')!;

    expect(dialog).to.exist;
    expect(dialog).to.have.attribute('parent', `foxy://${control.virtualHost}/select`);
    expect(dialog).to.have.attribute('header', 'header');
    expect(dialog).to.have.attribute('infer', 'dialog');
    expect(dialog).to.have.property('form', 'foxy-internal-resource-picker-control-form');
    expect(dialog).to.have.attribute('alert');
    expect(dialog).to.have.deep.property('props', {
      '.selectionProps': {
        '.extendFilter': control.extendFilter,
        '.filters': control.filters,
        '.first': control.first,
        '.item': control.item,
        '.itemProps': control.itemProps,
      },
    });

    await new Promise<void>((resolve, reject) => {
      dialog.dispatchEvent(
        new FetchEvent('fetch', {
          cancelable: true,
          composed: true,
          bubbles: true,
          request: new Request(`foxy://${control.virtualHost}/select`, {
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
            body: JSON.stringify({ selection: 'https://demo.api/hapi/customers/0' }),
          }),
          resolve: () => resolve(),
          reject: () => reject(),
        })
      );
    });

    expect(value).to.equal('https://demo.api/hapi/customers/0');
  });

  it('renders a custom form in form dialog', async () => {
    const control = await fixture<Control>(html`
      <foxy-internal-resource-picker-control form="my-custom-form">
      </foxy-internal-resource-picker-control>
    `);

    const dialog = control.renderRoot.querySelector('foxy-form-dialog')!;
    expect(dialog).to.have.property('form', 'my-custom-form');
  });

  it('adds custom props to form dialog', async () => {
    const control = await fixture<Control>(html`
      <foxy-internal-resource-picker-control .formProps=${{ foo: 'bar' }}>
      </foxy-internal-resource-picker-control>
    `);

    const dialog = control.renderRoot.querySelector('foxy-form-dialog')!;
    expect(dialog).to.have.nested.property('props.foo', 'bar');
  });

  it('renders item as a button that opens a dialog on click in standalone layout', async () => {
    const control = await fixture<Control>(html`
      <foxy-internal-resource-picker-control
        infer=""
        first="https://demo.api/hapi/customers"
        item="foxy-customer-card"
      >
      </foxy-internal-resource-picker-control>
    `);

    const button = control.renderRoot.querySelector('button')!;
    const dialog = control.renderRoot.querySelector('foxy-form-dialog') as FormDialog;
    const showMethod = stub(dialog, 'show');

    expect(button).to.exist;
    button.click();
    expect(showMethod).to.have.been.calledOnceWith(button);

    const item = button.querySelector('foxy-customer-card')!;

    expect(item).to.exist;
    expect(item).to.have.attribute('related', '[]');
    expect(item).to.have.attribute('parent', '');
    expect(item).to.have.attribute('infer', 'card');
    expect(item).to.have.attribute('href', '');

    control.getValue = () => 'https://demo.api/hapi/customers/0';
    await control.requestUpdate();
    expect(item).to.have.attribute('href', 'https://demo.api/hapi/customers/0');
  });

  it('renders a custom button that opens a dialog on click in summary item layout', async () => {
    const router = createRouter();

    const control = await fixture<Control>(html`
      <foxy-internal-resource-picker-control
        placeholder="Test Placeholder"
        layout="summary-item"
        infer=""
        first="https://demo.api/hapi/customers"
        item="foxy-customer-card"
        .getDisplayValueOptions=${() => ({ foo: 'bar' })}
        @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
      >
      </foxy-internal-resource-picker-control>
    `);

    const selectBtn = control.renderRoot.querySelector<HTMLButtonElement>(
      'button[aria-label="select"]'
    )!;

    const dialog = control.renderRoot.querySelector('foxy-form-dialog') as FormDialog;
    const showMethod = stub(dialog, 'show');

    expect(selectBtn).to.exist;
    expect(selectBtn).to.include.text('Test Placeholder');

    control.getValue = () => 'https://demo.api/hapi/customers/0';
    await control.requestUpdate();
    await waitForIdle(control);
    const label = selectBtn.querySelector('foxy-i18n')!;

    expect(label).to.exist;
    expect(label).to.have.attribute('infer', '');
    expect(label).to.have.attribute('key', 'value');
    expect(label).to.have.deep.property('options', { foo: 'bar' });
    expect(selectBtn).to.not.include.text('Test Placeholder');

    selectBtn.click();
    expect(showMethod).to.have.been.calledOnceWith(selectBtn);
  });

  it('renders a Clear button in summary item layout if value is set', async () => {
    const control = await fixture<Control>(html`
      <foxy-internal-resource-picker-control
        layout="summary-item"
        infer=""
        first="https://demo.api/hapi/customers"
        item="foxy-customer-card"
      >
      </foxy-internal-resource-picker-control>
    `);

    let clearBtn = control.renderRoot.querySelector<HTMLButtonElement>(
      'button[aria-label="clear"]'
    )!;
    expect(clearBtn).to.have.attribute('hidden');

    control.getValue = () => 'https://demo.api/hapi/customers/0';
    await control.requestUpdate();

    clearBtn = control.renderRoot.querySelector<HTMLButtonElement>('button[aria-label="clear"]')!;
    expect(clearBtn).to.not.have.attribute('hidden');

    const setValueStub = stub();
    control.setValue = setValueStub;
    clearBtn.click();
    expect(setValueStub).to.have.been.calledOnceWith('');
  });

  it('disables button when control is disabled in standalone layout', async () => {
    const control = await fixture<Control>(html`
      <foxy-internal-resource-picker-control disabled></foxy-internal-resource-picker-control>
    `);

    const button = control.renderRoot.querySelector('button')!;
    expect(button).to.have.attribute('disabled');
  });

  it('disables buttons when control is disabled in summary item layout', async () => {
    const control = await fixture<Control>(html`
      <foxy-internal-resource-picker-control
        layout="summary-item"
        disabled
      ></foxy-internal-resource-picker-control>
    `);

    const buttons = control.renderRoot.querySelectorAll('button');
    buttons.forEach(button => expect(button).to.have.attribute('disabled'));
  });

  it('disables button when control is readonly in standalone layout', async () => {
    const control = await fixture<Control>(html`
      <foxy-internal-resource-picker-control readonly></foxy-internal-resource-picker-control>
    `);

    const button = control.renderRoot.querySelector('button')!;
    expect(button).to.have.attribute('disabled');
  });

  it('disables select button and hides clear button when control is readonly in summary item layout', async () => {
    const control = await fixture<Control>(html`
      <foxy-internal-resource-picker-control
        layout="summary-item"
        readonly
      ></foxy-internal-resource-picker-control>
    `);

    const selectBtn = control.renderRoot.querySelector<HTMLButtonElement>(
      'button[aria-label="select"]'
    )!;

    const clearBtn = control.renderRoot.querySelector<HTMLButtonElement>(
      'button[aria-label="clear"]'
    )!;

    expect(selectBtn).to.have.attribute('disabled');
    expect(clearBtn).to.have.attribute('hidden');
  });

  it('renders View link in standalone layout when value is set and getItemUrl is defined', async () => {
    const getItemUrl = stub().returns('https://example.com/hapi/customers/0');
    const router = createRouter();
    const control = await fixture<Control>(html`
      <foxy-internal-resource-picker-control
        infer=""
        first="https://demo.api/hapi/customers"
        item="foxy-customer-card"
        .getItemUrl=${getItemUrl}
        @fetch=${(evt: FetchEvent) => router.handleEvent(evt)}
      >
      </foxy-internal-resource-picker-control>
    `);

    let linkText = control.renderRoot.querySelector('[key="view"]');
    expect(linkText).to.not.exist;

    control.getValue = () => 'https://demo.api/hapi/customers/0';
    await control.requestUpdate();
    await waitForIdle(control);
    await control.requestUpdate();

    linkText = control.renderRoot.querySelector('[key="view"]');
    expect(linkText).to.exist;
    expect(linkText).to.have.attribute('infer', '');

    const viewLink = linkText?.closest('a');
    expect(viewLink).to.exist;
    expect(viewLink).to.have.attribute('href', 'https://example.com/hapi/customers/0');

    const customer = await getTestData('./hapi/customers/0', router);
    getItemUrl.resetHistory();
    await control.requestUpdate();
    expect(getItemUrl).to.have.been.calledWith('https://demo.api/hapi/customers/0', customer);
  });

  it('renders Copy ID button in standalone layout when value is set and showCopyIdButton is true', async () => {
    const control = await fixture<Control>(html`
      <foxy-internal-resource-picker-control
        infer=""
        first="https://demo.api/hapi/customers"
        item="foxy-customer-card"
      >
      </foxy-internal-resource-picker-control>
    `);

    const selector = 'foxy-copy-to-clipboard[infer="copy-id"]';
    let copyBtn = control.renderRoot.querySelector(selector);
    expect(copyBtn).to.not.exist;

    control.getValue = () => 'https://demo.api/hapi/customers/0';
    await control.requestUpdate();
    copyBtn = control.renderRoot.querySelector(selector);
    expect(copyBtn).to.not.exist;

    control.showCopyIdButton = true;
    await control.requestUpdate();
    copyBtn = control.renderRoot.querySelector(selector);
    expect(copyBtn).to.exist;
    expect(copyBtn).to.have.attribute('layout', 'text');
    expect(copyBtn).to.have.attribute('theme', 'contrast tertiary-inline');
  });

  it('renders Clear button in standalone layout when value is set', async () => {
    const control = await fixture<Control>(html`
      <foxy-internal-resource-picker-control
        infer=""
        first="https://demo.api/hapi/customers"
        item="foxy-customer-card"
      >
      </foxy-internal-resource-picker-control>
    `);

    let btnText = control.renderRoot.querySelector('foxy-i18n[key="clear"]');
    expect(btnText).to.not.exist;

    control.getValue = () => 'https://demo.api/hapi/customers/0';
    await control.requestUpdate();
    btnText = control.renderRoot.querySelector('foxy-i18n[key="clear"]');
    expect(btnText).to.exist;
    expect(btnText).to.have.attribute('infer', '');

    const clearBtn = btnText?.closest('foxy-internal-button');
    expect(clearBtn).to.exist;
    expect(clearBtn).to.not.have.attribute('disabled');

    const setValueStub = stub();
    control.setValue = setValueStub;
    clearBtn?.click();
    expect(setValueStub).to.have.been.calledOnceWith('');

    control.disabled = true;
    await control.requestUpdate();
    expect(clearBtn).to.have.attribute('disabled');
  });

  describe('InternalResourcePickerControlForm', () => {
    it('defines itself as foxy-internal-resource-picker-control-form', () => {
      expect(customElements.get('foxy-internal-resource-picker-control-form')).to.equal(Form);
    });

    it('has a reactive property "selectionProps"', () => {
      expect(Form).to.have.deep.nested.property('properties.selectionProps', { attribute: false });
      expect(new Form()).to.have.deep.property('selectionProps', {});
    });

    it('renders an async list control for selection', async () => {
      const form = await fixture<Form>(
        html`
          <foxy-internal-resource-picker-control-form .selectionProps=${{ foo: 'bar' }}>
          </foxy-internal-resource-picker-control-form>
        `
      );

      const control = form.renderRoot.querySelector(
        'foxy-internal-async-list-control[infer="selection"]'
      )!;

      expect(control).to.exist;
      expect(control).to.have.attribute('form', 'foxy-null');
      expect(control).to.have.attribute('hide-delete-button');
      expect(control).to.have.attribute('hide-create-button');
      expect(control).to.have.attribute('foo', 'bar');

      const event = new CustomEvent('itemclick', {
        cancelable: true,
        composed: true,
        bubbles: true,
        detail: 'https://demo.api/hapi/customers/0',
      });

      expect(form).to.not.have.deep.nested.property('form.selection');
      const submitMethod = stub(form, 'submit');

      control.dispatchEvent(event);

      expect(event.defaultPrevented).to.be.true;
      expect(submitMethod).to.have.been.calledOnce;
      expect(form).to.have.deep.nested.property(
        'form.selection',
        'https://demo.api/hapi/customers/0'
      );
    });
  });

  it('passes the fields to search to the dialog form, which shows a search box for them', async () => {
    const control = await fixture<Control>(html`
      <foxy-internal-resource-picker-control .searchFields=${['name', 'path']}>
      </foxy-internal-resource-picker-control>
    `);
    const dialog = control.renderRoot.querySelector('foxy-form-dialog') as FormDialog;
    expect(dialog.props['.searchFields']).to.deep.equal(['name', 'path']);
  });

  it('narrows the dialog list to what is typed, in any of the fields to search', async () => {
    const form = await fixture<Form>(html`
      <foxy-internal-resource-picker-control-form
        .searchFields=${['name', 'path']}
        .selectionProps=${{
          '.extendFilter': (params: URLSearchParams) => params.set('order', 'path asc'),
        }}
      >
      </foxy-internal-resource-picker-control-form>
    `);
    const list = form.renderRoot.querySelector(
      'foxy-internal-async-list-control'
    ) as HTMLElement & {
      extendFilter: (params: URLSearchParams) => void;
    };
    const query = () => {
      const params = new URLSearchParams();
      list.extendFilter(params);
      return params.toString();
    };
    const search = form.renderRoot.querySelector<HTMLInputElement>('[data-testid="search"]')!;

    expect(search).to.have.attribute('aria-label', 'search');
    expect(query()).to.equal('order=path+asc');

    // Typing waits for a pause; Enter doesn't.
    search.value = 'sin*gle|';
    search.dispatchEvent(new Event('input'));
    await form.requestUpdate();
    expect(query()).to.equal('order=path+asc');

    await waitUntil(() => query() !== 'order=path+asc');
    expect(new URLSearchParams(query()).get('name')).to.equal('*single*|path=*single*');

    search.value = 'decaf';
    search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await form.requestUpdate();
    expect(new URLSearchParams(query()).get('name')).to.equal('*decaf*|path=*decaf*');

    search.value = '';
    search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await form.requestUpdate();
    expect(query()).to.equal('order=path+asc');
  });

  it('shows no search box in the dialog without fields to search', async () => {
    const form = await fixture<Form>(html`
      <foxy-internal-resource-picker-control-form></foxy-internal-resource-picker-control-form>
    `);
    expect(form.renderRoot.querySelector('[data-testid="search"]')).to.not.exist;
  });

  it('puts helper text behind a (?) icon in summary item layout with "helper-text-as-tooltip"', async () => {
    const control = await fixture<Control>(html`
      <foxy-internal-resource-picker-control layout="summary-item" helper-text-as-tooltip>
      </foxy-internal-resource-picker-control>
    `);

    control.helperText = 'Test helper text';
    await control.requestUpdate();

    const tooltip = control.renderRoot.querySelector('vcf-tooltip');
    // The innermost one: the row around it holds the same text.
    const below = Array.from(control.renderRoot.querySelectorAll('div')).find(
      div => div.textContent?.trim() === 'Test helper text' && !div.querySelector('div')
    );

    expect(control).to.have.property('helperTextAsTooltip', true);
    expect(control.renderRoot.querySelector('#help')).to.exist;
    expect(tooltip).to.have.attribute('for', 'help');
    expect(tooltip).to.include.text('Test helper text');
    expect(below).to.have.attribute('hidden');

    control.helperText = '';
    await control.requestUpdate();
    expect(control.renderRoot.querySelector('#help')).to.not.exist;
  });

  it('does not open the picker when clicking the (?) icon in summary-item layout', async () => {
    const control = await fixture<Control>(html`
      <foxy-internal-resource-picker-control layout="summary-item" helper-text-as-tooltip>
      </foxy-internal-resource-picker-control>
    `);

    control.helperText = 'Test helper text';
    await control.requestUpdate();

    const button = control.renderRoot.querySelector('button')!;
    const help = control.renderRoot.querySelector('#help')!;
    const clickStub = stub(button, 'click');
    const mockEvent = new MouseEvent('click', { bubbles: true });
    Object.defineProperty(mockEvent, 'composedPath', { value: () => [help, control] });

    // @ts-expect-error accessing protected member for testing purposes
    control._handleHostClick(mockEvent);

    expect(clickStub).to.not.have.been.called;
    clickStub.restore();
  });

  it('clicks button when clicking outside BUTTON in summary-item layout', async () => {
    const control = await fixture<Control>(html`
      <foxy-internal-resource-picker-control
        layout="summary-item"
      ></foxy-internal-resource-picker-control>
    `);

    const button = control.renderRoot.querySelector('button')!;
    const clickStub = stub(button, 'click');

    const mockEvent = new MouseEvent('click', { bubbles: true });
    Object.defineProperty(mockEvent, 'composedPath', {
      value: () => [control],
    });

    // @ts-expect-error accessing protected member for testing purposes
    control._handleHostClick(mockEvent);

    expect(clickStub).to.have.been.calledOnce;

    clickStub.restore();
  });

  it('does not click button when layout is not summary-item', async () => {
    const control = await fixture<Control>(html`
      <foxy-internal-resource-picker-control></foxy-internal-resource-picker-control>
    `);

    const button = control.renderRoot.querySelector('button');
    const clickStub = button ? stub(button, 'click') : null;

    const mockEvent = new MouseEvent('click', { bubbles: true });
    Object.defineProperty(mockEvent, 'composedPath', {
      value: () => [control],
    });

    // @ts-expect-error accessing protected member for testing purposes
    control._handleHostClick(mockEvent);

    if (clickStub) {
      expect(clickStub).to.not.have.been.called;
      clickStub.restore();
    }
  });

  it('does not click button when clicking on BUTTON element', async () => {
    const control = await fixture<Control>(html`
      <foxy-internal-resource-picker-control
        layout="summary-item"
      ></foxy-internal-resource-picker-control>
    `);

    const button = control.renderRoot.querySelector('button')!;
    const clickStub = stub(button, 'click');

    const mockEvent = new MouseEvent('click', { bubbles: true });
    Object.defineProperty(mockEvent, 'composedPath', {
      value: () => [button],
    });

    // @ts-expect-error accessing protected member for testing purposes
    control._handleHostClick(mockEvent);

    expect(clickStub).to.not.have.been.called;

    clickStub.restore();
  });
});
