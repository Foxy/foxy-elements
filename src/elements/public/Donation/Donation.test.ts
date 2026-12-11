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
    expect(css(group.shadowRoot!.querySelector('.overflow-hidden')!).backgroundColor).to.equal(
      'rgb(5, 5, 5)'
    );

    expect(css(choice.querySelector('.border-t:not(.hidden)')!).borderTopColor).to.equal(
      'rgb(10, 10, 10)'
    );
  });

  it('uses --lumo-panel-background and --lumo-panel-divider-color', async () => {
    const { group, choice } = await render(
      '--lumo-panel-background: rgb(1, 2, 3); --lumo-panel-divider-color: rgb(4, 5, 6)'
    );

    expect(css(group.shadowRoot!.querySelector('.overflow-hidden')!).backgroundColor).to.equal(
      'rgb(1, 2, 3)'
    );

    expect(css(choice.querySelector('.border-t:not(.hidden)')!).borderTopColor).to.equal(
      'rgb(4, 5, 6)'
    );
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
});
