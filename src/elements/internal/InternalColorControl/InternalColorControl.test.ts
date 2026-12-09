import './index';
import '../InternalSelectControl/index';

import { InternalColorControl as Control } from './InternalColorControl';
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
    alpha: root.querySelector<HTMLInputElement>('[data-testid="alpha"]')!,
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

  it('renders the label, the value, its opacity and the helper text', async () => {
    const { control, hex, alpha, picker } = await mount('#FF000080');
    expect(control.renderRoot).to.include.text('Button color');
    expect(control.renderRoot).to.include.text('Note');
    expect(hex.value).to.equal('#FF000080');
    expect(alpha.value).to.equal('50');
    expect(picker.value).to.equal('#ff0000');
  });

  it('shows the fallback as the placeholder and in the swatch while empty', async () => {
    const { hex, alpha, swatch } = await mount('', { fallback: '#00ff00' });
    expect(hex.placeholder).to.equal('#00FF00');
    expect(alpha.value).to.equal('');
    expect(swatch.getAttribute('style')).to.include('#00FF00');
    expect(swatch.classList.contains('empty')).to.be.false;
  });

  it('uses the placeholder and an empty swatch with no value and no fallback', async () => {
    const { hex, swatch } = await mount('');
    expect(hex.placeholder).to.equal('Default');
    expect(swatch.classList.contains('empty')).to.be.true;
  });

  it('sets the value typed, trimmed', async () => {
    const { type, current } = await mount('');
    await type('#hex', ' #123456 ');
    expect(current()).to.equal('#123456');
  });

  it('sets the opacity as the last two digits, and drops them at 100%', async () => {
    const { type, current } = await mount('#FF0000');
    await type('[data-testid="alpha"]', '50');
    expect(current()).to.equal('#FF000080');
    await type('[data-testid="alpha"]', '100');
    expect(current()).to.equal('#FF0000');
  });

  it('ignores an opacity that is not a whole number from 0 to 100', async () => {
    const { type, current } = await mount('#FF0000');
    await type('[data-testid="alpha"]', '150');
    expect(current()).to.equal('#FF0000');
  });

  it('keeps the opacity when a color is picked', async () => {
    const { type, current } = await mount('#FF000080');
    await type('[data-testid="picker"]', '#0000ff');
    expect(current()).to.equal('#0000FF80');
  });

  it('disables its inputs when disabled', async () => {
    const { hex, alpha, picker } = await mount('#FF0000', { disabled: true });
    expect(hex.disabled).to.be.true;
    expect(alpha.disabled).to.be.true;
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
