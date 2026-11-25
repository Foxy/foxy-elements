import type { Data, ProductOption, ProductOptionValue } from '../../types';
import type { ProductForm } from '../../ProductForm';
import type { CSSResultArray, LitElement, PropertyDeclarations, TemplateResult } from 'lit-element';
import type { InternalColorPicker } from '../../../../internal/InternalColorPicker/InternalColorPicker';
import type { InternalProductFormDialog } from '../InternalProductFormDialog/InternalProductFormDialog';
import type { CatalogError } from '../../catalog';

import { InternalControl } from '../../../../internal/InternalControl/InternalControl';
import {
  ImageTooLargeError,
  LIMITS,
  defaultSkuCode,
  isImageUrl,
  validateOptions,
} from '../../catalog';
import { labelStyles, rowStyles } from '../styles';
import { css, html } from 'lit-element';
import {
  ACCEPTED_IMAGE_TYPES,
  amountSummary,
  disclosure,
  iconButton,
  inlineIcon,
  isShown,
  leftField,
  listActions,
  move,
  parseWeight,
  previewFallback,
  previewSrc,
  rowErrors,
  rowField,
  textField,
  urlField,
  withField,
} from '../fields';

const VALUE_COLUMNS = 'minmax(0, 1.3fr) minmax(0, 1.3fr) minmax(0, 0.9fr) 5.25rem';

/**
 * A product's options: the choices that make its variants, such as color and
 * size, each with its values in display order.
 *
 * @element foxy-internal-product-form-options-control
 */
export class InternalProductFormOptionsControl extends InternalControl {
  static get properties(): PropertyDeclarations {
    return {
      ...super.properties,
      layout: {},
      modifierNames: { attribute: false },
      savedOptions: { attribute: false },
      variants: { attribute: false },
      __amountsOpen: { attribute: false },
      __uploading: { attribute: false },
      __urlFor: { attribute: false },
      __urlError: { attribute: false },
      __uploadError: { attribute: false },
      __editing: { attribute: false },
      __shown: { attribute: false },
    };
  }

  static get styles(): CSSResultArray {
    return [
      ...super.styles,
      rowStyles,
      labelStyles,
      css`
        /* An option's row of the summary: a click anywhere in it opens its editor. */
        .pd-option {
          display: grid;
          gap: 0.375rem;
          cursor: pointer;
          transition: background-color 0.15s;
        }

        .pd-option:hover {
          background-color: var(--lumo-contrast-10pct);
        }

        .pd-option-open {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 0.75rem;
          width: 100%;
          margin: 0;
          padding: 0;
          border: 0;
          border-radius: var(--lumo-border-radius-s);
          background: transparent;
          color: inherit;
          font: inherit;
          text-align: left;
          cursor: pointer;
          outline: none;
        }

        .pd-option-open:focus-visible {
          box-shadow: 0 0 0 2px var(--lumo-primary-color-50pct);
        }
      `,
    ];
  }

  /** `'editor'` draws only the option editor's dialog, for another control to open. */
  layout: 'editor' | null = null;

  /** Names of the product's compiled modifiers, which an option can't share. */
  modifierNames: string[] = [];

  /** The options as saved, to tell which values an edit removes. */
  savedOptions: ProductOption[] = [];

  /** The product's active variants, to tell how many use each value. */
  variants: Data[] = [];

  /** What the merchant is done with, whose mistakes show: see `isShown`. */
  private __shown: string[] = [];

  /** The position of the option whose editor is open. */
  private __editing: number | null = null;

  /** Whether a value's price and weight fields are open, by the value's path. */
  private __amountsOpen: Record<string, boolean> = {};

  /** The path of the value whose image is uploading, and of the one whose upload failed. */
  private __uploading = '';

  private __uploadError = '';

  private __uploadTooLarge = false;

  /** The path of the value whose image is being given by URL, and why its URL was refused. */
  private __urlFor = '';

  private __urlError = '';

  /** What takes focus once a URL field opens or closes: a value's path and the control's test id. */
  private __focusNext: [string, string] | null = null;

  renderControl(): TemplateResult {
    const options = this.__options;
    const locked = this.disabled || this.readonly;
    const errors = validateOptions(options, this.modifierNames);
    const error = (path: string) => {
      const found = errors.find((e: CatalogError) => e.path === path);
      if (!found) return undefined;
      // A wrong value shows at once; a missing one only once the merchant is done with it.
      const missing = found.code.endsWith('_required');
      return missing && !isShown(path, this.__shown) ? undefined : this.t(found.code);
    };

    const note = error('options')
      ? html`<p class="text-s text-error" data-testid="options-error">${error('options')}</p>`
      : options.length >= LIMITS.options
      ? html`<p class="text-s text-secondary">${this.t('limit_reached')}</p>`
      : this.variants.length > 0
      ? html`<p class="text-s text-secondary" data-testid="options-locked">
          ${this.t('has_variants')}
        </p>`
      : '';
    const editing = this.__editing === null ? undefined : options[this.__editing];
    const editingIsNew = !!editing && !this.savedOptions.some(o => o.name === editing.name);

    const dialog = html`
      <foxy-internal-product-form-dialog
        infer=""
        data-testid="option-dialog"
        header=${editingIsNew ? 'new_option' : 'option_header'}
        alert
        wide
        closable
        .nucleon=${this.nucleon}
        .content=${() =>
          editing && this.__editing !== null
            ? html`
                <div class="grid gap-m" @focusout=${this.__handleFocusOut}>
                  ${this.__renderOptionEditor(
                    editing,
                    this.__editing,
                    options.length,
                    locked,
                    error,
                    this.__removedValues(editing)
                  )}
                </div>
              `
            : html``}
        @hide=${() => this.__closeEditor()}
      >
      </foxy-internal-product-form-dialog>
    `;
    if (this.layout === 'editor') {
      // Without the list, the note names each option with a mistake, and opens its editor.
      const mistakes = options
        .map((option, index) => {
          const found = errors.find(e => e.path.startsWith(`options.${index}.`));
          return { option, index, text: found && error(found.path) };
        })
        .filter(mistake => mistake.text);

      return html`
        ${error('options') || mistakes.length
          ? html`
              <div class="grid gap-xs text-s text-error" data-testid="options-error">
                ${error('options') ? html`<p>${error('options')}</p>` : ''}
                ${mistakes.map(({ option, index, text }) => {
                  const name = option.label || option.name || this.t('new_option');
                  return html`
                    <p data-testid="option-error">
                      ${locked
                        ? html`<span class="font-medium">${name}</span>`
                        : html`
                            <button
                              type="button"
                              class="font-medium underline"
                              data-testid="manage-option"
                              aria-haspopup="dialog"
                              @click=${(evt: Event) =>
                                this.openEditor(index, evt.currentTarget as HTMLElement)}
                            >
                              ${name}
                            </button>
                          `}
                      ${text}
                    </p>
                  `;
                })}
              </div>
            `
          : ''}
        ${this.__renderRemovedOptions(options, locked)} ${dialog}
      `;
    }

    return html`
      <div class="leading-s mb-s">
        <p class="font-medium text-body text-l" data-testid="options-title">${this.t('label')}</p>
        ${note}
      </div>

      <foxy-internal-summary-control infer="" data-testid="options" .label=${''} .helperText=${''}>
        ${options.map((option, index) => this.__renderOption(option, index, locked, error, errors))}
        ${this.__renderRemovedOptions(options, locked)}
        ${locked
          ? ''
          : html`
              <div class="flex flex-wrap items-center" style="gap: 0.75rem">
                <foxy-internal-button
                  theme="tertiary-inline"
                  class="text-m"
                  data-testid="add-option"
                  aria-haspopup="dialog"
                  ?disabled=${options.length >= LIMITS.options || this.variants.length > 0}
                  @click=${(evt: Event) => this.addOption(evt.currentTarget as HTMLElement)}
                >
                  ${this.t('add_option')} ${inlineIcon('add', 'add-option-icon')}
                </foxy-internal-button>
                <span class="text-s text-secondary" data-testid="options-used">
                  ${this.t('used', { count: options.length, limit: LIMITS.options })}
                </span>
              </div>
            `}
      </foxy-internal-summary-control>

      ${dialog}
    `;
  }

  /** Shows the mistakes of every option, as a save does. */
  reportValidity(): void {
    this.__shown = [''];
  }

  private readonly __handleFocusOut = (evt: Event) => {
    const path = leftField(evt);
    if (path && !isShown(path, this.__shown)) this.__shown = [...this.__shown, path];
  };

  /** How many active variants have this value for this option. */
  private __usedBy(option: string, value: string): number {
    const wanted = value.toLowerCase();
    return this.variants.filter(v => v.option_values?.[option]?.toLowerCase() === wanted).length;
  }

  /** A saved option the edit removes altogether, with the variants that go with it. */
  private __renderRemovedOptions(options: ProductOption[], locked: boolean) {
    const removed = this.savedOptions.filter(saved => !options.some(o => o.name === saved.name));
    return removed.map(option => {
      const used = this.variants.filter(v => v.option_values?.[option.name] !== undefined).length;
      return html`
        <div
          class="flex flex-wrap items-center bg-error-10 text-s"
          style="gap: 0.75rem"
          data-testid="removed-option"
        >
          <span class="flex-1" style="text-decoration: line-through">
            ${option.label || option.name}
          </span>
          <span class="text-error">
            ${used ? this.t('removed_used', { count: used }) : this.t('removed_unused')}
          </span>
          <button
            class="text-primary font-medium"
            type="button"
            data-testid="undo-option"
            ?disabled=${locked || options.length >= LIMITS.options}
            @click=${() => {
              const index = this.savedOptions.indexOf(option);
              const restored = [...options];
              restored.splice(Math.min(index, restored.length), 0, option);
              this.__setOptions(restored);
            }}
          >
            ${this.t('undo')}
          </button>
        </div>
      `;
    });
  }

  /** The saved values an edit removes from an option. */
  private __removedValues(option: ProductOption): ProductOptionValue[] {
    const values = option.values ?? [];
    const saved = this.savedOptions.find(o => o.name === option.name);
    return (saved?.values ?? []).filter(
      v => !values.some(kept => kept.value.toLowerCase() === v.value.toLowerCase())
    );
  }

  /** An option's row: its name and values. A click anywhere in it opens its editor. */
  private __renderOption(
    option: ProductOption,
    index: number,
    locked: boolean,
    error: (path: string) => string | undefined,
    errors: CatalogError[]
  ) {
    const path = `options.${index}`;
    const values = option.values ?? [];
    const removedValues = this.__removedValues(option);
    const mistake = errors.find(e => e.path.startsWith(`${path}.`));
    const shownMistake = mistake && error(mistake.path);
    const swatch = (value: ProductOptionValue) =>
      value.color && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value.color)
        ? html`<span
            class="inline-block rounded-full flex-shrink-0"
            style="width: 0.75rem; height: 0.75rem; box-shadow: inset 0 0 0 1px rgba(0,0,0,0.2); background: ${value.color}"
          ></span>`
        : '';
    const content = html`
      <span class="font-medium" style="min-width: 5.5rem" data-testid="option-title">
        ${option.label || option.name || this.t('new_option')}
      </span>
      <span class="flex flex-wrap flex-1" style="gap: 0.375rem; min-width: 12rem">
        ${values
          .filter(value => value.value)
          .map(
            value => html`
              <span
                class="inline-flex items-center rounded-s bg-contrast-10 text-s"
                style="gap: 0.375rem; height: 1.625rem; padding: 0 0.625rem"
                data-testid="value-chip"
              >
                ${swatch(value)}${value.label || value.value}
              </span>
            `
          )}
      </span>
    `;

    return html`
      <div
        class="${locked ? 'grid' : 'pd-option'}"
        style=${locked ? 'gap: 0.375rem' : ''}
        data-testid="option"
        @click=${(evt: Event) => {
          if (locked) return;
          const row = evt.currentTarget as HTMLElement;
          const opener = row.querySelector<HTMLElement>('[data-testid="manage-option"]');
          if (opener) this.openEditor(index, opener);
        }}
      >
        ${locked
          ? html`<div class="flex flex-wrap items-center" style="gap: 0.75rem">${content}</div>`
          : html`
              <button
                type="button"
                class="pd-option-open"
                data-testid="manage-option"
                aria-haspopup="dialog"
                aria-label=${this.t('manage_option', { option: option.label || option.name })}
              >
                ${content}
              </button>
            `}
        ${shownMistake
          ? html`<p class="text-s text-error" data-testid="option-error">${shownMistake}</p>`
          : ''}
        ${removedValues.length
          ? html`<p class="text-s text-error" data-testid="removed-values-note">
              ${this.t('removed_values', {
                count: removedValues.length,
                values: removedValues.map(v => v.label || v.value).join(', '),
              })}
            </p>`
          : ''}
      </div>
    `;
  }

  private __renderOptionEditor(
    option: ProductOption,
    index: number,
    count: number,
    locked: boolean,
    error: (path: string) => string | undefined,
    removedValues: ProductOptionValue[]
  ) {
    const path = `options.${index}`;
    const values = option.values ?? [];
    const saved = this.savedOptions.find(o => o.name === option.name);
    const setOption = (changed: ProductOption) =>
      this.__setOptions(this.__options.map((v, i) => (i === index ? changed : v)));
    const setValue = (valueIndex: number, changed: ProductOptionValue) =>
      setOption({ ...option, values: values.map((v, i) => (i === valueIndex ? changed : v)) });

    return html`
      <div class="grid gap-m border-t border-contrast-10 pt-m" data-testid="option-editor">
        <div
          class="grid gap-s"
          style="grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr))"
        >
          ${textField({
            label: this.t('name_label'),
            helperText: this.t('name_helper_text'),
            placeholder: 'color',
            value: option.name,
            error: error(`${path}.name`),
            path: `${path}.name`,
            locked,
            testid: 'option-name',
            onChange: name => setOption({ ...option, name }),
          })}
          ${textField({
            label: this.t('option_label_label'),
            helperText: this.t('option_label_helper_text'),
            placeholder: option.name || 'Color',
            value: option.label,
            error: error(`${path}.label`),
            path: `${path}.label`,
            locked,
            testid: 'option-label',
            onChange: label => setOption(withField(option, 'label', label)),
          })}
        </div>

        <div class="grid gap-s">
          <div>
            <h4 class="font-semibold">${this.t('values_label')}</h4>
            <p class="text-xs text-secondary">${this.t('values_helper_text')}</p>
          </div>
          ${error(`${path}.values`)
            ? html`<p class="text-s text-error">${error(`${path}.values`)}</p>`
            : ''}
          <div class="pd-values">
            <div class="pd-value-head" style="--pd-columns: ${VALUE_COLUMNS}" aria-hidden="true">
              <span>${this.t('value_label')}</span>
              <span>${this.t('value_display_label')}</span>
              <span>${this.t('sku_code_label')}</span>
            </div>
            ${values.map((value, valueIndex) =>
              this.__renderValue(value, `${path}.values.${valueIndex}`, locked, error, {
                usedBy: saved && value.value ? this.__usedBy(option.name, value.value) : null,
                index: valueIndex,
                length: values.length,
                onChange: changed => setValue(valueIndex, changed),
                onMove: (from, to) => setOption({ ...option, values: move(values, from, to) }),
                onRemove: () =>
                  setOption({ ...option, values: values.filter((_, i) => i !== valueIndex) }),
              })
            )}
          </div>
          ${removedValues.map(value => {
            const used = this.__usedBy(option.name, value.value);
            return html`
              <div
                class="flex flex-wrap items-center rounded p-s bg-error-10 text-s"
                style="gap: 0.75rem"
                data-testid="removed-value"
              >
                <span class="flex-1" style="text-decoration: line-through">
                  ${value.label || value.value}
                </span>
                <span class="text-error">
                  ${used ? this.t('removed_used', { count: used }) : this.t('removed_unused')}
                </span>
                <button
                  class="text-primary font-medium"
                  type="button"
                  data-testid="undo-value"
                  ?disabled=${locked || values.length >= LIMITS.values}
                  @click=${() => {
                    const at = saved?.values.indexOf(value) ?? values.length;
                    const restored = [...values];
                    restored.splice(Math.min(at, restored.length), 0, value);
                    setOption({ ...option, values: restored });
                  }}
                >
                  ${this.t('undo')}
                </button>
              </div>
            `;
          })}
          <div>
            <button
              class="text-s font-medium rounded-s bg-primary-10 text-primary"
              style="height: 2rem; padding: 0 0.625rem"
              type="button"
              data-testid="add-value"
              ?disabled=${locked || values.length >= LIMITS.values}
              @mousedown=${(evt: Event) => evt.preventDefault()}
              @click=${() => this.__addValue(index)}
            >
              ${this.t('add_value')}
            </button>
          </div>
        </div>

        <div class="flex justify-end border-t border-contrast-10 pt-s">
          ${listActions({
            index,
            length: count,
            locked,
            t: key => this.t(`${key}_option`),
            testid: 'option-actions',
            onMove: (from, to) => {
              // The editor moves with its option.
              this.__setOptions(move(this.__options, from, to));
              this.__editing = to;
            },
            onRemove: () => {
              this.__editing = null;
              this.__setOptions(this.__options.filter((_, i) => i !== index));
              this.__dialog?.hide();
            },
          })}
        </div>
      </div>
    `;
  }

  private __renderValue(
    value: ProductOptionValue,
    path: string,
    locked: boolean,
    error: (path: string) => string | undefined,
    list: {
      usedBy: number | null;
      index: number;
      length: number;
      onChange: (value: ProductOptionValue) => void;
      onMove: (from: number, to: number) => void;
      onRemove: () => void;
    }
  ) {
    const { onChange } = list;
    const form = this.nucleon as ProductForm | null;
    const canUpload = !!form?.data?._links['fx:create_upload_url'] && !locked;
    const name = value.label || value.value || this.t('new_value');
    const amountErrors = [error(`${path}.price_mod`), error(`${path}.weight_mod`)];
    const amountsOpen = this.__amountsOpen[path] ?? amountErrors.some(Boolean);
    const uploading = this.__uploading === path;
    const byUrl = this.__urlFor === path && !locked;

    return html`
      <div class="pd-value" data-testid="option-value" data-path=${path}>
        <div class="pd-value-main" style="--pd-columns: ${VALUE_COLUMNS}">
          ${rowField({
            label: this.t('value_label'),
            placeholder: 'Black',
            value: value.value,
            error: error(`${path}.value`),
            path: `${path}.value`,
            locked,
            testid: 'value-value',
            onChange: changed => onChange({ ...value, value: changed }),
          })}
          ${rowField({
            label: this.t('value_display_label'),
            placeholder: value.value,
            value: value.label,
            error: error(`${path}.label`),
            path: `${path}.label`,
            locked,
            testid: 'value-label',
            onChange: label => onChange(withField(value, 'label', label)),
          })}
          ${rowField({
            label: this.t('sku_code_label'),
            placeholder: value.value ? defaultSkuCode(value.value) : '',
            value: value.sku_code,
            error: error(`${path}.sku_code`),
            path: `${path}.sku_code`,
            locked,
            mono: true,
            testid: 'value-sku-code',
            onChange: code => onChange(withField(value, 'sku_code', code)),
          })}
          ${listActions({
            index: list.index,
            length: list.length,
            locked,
            icons: true,
            t: key => this.t(key),
            testid: 'value-actions',
            onMove: list.onMove,
            onRemove: list.onRemove,
          })}
        </div>
        ${rowErrors([
          [this.t('value_label'), error(`${path}.value`)],
          [this.t('value_display_label'), error(`${path}.label`)],
          [this.t('sku_code_label'), error(`${path}.sku_code`)],
          [this.t('color_label'), error(`${path}.color`)],
          [this.t('image_label'), error(`${path}.image`)],
        ])}

        <div class="pd-value-extra">
          <div
            class="pd-appearance"
            role="group"
            aria-label=${this.t('appearance_label', { value: name })}
            data-testid="value-appearance"
          >
            <span class="text-secondary">${this.t('appearance')}</span>
            <foxy-internal-color-picker
              infer="swatch-color"
              data-testid="value-color"
              .label=${this.t('color_label')}
              .value=${value.color ?? ''}
              @change=${(evt: Event) =>
                onChange(
                  withField(value, 'color', (evt.currentTarget as InternalColorPicker).value)
                )}
            >
            </foxy-internal-color-picker>

            ${value.image?.src
              ? html`<img
                  class="pd-swatch-image"
                  src=${previewSrc(value.image.src, form?.getThumbnailUrl)}
                  alt=""
                  @error=${previewFallback(value.image.src)}
                />`
              : ''}
            ${byUrl
              ? urlField({
                  label: this.t('image_url_label'),
                  addLabel: this.t('image_url_add'),
                  error: this.__urlError,
                  testid: 'value-image-url',
                  onAdd: src => {
                    if (!isImageUrl(src)) {
                      this.__urlError = this.t('image_url_invalid');
                      return;
                    }
                    onChange({ ...value, image: { ...value.image, src } });
                    this.__toggleUrl(path, false);
                  },
                  onCancel: () => this.__toggleUrl(path, false),
                })
              : html`<label
                  class="pd-file"
                  data-testid="value-image-upload"
                  aria-disabled=${canUpload ? 'false' : 'true'}
                  title=${canUpload || locked ? '' : this.t('image_save_first')}
                >
                  ${uploading
                    ? this.t('image_uploading')
                    : this.t(value.image?.src ? 'image_replace' : 'image_upload')}
                  <input
                    class="sr-only"
                    type="file"
                    accept=${ACCEPTED_IMAGE_TYPES}
                    aria-label=${this.t('image_label')}
                    ?disabled=${!canUpload || uploading}
                    @change=${(evt: Event) => this.__uploadImage(evt, path)}
                  />
                </label>`}
            ${iconButton({
              icon: 'link',
              label: this.t('image_by_url'),
              testid: 'value-image-by-url',
              disabled: locked,
              pressed: byUrl,
              onClick: () => this.__toggleUrl(path, !byUrl),
            })}
            ${value.image?.src
              ? html`
                  ${iconButton({
                    icon: 'remove',
                    label: this.t('image_remove'),
                    testid: 'value-image-remove',
                    disabled: locked,
                    danger: true,
                    onClick: () => onChange(withField(value, 'image', undefined)),
                  })}
                  <span style="flex: 1 1 8rem; max-width: 16rem">
                    ${rowField({
                      label: this.t('image_alt_label'),
                      placeholder: this.t('image_alt_label'),
                      value: value.image.alt,
                      locked,
                      testid: 'value-image-alt',
                      onChange: alt =>
                        value.image &&
                        onChange({ ...value, image: withField(value.image, 'alt', alt) }),
                    })}
                  </span>
                `
              : ''}
          </div>

          ${list.usedBy === null
            ? ''
            : html`<span class="text-secondary" data-testid="value-used-by">
                ${list.usedBy ? this.t('used_by', { count: list.usedBy }) : this.t('used_by_none')}
              </span>`}
          ${disclosure({
            open: amountsOpen,
            summary: amountSummary(value, (key, options) => this.t(key, options)),
            label: this.t('amounts_none'),
            testid: 'value-amounts',
            onToggle: () => (this.__amountsOpen = { ...this.__amountsOpen, [path]: !amountsOpen }),
          })}
        </div>
        ${this.__uploadError === path
          ? html`<p class="text-xs text-error" role="alert" data-testid="value-image-error">
              ${this.t(this.__uploadTooLarge ? 'image_error_too_large' : 'image_error_upload')}
            </p>`
          : ''}
        ${amountsOpen
          ? html`
              <div class="pd-amounts" data-testid="value-amount-fields">
                ${rowField({
                  label: this.t('price_mod_label'),
                  helperText: this.t('price_mod_helper_text'),
                  placeholder: '0.00',
                  value: value.price_mod,
                  error: amountErrors[0],
                  path: `${path}.price_mod`,
                  locked,
                  visibleLabel: true,
                  testid: 'value-price-mod',
                  onChange: amount => onChange(withField(value, 'price_mod', amount)),
                })}
                ${rowField({
                  label: this.t('weight_mod_label'),
                  helperText: this.t('weight_mod_helper_text'),
                  placeholder: '0',
                  value: value.weight_mod,
                  error: amountErrors[1],
                  path: `${path}.weight_mod`,
                  locked,
                  visibleLabel: true,
                  testid: 'value-weight-mod',
                  onChange: weight => onChange(withField(value, 'weight_mod', parseWeight(weight))),
                })}
              </div>
            `
          : ''}
      </div>
    `;
  }

  updated(changes: Map<keyof this, unknown>): void {
    super.updated(changes);
    // Once nothing is wrong, a field added later starts out unmarked again.
    if (this.__shown.length && !validateOptions(this.__options, this.modifierNames).length) {
      this.__shown = [];
    }
    if (!this.__focusNext) return;
    const [path, testid] = this.__focusNext;
    this.__focusNext = null;
    this.__editorRoot
      .querySelector<HTMLElement>(`[data-path="${path}"] [data-testid="${testid}"]`)
      ?.focus();
  }

  private __toggleUrl(path: string, open: boolean) {
    this.__urlFor = open ? path : '';
    this.__urlError = '';
    this.__focusNext = [path, open ? 'value-image-url-input' : 'value-image-by-url'];
  }

  /** Uploads the picked file as the image of the value at `path`, as product images upload. */
  private async __uploadImage(evt: Event, path: string) {
    const input = evt.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    const form = this.nucleon as ProductForm | null;
    input.value = '';
    if (!form || !file) return;

    const [, optionIndex, , valueIndex] = path.split('.').map(Number);
    const before = this.__options[optionIndex]?.values[valueIndex];
    this.__uploadError = '';
    this.__uploading = path;

    try {
      const src = await form.uploadImage(file);
      // The list may have changed while the file was on its way.
      const options = this.__options;
      const value = options[optionIndex]?.values[valueIndex];
      if (!value || value.value !== before?.value) return;
      const values = [...options[optionIndex].values];
      values[valueIndex] = { ...value, image: { ...value.image, src } };
      this.__setOptions(options.map((o, i) => (i === optionIndex ? { ...o, values } : o)));
    } catch (err) {
      this.__uploadTooLarge = err instanceof ImageTooLargeError;
      this.__uploadError = path;
    } finally {
      this.__uploading = '';
    }
  }

  /**
   * Saves what is being typed. A field saves when focus leaves it, and that can
   * move the button being pressed from under the pointer, so the buttons that
   * add to the list keep focus where it is and save the field themselves.
   */
  private __commitField() {
    const root = this.__editorRoot as ShadowRoot;
    const field = root.querySelector<HTMLElement>('vaadin-text-field[focused]');
    (field ?? (root.activeElement as HTMLElement | null))?.blur();
  }

  private async __addValue(index: number) {
    this.__commitField();
    this.__setOptions(
      this.__options.map((option, i) =>
        i === index ? { ...option, values: [...(option.values ?? []), { value: '' }] } : option
      )
    );

    await (this.nucleon as LitElement | null)?.updateComplete;
    await this.updateComplete;
    await this.__dialog?.updateComplete;
    const fields = this.__editorRoot.querySelectorAll<HTMLElement>('[data-testid="value-value"]');
    fields[fields.length - 1]?.focus();
  }

  private get __dialog(): InternalProductFormDialog | null {
    return this.renderRoot.querySelector('[data-testid="option-dialog"]');
  }

  /** Where the editor draws: the dialog's window, outside this control. */
  private get __editorRoot(): ShadowRoot {
    return (this.__dialog?.renderRoot ?? this.renderRoot) as ShadowRoot;
  }

  /**
   * Opens the editor of the option at `index`. Focus returns to `opener` when
   * it closes. With `focusNewValue`, the option gains an empty value that takes focus.
   */
  async openEditor(index: number, opener: HTMLElement, focusNewValue = false): Promise<void> {
    this.__commitField();
    this.__editing = index;
    await this.__dialog?.show(opener);
    if (focusNewValue) await this.__addValue(index);
  }

  /** Adds an empty option and opens its editor. */
  async addOption(opener: HTMLElement): Promise<void> {
    this.__commitField();
    const index = this.__options.length;
    this.__setOptions([...this.__options, { name: '', values: [{ value: '' }] }]);
    await (this.nucleon as LitElement | null)?.updateComplete;
    await this.updateComplete;
    await this.openEditor(index, opener);
  }

  /**
   * Closing the editor shows what is wrong with its option in the list. A new
   * option left as it was added goes away.
   */
  private __closeEditor() {
    const index = this.__editing;
    this.__editing = null;
    if (index === null) return;
    const option = this.__options[index];
    if (!option) return;
    const saved = this.savedOptions.some(o => o.name === option.name);
    const untouched = !option.name && !option.label && option.values.every(v => !v.value);
    if (!saved && untouched) {
      this.__setOptions(this.__options.filter((_, i) => i !== index));
    } else {
      this.__shown = [...this.__shown, `options.${index}`];
    }
  }

  private get __options(): ProductOption[] {
    const form = this.nucleon as ProductForm | null;
    return form?.form.definition?.options ?? [];
  }

  private __setOptions(options: ProductOption[]) {
    const form = this.nucleon as ProductForm | null;
    if (!form) return;
    const definition = { ...form.form.definition };
    if (options.length) definition.options = options;
    else delete definition.options;
    form.edit({ definition });
  }
}
