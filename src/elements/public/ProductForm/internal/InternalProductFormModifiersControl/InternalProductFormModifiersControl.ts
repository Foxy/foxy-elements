import type { ProductModifier, ProductModifierRemoval, ProductModifierValue } from '../../types';
import type { InternalProductFormDialog } from '../InternalProductFormDialog/InternalProductFormDialog';
import type { CSSResultArray, PropertyDeclarations, TemplateResult } from 'lit-element';
import type { CatalogError } from '../../catalog';
import type { ProductForm } from '../../ProductForm';

import { InternalControl } from '../../../../internal/InternalControl/InternalControl';
import { LIMITS, isRemoval, nameFromLabel, validateModifiers } from '../../catalog';
import { labelStyles, rowStyles } from '../styles';
import { html } from 'lit-element';
import {
  amountSummary,
  enterSaves,
  icon,
  inlineIcon,
  isShown,
  leftField,
  move,
  parseWeight,
  sortShift,
  sortSlotAt,
  summaryText,
  withField,
} from '../fields';

type Own = ProductModifier | ProductModifierRemoval;

/** One entry of the compiled list, and where it comes from. */
type Row =
  | { kind: 'inherited'; modifier: ProductModifier }
  | { kind: 'removed'; modifier: ProductModifier; ownIndex: number }
  | { kind: 'override'; modifier: ProductModifier; ownIndex: number }
  | { kind: 'own'; modifier: ProductModifier; ownIndex: number }
  | { kind: 'stale'; modifier: ProductModifierRemoval; ownIndex: number };

/**
 * What the modifier dialog edits: a new modifier, one of the product's own, its change
 * to an inherited one, or an inherited one that Save would change here.
 */
type DraftKind = 'new' | 'own' | 'override' | 'inherited';

/**
 * A product's modifiers: choices the shopper makes that are recorded on the cart item
 * without making variants, such as engraving or gift wrap. A row each in a summary list,
 * the inherited ones in place with a switch to turn them off here. A row opens its
 * modifier in a dialog that edits a copy until Save or Create, and a choice's values open
 * in a dialog of their own.
 *
 * @element foxy-internal-product-form-modifiers-control
 */
export class InternalProductFormModifiersControl extends InternalControl {
  static get properties(): PropertyDeclarations {
    return {
      ...super.properties,
      inheritedFrom: { attribute: false },
      inherited: { attribute: false },
      optionNames: { attribute: false },
      __shown: { attribute: false },
      __draft: { attribute: false },
      __valueDraft: { attribute: false },
      __reordering: { attribute: false },
      __from: { attribute: false },
      __over: { attribute: false },
      __valuesReordering: { attribute: false },
      __valueFrom: { attribute: false },
      __valueOver: { attribute: false },
    };
  }

  static get styles(): CSSResultArray {
    return [...super.styles, rowStyles, labelStyles];
  }

  /** The compiled modifiers of the product this one inherits from. */
  inherited: ProductModifier[] = [];

  /** Where the inherited modifiers come from. */
  inheritedFrom: 'parent' | 'template' = 'parent';

  /** Names of the product's options, which a modifier can't share. */
  optionNames: string[] = [];

  /** What the merchant is done with, whose mistakes show: see `isShown`. */
  private __shown: string[] = [];

  /** The modifier the dialog edits, apart from the form until Save or Create. */
  private __draft: ProductModifier | null = null;

  /** Its place among the product's own modifiers; null when Save adds it. */
  private __draftIndex: number | null = null;

  private __draftKind: DraftKind = 'new';

  /** The inherited modifier an inherited draft started from, to tell whether it changed. */
  private __draftBase: ProductModifier | null = null;

  /** The value the value dialog edits, apart from the modifier until Save or Create. */
  private __valueDraft: ProductModifierValue | null = null;

  /** Its place among the modifier's values; null for a new one. */
  private __valueIndex: number | null = null;

  /** Whether the product's own modifiers are being reordered, as images are. */
  private __reordering = false;

  private __from: number | null = null;

  private __over: number | null = null;

  /** Whether the edited modifier's values are being reordered. */
  private __valuesReordering = false;

  private __valueFrom: number | null = null;

  private __valueOver: number | null = null;

  renderControl(): TemplateResult {
    const own = this.__own;
    const inherited = this.inherited;
    const error = this.__errorOf(validateModifiers(own, inherited, this.optionNames));
    const rows = this.__rows(inherited, own);
    const ownRows = rows.filter(row => row.kind === 'own') as (Row & { kind: 'own' })[];
    const locked = this.disabled || this.readonly;
    const reordering = this.__reordering && !locked && ownRows.length > 1;
    const on = rows.filter(row => row.kind !== 'removed' && row.kind !== 'stale').length;

    return html`
      <!-- The title is drawn here, as images draw theirs, so Reorder can sit on its line. -->
      <div class="leading-s mb-s">
        <div class="flex items-center justify-between gap-s">
          <p class="font-medium text-body text-l" data-testid="modifiers-title">
            ${this.t('title')}
          </p>
          ${ownRows.length > 1 && !locked
            ? html`
                <foxy-internal-button
                  theme="tertiary-inline"
                  class="text-m"
                  data-testid="modifiers-edit-toggle"
                  aria-pressed=${reordering ? 'true' : 'false'}
                  @click=${() => this.__setReordering(!reordering)}
                >
                  ${this.t(reordering ? 'done' : 'reorder')}
                  ${inlineIcon(reordering ? 'done' : 'reorder', 'modifiers-edit-toggle-icon')}
                </foxy-internal-button>
              `
            : ''}
        </div>
        <p class="text-s text-secondary" data-testid="modifiers-description">
          ${this.t('description')}
        </p>
      </div>
      <div class="grid gap-s" @focusout=${this.__handleFocusOut}>
        ${error('modifiers')
          ? html`<p class="text-s text-error" data-testid="modifiers-error">
              ${error('modifiers')}
            </p>`
          : ''}
        <foxy-internal-summary-control
          infer=""
          data-testid="modifiers"
          .label=${''}
          .helperText=${''}
          @dragover=${(evt: DragEvent) => {
            if (this.__from === null) return;
            evt.preventDefault();
            this.__over = sortSlotAt(this.__firstOwnRow, evt.clientY, ownRows.length);
          }}
          @drop=${(evt: DragEvent) => {
            if (this.__from === null) return;
            evt.preventDefault();
            const from = this.__from;
            const to = sortSlotAt(this.__firstOwnRow, evt.clientY, ownRows.length);
            this.__endDrag();
            if (from !== to) this.__moveOwn(ownRows, from, to);
          }}
        >
          ${rows.map(row => {
            if (row.kind === 'stale') return this.__renderStale(row, locked);
            if (row.kind === 'inherited' || row.kind === 'removed') {
              return this.__renderInherited(row, locked || reordering);
            }
            if (reordering && row.kind === 'own') {
              return this.__renderSortable(row, ownRows.indexOf(row), ownRows);
            }
            return this.__renderOwn(row, locked || reordering, error);
          })}
          <div class="flex items-center gap-s">
            ${locked || reordering
              ? html`<span class="flex-1"></span>`
              : html`
                  <span class="flex-1">
                    <button
                      type="button"
                      class="pd-row-button"
                      style="width: auto"
                      data-testid="add-modifier"
                      aria-haspopup="dialog"
                      ?disabled=${on >= LIMITS.modifiers}
                      @click=${(evt: Event) => this.__open('new', null, evt.currentTarget)}
                    >
                      <span class="text-primary font-medium">
                        ${this.t('add_modifier')} ${inlineIcon('add', 'add-modifier-icon')}
                      </span>
                    </button>
                  </span>
                `}
            <span class="text-s text-secondary" data-testid="modifiers-on">
              ${this.t('on_count', { count: on, limit: LIMITS.modifiers })}
            </span>
          </div>
        </foxy-internal-summary-control>
      </div>

      <foxy-internal-product-form-dialog
        infer=""
        data-testid="modifier-dialog"
        header=${this.__draftKind === 'new' ? 'new_modifier' : 'modifier_header'}
        save-key=${this.__draftKind === 'new' ? 'create' : 'save'}
        alert
        closable
        editable
        .nucleon=${this.nucleon}
        .beforeSave=${() => this.__canSave()}
        .content=${() => this.__renderModifierDialog(locked)}
        @hide=${(evt: CustomEvent<{ cancelled: boolean }>) =>
          this.__handleHide(evt.detail.cancelled)}
      >
      </foxy-internal-product-form-dialog>

      <foxy-internal-product-form-dialog
        infer=""
        data-testid="modifier-value-dialog"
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
  }

  /** Shows the mistakes of every modifier, as a save does. */
  reportValidity(): void {
    this.__shown = [''];
  }

  updated(changes: Map<keyof this, unknown>): void {
    super.updated(changes);
    // Down to one, reordering ends, so a second one doesn't come back to it.
    const own = this.__rows(this.inherited, this.__own).filter(row => row.kind === 'own');
    if (this.__reordering && own.length < 2) this.__setReordering(false);
    if (this.__valuesReordering && (this.__draft?.values?.length ?? 0) < 2) {
      this.__setValuesReordering(false);
    }
    // Once nothing is wrong, a field added later starts out unmarked again.
    if (this.__shown.length && !this.__draftErrors().length) {
      const formErrors = validateModifiers(this.__own, this.inherited, this.optionNames);
      if (!formErrors.length) this.__shown = [];
    }
  }

  // --- The list ---

  /** A row's title and summary, such as "Gift wrap  Choice: No thanks, Wrap it (+4.50)". */
  private __renderTitle(modifier: ProductModifier) {
    return html`
      <span class="grid min-w-0" style="gap: 0.125rem">
        <span class="truncate" data-testid="modifier-title">
          ${modifier.label || modifier.name || this.t('new_modifier')}
        </span>
        <span class="text-s text-secondary truncate" data-testid="modifier-summary">
          ${this.__summary(modifier)}
        </span>
      </span>
    `;
  }

  /** Where an inherited modifier stands here. The product's own carry none. */
  private __renderBadge(text: string, tone: 'primary' | 'contrast') {
    const colors = {
      primary: 'bg-primary-10 text-primary',
      contrast: 'bg-contrast-10 text-secondary',
    };
    return html`
      <span
        class="ml-auto flex-shrink-0 text-xs rounded-s px-s ${colors[tone]}"
        style="padding-top: 0.1875rem; padding-bottom: 0.1875rem; white-space: nowrap"
        data-testid="modifier-source"
      >
        ${text}
      </span>
    `;
  }

  /** One of the product's own, or its change to an inherited one: a row that opens it. */
  private __renderOwn(
    row: Row & { kind: 'own' | 'override' },
    locked: boolean,
    error: (path: string) => string | undefined
  ) {
    const modifier = row.modifier;
    const isOverride = row.kind === 'override';
    const name = modifier.label || modifier.name || this.t('new_modifier');
    const mistake = this.__mistakeAt(`modifiers.${row.ownIndex}`, error);
    const content = html`
      <div
        class="pd-swipe-row"
        data-testid=${isOverride ? 'modifier-override' : 'modifier'}
        data-name=${modifier.name}
        data-invalid=${mistake ? 'true' : 'false'}
      >
        <button
          type="button"
          class="pd-row-button"
          data-testid="modifier-open"
          aria-haspopup="dialog"
          ?disabled=${locked}
          @click=${(evt: Event) =>
            this.__open(isOverride ? 'override' : 'own', row.ownIndex, evt.currentTarget)}
        >
          ${this.__renderTitle(modifier)}
          ${isOverride ? this.__renderBadge(this.t('override_badge'), 'contrast') : ''}
        </button>
        ${mistake
          ? html`<p class="text-xs text-error" data-testid="modifier-error">${mistake}</p>`
          : ''}
      </div>
    `;
    if (locked) return content;

    // As with images: an action sits behind the row. A change to an inherited one resets.
    return html`
      <foxy-swipe-actions class="pd-swipe" data-testid="modifier-swipe">
        ${content}
        <foxy-internal-button
          slot="action"
          theme=${isOverride ? 'primary contrast' : 'primary error'}
          class="h-full rounded-none"
          data-testid=${isOverride ? 'modifier-reset' : 'modifier-remove'}
          aria-label=${this.t(isOverride ? 'use_inherited' : 'remove_named', { name })}
          @click=${() => this.__setOwn(this.__own.filter((_, i) => i !== row.ownIndex))}
        >
          ${this.t(isOverride ? 'reset' : 'remove')}
        </foxy-internal-button>
      </foxy-swipe-actions>
    `;
  }

  /** An inherited modifier: a switch to turn it off here, and the row that opens it. */
  private __renderInherited(row: Row & { kind: 'inherited' | 'removed' }, locked: boolean) {
    const modifier = row.modifier;
    const removed = row.kind === 'removed';
    const name = modifier.label || modifier.name;

    return html`
      <div
        class="flex items-center ${removed ? 'text-secondary' : ''}"
        style="gap: 0.75rem"
        data-testid="modifier-inherited"
        data-name=${modifier.name}
      >
        ${this.__renderSwitch(
          !removed,
          this.t('switch_label', { name }),
          removed ? 'restore' : 'remove-inherited',
          locked,
          () =>
            this.__setOwn(
              row.kind === 'removed'
                ? this.__own.filter((_, i) => i !== row.ownIndex)
                : [...this.__own, { name: modifier.name, remove: true }]
            )
        )}
        ${removed
          ? html`
              <span class="flex items-center min-w-0 flex-1" style="gap: 0.75rem">
                ${this.__renderTitle(modifier)}
                ${this.__renderBadge(this.t('removed_badge'), 'contrast')}
              </span>
            `
          : html`
              <button
                type="button"
                class="pd-row-button flex-1 min-w-0"
                data-testid="modifier-open"
                aria-haspopup="dialog"
                aria-label=${this.t('manage_modifier', { name })}
                ?disabled=${locked}
                @click=${(evt: Event) => {
                  const index = this.inherited.indexOf(modifier);
                  this.__open('inherited', index, evt.currentTarget);
                }}
              >
                ${this.__renderTitle(modifier)}
                ${this.__renderBadge(this.t(`inherited_badge_${this.inheritedFrom}`), 'primary')}
              </button>
            `}
      </div>
    `;
  }

  // A removal whose name isn't inherited (any more) does nothing.
  private __renderStale(row: Row & { kind: 'stale' }, locked: boolean) {
    return html`
      <div class="flex items-center justify-between text-s text-secondary" data-testid="stale">
        <span>${this.t('stale_removal', { name: row.modifier.name })}</span>
        <button
          class="text-error"
          type="button"
          ?disabled=${locked}
          @click=${() => this.__setOwn(this.__own.filter((_, i) => i !== row.ownIndex))}
        >
          ${this.t('remove')}
        </button>
      </div>
    `;
  }

  /** One of the product's own while they are reordered: the whole row is the drag handle. */
  private __renderSortable(row: Row & { kind: 'own' }, index: number, ownRows: Row[]) {
    const modifier = row.modifier;
    const name = modifier.label || modifier.name || this.t('new_modifier');
    const shift = sortShift(index, this.__from, this.__over);
    const moveTo = async (to: number) => {
      if (to < 0 || to >= ownRows.length) return;
      this.__moveOwn(ownRows, index, to);
      await this.updateComplete;
      this.renderRoot
        .querySelector<HTMLElement>(`[data-testid="modifier"][data-index="${to}"]`)
        ?.focus();
    };

    return html`
      <div
        class="pd-sortable ${this.__from === null ? '' : 'pd-sorting'} ${this.__from === index
          ? 'pd-dragging'
          : ''}"
        style=${shift ? `transform: translateY(calc(${shift} * (100% + 1px)))` : ''}
        data-testid="modifier"
        data-name=${modifier.name}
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
          this.__from = index;
        }}
        @dragend=${this.__endDrag}
        @keydown=${(evt: KeyboardEvent) => {
          const step = evt.key === 'ArrowUp' ? -1 : evt.key === 'ArrowDown' ? 1 : 0;
          if (!step) return;
          evt.preventDefault();
          void moveTo(index + step);
        }}
      >
        <span class="pd-grip" aria-hidden="true">${icon('grip')}</span>
        ${this.__renderTitle(modifier)}
      </div>
    `;
  }

  private __renderSwitch(
    on: boolean,
    label: string,
    testid: string,
    locked: boolean,
    toggle: () => void
  ) {
    return html`
      <button
        type="button"
        role="switch"
        class="relative flex-shrink-0 ${on ? 'bg-primary' : 'bg-contrast-50'}"
        style="width: 2.75rem; height: 1.5rem; border-radius: 0.75rem"
        data-testid=${testid}
        aria-checked=${on ? 'true' : 'false'}
        aria-label=${label}
        ?disabled=${locked}
        @click=${toggle}
      >
        <span
          class="absolute rounded-full bg-base shadow-xs"
          style="top: 0.1875rem; left: ${on
            ? '1.4375rem'
            : '0.1875rem'}; width: 1.125rem; height: 1.125rem; transition: left 0.15s"
        ></span>
      </button>
    `;
  }

  // --- The modifier dialog ---

  private __renderModifierDialog(locked: boolean) {
    const modifier = this.__draft;
    if (!modifier) return html``;
    const kind = this.__draftKind;
    const index = this.__draftPosition;
    const path = `modifiers.${index}`;
    const error = this.__errorOf(this.__draftErrors());
    const set = (changed: ProductModifier) => (this.__draft = changed);
    const nameLocked = locked || kind === 'override' || kind === 'inherited';
    const auto = kind === 'new' && !modifier.name;
    const nameError = error(`${path}.name`);

    return html`
      <div class="grid gap-m" data-testid="modifier-editor" @focusout=${this.__handleFocusOut}>
        <foxy-internal-summary-control
          infer=""
          data-testid="modifier-fields"
          .label=${''}
          .helperText=${''}
          @keydown=${enterSaves(() => this.__dialog)}
        >
          ${summaryText({
            ns: this.ns,
            label: this.t('modifier_label_label'),
            placeholder: 'Gift wrap',
            value: modifier.label,
            // While the parameter name comes from this one, what's wrong with it shows here.
            error: error(`${path}.label`) ?? (auto ? nameError : undefined),
            path: `${path}.label`,
            locked,
            testid: 'modifier-label',
            onChange: label => set(withField(modifier, 'label', label)),
          })}
          ${summaryText({
            ns: this.ns,
            label: this.t('name_label'),
            placeholder: nameFromLabel(modifier.label ?? '') || 'gift_wrap',
            value: modifier.name,
            error: auto ? undefined : nameError,
            path: `${path}.name`,
            locked: nameLocked,
            testid: 'modifier-name',
            onChange: name => set({ ...modifier, name }),
          })}
          <div data-field="${path}.type">
            <foxy-internal-select-control
              layout="summary-item"
              ns=${this.ns}
              data-testid="modifier-type"
              .label=${this.t('type_label')}
              .helperText=${''}
              .options=${[
                { rawLabel: this.t('type_text'), value: 'text' },
                { rawLabel: this.t('type_select'), value: 'select' },
              ]}
              .getValue=${() => modifier.type}
              .setValue=${(type: string) =>
                type !== modifier.type && set(changeType(modifier, type))}
              ?disabled=${locked}
            >
            </foxy-internal-select-control>
          </div>
          <foxy-internal-switch-control
            ns=${this.ns}
            data-testid="modifier-required"
            .label=${this.t('required_label')}
            .helperText=${''}
            .getValue=${() => !!modifier.required}
            .setValue=${(required: boolean) =>
              set(withField(modifier, 'required', required || undefined))}
            ?disabled=${locked}
          >
          </foxy-internal-switch-control>
        </foxy-internal-summary-control>

        ${modifier.type === 'select'
          ? this.__renderValues(modifier, path, locked, error)
          : html`
              <foxy-internal-summary-control
                infer=""
                data-testid="modifier-text-fields"
                .label=${''}
                .helperText=${''}
                @keydown=${enterSaves(() => this.__dialog)}
              >
                ${summaryText({
                  ns: this.ns,
                  label: this.t('max_length_label'),
                  placeholder: String(LIMITS.maxLengthDefault),
                  value:
                    modifier.max_length === undefined ? undefined : String(modifier.max_length),
                  error: error(`${path}.max_length`),
                  path: `${path}.max_length`,
                  locked,
                  testid: 'modifier-max-length',
                  onChange: max => set(withField(modifier, 'max_length', max)),
                })}
                ${summaryText({
                  ns: this.ns,
                  label: this.t('price_mod_label'),
                  placeholder: '0.00',
                  value: modifier.price_mod === undefined ? undefined : String(modifier.price_mod),
                  error: error(`${path}.price_mod`),
                  path: `${path}.price_mod`,
                  locked,
                  testid: 'price-mod',
                  onChange: amount => set(withField(modifier, 'price_mod', amount)),
                })}
                ${summaryText({
                  ns: this.ns,
                  label: this.t('weight_mod_label'),
                  placeholder: '0',
                  value:
                    modifier.weight_mod === undefined ? undefined : String(modifier.weight_mod),
                  error: error(`${path}.weight_mod`),
                  path: `${path}.weight_mod`,
                  locked,
                  testid: 'weight-mod',
                  // Kept as typed, so a decimal can be typed; Save makes it a number.
                  onChange: weight => set(withField(modifier, 'weight_mod', weight)),
                })}
              </foxy-internal-summary-control>
            `}
        ${kind === 'own' || kind === 'override'
          ? html`
              <!-- As a form's Delete looks, and where it sits. Using the inherited one resets. -->
              <div class="flex">
                <foxy-internal-button
                  theme=${kind === 'override' ? 'contrast' : 'error'}
                  data-testid=${kind === 'override' ? 'use-inherited' : 'remove-modifier'}
                  ?disabled=${locked}
                  @click=${() => {
                    // Doesn't wait for Save, and leaves the dialog nothing to show.
                    const at = this.__draftIndex;
                    this.__draft = null;
                    if (at !== null) this.__setOwn(this.__own.filter((_, i) => i !== at));
                    void this.__dialog?.hide(true);
                  }}
                >
                  ${this.t(kind === 'override' ? 'use_inherited' : 'remove')}
                </foxy-internal-button>
              </div>
            `
          : ''}
      </div>
    `;
  }

  /** A choice's values: rows that open their own dialog, reordered as images are. */
  private __renderValues(
    modifier: ProductModifier,
    path: string,
    locked: boolean,
    error: (path: string) => string | undefined
  ) {
    const values = modifier.values ?? [];
    const reordering = this.__valuesReordering && !locked && values.length > 1;
    const setValues = (changed: ProductModifierValue[]) =>
      this.__draft && (this.__draft = { ...this.__draft, values: changed });

    return html`
      <div class="grid">
        <div class="leading-s mb-s flex items-center justify-between gap-s">
          <p class="font-medium text-body text-l" data-testid="modifier-values-title">
            ${this.t('values_label')}
          </p>
          ${values.length > 1 && !locked
            ? html`
                <foxy-internal-button
                  theme="tertiary-inline"
                  class="text-m"
                  data-testid="modifier-values-edit-toggle"
                  aria-pressed=${reordering ? 'true' : 'false'}
                  @click=${() => this.__setValuesReordering(!reordering)}
                >
                  ${this.t(reordering ? 'done' : 'reorder')}
                  ${inlineIcon(reordering ? 'done' : 'reorder', 'modifier-values-edit-toggle-icon')}
                </foxy-internal-button>
              `
            : ''}
        </div>
        <foxy-internal-summary-control
          infer=""
          data-testid="modifier-values"
          .label=${''}
          .helperText=${''}
          @dragover=${(evt: DragEvent) => {
            if (this.__valueFrom === null) return;
            evt.preventDefault();
            this.__valueOver = sortSlotAt(this.__firstValueRow, evt.clientY, values.length);
          }}
          @drop=${(evt: DragEvent) => {
            if (this.__valueFrom === null) return;
            evt.preventDefault();
            const from = this.__valueFrom;
            const to = sortSlotAt(this.__firstValueRow, evt.clientY, values.length);
            this.__endValueDrag();
            if (from !== to) setValues(move(values, from, to));
          }}
        >
          ${values.map((value, index) => {
            const name = value.label || value.value || this.t('new_value');
            if (reordering) return this.__renderSortableValue(value, name, index, values);
            const mistake = this.__mistakeAt(`${path}.values.${index}`, error);
            const row = html`
              <div
                class="pd-swipe-row"
                data-testid="modifier-value"
                data-invalid=${mistake ? 'true' : 'false'}
              >
                <button
                  type="button"
                  class="pd-row-button"
                  data-testid="modifier-value-open"
                  aria-haspopup="dialog"
                  ?disabled=${locked}
                  @click=${(evt: Event) => this.__openValue(index, evt.currentTarget)}
                >
                  <span class="truncate">${name}</span>
                  <span class="ml-auto text-s text-secondary" data-testid="modifier-value-details">
                    ${this.__valueDetails(value)}
                  </span>
                </button>
                ${mistake
                  ? html`<p class="text-xs text-error" data-testid="modifier-value-error">
                      ${mistake}
                    </p>`
                  : ''}
              </div>
            `;
            if (locked) return row;
            return html`
              <foxy-swipe-actions class="pd-swipe" data-testid="modifier-value-swipe">
                ${row}
                <foxy-internal-button
                  slot="action"
                  theme="primary error"
                  class="h-full rounded-none"
                  data-testid="modifier-value-remove"
                  aria-label=${this.t('remove_named', { name })}
                  @click=${() => setValues(values.filter((_, i) => i !== index))}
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
              data-testid="add-modifier-value"
              aria-haspopup="dialog"
              ?disabled=${locked || values.length >= LIMITS.values}
              @click=${(evt: Event) => this.__openValue(null, evt.currentTarget)}
            >
              <span class="text-primary font-medium">
                ${this.t('add_value')} ${inlineIcon('add', 'add-modifier-value-icon')}
              </span>
            </button>
          </div>
        </foxy-internal-summary-control>
        ${error(`${path}.values`)
          ? html`<p class="text-s text-error" data-testid="modifier-values-error">
              ${error(`${path}.values`)}
            </p>`
          : ''}
      </div>
    `;
  }

  /** A value's row while the values are reordered: the whole row is the drag handle. */
  private __renderSortableValue(
    value: ProductModifierValue,
    name: string,
    index: number,
    values: ProductModifierValue[]
  ) {
    const shift = sortShift(index, this.__valueFrom, this.__valueOver);
    const moveTo = async (to: number) => {
      if (to < 0 || to >= values.length || !this.__draft) return;
      this.__draft = { ...this.__draft, values: move(values, index, to) };
      await this.updateComplete;
      await this.__dialog?.updateComplete;
      this.__dialogRoot
        .querySelector<HTMLElement>(`[data-testid="modifier-value"][data-index="${to}"]`)
        ?.focus();
    };

    return html`
      <div
        class="pd-sortable ${this.__valueFrom === null ? '' : 'pd-sorting'} ${this.__valueFrom ===
        index
          ? 'pd-dragging'
          : ''}"
        style=${shift ? `transform: translateY(calc(${shift} * (100% + 1px)))` : ''}
        data-testid="modifier-value"
        data-index=${index}
        role="button"
        tabindex="0"
        aria-label=${`${name}. ${this.t('drag')}`}
        title=${this.t('drag')}
        draggable="true"
        @dragstart=${(evt: DragEvent) => {
          if (evt.dataTransfer) {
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
        <span class="truncate">${name}</span>
        <span class="ml-auto text-s text-secondary">${this.__valueDetails(value)}</span>
      </div>
    `;
  }

  // --- The value dialog ---

  private __renderValueDialog(locked: boolean) {
    const modifier = this.__draft;
    const value = this.__valueDraft;
    if (!modifier || !value) return html``;
    const isNew = this.__valueIndex === null;
    const index = this.__valueIndex ?? (modifier.values ?? []).length;
    const path = `modifiers.${this.__draftPosition}.values.${index}`;
    const error = this.__errorOf(this.__draftErrors());
    const set = (changed: ProductModifierValue) => (this.__valueDraft = changed);
    const enter = enterSaves(() => this.__valueDialog);

    return html`
      <div
        class="grid gap-m"
        data-testid="modifier-value-editor"
        @focusout=${this.__handleFocusOut}
      >
        <foxy-internal-summary-control
          infer=""
          data-testid="modifier-value-fields"
          .label=${''}
          .helperText=${''}
          @keydown=${enter}
        >
          ${summaryText({
            ns: this.ns,
            label: this.t('value_label'),
            placeholder: 'Yes',
            value: value.value,
            error: error(`${path}.value`),
            path: `${path}.value`,
            locked,
            testid: 'value-value',
            onChange: changed => set({ ...value, value: changed }),
          })}
          ${summaryText({
            ns: this.ns,
            label: this.t('value_display_label'),
            placeholder: value.value,
            value: value.label,
            error: error(`${path}.label`),
            path: `${path}.label`,
            locked,
            testid: 'value-label',
            onChange: label => set(withField(value, 'label', label)),
          })}
        </foxy-internal-summary-control>

        <foxy-internal-summary-control
          infer=""
          data-testid="modifier-value-amounts"
          .label=${''}
          .helperText=${''}
          @keydown=${enter}
        >
          ${summaryText({
            ns: this.ns,
            label: this.t('price_mod_label'),
            placeholder: '0.00',
            value: value.price_mod === undefined ? undefined : String(value.price_mod),
            error: error(`${path}.price_mod`),
            path: `${path}.price_mod`,
            locked,
            testid: 'price-mod',
            onChange: amount => set(withField(value, 'price_mod', amount)),
          })}
          ${summaryText({
            ns: this.ns,
            label: this.t('weight_mod_label'),
            placeholder: '0',
            value: value.weight_mod === undefined ? undefined : String(value.weight_mod),
            error: error(`${path}.weight_mod`),
            path: `${path}.weight_mod`,
            locked,
            testid: 'weight-mod',
            onChange: weight => set(withField(value, 'weight_mod', weight)),
          })}
        </foxy-internal-summary-control>

        <foxy-internal-summary-control
          infer=""
          data-testid="modifier-value-category"
          .label=${''}
          .helperText=${''}
          @keydown=${enter}
        >
          ${summaryText({
            ns: this.ns,
            label: this.t('category_code_label'),
            placeholder: '',
            value: value.category_code,
            error: error(`${path}.category_code`),
            path: `${path}.category_code`,
            locked,
            testid: 'value-category-code',
            onChange: code => set(withField(value, 'category_code', code)),
          })}
        </foxy-internal-summary-control>

        ${isNew
          ? ''
          : html`
              <div class="flex">
                <foxy-internal-button
                  theme="error"
                  data-testid="remove-modifier-value"
                  ?disabled=${locked}
                  @click=${() => {
                    const values = this.__draft?.values ?? [];
                    if (this.__draft) {
                      this.__draft = {
                        ...this.__draft,
                        values: values.filter((_, i) => i !== index),
                      };
                    }
                    this.__valueDraft = null;
                    void this.__valueDialog?.hide(true);
                  }}
                >
                  ${this.t('remove')}
                </foxy-internal-button>
              </div>
            `}
      </div>
    `;
  }

  // --- Opening and closing ---

  /**
   * Opens the modifier dialog: a new modifier, one of the product's own or its change to an
   * inherited one (`index` among the own), or an inherited one (`index` among the inherited).
   */
  private async __open(kind: DraftKind, index: number | null, opener: EventTarget | null) {
    this.__setValuesReordering(false);
    this.__draftKind = kind;
    if (kind === 'new') {
      this.__draft = { name: '', type: 'text' };
      this.__draftIndex = null;
      this.__draftBase = null;
    } else if (kind === 'inherited') {
      const base = this.inherited[index ?? -1];
      if (!base) return;
      this.__draft = copy(base);
      this.__draftIndex = null;
      this.__draftBase = base;
    } else {
      const own = this.__own[index ?? -1];
      if (!own || isRemoval(own)) return;
      this.__draft = copy(own);
      this.__draftIndex = index;
      this.__draftBase = null;
    }
    await this.updateComplete;
    const dialog = this.__dialog;
    if (dialog && !dialog.open) await dialog.show((opener as HTMLElement | null) ?? undefined);
  }

  /** Save and Create wait while the modifier has a mistake, and show all of them. */
  private __canSave(): boolean {
    const path = `modifiers.${this.__draftPosition}`;
    const wrong = this.__draftErrors().some(
      e => e.path === 'modifiers' || e.path === path || e.path.startsWith(`${path}.`)
    );
    if (wrong) this.__shown = [''];
    return !wrong;
  }

  /**
   * Save or Create puts the dialog's modifier in the form; anything else that closes it drops
   * it. A new one left as it was added isn't created, and an inherited one Save didn't change
   * isn't written here, so it keeps following what it inherits.
   */
  private __handleHide(cancelled: boolean) {
    const typed = this.__draft;
    const kind = this.__draftKind;
    const index = this.__draftIndex;
    const base = this.__draftBase;
    this.__draft = null;
    this.__draftBase = null;
    this.__setValuesReordering(false);
    if (cancelled || !typed) return;

    const modifier = asSaved(typed, kind === 'new');
    const own = this.__own;
    if (kind === 'new') {
      const untouched = !typed.name && !typed.label && !(typed.values ?? []).length;
      if (!untouched) this.__setOwn([...own, modifier]);
    } else if (kind === 'inherited') {
      if (base && canonical(modifier) !== canonical(base)) this.__setOwn([...own, modifier]);
    } else if (index !== null) {
      this.__setOwn(own.map((m, i) => (i === index ? modifier : m)));
    }
  }

  private async __openValue(index: number | null, opener: EventTarget | null) {
    const values = this.__draft?.values ?? [];
    this.__valueIndex = index;
    this.__valueDraft = index === null ? { value: '' } : { ...values[index] };
    await this.updateComplete;
    await this.__valueDialog?.show((opener as HTMLElement | null) ?? undefined);
    if (index === null) {
      const row = this.__valueRoot.querySelector<HTMLElement & { renderRoot?: ShadowRoot }>(
        '[data-testid="value-value"]'
      );
      await (row as unknown as { updateComplete?: Promise<unknown> } | null)?.updateComplete;
      row?.renderRoot?.querySelector('input')?.focus();
    }
  }

  private __canSaveValue(): boolean {
    const index = this.__valueIndex ?? (this.__draft?.values ?? []).length;
    const path = `modifiers.${this.__draftPosition}.values.${index}`;
    const wrong = this.__draftErrors().some(e => e.path === path || e.path.startsWith(`${path}.`));
    if (wrong && !isShown(path, this.__shown)) this.__shown = [...this.__shown, path];
    return !wrong;
  }

  /** Save or Create puts the value in the dialog's modifier; anything else drops it. */
  private __handleValueHide(cancelled: boolean) {
    const typed = this.__valueDraft;
    const index = this.__valueIndex;
    this.__valueDraft = null;
    this.__valueIndex = null;
    if (cancelled || !typed || !this.__draft) return;
    const value = valueAsSaved(typed);
    if (index === null && !value.value && !value.label) return;
    const values = this.__draft.values ?? [];
    this.__draft = {
      ...this.__draft,
      values: index === null ? [...values, value] : values.map((v, i) => (i === index ? value : v)),
    };
  }

  // --- Checks ---

  /**
   * What is wrong with the product's own modifiers with the dialog's modifier, and the value
   * dialog's value, in place, as Save would keep them.
   */
  private __draftErrors(): CatalogError[] {
    const draft = this.__draft;
    if (!draft) return [];
    const kind = this.__draftKind;
    let modifier = draft;
    const value = this.__valueDraft;
    if (value) {
      const values = draft.values ?? [];
      const at = this.__valueIndex;
      modifier = {
        ...draft,
        values: at === null ? [...values, value] : values.map((v, i) => (i === at ? value : v)),
      };
    }
    const saved = asSaved(modifier, kind === 'new');
    if (value) {
      const at = this.__valueIndex ?? (draft.values ?? []).length;
      saved.values = (saved.values ?? []).map((v, i) => (i === at ? valueAsSaved(v) : v));
    }

    const own = [...this.__own];
    const position = this.__draftPosition;
    own[position] = saved;
    const errors = validateModifiers(own, this.inherited, this.optionNames);
    // A new one named as an inherited one would change that one instead.
    if (kind === 'new' && this.inherited.some(m => m.name === saved.name)) {
      errors.push({ path: `modifiers.${position}.name`, code: 'v8n_name_inherited' });
    }
    return errors;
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

  /** The first mistake shown in a modifier or value, for its row. */
  private __mistakeAt(path: string, error: (path: string) => string | undefined) {
    const fields = ['name', 'label', 'type', 'max_length', 'price_mod', 'weight_mod', 'values'];
    const valueFields = ['value', 'label', 'price_mod', 'weight_mod', 'category_code'];
    const list = path.includes('.values.') ? valueFields : fields;
    return list.map(field => error(`${path}.${field}`)).find(Boolean);
  }

  private readonly __handleFocusOut = (evt: Event) => {
    const path = leftField(evt);
    if (!path) return;
    // Leaving the display name is done with the parameter name made from it, too.
    const paths = path.endsWith('.label') ? [path, path.replace(/\.label$/, '.name')] : [path];
    const added = paths.filter(p => !isShown(p, this.__shown));
    if (added.length) this.__shown = [...this.__shown, ...added];
  };

  // --- Reordering ---

  private __setReordering(on: boolean) {
    this.__reordering = on;
    if (!on) this.__endDrag();
  }

  private readonly __endDrag = () => {
    this.__from = null;
    this.__over = null;
  };

  private __setValuesReordering(on: boolean) {
    this.__valuesReordering = on;
    if (!on) this.__endValueDrag();
  }

  private readonly __endValueDrag = () => {
    this.__valueFrom = null;
    this.__valueOver = null;
  };

  /** Moves one of the product's own among the others, leaving changes and removals in place. */
  private __moveOwn(ownRows: Row[], from: number, to: number) {
    const slots = ownRows.map(row => (row as Row & { ownIndex: number }).ownIndex);
    const moved = move(slots, from, to);
    const own = this.__own;
    const result = [...own];
    slots.forEach((slot, k) => (result[slot] = own[moved[k]]));
    this.__setOwn(result);
  }

  // --- Helpers ---

  private __rows(inherited: ProductModifier[], own: Own[]): Row[] {
    const rows: Row[] = inherited.map(modifier => {
      const ownIndex = own.findIndex(m => m.name === modifier.name);
      if (ownIndex === -1) return { kind: 'inherited', modifier };
      const entry = own[ownIndex];
      if (isRemoval(entry)) return { kind: 'removed', modifier, ownIndex };
      return { kind: 'override', modifier: entry, ownIndex };
    });

    own.forEach((modifier, ownIndex) => {
      if (rows.some(row => 'ownIndex' in row && row.ownIndex === ownIndex)) return;
      if (isRemoval(modifier)) rows.push({ kind: 'stale', modifier, ownIndex });
      else rows.push({ kind: 'own', modifier, ownIndex });
    });

    return rows;
  }

  /** A line describing a modifier, such as "Choice: No thanks, Wrap it (+4.50)". */
  private __summary(modifier: ProductModifier): string {
    const amount = (item: { price_mod?: number | string }) =>
      item.price_mod !== undefined && Number(item.price_mod) !== 0
        ? ` (${Number(item.price_mod) > 0 ? '+' : ''}${item.price_mod})`
        : '';
    const parts =
      modifier.type === 'select'
        ? [
            this.t('summary_select', {
              values: (modifier.values ?? [])
                .map(v => `${v.label || v.value}${amount(v)}`)
                .join(', '),
            }),
          ]
        : [
            this.t('summary_text', { count: modifier.max_length ?? LIMITS.maxLengthDefault }) +
              amount(modifier),
          ];
    if (modifier.required) parts.push(this.t('summary_required'));
    return parts.join(' · ');
  }

  /** A value's price, weight and category, such as "Price +4.50 · Category GIFT". */
  private __valueDetails(value: ProductModifierValue): string {
    return [
      amountSummary(value, (key, options) => this.t(key, options)),
      value.category_code ? this.t('details_category', { code: value.category_code }) : '',
    ]
      .filter(Boolean)
      .join(' · ');
  }

  /** Where the dialog's modifier sits, or would, among the product's own. */
  private get __draftPosition(): number {
    return this.__draftIndex ?? this.__own.length;
  }

  private get __dialog(): InternalProductFormDialog | null {
    return this.renderRoot.querySelector('[data-testid="modifier-dialog"]');
  }

  private get __valueDialog(): InternalProductFormDialog | null {
    return this.renderRoot.querySelector('[data-testid="modifier-value-dialog"]');
  }

  private get __dialogRoot(): ShadowRoot {
    return (this.__dialog?.renderRoot ?? this.renderRoot) as ShadowRoot;
  }

  private get __valueRoot(): ShadowRoot {
    return (this.__valueDialog?.renderRoot ?? this.renderRoot) as ShadowRoot;
  }

  private get __firstOwnRow(): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>('[data-testid="modifier"][data-index]');
  }

  private get __firstValueRow(): HTMLElement | null {
    return this.__dialogRoot.querySelector<HTMLElement>('[data-testid="modifier-value"]');
  }

  private get __own(): Own[] {
    const form = this.nucleon as ProductForm | null;
    return form?.form.definition?.modifiers ?? [];
  }

  private __setOwn(modifiers: Own[]) {
    const form = this.nucleon as ProductForm | null;
    if (!form) return;
    const definition = { ...form.form.definition };
    if (modifiers.length) definition.modifiers = modifiers;
    else delete definition.modifiers;
    form.edit({ definition });
  }
}

function copy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

/** JSON with its keys in order, to tell whether two modifiers are the same. */
function canonical(value: unknown): string {
  const sort = (item: unknown): unknown => {
    if (Array.isArray(item)) return item.map(sort);
    if (item && typeof item === 'object') {
      return Object.fromEntries(
        Object.keys(item as Record<string, unknown>)
          .sort()
          .map(key => [key, sort((item as Record<string, unknown>)[key])])
      );
    }
    return item;
  };
  return JSON.stringify(sort(value));
}

/**
 * A modifier as the dialog's Save keeps it: rows hold what is typed, trimmed here, with the
 * maximum length and weight as numbers. A new one with no parameter name takes one made
 * from its name.
 */
function asSaved(typed: ProductModifier, isNew: boolean): ProductModifier {
  let modifier: ProductModifier = {
    ...typed,
    name: typed.name.trim(),
    ...(typed.label === undefined ? {} : { label: typed.label.trim() }),
  };
  if (isNew && !modifier.name) modifier.name = nameFromLabel(modifier.label ?? '');
  modifier = withField(modifier, 'label', modifier.label);
  if (modifier.type === 'text') {
    modifier = withField(
      modifier,
      'max_length',
      parseWeight(String(typed.max_length ?? '').trim())
    );
    modifier = withField(modifier, 'price_mod', String(typed.price_mod ?? '').trim());
    modifier = withField(
      modifier,
      'weight_mod',
      parseWeight(String(typed.weight_mod ?? '').trim())
    );
  }
  return modifier;
}

/** A value as the value dialog's Save keeps it. */
function valueAsSaved(typed: ProductModifierValue): ProductModifierValue {
  let value: ProductModifierValue = { ...typed, value: typed.value.trim() };
  value = withField(value, 'label', typed.label?.trim());
  value = withField(value, 'category_code', typed.category_code?.trim());
  value = withField(value, 'price_mod', String(typed.price_mod ?? '').trim());
  return withField(value, 'weight_mod', parseWeight(String(typed.weight_mod ?? '').trim()));
}

function changeType(modifier: ProductModifier, type: string): ProductModifier {
  const { name, label, required } = modifier;
  const base = withField(
    withField({ name } as ProductModifier, 'label', label),
    'required',
    required
  );
  if (type === 'select') return { ...base, type: 'select', values: [] };
  return { ...base, type: 'text' };
}
