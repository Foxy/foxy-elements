// Vaadin is imported first on purpose: elements do the same, and the styles must still apply.
import '@vaadin/vaadin-text-field/vaadin-text-field';
import '@vaadin/vaadin-text-field/vaadin-text-area';
import '@vaadin/vaadin-text-field/vaadin-number-field';
import '@vaadin/vaadin-text-field/vaadin-integer-field';
import '@vaadin/vaadin-text-field/vaadin-password-field';
import '@vaadin/vaadin-text-field/vaadin-email-field';
import '@vaadin/vaadin-select';
import '@vaadin/vaadin-combo-box';
import '@vaadin/vaadin-date-picker';
import '@vaadin/vaadin-time-picker';
import '@vaadin/vaadin-date-time-picker';
import '@vaadin/vaadin-checkbox';
import '@vaadin/vaadin-radio-button';
import './themeable';

import { expect, fixture, html, nextFrame } from '@open-wc/testing';

const core = [
  '--lumo-size-s: 30px',
  '--lumo-size-m: 36px',
  '--lumo-contrast-10pct: rgb(10, 20, 30)',
  '--lumo-contrast-60pct: rgb(60, 60, 60)',
  '--lumo-contrast-80pct: rgb(80, 80, 80)',
  '--lumo-contrast-90pct: rgb(90, 90, 90)',
  '--lumo-border-radius: 6px',
  '--lumo-primary-color: rgb(0, 0, 255)',
  '--lumo-primary-contrast-color: rgb(255, 255, 255)',
].join(';');

type El = HTMLElement & { shadowRoot: ShadowRoot };

async function render(tag: string, attrs = '', tokens = ''): Promise<El> {
  const wrapper = await fixture<HTMLDivElement>(html`<div style="${core}; ${tokens}"></div>`);

  wrapper.innerHTML = `<${tag} ${attrs}></${tag}>`;
  const el = wrapper.firstElementChild as El;
  await nextFrame();
  await nextFrame();
  return el;
}

/** The element whose shadow root holds the `input-field` part: the tag itself or its inner field. */
function fieldOf(el: El): El {
  return (
    el.shadowRoot.querySelector('[part="input-field"]')
      ? el
      : Array.from(el.shadowRoot.querySelectorAll('*')).find(
          e => e.localName.endsWith('text-field') && e.shadowRoot
        )
  ) as El;
}

const inputField = (el: El) => fieldOf(el).shadowRoot.querySelector('[part="input-field"]')!;

const fields = [
  'vaadin-text-field',
  'vaadin-text-area',
  'vaadin-number-field',
  'vaadin-integer-field',
  'vaadin-password-field',
  'vaadin-email-field',
  'vaadin-select',
  'vaadin-combo-box',
  'vaadin-date-picker',
  'vaadin-time-picker',
];

describe('Lumo part tokens on Vaadin fields', () => {
  for (const tag of fields) {
    describe(tag, () => {
      it('looks like Lumo when no token is set', async () => {
        const style = getComputedStyle(inputField(await render(tag)));
        expect(style.backgroundColor).to.equal('rgb(10, 20, 30)');
        expect(style.borderTopLeftRadius).to.equal('6px');
        expect(style.boxShadow).to.match(/rgba\(0, 0, 0, 0\)/);
      });

      it('applies --lumo-field-background to the resting field', async () => {
        const el = await render(tag, '', '--lumo-field-background: rgb(1, 2, 3)');
        expect(getComputedStyle(inputField(el)).backgroundColor).to.equal('rgb(1, 2, 3)');
      });

      it('keeps Lumo background of the disabled state when --lumo-field-background is set', async () => {
        const el = await render(tag, 'disabled', '--lumo-field-background: rgb(1, 2, 3)');
        expect(getComputedStyle(inputField(el)).backgroundColor).to.not.equal('rgb(1, 2, 3)');
      });

      it('applies --lumo-field-border-radius', async () => {
        const el = await render(tag, '', '--lumo-field-border-radius: 14px');
        expect(getComputedStyle(inputField(el)).borderTopLeftRadius).to.equal('14px');
      });

      it('draws --lumo-field-border-color without changing the size of the field', async () => {
        const plain = await render(tag);
        const before = inputField(plain).getBoundingClientRect();
        const el = await render(tag, '', '--lumo-field-border-color: rgb(255, 0, 0)');
        const after = inputField(el).getBoundingClientRect();
        expect(getComputedStyle(inputField(el)).boxShadow).to.contain('rgb(255, 0, 0)');
        expect([after.width, after.height]).to.deep.equal([before.width, before.height]);
      });

      it('keeps the border and the focus ring when focused with the keyboard', async () => {
        const el = await render(tag, '', '--lumo-field-border-color: rgb(255, 0, 0)');
        fieldOf(el).setAttribute('focus-ring', '');
        const shadow = getComputedStyle(inputField(el)).boxShadow;
        expect(shadow).to.contain('rgb(255, 0, 0)');
        expect(shadow).to.match(/0px 0px 0px 2px/);
      });
    });
  }

  const sized = fields.filter(tag => tag !== 'vaadin-text-area');

  for (const tag of sized) {
    describe(`${tag} size`, () => {
      it('is --lumo-size-m high by default', async () => {
        const el = await render(tag);
        expect(inputField(el).getBoundingClientRect().height).to.equal(36);
      });

      it('follows --lumo-text-field-size inherited from a parent', async () => {
        const el = await render(tag, '', '--lumo-text-field-size: 52px');
        expect(inputField(el).getBoundingClientRect().height).to.equal(52);
      });

      it('stays small with theme="small" even if a parent sets --lumo-text-field-size', async () => {
        const el = await render(tag, 'theme="small"', '--lumo-text-field-size: 52px');
        expect(inputField(el).getBoundingClientRect().height).to.equal(30);
      });
    });
  }

  describe('vaadin-text-area size', () => {
    const padding = async (attrs: string, tokens = '') =>
      parseFloat(
        getComputedStyle(inputField(await render('vaadin-text-area', attrs, tokens))).paddingTop
      );

    it('pads by --lumo-size-m by default, by the inherited size when set, and stays small', async () => {
      const normal = await padding('');
      expect(await padding('', '--lumo-text-field-size: 52px')).to.be.greaterThan(normal);
      expect(await padding('theme="small"', '--lumo-text-field-size: 52px')).to.be.lessThan(normal);
    });
  });

  it('does not pass the size of vaadin-date-time-picker on to its fields', async () => {
    const el = await render('vaadin-date-time-picker');
    const picker = el.shadowRoot.querySelector('vaadin-date-time-picker-custom-field')!;
    const date = picker.querySelector('vaadin-date-time-picker-date-picker') as El;
    const field = date.shadowRoot.querySelector('vaadin-date-time-picker-date-text-field') as El;
    expect(
      field.shadowRoot.querySelector('[part="input-field"]')!.getBoundingClientRect().height
    ).to.equal(36);
  });

  const toggles = ['vaadin-select', 'vaadin-combo-box', 'vaadin-date-picker', 'vaadin-time-picker'];

  for (const tag of toggles) {
    it(`${tag} colors its toggle with --lumo-field-chevron-color, contrast-60pct by default`, async () => {
      const color = async (tokens = '') => {
        const el = await render(tag, '', tokens);
        return getComputedStyle(el.shadowRoot.querySelector('[part="toggle-button"]')!).color;
      };

      expect(await color()).to.equal('rgb(60, 60, 60)');
      expect(await color('--lumo-field-chevron-color: rgb(9, 8, 7)')).to.equal('rgb(9, 8, 7)');
    });
  }

  for (const [tag, part, attr] of [
    ['vaadin-checkbox', 'checkbox', 'checked'],
    ['vaadin-checkbox', 'checkbox', 'indeterminate'],
    ['vaadin-radio-button', 'radio', 'checked'],
  ]) {
    describe(`${tag} [${attr}]`, () => {
      const read = async (tokens = '', extra = '') => {
        const el = await render(tag, `${attr} ${extra}`, tokens);
        const node = el.shadowRoot.querySelector(`[part="${part}"]`)!;
        const after = getComputedStyle(node, '::after');
        return {
          background: getComputedStyle(node).backgroundColor,
          mark: attr === 'indeterminate' ? after.backgroundColor : after.borderTopColor,
        };
      };

      it('is primary-colored by default', async () => {
        const { background, mark } = await read();
        expect(background).to.equal('rgb(0, 0, 255)');
        expect(mark).to.equal('rgb(255, 255, 255)');
      });

      it('uses --lumo-option-selected-color and --lumo-option-selected-text-color', async () => {
        const { background, mark } = await read(
          '--lumo-option-selected-color: rgb(1, 2, 3); --lumo-option-selected-text-color: rgb(4, 5, 6)'
        );

        expect(background).to.equal('rgb(1, 2, 3)');
        expect(mark).to.equal('rgb(4, 5, 6)');
      });

      it('keeps disabled colors when disabled', async () => {
        const { background } = await read('--lumo-option-selected-color: rgb(1, 2, 3)', 'disabled');
        expect(background).to.not.equal('rgb(1, 2, 3)');
      });
    });
  }
});
