import { expect } from '@open-wc/testing';
import {
  currencyFromLabel,
  effectivePricing,
  missingPriceMods,
  savedCodes,
  summarize,
  withAmount,
} from './currencies';
import { ownsPricing } from './inheritance';

describe('currencies', () => {
  it('reads the currency from a locale code helper label', () => {
    expect(currencyFromLabel('English locale for Britain (Currency: GBP:&pound;)')).to.equal('GBP');
    expect(currencyFromLabel('Nothing')).to.equal(null);
    expect(currencyFromLabel(undefined)).to.equal(null);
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
});
