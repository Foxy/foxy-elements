import { expect, fixture } from '@open-wc/testing';
import { html } from 'lit-html';

import { InternalEditableControl } from '../InternalEditableControl/InternalEditableControl';
import { InternalSourceControl as Control } from './index';
import { NucleonElement } from '../../public/NucleonElement/index';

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

  testValue = '';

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

  protected set _value(newValue: string) {
    this.testValue = newValue;
    super._value = newValue;
  }
}

customElements.define('test-internal-source-control', TestControl);

describe('InternalSourceControl', () => {
  it('imports and defines foxy-internal-editable-control', () => {
    expect(customElements.get('foxy-internal-editable-control')).to.equal(InternalEditableControl);
  });

  it('imports and defines itself as foxy-internal-source-control', () => {
    expect(customElements.get('foxy-internal-source-control')).to.equal(Control);
  });

  it('extends InternalEditableControl', () => {
    expect(new Control()).to.be.instanceOf(InternalEditableControl);
  });

  it('renders textarea element', async () => {
    const layout = html`<test-internal-source-control></test-internal-source-control>`;
    const control = await fixture<TestControl>(layout);
    const field = control.renderRoot.querySelector('textarea');

    expect(field).to.not.be.null;
  });

  it('sets "placeholder" on textarea from "placeholder" on itself', async () => {
    const layout = html`<test-internal-source-control></test-internal-source-control>`;
    const control = await fixture<TestControl>(layout);
    const field = control.renderRoot.querySelector('textarea')!;

    expect(field).to.have.property('placeholder', 'placeholder');

    control.placeholder = 'test placeholder';
    await control.requestUpdate();

    expect(field).to.have.property('placeholder', 'test placeholder');
  });

  it('renders textarea label from "label" on itself', async () => {
    const layout = html`<test-internal-source-control></test-internal-source-control>`;
    const control = await fixture<TestControl>(layout);
    const field = control.renderRoot.querySelector('textarea')!;

    expect(field.labels[0]).to.contain.text('label');

    control.label = 'test label';
    await control.requestUpdate();

    expect(field.labels[0]).to.contain.text('test label');
  });

  it('renders helper text from "helperText" on itself', async () => {
    const layout = html`<test-internal-source-control></test-internal-source-control>`;
    const control = await fixture<TestControl>(layout);
    const field = control.renderRoot.querySelector('textarea')!;

    expect(field.labels[0]).to.contain.text('helper_text');

    control.helperText = 'test helper text';
    await control.requestUpdate();

    expect(field.labels[0]).to.contain.text('test helper text');
  });

  it('in the summary-item layout, puts the label above the editor and the helper text below it', async () => {
    const layout = html`<test-internal-source-control
      layout="summary-item"
    ></test-internal-source-control>`;
    const control = await fixture<TestControl>(layout);
    control.label = 'Custom CSS';
    control.helperText = 'Applies to every element';
    await control.requestUpdate();

    const label = control.renderRoot.querySelector('[part="label"]')!;
    const helper = control.renderRoot.querySelector('[part="helper-text"]')!;
    const editor = control.renderRoot.querySelector('[part="editor"]')!;

    expect(label).to.have.trimmed.text('Custom CSS');
    expect(helper).to.have.trimmed.text('Applies to every element');
    expect(label.compareDocumentPosition(editor) & Node.DOCUMENT_POSITION_FOLLOWING).to.not.equal(
      0
    );
    expect(editor.compareDocumentPosition(helper) & Node.DOCUMENT_POSITION_FOLLOWING).to.not.equal(
      0
    );
  });

  it('in the summary-item layout, hides an empty label and helper text', async () => {
    const layout = html`<test-internal-source-control
      layout="summary-item"
    ></test-internal-source-control>`;
    const control = await fixture<TestControl>(layout);
    control.label = '';
    control.helperText = '';
    await control.requestUpdate();

    expect(control.renderRoot.querySelector('[part="label"]')).to.have.attribute('hidden');
    expect(control.renderRoot.querySelector('[part="helper-text"]')).to.have.attribute('hidden');
  });

  it('renders error message if present', async () => {
    const layout = html`<test-internal-source-control></test-internal-source-control>`;
    const control = await fixture<TestControl>(layout);

    expect(control.renderRoot).not.to.contain.text('test_error_message');

    control.testErrorMessage = 'test_error_message';
    await control.requestUpdate();

    expect(control.renderRoot).to.contain.text('test_error_message');
  });

  it('sets "disabled" on textarea from "disabled" on itself', async () => {
    const layout = html`<test-internal-source-control></test-internal-source-control>`;
    const control = await fixture<TestControl>(layout);
    const field = control.renderRoot.querySelector('textarea')!;

    control.disabled = true;
    await control.requestUpdate();
    expect(field).to.have.attribute('disabled');

    control.disabled = false;
    await control.requestUpdate();
    expect(field).to.not.have.attribute('disabled');
  });

  it('sets "readonly" on textarea from "readonly" on itself', async () => {
    const layout = html`<test-internal-source-control></test-internal-source-control>`;
    const control = await fixture<TestControl>(layout);
    const field = control.renderRoot.querySelector('textarea')!;

    control.readonly = true;
    await control.requestUpdate();
    expect(field).to.have.attribute('readonly');

    control.readonly = false;
    await control.requestUpdate();
    expect(field).to.not.have.attribute('readonly');
  });

  it('sets "value" on textarea from "_value" on itself', async () => {
    const layout = html`<test-internal-source-control></test-internal-source-control>`;
    const control = await fixture<TestControl>(layout);
    const field = control.renderRoot.querySelector('textarea')!;

    expect(field).to.have.property('value', '');

    control.testValue = 'test_value';
    await control.requestUpdate();

    expect(field).to.have.property('value', 'test_value');
  });

  it('writes to "_value" on input', async () => {
    const layout = html`<test-internal-source-control></test-internal-source-control>`;
    const control = await fixture<TestControl>(layout);
    const field = control.renderRoot.querySelector('textarea')!;

    expect(field).to.have.property('value', '');

    field.value = 'test_value';
    field.dispatchEvent(new CustomEvent('input'));

    expect(control).to.have.property('testValue', 'test_value');
  });
});
