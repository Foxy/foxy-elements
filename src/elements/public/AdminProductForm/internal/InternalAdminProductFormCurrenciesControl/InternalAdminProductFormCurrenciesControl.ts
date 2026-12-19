import type { CSSResultArray, PropertyDeclarations, TemplateResult } from 'lit-element';
import type { InternalAdminProductFormDialog } from '../InternalAdminProductFormDialog/InternalAdminProductFormDialog';
import type { ProductDefinition, ProductOptionValue } from '../../types';
import type { AdminProductForm } from '../../AdminProductForm';
import type { Amounts, TemplateSetCurrencies } from '../currencies';

import { isDecimal } from '../../catalog';
import { InternalControl } from '../../../../internal/InternalControl/InternalControl';
import { css, html } from 'lit-element';
import {
  effectivePricing,
  missingPriceMods,
  savedCodes,
  summarize,
  withAmount,
} from '../currencies';
import { editPricing, enterSaves, focusInput, summaryText } from '../fields';
import { ownsPricing } from '../inheritance';
import { addRow, focusInDialog, productFormDialog, removeButton } from '../rows';
import { rowStyles } from '../styles';

/** What the dialog edits for a currency: the amounts as typed. `added` rows were picked in the dialog. */
type Row = { code: string; price: string; list: string; added?: boolean };

/** Whether `value` is empty or a plain decimal amount of 0 or more. */
const isAmount = (value: string) => value.trim() === '' || (isDecimal(value) && Number(value) >= 0);

/** Whether two amounts objects hold the same entries, a number being the same as its text. */
const same = (a: Amounts | null | undefined, b: Amounts | null | undefined) => {
  const entries = (amounts?: Amounts | null) =>
    Object.entries(amounts ?? {})
      .map(([code, amount]) => [code, String(amount)])
      .sort();
  return JSON.stringify(entries(a)) === JSON.stringify(entries(b));
};

/**
 * The prices of a product in other currencies: a row in General that tells what is saved and
 * opens a dialog. The dialog edits a copy until Done. The row is there when the product has
 * such prices, or when a template set sells in another currency than the store's.
 *
 * @element foxy-internal-admin-product-form-currencies-control
 */
export class InternalAdminProductFormCurrenciesControl extends InternalControl {
  static get properties(): PropertyDeclarations {
    return {
      ...super.properties,
      source: { attribute: false },
      inherited: { attribute: false },
      optionValues: { attribute: false },
      currencyCode: { attribute: false },
      __found: { attribute: false },
      __picking: { attribute: false },
      __query: { attribute: false },
      __rows: { attribute: false },
      __tried: { attribute: false },
    };
  }

  static get styles(): CSSResultArray {
    return [
      ...super.styles,
      rowStyles,
      // A row with nothing to show leaves no empty box in the summary list.
      css`
        :host([data-empty]) {
          display: none !important;
        }
      `,
    ];
  }

  /** The currencies the store's template sets sell in. Without it, only saved ones show. */
  source: TemplateSetCurrencies | null = null;

  /** What the product inherits: its parent's or template's definition. */
  inherited: ProductDefinition | undefined = undefined;

  /** The option values whose price changes count for the warning: all of a parent's, or a variant's own. */
  optionValues: ProductOptionValue[] = [];

  /** The store's currency, for the hint. */
  currencyCode: string | null = null;

  /** Whether a template set sells in another currency than the store's. */
  private __found = false;

  /** The source `__found` is about. */
  private __watched: TemplateSetCurrencies | null = null;

  /** The rows the dialog edits, apart from the form until Done; null while it is closed. */
  private __rows: Row[] | null = null;

  /** Whether Done was tried, after which a wrong amount shows. */
  private __tried = false;

  /** Whether the dialog is open, which is when the currencies keep loading. */
  private __isOpen = false;

  /** Whether the panel for adding a currency is open. */
  private __picking = false;

  /** What the search field of that panel holds. */
  private __query = '';

  renderControl(): TemplateResult {
    if (!this.__visible) return html``;

    const locked = this.disabled || this.readonly;
    const pricing = effectivePricing(this.__own, this.inherited);
    const summary = summarize(pricing?.prices) || savedCodes(pricing).join(', ');

    return html`
      <div class="leading-xs">
        <button
          type="button"
          class="pd-row-button"
          data-testid="other-currencies"
          title=${this.t('helper_text')}
          aria-haspopup="dialog"
          ?disabled=${this.disabled}
          @click=${(evt: Event) => this.__open(evt.currentTarget)}
        >
          <span class="flex-1 text-m text-body whitespace-nowrap">${this.t('label')}</span>
          <span
            class="min-w-0 truncate text-m ${summary && ownsPricing(this.__own)
              ? 'font-medium'
              : 'text-secondary'}"
            data-testid="other-currencies-value"
          >
            ${summary || this.t('placeholder')}
          </span>
        </button>
      </div>

      ${productFormDialog({
        testid: 'currencies-dialog',
        header: 'dialog_header',
        saveKey: 'done',
        nucleon: this.nucleon,
        beforeSave: () => this.__canSave(),
        content: () => this.__renderDialog(locked),
        onHide: cancelled => this.__handleHide(cancelled),
      })}
    `;
  }

  updated(changes: Map<keyof this, unknown>): void {
    super.updated(changes);

    // Once per source: look for a currency to show the row for.
    const source = this.source;
    if (source !== this.__watched) {
      this.__watched = source;
      this.__found = false;
      void source?.findOther().then(found => {
        if (this.source === source) this.__found = found;
      });
    }

    this.toggleAttribute('data-empty', !this.__visible);
  }

  /** Loads every page while the dialog is open, showing each as it arrives, so that a saved currency no template set sells in can be told. */
  private async __loadAll() {
    const source = this.source;
    while (source && source === this.source && this.__isOpen && !source.done && !source.error) {
      await source.next();
      this.requestUpdate();
    }
  }

  /** The codes the picker offers: those of the source with no row, matching the search. */
  private __options(rows: Row[]): string[] {
    const source = this.source;
    const query = this.__query.trim().toLowerCase();
    return (source?.codes ?? []).filter(
      code =>
        !rows.some(row => row.code === code) &&
        (code.toLowerCase().includes(query) ||
          (source?.labels.get(code) ?? '').toLowerCase().includes(query))
    );
  }

  /** Whether a saved key is one no template set sells in; known only once all are loaded. */
  private __isNotSold(code: string): boolean {
    const source = this.source;
    return !!source?.done && !source.codes.includes(code) && code !== this.currencyCode;
  }

  /** Closes the panel for adding a currency and clears its search. */
  private __closePicker() {
    this.__picking = false;
    this.__query = '';
  }

  /** Closes the panel without closing the dialog, and moves back to the button that opened it. */
  private async __stopPicking() {
    this.__closePicker();
    await focusInDialog(this, this.__dialog, '[data-testid="currency-add"]');
  }

  /** Opens the panel for adding a currency and moves to its search field. */
  private async __startPicking() {
    this.__picking = true;
    await focusInDialog(this, this.__dialog, '[data-testid="currency-search"]');
  }

  /** Adds an empty row for `code`, closes the panel and moves to the row's Price. */
  private async __pick(code: string) {
    const rows = this.__rows;
    if (!rows) return;
    this.__rows = [...rows, { code, price: '', list: '', added: true }];
    this.__closePicker();
    await this.updateComplete;
    const dialog = this.__dialog;
    await dialog?.updateComplete;
    if (dialog) await focusInput(dialog.renderRoot, `currency-price-${code}`);
  }

  /** Tries the failed page again, then goes on with the rest. */
  private async __retry(source: TemplateSetCurrencies) {
    await source.retry();
    this.requestUpdate();
    void this.__loadAll();
  }

  private __renderPicker(rows: Row[]): TemplateResult {
    const source = this.source;
    const options = this.__options(rows);
    const focusOption = (evt: KeyboardEvent, el: Element | null) => {
      if (!el) return;
      evt.preventDefault();
      (el as HTMLElement).focus();
    };

    let status: TemplateResult | string = '';
    if (source?.error) {
      status = html`<div class="grid gap-xs">
        <p class="text-s text-error" data-testid="currency-error">${this.t('load_error')}</p>
        <button
          type="button"
          class="pd-row-button"
          data-testid="currency-retry"
          @click=${() => void this.__retry(source)}
        >
          ${this.t('retry')}
        </button>
      </div>`;
    } else if (source && !source.done) {
      status = html`<p class="text-s text-secondary" data-testid="currency-loading">
        ${this.t('loading')}
      </p>`;
    } else if (options.length === 0) {
      status = html`<p class="text-s text-secondary" data-testid="currency-none">
        ${this.t('none')}
      </p>`;
    }

    return html`
      <div
        class="grid gap-s"
        data-testid="currency-picker"
        @keydown=${(evt: KeyboardEvent) => {
          if (evt.key !== 'Escape') return;
          evt.preventDefault();
          evt.stopPropagation();
          void this.__stopPicking();
        }}
      >
        <input
          type="search"
          class="w-full bg-contrast-10 rounded text-body text-m font-lumo focus-outline-none focus-ring-2 focus-ring-primary-50"
          style="height: var(--lumo-size-m); padding: 0 var(--lumo-space-m)"
          data-testid="currency-search"
          placeholder=${this.t('search')}
          aria-label=${this.t('search')}
          .value=${this.__query}
          @input=${(evt: Event) => (this.__query = (evt.target as HTMLInputElement).value)}
          @keydown=${(evt: KeyboardEvent) => {
            const list = (evt.currentTarget as HTMLElement).parentElement;
            if (evt.key === 'ArrowDown')
              focusOption(evt, list?.querySelector('[role=option]') ?? null);
            if (evt.key === 'Enter' && options[0]) {
              evt.preventDefault();
              evt.stopPropagation();
              void this.__pick(options[0]);
            }
          }}
        />
        <div role="listbox" aria-label=${this.t('add')} class="grid bg-contrast-5 rounded">
          ${options.map(
            code => html`
              <button
                type="button"
                role="option"
                aria-selected="false"
                class="pd-row-button"
                style="padding: var(--lumo-space-s) var(--lumo-space-m)"
                data-testid="currency-option-${code}"
                @click=${() => this.__pick(code)}
                @keydown=${(evt: KeyboardEvent) => {
                  const el = evt.currentTarget as HTMLElement;
                  if (evt.key === 'ArrowDown') focusOption(evt, el.nextElementSibling);
                  if (evt.key === 'ArrowUp') {
                    const prev = el.previousElementSibling;
                    focusOption(
                      evt,
                      prev ?? el.parentElement?.parentElement?.querySelector('input') ?? null
                    );
                  }
                }}
              >
                <span class="font-medium">${code}</span>
                <span class="text-s text-secondary">${source?.labels.get(code) ?? ''}</span>
              </button>
            `
          )}
        </div>
        ${status}
      </div>
    `;
  }

  private __renderDialog(locked: boolean): TemplateResult {
    const rows = this.__rows;
    if (!rows) return html``;
    const owns = ownsPricing(this.__own);
    const currency = this.currencyCode ?? this.t('main_currency');
    const missing = missingPriceMods(
      this.optionValues,
      rows.map(row => row.code)
    );
    const set = (code: string, field: 'price' | 'list', value: string) =>
      (this.__rows = rows.map(row => (row.code === code ? { ...row, [field]: value } : row)));
    const mistake = (value: string) =>
      this.__tried && !isAmount(value) ? this.t('v8n_negative') : undefined;

    let addOrPick: TemplateResult | string = '';
    if (this.source && !locked) {
      addOrPick = this.__picking
        ? this.__renderPicker(rows)
        : addRow({
            testid: 'currency-add',
            text: this.t('add'),
            onClick: () => void this.__startPicking(),
          });
    }

    return html`
      <div class="grid gap-m" data-testid="currencies-editor">
        <p class="text-s text-secondary" data-testid="currencies-hint">
          ${this.t('dialog_hint', { currency })}
        </p>
        ${rows.map(
          ({ code, price, list, added }) => html`
            <div class="grid gap-s" data-testid="currency-row-${code}">
              <foxy-internal-summary-control
                infer=""
                .label=${code}
                .helperText=${''}
                @keydown=${enterSaves(() => this.__dialog)}
              >
                ${summaryText({
                  ns: this.ns,
                  label: this.t('price'),
                  placeholder: owns ? '' : this.inherited?.prices?.[code] ?? '',
                  value: price,
                  error: mistake(price),
                  suffix: code,
                  path: `prices.${code}`,
                  locked,
                  testid: `currency-price-${code}`,
                  onChange: value => set(code, 'price', value),
                })}
                ${summaryText({
                  ns: this.ns,
                  label: this.t('list_price'),
                  placeholder: owns ? '' : this.inherited?.list_prices?.[code] ?? '',
                  value: list,
                  error: mistake(list),
                  suffix: code,
                  path: `list_prices.${code}`,
                  locked,
                  testid: `currency-list-price-${code}`,
                  onChange: value => set(code, 'list', value),
                })}
              </foxy-internal-summary-control>
              ${missing.has(code)
                ? html`<p
                    class="text-xs text-secondary"
                    role="status"
                    data-testid="currency-warning-${code}"
                    data-count=${missing.get(code)!}
                  >
                    ${this.t('warning', { count: missing.get(code), currency: code })}
                  </p>`
                : ''}
              ${this.__isNotSold(code)
                ? html`<p class="text-xs text-secondary" data-testid="currency-not-sold-${code}">
                    ${this.t('not_sold', { currency: code })}
                  </p>`
                : ''}
              <!-- Inherited rows have nothing of their own to remove, but a row just added does. -->
              ${owns || !this.inherited || added
                ? removeButton({
                    testid: `currency-remove-${code}`,
                    text: this.t('remove'),
                    disabled: locked,
                    onClick: () => (this.__rows = rows.filter(row => row.code !== code)),
                  })
                : ''}
            </div>
          `
        )}
        ${addOrPick}
      </div>
    `;
  }

  /** Opens the dialog on a copy of the currencies the product has prices for. */
  private async __open(opener: EventTarget | null) {
    const own = this.__own;
    // A product that sets no pricing shows what it inherits as placeholders, on empty fields.
    const owns = ownsPricing(own);
    this.__tried = false;
    this.__closePicker();
    this.__isOpen = true;
    void this.__loadAll();
    this.__rows = savedCodes(effectivePricing(own, this.inherited)).map(code => ({
      code,
      price: owns ? String(own?.prices?.[code] ?? '') : '',
      list: owns ? String(own?.list_prices?.[code] ?? '') : '',
    }));
    await this.updateComplete;
    await this.__dialog?.showOnce(opener);
  }

  /** Done waits while an amount is wrong, and shows it. */
  private __canSave(): boolean {
    const wrong = (this.__rows ?? []).some(row => !isAmount(row.price) || !isAmount(row.list));
    if (wrong) this.__tried = true;
    return !wrong;
  }

  /** Done puts the dialog's rows in the form, trimmed, dropping the empty ones; anything else drops them. */
  private __handleHide(cancelled: boolean) {
    const rows = this.__rows;
    this.__isOpen = false;
    this.__rows = null;
    this.__tried = false;
    this.__closePicker();
    if (cancelled || !rows) return;

    const own = this.__own;
    const form = this.nucleon as AdminProductForm | null;
    const amounts = (field: 'price' | 'list', shown?: Amounts | null) =>
      rows.reduce<Amounts | undefined>(
        (all, row) =>
          withAmount(all, row.code, row[field].trim() || String(shown?.[row.code] ?? '')),
        undefined
      );
    let prices = amounts('price');
    let listPrices = amounts('list');

    // The API replaces the pricing group as one, so a product that starts setting it keeps
    // the inherited amounts its blank rows showed.
    const edited = !same(own?.prices, prices) || !same(own?.list_prices, listPrices);
    if (edited && !ownsPricing(own)) {
      prices = amounts('price', this.inherited?.prices);
      listPrices = amounts('list', this.inherited?.list_prices);
    }

    // Only what changed: leaving a product that inherits its prices alone keeps it inheriting.
    if (!same(own?.prices, prices)) editPricing(form, 'prices', prices, this.inherited);
    if (!same(own?.list_prices, listPrices)) {
      editPricing(form, 'list_prices', listPrices, this.inherited);
    }
  }

  /** Whether the row has something to say: saved prices, or a currency to add. */
  private get __visible(): boolean {
    return this.__found || savedCodes(effectivePricing(this.__own, this.inherited)).length > 0;
  }

  private get __dialog(): InternalAdminProductFormDialog | null {
    return this.renderRoot.querySelector('[data-testid="currencies-dialog"]');
  }

  private get __own(): ProductDefinition | undefined {
    return (this.nucleon as AdminProductForm | null)?.form.definition;
  }
}
