import './index';

import { Data } from './types';
import { SubscriptionsTable } from './SubscriptionsTable';
import { expect, fixture, html, waitUntil } from '@open-wc/testing';
import { stub } from 'sinon';
import { FetchEvent } from '../NucleonElement/FetchEvent';
import { subscriptionLinkNavigation } from '../../../utils/open-subscription-link';
import { InternalSubscriptionAccessButton } from '../../internal/InternalSubscriptionAccessButton/InternalSubscriptionAccessButton';
import { generateTests } from '../NucleonElement/generateTests';
import { parseFrequency } from '../../../utils/parse-frequency';
import { getSubscriptionStatus } from '../../../utils/get-subscription-status';
import { getTestData } from '../../../testgen/getTestData';

type Refs = {
  frequencies: HTMLSpanElement[];
  summaries: HTMLSpanElement[];
  statuses: HTMLSpanElement[];
  wrapper: HTMLDivElement;
  links: HTMLAnchorElement[];
  i18n: HTMLElement[];
};

const url = 'https://demo.api/hapi/subscriptions?customer_id=0&zoom=transaction_template:items';

describe('SubscriptionsTable', () => {
  generateTests<Data, SubscriptionsTable, Refs>({
    parent: url,
    href: url,
    tag: 'foxy-subscriptions-table',
    isEmptyValid: true,
    maxTestsPerState: 5,
    assertions: {
      busy({ refs, element }) {
        expect(refs.wrapper).to.have.attribute('aria-busy', 'true');
        refs.i18n?.forEach(ref => expect(ref).to.have.attribute('lang', element.lang));
      },

      fail({ refs, element }) {
        expect(refs.wrapper).to.have.attribute('aria-busy', 'false');
        refs.i18n?.forEach(ref => expect(ref).to.have.attribute('lang', element.lang));
      },

      idle({ refs, element }) {
        expect(refs.wrapper).to.have.attribute('aria-busy', 'false');
        refs.i18n?.forEach(ref => expect(ref).to.have.attribute('lang', element.lang));

        element.data?._embedded['fx:subscriptions'].forEach((subscription, index) => {
          const frequencyRef = refs.frequencies[index];
          const summaryRef = refs.summaries[index];
          const statusRef = refs.statuses[index];
          const linkRef = refs.links[index];

          expect(linkRef).to.have.attribute('href', subscription._links['fx:sub_token_url'].href);

          {
            const cart = subscription._embedded['fx:transaction_template'];
            const amount = `${cart.total_order} ${cart.currency_code}`;
            const options = { ...parseFrequency(subscription.frequency), amount };
            const key = `price_${subscription.frequency === '.5m' ? 'twice_a_month' : 'recurring'}`;

            expect(frequencyRef).to.have.deep.property('options', options);
            expect(frequencyRef).to.have.attribute('key', key);
          }

          {
            const items = subscription._embedded['fx:transaction_template']._embedded['fx:items'];
            const options = {
              count_minus_one: items.length - 1,
              first_item: items[0],
              count: items.length,
            };

            expect(summaryRef).to.have.deep.property('options', options);
            expect(summaryRef).to.have.attribute('key', 'transaction_summary');
          }

          {
            expect(statusRef).to.have.deep.property('options', subscription);
            expect(statusRef).to.have.attribute(
              'key',
              `status_${getSubscriptionStatus(subscription)}`
            );
          }
        });
      },
    },
  });

  describe('current user scope', () => {
    const create = async () => {
      const element = new SubscriptionsTable();
      element.data = await getTestData<any>(
        './hapi/subscriptions?customer_id=0&zoom=transaction_template:items'
      );
      return element;
    };

    it('keeps selectors unchanged without a scope and with store_full_access', async () => {
      const element = await create();

      [null, 'store_full_access'].forEach(scope => {
        element.currentUserScope = scope;
        expect(element.hiddenSelector.toString()).to.equal('');
        expect(element.readonlySelector.toString()).to.equal('');
      });
    });

    it('is read-only with subscriptions_read customers_read', async () => {
      const element = await create();
      element.currentUserScope = 'subscriptions_read customers_read';
      expect(element.readonlySelector.matches('any-control', true)).to.be.true;
      expect(element.hiddenSelector.matches('delete', true)).to.be.true;

      element.currentUserScope = 'subscriptions_write';
      expect(element.readonlySelector.matches('any-control', true)).to.be.false;
    });

    it('renders rows without the cart when it is not zoomed', async () => {
      const data = await getTestData<any>('./hapi/subscriptions?customer_id=0');
      data._embedded['fx:subscriptions'].forEach((sub: any) => delete sub._embedded);
      const element = await fixture<SubscriptionsTable>(
        html`<foxy-subscriptions-table .data=${data}></foxy-subscriptions-table>`
      );

      await element.updateComplete;
      expect(element.renderRoot.querySelectorAll('[data-testclass~="links"]')).to.have.length(
        data._embedded['fx:subscriptions'].length
      );
    });
  });
  describe('update action', () => {
    const accessURL = 'https://example.com/cart?sub_access=xyz';

    const setup = async (
      withAccessLink: boolean,
      respond: (request: Request) => Promise<Response> = () =>
        Promise.resolve(new Response(null, { status: 500 }))
    ) => {
      const data = await getTestData<Data>(
        './hapi/subscriptions?customer_id=0&zoom=transaction_template:items'
      );

      const subscription = data._embedded['fx:subscriptions'][0];

      if (withAccessLink) {
        const links = subscription._links as Record<string, { href: string }>;
        links['fx:sub_access_url'] = { href: `${accessURL}&expired=true` };
      }

      const requests: Request[] = [];
      const wrapper = await fixture<HTMLDivElement>(html`
        <div
          @fetch=${(evt: FetchEvent) => {
            requests.push(evt.request);
            evt.respondWith(respond(evt.request));
          }}
        >
          <foxy-subscriptions-table .data=${data}></foxy-subscriptions-table>
        </div>
      `);

      const element = wrapper.firstElementChild as SubscriptionsTable;
      await element.updateComplete;

      const action = element.renderRoot.querySelector('[data-testclass~="links"]') as HTMLElement;
      return { action, element, requests, subscription };
    };

    it('renders a button that opens fx:sub_access_url in a new tab when the subscription has that link', async () => {
      const { action, element, subscription } = await setup(true);
      expect(action).to.be.instanceOf(InternalSubscriptionAccessButton);
      expect(action).to.have.attribute('target', '_blank');
      expect(action).to.have.attribute('href', subscription._links.self.href);
      expect(action).to.have.attribute('rel', 'fx:sub_access_url');
      expect(action).to.have.attribute('ns', `${element.ns} update-button`);
    });

    it('renders a link to fx:sub_token_url when the subscription has no fx:sub_access_url', async () => {
      const { action, subscription } = await setup(false);
      expect(action).to.be.instanceOf(HTMLAnchorElement);
      expect(action).to.have.attribute('href', subscription._links['fx:sub_token_url'].href);
      expect(action).to.have.attribute('target', '_blank');
    });

    it('opens a fresh fx:sub_access_url in a new tab on click', async () => {
      const newWindow = { opener: window, location: { href: '' }, close: stub() };
      const open = stub(subscriptionLinkNavigation, 'open').returns(newWindow as unknown as Window);

      const body = JSON.stringify({ _links: { 'fx:sub_access_url': { href: accessURL } } });

      try {
        const { action, requests, subscription } = await setup(true, () =>
          Promise.resolve(new Response(body))
        );

        const button = action as InternalSubscriptionAccessButton;
        await button.updateComplete;
        button.renderRoot.querySelector('button')!.click();

        expect(open.callCount).to.equal(1);
        expect(newWindow.opener).to.be.null;
        await waitUntil(() => newWindow.location.href !== '', undefined, { timeout: 5000 });
        expect(newWindow.location.href).to.equal(accessURL);
        expect(requests[0].url).to.equal(subscription._links.self.href);
      } finally {
        open.restore();
      }
    });
  });
});
