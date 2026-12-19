import './index';

import { expect, fixture, html, waitUntil } from '@open-wc/testing';
import { AdminProductLogCard } from './AdminProductLogCard';
import { Data } from './types';
import { InternalCard } from '../../internal/InternalCard/InternalCard';

describe('AdminProductLogCard', () => {
  const log = (overrides: Partial<Data> = {}) =>
    ({
      _links: { self: { href: 'https://demo.api/hapi/product_logs/4127' } },
      id: 4127,
      transaction_id: null,
      type: 'updated',
      source: 'mit_admin',
      changes: { 'definition.price': { before: 17.25, after: 18.75 } },
      error_message: null,
      details: null,
      date_created: '2026-11-18T15:34:17-0800',
      ...overrides,
    } as unknown as Data);

  async function render(data: Data): Promise<AdminProductLogCard> {
    const element = await fixture<AdminProductLogCard>(html`
      <foxy-admin-product-log-card lang="en" .data=${data}></foxy-admin-product-log-card>
    `);
    await waitUntil(() => element.isBodyReady);
    return element;
  }

  const part = (element: AdminProductLogCard, id: string) =>
    element.renderRoot.querySelector<HTMLElement>(`[data-testid="${id}"]`);
  const key = (element: AdminProductLogCard, id: string) => part(element, id)?.getAttribute('key');
  const keys = (node: Element | null) =>
    Array.from(node?.querySelectorAll('foxy-i18n') ?? []).map(i18n => i18n.getAttribute('key'));
  const text = (node: Element) => node.textContent!.replace(/\s+/g, ' ').trim();

  it('registers as foxy-admin-product-log-card, an internal card with its own namespace', () => {
    expect(customElements.get('foxy-admin-product-log-card')).to.equal(AdminProductLogCard);
    expect(new AdminProductLogCard()).to.be.instanceOf(InternalCard);
    expect(AdminProductLogCard.defaultNS).to.equal('admin-product-log-card');
  });

  it('says what happened and who did it in one title, and when', async () => {
    const element = await render(log());
    expect(keys(part(element, 'title'))).to.deep.equal(['type_updated', 'source_mit_admin']);
    expect(part(element, 'transaction')).to.not.exist;
    const date = part(element, 'date')!.querySelector('foxy-i18n') as HTMLElement & {
      options: { value: string };
    };
    expect(date.options.value).to.equal('2026-11-18T15:34:17-0800');
  });

  it('names the changed fields in plain words, with short values only, two at most', async () => {
    const element = await render(
      log({
        changes: {
          'definition.description': { before: '', after: 'x'.repeat(500) },
          'definition.price': { before: 17.25, after: 18.75 },
          'collection_id': { before: 1, after: 2 },
          'definition.discount_details': { before: null, after: 'a' },
        },
      } as Partial<Data>)
    );
    const fields = Array.from(element.renderRoot.querySelectorAll('[data-testid="field"]'));
    expect(fields).to.have.length(2);
    expect(text(fields[0])).to.match(/^Price: 17\.25 → .*18\.75$/);
    expect(text(fields[1]).startsWith('Discount details: — →')).to.be.true;
    const bullets = Array.from(part(element, 'summary')!.querySelectorAll('span')).filter(
      span => span.textContent === '\u2022'
    );
    expect(bullets).to.have.length(1);
    expect(bullets[0], 'not read out').to.have.attribute('aria-hidden', 'true');
  });

  it('names a field with a long or structured value without the value', async () => {
    const element = await render(
      log({
        changes: {
          'definition.description': { before: '', after: 'x'.repeat(500) },
          'definition.options': { before: [], after: [{ name: 'size' }] },
        },
      } as Partial<Data>)
    );
    const fields = Array.from(element.renderRoot.querySelectorAll('[data-testid="field"]'));
    expect(fields.map(text)).to.deep.equal(['Description', 'Options']);
  });

  it('says why the API deleted a product, and nothing about its fields', async () => {
    const element = await render(
      log({
        type: 'deleted',
        source: 'mit_system',
        changes: { deleted_at: { before: null, after: '2026-04-03T10:15:00-0800' } },
        details: { reason: 'option_value_removed', option: 'size', value: 'S' },
      })
    );
    expect(key(element, 'reason')).to.equal('deleted_option_value_removed');
    expect(part(element, 'field')).to.not.exist;
  });

  it('shows stock an order took as one line under the title, and says if it oversold', async () => {
    const element = await render(
      log({
        type: 'stock_adjustment',
        source: 'mit_system',
        transaction_id: 3847261,
        changes: { stock_level: { before: 14, after: 12 } },
        details: { purchased_product_id: 7, stock_adjustment: -2, oversold: true },
      })
    );
    expect(keys(part(element, 'title'))).to.deep.equal(['type_stock_taken_by_order']);
    expect(text(part(element, 'stock')!)).to.match(/^14 → .*12$/);
    expect(key(element, 'transaction')).to.equal('transaction');
    expect(part(element, 'summary')!.textContent).to.include('•');
    expect(key(element, 'oversold')).to.equal('oversold');
    expect(part(element, 'field')).to.not.exist;
  });

  it('names who changed stock when no order took it', async () => {
    const element = await render(
      log({ type: 'stock_adjustment', changes: { stock_level: { before: 14, after: 20 } } })
    );
    expect(keys(part(element, 'title'))).to.deep.equal([
      'type_stock_adjustment',
      'source_mit_admin',
    ]);
    expect(part(element, 'transaction')).to.not.exist;
  });

  it('says a stock change failed, and how much was asked for and left', async () => {
    const element = await render(
      log({
        type: 'stock_adjustment',
        source: 'mit_system',
        transaction_id: 3847261,
        changes: null,
        error_message: 'Not enough stock: 2 requested, 1 left.',
        details: { requested: 2, available: 1 },
      })
    );
    expect(keys(part(element, 'title'))).to.deep.equal(['type_stock_failed']);
    const shortage = part(element, 'shortage') as HTMLElement & { options: unknown };
    expect(shortage.getAttribute('key')).to.equal('stock_shortage');
    expect(shortage.options).to.deep.equal({ requested: 2, available: 1 });
    expect(key(element, 'transaction')).to.equal('transaction');
    expect(part(element, 'stock')).to.not.exist;
    expect(part(element, 'error')).to.not.exist;
  });

  it('shows a type or source it does not know as the API gives it, and an error if there is one', async () => {
    const element = await render(
      log({
        type: 'archived' as Data['type'],
        source: 'mit_import',
        changes: null,
        error_message: 'Stock could not be changed.',
      })
    );
    expect(key(element, 'type')).to.equal('type_other');
    expect(key(element, 'source')).to.equal('source_other');
    expect(part(element, 'summary')).to.not.exist;
    expect(text(part(element, 'error')!)).to.equal('Stock could not be changed.');
  });

  it('shows an icon for the kind of entry', async () => {
    const icon = async (overrides: Partial<Data>) =>
      part(await render(log(overrides)), 'icon')!.getAttribute('data-icon');
    const stock = { stock_level: { before: 14, after: 12 } };
    expect(await icon({})).to.equal('updated');
    expect(await icon({ type: 'created' })).to.equal('created');
    expect(await icon({ type: 'deleted' })).to.equal('deleted');
    expect(await icon({ type: 'stock_adjustment', changes: stock })).to.equal('stock');
    expect(await icon({ type: 'stock_adjustment', changes: stock, transaction_id: 1 })).to.equal(
      'order'
    );
    expect(
      await icon({ type: 'stock_adjustment', changes: stock, error_message: 'Not enough stock.' })
    ).to.equal('problem');
    expect(await icon({ type: 'archived' as Data['type'] })).to.equal('other');
  });

  it('leaves the source out of the title when the entry has none', async () => {
    const element = await render(log({ source: null }));
    expect(keys(part(element, 'title'))).to.deep.equal(['type_updated']);
  });
});
