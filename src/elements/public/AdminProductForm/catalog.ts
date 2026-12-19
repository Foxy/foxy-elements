import type {
  ProductModifier,
  ProductModifierRemoval,
  ProductOption,
  ProductOptionValue,
} from './types';

/** The API's limits for options and modifiers. */
export const LIMITS = {
  options: 3,
  values: 100,
  modifiers: 25,
  variants: 250,
  nameLength: 50,
  labelLength: 100,
  valueLength: 100,
  skuCodeLength: 20,
  categoryCodeLength: 50,
  maxLengthMax: 1000,
  maxLengthDefault: 255,
};

// The cart's own parameters, which an option or modifier name would collide with.
const RESERVED = new Set([
  'sku',
  'name',
  'price',
  'code',
  'parent_code',
  'quantity',
  'quantity_min',
  'quantity_max',
  'weight',
  'length',
  'width',
  'height',
  'category',
  'image',
  'url',
  'expires',
  'shipto',
  'sub_frequency',
  'sub_startdate',
  'sub_enddate',
  'sub_cancel',
  'sub_token',
  'sub_modify',
  'sub_restart',
  'coupon',
  'gift_card',
  'cart',
  'empty',
  'output',
  'redirect',
  'callback',
  'fcsid',
  'is_anonymous',
  'template_set',
  'h',
  'x',
]);

const RESERVED_PREFIXES = ['discount_', 'utm_', 'klarna_'];

/** An error found in options or modifiers: a translation key, and where it applies. */
export interface CatalogError {
  /** `options`, `options.0.name`, `options.0.values.2.sku_code`, `modifiers.1.values`… */
  path: string;
  code: string;
}

export function isReservedName(name: string): boolean {
  return (
    RESERVED.has(name) ||
    RESERVED_PREFIXES.some(prefix => name.startsWith(prefix)) ||
    /^[0-9]/.test(name)
  );
}

export function isRemoval(
  modifier: ProductModifier | ProductModifierRemoval
): modifier is ProductModifierRemoval {
  return (modifier as ProductModifierRemoval).remove === true;
}

/**
 * The compiled modifiers: the inherited ones, then this product's own by name.
 * A new name is appended, an inherited name is replaced in place, and a
 * removal drops it.
 */
export function mergeModifiers(
  inherited: ProductModifier[],
  own: (ProductModifier | ProductModifierRemoval)[]
): ProductModifier[] {
  const result = [...inherited];
  for (const modifier of own) {
    const index = result.findIndex(m => m.name === modifier.name);
    if (isRemoval(modifier)) {
      if (index !== -1) result.splice(index, 1);
    } else if (index === -1) {
      result.push(modifier);
    } else {
      result[index] = modifier;
    }
  }
  return result;
}

function checkName(name: string | undefined, path: string, errors: CatalogError[]) {
  if (!name) return errors.push({ path, code: 'v8n_name_required' });
  if (name.length > LIMITS.nameLength) return errors.push({ path, code: 'v8n_name_too_long' });
  if (!/^[a-z0-9_]+$/.test(name)) return errors.push({ path, code: 'v8n_name_invalid' });
  if (isReservedName(name)) return errors.push({ path, code: 'v8n_name_reserved' });
}

/** Checks a name, then that no other item in `seen` or `others` has it, and adds it to `seen`. */
function checkUniqueName(
  name: string,
  path: string,
  seen: Set<string>,
  others: string[],
  usedCode: string,
  errors: CatalogError[]
) {
  const errorCount = errors.length;
  checkName(name, path, errors);
  if (errors.length === errorCount) {
    if (seen.has(name)) errors.push({ path, code: 'v8n_name_duplicate' });
    else if (others.includes(name)) errors.push({ path, code: usedCode });
  }
  seen.add(name);
}

function checkLabel(label: string | undefined, path: string, errors: CatalogError[]) {
  if (label && label.length > LIMITS.labelLength) errors.push({ path, code: 'v8n_label_too_long' });
}

export function isDecimal(value: unknown): boolean {
  if (typeof value === 'number') return Number.isFinite(value);
  return typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value.trim());
}

function checkAmounts(
  item: { price_mod?: number | string; price_mods?: Record<string, unknown>; weight_mod?: number },
  path: string,
  errors: CatalogError[]
) {
  if (item.price_mod !== undefined && !isDecimal(item.price_mod)) {
    errors.push({ path: `${path}.price_mod`, code: 'v8n_amount_invalid' });
  }
  for (const [code, amount] of Object.entries(item.price_mods ?? {})) {
    if (!isDecimal(amount)) {
      errors.push({ path: `${path}.price_mods.${code}`, code: 'v8n_amount_invalid' });
    }
  }
  if (item.weight_mod !== undefined && !Number.isFinite(item.weight_mod)) {
    errors.push({ path: `${path}.weight_mod`, code: 'v8n_amount_invalid' });
  }
}

function checkValues(
  values: { value: string; label?: string }[] | undefined,
  path: string,
  errors: CatalogError[],
  checkValue: (value: any, path: string) => void
) {
  if (!values?.length) return errors.push({ path: `${path}.values`, code: 'v8n_values_required' });
  if (values.length > LIMITS.values) {
    errors.push({ path: `${path}.values`, code: 'v8n_values_too_many' });
  }

  const seen = new Set<string>();
  values.forEach((value, index) => {
    const valuePath = `${path}.values.${index}`;
    const key = (value.value ?? '').trim().toLowerCase();
    if (!value.value?.trim()) {
      errors.push({ path: `${valuePath}.value`, code: 'v8n_value_required' });
    } else if (value.value.length > LIMITS.valueLength) {
      errors.push({ path: `${valuePath}.value`, code: 'v8n_value_too_long' });
    } else if (seen.has(key)) {
      errors.push({ path: `${valuePath}.value`, code: 'v8n_value_duplicate' });
    }
    seen.add(key);
    checkLabel(value.label, `${valuePath}.label`, errors);
    checkAmounts(value as any, valuePath, errors);
    checkValue(value, valuePath);
  });
}

/**
 * Checks options against the contract. `otherNames` are the modifier names
 * the product ends up with, which options can't share.
 */
export function validateOptions(
  options: ProductOption[] | null | undefined,
  otherNames: string[] = []
): CatalogError[] {
  const errors: CatalogError[] = [];
  if (!options?.length) return errors;
  if (options.length > LIMITS.options) errors.push({ path: 'options', code: 'v8n_too_many' });

  const names = new Set<string>();
  options.forEach((option, index) => {
    const path = `options.${index}`;
    checkUniqueName(
      option.name,
      `${path}.name`,
      names,
      otherNames,
      'v8n_name_used_by_modifier',
      errors
    );
    checkLabel(option.label, `${path}.label`, errors);

    checkValues(option.values, path, errors, (value: ProductOptionValue, valuePath) => {
      if (value.sku_code && !/^[A-Za-z0-9]{1,20}$/.test(value.sku_code)) {
        errors.push({ path: `${valuePath}.sku_code`, code: 'v8n_sku_code_invalid' });
      }
      if (value.color && !/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value.color)) {
        errors.push({ path: `${valuePath}.color`, code: 'v8n_color_invalid' });
      }
      if (value.image && !isImageUrl(value.image.src ?? '')) {
        errors.push({ path: `${valuePath}.image`, code: 'v8n_image_invalid' });
      }
    });
  });

  return errors;
}

/** The largest image an upload takes. */
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/** An image that is too large to upload. */
export class ImageTooLargeError extends Error {
  constructor() {
    super('Images can be at most 10 MB.');
  }
}

/** Whether the API takes this as an image's `src`: an https URL with a host and no spaces. */
export function isImageUrl(src: string): boolean {
  return /^https:\/\/[^\s/?#]+\S*$/i.test(src);
}

/**
 * Checks this product's own modifiers against the contract. `inherited` are
 * the compiled modifiers it inherits; `optionNames` the options it has.
 */
export function validateModifiers(
  own: (ProductModifier | ProductModifierRemoval)[] | null | undefined,
  inherited: ProductModifier[] = [],
  optionNames: string[] = []
): CatalogError[] {
  const errors: CatalogError[] = [];
  if (!own?.length) return errors;
  if (mergeModifiers(inherited, own).length > LIMITS.modifiers) {
    errors.push({ path: 'modifiers', code: 'v8n_too_many' });
  }

  const names = new Set<string>();
  own.forEach((modifier, index) => {
    const path = `modifiers.${index}`;
    checkUniqueName(
      modifier.name,
      `${path}.name`,
      names,
      optionNames,
      'v8n_name_used_by_option',
      errors
    );
    if (isRemoval(modifier)) return;

    checkLabel(modifier.label, `${path}.label`, errors);
    if (modifier.type === 'text') {
      const max = modifier.max_length;
      if (max !== undefined && (!Number.isInteger(max) || max < 1 || max > LIMITS.maxLengthMax)) {
        errors.push({ path: `${path}.max_length`, code: 'v8n_max_length_invalid' });
      }
      checkAmounts(modifier, path, errors);
    } else if (modifier.type === 'select') {
      checkValues(modifier.values, path, errors, (value, valuePath) => {
        if ((value.category_code ?? '').length > LIMITS.categoryCodeLength) {
          errors.push({ path: `${valuePath}.category_code`, code: 'v8n_category_code_too_long' });
        }
      });
    } else {
      errors.push({ path: `${path}.type`, code: 'v8n_type_required' });
    }
  });

  return errors;
}

/**
 * A parameter name made from a display name, such as `gift_wrap` from "Gift Wrap": lowercase
 * letters, digits and underscores, accents dropped. Empty when nothing in it fits.
 */
export function nameFromLabel(label: string): string {
  return label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, LIMITS.nameLength);
}

/** Fallback SKU code for a value, as the API derives it. */
export function defaultSkuCode(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]+/g, '-');
}

/** The API's default SKU pattern: the parent's SKU, then each option's code in declared order. */
export function defaultSkuPattern(options: ProductOption[]): string {
  return ['{parent}', ...options.map(option => `{${option.name}}`)].join('-');
}

/** The SKU a pattern gives one combination: `{parent}` and each option's SKU code filled in. */
export function skuForCombination(
  pattern: string,
  parentSku: string,
  options: ProductOption[],
  values: Combination
): string {
  return options.reduce((sku, option) => {
    const value = option.values.find(v => v.value === values[option.name]);
    const code = value?.sku_code || defaultSkuCode(values[option.name] ?? '');
    return sku.split(`{${option.name}}`).join(code);
  }, pattern.split('{parent}').join(parentSku));
}

/**
 * What is wrong with a SKU pattern, as a translation key, or `null`. A pattern
 * that leaves out an option's placeholder would give two combinations one SKU.
 */
export function skuPatternError(
  pattern: string,
  options: ProductOption[]
): 'v8n_pattern_required' | 'v8n_pattern_placeholder' | 'v8n_pattern_ambiguous' | null {
  if (!pattern.trim()) return 'v8n_pattern_required';
  const known = new Set(['parent', ...options.map(option => option.name)]);
  for (const [, name] of pattern.matchAll(/\{([^{}]*)\}/g)) {
    if (!known.has(name)) return 'v8n_pattern_placeholder';
  }
  if (options.some(option => !pattern.includes(`{${option.name}}`))) return 'v8n_pattern_ambiguous';
  return null;
}

/** One value per option, by option name. */
export type Combination = Record<string, string>;

/** Orders `[key, ...]` entries by their key, as plain strings compare. */
export const byKey = ([a]: string[], [b]: string[]): number => Number(a > b) - Number(a < b);

/** Whether a field has no value: it's unset, null or an empty string. */
export function isBlank(value: unknown): boolean {
  return value === undefined || value === null || value === '';
}

/** The value that matches `wanted` whatever the case, which is how option values are compared. */
export function findValue(
  values: readonly ProductOptionValue[] | undefined,
  wanted: string | undefined
): ProductOptionValue | undefined {
  const lowered = wanted?.toLowerCase();
  return values?.find(v => v.value.toLowerCase() === lowered);
}

/** A stable key for a combination: names and values lowercased, sorted by name, percent-encoded. */
export function combinationKey(values: Combination): string {
  return Object.entries(values)
    .map(([name, value]) => [name.toLowerCase(), value.toLowerCase()])
    .sort(byKey)
    .map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(value)}`)
    .join('&');
}

/** `combinations`, each made once per value of `option`. */
export function withOption(combinations: Combination[], option: ProductOption): Combination[] {
  return combinations.flatMap(combination =>
    option.values.map(({ value }) => ({ ...combination, [option.name]: value }))
  );
}

/** Every combination of the options' values, the first option outermost, values as declared. */
export function allCombinations(options: ProductOption[]): Combination[] {
  if (!options.length) return [];
  return options.reduce<Combination[]>(withOption, [{}]);
}

const encoder = new TextEncoder();

function compareBytes(a: string, b: string): number {
  const x = encoder.encode(a);
  const y = encoder.encode(b);
  if (x.length !== y.length) return x.length - y.length;
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

/** What `JSON.stringify` writes in place of a character: `\"`, `\\`, `\n` and `\uXXXX`. */
const JSON_ESCAPE = /\\(?:u[0-9a-fA-F]{4}|["\\bfnrt])/g;

/**
 * A wildcard filter for `option_values` that matches variants holding all of `values`.
 * The API matches it against the JSON it prints option values as, with names in byte length
 * then byte order, and non-ASCII left as is.
 * How the API reads a backslash in a filter isn't known, so each JSON escape is a wildcard.
 * A value with `*` in it is a wildcard too, so confirm matches with `hasOptionValues`.
 */
export function optionValuesPattern(values: Record<string, string>): string {
  const text = (part: string) => JSON.stringify(part).replace(JSON_ESCAPE, '*');
  const parts = Object.entries(values)
    .sort(([a], [b]) => compareBytes(a, b))
    .map(([name, value]) => `${text(name)}: ${text(value)}`);
  return parts.length ? `*${parts.join('*')}*` : '';
}

/** Whether the variant holds every given value, compared trimmed and whatever the case. */
export function hasOptionValues(
  variant: { option_values?: Record<string, string> | null },
  values: Record<string, string>
): boolean {
  const held = variant.option_values;
  return Object.entries(values).every(([name, value]) => {
    const actual = held?.[name];
    return typeof actual === 'string' && actual.trim().toLowerCase() === value.trim().toLowerCase();
  });
}

function countValues(option: ProductOption): number {
  return option.values.filter(v => !isBlank(v.value.trim())).length;
}

/** How many combinations the options make, by multiplying, so none is built. 0 with no options. */
export function countCombinations(options: ProductOption[]): number {
  return options.length ? options.reduce((n, option) => n * countValues(option), 1) : 0;
}

/** How many combinations of `edited` use a value `saved` doesn't have, among options both have. */
export function newCombinationCount(saved: ProductOption[], edited: ProductOption[]): number {
  if (!saved.length) return countCombinations(edited);
  const old = edited.map(option => {
    const before = saved.find(o => o.name === option.name);
    return before
      ? { ...option, values: option.values.filter(v => findValue(before.values, v.value)) }
      : option;
  });
  return countCombinations(edited) - countCombinations(old);
}
