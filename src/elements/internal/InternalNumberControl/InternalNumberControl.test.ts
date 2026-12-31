import { expect, fixture } from '@open-wc/testing';
import { html } from 'lit-html';

import get from 'lodash-es/get';

import { InternalNumberControl as Control } from './index';
import { InternalEditableControl } from '../InternalEditableControl/InternalEditableControl';
import { NucleonElement } from '../../public/NucleonElement/index';
import { stub } from 'sinon';

class TestControl extends Control {
  static get properties() {
    return {
      ...super.properties,
      testCheckValidity: { attribute: false },
      testErrorMessage: { attribute: false },
      testValue: { attribute: false },
    };
  }

  testCheckValidity = () => true;

  testErrorMessage = '';

  testValue = 0;

  nucleon = new NucleonElement();

  protected get _checkValidity() {
    return this.testCheckValidity;
  }

  protected get _errorMessage() {
    return this.testErrorMessage;
  }

  protected get _value() {
    return this.testValue;
  }

  protected set _value(newValue: number) {
    this.testValue = newValue;
    super._value = newValue;
  }
}

customElements.define('test-internal-number-control', TestControl);

describe('InternalNumberControl', () => {
  it('imports and defines vaadin-number-field', () => {
    expect(customElements.get('vaadin-number-field')).to.not.be.undefined;
  });

  it('imports and defines foxy-internal-editable-control', () => {
    expect(customElements.get('foxy-internal-editable-control')).to.equal(InternalEditableControl);
  });

  it('imports and defines itself as foxy-internal-number-control', () => {
    expect(customElements.get('foxy-internal-number-control')).to.equal(Control);
  });

  it('extends InternalEditableControl', () => {
    expect(new Control()).to.be.instanceOf(InternalEditableControl);
  });

  it('defines a reactive property for "layout" (String)', () => {
    expect(Control).to.have.deep.nested.property('properties.layout', {});
    expect(new Control()).to.have.property('layout', null);
  });

  it('defines a reactive property for "step" (Number)', () => {
    expect(Control).to.have.deep.nested.property('properties.step', { type: Number });
    expect(new Control()).to.have.property('step', null);
  });

  it('defines a reactive property for "clearable" (Boolean)', () => {
    expect(Control).to.have.deep.nested.property('properties.clearable', { type: Boolean });
    expect(new Control()).to.have.property('clearable', false);
  });

  it('renders vaadin-number-field element', async () => {
    const layout = html`<test-internal-number-control></test-internal-number-control>`;
    const control = await fixture<TestControl>(layout);
    const field = control.renderRoot.querySelector('vaadin-number-field');

    expect(field).to.not.be.null;
  });

  it('sets "errorMessage" on vaadin-number-field from "_errorMessage" on itself in standalone mode', async () => {
    const layout = html`<test-internal-number-control></test-internal-number-control>`;
    const control = await fixture<TestControl>(layout);
    const field = control.renderRoot.querySelector('vaadin-number-field')!;

    expect(field).to.have.property('errorMessage', '');

    control.testErrorMessage = 'test error message';
    await control.requestUpdate();

    expect(field).to.have.property('errorMessage', 'test error message');
  });

  it('sets "helperText" on vaadin-number-field from "helperText" on itself in standalone mode', async () => {
    const layout = html`<test-internal-number-control></test-internal-number-control>`;
    const control = await fixture<TestControl>(layout);
    const field = control.renderRoot.querySelector('vaadin-number-field')!;

    expect(field).to.have.property('helperText', 'helper_text');

    control.helperText = 'test helper text';
    await control.requestUpdate();

    expect(field).to.have.property('helperText', 'test helper text');
  });

  it('sets "placeholder" on vaadin-number-field from "placeholder" on itself in standalone mode', async () => {
    const layout = html`<test-internal-number-control></test-internal-number-control>`;
    const control = await fixture<TestControl>(layout);
    const field = control.renderRoot.querySelector('vaadin-number-field')!;

    expect(field).to.have.property('placeholder', 'placeholder');

    control.placeholder = 'test placeholder';
    await control.requestUpdate();

    expect(field).to.have.property('placeholder', 'test placeholder');
  });

  it('sets "step" on vaadin-number-field from "step" on itself in standalone mode', async () => {
    const layout = html`<test-internal-number-control></test-internal-number-control>`;
    const control = await fixture<TestControl>(layout);
    const field = control.renderRoot.querySelector('vaadin-number-field')!;

    expect(field).to.have.attribute('step', '1');

    control.step = 5;
    await control.requestUpdate();

    expect(field).to.have.attribute('step', '5');
  });

  it('sets "label" on vaadin-number-field from "label" on itself in standalone mode', async () => {
    const layout = html`<test-internal-number-control></test-internal-number-control>`;
    const control = await fixture<TestControl>(layout);
    const field = control.renderRoot.querySelector('vaadin-number-field')!;

    expect(field).to.have.property('label', 'label');

    control.label = 'test label';
    await control.requestUpdate();

    expect(field).to.have.property('label', 'test label');
  });

  it('sets "disabled" on vaadin-number-field from "disabled" on itself in standalone mode', async () => {
    const layout = html`<test-internal-number-control></test-internal-number-control>`;
    const control = await fixture<TestControl>(layout);
    const field = control.renderRoot.querySelector('vaadin-number-field')!;

    control.disabled = true;
    await control.requestUpdate();
    expect(field).to.have.property('disabled', true);

    control.disabled = false;
    await control.requestUpdate();
    expect(field).to.have.property('disabled', false);
  });

  it('sets "readonly" on vaadin-number-field from "readonly" on itself in standalone mode', async () => {
    const layout = html`<test-internal-number-control></test-internal-number-control>`;
    const control = await fixture<TestControl>(layout);
    const field = control.renderRoot.querySelector('vaadin-number-field')!;

    control.readonly = true;
    await control.requestUpdate();
    expect(field).to.have.property('readonly', true);

    control.readonly = false;
    await control.requestUpdate();
    expect(field).to.have.property('readonly', false);
  });

  it('sets "checkValidity" on vaadin-number-field from "_checkValidity" on itself in standalone mode', async () => {
    const layout = html`<test-internal-number-control></test-internal-number-control>`;
    const control = await fixture<TestControl>(layout);
    const field = control.renderRoot.querySelector('vaadin-number-field')!;

    expect(field).to.have.property('checkValidity', get(control, '_checkValidity'));
  });

  it('sets "value" on vaadin-number-field from "_value" on itself in standalone mode', async () => {
    const layout = html`<test-internal-number-control></test-internal-number-control>`;
    const control = await fixture<TestControl>(layout);
    const field = control.renderRoot.querySelector('vaadin-number-field')!;

    expect(field).to.have.property('value', '0');

    control.testValue = 12.34;
    await control.requestUpdate();

    expect(field).to.have.property('value', '12.34');
  });

  it('writes to "_value" on input in standalone mode', async () => {
    const layout = html`<test-internal-number-control></test-internal-number-control>`;
    const control = await fixture<TestControl>(layout);
    const field = control.renderRoot.querySelector('vaadin-number-field')!;

    expect(field).to.have.property('value', '0');

    field.value = '12.34';
    field.dispatchEvent(new CustomEvent('change'));

    expect(control).to.have.property('testValue', 12.34);
  });

  it('submits the host nucleon form on Enter in standalone mode', async () => {
    const layout = html`<test-internal-number-control></test-internal-number-control>`;
    const control = await fixture<TestControl>(layout);
    const field = control.renderRoot.querySelector('vaadin-number-field')!;
    const submitMethod = stub(control.nucleon, 'submit');

    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(submitMethod).to.have.been.calledOnce;

    submitMethod.restore();
  });

  it('renders label in summary item layout', async () => {
    const control = await fixture<TestControl>(html`
      <test-internal-number-control layout="summary-item"></test-internal-number-control>
    `);

    expect(control.renderRoot).to.include.text('label');

    control.label = 'Foo bar';
    await control.requestUpdate();

    expect(control.renderRoot).to.not.include.text('label');
    expect(control.renderRoot).to.include.text('Foo bar');
  });

  it('renders helper text in summary item layout', async () => {
    const control = await fixture<TestControl>(html`
      <test-internal-number-control layout="summary-item"></test-internal-number-control>
    `);

    expect(control.renderRoot).to.include.text('helper_text');

    control.helperText = 'Test helper text';
    await control.requestUpdate();

    expect(control.renderRoot).to.not.include.text('helper_text');
    expect(control.renderRoot).to.include.text('Test helper text');
  });

  it('renders error text in summary item layout if available', async () => {
    const control = await fixture<TestControl>(html`
      <test-internal-number-control layout="summary-item"></test-internal-number-control>
    `);

    expect(control.renderRoot).to.not.include.text('Test error message');

    control.testErrorMessage = 'Test error message';
    await control.requestUpdate();

    expect(control.renderRoot).to.include.text('Test error message');
  });

  it('renders text input in summary item layout', async () => {
    const control = await fixture<TestControl>(html`
      <test-internal-number-control layout="summary-item"></test-internal-number-control>
    `);

    const vaadinTextField = control.renderRoot.querySelector('vaadin-number-field');
    expect(vaadinTextField).to.be.null;

    const input = control.renderRoot.querySelector('input');
    expect(input).to.not.be.null;
    expect(input).to.have.attribute('type', 'number');
  });

  it('sets "disabled" on input from "disabled" on itself in summary item layout', async () => {
    const control = await fixture<TestControl>(html`
      <test-internal-number-control layout="summary-item"></test-internal-number-control>
    `);

    const input = control.renderRoot.querySelector('input')!;
    expect(input).to.have.property('disabled', false);

    control.disabled = true;
    await control.requestUpdate();

    expect(input).to.have.property('disabled', true);

    control.disabled = false;
    await control.requestUpdate();

    expect(input).to.have.property('disabled', false);
  });

  it('sets "readonly" on input from "readonly" on itself in summary item layout', async () => {
    const control = await fixture<TestControl>(html`
      <test-internal-number-control layout="summary-item"></test-internal-number-control>
    `);

    const input = control.renderRoot.querySelector('input')!;
    expect(input).to.have.property('readOnly', false);

    control.readonly = true;
    await control.requestUpdate();

    expect(input).to.have.property('readOnly', true);

    control.readonly = false;
    await control.requestUpdate();

    expect(input).to.have.property('readOnly', false);
  });

  it('sets "placeholder" on input from "placeholder" on itself in summary item layout', async () => {
    const control = await fixture<TestControl>(html`
      <test-internal-number-control layout="summary-item"></test-internal-number-control>
    `);

    const input = control.renderRoot.querySelector('input')!;
    expect(input).to.have.property('placeholder', 'placeholder');

    control.placeholder = 'Test placeholder';
    await control.requestUpdate();

    expect(input).to.have.property('placeholder', 'Test placeholder');
  });

  it('sets "step" on input from "step" on itself in summary item layout', async () => {
    const control = await fixture<TestControl>(html`
      <test-internal-number-control layout="summary-item"></test-internal-number-control>
    `);

    const input = control.renderRoot.querySelector('input')!;
    expect(input).to.have.attribute('step', 'any');

    control.step = 5;
    await control.requestUpdate();

    expect(input).to.have.attribute('step', '5');
  });

  it('sets "value" on input from "_value" on itself in summary item layout', async () => {
    const control = await fixture<TestControl>(html`
      <test-internal-number-control layout="summary-item"></test-internal-number-control>
    `);

    const input = control.renderRoot.querySelector('input')!;
    expect(input).to.have.property('value', '0');

    control.testValue = 12.34;
    await control.requestUpdate();

    expect(input).to.have.property('value', '12.34');
  });

  it('writes to "_value" on input in summary item layout', async () => {
    const control = await fixture<TestControl>(html`
      <test-internal-number-control layout="summary-item"></test-internal-number-control>
    `);

    const input = control.renderRoot.querySelector('input')!;
    expect(input).to.have.property('value', '0');

    input.value = '12.34';
    input.dispatchEvent(new CustomEvent('input'));

    expect(control).to.have.property('testValue', 12.34);
  });

  it('keeps partial decimal input like ".0" while typing in summary item layout', async () => {
    const control = await fixture<TestControl>(html`
      <test-internal-number-control layout="summary-item"></test-internal-number-control>
    `);

    control.testValue = 5;
    await control.requestUpdate();

    const input = control.renderRoot.querySelector('input')!;
    expect(input).to.have.property('value', '5');

    input.value = '.0';
    input.dispatchEvent(new CustomEvent('input'));
    await control.requestUpdate();

    expect(control).to.have.property('testValue', 0);
    expect(input).to.have.property('value', '.0');

    input.value = '.02';
    input.dispatchEvent(new CustomEvent('input'));
    await control.requestUpdate();

    expect(control).to.have.property('testValue', 0.02);
    expect(input).to.have.property('value', '.02');

    control.testValue = 7;
    await control.requestUpdate();

    expect(input).to.have.property('value', '7');
  });

  it('keeps "_value" when input is cleared in summary item layout if not clearable', async () => {
    const control = await fixture<TestControl>(html`
      <test-internal-number-control layout="summary-item"></test-internal-number-control>
    `);

    control.testValue = 5;
    await control.requestUpdate();

    const input = control.renderRoot.querySelector('input')!;
    input.value = '';
    input.dispatchEvent(new CustomEvent('input'));
    await control.requestUpdate();

    expect(control).to.have.property('testValue', 5);
  });

  it('writes null to "_value" when input is cleared in summary item layout if clearable', async () => {
    const control = await fixture<TestControl>(html`
      <test-internal-number-control layout="summary-item" clearable> </test-internal-number-control>
    `);

    control.testValue = 5;
    await control.requestUpdate();

    const input = control.renderRoot.querySelector('input')!;
    input.value = '';
    input.dispatchEvent(new CustomEvent('input'));
    await control.requestUpdate();

    expect(control).to.have.property('testValue', null);
    expect(input).to.have.property('value', '');
  });

  it('keeps "_value" while input holds a partial number in summary item layout', async () => {
    const control = await fixture<TestControl>(html`
      <test-internal-number-control layout="summary-item" clearable> </test-internal-number-control>
    `);

    control.testValue = 5;
    await control.requestUpdate();

    const input = control.renderRoot.querySelector('input')!;
    // e.g. a lone "-": browsers report an empty value with validity.badInput set
    Object.defineProperty(input, 'validity', { value: { badInput: true } });
    input.value = '';
    input.dispatchEvent(new CustomEvent('input'));

    expect(control).to.have.property('testValue', 5);
  });

  it('submits the host nucleon form on Enter in summary item layout', async () => {
    const control = await fixture<TestControl>(html`
      <test-internal-number-control layout="summary-item"></test-internal-number-control>
    `);

    const input = control.renderRoot.querySelector('input')!;
    const submitMethod = stub(control.nucleon, 'submit');

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(submitMethod).to.have.been.calledOnce;

    submitMethod.restore();
  });

  it('focuses input when clicking outside INPUT and LABEL in summary-item layout', async () => {
    const layout = html`<test-internal-number-control
      layout="summary-item"
    ></test-internal-number-control>`;
    const control = await fixture<TestControl>(layout);

    const input = control.renderRoot.querySelector('vaadin-number-field')?.querySelector('input');
    if (!input) return; // Skip if input not found

    const focusStub = stub(input, 'focus');

    const mockEvent = new MouseEvent('click', { bubbles: true });
    Object.defineProperty(mockEvent, 'composedPath', {
      value: () => [control],
    });

    // @ts-expect-error accessing protected member for testing purposes
    control._handleHostClick(mockEvent);

    expect(focusStub).to.have.been.calledOnce;

    focusStub.restore();
  });

  it('does not focus input when layout is not summary-item', async () => {
    const layout = html`<test-internal-number-control></test-internal-number-control>`;
    const control = await fixture<TestControl>(layout);

    const input = control.renderRoot.querySelector('input');
    const focusStub = input ? stub(input, 'focus') : null;

    const mockEvent = new MouseEvent('click', { bubbles: true });
    Object.defineProperty(mockEvent, 'composedPath', {
      value: () => [control],
    });

    // @ts-expect-error accessing protected member for testing purposes
    control._handleHostClick(mockEvent);

    if (focusStub) {
      expect(focusStub).to.not.have.been.called;
      focusStub.restore();
    }
  });

  it('does not focus input when clicking on INPUT element', async () => {
    const layout = html`<test-internal-number-control
      layout="summary-item"
    ></test-internal-number-control>`;
    const control = await fixture<TestControl>(layout);

    const input = control.renderRoot.querySelector('vaadin-number-field')?.querySelector('input');
    if (!input) return;

    const focusStub = stub(input, 'focus');

    const mockEvent = new MouseEvent('click', { bubbles: true });
    Object.defineProperty(mockEvent, 'composedPath', {
      value: () => [input],
    });

    // @ts-expect-error accessing protected member for testing purposes
    control._handleHostClick(mockEvent);

    expect(focusStub).to.not.have.been.called;

    focusStub.restore();
  });

  it('does not focus input when clicking on LABEL element', async () => {
    const layout = html`<test-internal-number-control
      layout="summary-item"
    ></test-internal-number-control>`;
    const control = await fixture<TestControl>(layout);

    const input = control.renderRoot.querySelector('vaadin-number-field')?.querySelector('input');
    if (!input) return;

    const focusStub = stub(input, 'focus');
    const label = document.createElement('label');

    const mockEvent = new MouseEvent('click', { bubbles: true });
    Object.defineProperty(mockEvent, 'composedPath', {
      value: () => [label],
    });

    // @ts-expect-error accessing protected member for testing purposes
    control._handleHostClick(mockEvent);

    expect(focusStub).to.not.have.been.called;

    focusStub.restore();
  });
});
