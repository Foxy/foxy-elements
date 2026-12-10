import { expect } from '@open-wc/testing';
import {
  currencyFromLabel,
  effectivePricing,
  missingPriceMods,
  savedCodes,
  summarize,
  TemplateSetCurrencies,
  withAmount,
} from './currencies';
import { ownsPricing } from './inheritance';

describe('currencies', () => {
  it('reads the currency from a locale code helper label', () => {
    expect(currencyFromLabel('English locale for Britain (Currency: GBP:&pound;)')).to.equal('GBP');
    expect(currencyFromLabel('Nothing')).to.equal(null);
    expect(currencyFromLabel(undefined)).to.equal(null);
    expect(currencyFromLabel('x (Currency: usd)')).to.equal(null);
  });

  it('lists saved codes from prices and list prices, sorted without duplicates', () => {
    const definition = { prices: { GBP: '1', EUR: '2' }, list_prices: { EUR: '3', JPY: '4' } };
    expect(savedCodes(definition as any)).to.deep.equal(['EUR', 'GBP', 'JPY']);
  });

  it('uses own pricing when set, else the inherited one', () => {
    const inherited = { price: 5, prices: { EUR: '4' } } as any;
    expect(effectivePricing({ name: 'x' } as any, inherited)).to.equal(inherited);
    const own = { list_price: 6 } as any;
    expect(effectivePricing(own, inherited)).to.equal(own);
  });

  it('sets and removes one amount without touching the others', () => {
    expect(withAmount({ EUR: '1', eur: '2' }, 'EUR', ' ')).to.deep.equal({ eur: '2' });
    expect(withAmount({ EUR: '1' }, 'EUR', '')).to.equal(undefined);
    expect(withAmount(undefined, 'GBP', '3.50')).to.deep.equal({ GBP: '3.50' });
  });

  it('summarizes prices', () => {
    expect(summarize({ EUR: '17.40', GBP: '14.85', JPY: '2500' })).to.equal(
      'EUR 17.40, GBP 14.85 +1'
    );
    expect(summarize({ GBP: '14.85', EUR: '17.40' })).to.equal('EUR 17.40, GBP 14.85');
    expect(summarize({ EUR: '17.40' })).to.equal('EUR 17.40');
    expect(summarize(undefined)).to.equal('');
  });

  it('counts values with a price modifier but none for a currency', () => {
    const values = [{ price_mod: '0' }, { price_mod: '2', price_mods: { EUR: '1.80' } }, {}];
    const missing = missingPriceMods(values, ['EUR', 'GBP']);
    expect(missing.get('EUR')).to.equal(1);
    expect(missing.get('GBP')).to.equal(2);
  });

  it('tells whether a definition sets any pricing', () => {
    expect(ownsPricing({ prices: { EUR: '1' } } as any)).to.equal(true);
    expect(ownsPricing({ name: 'x' } as any)).to.equal(false);
  });

  describe('TemplateSetCurrencies', () => {
    const helper = {
      values: {
        en_US: 'English (Currency: USD:$)',
        en_IE: 'English, Ireland (Currency: EUR:€)',
        de_DE: 'German (Currency: EUR:€)',
        en_GB: 'English, Britain (Currency: GBP:£)',
      },
    };
    const locales = ['en_US', 'en_IE', 'de_DE', 'en_GB', undefined];

    function setup(all = locales, failHelperOnce = false) {
      const pages: string[] = [];
      let failed = !failHelperOnce;
      const fetch = async (url: string) => {
        if (url === 'https://x.test/helper') {
          if (!failed) {
            failed = true;
            throw new Error('offline');
          }
          return helper;
        }
        const u = new URL(url);
        const offset = Number(u.searchParams.get('offset'));
        const limit = Number(u.searchParams.get('limit'));
        pages.push(url);
        const items = all.slice(offset, offset + limit).map(locale_code => ({ locale_code }));
        return { total_items: all.length, _embedded: { 'fx:template_sets': items } };
      };
      const currencies = new TemplateSetCurrencies({
        templateSets: 'https://x.test/sets',
        localeCodes: 'https://x.test/helper',
        storeCurrency: 'USD',
        fetch,
        pageSize: 2,
      });
      return { currencies, pages };
    }

    async function loadAll(currencies: TemplateSetCurrencies) {
      while (!currencies.done && !currencies.error) await currencies.next();
    }

    it('skips the store currency and duplicates', async () => {
      const { currencies, pages } = setup();
      await loadAll(currencies);
      expect(currencies.codes).to.deep.equal(['EUR', 'GBP']);
      expect(currencies.labels.get('EUR'), 'the label without its currency').to.equal(
        'English, Ireland'
      );
      expect(currencies.done).to.equal(true);
      expect(pages).to.have.length(3);
    });

    it('lets overlapping calls share one page request', async () => {
      const { currencies, pages } = setup();
      const first = currencies.next();
      const second = currencies.next();
      await Promise.all([first, second]);
      expect(pages).to.have.length(1);
      expect(currencies.codes).to.deep.equal(['EUR']);
    });

    it('stops at the first other currency', async () => {
      const { currencies, pages } = setup();
      expect(await currencies.findOther()).to.equal(true);
      expect(pages).to.have.length(1);
    });

    it('reports an error and retries', async () => {
      const { currencies } = setup(locales, true);
      await currencies.next();
      expect(currencies.error).to.equal(true);
      expect(currencies.codes).to.deep.equal([]);
      await currencies.retry();
      expect(currencies.error).to.equal(false);
      expect(currencies.codes).to.include('EUR');
    });

    it('treats a set without a locale as the store currency', async () => {
      const { currencies } = setup([undefined]);
      await loadAll(currencies);
      expect(currencies.codes).to.deep.equal([]);
    });
  });
});
