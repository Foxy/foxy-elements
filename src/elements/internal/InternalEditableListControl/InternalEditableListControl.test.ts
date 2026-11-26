import './index';

import { InternalEditableListControl as Control } from './InternalEditableListControl';
import { expect, fixture, html, oneEvent } from '@open-wc/testing';
import { InternalEditableControl } from '../InternalEditableControl/InternalEditableControl';

describe('InternalEditableListControl', () => {
  it('imports and registers foxy-internal-editable-control element', () => {
    const element = customElements.get('foxy-internal-editable-control');
    expect(element).to.equal(InternalEditableControl);
  });

  it('imports and registers itself as foxy-internal-editable-list-control element', () => {
    const element = customElements.get('foxy-internal-editable-list-control');
    expect(element).to.equal(Control);
  });

  it('extends InternalEditableControl', () => {
    expect(new Control()).to.be.instanceOf(InternalEditableControl);
  });

  it('has a reactive property "inputParams"', () => {
    expect(Control).to.have.deep.nested.property('properties.inputParams', { attribute: false });
    expect(new Control()).to.have.deep.property('inputParams', {});
  });

  it('has a reactive property "simpleValue"', () => {
    expect(new Control()).to.have.property('simpleValue', false);
    expect(Control).to.have.deep.nested.property('properties.simpleValue', {
      attribute: 'simple-value',
      type: Boolean,
    });
  });

  it('has a reactive property "layout"', () => {
    expect(Control).to.have.deep.nested.property('properties.layout', {});
    expect(new Control()).to.have.property('layout', null);
  });

  it('has a reactive property "options"', () => {
    expect(Control).to.have.deep.nested.property('properties.options', { type: Array });
    expect(new Control()).to.have.deep.property('options', []);
  });

  it('has a reactive property "units"', () => {
    expect(Control).to.have.deep.nested.property('properties.units', { type: Array });
    expect(new Control()).to.have.deep.property('units', []);
  });

  it('has a reactive property "range"', () => {
    expect(Control).to.have.deep.nested.property('properties.range', {});
    expect(new Control()).to.have.property('range', null);
  });

  it('renders basic items', async () => {
    const layout = html`<foxy-internal-editable-list-control></foxy-internal-editable-list-control>`;
    const element = await fixture<Control>(layout);

    element.getValue = () => [{ value: 'foo' }, { value: 'bar' }];
    await element.requestUpdate();

    const list = element.renderRoot.querySelector('ol') as HTMLOListElement;
    const items = [...list.children] as HTMLLIElement[];

    expect(items.length).to.equal(2);
    expect(items[0]).to.include.text('foo');
    expect(items[1]).to.include.text('bar');
  });

  it('renders items with custom text labels', async () => {
    const layout = html`<foxy-internal-editable-list-control></foxy-internal-editable-list-control>`;
    const element = await fixture<Control>(layout);

    element.getValue = () => [
      { value: '0', label: 'foo' },
      { value: '1', label: 'bar' },
    ];

    await element.requestUpdate();

    const list = element.renderRoot.querySelector('ol') as HTMLOListElement;
    const items = [...list.children] as HTMLLIElement[];

    expect(items.length).to.equal(2);
    expect(items[0]).to.include.text('foo');
    expect(items[1]).to.include.text('bar');
  });

  it('renders items with custom template labels', async () => {
    const layout = html`<foxy-internal-editable-list-control></foxy-internal-editable-list-control>`;
    const element = await fixture<Control>(layout);

    element.getValue = () => [
      { value: '0', label: html`<div>foo</div>` },
      { value: '1', label: html`<div>bar</div>` },
    ];

    await element.requestUpdate();

    const list = element.renderRoot.querySelector('ol') as HTMLOListElement;
    const items = [...list.children] as HTMLLIElement[];

    expect(items.length).to.equal(2);
    expect(items[0]).to.include.html('<div>foo</div>');
    expect(items[1]).to.include.html('<div>bar</div>');
  });

  it('can delete items', async () => {
    const layout = html`<foxy-internal-editable-list-control></foxy-internal-editable-list-control>`;
    const element = await fixture<Control>(layout);

    let value: unknown = [{ value: '0' }, { value: '1' }];
    element.getValue = () => value;
    element.setValue = newValue => (value = newValue);
    await element.requestUpdate();

    const whenChangeEmitted = oneEvent(element, 'change');
    const list = element.renderRoot.querySelector('ol') as HTMLOListElement;
    const items = [...list.children] as HTMLLIElement[];
    items[0].querySelector<HTMLButtonElement>('button[aria-label="delete"]')?.click();

    expect(value).to.deep.equal([{ value: '1' }]);
    expect(await whenChangeEmitted).to.be.instanceOf(CustomEvent);
  });

  it('can add items on Enter', async () => {
    const layout = html`<foxy-internal-editable-list-control></foxy-internal-editable-list-control>`;
    const element = await fixture<Control>(layout);

    let value: unknown = [];
    element.getValue = () => value;
    element.setValue = newValue => (value = newValue);
    await element.requestUpdate();

    const input = element.renderRoot.querySelector('input') as HTMLInputElement;
    const whenChangeEmitted = oneEvent(element, 'change');

    input.value = 'foo';
    input.dispatchEvent(new InputEvent('input'));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));

    expect(await whenChangeEmitted).to.be.instanceOf(CustomEvent);
    expect(value).to.deep.equal([{ value: 'foo', unit: '' }]);
  });

  it('can add items on Enter (csv - keep as is)', async () => {
    const layout = html`<foxy-internal-editable-list-control></foxy-internal-editable-list-control>`;
    const element = await fixture<Control>(layout);

    let value: unknown = [];
    element.getValue = () => value;
    element.setValue = newValue => (value = newValue);
    await element.requestUpdate();

    const input = element.renderRoot.querySelector('input') as HTMLInputElement;
    const whenChangeEmitted = oneEvent(element, 'change');

    input.value = 'foo,bar';
    input.dispatchEvent(new InputEvent('input'));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));

    expect(await whenChangeEmitted).to.be.instanceOf(CustomEvent);
    expect(value).to.deep.equal([{ value: 'foo,bar', unit: '' }]);
  });

  it('can add items on blur (non-range only)', async () => {
    const layout = html`<foxy-internal-editable-list-control></foxy-internal-editable-list-control>`;
    const element = await fixture<Control>(layout);

    let value: unknown = [];
    element.getValue = () => value;
    element.setValue = newValue => (value = newValue);
    await element.requestUpdate();

    const input = element.renderRoot.querySelector('input') as HTMLInputElement;
    const whenChangeEmitted = oneEvent(element, 'change');

    input.value = 'foo';
    input.dispatchEvent(new InputEvent('input'));
    input.dispatchEvent(new FocusEvent('blur'));

    expect(await whenChangeEmitted).to.be.instanceOf(CustomEvent);
    expect(value).to.deep.equal([{ value: 'foo', unit: '' }]);
  });

  it('can add items on paste (multiline text - split into multiple entries)', async () => {
    const element = await fixture<Control>(html`
      <foxy-internal-editable-list-control></foxy-internal-editable-list-control>
    `);

    let value: unknown = [];
    element.getValue = () => value;
    element.setValue = newValue => (value = newValue);
    await element.requestUpdate();

    const input = element.renderRoot.querySelector('input') as HTMLInputElement;
    const whenChangeEmitted = oneEvent(element, 'change');

    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', 'foo\nbar');
    input.dispatchEvent(new ClipboardEvent('paste', { clipboardData }));

    expect(await whenChangeEmitted).to.be.instanceOf(CustomEvent);
    expect(value).to.deep.equal([
      { value: 'foo', unit: '' },
      { value: 'bar', unit: '' },
    ]);
  });

  it('can add items on paste (csv - split into multiple entries)', async () => {
    const element = await fixture<Control>(html`
      <foxy-internal-editable-list-control></foxy-internal-editable-list-control>
    `);

    let value: unknown = [];
    element.getValue = () => value;
    element.setValue = newValue => (value = newValue);
    await element.requestUpdate();

    const input = element.renderRoot.querySelector('input') as HTMLInputElement;
    const whenChangeEmitted = oneEvent(element, 'change');

    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', 'foo,bar');
    input.dispatchEvent(new ClipboardEvent('paste', { clipboardData }));

    expect(await whenChangeEmitted).to.be.instanceOf(CustomEvent);
    expect(value).to.deep.equal([
      { value: 'foo', unit: '' },
      { value: 'bar', unit: '' },
    ]);
  });

  it('can add items on Submit button click', async () => {
    const layout = html`<foxy-internal-editable-list-control></foxy-internal-editable-list-control>`;
    const element = await fixture<Control>(layout);

    let value: unknown = [];
    element.getValue = () => value;
    element.setValue = newValue => (value = newValue);
    await element.requestUpdate();

    const input = element.renderRoot.querySelector('input') as HTMLInputElement;
    const whenChangeEmitted = oneEvent(element, 'change');

    input.value = 'foo';
    input.dispatchEvent(new InputEvent('input'));
    await element.requestUpdate();
    element.renderRoot.querySelector<HTMLElement>('button[aria-label="submit"]')?.click();

    expect(await whenChangeEmitted).to.be.instanceOf(CustomEvent);
    expect(value).to.deep.equal([{ value: 'foo', unit: '' }]);
  });

  it('renders basic datalist if options are provided', async () => {
    const layout = html`<foxy-internal-editable-list-control></foxy-internal-editable-list-control>`;
    const element = await fixture<Control>(layout);

    element.options = [{ value: 'foo' }, { value: 'bar' }];
    await element.requestUpdate();
    const input = element.renderRoot.querySelector('input') as HTMLInputElement;

    expect(input).to.have.nested.property('list.options.length', 2);
    expect(input).to.have.nested.property('list.options[0].value', 'foo');
    expect(input).to.have.nested.property('list.options[1].value', 'bar');
  });

  it('renders datalist with labels if options are provided', async () => {
    const layout = html`<foxy-internal-editable-list-control></foxy-internal-editable-list-control>`;
    const element = await fixture<Control>(layout);

    element.options = [
      { value: '0', label: 'Foo' },
      { value: '1', label: 'Bar' },
    ];

    await element.requestUpdate();
    const input = element.renderRoot.querySelector('input') as HTMLInputElement;

    expect(input).to.have.nested.property('list.options.length', 2);
    expect(input).to.have.nested.property('list.options[0].value', '0');
    expect(input).to.have.nested.property('list.options[0].textContent', 'Foo');
    expect(input).to.have.nested.property('list.options[1].value', '1');
    expect(input).to.have.nested.property('list.options[1].textContent', 'Bar');
  });

  it('passes params from .inputParams to input element', async () => {
    const layout = html`<foxy-internal-editable-list-control></foxy-internal-editable-list-control>`;
    const element = await fixture<Control>(layout);
    const input = element.renderRoot.querySelector('input') as HTMLInputElement;

    expect(input).to.not.have.attribute('data-test');

    element.inputParams = { 'data-test': 'foo' };
    await element.requestUpdate();

    expect(input).to.have.attribute('data-test', 'foo');
  });

  it('disables Submit button when input is empty', async () => {
    const layout = html`<foxy-internal-editable-list-control></foxy-internal-editable-list-control>`;
    const element = await fixture<Control>(layout);
    const button = element.renderRoot.querySelector('button[aria-label="submit"]');

    expect(button).to.have.attribute('disabled');
  });

  it('enables Submit button when input has text', async () => {
    const layout = html`<foxy-internal-editable-list-control></foxy-internal-editable-list-control>`;
    const element = await fixture<Control>(layout);
    const input = element.renderRoot.querySelector('input') as HTMLInputElement;

    input.value = 'Test';
    input.dispatchEvent(new InputEvent('input'));
    await element.requestUpdate();

    const button = element.renderRoot.querySelector('button[aria-label="submit"]');
    expect(button).to.not.have.attribute('disabled');
  });

  it('disables buttons and input when the component is disabled', async () => {
    const layout = html`<foxy-internal-editable-list-control></foxy-internal-editable-list-control>`;
    const element = await fixture<Control>(layout);
    const input = element.renderRoot.querySelector('input') as HTMLInputElement;

    input.value = 'Test';
    input.dispatchEvent(new InputEvent('input'));
    element.disabled = true;
    await element.requestUpdate();

    const controls = element.renderRoot.querySelectorAll('button, input');
    controls.forEach(control => expect(control).to.have.attribute('disabled'));
  });

  it('supports units', async () => {
    const layout = html`<foxy-internal-editable-list-control></foxy-internal-editable-list-control>`;
    const element = await fixture<Control>(layout);

    element.units = [{ value: 'foo' }, { value: 'bar' }];
    await element.requestUpdate();

    let value: unknown = [];
    element.getValue = () => value;
    element.setValue = newValue => (value = newValue);
    await element.requestUpdate();

    const whenChangeEmitted = oneEvent(element, 'change');
    const input = element.renderRoot.querySelector('input') as HTMLInputElement;
    const select = element.renderRoot.querySelector('select') as HTMLSelectElement;

    expect(select).to.have.nested.property('options.length', 2);
    expect(select).to.have.nested.property('options[0].value', 'foo');
    expect(select).to.have.nested.property('options[1].value', 'bar');

    select.value = 'foo';
    input.value = 'Test';
    input.dispatchEvent(new InputEvent('input'));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));

    await whenChangeEmitted;
    expect(value).to.deep.equal([{ value: 'Test', unit: 'foo' }]);
  });

  it('supports ranges', async () => {
    const layout = html`<foxy-internal-editable-list-control></foxy-internal-editable-list-control>`;
    const element = await fixture<Control>(layout);

    element.range = 'optional';
    await element.requestUpdate();

    let value: unknown = [];
    element.getValue = () => value;
    element.setValue = newValue => (value = newValue);
    await element.requestUpdate();

    const whenChangeEmitted = oneEvent(element, 'change');
    const inputs = element.renderRoot.querySelectorAll('input');

    inputs[0].value = 'foo';
    inputs[1].value = 'bar';
    inputs[0].dispatchEvent(new InputEvent('input'));
    inputs[1].dispatchEvent(new InputEvent('input'));
    inputs[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));

    await whenChangeEmitted;
    expect(value).to.deep.equal([{ value: 'foo..bar', unit: '' }]);
  });

  it('renders helper text', async () => {
    const control = await fixture<Control>(html`
      <foxy-internal-editable-list-control></foxy-internal-editable-list-control>
    `);

    expect(control.renderRoot).to.include.text('helper_text');

    control.helperText = 'Test helper text';
    await control.requestUpdate();

    expect(control.renderRoot).to.not.include.text('helper_text');
    expect(control.renderRoot).to.include.text('Test helper text');
  });

  it('renders error text if available', async () => {
    let control = await fixture<Control>(html`
      <foxy-internal-editable-list-control></foxy-internal-editable-list-control>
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

  it('when simpleValue is true, supports using array of strings as model', async () => {
    let value: string[] = ['foo', 'bar'];

    const control = await fixture<Control>(html`
      <foxy-internal-editable-list-control
        .getValue=${() => value}
        .setValue=${(newValue: string[]) => (value = newValue)}
        simple-value
      >
      </foxy-internal-editable-list-control>
    `);

    expect(control).to.have.deep.property('_value', [{ value: 'foo' }, { value: 'bar' }]);

    // @ts-expect-error using protected property for testing purposes
    control._value = [{ value: 'baz' }];
    expect(value).to.deep.equal(['baz']);
  });

  it('has a reactive property "sortable"', () => {
    expect(new Control()).to.have.property('sortable', false);
    expect(Control).to.have.deep.nested.property('properties.sortable', {
      attribute: 'sortable',
      type: Boolean,
    });
  });

  it('has a reactive property "allowDuplicates"', () => {
    expect(new Control()).to.have.property('allowDuplicates', false);
    expect(Control).to.have.deep.nested.property('properties.allowDuplicates', {
      attribute: 'allow-duplicates',
      type: Boolean,
    });
  });

  const makeSortable = async (values: string[], attrs = 'sortable') => {
    let value: unknown = values.map(value => ({ value }));
    const element = await fixture<Control>(html`
      <foxy-internal-editable-list-control
        .getValue=${() => value}
        .setValue=${(newValue: unknown) => (value = newValue)}
        ?sortable=${attrs.includes('sortable')}
        ?disabled=${attrs.includes('disabled')}
        ?readonly=${attrs.includes('readonly')}
      >
      </foxy-internal-editable-list-control>
    `);
    const order = () => (value as { value: string }[]).map(item => item.value);
    return { element, order };
  };

  const handles = (element: Control) =>
    element.renderRoot.querySelectorAll<HTMLElement>('[data-testid="handle"]');

  it('renders no drag handles by default', async () => {
    const { element } = await makeSortable(['a', 'b', 'c'], '');
    expect(handles(element)).to.have.length(0);
  });

  it('does not add a value that is already in the list by default', async () => {
    const { element, order } = await makeSortable(['a'], '');
    const input = element.renderRoot.querySelector('input') as HTMLInputElement;

    input.value = 'a';
    input.dispatchEvent(new InputEvent('input'));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));

    expect(order()).to.deep.equal(['a']);
  });

  it('renders no drag handles when sortable has less than 2 items', async () => {
    const { element } = await makeSortable(['a']);
    expect(handles(element)).to.have.length(0);
  });

  it('renders a drag handle for each item when sortable', async () => {
    const { element } = await makeSortable(['a', 'b', 'c']);
    expect(handles(element)).to.have.length(3);
  });

  it('renders no drag handles when sortable but disabled or readonly', async () => {
    const disabled = await makeSortable(['a', 'b', 'c'], 'sortable disabled');
    const readonly = await makeSortable(['a', 'b', 'c'], 'sortable readonly');
    expect(handles(disabled.element)).to.have.length(0);
    expect(handles(readonly.element)).to.have.length(0);
  });

  it('moves an item with ArrowDown on its handle and keeps focus on it', async () => {
    const { element, order } = await makeSortable(['a', 'b', 'c']);

    handles(element)[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    await new Promise(resolve => setTimeout(resolve));
    await element.updateComplete;

    expect(order()).to.deep.equal(['b', 'a', 'c']);
    expect(element.shadowRoot?.activeElement).to.equal(handles(element)[1]);
    expect(handles(element)[1].closest('li')).to.include.text('a');
  });

  it('does not move the first item up with ArrowUp', async () => {
    const { element, order } = await makeSortable(['a', 'b', 'c']);
    handles(element)[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    expect(order()).to.deep.equal(['a', 'b', 'c']);
  });

  it('reorders items with drag and drop', async () => {
    const { element, order } = await makeSortable(['a', 'b', 'c']);
    const items = element.renderRoot.querySelectorAll('li');
    const dataTransfer = new DataTransfer();

    handles(element)[0].dispatchEvent(new DragEvent('dragstart', { dataTransfer }));
    items[2].dispatchEvent(new DragEvent('dragover', { dataTransfer, cancelable: true }));
    items[2].dispatchEvent(new DragEvent('drop', { dataTransfer, cancelable: true }));

    expect(order()).to.deep.equal(['b', 'c', 'a']);
  });

  it('keeps the order when a drag ends without a drop', async () => {
    const { element, order } = await makeSortable(['a', 'b', 'c']);
    const items = element.renderRoot.querySelectorAll('li');
    const dataTransfer = new DataTransfer();

    handles(element)[0].dispatchEvent(new DragEvent('dragstart', { dataTransfer }));
    items[2].dispatchEvent(new DragEvent('dragover', { dataTransfer, cancelable: true }));
    handles(element)[0].dispatchEvent(new DragEvent('dragend', { dataTransfer }));

    expect(order()).to.deep.equal(['a', 'b', 'c']);
  });

  it('supports duplicate values when allowDuplicates is true', async () => {
    let value: unknown = [{ value: 'a' }];
    const element = await fixture<Control>(html`
      <foxy-internal-editable-list-control
        .getValue=${() => value}
        .setValue=${(newValue: unknown) => (value = newValue)}
        allow-duplicates
      >
      </foxy-internal-editable-list-control>
    `);

    const input = element.renderRoot.querySelector('input') as HTMLInputElement;
    input.value = 'a';
    input.dispatchEvent(new InputEvent('input'));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await element.updateComplete;

    expect((value as unknown[]).length).to.equal(2);
    expect(element.renderRoot.querySelectorAll('li')).to.have.length(2);

    element.renderRoot
      .querySelectorAll('li')[1]
      .querySelector<HTMLButtonElement>('button[aria-label="delete"]')
      ?.click();

    expect(value).to.deep.equal([{ value: 'a' }]);
  });

  it('edits an item in place with editable-items: Enter applies, empty removes, a taken value reverts', async () => {
    let value: unknown = [{ value: 'a' }, { value: 'b' }];
    const element = await fixture<Control>(html`
      <foxy-internal-editable-list-control
        .getValue=${() => value}
        .setValue=${(newValue: unknown) => (value = newValue)}
        editable-items
      >
      </foxy-internal-editable-list-control>
    `);

    const inputs = () =>
      Array.from(
        element.renderRoot.querySelectorAll<HTMLInputElement>('[data-testid="item-input"]')
      );
    expect(inputs().map(input => input.value)).to.deep.equal(['a', 'b']);

    const change = async (index: number, text: string) => {
      inputs()[index].value = text;
      inputs()[index].dispatchEvent(new Event('change'));
      await element.requestUpdate();
      await element.updateComplete;
    };

    await change(0, ' c ');
    expect(value).to.deep.equal([{ value: 'c' }, { value: 'b' }]);

    await change(0, 'b');
    expect(value, 'b is taken').to.deep.equal([{ value: 'c' }, { value: 'b' }]);
    expect(inputs()[0].value).to.equal('c');

    await change(1, '');
    expect(value).to.deep.equal([{ value: 'c' }]);
  });

  it('keeps items read-only without editable-items, or when readonly', async () => {
    const plain = await fixture<Control>(html`
      <foxy-internal-editable-list-control .getValue=${() => [{ value: 'a' }]}>
      </foxy-internal-editable-list-control>
    `);
    expect(plain.renderRoot.querySelector('[data-testid="item-input"]')).to.not.exist;

    const locked = await fixture<Control>(html`
      <foxy-internal-editable-list-control
        editable-items
        readonly
        .getValue=${() => [{ value: 'a' }]}
      >
      </foxy-internal-editable-list-control>
    `);
    expect(locked.renderRoot.querySelector('[data-testid="item-input"]')).to.not.exist;
  });
});
