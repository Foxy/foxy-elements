import type { Data, ProductDefinition } from '../types';
import type { LitElement } from 'lit-element';
import type { Amounts } from './currencies';
import type { TemplateResult } from 'lit-html';

import { html } from 'lit-html';
import { ownsPricing } from './inheritance';
import { withAmount } from './currencies';

/**
 * Whether what the merchant is done with covers `path`: a field they have left, an entry
 * they closed (its path), or everything once a save was tried (`''`).
 */
export function isShown(path: string, shown: readonly string[]): boolean {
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
  const added = paths.filter(p => !isShown(p, shown));
  return added.length ? [...shown, ...added] : shown;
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

/**
 * Sets a field of the form's definition, or removes it when it's empty, which is what makes
 * the product inherit it again. Empty is nothing, a blank string, a number that isn't one, or
 * an empty list or object.
 */
export function editDefinition(
  form: { form: Partial<Data>; edit(changes: Partial<Data>): void } | null,
  key: keyof ProductDefinition,
  value: unknown
): void {
  if (!form) return;
  const definition = { ...(form.form.definition as ProductDefinition | undefined) };
  const empty =
    value === undefined ||
    value === null ||
    value === '' ||
    (typeof value === 'number' && !Number.isFinite(value)) ||
    (typeof value === 'object' && !Object.keys(value as Record<string, unknown>).length);
  if (empty) delete definition[key];
  else (definition as Record<string, unknown>)[key] = value;
  form.edit({ definition } as Partial<Data>);
}

/**
 * Sets a field of the pricing group (`editDefinition`). The API replaces the inherited group as
 * one once a product sets any of it, so a product that sets none yet and edits anything but
 * `price` also takes the inherited `price`, to keep selling at one.
 */
export function editPricing(
  form: { form: Partial<Data>; edit(changes: Partial<Data>): void } | null,
  key: 'price' | 'list_price' | 'prices' | 'list_prices',
  value: unknown,
  inherited: ProductDefinition | undefined
): void {
  if (!form) return;
  const price = inherited?.price;
  const hasPrice = price !== undefined && price !== null && price !== '';
  const own = form.form.definition as ProductDefinition | undefined;
  // Clearing a field that is already empty sets nothing, so it takes nothing either.
  const sets =
    value !== undefined &&
    value !== null &&
    value !== '' &&
    !(typeof value === 'number' && !Number.isFinite(value)) &&
    !(typeof value === 'object' && !Object.keys(value as Record<string, unknown>).length);
  if (key !== 'price' && sets && hasPrice && !ownsPricing(own))
    editDefinition(form, 'price', price);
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
  if (value === '' || value === undefined || value === null) delete result[key];
  else result[key] = value;
  return result as T;
}

/** `mods` with each amount trimmed and the blank ones dropped; undefined when none is left. */
export function trimAmounts(mods: Amounts | undefined): Amounts | undefined {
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

/**
 * A text row of a summary list, as the form's own fields are, for a dialog that edits a
 * copy: its mistake shows under it, since the form's own checks don't see the copy.
 */
export function summaryText(params: {
  /** The text namespace of its clear button, since it infers nothing: see `disabled`. */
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
export function currencyRows(params: {
  ns: string;
  /** The product's currencies and those the amounts already have. */
  codes: string[];
  mods: Amounts | undefined;
  path: string;
  error: (path: string) => string | undefined;
  locked: boolean;
  testid: string;
  label: (code: string) => string;
  onChange: (mods: Amounts | undefined) => void;
}): TemplateResult[] {
  return params.codes.map(code =>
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
      if (evt.key !== 'Enter') return;
      evt.stopPropagation();
      evt.preventDefault();
      void dialog()?.save();
    },
  };
}
