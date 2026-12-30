import './index';

import { expect, fixture, html } from '@open-wc/testing';

import { CollectionPages } from '../CollectionPages';
import { InternalCustomerPortalTransactions } from './InternalCustomerPortalTransactions';
import { InternalSandbox } from '../../internal/InternalSandbox/InternalSandbox';
import { LitElement } from 'lit-element';
import { getByKey } from '../../../testgen/getByKey';
import { getByTag } from '../../../testgen/getByTag';
import { getByTestId } from '../../../testgen/getByTestId';
import { getTestData } from '../../../testgen/getTestData';
import { TransactionsTable } from '../TransactionsTable/TransactionsTable';

describe('InternalCustomerPortalTransactions', () => {
  it('extends LitElement', () => {
    expect(new InternalCustomerPortalTransactions()).to.be.instanceOf(LitElement);
  });

  it('has a reactive property "columns"', () => {
    const definition = { attribute: false };
    const View = InternalCustomerPortalTransactions;

    expect(View).to.have.deep.nested.property('properties.columns', definition);
    expect(new View()).to.have.deep.property('columns', []);
  });

  it('registers as foxy-internal-customer-portal-transactions', () => {
    expect(customElements.get('foxy-internal-customer-portal-transactions')).to.equal(
      InternalCustomerPortalTransactions
    );
  });

  describe('header', () => {
    it('renders custom header:before template if present', async () => {
      const customer = await getTestData('./hapi/customers/0');
      const element = await fixture<InternalCustomerPortalTransactions>(html`
        <foxy-internal-customer-portal-transactions
          .templates=${{ 'header:before': () => html`Test` }}
          .customer=${customer}
        >
        </foxy-internal-customer-portal-transactions>
      `);

      const sandbox = (await getByTestId(element, 'header:before'))!;
      expect(sandbox).to.be.instanceOf(InternalSandbox);
    });

    it('renders custom header:after template if present', async () => {
      const customer = await getTestData('./hapi/customers/0');
      const element = await fixture<InternalCustomerPortalTransactions>(html`
        <foxy-internal-customer-portal-transactions
          .templates=${{ 'header:after': () => html`Test` }}
          .customer=${customer}
        >
        </foxy-internal-customer-portal-transactions>
      `);

      const sandbox = (await getByTestId(element, 'header:after'))!;
      expect(sandbox).to.be.instanceOf(InternalSandbox);
    });

    it('renders custom foxy-i18n header with key "transaction_plural"', async () => {
      const customer = await getTestData('./hapi/customers/0');
      const view = await fixture<InternalCustomerPortalTransactions>(html`
        <foxy-internal-customer-portal-transactions lang="es" .customer=${customer}>
        </foxy-internal-customer-portal-transactions>
      `);

      const transactions = (await getByTestId(view, 'transactions')) as HTMLDivElement;
      const header = await getByKey(transactions, 'transaction_plural');

      expect(header).to.exist;
      expect(header).to.have.attribute('lang', 'es');
      expect(header).to.have.attribute('ns', 'customer-portal');
    });

    it('hides header if hiddencontrols matches "header"', async () => {
      const customer = await getTestData('./hapi/customers/0');
      const view = await fixture<InternalCustomerPortalTransactions>(html`
        <foxy-internal-customer-portal-transactions hiddencontrols="header" .customer=${customer}>
        </foxy-internal-customer-portal-transactions>
      `);

      expect(await getByKey(view, 'transaction_plural')).to.not.exist;
    });
  });

  describe('list', () => {
    it('renders custom list:before template if present', async () => {
      const customer = await getTestData('./hapi/customers/0');
      const view = await fixture<InternalCustomerPortalTransactions>(html`
        <foxy-internal-customer-portal-transactions
          .templates=${{ 'list:before': () => html`Test` }}
          .customer=${customer}
        >
        </foxy-internal-customer-portal-transactions>
      `);

      const sandbox = (await getByTestId(view, 'list:before'))!;
      expect(sandbox).to.be.instanceOf(InternalSandbox);
    });

    it('renders custom list:after template if present', async () => {
      const customer = await getTestData('./hapi/customers/0');
      const view = await fixture<InternalCustomerPortalTransactions>(html`
        <foxy-internal-customer-portal-transactions
          .templates=${{ 'list:after': () => html`Test` }}
          .customer=${customer}
        >
        </foxy-internal-customer-portal-transactions>
      `);

      const sandbox = (await getByTestId(view, 'list:after'))!;
      expect(sandbox).to.be.instanceOf(InternalSandbox);
    });

    it('renders custom foxy-collection-pages displaying transactions', async () => {
      const customer = await getTestData('./hapi/customers/0');
      const columns = [TransactionsTable.idColumn];
      const view = await fixture<InternalCustomerPortalTransactions>(html`
        <foxy-internal-customer-portal-transactions
          group="test"
          lang="es"
          .columns=${columns}
          .customer=${customer}
          .templates=${{ 'table:default': () => '' }}
        >
        </foxy-internal-customer-portal-transactions>
      `);

      const transactions = (await getByTestId(view, 'transactions')) as HTMLDivElement;
      const pages = (await getByTag(transactions, 'foxy-collection-pages')) as CollectionPages<any>;

      expect(pages).to.have.attribute(
        'first',
        'https://demo.api/hapi/transactions?customer_id=0&zoom=items'
      );

      expect(pages).to.have.attribute('group', 'test');
      expect(pages).to.have.attribute('lang', 'es');
      expect(pages).to.have.attribute('page', 'foxy-transactions-table');

      expect(pages).to.have.property('templates');
      expect(pages).to.have.property('props');
      expect(pages.props).to.have.property('.columns', columns);
      expect(pages.templates).to.have.key('default');
    });

    it('hides list if hiddencontrols matches "list"', async () => {
      const customer = await getTestData('./hapi/customers/0');
      const view = await fixture<InternalCustomerPortalTransactions>(html`
        <foxy-internal-customer-portal-transactions hiddencontrols="list" .customer=${customer}>
        </foxy-internal-customer-portal-transactions>
      `);

      const transactions = (await getByTestId(view, 'transactions'))!;
      expect(await getByTag(transactions, 'foxy-collection-pages')).to.not.exist;
    });
  });
});

describe('InternalCustomerPortalTransactions part tokens', () => {
  const cardCases = [
    {
      token: '--lumo-card-border',
      value: '3px dashed rgb(1, 2, 3)',
      prop: 'borderTopWidth',
      initial: '1px',
      expected: '3px',
    },
    {
      token: '--lumo-card-border',
      value: '3px dashed rgb(1, 2, 3)',
      prop: 'borderTopStyle',
      initial: 'solid',
      expected: 'dashed',
    },
    {
      token: '--lumo-card-border-radius',
      value: '5px',
      prop: 'borderTopLeftRadius',
      initial: '12px',
      expected: '5px',
    },
    {
      token: '--lumo-card-background',
      value: 'rgb(4, 5, 6)',
      prop: 'backgroundColor',
      initial: 'rgba(0, 0, 0, 0)',
      expected: 'rgb(4, 5, 6)',
    },
    {
      token: '--lumo-card-box-shadow',
      value: 'rgb(7, 8, 9) 0px 2px 4px 0px',
      prop: 'boxShadow',
      initial: 'none',
      expected: 'rgb(7, 8, 9) 0px 2px 4px 0px',
    },
  ] as const;

  const cardCore = '--lumo-contrast-10pct: rgb(10, 10, 10); --lumo-border-radius-l: 12px';

  async function renderBox(tokens = '') {
    const customer = await getTestData('./hapi/customers/0');
    const wrapper = await fixture<HTMLDivElement>(html`
      <div style="${cardCore}; ${tokens}">
        <foxy-internal-customer-portal-transactions .customer=${customer}>
        </foxy-internal-customer-portal-transactions>
      </div>
    `);

    const view = wrapper.firstElementChild!;
    const transactions = (await getByTestId(view, 'transactions'))!;
    return getComputedStyle((await getByTag(transactions, 'foxy-collection-pages'))!);
  }

  for (const { token, value, prop, initial, expected } of cardCases) {
    it(`${token} sets ${prop} of the transactions box, ${initial} by default`, async () => {
      expect((await renderBox())[prop]).to.equal(initial);
      expect((await renderBox(`${token}: ${value}`))[prop]).to.equal(expected);
    });
  }
});
