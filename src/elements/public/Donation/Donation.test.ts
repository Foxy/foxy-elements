import { fixture, expect } from '@open-wc/testing';
import { Donation } from './Donation';
import * as amounts from './test/amounts.test';
import * as anonymity from './test/anonymity.test';
import * as comment from './test/comment.test';
import * as designations from './test/designations.test';
import * as frequencies from './test/frequencies.test';
import * as metadata from './test/metadata.test';
import * as misconfigured from './test/misconfigured.test';
import { DonationSubmitEvent } from './DonationSubmitEvent';
import { getRefs } from '../../../utils/test-utils';
import { Refs } from './test/types';
import { FIXTURE_STORE, stubCatalog } from '../../storefront/lib/fixtures';
import type { CatalogStub } from '../../storefront/lib/fixtures';

customElements.define('foxy-donation', Donation);

describe('foxy-donation', () => {
  describe('misconfigured', () => {
    const layout = `<foxy-donation></foxy-donation>`;

    misconfigured.plans.forEach(plan => {
      describe(plan.description, () => {
        plan.paths.forEach(path => {
          it(path.description, async () => path.test(await fixture(layout)));
        });
      });
    });

    describe('has full coverage', () => {
      it('yes', () => misconfigured.model.testCoverage());
    });
  });

  describe('configured', () => {
    const layout = `<foxy-donation currency="usd" amount="25" store="foxy-demo" name="Donation"></foxy-donation>`;
    const suites = [designations, frequencies, anonymity, amounts, comment, metadata];

    suites.forEach(suite => {
      describe(suite.model.machine.id, () => {
        suite.model.getShortestPathPlans().forEach(plan => {
          describe(plan.description, () => {
            plan.paths.forEach(path => {
              it(path.description, async () => path.test(await fixture(layout)));
            });
          });
        });

        describe('has full coverage', () => {
          it('yes', () => suite.model.testCoverage());
        });
      });
    });

    describe('store domains', () => {
      it('supports partial store domains', async () => {
        const layout = `<foxy-donation currency="usd" amount="25" store="foxy-demo" name="Donation"></foxy-donation>`;
        const element = await fixture<Donation>(layout);

        expect(getRefs<Refs>(element).form?.action).to.equal('https://foxy-demo.foxycart.com/cart');
      });

      it('supports full store domains', async () => {
        const layout = `<foxy-donation currency="usd" amount="25" store="foxy-demo.foxycart.com" name="Donation"></foxy-donation>`;
        const element = await fixture<Donation>(layout);

        expect(getRefs<Refs>(element).form?.action).to.equal('https://foxy-demo.foxycart.com/cart');
      });

      it('supports custom store domains', async () => {
        const layout = `<foxy-donation currency="usd" amount="25" store="example.com" name="Donation"></foxy-donation>`;
        const element = await fixture<Donation>(layout);

        expect(getRefs<Refs>(element).form?.action).to.equal('https://example.com/cart');
      });
    });

    describe('submission', () => {
      it('emits cancelable "submit" event on .submit()', async () => {
        const element = await fixture<Donation>(layout);
        const onEvent = new Promise(resolve => {
          const opts = { once: true };
          element.addEventListener('submit', evt => (evt.preventDefault(), resolve(evt)), opts);
        });

        element.submit();

        expect(await onEvent).to.be.instanceOf(DonationSubmitEvent);
      });

      it('emits cancelable "submit" event upon clicking submit button', async () => {
        const element = await fixture<Donation>(layout);
        const onEvent = new Promise(resolve => {
          const opts = { once: true };
          element.addEventListener('submit', evt => (evt.preventDefault(), resolve(evt)), opts);
        });

        getRefs<Refs>(element).submit?.click();

        expect(await onEvent).to.be.instanceOf(DonationSubmitEvent);
      });

      it('includes fcsid in the form data', async () => {
        const element = await fixture<Donation>(layout);
        let formData = new FormData(getRefs<Refs>(element).form);
        expect(formData.get('fcsid')).to.be.null;

        window.FC = {};
        await new Promise(resolve => setTimeout(resolve, 1000));
        formData = new FormData(getRefs<Refs>(element).form);
        expect(formData.get('fcsid')).to.be.null;

        window.FC = { settings: { session_name: 'fcsid', session_id: '1234567890' } };
        await new Promise(resolve => setTimeout(resolve, 1000));
        formData = new FormData(getRefs<Refs>(element).form);
        expect(formData.get('fcsid')).to.equal('1234567890');

        delete window.FC;
      });
    });
  });
});

describe('foxy-donation part tokens', () => {
  const core = [
    '--lumo-primary-color: rgb(0, 0, 255)',
    '--lumo-tint: rgb(250, 250, 250)',
    '--lumo-body-text-color: rgb(40, 40, 40)',
    '--lumo-contrast-5pct: rgb(5, 5, 5)',
    '--lumo-contrast-10pct: rgb(10, 10, 10)',
    '--lumo-border-radius-l: 12px',
  ].join(';');

  async function render(tokens = '') {
    const wrapper = await fixture<HTMLDivElement>(`
      <div style="${core}; ${tokens}">
        <foxy-donation currency="usd" amount="25" store="foxy-demo" name="Donation"></foxy-donation>
      </div>
    `);

    const donation = wrapper.querySelector('foxy-donation') as Donation;
    donation.amounts = [10, 25, 50];
    await donation.updateComplete;
    const choice = donation.shadowRoot!.querySelector('[data-testid="amount"]') as HTMLElement & {
      whenReady?: Promise<unknown>;
      updateComplete: Promise<unknown>;
    };

    await choice.updateComplete;
    await new Promise(resolve => setTimeout(resolve, 100));

    return {
      donation,
      group: choice.parentElement as HTMLElement,
      choice: choice.shadowRoot!,
    };
  }

  const css = (el: Element) => getComputedStyle(el);

  it('has a transparent square backdrop by default', async () => {
    const { donation } = await render();
    expect(css(donation).backgroundColor).to.equal('rgba(0, 0, 0, 0)');
    expect(css(donation).paddingTop).to.equal('0px');
    expect(css(donation).borderTopLeftRadius).to.equal('0px');
  });

  for (const [token, value, prop, expected] of [
    ['--lumo-backdrop-background', 'rgb(1, 2, 3)', 'backgroundColor', 'rgb(1, 2, 3)'],
    ['--lumo-backdrop-padding', '17px', 'paddingTop', '17px'],
    ['--lumo-backdrop-border-radius', '9px', 'borderTopLeftRadius', '9px'],
  ] as const) {
    it(`${token} styles the host`, async () => {
      const { donation } = await render(`${token}: ${value}`);
      expect(css(donation)[prop]).to.equal(expected);
    });
  }

  it('draws the amount box as a contrast-5pct panel with contrast-10pct dividers by default', async () => {
    const { group, choice } = await render();
    expect(css(group).backgroundColor).to.equal('rgb(5, 5, 5)');

    expect(css(choice.querySelector('.border-t:not(.hidden)')!).borderTopColor).to.equal(
      'rgb(10, 10, 10)'
    );
  });

  it('uses --lumo-panel-background and --lumo-panel-divider-color', async () => {
    const { group, choice } = await render(
      '--lumo-panel-background: rgb(1, 2, 3); --lumo-panel-divider-color: rgb(4, 5, 6)'
    );

    expect(css(group).backgroundColor).to.equal('rgb(1, 2, 3)');

    expect(css(choice.querySelector('.border-t:not(.hidden)')!).borderTopColor).to.equal(
      'rgb(4, 5, 6)'
    );
  });

  it('labels the amounts as its other fields are labelled', async () => {
    const { donation } = await render();
    donation.comment = '';
    await donation.updateComplete;
    await new Promise(resolve => setTimeout(resolve, 50));
    const textArea = donation.shadowRoot!.querySelector('[data-testid="comment"]')!;
    const field = css(textArea.shadowRoot!.querySelector('[part="label"]')!);
    const label = css(donation.shadowRoot!.querySelector('[data-testid="amount-label"]')!);

    for (const prop of [
      'fontSize',
      'fontWeight',
      'color',
      'lineHeight',
      'paddingBottom',
      'marginLeft',
    ] as const) {
      expect(label[prop], prop).to.equal(field[prop]);
    }
  });

  it('colors the selected amount with the option tokens', async () => {
    const plain = await render();
    expect(css(plain.choice.querySelector('.radio')!.parentElement!).backgroundColor).to.exist;

    const checked = (root: ParentNode) =>
      Array.from(root.querySelectorAll('.radio')).find(
        radio => (radio.querySelector('input') as HTMLInputElement).checked
      )!;

    expect(css(checked(plain.choice)).backgroundColor).to.equal('rgb(0, 0, 255)');
    expect(css(checked(plain.choice).querySelector('.dot')!).backgroundColor).to.equal(
      'rgb(250, 250, 250)'
    );

    const themed = await render(
      '--lumo-option-selected-color: rgb(1, 2, 3); --lumo-option-selected-text-color: rgb(4, 5, 6)'
    );

    expect(css(checked(themed.choice)).backgroundColor).to.equal('rgb(1, 2, 3)');
    expect(css(checked(themed.choice).querySelector('.dot')!).backgroundColor).to.equal(
      'rgb(4, 5, 6)'
    );
  });

  it('colors the amounts with --lumo-price-text-color, body text color by default', async () => {
    const plain = await render();
    expect(css(plain.choice.querySelector('.choice-label')!).color).to.equal('rgb(40, 40, 40)');

    const themed = await render('--lumo-price-text-color: rgb(7, 8, 9)');
    expect(css(themed.choice.querySelector('.choice-label')!).color).to.equal('rgb(7, 8, 9)');
  });

  describe('store theme', () => {
    let stub: CatalogStub;
    let settingsRequests: string[];
    const realFetch = window.fetch;
    const themeStyle = () => document.head.querySelector('style[data-foxy-store-theme]');
    const attributes = 'currency="usd" amount="25" name="Donation"';

    beforeEach(() => {
      stub = stubCatalog();
      stub.look = { theme: { tokens: { 'primary-color': '#0057d9' }, custom_css: null } };
      settingsRequests = [];
      const stubbed = window.fetch;
      window.fetch = (input, init) => {
        const url = input instanceof Request ? input.url : String(input);
        if (!url.endsWith('/s/products/store/settings')) return stubbed(input, init);
        settingsRequests.push(url);
        return url.includes(FIXTURE_STORE)
          ? stubbed(input, init)
          : Promise.resolve(new Response('{}'));
      };
    });

    afterEach(() => {
      stub.restore();
      window.fetch = realFetch;
    });

    const settle = () => new Promise(resolve => setTimeout(resolve, 50));

    it('has a reflected boolean property "storeTheme"', async () => {
      expect(Donation).to.have.deep.nested.property('properties.storeTheme', {
        type: Boolean,
        attribute: 'store-theme',
        noAccessor: true,
      });
      const element = new Donation();
      expect(element.storeTheme).to.be.false;
      element.storeTheme = true;
      expect(element.hasAttribute('store-theme')).to.be.true;
      element.removeAttribute('store-theme');
      expect(element.storeTheme).to.be.false;
    });

    it('asks for nothing and applies nothing without store-theme', async () => {
      await fixture<Donation>(`<foxy-donation store="demo-goods" ${attributes}></foxy-donation>`);
      await settle();
      expect(settingsRequests).to.have.length(0);
      expect(themeStyle()).to.be.null;
    });

    it('applies the theme of a bare store name with store-theme', async () => {
      await fixture<Donation>(
        `<foxy-donation store-theme store="demo-goods" ${attributes}></foxy-donation>`
      );
      await settle();
      expect(settingsRequests).to.deep.equal([
        `https://${FIXTURE_STORE}/s/products/store/settings`,
      ]);
      expect(document.head.querySelectorAll('style[data-foxy-store-theme]')).to.have.length(1);
      expect(themeStyle()).to.have.attribute('data-foxy-store-theme', FIXTURE_STORE);
    });

    it('applies the theme of a store domain with store-theme', async () => {
      await fixture<Donation>(
        `<foxy-donation store-theme store="${FIXTURE_STORE}" ${attributes}></foxy-donation>`
      );
      await settle();
      expect(settingsRequests).to.have.length(1);
      expect(themeStyle()).to.exist;
    });

    it('follows the theme once store-theme is added later', async () => {
      const element = await fixture<Donation>(
        `<foxy-donation store="demo-goods" ${attributes}></foxy-donation>`
      );
      await settle();
      expect(themeStyle()).to.be.null;
      element.storeTheme = true;
      await settle();
      expect(themeStyle()).to.exist;
    });

    it('stops following when disconnected, and follows again when reconnected', async () => {
      const element = await fixture<Donation>(
        `<foxy-donation store-theme store="demo-goods" ${attributes}></foxy-donation>`
      );
      await settle();
      const parent = element.parentElement!;
      element.remove();
      themeStyle()?.remove();
      window.dispatchEvent(
        new CustomEvent('foxy-product-settings', {
          detail: {
            store: FIXTURE_STORE,
            settings: { theme: { tokens: { 'primary-color': '#112233' }, custom_css: null } },
          },
        })
      );
      expect(themeStyle()).to.be.null;
      parent.append(element);
      await settle();
      expect(themeStyle()).to.exist;
    });

    it('follows the new store when the store changes', async () => {
      const element = await fixture<Donation>(
        `<foxy-donation store-theme store="demo-goods" ${attributes}></foxy-donation>`
      );
      await settle();
      element.store = 'other-store';
      await settle();
      expect(settingsRequests).to.include(
        'https://other-store.foxycart.com/s/products/store/settings'
      );
    });
  });
});
