import type { ProductModifier, ProductOption } from './types';

import type { HandleResult } from 'service-worker-router';

import { createRouter } from '../../../server/hapi/index';
import { expect } from '@open-wc/testing';
import {
  allCombinations,
  combinationKey,
  countCombinations,
  defaultSkuPattern,
  hasOptionValues,
  isReservedName,
  mergeModifiers,
  nameFromLabel,
  newCombinationCount,
  optionValuesPattern,
  skuForCombination,
  skuPatternError,
  validateModifiers,
  validateOptions,
} from './catalog';

const color: ProductOption = {
  name: 'color',
  label: 'Colour',
  values: [
    { value: 'Black', sku_code: 'BLK', color: '#1d1d1f' },
    { value: 'Natural', label: 'Natural (undyed)', sku_code: 'NAT' },
  ],
};

const size: ProductOption = {
  name: 'size',
  values: [{ value: 'M' }, { value: '2XL', price_mod: '2.00', weight_mod: 0.04 }],
};

const giftWrap: ProductModifier = {
  name: 'gift_wrap',
  label: 'Gift wrap',
  type: 'select',
  values: [
    { value: 'No', label: 'No thanks' },
    { value: 'Yes', label: 'Wrap it', price_mod: '4.50' },
  ],
};

const engraving: ProductModifier = {
  name: 'engraving',
  type: 'text',
  max_length: 20,
  price_mod: '6.00',
};

const codes = (errors: { path: string; code: string }[]) => errors.map(e => `${e.path} ${e.code}`);

describe('AdminProductForm catalog rules', () => {
  it('reserves the cart parameters, their prefixes and names starting with a digit', () => {
    for (const name of ['sku', 'quantity', 'sub_frequency', 'discount_tier', 'utm_source', 'h']) {
      expect(isReservedName(name), name).to.be.true;
    }
    expect(isReservedName('2nd_line')).to.be.true;
    expect(isReservedName('color')).to.be.false;
    expect(isReservedName('discount')).to.be.false;
  });

  it('accepts the contract example options', () => {
    expect(validateOptions([color, size])).to.deep.equal([]);
  });

  it('refuses a fourth option, naming the list', () => {
    const extra = (name: string) => ({ name, values: [{ value: 'A' }] });
    expect(codes(validateOptions([color, size, extra('fit'), extra('sleeve')]))).to.include(
      'options v8n_too_many'
    );
  });

  it('flags bad option names, and names shared with a modifier', () => {
    const errors = validateOptions(
      [
        { name: 'Colour', values: [{ value: 'A' }] },
        { name: 'quantity', values: [{ value: 'A' }] },
        { name: 'gift_wrap', values: [{ value: 'A' }] },
      ],
      ['gift_wrap']
    );
    expect(codes(errors)).to.deep.equal([
      'options.0.name v8n_name_invalid',
      'options.1.name v8n_name_reserved',
      'options.2.name v8n_name_used_by_modifier',
    ]);
  });

  it('flags values the API would refuse', () => {
    const errors = validateOptions([
      {
        name: 'color',
        values: [
          { value: 'Black', sku_code: 'BL-K', color: 'black' },
          { value: ' black ' },
          { value: 'Natural', image: { src: 'http://images.example.com/n.jpg' } },
          { value: 'Red', price_mod: '1.2.3' },
        ],
      },
    ]);
    expect(codes(errors)).to.deep.equal([
      'options.0.values.0.sku_code v8n_sku_code_invalid',
      'options.0.values.0.color v8n_color_invalid',
      'options.0.values.1.value v8n_value_duplicate',
      'options.0.values.2.image v8n_image_invalid',
      'options.0.values.3.price_mod v8n_amount_invalid',
    ]);

    const mods = validateOptions([
      { name: 'size', values: [{ value: 'M', price_mods: { EUR: 'abc' } }] },
    ]);
    expect(codes(mods)).to.deep.equal(['options.0.values.0.price_mods.EUR v8n_amount_invalid']);
  });

  it('requires at least one value per option', () => {
    expect(codes(validateOptions([{ name: 'color', values: [] }]))).to.deep.equal([
      'options.0.values v8n_values_required',
    ]);
  });

  it('merges modifiers by name: appends, replaces in place, removes', () => {
    const recipient: ProductModifier = { name: 'recipient', type: 'text', required: true };
    const wrapOnly: ProductModifier = { ...giftWrap, values: [{ value: 'Yes' }] };
    expect(
      mergeModifiers(
        [giftWrap, engraving],
        [recipient, wrapOnly, { name: 'engraving', remove: true }]
      )
    ).to.deep.equal([wrapOnly, recipient]);
  });

  it('counts inherited modifiers toward the limit of 25', () => {
    const inherited = Array.from({ length: 24 }, (_, i) => ({
      name: `field_${i}`,
      type: 'text' as const,
    }));
    expect(validateModifiers([engraving], inherited)).to.deep.equal([]);
    expect(codes(validateModifiers([engraving, giftWrap], inherited))).to.include(
      'modifiers v8n_too_many'
    );
    // A removal makes room.
    expect(
      validateModifiers([engraving, giftWrap, { name: 'field_0', remove: true }], inherited)
    ).to.deep.equal([]);
  });

  it('flags modifier fields the API would refuse', () => {
    const errors = validateModifiers(
      [
        { name: 'size', type: 'text' },
        { name: 'note', type: 'text', max_length: 1001 },
        {
          name: 'delivery',
          type: 'select',
          values: [{ value: 'Pickup', category_code: 'X'.repeat(51) }],
        },
        { name: 'wrap', type: 'select', values: [] },
      ],
      [],
      ['size']
    );
    expect(codes(errors)).to.deep.equal([
      'modifiers.0.name v8n_name_used_by_option',
      'modifiers.1.max_length v8n_max_length_invalid',
      'modifiers.2.values.0.category_code v8n_category_code_too_long',
      'modifiers.3.values v8n_values_required',
    ]);
  });

  it('builds the default SKU pattern and the SKU it gives a combination', () => {
    const pattern = defaultSkuPattern([size, color]);
    expect(pattern).to.equal('{parent}-{size}-{color}');
    const first = { size: size.values[0].value, color: color.values[0].value };
    expect(skuForCombination(pattern, 'TEE-ORG', [size, color], first)).to.equal('TEE-ORG-M-BLK');
    // A value without a SKU code falls back to the value, uppercased, other runs as "-".
    const fit = { name: 'fit', values: [{ value: 'relaxed fit' }] };
    expect(skuForCombination('{parent}/{fit}', 'TEE', [fit], { fit: 'relaxed fit' })).to.equal(
      'TEE/RELAXED-FIT'
    );
  });
});

describe('nameFromLabel', () => {
  it('makes a valid parameter name from a display name', () => {
    expect(nameFromLabel('Gift Wrap')).to.equal('gift_wrap');
    expect(nameFromLabel('  Natural (undyed) ')).to.equal('natural_undyed');
    expect(nameFromLabel('Crème brûlée 2')).to.equal('creme_brulee_2');
    expect(nameFromLabel('—')).to.equal('');
    expect(validateOptions([{ name: nameFromLabel('Größe XL'), values: [{ value: 'M' }] }], [])).to
      .be.empty;
  });
});

describe('combinations', () => {
  const colors: ProductOption = {
    name: 'color',
    values: [{ value: 'Blue', sku_code: 'BLU' }, { value: 'Red' }],
  };
  const sizes: ProductOption = { name: 'size', values: [{ value: 'S' }, { value: 'M' }] };
  const options = [colors, sizes];

  it('keys a combination by lowercased names and values, in any order', () => {
    expect(combinationKey({ Size: 'M', color: 'Blue' })).to.equal(
      combinationKey({ color: 'blue', size: 'm' })
    );
  });

  it('lists every combination with the first option outermost', () => {
    expect(allCombinations(options)).to.deep.equal([
      { color: 'Blue', size: 'S' },
      { color: 'Blue', size: 'M' },
      { color: 'Red', size: 'S' },
      { color: 'Red', size: 'M' },
    ]);
    expect(allCombinations([])).to.deep.equal([]);
  });

  it('fills a SKU pattern from the SKU codes, or the values without one', () => {
    const pattern = '{parent}-{color}-{size}';
    expect(skuForCombination(pattern, 'TSHIRT', options, { color: 'Blue', size: 'S' })).to.equal(
      'TSHIRT-BLU-S'
    );
    const plain = { name: 'color', values: [{ value: 'Blue' }] };
    expect(
      skuForCombination(pattern, 'TSHIRT', [plain, sizes], { color: 'Blue', size: 'S' })
    ).to.equal('TSHIRT-BLUE-S');
  });

  it('finds what is wrong with a SKU pattern', () => {
    expect(skuPatternError('', options)).to.equal('v8n_pattern_required');
    expect(skuPatternError('{parent}-{colour}-{size}', options)).to.equal(
      'v8n_pattern_placeholder'
    );
    expect(skuPatternError('{parent}-{size}', options)).to.equal('v8n_pattern_ambiguous');
    expect(skuPatternError(defaultSkuPattern(options), options)).to.equal(null);
  });

  describe('option values', () => {
    const opt = (name: string, values: string[]): ProductOption => ({
      name,
      values: values.map(value => ({ value })),
    });

    it('builds a pattern in the order the API prints option values in', () => {
      expect(optionValuesPattern({ size: 'M', colour: 'Black' })).to.equal(
        '*"size": "M"*"colour": "Black"*'
      );
      expect(optionValuesPattern({ colour: 'Black', size: 'M' })).to.equal(
        '*"size": "M"*"colour": "Black"*'
      );
    });

    it('orders names of equal length by byte order', () => {
      expect(optionValuesPattern({ b: '1', a: '2' })).to.equal('*"a": "2"*"b": "1"*');
      // "é" is 2 bytes, so it sorts after the 2-byte "zz".
      expect(optionValuesPattern({ é: '1', zz: '2' })).to.equal('*"zz": "2"*"é": "1"*');
    });

    it('matches any text in place of a JSON escape, and leaves non-ASCII as is', () => {
      expect(optionValuesPattern({ size: '5" \\ wide' })).to.equal('*"size": "5* * wide"*');
      expect(optionValuesPattern({ size: 'a\nb' })).to.equal('*"size": "a*b"*');
      expect(optionValuesPattern({ 'a"b': '1' })).to.equal('*"a*b": "1"*');
      expect(optionValuesPattern({ size: 'Ø' })).to.equal('*"size": "Ø"*');
    });

    it('finds a variant whose value holds a quote', async () => {
      const router = createRouter();
      const base = 'https://demo.api/hapi/products';
      const run = (url: string, init?: RequestInit) =>
        (router.handleRequest(new Request(url, init)) as HandleResult).handlerPromise;
      const body = { sku: 'INCH-32', option_values: { size: '32"' } };
      await run(`${base}?inherit_from_id=1&product_type=variant`, {
        method: 'POST',
        body: JSON.stringify(body),
      });

      const pattern = optionValuesPattern({ size: '32"' });
      const query = `sku=INCH-32&product_type=variant&option_values=${encodeURIComponent(pattern)}`;
      const page = await (await run(`${base}?limit=1&${query}`)).json();
      expect(page.total_items).to.equal(1);
    });

    it('gives an empty pattern for no values', () => {
      expect(optionValuesPattern({})).to.equal('');
    });

    it('checks held values trimmed and whatever the case', () => {
      const variant = { option_values: { size: 'M', colour: 'Black' } };
      expect(hasOptionValues(variant, { size: 'm' })).to.be.true;
      expect(hasOptionValues(variant, { size: ' M ', colour: 'black' })).to.be.true;
      expect(hasOptionValues(variant, { size: 'XM' })).to.be.false;
      expect(hasOptionValues(variant, { weight: 'M' })).to.be.false;
      expect(hasOptionValues({ option_values: null }, { size: 'M' })).to.be.false;
    });

    it('counts combinations without building them', () => {
      const big = ['a', 'b', 'c'].map(name =>
        opt(
          name,
          Array.from({ length: 100 }, (_, i) => `v${i}`)
        )
      );
      const start = performance.now();
      expect(countCombinations(big)).to.equal(1_000_000);
      expect(performance.now() - start).to.be.below(5);
      expect(countCombinations([])).to.equal(0);
      expect(countCombinations([opt('size', ['S', ' ', ''])])).to.equal(1);
    });

    it('counts the combinations that use an unsaved value', () => {
      const saved = [opt('size', ['S', 'M']), opt('colour', ['Black'])];
      const edited = [opt('size', ['S', 'M', 'L']), opt('colour', ['Black', 'Red'])];
      expect(newCombinationCount(saved, edited)).to.equal(4);
      expect(newCombinationCount([], edited)).to.equal(6);
      expect(newCombinationCount(saved, saved)).to.equal(0);
      expect(newCombinationCount([opt('size', ['s'])], [opt('size', ['S', 'M'])])).to.equal(1);
    });
  });
});
