import type { InternalProductFormDialog } from '../InternalProductFormDialog/InternalProductFormDialog';
import type { CSSResultArray, PropertyDeclarations, TemplateResult } from 'lit-element';
import type { ProductForm } from '../../ProductForm';

import { InternalControl } from '../../../../internal/InternalControl/InternalControl';
import { ResponsiveMixin } from '../../../../../mixins/responsive';
import { enterSaves, inlineIcon, isShown, leftField, summaryText } from '../fields';
import { labelStyles, rowStyles } from '../styles';
import { html } from 'lit-element';

type Properties = Record<string, string | string[]>;

/**
 * What the dialog edits: a name and its values, as typed. A single-value property edits the
 * first value only; the others stay in the draft, so switching back keeps them.
 */
type Draft = { name: string; multiple: boolean; values: string[] };

/**
 * A product's properties: fixed facts for its page and catalog, such as Material: Organic
 * cotton. A row each in a summary list. A row opens its property in a dialog that edits a
 * copy until Save or Create.
 *
 * @element foxy-internal-product-form-properties-control
 */
export class InternalProductFormPropertiesControl extends ResponsiveMixin(InternalControl) {
  static get properties(): PropertyDeclarations {
    return {
      ...super.properties,
      __shown: { attribute: false },
      __draft: { attribute: false },
    };
  }

  static get styles(): CSSResultArray {
    return [...super.styles, rowStyles, labelStyles];
  }

  /** What the merchant is done with, whose mistakes show: see `isShown`. */
  private __shown: string[] = [];

  /** The property the dialog edits, apart from the form until Save or Create. */
  private __draft: Draft | null = null;

  /** The name the draft started with; null when Save adds it. */
  private __draftName: string | null = null;

  renderControl(): TemplateResult {
    const locked = this.disabled || this.readonly;

    return html`
      <!-- Collapsed until opened, as Tags and other lists in the form are. -->
      <foxy-internal-summary-control
        infer=""
        layout="details"
        data-testid="properties"
        .label=${this.t('label')}
        .helperText=${this.t('helper_text')}
        .count=${Object.keys(this.__properties).length}
      >
        ${Object.entries(this.__properties).map(([name, value]) => {
          const row = html`
            <div class="pd-swipe-row" data-testid="property" data-name=${name}>
              <button
                type="button"
                class="pd-row-button"
                data-testid="property-open"
                aria-haspopup="dialog"
                ?disabled=${locked}
                @click=${(evt: Event) => this.__open(name, evt.currentTarget)}
              >
                <!-- As a two-line card is: stacked and wrapping when narrow, one line when wide. -->
                <span
                  class="block flex-1 min-w-0 text-m leading-xs sm-flex sm-items-center sm-justify-between"
                  style="gap: 0.75rem; white-space: normal"
                >
                  <!-- The name keeps its width; the values give way. -->
                  <span
                    class="block font-medium truncate sm-flex-shrink-0"
                    style="max-width: 100%"
                    data-testid="property-name"
                    >${name}</span
                  >
                  <span
                    class="block min-w-0 text-secondary text-s sm-text-m sm-truncate"
                    style="overflow-wrap: anywhere"
                    data-testid="property-values"
                  >
                    ${([] as string[]).concat(value).join(', ')}
                  </span>
                </span>
              </button>
            </div>
          `;
          if (locked) return row;
          return html`
            <foxy-swipe-actions class="pd-swipe" data-testid="property-swipe">
              ${row}
              <foxy-internal-button
                slot="action"
                theme="primary error"
                class="h-full rounded-none"
                data-testid="property-remove"
                aria-label=${this.t('remove_named', { name })}
                @click=${() => this.__remove(name)}
              >
                ${this.t('remove')}
              </foxy-internal-button>
            </foxy-swipe-actions>
          `;
        })}
        ${locked
          ? ''
          : html`
              <div>
                <button
                  type="button"
                  class="pd-row-button"
                  data-testid="add-property"
                  aria-haspopup="dialog"
                  @click=${(evt: Event) => this.__open(null, evt.currentTarget)}
                >
                  <span class="text-primary font-medium">
                    ${this.t('add_property')} ${inlineIcon('add', 'add-property-icon')}
                  </span>
                </button>
              </div>
            `}
      </foxy-internal-summary-control>

      <foxy-internal-product-form-dialog
        infer=""
        data-testid="property-dialog"
        header=${this.__draftName === null ? 'new_property' : 'property_header'}
        save-key=${this.__draftName === null ? 'create' : 'save'}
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

  private __renderDialog(locked: boolean) {
    const draft = this.__draft;
    if (!draft) return html``;
    const errors = this.__errors();
    const error = (path: string): string | undefined => {
      const found = errors.find(e => e.path === path);
      if (!found) return undefined;
      // A wrong name shows at once; a missing one only once the merchant is done with it.
      const missing = found.code.endsWith('_required');
      return missing && !isShown(path, this.__shown) ? undefined : this.t(found.code);
    };
    const set = (changed: Draft) => (this.__draft = changed);

    return html`
      <div class="grid gap-m" data-testid="property-editor" @focusout=${this.__handleFocusOut}>
        <foxy-internal-summary-control
          infer=""
          data-testid="property-fields"
          .label=${''}
          .helperText=${''}
          @keydown=${enterSaves(() => this.__dialog)}
        >
          ${summaryText({
            ns: this.ns,
            label: this.t('name_label'),
            placeholder: 'Material',
            value: draft.name,
            error: error('name'),
            path: 'name',
            locked,
            testid: 'property-name-field',
            onChange: name => set({ ...draft, name }),
          })}
          <foxy-internal-select-control
            layout="summary-item"
            ns=${this.ns}
            data-testid="property-format"
            .label=${this.t('format_label')}
            .helperText=${''}
            .options=${[
              { rawLabel: this.t('format_single'), value: 'single' },
              { rawLabel: this.t('format_multiple'), value: 'multiple' },
            ]}
            .getValue=${() => (draft.multiple ? 'multiple' : 'single')}
            .setValue=${(format: string) => set({ ...draft, multiple: format === 'multiple' })}
            ?disabled=${locked}
          >
          </foxy-internal-select-control>
        </foxy-internal-summary-control>

        ${draft.multiple
          ? ''
          : html`
              <!-- A single value sits in a group of its own, as the list of values does. -->
              <foxy-internal-summary-control
                infer=""
                data-testid="property-single-value"
                .label=${''}
                .helperText=${''}
                @keydown=${enterSaves(() => this.__dialog)}
              >
                ${summaryText({
                  ns: this.ns,
                  label: this.t('value_label'),
                  placeholder: 'Organic cotton',
                  value: draft.values[0] ?? '',
                  error: undefined,
                  path: 'values.0',
                  locked,
                  testid: 'property-value',
                  onChange: value => set({ ...draft, values: [value, ...draft.values.slice(1)] }),
                })}
              </foxy-internal-summary-control>
            `}
        ${draft.multiple
          ? html`
              <!-- The shared list: add by typing, edit in place, drag to reorder; a value may repeat. -->
              <foxy-internal-editable-list-control
                ns=${this.ns}
                data-testid="property-value-list"
                simple-value
                sortable
                allow-duplicates
                editable-items
                .label=${''}
                .helperText=${''}
                .placeholder=${this.t('add_value')}
                .getValue=${() => draft.values}
                .setValue=${(values: string[]) => set({ ...draft, values })}
                ?disabled=${locked}
              >
              </foxy-internal-editable-list-control>
            `
          : ''}
        ${this.__draftName === null
          ? ''
          : html`
              <div class="flex">
                <foxy-internal-button
                  theme="error"
                  data-testid="remove-property"
                  ?disabled=${locked}
                  @click=${() => {
                    const name = this.__draftName;
                    this.__draft = null;
                    if (name !== null) this.__remove(name);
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

  // --- Opening and closing ---

  /** Opens the dialog on the property called `name`, or on a new one. */
  private async __open(name: string | null, opener: EventTarget | null) {
    const value = name === null ? undefined : this.__properties[name];
    if (name !== null && value === undefined) return;
    this.__shown = [];
    this.__draftName = name;
    this.__draft = {
      name: name ?? '',
      // Stored as a list, it's a multi-value property, even with one value.
      multiple: Array.isArray(value),
      values: ([] as string[]).concat(value ?? []).filter(Boolean),
    };
    await this.updateComplete;
    const dialog = this.__dialog;
    if (dialog && !dialog.open) await dialog.show((opener as HTMLElement | null) ?? undefined);
  }

  /** Save and Create wait while the property has a mistake, and show all of them. */
  private __canSave(): boolean {
    const wrong = this.__errors().length > 0;
    if (wrong) this.__shown = [''];
    return !wrong;
  }

  /** Save or Create puts the dialog's property in the form; anything else drops it. */
  private __handleHide(cancelled: boolean) {
    const typed = this.__draft;
    const name = this.__draftName;
    this.__draft = null;
    this.__draftName = null;
    if (cancelled || !typed) return;

    const saved = asSaved(typed);
    // A multi-value one is stored as a list. No value left stores an empty one: a
    // property may be just its name.
    const stored = saved.multiple && saved.values.length ? saved.values : saved.values[0] ?? '';
    const properties = this.__properties;
    if (name === null) {
      if (!saved.name && !saved.values.length) return;
      this.__setProperties({ ...properties, [saved.name]: stored });
    } else {
      this.__setProperties(
        Object.fromEntries(
          Object.entries(properties).map(([key, value]) =>
            key === name ? [saved.name, stored] : [key, value]
          )
        )
      );
    }
  }

  private __remove(name: string) {
    this.__setProperties(
      Object.fromEntries(Object.entries(this.__properties).filter(([key]) => key !== name))
    );
  }

  // --- Checks ---

  /** What is wrong with the dialog's property, as Save would keep it. */
  private __errors(): { path: string; code: string }[] {
    if (!this.__draft) return [];
    const saved = asSaved(this.__draft);
    const errors: { path: string; code: string }[] = [];
    const taken = Object.keys(this.__properties).some(
      key => key !== this.__draftName && key.toLowerCase() === saved.name.toLowerCase()
    );
    if (!saved.name) errors.push({ path: 'name', code: 'v8n_name_required' });
    else if (taken) errors.push({ path: 'name', code: 'v8n_name_taken' });
    return errors;
  }

  private readonly __handleFocusOut = (evt: Event) => {
    const field = leftField(evt)?.split('.')[0];
    if (field && !isShown(field, this.__shown)) this.__shown = [...this.__shown, field];
  };

  private get __dialog(): InternalProductFormDialog | null {
    return this.renderRoot.querySelector('[data-testid="property-dialog"]');
  }

  private get __properties(): Properties {
    const form = this.nucleon as ProductForm | null;
    return form?.form.definition?.properties ?? {};
  }

  private __setProperties(properties: Properties) {
    const form = this.nucleon as ProductForm | null;
    if (!form) return;
    const definition = { ...form.form.definition };
    if (Object.keys(properties).length) definition.properties = properties;
    else delete definition.properties;
    form.edit({ definition });
  }
}

/** The draft as Save keeps it: trimmed, without empty values. */
function asSaved(draft: Draft): Draft {
  const values = draft.multiple ? draft.values : draft.values.slice(0, 1);
  return {
    name: draft.name.trim(),
    multiple: draft.multiple,
    values: values.map(v => v.trim()).filter(Boolean),
  };
}
