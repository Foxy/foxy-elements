import type { CSSResultArray, TemplateResult } from 'lit-element';
import type { Data, ProductOption } from '../../types';
import type { ProductForm } from '../../ProductForm';
import type { Combination } from '../../catalog';

import { InternalControl } from '../../../../internal/InternalControl/InternalControl';
import { LIMITS, allCombinations, combinationKey } from '../../catalog';
import { INLINE_ICONS, inlineIcon } from '../fields';
import { rowStyles } from '../styles';
import { css, html, svg } from 'lit-element';

type ChipState = 'sold' | 'new' | 'off' | 'deleted';

/** One combination of the options, and what the save does with it. */
interface Chip {
  values: Combination;
  key: string;
  state: ChipState;
  /** The variant that sells it, if one does. */
  variant?: Data;
}

/**
 * A product's combinations of option values, one chip each, in one list
 * ordered by the options. A chip shows whether its combination is sold, made
 * on save, not sold, or deleted on save; clicking it makes the combination or
 * deletes it again. Everything here is the form's state, saved by the form's Save.
 *
 * The variant dialog lives elsewhere: this control asks for it with a
 * `combinations-open-variant` event for a variant, or `combinations-make-variant`
 * for a combination to make, with the element that asked as `opener`.
 *
 * @element foxy-internal-product-form-combinations-control
 */
export class InternalProductFormCombinationsControl extends InternalControl {
  static get styles(): CSSResultArray {
    return [
      ...super.styles,
      rowStyles,
      css`
        .pd-chips {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 0.375rem;
        }

        .pd-chip {
          display: inline-flex;
          align-items: center;
          gap: 0.375rem;
          box-sizing: border-box;
          max-width: 100%;
          min-height: 2rem;
          padding: 0 0.625rem;
          border: 1px dashed var(--lumo-contrast-30pct);
          border-radius: 999px;
          color: var(--lumo-secondary-text-color);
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

        .pd-chip button:focus-visible {
          outline: 2px solid var(--lumo-primary-color-50pct);
          outline-offset: 2px;
        }

        .pd-chip-label {
          overflow-wrap: anywhere;
        }

        .pd-chip-sold {
          border-style: solid;
          border-color: var(--lumo-primary-color-50pct);
          background: var(--lumo-base-color);
          color: var(--lumo-body-text-color);
          font-weight: 500;
        }

        .pd-chip-sold .pd-stock-count {
          color: var(--lumo-secondary-text-color);
          font-weight: 400;
        }

        .pd-chip-action .pd-inline-icon {
          margin-left: 0;
        }

        .pd-chip-action {
          color: var(--lumo-tertiary-text-color);
        }

        .pd-chip-action:hover:not(:disabled) {
          color: var(--lumo-primary-text-color);
        }

        .pd-check {
          flex-shrink: 0;
          box-sizing: border-box;
          width: 1rem;
          height: 1rem;
          padding: 0.125rem;
          border: 1px solid var(--lumo-contrast-40pct);
          border-radius: 50%;
          color: transparent;
        }

        .pd-check-on {
          border-color: var(--lumo-primary-color);
          background: var(--lumo-primary-color);
          color: var(--lumo-primary-contrast-color);
        }
      `,
    ];
  }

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
    const failed = [...(form?.failedCombinations ?? []), ...(form?.failedDeletions ?? [])];
    const carry = form?.pendingCombinations.some(pending => pending.carry) ?? false;
    const atLimit = left <= 0;

    // Without options there's nothing to combine yet.
    if (!options.length || !form) return html``;
    const canMake = this.__canMakeVariant(form, options);

    return html`
      <foxy-internal-summary-control
        infer=""
        data-testid="combinations-box"
        .label=${''}
        .helperText=${''}
      >
        <div class="grid gap-s" data-testid="combinations">
          <!-- Labelled inside the row, as SKU format is. -->
          <span class="text-m text-body leading-xs" data-testid="combinations-label">
            ${this.t('label')}
          </span>
          ${failed.length || carry || atLimit
            ? html`<div class="leading-s">
                ${failed.length
                  ? html`<p
                      class="text-s text-error"
                      role="alert"
                      data-testid="combinations-failed"
                    >
                      ${this.t('failed', { list: failed.join('; ') })}
                    </p>`
                  : ''}
                ${carry
                  ? html`<p class="text-s text-error" data-testid="combinations-carry-warning">
                      ${this.t('carry_warning')}
                    </p>`
                  : ''}
                ${atLimit
                  ? html`<p
                      class="text-s text-secondary"
                      role="status"
                      data-testid="combinations-limit"
                    >
                      ${this.t('limit')}
                    </p>`
                  : ''}
              </div>`
            : ''}
          <div class="pd-chips">
            ${chips.map(chip =>
              this.__renderChip(form, options, chip, locked, left, canMake(chip))
            )}
          </div>
        </div>
      </foxy-internal-summary-control>
    `;
  }

  private __renderChip(
    form: ProductForm | null,
    options: ProductOption[],
    chip: Chip,
    locked: boolean,
    left: number,
    canMake: boolean
  ) {
    // A chip names the whole combination; its row of the first option has no name of its own.
    const name = options.map(option => valueLabel(option, chip.values[option.name])).join(', ');
    const href = chip.variant?._links.self.href ?? '';
    const content = html`<span class="pd-chip-label">${name}</span>`;
    const on = chip.state === 'sold' || chip.state === 'new';
    // One to make on save looks sold already; one to delete looks not sold.
    const variant = chip.state === 'sold' ? chip.variant : undefined;
    const editable = !!variant || (chip.state === 'new' && canMake);

    // A click makes the combination, or deletes it again; both wait for Save.
    const toggle = () => {
      if (!form) return;
      if (chip.state === 'off') form.tickCombination(chip.values);
      else if (chip.state === 'new') form.untickCombination(chip.values);
      else if (chip.state === 'sold') form.markVariantForDeletion(href);
      else form.unmarkVariantForDeletion(href);
    };

    return html`
      <span class="pd-chip ${on ? 'pd-chip-sold' : ''}">
        <button
          type="button"
          class="pd-chip-main"
          data-testid="combination"
          data-key=${chip.key}
          data-state=${chip.state}
          aria-pressed=${on ? 'true' : 'false'}
          ?disabled=${locked || (chip.state === 'off' && left <= 0)}
          @click=${toggle}
        >
          ${this.__check(on)} ${content} ${variant ? this.__stockCount(variant) : ''}
        </button>
        ${editable
          ? html`
              <button
                type="button"
                class="pd-chip-action"
                data-testid="combination-edit"
                aria-haspopup="dialog"
                aria-label=${this.t('edit_label', { combination: name })}
                title=${this.t('edit_label', { combination: name })}
                ?disabled=${locked}
                @click=${(evt: Event) =>
                  variant
                    ? this.__send('combinations-open-variant', { href, opener: evt.currentTarget })
                    : this.__send('combinations-make-variant', {
                        values: chip.values,
                        opener: evt.currentTarget,
                      })}
              >
                ${inlineIcon('details', 'combination-edit-icon')}
              </button>
            `
          : ''}
      </span>
    `;
  }

  /** A round checkbox, ticked while the combination is sold or made on save. The chip is the control. */
  private __check(on: boolean) {
    return svg`<svg class="pd-check ${
      on ? 'pd-check-on' : ''
    }" data-testid="combination-check" data-checked=${
      on ? 'true' : 'false'
    } viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${
      INLINE_ICONS.done
    }></path></svg>`;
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

  /**
   * Whether a combination to make on save can be made now in the variant form instead: only on a
   * saved product, with values it has saved, since a variant takes only those.
   */
  private __canMakeVariant(form: ProductForm | null, options: ProductOption[]) {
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
        return !!savedOption?.values.some(v => v.value.toLowerCase() === value);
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

function labelOf(item: { label?: string; name?: string; value?: string }): string {
  return item.label || item.name || item.value || '';
}

function valueLabel(option: ProductOption, value: string): string {
  const found = option.values.find(v => v.value === value);
  return found ? labelOf(found) : value;
}
