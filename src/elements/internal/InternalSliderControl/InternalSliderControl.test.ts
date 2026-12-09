import './index';
import '../InternalSelectControl/index';

import { InternalSliderControl as Control } from './InternalSliderControl';
import { expect, fixture, html } from '@open-wc/testing';
import { InternalEditableControl } from '../InternalEditableControl/InternalEditableControl';

const options = [
  { rawLabel: 'Square', value: '0' },
  { rawLabel: '8px', value: '8' },
  { rawLabel: 'Pill', value: '999' },
];

async function mount(value: string, attrs: { disabled?: boolean; readonly?: boolean } = {}) {
  let current = value;
  const control = await fixture<Control>(html`
    <foxy-internal-slider-control
      label="Corners"
      placeholder="Not set"
      ?disabled=${!!attrs.disabled}
      ?readonly=${!!attrs.readonly}
      .options=${options}
      .getValue=${() => current}
      .setValue=${(next: string) => (current = next)}
    ></foxy-internal-slider-control>
  `);
  const input = control.renderRoot.querySelector('input')!;
  const value_ = () =>
    control.renderRoot.querySelector('[data-testid="value"]')!.textContent!.trim();
  return { control, input, shown: value_, current: () => current };
}

describe('InternalSliderControl', () => {
  it('defines itself as foxy-internal-slider-control', () => {
    expect(customElements.get('foxy-internal-slider-control')).to.equal(Control);
  });

  it('extends InternalEditableControl', () => {
    expect(new Control()).to.be.instanceOf(InternalEditableControl);
  });

  it('has reactive properties "options" and "helperTextAsTooltip"', () => {
    expect(new Control()).to.have.deep.property('options', []);
    expect(new Control()).to.have.property('helperTextAsTooltip', false);
    expect(Control).to.have.deep.nested.property('properties.helperTextAsTooltip', {
      attribute: 'helper-text-as-tooltip',
      type: Boolean,
    });
  });

  it('renders the label and a range input with a step per option', async () => {
    const { control, input } = await mount('8');
    expect(control.renderRoot).to.include.text('Corners');
    expect(input).to.have.property('type', 'range');
    expect(input).to.have.property('min', '0');
    expect(input).to.have.property('max', '2');
    expect(input).to.have.property('step', '1');
    expect(control.renderRoot.querySelectorAll('.tick')).to.have.length(3);
  });

  it('shows the current option at its step', async () => {
    const { input, shown } = await mount('8');
    expect(input).to.have.property('value', '1');
    expect(input.getAttribute('aria-valuetext')).to.equal('8px');
    expect(shown()).to.equal('8px');
  });

  it('shows the placeholder and no thumb for a value with no option', async () => {
    const { control, shown } = await mount('5');
    expect(shown()).to.equal('Not set');
    expect(control.renderRoot.querySelector('.thumb')).to.not.exist;
  });

  it('sets the value of the step moved to', async () => {
    const { control, input, shown, current } = await mount('8');
    input.value = '2';
    input.dispatchEvent(new Event('input'));
    await control.requestUpdate();
    expect(current()).to.equal('999');
    expect(shown()).to.equal('Pill');
  });

  it('disables the input when disabled', async () => {
    const { input } = await mount('8', { disabled: true });
    expect(input).to.have.property('disabled', true);
  });

  it('shows only the value when readonly', async () => {
    const { control, shown } = await mount('0', { readonly: true });
    expect(control.renderRoot.querySelector('.slider')).to.have.attribute('hidden');
    expect(shown()).to.equal('Square');
  });

  it('is no taller than a select control in the same layout', async () => {
    const wrapper = await fixture<HTMLDivElement>(html`
      <div style="width: 30rem">
        <foxy-internal-slider-control label="A" .options=${options}></foxy-internal-slider-control>
        <foxy-internal-select-control layout="summary-item" label="A" .options=${options}>
        </foxy-internal-select-control>
      </div>
    `);
    const [slider, select] = Array.from(wrapper.children) as HTMLElement[];
    await (slider as Control).requestUpdate();
    expect(slider.getBoundingClientRect().height).to.be.at.most(
      select.getBoundingClientRect().height
    );
  });
});
