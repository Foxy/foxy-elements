import { expect, fixture } from '@open-wc/testing';
import { html } from 'lit-html';

import get from 'lodash-es/get';

import { InternalTextAreaControl as Control } from './index';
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

customElements.define('test-internal-text-area-control', TestControl);

describe('InternalTextControl', () => {
  it('imports and defines vaadin-text-area', () => {
    expect(customElements.get('vaadin-text-area')).to.not.be.undefined;
  });

  it('imports and defines foxy-internal-editable-control', () => {
    expect(customElements.get('foxy-internal-editable-control')).to.equal(InternalEditableControl);
  });

  it('imports and defines itself as foxy-internal-text-area-control', () => {
    expect(customElements.get('foxy-internal-text-area-control')).to.equal(Control);
  });

  it('extends InternalEditableControl', () => {
    expect(new Control()).to.be.instanceOf(InternalEditableControl);
  });

  it('renders vaadin-text-area element', async () => {
    const layout = html`<test-internal-text-area-control></test-internal-text-area-control>`;
    const control = await fixture<TestControl>(layout);
    const field = control.renderRoot.querySelector('vaadin-text-area');

    expect(field).to.not.be.null;
  });

  it('sets "errorMessage" on vaadin-text-area from "_errorMessage" on itself', async () => {
    const layout = html`<test-internal-text-area-control></test-internal-text-area-control>`;
    const control = await fixture<TestControl>(layout);
    const field = control.renderRoot.querySelector('vaadin-text-area')!;

    expect(field).to.have.property('errorMessage', '');

    control.testErrorMessage = 'test error message';
    await control.requestUpdate();

    expect(field).to.have.property('errorMessage', 'test error message');
  });

  it('sets "helperText" on vaadin-text-area from "helperText" on itself', async () => {
    const layout = html`<test-internal-text-area-control></test-internal-text-area-control>`;
    const control = await fixture<TestControl>(layout);
    const field = control.renderRoot.querySelector('vaadin-text-area')!;

    expect(field).to.have.property('helperText', 'helper_text');

    control.helperText = 'test helper text';
    await control.requestUpdate();

    expect(field).to.have.property('helperText', 'test helper text');
  });

  it('sets "placeholder" on vaadin-text-area from "placeholder" on itself', async () => {
    const layout = html`<test-internal-text-area-control></test-internal-text-area-control>`;
    const control = await fixture<TestControl>(layout);
    const field = control.renderRoot.querySelector('vaadin-text-area')!;

    expect(field).to.have.property('placeholder', 'placeholder');

    control.placeholder = 'test placeholder';
    await control.requestUpdate();

    expect(field).to.have.property('placeholder', 'test placeholder');
  });

  it('sets "label" on vaadin-text-area from "label" on itself', async () => {
    const layout = html`<test-internal-text-area-control></test-internal-text-area-control>`;
    const control = await fixture<TestControl>(layout);
    const field = control.renderRoot.querySelector('vaadin-text-area')!;

    expect(field).to.have.property('label', 'label');

    control.label = 'test label';
    await control.requestUpdate();

    expect(field).to.have.property('label', 'test label');
  });

  it('sets "disabled" on vaadin-text-area from "disabled" on itself', async () => {
    const layout = html`<test-internal-text-area-control></test-internal-text-area-control>`;
    const control = await fixture<TestControl>(layout);
    const field = control.renderRoot.querySelector('vaadin-text-area')!;

    control.disabled = true;
    await control.requestUpdate();
    expect(field).to.have.property('disabled', true);

    control.disabled = false;
    await control.requestUpdate();
    expect(field).to.have.property('disabled', false);
  });

  it('sets "readonly" on vaadin-text-area from "readonly" on itself', async () => {
    const layout = html`<test-internal-text-area-control></test-internal-text-area-control>`;
    const control = await fixture<TestControl>(layout);
    const field = control.renderRoot.querySelector('vaadin-text-area')!;

    control.readonly = true;
    await control.requestUpdate();
    expect(field).to.have.property('readonly', true);

    control.readonly = false;
    await control.requestUpdate();
    expect(field).to.have.property('readonly', false);
  });

  it('sets "checkValidity" on vaadin-text-area from "_checkValidity" on itself', async () => {
    const layout = html`<test-internal-text-area-control></test-internal-text-area-control>`;
    const control = await fixture<TestControl>(layout);
    const field = control.renderRoot.querySelector('vaadin-text-area')!;

    expect(field).to.have.property('checkValidity', get(control, '_checkValidity'));
  });

  it('sets "value" on vaadin-text-area from "_value" on itself', async () => {
    const layout = html`<test-internal-text-area-control></test-internal-text-area-control>`;
    const control = await fixture<TestControl>(layout);
    const field = control.renderRoot.querySelector('vaadin-text-area')!;

    expect(field).to.have.property('value', '');

    control.testValue = 'test_value';
    await control.requestUpdate();

    expect(field).to.have.property('value', 'test_value');
  });

  it('writes to "_value" on input', async () => {
    const layout = html`<test-internal-text-area-control></test-internal-text-area-control>`;
    const control = await fixture<TestControl>(layout);
    const field = control.renderRoot.querySelector('vaadin-text-area')!;

    expect(field).to.have.property('value', '');

    field.value = 'test_value';
    field.dispatchEvent(new CustomEvent('input'));

    expect(control).to.have.property('testValue', 'test_value');
  });

  it('submits the host nucleon form on Enter', async () => {
    const layout = html`<test-internal-text-area-control></test-internal-text-area-control>`;
    const control = await fixture<TestControl>(layout);
    const field = control.renderRoot.querySelector('vaadin-text-area')!;
    const submitMethod = stub(control.nucleon, 'submit');

    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(submitMethod).to.have.been.calledOnce;

    submitMethod.restore();
  });

  describe('summary-item layout', () => {
    async function mount() {
      return fixture<TestControl>(html`
        <test-internal-text-area-control layout="summary-item"></test-internal-text-area-control>
      `);
    }

    it('renders a plain textarea labelled by the label, in place of vaadin-text-area', async () => {
      const control = await mount();
      expect(control.renderRoot.querySelector('vaadin-text-area')).to.be.null;
      const area = control.renderRoot.querySelector('textarea')!;
      const label = control.renderRoot.querySelector('label')!;
      expect(area.id).to.equal('input');
      expect(label.getAttribute('for')).to.equal('input');
      expect(label).to.include.text('label');

      control.label = 'Foo bar';
      await control.requestUpdate();
      expect(label).to.include.text('Foo bar');
    });

    it('puts the label above the text, which takes the full width', async () => {
      const control = await mount();
      control.style.width = '400px';
      await control.requestUpdate();
      const label = control.renderRoot.querySelector('label')!.getBoundingClientRect();
      const area = control.renderRoot.querySelector('textarea')!.getBoundingClientRect();
      expect(area.top).to.be.at.least(label.bottom);
      expect(area.width).to.be.closeTo(control.getBoundingClientRect().width, 1);
    });

    it('shows as many rows as "rows" says, 3 by default', async () => {
      const control = await mount();
      const area = control.renderRoot.querySelector('textarea')!;
      expect(area.rows).to.equal(3);
      control.rows = 6;
      await control.requestUpdate();
      expect(area.rows).to.equal(6);
    });

    it('renders the placeholder and the helper text', async () => {
      const control = await mount();
      const area = control.renderRoot.querySelector('textarea')!;
      expect(area.placeholder).to.equal('placeholder');
      expect(control.renderRoot).to.include.text('helper_text');

      control.placeholder = 'Test placeholder';
      control.helperText = 'Test helper text';
      await control.requestUpdate();
      expect(area.placeholder).to.equal('Test placeholder');
      expect(control.renderRoot).to.include.text('Test helper text');
    });

    it('shows the error message only after the text loses focus', async () => {
      const control = await mount();
      control.testErrorMessage = 'Test error message';
      await control.requestUpdate();
      const error = control.renderRoot.querySelector('.text-error')!;
      expect(error).to.include.text('Test error message');
      expect(error).to.have.attribute('hidden');

      control.renderRoot.querySelector('textarea')!.dispatchEvent(new Event('blur'));
      await control.requestUpdate();
      expect(error).to.not.have.attribute('hidden');
    });

    it('shows the value and sets it on input', async () => {
      const control = await mount();
      control.testValue = 'Line one';
      await control.requestUpdate();
      const area = control.renderRoot.querySelector('textarea')!;
      expect(area.value).to.equal('Line one');

      area.value = 'Line one\nLine two';
      area.dispatchEvent(new InputEvent('input'));
      expect(control.testValue).to.equal('Line one\nLine two');
    });

    it('starts a new line on Enter rather than submitting the form', async () => {
      const control = await mount();
      const submit = stub(control.nucleon!, 'submit');
      const area = control.renderRoot.querySelector('textarea')!;
      area.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      expect(submit).to.not.have.been.called;
      submit.restore();
    });

    it('passes "disabled" and "readonly" on to the textarea', async () => {
      const control = await mount();
      const area = control.renderRoot.querySelector('textarea')!;
      expect(area.disabled).to.be.false;
      expect(area.readOnly).to.be.false;

      control.disabled = true;
      control.readonly = true;
      await control.requestUpdate();
      expect(area.disabled).to.be.true;
      expect(area.readOnly).to.be.true;
    });

    it('focuses the textarea when the row is clicked outside it and the label', async () => {
      const control = await mount();
      const area = control.renderRoot.querySelector('textarea')!;
      const focus = stub(area, 'focus');
      const click = (path: EventTarget[]) => {
        const event = new MouseEvent('click');
        Object.defineProperty(event, 'composedPath', { value: () => path });
        // @ts-expect-error accessing protected member for testing purposes
        control._handleHostClick(event);
      };

      click([control]);
      expect(focus).to.have.been.calledOnce;

      click([area, control]);
      click([control.renderRoot.querySelector('label')!, control]);
      expect(focus).to.have.been.calledOnce;
      focus.restore();
    });
  });
});
