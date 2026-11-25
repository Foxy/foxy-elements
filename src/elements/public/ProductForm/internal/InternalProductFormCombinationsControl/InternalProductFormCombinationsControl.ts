import type { CSSResultArray, PropertyDeclarations, TemplateResult } from 'lit-element';
import type { Data, ProductOption, ProductOptionValue } from '../../types';
import type { ProductForm } from '../../ProductForm';
import type { Combination } from '../../catalog';

import { InternalControl } from '../../../../internal/InternalControl/InternalControl';
import { STOCK_COLORS, productStockState } from '../../../ProductList/listing';
import {
  LIMITS,
  allCombinations,
  combinationKey,
  defaultSkuPattern,
  isImageUrl,
  skuForCombination,
  skuPatternError,
} from '../../catalog';
import { inlineIcon } from '../fields';
import { ifDefined } from 'lit-html/directives/if-defined';
import { css, html } from 'lit-element';

type ChipState = 'sold' | 'new' | 'off' | 'deleted';

/** One combination of the options, and what the save does with it. */
interface Chip {
  values: Combination;
  key: string;
  state: ChipState;
  /** The variant that sells it, if one does. */
  variant?: Data;
}

/** The chips under one value of the first option, or all of them with one option. */
interface Group {
  value?: ProductOptionValue;
  chips: Chip[];
}

/**
 * A product's combinations of option values, one chip each, grouped by the
 * first option's values. A chip shows whether its combination is sold, made
 * on save, not sold, or deleted on save; clicking it ticks, unticks or opens
 * it. Everything here is the form's state, saved by the form's Save.
 *
 * The option editor and the variant dialogs live elsewhere: this control asks
 * for them with `combinations-edit-option`, `combinations-add-option`,
 * `combinations-open-variant` and `combinations-make-with-details` events,
 * each with the element that asked as `opener`.
 *
 * @element foxy-internal-product-form-combinations-control
 */
export class InternalProductFormCombinationsControl extends InternalControl {
  static get properties(): PropertyDeclarations {
    return {
      ...super.properties,
      __addingValueTo: { attribute: false },
    };
  }

  static get styles(): CSSResultArray {
    return [
      ...super.styles,
      css`
        .pd-link {
          padding: 0;
          border: 0;
          border-radius: var(--lumo-border-radius-s);
          background: transparent;
          color: var(--lumo-primary-text-color);
          font: inherit;
          font-weight: 500;
          cursor: pointer;
        }

        .pd-link:disabled {
          color: var(--lumo-disabled-text-color);
          cursor: default;
        }

        .pd-group-head {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          min-width: 0;
          margin-bottom: 0.5rem;
          font-size: var(--lumo-font-size-s);
        }

        .pd-group-name {
          display: flex;
          align-items: center;
          gap: 0.375rem;
          min-width: 0;
          font-weight: 600;
        }

        .pd-group-count {
          flex-shrink: 0;
          color: var(--lumo-tertiary-text-color);
          font-size: var(--lumo-font-size-xs);
        }

        .pd-chips {
          display: flex;
          flex-wrap: wrap;
          gap: 0.375rem;
        }

        .pd-chip {
          display: inline-flex;
          align-items: center;
          gap: 0.375rem;
          box-sizing: border-box;
          max-width: 100%;
          min-height: 1.75rem;
          padding: 0 0.625rem;
          border: 1.5px dashed var(--lumo-contrast-30pct);
          border-radius: 999px;
          color: var(--lumo-secondary-text-color);
          font-size: var(--lumo-font-size-s);
        }

        .pd-chip button {
          display: inline-flex;
          align-items: center;
          gap: 0.375rem;
          min-width: 0;
          padding: 0;
          border: 0;
          border-radius: 999px;
          background: transparent;
          color: inherit;
          font: inherit;
          cursor: pointer;
        }

        .pd-chip button:disabled {
          opacity: 0.5;
          cursor: default;
        }

        .pd-link:focus-visible,
        .pd-chip button:focus-visible {
          outline: 2px solid var(--lumo-primary-color-50pct);
          outline-offset: 2px;
        }

        .pd-chip-label {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .pd-chip-sold {
          border-style: solid;
          border-color: var(--lumo-primary-color-50pct);
          background: var(--lumo-base-color);
          color: var(--lumo-body-text-color);
          font-weight: 600;
        }

        .pd-chip-sold .pd-stock-count {
          color: var(--lumo-secondary-text-color);
          font-weight: 400;
        }

        .pd-chip-sold .pd-chip-action {
          color: var(--lumo-tertiary-text-color);
          font-weight: 400;
        }

        .pd-chip-sold .pd-chip-action:hover:not(:disabled) {
          color: var(--lumo-error-text-color);
        }

        .pd-chip-new {
          border-color: var(--lumo-primary-color);
          background: var(--lumo-primary-color-10pct);
          color: var(--lumo-primary-text-color);
          font-weight: 600;
        }

        .pd-chip-deleted {
          border-color: var(--lumo-error-color-50pct);
          background: var(--lumo-error-color-10pct);
          color: var(--lumo-error-text-color);
        }

        .pd-chip-deleted .pd-chip-main {
          text-decoration: line-through;
        }

        .pd-chip-deleted .pd-chip-action {
          font-weight: 600;
        }

        .pd-chip-add {
          border-color: transparent;
          color: var(--lumo-primary-text-color);
          font-weight: 600;
        }

        .pd-dot,
        .pd-swatch {
          flex-shrink: 0;
          border-radius: 50%;
        }

        .pd-dot {
          width: 0.4375rem;
          height: 0.4375rem;
        }

        .pd-swatch {
          width: 0.75rem;
          height: 0.75rem;
          object-fit: cover;
          box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.2);
        }
      `,
    ];
  }

  /** The value of the first option whose shortcut chip is asking which option to add a value to. */
  private __addingValueTo: string | null = null;

  /** The form this control follows, since pending changes don't always re-render the form. */
  private __form: ProductForm | null = null;

  private readonly __handleFormUpdate = () => this.requestUpdate();

  connectedCallback(): void {
    super.connectedCallback();
    this.__follow(this.nucleon as ProductForm | null);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.__follow(null);
  }

  updated(changes: Map<keyof this, unknown>): void {
    super.updated(changes);
    if (changes.has('nucleon')) this.__follow(this.nucleon as ProductForm | null);
  }

  renderControl(): TemplateResult {
    const form = this.nucleon as ProductForm | null;
    // A value being typed in the option editor isn't a combination yet.
    const options = (form?.form.definition?.options ?? []).map(option => ({
      ...option,
      values: (option.values ?? []).filter(value => value.value?.trim()),
    }));
    const locked = this.disabled || this.readonly || !!form?.combinationsSaving;
    const left = form?.variantLimitLeft ?? LIMITS.variants;
    const chips = this.__chips(form, options);
    const groups = this.__groups(options, chips);
    const failed = [...(form?.failedCombinations ?? []), ...(form?.failedDeletions ?? [])];
    const carry = form?.pendingCombinations.some(pending => pending.carry) ?? false;
    // Tick all is refused, not partly done, for a group with more than the limit leaves.
    const atLimit = left <= 0 || groups.some(g => g.chips.filter(isOff).length > left);

    return html`
      <div class="leading-s mb-s">
        <p class="font-medium text-body text-l" data-testid="combinations-title">
          ${this.t('title')}
        </p>
        ${options.length
          ? this.__renderSummary(form, options, chips, locked)
          : html`<p class="text-s text-secondary" data-testid="combinations-intro">
              ${this.t('intro')}
            </p>`}
        ${failed.length
          ? html`<p class="text-s text-error" role="alert" data-testid="combinations-failed">
              ${this.t('failed', { list: failed.join('; ') })}
            </p>`
          : ''}
        ${carry
          ? html`<p class="text-s text-error" data-testid="combinations-carry-warning">
              ${this.t('carry_warning')}
            </p>`
          : ''}
        ${options.length && atLimit
          ? html`<p class="text-s text-secondary" role="status" data-testid="combinations-limit">
              ${this.t('limit')}
            </p>`
          : ''}
      </div>

      ${options.length && form ? this.__renderSkuPattern(form, options, chips) : ''}

      <foxy-internal-summary-control
        infer=""
        data-testid="combinations"
        .label=${''}
        .helperText=${''}
      >
        ${groups.map(group => this.__renderGroup(form, options, group, locked, left))}
        ${this.__renderAddOption(options, locked)}
      </foxy-internal-summary-control>
    `;
  }

  /** "By Colour and Size · 4 of 12 sold · on save: 2 made, 1 deleted", each option a link. */
  private __renderSummary(
    form: ProductForm | null,
    options: ProductOption[],
    chips: Chip[],
    locked: boolean
  ) {
    const labels = options.map(labelOf);
    const and = this.t('and');
    const last = labels.length - 1;
    const optionsText = last
      ? `${labels.slice(0, last).join(', ')} ${and} ${labels[last]}`
      : labels[0];
    const sold = chips.filter(chip => chip.state === 'sold' || chip.state === 'new').length;
    const text = this.t('summary', { options: optionsText, sold, total: chips.length });
    const made = form?.pendingCombinations.length ?? 0;
    const deleted = form?.variantsToDelete.length ?? 0;
    const links = options.map(
      (option, index) => html`${index === 0 ? '' : index === last ? ` ${and} ` : ', '}<button
          type="button"
          class="pd-link"
          data-testid="combinations-option-link"
          aria-haspopup="dialog"
          ?disabled=${locked}
          @click=${(evt: Event) =>
            this.__send('combinations-edit-option', {
              index,
              newValue: false,
              opener: evt.currentTarget,
            })}
        >
          ${labels[index]}
        </button>`
    );

    // The option names in the translated line become the links to their editors.
    const at = text.indexOf(optionsText);
    const line =
      at === -1
        ? html`${text} ${links}`
        : html`${text.slice(0, at)}${links}${text.slice(at + optionsText.length)}`;

    return html`
      <p class="text-s text-secondary" data-testid="combinations-summary">
        ${line}${made || deleted ? ` · ${this.t('pending', { made, deleted })}` : ''}
      </p>
    `;
  }

  /** The SKU pattern the combinations made on save take, with the SKU it gives one of them. */
  private __renderSkuPattern(form: ProductForm, options: ProductOption[], chips: Chip[]) {
    const pattern = form.skuPattern || defaultSkuPattern(options);
    const error = form.skuPattern ? skuPatternError(form.skuPattern, options) : null;
    const first = chips.find(isOff);
    const example = first && skuForCombination(pattern, form.form.sku ?? '', options, first.values);

    return html`
      <foxy-internal-summary-control infer="" class="mb-s" .label=${''} .helperText=${''}>
        <div>
          <foxy-internal-text-control
            layout="summary-item"
            infer="sku_pattern"
            data-testid="combinations-sku-pattern"
            placeholder=${defaultSkuPattern(options)}
            .helperText=${''}
            .getValue=${() => form.skuPattern}
            .setValue=${(value: string) => {
              form.skuPattern = value;
              this.requestUpdate();
            }}
          >
          </foxy-internal-text-control>
          ${error
            ? html`<p class="text-xs text-error" data-testid="combinations-sku-pattern-error">
                ${this.t(error)}
              </p>`
            : example
            ? html`<p class="text-xs text-secondary" data-testid="combinations-sku-example">
                ${this.t('sku_pattern.example', { sku: example })}
              </p>`
            : ''}
        </div>
      </foxy-internal-summary-control>
    `;
  }

  private __renderGroup(
    form: ProductForm | null,
    options: ProductOption[],
    group: Group,
    locked: boolean,
    left: number
  ) {
    const off = group.chips.filter(isOff);
    const ticked = group.chips.filter(chip => chip.state === 'new');
    const sold = group.chips.filter(chip => chip.state === 'sold' || chip.state === 'new').length;
    const untick = off.length === 0;
    const canDetail = this.__canMakeWithDetails(form, options);

    return html`
      <div
        role="group"
        aria-label=${group.value ? labelOf(group.value) : labelOf(options[0])}
        data-testid="combinations-group"
        data-value=${group.value?.value ?? ''}
      >
        <div class="pd-group-head">
          ${group.value
            ? html`
                <span class="pd-group-name" data-testid="combinations-group-header">
                  ${swatch(group.value)}
                  <span class="pd-chip-label">${labelOf(group.value)}</span>
                  <span class="pd-group-count">
                    ${this.t('group_count', { sold, total: group.chips.length })}
                  </span>
                </span>
              `
            : ''}
          ${off.length || ticked.length
            ? html`
                <button
                  type="button"
                  class="pd-link"
                  style="margin-left: auto"
                  data-testid="combinations-tick-all"
                  ?disabled=${locked || (!untick && off.length > left)}
                  @click=${() => {
                    if (!form) return;
                    if (untick) ticked.forEach(chip => form.untickCombination(chip.values));
                    else form.tickCombinations(off.map(chip => chip.values));
                  }}
                >
                  ${this.t(untick ? 'untick_all' : 'tick_all')}
                </button>
              `
            : ''}
        </div>
        <div class="pd-chips">
          ${group.chips.map(chip =>
            this.__renderChip(form, options, chip, locked, left, canDetail(chip))
          )}
          ${this.__renderAddValue(options, group, locked)}
        </div>
      </div>
    `;
  }

  private __renderChip(
    form: ProductForm | null,
    options: ProductOption[],
    chip: Chip,
    locked: boolean,
    left: number,
    canDetail: boolean
  ) {
    // The first option names the group, so a chip shows the others, unless it's the only one.
    const shown = options.length > 1 ? options.slice(1) : options;
    const label = shown.map(option => valueLabel(option, chip.values[option.name])).join(', ');
    const name = options.map(option => valueLabel(option, chip.values[option.name])).join(', ');
    const value = shown[0].values.find(v => v.value === chip.values[shown[0].name]);
    const href = chip.variant?._links.self.href ?? '';
    const content = html`${value ? swatch(value) : ''}<span class="pd-chip-label">${label}</span>`;
    const main = (attrs: { pressed?: boolean; disabled: boolean; onClick: (evt: Event) => void }) =>
      html`
        <button
          type="button"
          class="pd-chip-main"
          data-testid="combination"
          data-key=${chip.key}
          data-state=${chip.state}
          aria-pressed=${ifDefined(attrs.pressed === undefined ? undefined : String(attrs.pressed))}
          aria-haspopup=${ifDefined(chip.state === 'sold' ? 'dialog' : undefined)}
          tabindex=${ifDefined(chip.state === 'deleted' ? '-1' : undefined)}
          ?disabled=${attrs.disabled}
          @click=${attrs.onClick}
        >
          ${chip.state === 'new' ? html`<span aria-hidden="true">+</span>` : ''}
          ${chip.state === 'sold' ? this.__stockDot(form, chip.variant!) : ''} ${content}
          ${chip.state === 'sold' ? this.__stockCount(chip.variant!) : ''}
        </button>
      `;

    if (chip.state === 'sold') {
      return html`
        <span class="pd-chip pd-chip-sold">
          ${main({
            disabled: locked,
            onClick: evt =>
              this.__send('combinations-open-variant', { href, opener: evt.currentTarget }),
          })}
          <button
            type="button"
            class="pd-chip-action"
            data-testid="combination-remove"
            aria-label=${this.t('remove', { combination: name })}
            title=${this.t('remove', { combination: name })}
            ?disabled=${locked}
            @click=${() => form?.markVariantForDeletion(href)}
          >
            <span aria-hidden="true">×</span>
          </button>
        </span>
      `;
    }

    // A click anywhere on a deleted chip keeps it; the keyboard reaches that through Undo.
    if (chip.state === 'deleted') {
      return html`
        <span class="pd-chip pd-chip-deleted">
          ${main({ disabled: locked, onClick: () => form?.unmarkVariantForDeletion(href) })}
          <button
            type="button"
            class="pd-chip-action"
            data-testid="combination-undo"
            aria-label=${this.t('undo_label', { combination: name })}
            ?disabled=${locked}
            @click=${() => form?.unmarkVariantForDeletion(href)}
          >
            ${this.t('undo')}
          </button>
        </span>
      `;
    }

    if (chip.state === 'new') {
      return html`
        <span class="pd-chip pd-chip-new">
          ${main({
            pressed: true,
            disabled: locked,
            onClick: () => form?.untickCombination(chip.values),
          })}
        </span>
      `;
    }

    return html`
      <span class="pd-chip">
        ${main({
          pressed: false,
          disabled: locked || left <= 0,
          onClick: () => form?.tickCombination(chip.values),
        })}
        ${canDetail
          ? html`
              <button
                type="button"
                class="pd-chip-action"
                data-testid="combination-details"
                aria-haspopup="dialog"
                aria-label=${this.t('make_with_details_label', { combination: name })}
                title=${this.t('make_with_details')}
                ?disabled=${locked || left <= 0}
                @click=${(evt: Event) =>
                  this.__send('combinations-make-with-details', {
                    values: chip.values,
                    opener: evt.currentTarget,
                  })}
              >
                <span aria-hidden="true">…</span>
              </button>
            `
          : ''}
      </span>
    `;
  }

  /** "+ Add a Size" at the end of a group. With 3 options, it first asks which of the two. */
  private __renderAddValue(options: ProductOption[], group: Group, locked: boolean) {
    const indexes = options.length > 1 ? options.slice(1).map((_, i) => i + 1) : [0];
    const key = group.value?.value ?? '';
    const ask = (
      index: number,
      testid: string,
      text: string,
      onClick: () => void = () => undefined
    ) => html`
      <span class="pd-chip pd-chip-add">
        <button
          type="button"
          data-testid=${testid}
          data-index=${index}
          aria-haspopup="dialog"
          ?disabled=${locked}
          @click=${(evt: Event) => {
            onClick();
            this.__send('combinations-edit-option', {
              index,
              newValue: true,
              opener: evt.currentTarget,
            });
          }}
        >
          <span aria-hidden="true">+</span> ${text}
        </button>
      </span>
    `;

    if (indexes.length === 1) {
      const option = options[indexes[0]];
      return ask(
        indexes[0],
        'combinations-add-value',
        this.t('add_value', { option: labelOf(option) })
      );
    }

    // The button stays, telling whether its choices are open; they follow it, with a way back.
    const open = this.__addingValueTo === key;
    const close = (evt: Event) => {
      const choices = (evt.currentTarget as HTMLElement).closest('.pd-add-choices');
      const toggle = choices?.previousElementSibling?.querySelector('button');
      this.__addingValueTo = null;
      this.updateComplete.then(() => toggle?.focus());
    };

    return html`
      <span class="pd-chip pd-chip-add">
        <button
          type="button"
          data-testid="combinations-add-value"
          aria-expanded=${open ? 'true' : 'false'}
          ?disabled=${locked}
          @click=${async (evt: Event) => {
            const group = (evt.currentTarget as HTMLElement).closest('.pd-chips');
            this.__addingValueTo = open ? null : key;
            if (open) return;
            await this.updateComplete;
            group
              ?.querySelector<HTMLElement>('[data-testid="combinations-add-value-option"]')
              ?.focus();
          }}
        >
          <span aria-hidden="true">+</span>
          ${this.t('add_value_mixed', {
            first: labelOf(options[indexes[0]]),
            second: labelOf(options[indexes[1]]),
          })}
        </button>
      </span>
      ${open
        ? html`
            <span
              class="pd-add-choices"
              style="display: contents"
              @keydown=${(evt: KeyboardEvent) => {
                if (evt.key !== 'Escape') return;
                // A dialog around the form would close on it too.
                evt.preventDefault();
                evt.stopPropagation();
                close(evt);
              }}
            >
              ${indexes.map(index =>
                ask(index, 'combinations-add-value-option', labelOf(options[index]), () => {
                  this.__addingValueTo = null;
                })
              )}
              <span class="pd-chip pd-chip-add">
                <button
                  type="button"
                  data-testid="combinations-add-value-cancel"
                  ?disabled=${locked}
                  @click=${close}
                >
                  ${this.t('add_value_cancel')}
                </button>
              </span>
            </span>
          `
        : ''}
    `;
  }

  /** "+ Add an option" and how many more the product can have. */
  private __renderAddOption(options: ProductOption[], locked: boolean) {
    const full = options.length >= LIMITS.options;
    return html`
      <div class="flex flex-wrap items-center" style="gap: 0.75rem">
        <foxy-internal-button
          theme="tertiary-inline"
          class="text-m"
          data-testid="combinations-add-option"
          aria-haspopup="dialog"
          ?disabled=${locked || full}
          @click=${(evt: Event) => {
            if (locked || full) return;
            this.__send('combinations-add-option', { opener: evt.currentTarget });
          }}
        >
          ${this.t('add_option')} ${inlineIcon('add', 'combinations-add-option-icon')}
        </foxy-internal-button>
        <span class="text-s text-secondary" data-testid="combinations-options-left">
          ${full
            ? this.t('options_full')
            : this.t('options_left', { count: LIMITS.options - options.length })}
        </span>
      </div>
    `;
  }

  /** Green in stock, amber low, red out, by the variant's own low-stock number; none untracked. */
  private __stockDot(form: ProductForm | null, variant: Data) {
    const state = productStockState(variant, form?.lowStockThreshold ?? 0);
    if (state === 'untracked') return '';
    return html`<span class="pd-dot" style="background: ${STOCK_COLORS[state]}"></span>`;
  }

  private __stockCount(variant: Data) {
    const level = variant.stock_level;
    if (level === null || level === undefined) return '';
    return html`<span class="pd-stock-count">${level}</span>`;
  }

  /** Every combination of the options, with the variant that sells it and what the save does. */
  private __chips(form: ProductForm | null, options: ProductOption[]): Chip[] {
    if (!form) return [];
    const variants = new Map(form.variants.map(v => [combinationKey(v.option_values ?? {}), v]));
    const pending = new Set(form.pendingCombinations.map(p => combinationKey(p.values)));
    const marked = form.variantsMarkedForDeletion;

    return allCombinations(options).map(values => {
      const key = combinationKey(values);
      const variant = variants.get(key);
      const state: ChipState = variant
        ? marked.includes(variant._links.self.href)
          ? 'deleted'
          : 'sold'
        : pending.has(key)
        ? 'new'
        : 'off';
      return { values, key, state, variant };
    });
  }

  /** A group per value of the first option, or one group with a single option. */
  private __groups(options: ProductOption[], chips: Chip[]): Group[] {
    if (!options.length) return [];
    if (options.length === 1) return [{ chips }];
    const [first] = options;
    return first.values.map(value => ({
      value,
      chips: chips.filter(chip => chip.values[first.name] === value.value),
    }));
  }

  /**
   * Whether a not-sold chip can be made in its own dialog now: only on a saved product, and
   * only with values it has saved, since the API refuses a variant with any other.
   */
  private __canMakeWithDetails(form: ProductForm | null, options: ProductOption[]) {
    const saved = form?.savedOptions ?? [];
    const ready =
      !!form?.data?._links['fx:product_variants'] &&
      saved.length === options.length &&
      options.every(option => saved.some(s => s.name === option.name));
    return (chip: Chip) =>
      ready &&
      options.every(option => {
        const value = chip.values[option.name].toLowerCase();
        const savedOption = saved.find(s => s.name === option.name);
        return savedOption!.values.some(v => v.value.toLowerCase() === value);
      });
  }

  private __send(type: string, detail: Record<string, unknown>) {
    this.dispatchEvent(new CustomEvent(type, { bubbles: true, composed: true, detail }));
  }

  private __follow(form: ProductForm | null) {
    if (form === this.__form) return;
    this.__form?.removeEventListener('update', this.__handleFormUpdate);
    this.__form = form;
    form?.addEventListener('update', this.__handleFormUpdate);
  }
}

function isOff(chip: Chip): boolean {
  return chip.state === 'off';
}

function labelOf(item: { label?: string; name?: string; value?: string }): string {
  return item.label || item.name || item.value || '';
}

function valueLabel(option: ProductOption, value: string): string {
  const found = option.values.find(v => v.value === value);
  return found ? labelOf(found) : value;
}

/** The value's colour or image, if it has one. */
function swatch(value: ProductOptionValue) {
  if (value.color && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value.color)) {
    return html`<span class="pd-swatch" style="background: ${value.color}"></span>`;
  }
  if (value.image?.src && isImageUrl(value.image.src)) {
    return html`<img class="pd-swatch" src=${value.image.src} alt="" />`;
  }
  return '';
}
