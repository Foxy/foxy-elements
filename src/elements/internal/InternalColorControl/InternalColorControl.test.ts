import './index';
import '../InternalSelectControl/index';

import { InternalColorControl as Control, pickedToHex } from './InternalColorControl';
import { InternalEditableControl } from '../InternalEditableControl/InternalEditableControl';
import { expect, fixture, html } from '@open-wc/testing';

async function mount(
  value: string,
  opts: { fallback?: string; layout?: string; disabled?: boolean } = {}
) {
  let current = value;
  const control = await fixture<Control>(html`
    <foxy-internal-color-control
      label="Button color"
      placeholder="Default"
      layout=${opts.layout ?? 'summary-item'}
      helper-text="Note"
      ?disabled=${!!opts.disabled}
      .fallback=${opts.fallback ?? ''}
      .getValue=${() => current}
      .setValue=${(next: string) => (current = next)}
    ></foxy-internal-color-control>
  `);
  const root = control.renderRoot;
  const type = async (selector: string, text: string) => {
    const input = root.querySelector<HTMLInputElement>(selector)!;
    input.value = text;
    input.dispatchEvent(new Event('input'));
    await control.requestUpdate();
  };
  return {
    control,
    hex: root.querySelector<HTMLInputElement>('#hex')!,
    picker: root.querySelector<HTMLInputElement>('[data-testid="picker"]')!,
    swatch: root.querySelector<HTMLElement>('.swatch')!,
    type,
    current: () => current,
  };
}

describe('InternalColorControl', () => {
  it('defines itself as foxy-internal-color-control', () => {
    expect(customElements.get('foxy-internal-color-control')).to.equal(Control);
  });

  it('extends InternalEditableControl', () => {
    expect(new Control()).to.be.instanceOf(InternalEditableControl);
  });

  it('has reactive properties "fallback", "layout" and "helperTextAsTooltip"', () => {
    const control = new Control();
    expect(control).to.have.property('fallback', '');
    expect(control).to.have.property('layout', null);
    expect(control).to.have.property('helperTextAsTooltip', false);
    expect(Control).to.have.deep.nested.property('properties.layout', { reflect: true });
  });

  it('renders the label, the value and the helper text', async () => {
    const { control, hex } = await mount('#FF000080');
    expect(control.renderRoot).to.include.text('Button color');
    expect(control.renderRoot).to.include.text('Note');
    expect(hex.value).to.equal('#FF000080');
    expect(control.renderRoot.querySelector('[data-testid="alpha"]')).to.not.exist;
  });

  it('asks the system picker for its opacity control', async () => {
    const { picker } = await mount('#FF0000');
    expect(picker.type).to.equal('color');
    expect(picker.hasAttribute('alpha')).to.be.true;
  });

  it('exposes the helper text as the "helper-text" part', async () => {
    const { control } = await mount('#FF0000');
    const part = control.renderRoot.querySelector('[part="helper-text"]');
    expect(part).to.include.text('Note');
  });

  it('shows the fallback as the placeholder and in the swatch while empty', async () => {
    const { hex, swatch } = await mount('', { fallback: '#00ff00' });
    expect(hex.placeholder).to.equal('#00FF00');
    expect(swatch.getAttribute('style')).to.include('#00FF00');
    expect(swatch.classList.contains('empty')).to.be.false;
  });

  it('uses the placeholder and an empty swatch with no value and no fallback', async () => {
    const { hex, swatch } = await mount('');
    expect(hex.placeholder).to.equal('Default');
    expect(swatch.classList.contains('empty')).to.be.true;
  });

  it('keeps the text as typed while editing, then shows the value it was given', async () => {
    const inherited = '#111827';
    let current = '';
    const control = await fixture<Control>(html`
      <foxy-internal-color-control
        layout="summary-item"
        label="Button color"
        .getValue=${() => current || inherited}
        .setValue=${(next: string) => (current = next === inherited ? '' : next)}
      ></foxy-internal-color-control>
    `);
    const hex = control.renderRoot.querySelector<HTMLInputElement>('#hex')!;
    expect(hex.value).to.equal(inherited);

    hex.value = '';
    hex.dispatchEvent(new Event('input'));
    await control.requestUpdate();
    expect(hex.value).to.equal('');

    hex.dispatchEvent(new Event('blur'));
    await control.requestUpdate();
    expect(hex.value).to.equal(inherited);
  });

  it('sets the value typed, trimmed', async () => {
    const { type, current } = await mount('');
    await type('#hex', ' #123456 ');
    expect(current()).to.equal('#123456');
  });

  it('sets the picked color, keeping the opacity where the picker has no opacity control', async () => {
    const { type, current } = await mount('#FF000080');
    await type('[data-testid="picker"]', '#0000ff');
    const pickerHasAlpha = 'alpha' in document.createElement('input');
    expect(current()).to.equal(pickerHasAlpha ? '#0000FF' : '#0000FF80');
  });

  it('reads the picker value as a hex, with opacity when not opaque', () => {
    expect(pickedToHex('#00ff7f')).to.equal('#00FF7F');
    expect(pickedToHex('#00FF7F80')).to.equal('#00FF7F80');
    expect(pickedToHex('color(srgb 1 0 0)')).to.equal('#FF0000');
    expect(pickedToHex('color(srgb 1 0 0 / 1)')).to.equal('#FF0000');
    expect(pickedToHex('color(srgb 0 0.5 1 / 0.5)')).to.equal('#0080FF80');
    expect(pickedToHex('color(srgb 0 0 0 / 25%)')).to.equal('#00000040');
    expect(pickedToHex('color(srgb 1.2 -0.1 0)')).to.equal('#FF0000');
    expect(pickedToHex('red')).to.equal('');
  });

  it('disables its inputs when disabled', async () => {
    const { hex, picker } = await mount('#FF0000', { disabled: true });
    expect(hex.disabled).to.be.true;
    expect(picker.disabled).to.be.true;
  });

  it('is no taller than a select control in the summary-item layout', async () => {
    const wrapper = await fixture<HTMLDivElement>(html`
      <div style="width: 30rem">
        <foxy-internal-color-control layout="summary-item" label="A" helper-text="">
        </foxy-internal-color-control>
        <foxy-internal-select-control layout="summary-item" label="A" helper-text="">
        </foxy-internal-select-control>
      </div>
    `);
    const [color, select] = Array.from(wrapper.children) as HTMLElement[];
    await (color as Control).requestUpdate();
    expect(color.getBoundingClientRect().height).to.be.at.most(
      select.getBoundingClientRect().height
    );
  });

  it('puts the label above a bordered box in the standalone layout', async () => {
    const { control } = await mount('#FF0000', { layout: 'standalone' });
    const label = control.renderRoot.querySelector('label[for="hex"]')!;
    const box = control.renderRoot.querySelector('.box')!;
    expect(label.getBoundingClientRect().bottom).to.be.at.most(box.getBoundingClientRect().top);
  });
});
