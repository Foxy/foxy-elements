import type { Data, ProductOption, ProductOptionValue } from '../../types';
import type { ProductForm } from '../../ProductForm';
import type { CSSResultArray, LitElement, PropertyDeclarations, TemplateResult } from 'lit-element';
import type { InternalProductFormDialog } from '../InternalProductFormDialog/InternalProductFormDialog';
import type { CatalogError } from '../../catalog';

import { InternalControl } from '../../../../internal/InternalControl/InternalControl';
import {
  LIMITS,
  defaultSkuCode,
  defaultSkuPattern,
  nameFromLabel,
  skuPatternError,
  validateOptions,
} from '../../catalog';
import { labelStyles, rowStyles } from '../styles';
import { css, html } from 'lit-element';
import { repeat } from 'lit-html/directives/repeat';
import {
  amountSummary,
  icon,
  inlineIcon,
  isShown,
  leftField,
  move,
  parseWeight,
  previewFallback,
  previewSrc,
  withField,
} from '../fields';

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
      __editing: { attribute: false },
      __draft: { attribute: false },
      __valueDraft: { attribute: false },
      __chipFrom: { attribute: false },
      __valuesReordering: { attribute: false },
      __valueFrom: { attribute: false },
      __valueOver: { attribute: false },
      __chipOver: { attribute: false },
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

        .pd-option-chip[draggable='true'] {
          cursor: grab;
        }

        /* As with images: while a chip is dragged, the chips between it and where it would
           land slide out of the way. Only then: a drop changes the order and drops the
           transforms in one render, which must not animate. */
        .pd-option-chip-sorting {
          position: relative;
          transition: transform 0.15s ease;
        }

        .pd-option-chip-dragging {
          z-index: 1;
          opacity: 0.4;
        }

        @media (prefers-reduced-motion: reduce) {
          .pd-option-chip-sorting {
            transition: none;
          }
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

  /** The position of the option chip being dragged, and of the chip it's over. */
  private __chipFrom: number | null = null;

  private __chipOver: number | null = null;

  private __chipRects: DOMRect[] = [];

  /** Whether the option dialog's values are being reordered, as images are. */
  private __valuesReordering = false;

  /** The position of the value row being dragged, and of where it would land. */
  private __valueFrom: number | null = null;

  private __valueOver: number | null = null;

  /** The value the value dialog edits, apart from the option until Save or Create. */
  private __valueDraft: ProductOptionValue | null = null;

  /** The position of that value in the option's values; null for a new one. */
  private __valueIndex: number | null = null;

  /** Counts the value dialog's openings, as `__session` does the option dialog's. */
  private __valueSession = 0;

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

      <foxy-internal-product-form-dialog
        infer=""
        data-testid="value-dialog"
        header=${this.__valueIndex === null ? 'new_value' : 'value_header'}
        save-key=${this.__valueIndex === null ? 'create' : 'save'}
        alert
        closable
        editable
        .nucleon=${this.nucleon}
        .beforeSave=${() => this.__canSaveValue()}
        .content=${() => this.__renderValueDialog(locked)}
        @hide=${(evt: CustomEvent<{ cancelled: boolean }>) =>
          this.__handleValueHide(evt.detail.cancelled)}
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
                  <div
                    class="pd-option-chips"
                    data-testid="option-chips"
                    @dragover=${(evt: DragEvent) => {
                      if (this.__chipFrom === null) return;
                      evt.preventDefault();
                      if (evt.dataTransfer) evt.dataTransfer.dropEffect = 'move';
                      this.__chipOver = this.__chipSlotAt(evt.clientX);
                    }}
                    @drop=${(evt: DragEvent) => {
                      if (this.__chipFrom === null) return;
                      evt.preventDefault();
                      const from = this.__chipFrom;
                      const to = this.__chipSlotAt(evt.clientX);
                      this.__endChipDrag();
                      void this.__moveOption(from, to);
                    }}
                  >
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
    const count = this.__options.length;
    const canMove = !locked && count > 1;
    const sorting = this.__chipFrom !== null;
    const shift = this.__chipShiftOf(index);
    const classes = [
      'pd-option-chip',
      mistake ? 'pd-option-chip-invalid' : '',
      sorting ? 'pd-option-chip-sorting' : '',
      this.__chipFrom === index ? 'pd-option-chip-dragging' : '',
    ];
    return html`
      <span
        class=${classes.filter(Boolean).join(' ')}
        style=${shift ? `transform: translateX(${shift}px)` : ''}
        data-testid="option-chip"
        data-index=${index}
        title=${mistake ?? (canMove ? this.t('reorder_hint') : '')}
        draggable=${canMove ? 'true' : 'false'}
        @dragstart=${(evt: DragEvent) => {
          if (!canMove) return evt.preventDefault();
          const chip = evt.currentTarget as HTMLElement;
          if (evt.dataTransfer) {
            // Firefox starts a drag only when it carries data.
            evt.dataTransfer.setData('text/plain', name);
            evt.dataTransfer.effectAllowed = 'move';
            evt.dataTransfer.setDragImage(chip, 16, 16);
          }
          // Where every chip sits before any slides, for where the dragged one would land.
          this.__chipRects = Array.from(
            this.renderRoot.querySelectorAll<HTMLElement>('[data-testid="option-chip"]'),
            node => node.getBoundingClientRect()
          );
          this.__chipFrom = index;
          this.__chipOver = index;
        }}
        @dragend=${this.__endChipDrag}
      >
        <button
          type="button"
          data-testid="option-chip-open"
          aria-haspopup="dialog"
          aria-invalid=${mistake ? 'true' : 'false'}
          aria-keyshortcuts=${canMove ? 'Alt+ArrowLeft Alt+ArrowRight' : ''}
          ?disabled=${locked}
          @click=${(evt: Event) => this.openEditor(index, evt.currentTarget as HTMLElement)}
          @keydown=${(evt: KeyboardEvent) => {
            const step = evt.key === 'ArrowLeft' ? -1 : evt.key === 'ArrowRight' ? 1 : 0;
            if (!step || !evt.altKey || !canMove) return;
            evt.preventDefault();
            void this.__moveOption(index, index + step, true);
          }}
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

  private readonly __endChipDrag = () => {
    this.__chipFrom = null;
    this.__chipOver = null;
    this.__chipRects = [];
  };

  /**
   * The position a chip dropped at `clientX` would take: past how many of the other chips'
   * middles it is, as they sat before sliding, so a chip sliding under the pointer doesn't
   * change the answer.
   */
  // ponytail: one line of chips (3 options at most); wrapped chips would need rows too.
  private __chipSlotAt(clientX: number): number {
    const from = this.__chipFrom;
    return this.__chipRects.filter((rect, i) => i !== from && clientX > rect.left + rect.width / 2)
      .length;
  }

  /** How far a chip slides while another is dragged: to its place in the order a drop would make. */
  private __chipShiftOf(index: number): number {
    const from = this.__chipFrom;
    const over = this.__chipOver;
    const rects = this.__chipRects;
    if (from === null || over === null || from === over || !rects[index]) return 0;
    const gap = rects.length > 1 ? rects[1].left - rects[0].right : 0;
    let left = rects[0].left;
    for (const i of move(
      rects.map((_, k) => k),
      from,
      over
    )) {
      if (i === index) return left - rects[i].left;
      left += rects[i].width + gap;
    }
    return 0;
  }

  /**
   * Moves an option from one place to another, which the form takes at once. With `refocus`,
   * the moved chip keeps focus, as after a move by keyboard.
   */
  private async __moveOption(from: number, to: number, refocus = false) {
    const options = this.__options;
    if (from === to || to < 0 || to >= options.length) return;
    this.__setOptions(move(options, from, to));
    if (!refocus) return;
    await (this.nucleon as LitElement | null)?.updateComplete;
    await this.updateComplete;
    this.renderRoot
      .querySelector<HTMLElement>(`[data-testid="option-chip"][data-index="${to}"] button`)
      ?.focus();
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

  /** A value's row while the values are reordered: the whole row is the drag handle. */
  private __renderSortableValue(
    value: ProductOptionValue,
    name: string,
    index: number,
    values: ProductOptionValue[],
    optionIndex: number
  ) {
    const shift = this.__valueShiftOf(index);
    const moveTo = async (to: number) => {
      if (to < 0 || to >= values.length) return;
      this.__setOptionValues(optionIndex, move(values, index, to));
      await this.updateComplete;
      await this.__dialog?.updateComplete;
      this.__editorRoot
        .querySelector<HTMLElement>(`[data-testid="option-value"][data-index="${to}"]`)
        ?.focus();
    };
    return html`
      <div
        class="pd-sortable ${this.__valueFrom === null ? '' : 'pd-sorting'} ${this.__valueFrom ===
        index
          ? 'pd-dragging'
          : ''}"
        style=${shift ? `transform: translateY(calc(${shift} * (100% + 1px)))` : ''}
        data-testid="option-value"
        data-index=${index}
        role="button"
        tabindex="0"
        aria-label=${`${name}. ${this.t('drag')}`}
        title=${this.t('drag')}
        draggable="true"
        @dragstart=${(evt: DragEvent) => {
          if (evt.dataTransfer) {
            // Firefox starts a drag only when it carries data.
            evt.dataTransfer.setData('text/plain', String(index));
            evt.dataTransfer.effectAllowed = 'move';
            evt.dataTransfer.setDragImage(evt.currentTarget as HTMLElement, 16, 16);
          }
          this.__valueFrom = index;
        }}
        @dragend=${this.__endValueDrag}
        @keydown=${(evt: KeyboardEvent) => {
          const step = evt.key === 'ArrowUp' ? -1 : evt.key === 'ArrowDown' ? 1 : 0;
          if (!step) return;
          evt.preventDefault();
          void moveTo(index + step);
        }}
      >
        <span class="pd-grip" aria-hidden="true">${icon('grip')}</span>
        ${swatch(value, this.nucleon as ProductForm | null)}
        <span class="truncate">${name}</span>
        <span class="ml-auto text-s text-secondary">
          ${amountSummary(value, (key, options) => this.t(key, options))}
        </span>
      </div>
    `;
  }

  /** Turns reordering of the values on or off; off, a drag in progress is dropped. */
  private __setValuesReordering(on: boolean) {
    this.__valuesReordering = on;
    if (!on) this.__endValueDrag();
  }

  private readonly __endValueDrag = () => {
    this.__valueFrom = null;
    this.__valueOver = null;
  };

  /** As with images: how many rows a value's row slides while another is dragged. */
  private __valueShiftOf(index: number): number {
    const from = this.__valueFrom;
    const over = this.__valueOver;
    if (from === null || over === null) return 0;
    if (index === from) return over - from;
    if (from < index && index <= over) return -1;
    if (over <= index && index < from) return 1;
    return 0;
  }

  /**
   * The position a value dropped at `clientY` would take. Reads the rows where they sit
   * before sliding, so a row sliding under the pointer doesn't change the answer.
   */
  // ponytail: assumes rows of one height, as images do; measure each row if a row grows.
  private __valueSlotAt(clientY: number, count: number): number {
    const first = this.__editorRoot.querySelector<HTMLElement>('[data-testid="option-value"]');
    if (!first || count === 0) return 0;
    const step = first.offsetHeight + 1; // The summary's rows are 1px apart.
    // The slide as it is drawn now, part way through its transition or not.
    const slide = new DOMMatrix(getComputedStyle(first).transform).m42;
    const top = first.getBoundingClientRect().top - slide;
    return Math.min(count - 1, Math.max(0, Math.floor((clientY - top) / step)));
  }

  private __renderOptionEditor(
    option: ProductOption,
    index: number,
    locked: boolean,
    error: (path: string) => string | undefined,
    removedValues: ProductOptionValue[]
  ) {
    const path = `options.${index}`;
    const values = option.values ?? [];
    const saved = this.savedOptions.find(o => o.name === option.name);
    const reordering = this.__valuesReordering && !locked && values.length > 1;
    const setOption = (changed: ProductOption) =>
      this.__setDraft(this.__working.map((v, i) => (i === index ? changed : v)));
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

        <div class="grid">
          <!-- The title is drawn here, as images draw theirs, so Reorder can sit on its line. -->
          <div class="leading-s mb-s flex items-center justify-between gap-s">
            <p class="font-medium text-body text-l" data-testid="option-values-title">
              ${this.t('values_label')}
            </p>
            ${values.length > 1 && !locked
              ? html`
                  <foxy-internal-button
                    theme="tertiary-inline"
                    class="text-m"
                    data-testid="values-edit-toggle"
                    aria-pressed=${reordering ? 'true' : 'false'}
                    @click=${() => this.__setValuesReordering(!reordering)}
                  >
                    ${this.t(reordering ? 'done' : 'reorder')}
                    ${inlineIcon(reordering ? 'done' : 'reorder', 'values-edit-toggle-icon')}
                  </foxy-internal-button>
                `
              : ''}
          </div>
          <foxy-internal-summary-control
            infer=""
            data-testid="option-values"
            .label=${''}
            .helperText=${''}
            @dragover=${(evt: DragEvent) => {
              if (this.__valueFrom === null) return;
              evt.preventDefault();
              this.__valueOver = this.__valueSlotAt(evt.clientY, values.length);
            }}
            @drop=${(evt: DragEvent) => {
              if (this.__valueFrom === null) return;
              evt.preventDefault();
              const from = this.__valueFrom;
              const to = this.__valueSlotAt(evt.clientY, values.length);
              this.__endValueDrag();
              if (from !== to) this.__setOptionValues(index, move(values, from, to));
            }}
          >
            ${values.map((value, valueIndex) => {
              const at = `${path}.values.${valueIndex}`;
              const mistake = [
                'value',
                'label',
                'sku_code',
                'color',
                'image',
                'price_mod',
                'weight_mod',
              ]
                .map(field => error(`${at}.${field}`))
                .find(Boolean);
              const name = value.label || value.value || this.t('new_value');
              if (reordering) {
                return this.__renderSortableValue(value, name, valueIndex, values, index);
              }
              const row = html`
                <div
                  class="pd-swipe-row"
                  data-testid="option-value"
                  data-invalid=${mistake ? 'true' : 'false'}
                >
                  <button
                    type="button"
                    class="pd-row-button"
                    data-testid="option-value-open"
                    aria-haspopup="dialog"
                    ?disabled=${locked}
                    @click=${(evt: Event) =>
                      this.__openValue(valueIndex, evt.currentTarget as HTMLElement)}
                  >
                    ${swatch(value, this.nucleon as ProductForm | null)}
                    <span class="truncate">${name}</span>
                    <span class="ml-auto text-s text-secondary" data-testid="option-value-amounts">
                      ${amountSummary(value, (key, options) => this.t(key, options))}
                    </span>
                  </button>
                  ${mistake
                    ? html`<p class="text-xs text-error" data-testid="option-value-error">
                        ${mistake}
                      </p>`
                    : ''}
                </div>
              `;
              if (locked) return row;
              // As with images: Remove sits behind the row, a swipe or a hover away.
              return html`
                <foxy-swipe-actions class="pd-swipe" data-testid="value-swipe">
                  ${row}
                  <foxy-internal-button
                    slot="action"
                    theme="primary error"
                    class="h-full rounded-none"
                    data-testid="value-remove"
                    aria-label=${this.t('remove_named', { option: name })}
                    @click=${() =>
                      this.__setOptionValues(
                        index,
                        values.filter((_, i) => i !== valueIndex)
                      )}
                  >
                    ${this.t('remove')}
                  </foxy-internal-button>
                </foxy-swipe-actions>
              `;
            })}
            <div>
              <button
                type="button"
                class="pd-row-button"
                data-testid="add-value"
                aria-haspopup="dialog"
                ?disabled=${locked || values.length >= LIMITS.values}
                @click=${(evt: Event) => this.__openValue(null, evt.currentTarget as HTMLElement)}
              >
                <span class="text-primary font-medium">
                  ${this.t('add_value')} ${inlineIcon('add', 'add-value-icon')}
                </span>
              </button>
            </div>
          </foxy-internal-summary-control>
          ${error(`${path}.values`)
            ? html`<p class="text-s text-error" data-testid="option-values-error">
                ${error(`${path}.values`)}
              </p>`
            : ''}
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
        </div>

        ${this.__origin === null
          ? ''
          : html`
              <!-- As a form's Delete looks, and where it sits. -->
              <div class="flex">
                <foxy-internal-button
                  theme="error"
                  data-testid="remove-option"
                  ?disabled=${locked}
                  @click=${() => {
                    // Removing doesn't wait for Save, as the chip's × doesn't, and leaves
                    // the dialog nothing to show.
                    const origin = this.__origin;
                    this.__draft = null;
                    this.__editing = null;
                    if (origin !== null) {
                      this.__setOptions(this.__options.filter((_, i) => i !== origin));
                    }
                    void this.__dialog?.hide(true);
                  }}
                >
                  ${this.t('remove')}
                </foxy-internal-button>
              </div>
            `}
      </div>
    `;
  }

  /** The value dialog: the value it edits, with what is wrong with it as in its option. */
  private __renderValueDialog(locked: boolean) {
    const optionIndex = this.__editing;
    const option = optionIndex === null ? undefined : this.__draft?.[optionIndex];
    const value = this.__valueDraft;
    if (optionIndex === null || !option || !value) return html``;

    const isNew = this.__valueIndex === null;
    const index = this.__valueIndex ?? option.values.length;
    const error = this.__errorOf(
      validateOptions(withNames(this.__withValue()), this.modifierNames)
    );

    return html`
      <div class="grid gap-m" @focusout=${this.__handleFocusOut}>
        ${this.__renderValue(value, `options.${optionIndex}.values.${index}`, locked, error, {
          isNew,
          onChange: changed => (this.__valueDraft = changed),
          onRemove: () => {
            // Removing doesn't wait for Save, and leaves the dialog nothing to show.
            this.__setOptionValues(
              optionIndex,
              option.values.filter((_, i) => i !== index)
            );
            this.__valueDraft = null;
            void this.__valueDialog?.hide(true);
          },
        })}
      </div>
    `;
  }

  /**
   * A value's fields, every one a row of a summary list, then its swatch image as product
   * images are added and shown, then Remove.
   */
  private __renderValue(
    value: ProductOptionValue,
    path: string,
    locked: boolean,
    error: (path: string) => string | undefined,
    params: {
      isNew: boolean;
      onChange: (value: ProductOptionValue) => void;
      onRemove: () => void;
    }
  ) {
    const { onChange } = params;
    const session = this.__valueSession;

    return html`
      <div class="grid gap-m" data-testid="value-editor" data-path=${path}>
        <div class="grid gap-xs">
          <foxy-internal-summary-control
            infer=""
            data-testid="value-fields"
            .label=${''}
            .helperText=${''}
            @keydown=${{ handleEvent: this.__handleValueKeyDown, capture: true }}
          >
            ${this.__renderSummaryText({
              label: this.t('value_label'),
              placeholder: 'Black',
              value: value.value,
              error: error(`${path}.value`),
              path: `${path}.value`,
              locked,
              testid: 'value-value',
              onChange: changed => onChange({ ...value, value: changed }),
            })}
            ${this.__renderSummaryText({
              label: this.t('value_display_label'),
              placeholder: value.value,
              value: value.label,
              error: error(`${path}.label`),
              path: `${path}.label`,
              locked,
              testid: 'value-label',
              onChange: label => onChange(withField(value, 'label', label)),
            })}
            ${this.__renderSummaryText({
              label: this.t('sku_code_label'),
              placeholder: value.value ? defaultSkuCode(value.value) : '',
              value: value.sku_code,
              error: error(`${path}.sku_code`),
              path: `${path}.sku_code`,
              locked,
              testid: 'value-sku-code',
              onChange: code => onChange(withField(value, 'sku_code', code)),
            })}
          </foxy-internal-summary-control>
        </div>

        <!-- What the value adds to a variant's price and weight. -->
        <foxy-internal-summary-control
          infer=""
          data-testid="value-amounts"
          .label=${''}
          .helperText=${''}
          @keydown=${{ handleEvent: this.__handleValueKeyDown, capture: true }}
        >
          ${this.__renderSummaryText({
            label: this.t('price_mod_label'),
            placeholder: '0.00',
            value: value.price_mod === undefined ? undefined : String(value.price_mod),
            error: error(`${path}.price_mod`),
            path: `${path}.price_mod`,
            locked,
            testid: 'value-price-mod',
            onChange: amount => onChange(withField(value, 'price_mod', amount)),
          })}
          ${this.__renderSummaryText({
            label: this.t('weight_mod_label'),
            placeholder: '0',
            value: value.weight_mod === undefined ? undefined : String(value.weight_mod),
            error: error(`${path}.weight_mod`),
            path: `${path}.weight_mod`,
            locked,
            testid: 'value-weight-mod',
            // Kept as typed, so a decimal can be typed; Save makes it a number.
            onChange: weight => onChange(withField(value, 'weight_mod', weight)),
          })}
        </foxy-internal-summary-control>

        <!-- The swatch: its color, then its image, added and shown as product images are. -->
        <div class="grid">
          <p class="font-medium text-body text-l leading-s mb-s" data-testid="value-swatch-title">
            ${this.t('swatch')}
          </p>
          <div class="grid gap-s">
            <foxy-internal-summary-control
              infer=""
              data-testid="value-swatch"
              .label=${''}
              .helperText=${''}
            >
              <div data-field="${path}.color">
                <!-- The browser's own color picker, in a row laid out as the text rows are. -->
                <div class="pd-color-row">
                  <label class="flex-1 text-m text-body" for="value-color">
                    ${this.t('color_label')}
                  </label>
                  <input
                    id="value-color"
                    class="pd-color-input"
                    type="color"
                    data-testid="value-color"
                    .value=${sixDigitHex(value.color) ?? '#000000'}
                    ?disabled=${locked}
                    @input=${(evt: Event) =>
                      onChange({ ...value, color: (evt.currentTarget as HTMLInputElement).value })}
                  />
                  <span
                    class="${value.color ? 'font-medium text-body' : 'text-secondary'}"
                    data-testid="value-color-text"
                  >
                    ${value.color || this.t('no_color')}
                  </span>
                  <button
                    type="button"
                    class="pd-color-clear"
                    data-testid="value-color-clear"
                    aria-label=${this.t('clear_color')}
                    title=${this.t('clear_color')}
                    ?hidden=${!value.color || locked}
                    @click=${() => onChange(withField(value, 'color', undefined))}
                  >
                    ${inlineIcon('remove', 'value-color-clear-icon')}
                  </button>
                </div>
                ${error(`${path}.color`)
                  ? html`<p class="text-xs text-error" data-testid="value-color-error">
                      ${error(`${path}.color`)}
                    </p>`
                  : ''}
              </div>
              ${repeat(
                [session],
                (key: number) => key,
                () => html`
                  <foxy-internal-product-form-images-control
                    layout="summary-item"
                    class="pd-bare"
                    ns="${this.ns} swatch-image"
                    data-testid="value-image"
                    limit="1"
                    .queue=${false}
                    .nucleon=${this.nucleon}
                    ?disabled=${locked}
                    .getImages=${() => (this.__valueDraft?.image ? [this.__valueDraft.image] : [])}
                    .setImages=${(images: NonNullable<ProductOptionValue['image']>[]) => {
                      // An upload can land after its dialog closed, or opened on another value.
                      const draft = this.__valueDraft;
                      if (session !== this.__valueSession || !draft) return;
                      this.__valueDraft = withField(draft, 'image', images[0]);
                    }}
                  >
                  </foxy-internal-product-form-images-control>
                `
              )}
            </foxy-internal-summary-control>
            ${error(`${path}.image`)
              ? html`<p class="text-xs text-error" data-testid="value-image-error">
                  ${error(`${path}.image`)}
                </p>`
              : ''}
          </div>
        </div>
        ${params.isNew
          ? ''
          : html`
              <!-- As a form's Delete looks, and where it sits. -->
              <div class="flex">
                <foxy-internal-button
                  theme="error"
                  data-testid="remove-value"
                  ?disabled=${locked}
                  @click=${params.onRemove}
                >
                  ${this.t('remove')}
                </foxy-internal-button>
              </div>
            `}
      </div>
    `;
  }

  updated(changes: Map<keyof this, unknown>): void {
    super.updated(changes);
    // Down to one value, reordering ends, so a second value doesn't come back to it.
    const editing = this.__editing === null ? undefined : this.__draft?.[this.__editing];
    if (this.__valuesReordering && (editing?.values.length ?? 0) < 2) {
      this.__setValuesReordering(false);
    }
    // Once nothing is wrong, a field added later starts out unmarked again.
    if (
      this.__shown.length &&
      !validateOptions(withNames(this.__working), this.modifierNames).length
    ) {
      this.__shown = [];
    }
  }

  /**
   * Saves what is being typed. A field saves when focus leaves it, and that can
   * move the button being pressed from under the pointer, so the buttons that
   * add to the list keep focus where it is and save the field themselves.
   */
  private __commitField() {
    for (const root of [this.__valueRoot, this.__editorRoot]) {
      const field = root.querySelector<HTMLElement>('vaadin-text-field[focused]');
      (field ?? (root.activeElement as HTMLElement | null))?.blur();
    }
  }

  /**
   * Opens the value dialog on the value at `index` of the option the dialog edits, or on a
   * new one with `null`. Focus returns to `opener` when it closes.
   */
  private async __openValue(index: number | null, opener?: HTMLElement) {
    const optionIndex = this.__editing;
    const option = optionIndex === null ? undefined : this.__draft?.[optionIndex];
    if (!option) return;
    this.__commitField();
    this.__valueSession++;
    this.__valueIndex = index;
    this.__valueDraft = index === null ? { value: '' } : { ...option.values[index] };
    await this.updateComplete;
    await this.__valueDialog?.show(opener);
    if (index === null) {
      const row = this.__valueRoot.querySelector<HTMLElement & { renderRoot?: ShadowRoot }>(
        '[data-testid="value-value"]'
      );
      await (row as LitElement | null)?.updateComplete;
      row?.renderRoot?.querySelector('input')?.focus();
    }
  }

  /** The option dialog's options with the value dialog's value in its place. */
  private __withValue(): ProductOption[] {
    const optionIndex = this.__editing;
    const value = this.__valueDraft && asSaved(this.__valueDraft);
    const options = this.__working;
    if (optionIndex === null || !value) return options;
    return options.map((option, i) => {
      if (i !== optionIndex) return option;
      const values =
        this.__valueIndex === null
          ? [...option.values, value]
          : option.values.map((v, j) => (j === this.__valueIndex ? value : v));
      return { ...option, values };
    });
  }

  private __setOptionValues(optionIndex: number, values: ProductOptionValue[]) {
    this.__setDraft(this.__working.map((o, i) => (i === optionIndex ? { ...o, values } : o)));
  }

  /** Save and Create wait while the value has a mistake, and show it. */
  private __canSaveValue(): boolean {
    this.__commitField();
    const optionIndex = this.__editing;
    const option = optionIndex === null ? undefined : this.__working[optionIndex];
    if (!option) return false;
    const path = `options.${optionIndex}.values.${this.__valueIndex ?? option.values.length}`;
    const wrong = validateOptions(withNames(this.__withValue()), this.modifierNames).some(
      e => e.path === path || e.path.startsWith(`${path}.`)
    );
    if (wrong && !isShown(path, this.__shown)) this.__shown = [...this.__shown, path];
    return !wrong;
  }

  /**
   * Save or Create puts the value dialog's value in the option; anything else that closes
   * it drops the value. A new value left empty isn't created.
   */
  private __handleValueHide(cancelled: boolean) {
    const typed = this.__valueDraft;
    const index = this.__valueIndex;
    const optionIndex = this.__editing;
    this.__valueDraft = null;
    this.__valueIndex = null;
    this.__valueSession++;
    const option = optionIndex === null ? undefined : this.__working[optionIndex];
    if (cancelled || !typed || optionIndex === null || !option) return;
    const value = asSaved(typed);
    if (index === null && !value.value && !value.label) return;
    this.__setOptionValues(
      optionIndex,
      index === null
        ? [...option.values, value]
        : option.values.map((v, j) => (j === index ? value : v))
    );
  }

  /** Enter in a value's text row presses Save or Create of the value dialog. */
  private readonly __handleValueKeyDown = (evt: KeyboardEvent) => {
    if (evt.key !== 'Enter') return;
    evt.stopPropagation();
    evt.preventDefault();
    void this.__valueDialog?.save();
  };

  private get __valueDialog(): InternalProductFormDialog | null {
    return this.renderRoot.querySelector('[data-testid="value-dialog"]');
  }

  /** Where the value editor draws: the value dialog's window. */
  private get __valueRoot(): ShadowRoot {
    return (this.__valueDialog?.renderRoot ?? this.renderRoot) as ShadowRoot;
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
   * `opener` when it closes.
   */
  async openEditor(index: number, opener?: HTMLElement): Promise<void> {
    this.__start([...this.__options], index, index);
    await this.__show(opener);
  }

  /** Opens the dialog on a new, empty option, which Create adds. */
  async addOption(opener?: HTMLElement): Promise<void> {
    const draft = [...this.__options, { name: '', values: [] }];
    this.__start(draft, draft.length - 1, null);
    await this.__show(opener);
  }

  private __start(draft: ProductOption[], editing: number, origin: number | null) {
    this.__commitField();
    this.__setValuesReordering(false);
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
    this.__setValuesReordering(false);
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

/** A value's swatch in its row: its image, else its color, else nothing. */
function swatch(value: ProductOptionValue, form: ProductForm | null) {
  const style = 'width: 1.25rem; height: 1.25rem; flex-shrink: 0; border-radius: 999px';
  if (value.image?.src) {
    return html`<img
      style="${style}; object-fit: cover"
      src=${previewSrc(value.image.src, form?.getThumbnailUrl)}
      alt=""
      @error=${previewFallback(value.image.src)}
    />`;
  }
  if (value.color) {
    return html`<span
      style="${style}; background: ${value.color}; box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.2)"
    ></span>`;
  }
  return '';
}

/** A value as its dialog's Save keeps it: text rows hold what is typed, trimmed here, and the weight a number. */
function asSaved(typed: ProductOptionValue): ProductOptionValue {
  const trimmed: ProductOptionValue = {
    ...typed,
    value: typed.value.trim(),
    ...(typed.label === undefined ? {} : { label: typed.label.trim() }),
    ...(typed.sku_code === undefined ? {} : { sku_code: typed.sku_code.trim() }),
  };
  return withField(
    withField(trimmed, 'price_mod', String(typed.price_mod ?? '').trim()),
    'weight_mod',
    parseWeight(String(typed.weight_mod ?? '').trim())
  );
}

/** `#rgb` as `#rrggbb`, which the browser's color input needs; null for anything else. */
function sixDigitHex(color: string | undefined): string | null {
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(color ?? '');
  if (short) return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`;
  return /^#[0-9a-f]{6}$/i.test(color ?? '') ? color!.toLowerCase() : null;
}
