import type { CSSResultArray, PropertyDeclarations, TemplateResult } from 'lit-element';
import type { InternalProductFormDialog } from '../InternalProductFormDialog/InternalProductFormDialog';
import type { ProductDefinition, ProductOptionValue } from '../../types';
import type { ProductForm } from '../../ProductForm';
import type { Amounts, TemplateSetCurrencies } from '../currencies';

import { InternalControl } from '../../../../internal/InternalControl/InternalControl';
import { css, html } from 'lit-element';
import {
  effectivePricing,
  missingPriceMods,
  savedCodes,
  summarize,
  withAmount,
} from '../currencies';
import { editPricing, enterSaves, summaryText } from '../fields';
import { ownsPricing } from '../inheritance';
import { addRow, removeButton } from '../rows';
import { rowStyles } from '../styles';

/** What the dialog edits for a currency: the amounts as typed. `added` rows were picked in the dialog. */
type Row = { code: string; price: string; list: string; added?: boolean };

/** Whether `value` is empty or an amount of 0 or more. */
const isAmount = (value: string) => value.trim() === '' || Number(value) >= 0;

/** Whether two amounts objects hold the same entries. */
const same = (a: Amounts | undefined, b: Amounts | undefined) =>
  JSON.stringify(Object.entries(a ?? {}).sort()) === JSON.stringify(Object.entries(b ?? {}).sort());

/**
 * The prices of a product in other currencies: a row in General that tells what is saved and
 * opens a dialog. The dialog edits a copy until Done. The row is there when the product has
 * such prices, or when a template set sells in another currency than the store's.
 *
 * @element foxy-internal-product-form-currencies-control
 */
export class InternalProductFormCurrenciesControl extends InternalControl {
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

  /** Calls for the next page of currencies when the loading row scrolls into view. */
  private __observer: IntersectionObserver | null = null;

  /** The loading row `__observer` watches. */
  private __sentinel: Element | null = null;

  renderControl(): TemplateResult {
    const locked = this.disabled || this.readonly;
    const pricing = effectivePricing(this.__own, this.inherited);
    const summary = summarize(pricing?.prices) || savedCodes(pricing).join(', ');
    const errors = this.__apiErrors;
    if (!this.__shown) return html``;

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
        ${errors.map(
          error =>
            html`<p class="text-xs text-error" data-testid="other-currencies-error">
              ${this.t(error.code)}
            </p>`
        )}
      </div>

      <foxy-internal-product-form-dialog
        infer=""
        data-testid="currencies-dialog"
        header="dialog_header"
        save-key="done"
        alert
        closable
        editable
        .nucleon=${this.nucleon}
        .beforeSave=${() => this.__canSave()}
        .content=${() => this.__renderDialog(locked)}
        @hide=${(evt: CustomEvent<{ cancelled: boolean }>) =>
          this.__handleHide(evt.detail.cancelled)}
      >
      </foxy-internal-product-form-dialog>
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

    this.toggleAttribute('data-empty', !this.__shown);

    // A search that matches nothing yet looks further, unless that failed already.
    if (this.__picking && source && !source.done && !source.loading && !source.error) {
      if (this.__options(this.__rows ?? []).length === 0) this.__more();
    }
    void this.__watchSentinel();
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.__observer?.disconnect();
    this.__observer = this.__sentinel = null;
  }

  /** Loads every page while the dialog is open, showing each as it arrives, so that a saved currency no template set sells in can be told. */
  private async __loadAll() {
    const source = this.source;
    while (source && source === this.source && this.__isOpen && !source.done && !source.error) {
      await source.next();
      this.requestUpdate();
    }
  }

  /** Loads the next page of currencies and shows it. */
  private __more() {
    void this.source?.next().then(() => this.requestUpdate());
  }

  /** Watches the loading row in the dialog, which is drawn a moment after this element. */
  private async __watchSentinel() {
    const dialog = this.__dialog;
    await dialog?.updateComplete;
    const sentinel = dialog?.renderRoot.querySelector('[data-testid="currency-loading"]') ?? null;
    if (sentinel === this.__sentinel) return;

    this.__observer?.disconnect();
    this.__sentinel = sentinel;
    if (!sentinel) return;
    this.__observer ??= new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) this.__more();
    });
    this.__observer.observe(sentinel);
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

  /** Opens the panel for adding a currency and moves to its search field. */
  private async __startPicking() {
    this.__picking = true;
    await this.updateComplete;
    const dialog = this.__dialog;
    await dialog?.updateComplete;
    dialog?.renderRoot.querySelector<HTMLElement>('[data-testid="currency-search"]')?.focus();
  }

  /** Adds an empty row for `code`, closes the panel and moves to the row's Price. */
  private async __pick(code: string) {
    const rows = this.__rows;
    if (!rows) return;
    this.__rows = [...rows, { code, price: '', list: '', added: true }];
    this.__picking = false;
    this.__query = '';
    await this.updateComplete;
    const dialog = this.__dialog;
    await dialog?.updateComplete;
    const field = dialog?.renderRoot.querySelector(`[data-testid="currency-price-${code}"]`) as
      | (HTMLElement & { updateComplete?: Promise<unknown>; renderRoot?: ParentNode })
      | null;
    await field?.updateComplete;
    field?.renderRoot?.querySelector('input')?.focus();
  }

  private __renderPicker(rows: Row[]): TemplateResult {
    const source = this.source;
    const options = this.__options(rows);
    const focusOption = (evt: KeyboardEvent, el: Element | null) => {
      if (!el) return;
      evt.preventDefault();
      (el as HTMLElement).focus();
    };

    return html`
      <div class="grid gap-s" data-testid="currency-picker">
        <input
          type="search"
          class="w-full"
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
        <div role="listbox" aria-label=${this.t('add')} class="grid">
          ${options.map(
            code => html`
              <button
                type="button"
                role="option"
                aria-selected="false"
                class="pd-row-button"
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
        ${source?.error
          ? html`<div class="grid gap-xs">
              <p class="text-s text-error" data-testid="currency-error">${this.t('load_error')}</p>
              <button
                type="button"
                class="pd-row-button"
                data-testid="currency-retry"
                @click=${() => void source.retry().then(() => this.requestUpdate())}
              >
                ${this.t('retry')}
              </button>
            </div>`
          : source && !source.done
          ? html`<p class="text-s text-secondary" data-testid="currency-loading">
              ${this.t('loading')}
            </p>`
          : options.length === 0
          ? html`<p class="text-s text-secondary" data-testid="currency-none">${this.t('none')}</p>`
          : ''}
      </div>
    `;
  }

  private __renderDialog(locked: boolean): TemplateResult {
    const rows = this.__rows;
    if (!rows) return html``;
    const errors = this.__apiErrors;
    const owns = ownsPricing(this.__own);
    const currency = this.currencyCode ?? this.t('main_currency');
    const missing = missingPriceMods(
      this.optionValues,
      rows.map(row => row.code)
    );
    const set = (code: string, field: 'price' | 'list', value: string) =>
      (this.__rows = rows.map(row => (row.code === code ? { ...row, [field]: value } : row)));
    const mistake = (code: string, field: 'price' | 'list', value: string) => {
      const path = `definition.${field === 'price' ? 'prices' : 'list_prices'}.${code}`;
      if (this.__tried && !isAmount(value)) return this.t('v8n_negative');
      const api = errors.find(e => e.path === path || e.path.startsWith(`${path}.`));
      return api ? this.t(api.code) : undefined;
    };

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
                  error: mistake(code, 'price', price),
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
                  error: mistake(code, 'list', list),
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
                    ${this.t('not_sold')}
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
        ${this.source && !locked
          ? this.__picking
            ? this.__renderPicker(rows)
            : addRow({
                testid: 'currency-add',
                text: this.t('add'),
                onClick: () => void this.__startPicking(),
              })
          : ''}
      </div>
    `;
  }

  /** Opens the dialog on a copy of the currencies the product has prices for. */
  private async __open(opener: EventTarget | null) {
    const own = this.__own;
    // A product that sets no pricing shows what it inherits as placeholders, on empty fields.
    const owns = ownsPricing(own);
    this.__tried = false;
    this.__picking = false;
    this.__query = '';
    this.__isOpen = true;
    void this.__loadAll();
    this.__rows = savedCodes(effectivePricing(own, this.inherited)).map(code => ({
      code,
      price: (owns && own?.prices?.[code]) || '',
      list: (owns && own?.list_prices?.[code]) || '',
    }));
    await this.updateComplete;
    const dialog = this.__dialog;
    if (dialog && !dialog.open) await dialog.show((opener as HTMLElement | null) ?? undefined);
  }

  /** Done waits while an amount is wrong, and shows it. */
  private __canSave(): boolean {
    const wrong = (this.__rows ?? []).some(row => !isAmount(row.price) || !isAmount(row.list));
    if (wrong) this.__tried = true;
    return !wrong;
  }

  /** Done puts the dialog's rows in the form, dropping the empty ones; anything else drops them. */
  private __handleHide(cancelled: boolean) {
    const rows = this.__rows;
    this.__isOpen = false;
    this.__rows = null;
    this.__tried = false;
    this.__picking = false;
    this.__query = '';
    if (cancelled || !rows) return;

    const own = this.__own;
    const form = this.nucleon as ProductForm | null;
    const amounts = (field: 'price' | 'list') =>
      rows.reduce<Amounts | undefined>(
        (all, row) => withAmount(all, row.code, row[field]),
        undefined
      );
    const prices = amounts('price');
    const listPrices = amounts('list');

    // Only what changed: leaving a product that inherits its prices alone keeps it inheriting.
    if (!same(own?.prices, prices)) editPricing(form, 'prices', prices, this.inherited);
    if (!same(own?.list_prices, listPrices)) {
      editPricing(form, 'list_prices', listPrices, this.inherited);
    }
  }

  /**
   * What the API said is wrong with the prices: an error's path starts with `definition.prices`
   * or `definition.list_prices`, then the currency code when it is about one.
   */
  private get __apiErrors(): { path: string; code: string }[] {
    return (this.nucleon?.errors ?? [])
      .map(error => {
        const [path, code = ''] = error.split(':');
        return { path, code };
      })
      .filter(e => /^definition\.(list_)?prices(\.|$)/.test(e.path));
  }

  /** Whether the row has something to say: saved prices, or a currency to add. */
  private get __shown(): boolean {
    return this.__found || savedCodes(effectivePricing(this.__own, this.inherited)).length > 0;
  }

  private get __dialog(): InternalProductFormDialog | null {
    return this.renderRoot.querySelector('[data-testid="currencies-dialog"]');
  }

  private get __own(): ProductDefinition | undefined {
    return (this.nucleon as ProductForm | null)?.form.definition;
  }
}
