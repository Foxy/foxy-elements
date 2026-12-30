import type { Data, ProductDefinition } from '../types';
import type { LitElement } from 'lit-element';
import type { Amounts } from './currencies';
import type { TemplateResult } from 'lit-html';

import { html } from 'lit-html';
import { isBlank } from '../catalog';
import { ownsPricing } from './inheritance';
import { withAmount } from './currencies';

/**
 * Whether what the merchant is done with covers `path`: a field they have left, an entry
 * they closed (its path), or everything once a save was tried (`''`).
 */
function isShown(path: string, shown: readonly string[]): boolean {
  return shown.some(done => done === '' || path === done || path.startsWith(`${done}.`));
}

/** The `path` of the field that a `focusout` event left, if it was one. */
export function leftField(evt: Event): string | undefined {
  const field = (evt.composedPath() as HTMLElement[]).find(node => node.dataset?.field);
  return field?.dataset.field;
}

/**
 * `shown` with the field a `focusout` event left, or `shown` itself when it has it already.
 * Leaving a display name is done with the parameter name made from it, too.
 */
export function withLeftField(evt: Event, shown: string[]): string[] {
  const path = leftField(evt);
  if (!path) return shown;
  const paths = path.endsWith('.label') ? [path, path.replace(/\.label$/, '.name')] : [path];
  return paths.reduce(withShown, shown);
}

/** `shown` with `path`, or `shown` itself when it has it already. */
export function withShown(shown: string[], path: string): string[] {
  return isShown(path, shown) ? shown : [...shown, path];
}

/**
 * What is wrong at a path, as the merchant should see it now: a wrong value at once, a
 * missing one only once the merchant is done with it.
 */
export function errorAt(
  errors: readonly { path: string; code: string }[],
  shown: readonly string[],
  t: (key: string) => string
): (path: string) => string | undefined {
  return path => {
    const found = errors.find(e => e.path === path);
    if (!found) return undefined;
    const missing = found.code.endsWith('_required');
    return missing && !isShown(path, shown) ? undefined : t(found.code);
  };
}

/** Whether a field is empty: nothing, a blank string, a number that isn't one, or an empty list or object. */
function isEmptyValue(value: unknown): boolean {
  return (
    isBlank(value) ||
    (typeof value === 'number' && !Number.isFinite(value)) ||
    (typeof value === 'object' && !Object.keys(value as Record<string, unknown>).length)
  );
}

/**
 * Sets a field of the form's definition, or removes it when it's empty (`isEmptyValue`), which
 * is what makes the product inherit it again.
 */
export function editDefinition(
  form: { form: Partial<Data>; edit(changes: Partial<Data>): void } | null,
  key: keyof ProductDefinition,
  value: unknown
): void {
  if (!form) return;
  const definition = { ...(form.form.definition as ProductDefinition | undefined) };
  if (isEmptyValue(value)) delete definition[key];
  else (definition as Record<string, unknown>)[key] = value;
  form.edit({ definition } as Partial<Data>);
}

/**
 * Sets a field of the pricing group (`editDefinition`). The API replaces the inherited group as
 * one once a product sets any of it, so a product that sets none yet and edits anything but
 * `price` also takes the inherited `price`, to keep selling at one. Setting other currencies
 * also takes the inherited `list_price`, which the form showed.
 */
export function editPricing(
  form: { form: Partial<Data>; edit(changes: Partial<Data>): void } | null,
  key: 'price' | 'list_price' | 'prices' | 'list_prices',
  value: unknown,
  inherited: ProductDefinition | undefined
): void {
  if (!form) return;
  const price = inherited?.price;
  const hasPrice = !isBlank(price);
  const own = form.form.definition as ProductDefinition | undefined;
  // Clearing a field that is already empty sets nothing, so it takes nothing either.
  const sets = !isEmptyValue(value);
  const starts = sets && !ownsPricing(own);
  if (key !== 'price' && starts && hasPrice) editDefinition(form, 'price', price);
  const listPrice = inherited?.list_price;
  if ((key === 'prices' || key === 'list_prices') && starts && !isBlank(listPrice)) {
    editDefinition(form, 'list_price', listPrice);
  }
  editDefinition(form, key, value);
}

/** Focuses the input of the text row `testid` in `root`, once the row has drawn. */
export async function focusInput(root: ParentNode, testid: string): Promise<void> {
  const row = root.querySelector<LitElement>(`[data-testid="${testid}"]`);
  await row?.updateComplete;
  row?.renderRoot?.querySelector('input')?.focus();
}

/** "Price +79.50 · Weight +0.5" for the changes a value makes, or nothing. */
export function amountSummary(
  item: { price_mod?: number | string; weight_mod?: number | string },
  t: (key: string, options?: Record<string, unknown>) => string
): string {
  const signed = (amount: number | string) => (Number(amount) > 0 ? `+${amount}` : String(amount));
  const isSet = (amount: number | string | undefined): amount is number | string =>
    amount !== undefined && amount !== '' && Number(amount) !== 0;
  return [
    isSet(item.price_mod) ? t('amounts_price', { amount: signed(item.price_mod) }) : '',
    isSet(item.weight_mod) ? t('amounts_weight', { amount: signed(item.weight_mod) }) : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Sets `key` to `value`, or removes it when the value is empty. */
export function withField<T>(item: T, key: string, value: unknown): T {
  const result = { ...item } as Record<string, unknown>;
  if (isBlank(value)) delete result[key];
  else result[key] = value;
  return result as T;
}

/** `mods` with each amount trimmed and the blank ones dropped; undefined when none is left. */
function trimAmounts(mods: Amounts | undefined): Amounts | undefined {
  return Object.entries(mods ?? {}).reduce<Amounts | undefined>(
    (all, [code, amount]) => withAmount(all, code, String(amount).trim()),
    undefined
  );
}

/** A decimal amount as typed; a weight as a number. Empty removes the field. */
export function parseWeight(value: string): number | string | undefined {
  if (value === '') return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : value;
}

/** What an option value, a modifier or one of its values adds to a price and a weight. */
type WithAmounts = { price_mod?: number | string; price_mods?: Amounts; weight_mod?: number };

/** `item` with the price, price per currency and weight changes `typed` holds, trimmed as a save keeps them. */
export function withTrimmedAmounts<T extends WithAmounts>(item: T, typed: WithAmounts): T {
  const withPrice = withField(item, 'price_mod', String(typed.price_mod ?? '').trim());
  const withPrices = withField(withPrice, 'price_mods', trimAmounts(typed.price_mods));
  return withField(withPrices, 'weight_mod', parseWeight(String(typed.weight_mod ?? '').trim()));
}

/**
 * A text row of a summary list, as the form's own fields are, for a dialog that edits a
 * copy: its mistake shows under it, since the form's own checks don't see the copy.
 */
export function summaryText(params: {
  /** The text namespace of its clear button. The row has no `infer`, so it gets one here. */
  ns: string;
  label: string;
  placeholder: string;
  value: string | undefined;
  error: string | undefined;
  path: string;
  locked: boolean;
  testid: string;
  /** Shown after the text, such as a currency code. */
  suffix?: string;
  onChange: (value: string) => void;
}): TemplateResult {
  return html`
    <div data-field=${params.path} data-invalid=${params.error ? 'true' : 'false'}>
      <!-- No infer: an inferring control takes its disabled state from its parents. -->
      <foxy-internal-text-control
        layout="summary-item"
        ns=${params.ns}
        data-testid=${params.testid}
        .label=${params.label}
        .helperText=${''}
        .placeholder=${params.placeholder}
        .suffix=${params.suffix ?? null}
        .getValue=${() => params.value ?? ''}
        .setValue=${params.onChange}
        ?disabled=${params.locked}
      >
      </foxy-internal-text-control>
      ${params.error
        ? html`<p class="text-xs text-error" data-testid="${params.testid}-error">
            ${params.error}
          </p>`
        : ''}
    </div>
  `;
}

/** One price change row per currency code, such as `Price change in EUR`; blank removes the code. */
function currencyRows(params: {
  ns: string;
  /** The product's currencies. The ones the amounts already have are added to them. */
  codes: string[];
  mods: Amounts | undefined;
  path: string;
  error: (path: string) => string | undefined;
  locked: boolean;
  testid: string;
  label: (code: string) => string;
  onChange: (mods: Amounts | undefined) => void;
}): TemplateResult[] {
  const codes = new Set([...params.codes, ...Object.keys(params.mods ?? {})]);
  return [...codes].map(code =>
    summaryText({
      ns: params.ns,
      label: params.label(code),
      placeholder: '0.00',
      value: params.mods?.[code],
      error: params.error(`${params.path}.${code}`),
      path: `${params.path}.${code}`,
      locked: params.locked,
      testid: `${params.testid}-${code}`,
      suffix: code,
      onChange: value => params.onChange(withAmount(params.mods, code, value)),
    })
  );
}

/**
 * The rows for what an item adds: its price change, one per currency, then its weight change.
 * The rows are text rows of a summary list, which the caller draws.
 */
export function amountRows<T extends WithAmounts>(params: {
  ns: string;
  t: (key: string, options?: Record<string, unknown>) => string;
  item: T;
  /** The path of the item, whose rows are `price_mod`, `price_mods.<code>` and `weight_mod` under it. */
  path: string;
  error: (path: string) => string | undefined;
  locked: boolean;
  /** The product's currencies. The ones the item already has are added to them. */
  currencyCodes: string[];
  testids: { price: string; currency: string; weight: string };
  onChange: (item: T) => void;
}): TemplateResult[] {
  const { item, path, onChange } = params;
  const text = (amount: number | string | undefined) =>
    amount === undefined ? undefined : String(amount);
  return [
    summaryText({
      ns: params.ns,
      label: params.t('price_mod_label'),
      placeholder: '0.00',
      value: text(item.price_mod),
      error: params.error(`${path}.price_mod`),
      path: `${path}.price_mod`,
      locked: params.locked,
      testid: params.testids.price,
      onChange: amount => onChange(withField(item, 'price_mod', amount)),
    }),
    ...currencyRows({
      ns: params.ns,
      codes: params.currencyCodes,
      mods: item.price_mods,
      path: `${path}.price_mods`,
      error: params.error,
      locked: params.locked,
      testid: params.testids.currency,
      label: code => params.t('price_mod_in', { currency: code }),
      onChange: mods => onChange(withField(item, 'price_mods', mods)),
    }),
    summaryText({
      ns: params.ns,
      label: params.t('weight_mod_label'),
      placeholder: '0',
      value: text(item.weight_mod),
      error: params.error(`${path}.weight_mod`),
      path: `${path}.weight_mod`,
      locked: params.locked,
      testid: params.testids.weight,
      // Kept as typed, so a decimal can be typed; Save makes it a number.
      onChange: weight => onChange(withField(item, 'weight_mod', weight)),
    }),
  ];
}

/**
 * A capture listener for a list of rows in a dialog: Enter presses the dialog's Save or
 * Create, rather than submitting the product form.
 */
export function enterSaves(dialog: () => { save: () => Promise<void> } | null): {
  capture: boolean;
  handleEvent: (evt: KeyboardEvent) => void;
} {
  return {
    capture: true,
    handleEvent: (evt: KeyboardEvent): void => {
      // A button in a row, such as a field's clear button, takes its own Enter.
      if (evt.key !== 'Enter' || evt.composedPath()[0] instanceof HTMLButtonElement) return;
      evt.stopPropagation();
      // That Enter picks what an IME wrote.
      if (evt.isComposing) return;
      evt.preventDefault();
      void dialog()?.save();
    },
  };
}
