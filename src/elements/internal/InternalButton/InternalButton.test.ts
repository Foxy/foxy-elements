import type { InternalButton } from './index';

import './index';

import { expect, fixture, html } from '@open-wc/testing';
import { stub } from 'sinon';

describe('InternalButton', () => {
  it('defines itself as foxy-internal-button', () => {
    expect(customElements.get('foxy-internal-button')).to.exist;
  });

  it('is an accessible button with no focusable descendants', async () => {
    const button = await fixture<InternalButton>(
      html`<foxy-internal-button aria-label="Sign out"
        ><iron-icon></iron-icon
      ></foxy-internal-button>`
    );

    expect(button).to.have.attribute('role', 'button');
    expect(button).to.have.attribute('tabindex', '0');
    expect(button.renderRoot.querySelector('button, [tabindex]')).to.not.exist;
    await expect(button).to.be.accessible();
  });

  it('renders prefix, default and suffix slots', async () => {
    const button = await fixture<InternalButton>(
      html`<foxy-internal-button></foxy-internal-button>`
    );
    expect(button.renderRoot.querySelector('[part="prefix"] slot[name="prefix"]')).to.exist;
    expect(button.renderRoot.querySelector('[part="label"] slot:not([name])')).to.exist;
    expect(button.renderRoot.querySelector('[part="suffix"] slot[name="suffix"]')).to.exist;
  });

  it('dispatches click on Enter keydown and Space keyup', async () => {
    const button = await fixture<InternalButton>(
      html`<foxy-internal-button>Go</foxy-internal-button>`
    );
    const handler = stub();
    button.addEventListener('click', handler);

    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(handler).to.have.been.calledOnce;

    const spaceDown = new KeyboardEvent('keydown', { key: ' ', cancelable: true });
    button.dispatchEvent(spaceDown);
    expect(spaceDown.defaultPrevented).to.be.true;
    expect(handler).to.have.been.calledOnce;

    button.dispatchEvent(new KeyboardEvent('keyup', { key: ' ' }));
    expect(handler).to.have.been.calledTwice;
  });

  it('blocks .click() and keyboard activation when disabled', async () => {
    const button = await fixture<InternalButton>(
      html`<foxy-internal-button disabled>Go</foxy-internal-button>`
    );

    const handler = stub();
    button.addEventListener('click', handler);

    button.click();
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    button.dispatchEvent(new KeyboardEvent('keyup', { key: ' ' }));

    expect(handler).to.not.have.been.called;
    expect(button).to.have.attribute('aria-disabled', 'true');
    expect(button).to.not.have.attribute('tabindex');
  });

  it('becomes focusable again when re-enabled', async () => {
    const button = await fixture<InternalButton>(
      html`<foxy-internal-button disabled>Go</foxy-internal-button>`
    );

    button.disabled = false;
    await button.updateComplete;

    expect(button).to.not.have.attribute('aria-disabled');
    expect(button).to.have.attribute('tabindex', '0');
  });

  it('keeps the host as click target when a slotted child is clicked', async () => {
    const button = await fixture<InternalButton>(
      html`<foxy-internal-button><span>Go</span></foxy-internal-button>`
    );

    const span = button.querySelector('span')!;
    expect(getComputedStyle(span).pointerEvents).to.equal('none');
  });

  describe('part tokens', () => {
    // Core tokens are set on the wrapper too, so the defaults are the same on any page.
    const core = [
      '--lumo-size-s: 30px',
      '--lumo-size-m: 36px',
      '--lumo-size-l: 44px',
      '--lumo-font-family: Georgia',
      '--lumo-contrast-5pct: rgb(10, 20, 30)',
      '--lumo-primary-color-50pct: rgb(1, 2, 3)',
      '--lumo-primary-color: rgb(0, 0, 255)',
      '--lumo-border-radius: 8px',
    ].join(';');

    async function render(theme: string, tokens = '', disabled = false) {
      const wrapper = await fixture<HTMLDivElement>(html`
        <div style="${core}; ${tokens}">
          <foxy-internal-button theme=${theme} ?disabled=${disabled}>Go</foxy-internal-button>
        </div>
      `);

      const button = wrapper.querySelector('foxy-internal-button') as InternalButton;
      await button.updateComplete;
      return getComputedStyle(button);
    }

    const filled = ['', 'primary', 'success', 'error', 'contrast', 'small', 'large', 'icon'];
    const textLike = ['tertiary', 'tertiary-inline'];

    const textTokens = [
      {
        token: '--lumo-button-font-family',
        value: 'Courier',
        prop: 'fontFamily',
        initial: 'Georgia',
      },
      { token: '--lumo-button-font-weight', value: '700', prop: 'fontWeight', initial: '500' },
      {
        token: '--lumo-button-letter-spacing',
        value: '3px',
        prop: 'letterSpacing',
        initial: 'normal',
      },
      {
        token: '--lumo-button-text-transform',
        value: 'uppercase',
        prop: 'textTransform',
        initial: 'none',
      },
    ] as const;

    for (const theme of [...filled, ...textLike]) {
      for (const { token, value, prop, initial } of textTokens) {
        it(`${token} sets ${prop} of a "${theme}" button, ${initial} by default`, async () => {
          expect((await render(theme))[prop]).to.equal(initial);
          expect((await render(theme, `${token}: ${value}`))[prop]).to.equal(value);
        });
      }
    }

    async function borderOf(theme: string, tokens = '') {
      // The page style stands in for Tailwind's base in a parent shadow root, which beats :host.
      const wrapper = await fixture<HTMLDivElement>(html`
        <div style="${core}; ${tokens}">
          <style>
            foxy-internal-button {
              border-width: 0;
              border-style: solid;
            }
          </style>
          <foxy-internal-button theme=${theme}>Go</foxy-internal-button>
        </div>
      `);

      const button = wrapper.querySelector('foxy-internal-button') as InternalButton;
      await button.updateComplete;
      const layer = button.renderRoot.querySelector('[part="border"]') as HTMLElement;
      return { host: getComputedStyle(button), layer: getComputedStyle(layer) };
    }

    for (const theme of filled) {
      it(`--lumo-button-border draws a border on a "${theme}" button without moving it`, async () => {
        const plain = await borderOf(theme);
        expect(plain.layer.borderTopStyle).to.equal('none');
        const height = plain.host.height;

        const bordered = await borderOf(theme, '--lumo-button-border: 2px solid rgb(255, 0, 0)');
        expect(bordered.layer.borderTopWidth).to.equal('2px');
        expect(bordered.layer.borderTopColor).to.equal('rgb(255, 0, 0)');
        expect(bordered.layer.height).to.equal(bordered.host.height);
        expect(bordered.host.height).to.equal(height);
      });
    }

    for (const theme of textLike) {
      it(`--lumo-button-border is ignored by a "${theme}" button`, async () => {
        const { layer } = await borderOf(theme, '--lumo-button-border: 2px solid rgb(255, 0, 0)');
        expect(layer.borderTopStyle).to.equal('none');
      });
    }

    const disabledFills = {
      '': 'rgb(10, 20, 30)',
      'small': 'rgb(10, 20, 30)',
      'primary': 'rgb(1, 2, 3)',
    } as const;

    for (const [theme, fill] of Object.entries(disabledFills)) {
      it(`--lumo-button-disabled-background fills a disabled "${theme}" button, ${fill} by default`, async () => {
        expect((await render(theme, '', true)).backgroundColor).to.equal(fill);
        const style = await render(theme, '--lumo-button-disabled-background: rgb(9, 9, 9)', true);
        expect(style.backgroundColor).to.equal('rgb(9, 9, 9)');
      });
    }

    it('--lumo-button-disabled-background does not touch an enabled button', async () => {
      const style = await render('primary', '--lumo-button-disabled-background: rgb(9, 9, 9)');
      expect(style.backgroundColor).to.equal('rgb(0, 0, 255)');
    });

    for (const theme of textLike) {
      it(`--lumo-button-disabled-background is ignored by a disabled "${theme}" button`, async () => {
        const style = await render(theme, '--lumo-button-disabled-background: rgb(9, 9, 9)', true);
        expect(style.backgroundColor).to.equal('rgba(0, 0, 0, 0)');
      });
    }

    for (const theme of [...filled, ...textLike]) {
      it(`--lumo-button-disabled-opacity dims a disabled "${theme}" button only`, async () => {
        expect((await render(theme, '', true)).opacity).to.equal('1');
        expect((await render(theme, '--lumo-button-disabled-opacity: 0.4', true)).opacity).to.equal(
          '0.4'
        );
        expect((await render(theme, '--lumo-button-disabled-opacity: 0.4')).opacity).to.equal('1');
      });
    }

    const sizes = {
      '': '36px',
      'primary': '36px',
      'tertiary': '36px',
      'icon': '36px',
      'small': '30px',
      'large': '44px',
    };

    for (const [theme, size] of Object.entries(sizes)) {
      it(`a "${theme}" button is ${size} high by default`, async () => {
        expect((await render(theme)).height).to.equal(size);
      });
    }

    for (const theme of ['', 'primary', 'tertiary', 'icon']) {
      it(`--lumo-button-size inherited from a parent sets the height of a "${theme}" button`, async () => {
        expect((await render(theme, '--lumo-button-size: 50px')).height).to.equal('50px');
      });
    }

    for (const theme of ['small', 'large']) {
      it(`a "${theme}" button stays ${theme} when --lumo-button-size is inherited`, async () => {
        const expected = theme === 'small' ? '30px' : '44px';
        expect((await render(theme, '--lumo-button-size: 50px')).height).to.equal(expected);
      });
    }

    it('keeps tertiary-inline height automatic when --lumo-button-size is inherited', async () => {
      const plain = await render('tertiary-inline');
      const sized = await render('tertiary-inline', '--lumo-button-size: 50px');
      expect(sized.height).to.equal(plain.height);
    });

    it('honours --lumo-button-size set on the button itself', async () => {
      const button = await fixture<InternalButton>(
        html`<foxy-internal-button style="--lumo-size-m: 36px; --lumo-button-size: 52px"
          >Go</foxy-internal-button
        >`
      );

      expect(getComputedStyle(button).height).to.equal('52px');
    });
  });
});
