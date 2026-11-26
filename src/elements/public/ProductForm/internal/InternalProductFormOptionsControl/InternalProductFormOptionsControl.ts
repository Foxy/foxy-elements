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
  defaultSkuPattern,
  isImageUrl,
  nameFromLabel,
  skuPatternError,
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
      modifierNames: { attribute: false },
      savedOptions: { attribute: false },
      variants: { attribute: false },
      __amountsOpen: { attribute: false },
      __uploading: { attribute: false },
      __urlFor: { attribute: false },
      __urlError: { attribute: false },
      __uploadError: { attribute: false },
      __editing: { attribute: false },
      __draft: { attribute: false },
      __shown: { attribute: false },
    };
  }

  static get styles(): CSSResultArray {
    return [
      ...super.styles,
      rowStyles,
      labelStyles,
      css`
        .pd-option-chips {
          display: flex;
          flex-wrap: wrap;
          justify-content: flex-end;
          align-items: center;
          gap: 0.375rem;
          margin-left: auto;
        }

        .pd-option-chip {
          display: inline-flex;
          align-items: center;
          gap: 0.25rem;
          box-sizing: border-box;
          min-height: 2rem;
          padding: 0 0.375rem 0 0.75rem;
          border: 1.5px solid var(--lumo-contrast-30pct);
          border-radius: 999px;
          background: var(--lumo-base-color);
          color: var(--lumo-body-text-color);
        }

        .pd-option-chip-invalid {
          border-color: var(--lumo-error-color);
          color: var(--lumo-error-text-color);
        }

        .pd-option-chip button {
          display: inline-flex;
          align-items: center;
          padding: 0;
          border: 0;
          border-radius: 999px;
          background: transparent;
          color: inherit;
          font: inherit;
          cursor: pointer;
        }

        .pd-option-chip button:focus-visible {
          outline: 2px solid var(--lumo-primary-color-50pct);
          outline-offset: 2px;
        }

        .pd-option-chip button:disabled {
          cursor: default;
          opacity: 0.5;
        }

        .pd-option-chip-remove {
          color: var(--lumo-tertiary-text-color) !important;
        }

        .pd-option-chip-remove:hover:not(:disabled) {
          color: var(--lumo-error-text-color) !important;
        }

        .pd-option-chip-remove .pd-inline-icon {
          margin-left: 0;
        }

        .pd-option-chip-add {
          padding: 0 0.75rem;
          border-style: dashed;
          color: var(--lumo-primary-text-color);
          font-weight: 500;
          cursor: pointer;
        }

        .pd-option-chip-add:disabled {
          color: var(--lumo-disabled-text-color);
          cursor: default;
        }
      `,
    ];
  }

  /** Names of the product's compiled modifiers, which an option can't share. */
  modifierNames: string[] = [];

  /** The options as saved, to tell which values an edit removes. */
  savedOptions: ProductOption[] = [];

  /** The product's active variants, to tell how many use each value. */
  variants: Data[] = [];

  /** What the merchant is done with, whose mistakes show: see `isShown`. */
  private __shown: string[] = [];

  /** The position of the option the dialog edits. */
  private __editing: number | null = null;

  /**
   * The options as the dialog edits them, apart from the form's until Save or Create, with
   * the edited one at `__editing`. Null while the dialog is closed.
   */
  private __draft: ProductOption[] | null = null;

  /** The position in the form's options of the option the dialog edits; null for a new one. */
  private __origin: number | null = null;

  /** Counts the dialog's openings, so an upload that lands after it closed goes nowhere. */
  private __session = 0;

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
    const error = this.__errorOf(errors);
    const draft = this.__draft;
    const draftError = this.__errorOf(
      draft ? validateOptions(withNames(draft), this.modifierNames) : []
    );
    const creating = this.__origin === null;

    const shownMistake = errors.some(e => !!error(e.path));

    // One option per dialog, edited apart from the form until Save or Create.
    const dialog = html`
      <foxy-internal-product-form-dialog
        infer=""
        data-testid="option-dialog"
        header=${creating ? 'new_option' : 'option_header'}
        save-key=${creating ? 'create' : 'save'}
        alert
        wide
        closable
        editable
        .nucleon=${this.nucleon}
        .beforeSave=${() => this.__canSave()}
        .content=${() => {
          const index = this.__editing;
          const option = index === null ? undefined : draft?.[index];
          if (index === null || !draft || !option) return html``;
          return html`
            <div class="grid gap-m" @focusout=${this.__handleFocusOut}>
              ${this.__renderOptionEditor(
                option,
                index,
                draft.length,
                locked,
                draftError,
                this.__removedValues(option)
              )}
            </div>
          `;
        }}
        @hide=${(evt: CustomEvent<{ cancelled: boolean }>) =>
          this.__handleHide(evt.detail.cancelled)}
      >
      </foxy-internal-product-form-dialog>
    `;

    // Named options make the SKU pattern; one still unnamed isn't part of it yet.
    const named = options.filter(option => option.name);
    const form = this.nucleon as ProductForm | null;
    const skuError =
      form?.skuPattern && named.length ? skuPatternError(form.skuPattern, named) : null;
    const names = options.map(option => option.label || option.name || this.t('new_option'));

    // One box of rows: the options, then the SKU pattern of the variants a save makes.
    return html`
      <foxy-internal-summary-control
        infer=""
        data-testid="options-box"
        .label=${''}
        .helperText=${''}
      >
        <div>
          ${options.length
            ? html`
                <div class="flex items-center gap-m" data-testid="options-row">
                  <span class="flex-shrink-0 leading-xs">
                    <span class="block">${this.t('label')}</span>
                    <span class="block text-xs text-secondary" data-testid="options-helper">
                      ${this.t('row_helper_text', { limit: LIMITS.options })}
                    </span>
                  </span>
                  <div class="pd-option-chips">
                    ${options.map((option, index) => {
                      const mistake = errors.find(e => e.path.startsWith(`options.${index}.`));
                      const shown = mistake ? error(mistake.path) : undefined;
                      return this.__renderOptionChip(names[index], index, locked, shown);
                    })}
                    ${locked
                      ? ''
                      : html`
                          <button
                            type="button"
                            class="pd-option-chip pd-option-chip-add"
                            data-testid="add-option-chip"
                            aria-haspopup="dialog"
                            title=${options.length >= LIMITS.options ? this.t('limit_reached') : ''}
                            ?disabled=${options.length >= LIMITS.options}
                            @click=${(evt: Event) =>
                              this.addOption(evt.currentTarget as HTMLElement)}
                          >
                            ${this.t('add_short')} ${inlineIcon('add', 'add-option-chip-icon')}
                          </button>
                        `}
                  </div>
                </div>
              `
            : html`
                <button
                  type="button"
                  class="pd-row-button"
                  data-testid="add-options"
                  aria-haspopup="dialog"
                  ?disabled=${locked}
                  @click=${(evt: Event) => this.addOption(evt.currentTarget as HTMLElement)}
                >
                  <span class="text-primary font-medium">
                    ${this.t('add_options')} ${inlineIcon('add', 'add-options-icon')}
                  </span>
                </button>
              `}
          ${error('options')
            ? html`<p class="text-xs text-error" role="alert" data-testid="options-error">
                ${error('options')}
              </p>`
            : shownMistake
            ? html`<p class="text-xs text-error" role="alert" data-testid="options-need-fixing">
                ${this.t('need_fixing')}
              </p>`
            : ''}
        </div>
        ${named.length && form
          ? html`
              <div>
                <foxy-internal-text-control
                  layout="summary-item"
                  infer="sku_pattern"
                  data-testid="sku-pattern"
                  placeholder=${defaultSkuPattern(named)}
                  .helperText=${''}
                  .getValue=${() => form.skuPattern}
                  .setValue=${(value: string) => {
                    form.skuPattern = value;
                    this.requestUpdate();
                  }}
                >
                </foxy-internal-text-control>
                ${skuError
                  ? html`<p class="text-xs text-error" data-testid="sku-pattern-error">
                      ${this.t(skuError)}
                    </p>`
                  : ''}
              </div>
            `
          : ''}
      </foxy-internal-summary-control>

      ${dialog}
    `;
  }

  /** An option as a chip: a click opens its editor, its × removes it. Red with a mistake shown. */
  private __renderOptionChip(name: string, index: number, locked: boolean, mistake?: string) {
    return html`
      <span
        class="pd-option-chip ${mistake ? 'pd-option-chip-invalid' : ''}"
        data-testid="option-chip"
        title=${mistake ?? ''}
      >
        <button
          type="button"
          data-testid="option-chip-open"
          aria-haspopup="dialog"
          aria-invalid=${mistake ? 'true' : 'false'}
          ?disabled=${locked}
          @click=${(evt: Event) => this.openEditor(index, evt.currentTarget as HTMLElement)}
        >
          ${name}
        </button>
        <button
          type="button"
          class="pd-option-chip-remove"
          data-testid="option-chip-remove"
          aria-label=${this.t('remove_named', { option: name })}
          title=${this.t('remove_named', { option: name })}
          ?disabled=${locked}
          @click=${() => this.__setOptions(this.__options.filter((_, i) => i !== index))}
        >
          ${inlineIcon('remove', 'option-chip-remove-icon')}
        </button>
      </span>
    `;
  }

  /** Shows the mistakes of every option, as a save does. */
  reportValidity(): void {
    this.__shown = [''];
  }

  private readonly __handleFocusOut = (evt: Event) => {
    const path = leftField(evt);
    if (!path) return;
    // Leaving the display name is done with the parameter name made from it, too.
    const paths = path.endsWith('.label') ? [path, path.replace(/\.label$/, '.name')] : [path];
    const added = paths.filter(p => !isShown(p, this.__shown));
    if (added.length) this.__shown = [...this.__shown, ...added];
  };

  /** How many active variants have this value for this option. */
  private __usedBy(option: string, value: string): number {
    const wanted = value.toLowerCase();
    return this.variants.filter(v => v.option_values?.[option]?.toLowerCase() === wanted).length;
  }

  /** The saved values an edit removes from an option. */
  private __removedValues(option: ProductOption): ProductOptionValue[] {
    const values = option.values ?? [];
    const saved = this.savedOptions.find(o => o.name === option.name);
    return (saved?.values ?? []).filter(
      v => !values.some(kept => kept.value.toLowerCase() === v.value.toLowerCase())
    );
  }

  /**
   * A text row of a summary list, as the form's own fields are. Its mistake shows under it,
   * since the option it edits is the dialog's copy and not yet the form's.
   */
  private __renderSummaryText(params: {
    label: string;
    placeholder: string;
    value: string | undefined;
    error: string | undefined;
    path: string;
    locked: boolean;
    testid: string;
    onChange: (value: string) => void;
  }) {
    return html`
      <div data-field=${params.path} data-invalid=${params.error ? 'true' : 'false'}>
        <foxy-internal-text-control
          layout="summary-item"
          infer=""
          data-testid=${params.testid}
          .label=${params.label}
          .helperText=${''}
          .placeholder=${params.placeholder}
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

  /** Enter in a text row presses Save or Create, rather than submitting the product form. */
  private readonly __handleFieldKeyDown = (evt: KeyboardEvent) => {
    if (evt.key !== 'Enter') return;
    evt.stopPropagation();
    evt.preventDefault();
    void this.__dialog?.save();
  };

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
      this.__setDraft(this.__working.map((v, i) => (i === index ? changed : v)));
    const setValue = (valueIndex: number, changed: ProductOptionValue) =>
      setOption({ ...option, values: values.map((v, i) => (i === valueIndex ? changed : v)) });

    return html`
      <div class="grid gap-m" data-testid="option-editor">
        <foxy-internal-summary-control
          infer=""
          data-testid="option-fields"
          .label=${''}
          .helperText=${''}
          @keydown=${{ handleEvent: this.__handleFieldKeyDown, capture: true }}
        >
          ${this.__renderSummaryText({
            label: this.t('option_label_label'),
            placeholder: 'Color',
            value: option.label,
            // While the parameter name comes from this one, what's wrong with it shows here.
            error: error(`${path}.label`) ?? (option.name ? undefined : error(`${path}.name`)),
            path: `${path}.label`,
            locked,
            testid: 'option-label',
            onChange: label => setOption(withField(option, 'label', label)),
          })}
          ${this.__renderSummaryText({
            label: this.t('name_label'),
            placeholder: nameFromLabel(option.label ?? '') || 'color',
            value: option.name,
            error: option.name ? error(`${path}.name`) : undefined,
            path: `${path}.name`,
            locked,
            testid: 'option-name',
            onChange: name => setOption({ ...option, name }),
          })}
        </foxy-internal-summary-control>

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
              // The editor moves with its option; the move waits for Save like the rest.
              this.__setDraft(move(this.__working, from, to));
              this.__editing = to;
            },
            onRemove: () => {
              // Removing doesn't wait for Save, and leaves the dialog nothing to show.
              const origin = this.__origin;
              this.__draft = null;
              this.__editing = null;
              if (origin !== null) this.__setOptions(this.__options.filter((_, i) => i !== origin));
              void this.__dialog?.hide(true);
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
    if (
      this.__shown.length &&
      !validateOptions(withNames(this.__working), this.modifierNames).length
    ) {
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
    const session = this.__session;
    const before = this.__working[optionIndex]?.values[valueIndex];
    this.__uploadError = '';
    this.__uploading = path;

    try {
      const src = await form.uploadImage(file);
      // The dialog may have closed, or the list changed, while the file was on its way.
      if (session !== this.__session) return;
      const options = this.__working;
      const value = options[optionIndex]?.values[valueIndex];
      if (!value || value.value !== before?.value) return;
      const values = [...options[optionIndex].values];
      values[valueIndex] = { ...value, image: { ...value.image, src } };
      this.__setDraft(options.map((o, i) => (i === optionIndex ? { ...o, values } : o)));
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
    this.__setDraft(
      this.__working.map((option, i) =>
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

  /** Opens the dialog, unless it's open. Focus returns to `opener` when it closes. */
  private async __show(opener?: HTMLElement) {
    const dialog = this.__dialog;
    if (dialog && !dialog.open) await dialog.show(opener);
  }

  /**
   * Opens the dialog on the option at `index`, whose edits wait for Save. Focus returns to
   * `opener` when it closes. With `focusNewValue`, the option gains an empty value that takes focus.
   */
  async openEditor(index: number, opener?: HTMLElement, focusNewValue = false): Promise<void> {
    this.__start([...this.__options], index, index);
    await this.__show(opener);
    if (focusNewValue) await this.__addValue(index);
  }

  /** Opens the dialog on a new, empty option, which Create adds. */
  async addOption(opener?: HTMLElement): Promise<void> {
    const draft = [...this.__options, { name: '', values: [{ value: '' }] }];
    this.__start(draft, draft.length - 1, null);
    await this.__show(opener);
  }

  private __start(draft: ProductOption[], editing: number, origin: number | null) {
    this.__commitField();
    this.__session++;
    this.__draft = draft;
    this.__editing = editing;
    this.__origin = origin;
  }

  /** Save and Create wait while the edited option has a mistake, and show all of them. */
  private __canSave(): boolean {
    this.__commitField();
    const editing = this.__editing;
    const wrong = validateOptions(withNames(this.__working), this.modifierNames).some(
      e => e.path === 'options' || e.path.startsWith(`options.${editing}.`)
    );
    if (wrong) this.__shown = [''];
    return !wrong;
  }

  /**
   * Save or Create puts the dialog's options in the form; anything else that closes the
   * dialog drops them. A new option left as it was added isn't created.
   */
  private __handleHide(cancelled: boolean) {
    const draft = this.__draft;
    const editing = this.__editing;
    this.__draft = null;
    this.__editing = null;
    this.__session++;
    if (cancelled || !draft || editing === null) return;
    const typed = draft[editing];
    // Text rows keep spaces as typed; the saved name and label don't.
    const option = typed && {
      ...typed,
      name: typed.name.trim(),
      ...(typed.label === undefined ? {} : { label: typed.label.trim() }),
    };
    if (option) draft[editing] = withNames([option])[0];
    const untouched =
      this.__origin === null &&
      !!option &&
      !option.name &&
      !option.label &&
      option.values.every(v => !v.value);
    this.__setOptions(untouched ? draft.filter((_, i) => i !== editing) : draft);
  }

  /** The options the editor works on: the dialog's while it's open, else the form's. */
  private get __working(): ProductOption[] {
    return this.__draft ?? this.__options;
  }

  private __setDraft(options: ProductOption[]) {
    if (this.__draft) this.__draft = options;
    else this.__setOptions(options);
  }

  /** What is wrong at a path, as the merchant should see it now. */
  private __errorOf(errors: CatalogError[]) {
    return (path: string): string | undefined => {
      const found = errors.find(e => e.path === path);
      if (!found) return undefined;
      // A wrong value shows at once; a missing one only once the merchant is done with it.
      const missing = found.code.endsWith('_required');
      return missing && !isShown(path, this.__shown) ? undefined : this.t(found.code);
    };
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

/** Options with no parameter name of their own take one made from their display name. */
function withNames(options: ProductOption[]): ProductOption[] {
  return options.map(option =>
    option.name ? option : { ...option, name: nameFromLabel(option.label ?? '') }
  );
}
