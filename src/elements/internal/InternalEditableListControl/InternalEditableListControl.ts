import type { CSSResultArray, PropertyDeclarations, TemplateResult } from 'lit-element';
import type { Item, Option, Unit } from './types';

import { InternalEditableControl } from '../InternalEditableControl/InternalEditableControl';
import { html, css, svg } from 'lit-element';
import { classMap } from '../../../utils/class-map';
import { repeat } from 'lit-html/directives/repeat';
import { spread } from '@open-wc/lit-helpers';
import { live } from 'lit-html/directives/live';

export class InternalEditableListControl extends InternalEditableControl {
  static get properties(): PropertyDeclarations {
    return {
      ...super.properties,
      inputParams: { attribute: false },
      simpleValue: { type: Boolean, attribute: 'simple-value' },
      options: { type: Array },
      layout: {},
      units: { type: Array },
      range: {},
      sortable: { type: Boolean },
      allowDuplicates: { type: Boolean, attribute: 'allow-duplicates' },
      editableItems: { type: Boolean, attribute: 'editable-items' },
      __dropTarget: { attribute: false },
      __isErrorVisible: { attribute: false },
      __newItem: { attribute: false },
    };
  }

  static get styles(): CSSResultArray {
    return [
      ...super.styles,
      css`
        div:has(> select) {
          position: relative;
        }

        div:has(> select)::after {
          content: ' ';
          position: absolute;
          top: 50%;
          margin-top: -2px;
          right: 10px;
          width: 0;
          height: 0;
          border-left: 5px solid transparent;
          border-right: 5px solid transparent;
          border-top: 5px solid currentColor;
        }
      `,
    ];
  }

  inputParams: Record<string, unknown> = {};

  simpleValue = false;

  options: Option[] = [];

  layout: 'standalone' | 'summary-item' | null = null;

  units: Unit[] = [];

  range: null | 'optional' = null;

  /** Shows a drag handle on each item and lets users reorder items. */
  sortable = false;

  /** Lets users add a value that is already in the list. */
  allowDuplicates = false;

  /**
   * Lets users change an item's value in place. A change applies on Enter or when the field
   * loses focus; clearing it removes the item, and a value already in the list is undone
   * unless duplicates are allowed. Items with a label stay read-only.
   */
  editableItems = false;

  private __dragIndex: number | null = null;

  private __dropTarget: number | null = null;

  private __isErrorVisible = false;

  private __newItem = '';

  render(): TemplateResult {
    const isSummaryItem = this.layout === 'summary-item';
    const isInteractive = !this.disabled && !this.readonly;

    // A summary list's rows: padded alike, a line tall, 1px apart. Their buttons fit the line.
    const rowPadding = 'calc(0.625em + (var(--lumo-border-radius) / 4) - 1px)';
    const lineSize = isSummaryItem ? '' : 'width: 1.25em; height: 1.25em';

    const deleteButtonClass = classMap({
      'transition-colors flex-shrink-0': true,
      'w-xs h-xs rounded-s ring-inset': isSummaryItem,
      'rounded-full': !isSummaryItem,
      'focus-outline-none focus-ring-2 ring-error-50': true,
      'text-tertiary hover-text-error': !this.disabled,
      'hover-bg-error-10': isSummaryItem && !this.disabled,
      'cursor-default text-disabled': this.disabled,
      'flex items-center justify-center': !this.readonly,
      'hidden': this.readonly,
    });

    const itemClass = classMap({
      'transition-colors flex items-center': true,
      'text-secondary': this.readonly,
      'text-disabled': this.disabled,
      'border border-contrast-10 rounded-s': isSummaryItem,
      'leading-xs bg-contrast-5': !isSummaryItem,
    });

    const isSortable = this.sortable && isInteractive && this._value.length > 1;

    const entries = this._value.map((item, index) => ({ item, index }));
    if (isSortable && this.__dragIndex !== null && this.__dropTarget !== null) {
      entries.splice(this.__dropTarget, 0, ...entries.splice(this.__dragIndex, 1));
    }

    const moveItem = (from: number, to: number) => {
      const newValue = [...this._value];
      newValue.splice(to, 0, ...newValue.splice(from, 1));
      this._value = newValue;
    };

    const endDrag = () => {
      this.__dragIndex = null;
      this.__dropTarget = null;
    };

    const handleClass = classMap({
      'mr-s rounded-s flex-shrink-0 flex items-center justify-center cursor-grab': true,
      'w-xs h-xs': isSummaryItem,
      'text-tertiary hover-text-body transition-colors': true,
      'focus-outline-none focus-ring-2 ring-inset ring-primary-50': true,
    });

    const isAddButtonDisabled = this.disabled || !this.__newItem;

    const addItem = (split = false) => {
      const newValue = [...this._value];
      const splitBy = split && this.__newItem.includes(',') ? ',' : '\n';
      const unit = this.renderRoot.querySelector('select')?.value;

      this.__newItem
        .split(splitBy)
        .map(code => code.trim())
        .filter(code => code.length > 0)
        .forEach(value => {
          if (this.allowDuplicates || !newValue.some(item => item.value === value)) {
            newValue.push({ value, unit });
          }
        });

      this._value = newValue;
      this.__newItem = '';
    };

    return html`
      <div class="mb-s" ?hidden=${!this.label && !this.helperText}>
        <div class=${classMap({ 'font-medium text-l': !isSummaryItem })}>${this.label}</div>
        <div
          class=${classMap({
            'text-secondary': true,
            'text-xs': isSummaryItem,
            'text-s': !isSummaryItem,
          })}
          ?hidden=${!this.helperText}
        >
          ${this.helperText}
        </div>
      </div>

      <div
        class=${classMap({
          'rounded overflow-hidden grid': !isSummaryItem,
          'mt-s': isSummaryItem,
        })}
        style=${isSummaryItem ? '' : 'gap: 1px'}
      >
        <ol
          class=${classMap({
            'transition-colors font-medium': true,
            'grid': !isSummaryItem,
            'hidden': !isSummaryItem && this._value.length === 0,
            'flex flex-wrap gap-s': isSummaryItem,
          })}
          style=${isSummaryItem ? '' : 'gap: 1px'}
        >
          ${repeat(
            entries,
            ({ item, index }) => (this.allowDuplicates ? index : item.value),
            ({ item, index }, position) => {
              return html`
                <li
                  class=${itemClass}
                  style="${isSummaryItem
                    ? `padding-left: ${rowPadding}`
                    : `padding: ${rowPadding}`};${isSortable && this.__dragIndex === index
                    ? ' opacity: 0.4'
                    : ''}"
                  @dragover=${(evt: DragEvent) => {
                    if (this.__dragIndex === null) return;
                    evt.preventDefault();
                    this.__dropTarget = position;
                  }}
                  @drop=${(evt: DragEvent) => {
                    if (this.__dragIndex === null) return;
                    evt.preventDefault();
                    moveItem(this.__dragIndex, position);
                    endDrag();
                  }}
                >
                  ${isSortable
                    ? html`
                        <span
                          data-testid="handle"
                          role="button"
                          tabindex="0"
                          draggable="true"
                          aria-label=${this.t('drag')}
                          title=${this.t('drag')}
                          class=${handleClass}
                          style=${lineSize}
                          @dragstart=${(evt: DragEvent) => {
                            const li = (evt.currentTarget as HTMLElement).closest('li');
                            evt.dataTransfer?.setData('text/plain', String(index));
                            if (evt.dataTransfer) evt.dataTransfer.effectAllowed = 'move';
                            if (li) evt.dataTransfer?.setDragImage(li, 16, 16);
                            this.__dragIndex = index;
                          }}
                          @dragend=${endDrag}
                          @keydown=${async (evt: KeyboardEvent) => {
                            const steps: Record<string, number> = {
                              ArrowUp: -1,
                              ArrowLeft: -1,
                              ArrowDown: 1,
                              ArrowRight: 1,
                            };

                            const step = steps[evt.key];
                            if (!step) return;
                            const to = index + step;
                            evt.preventDefault();
                            if (to < 0 || to >= this._value.length) return;

                            moveItem(index, to);
                            // Setting the value doesn't re-render this control by itself, and the
                            // handle to focus must already be at its new position.
                            this.requestUpdate();
                            await this.updateComplete;
                            const handles =
                              this.renderRoot.querySelectorAll<HTMLElement>(
                                '[data-testid="handle"]'
                              );
                            handles[to]?.focus();
                          }}
                        >
                          <svg
                            viewBox="0 0 16 16"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="2"
                            stroke-linecap="round"
                            aria-hidden="true"
                            style="width: 1em; height: 1em"
                          >
                            <path d="M6 4h.01M10 4h.01M6 8h.01M10 8h.01M6 12h.01M10 12h.01" />
                          </svg>
                        </span>
                      `
                    : ''}
                  ${this.editableItems && isInteractive && item.label === undefined
                    ? html`
                        <input
                          class="flex-1 min-w-0 mr-s bg-transparent appearance-none font-medium focus-outline-none"
                          data-testid="item-input"
                          aria-label=${item.value}
                          .value=${live(item.value)}
                          @input=${(evt: Event) => evt.stopPropagation()}
                          @keydown=${(evt: KeyboardEvent) => {
                            if (evt.key === 'Enter') (evt.currentTarget as HTMLInputElement).blur();
                          }}
                          @change=${(evt: Event) => {
                            evt.stopPropagation();
                            const input = evt.currentTarget as HTMLInputElement;
                            const newValue = input.value.trim();
                            const taken = this._value.some(
                              (other, i) => i !== index && other.value === newValue
                            );
                            if (!newValue) {
                              this._value = this._value.filter((_, i) => i !== index);
                            } else if (taken && !this.allowDuplicates) {
                              input.value = item.value;
                            } else {
                              this._value = this._value.map((other, i) =>
                                i === index ? { ...other, value: newValue } : other
                              );
                            }
                          }}
                        />
                      `
                    : html`<div class="flex-1 mr-s">${item.label ?? item.value}</div>`}

                  <button
                    aria-label=${this.t('delete')}
                    class=${deleteButtonClass}
                    style=${isSummaryItem ? '' : 'width: 1em; height: 1em'}
                    ?disabled=${this.disabled}
                    @click=${() => {
                      this._value = this._value.filter((_, i) => i !== index);
                    }}
                  >
                    ${isSummaryItem
                      ? html`<iron-icon icon="lumo:cross" class="icon-inline text-xl"></iron-icon>`
                      : // The same × as a summary text row's clear button, at the same size.
                        svg`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" style="width: 1em; height: 1em; transform: scale(1.25); margin-right: -0.16em"><path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" /></svg>`}
                  </button>
                </li>
              `;
            }
          )}
        </ol>

        <div
          style=${isSummaryItem ? `padding-left: ${rowPadding}` : `padding: ${rowPadding}`}
          class=${classMap({
            'transition-colors flex items-center gap-xs': true,
            'h-m': isSummaryItem,
            'leading-xs': !isSummaryItem,
            'focus-within-ring-2 focus-within-ring-inset focus-within-ring-primary-50':
              !isSummaryItem,
            'bg-contrast-5 hover-bg-contrast-10': !isSummaryItem && isInteractive,
            'bg-contrast-5': !isSummaryItem && this.disabled,
            'flex': !this.readonly,
            'hidden': this.readonly,
            'rounded-s border border-contrast-10': isSummaryItem,
            'mt-s': isSummaryItem && this._value.length > 0,
          })}
        >
          ${this.range
            ? html`
                <foxy-i18n infer="" class="text-disabled font-medium" key="range_from"> </foxy-i18n>

                <input
                  placeholder=${this.placeholder}
                  class=${classMap({
                    'bg-transparent appearance-none font-medium focus-outline-none': true,
                    'h-m': isSummaryItem,
                    'text-disabled': this.disabled,
                  })}
                  list="list"
                  ...=${spread(this.inputParams)}
                  .value=${live(this.__newItem.split('..')[0] ?? '')}
                  ?disabled=${this.disabled}
                  ?readonly=${this.readonly}
                  @keydown=${(evt: KeyboardEvent) => evt.key === 'Enter' && addItem()}
                  @change=${(evt: Event) => evt.stopPropagation()}
                  @input=${(evt: InputEvent) => {
                    const newFrom = (evt.currentTarget as HTMLInputElement).value.trim();
                    const oldTo = this.__newItem.split('..')[1] ?? '';
                    this.__newItem = oldTo ? `${newFrom}..${oldTo}` : newFrom;
                  }}
                  @paste=${(evt: ClipboardEvent) => {
                    evt.preventDefault();

                    const newFrom = evt.clipboardData?.getData('text') ?? '';
                    const oldTo = this.__newItem.split('..')[1] ?? '';
                    this.__newItem = oldTo ? `${newFrom}..${oldTo}` : newFrom;

                    addItem();
                  }}
                  @blur=${() => {
                    this.__isErrorVisible = true;
                  }}
                />

                <foxy-i18n infer="" class="text-disabled font-medium" key="range_to"></foxy-i18n>

                <input
                  placeholder=${this.placeholder}
                  class=${classMap({
                    'bg-transparent appearance-none font-medium focus-outline-none': true,
                    'h-m': isSummaryItem,
                    'text-disabled': this.disabled,
                  })}
                  list="list"
                  ...=${spread(this.inputParams)}
                  .value=${live(this.__newItem.split('..')[1] ?? '')}
                  ?disabled=${this.disabled}
                  ?readonly=${this.readonly}
                  @keydown=${(evt: KeyboardEvent) => evt.key === 'Enter' && addItem()}
                  @change=${(evt: Event) => evt.stopPropagation()}
                  @input=${(evt: InputEvent) => {
                    const newTo = (evt.currentTarget as HTMLInputElement).value.trim();
                    const oldFrom = this.__newItem.split('..')[0] ?? '';
                    this.__newItem = oldFrom ? `${oldFrom}..${newTo}` : newTo;
                  }}
                  @paste=${(evt: ClipboardEvent) => {
                    evt.preventDefault();

                    const newTo = evt.clipboardData?.getData('text') ?? '';
                    const oldFrom = this.__newItem.split('..')[0] ?? '';
                    this.__newItem = oldFrom ? `${oldFrom}..${newTo}` : newTo;

                    addItem();
                  }}
                  @blur=${() => {
                    this.__isErrorVisible = true;
                  }}
                />
              `
            : html`
                <input
                  placeholder=${this.placeholder}
                  class=${classMap({
                    'w-full bg-transparent appearance-none font-medium focus-outline-none': true,
                    'h-m': isSummaryItem,
                    'text-disabled': this.disabled,
                  })}
                  list="list"
                  ...=${spread(this.inputParams)}
                  .value=${live(this.__newItem)}
                  ?disabled=${this.disabled}
                  ?readonly=${this.readonly}
                  @keydown=${(evt: KeyboardEvent) => evt.key === 'Enter' && addItem()}
                  @change=${(evt: Event) => evt.stopPropagation()}
                  @input=${(evt: InputEvent) => {
                    this.__newItem = (evt.currentTarget as HTMLInputElement).value.trim();
                  }}
                  @paste=${(evt: ClipboardEvent) => {
                    evt.preventDefault();
                    this.__newItem = evt.clipboardData?.getData('text') ?? '';
                    if (this.__newItem.includes('\n') || this.__newItem.includes(','))
                      addItem(true);
                  }}
                  @blur=${() => {
                    this.__isErrorVisible = true;
                    addItem();
                  }}
                />
              `}

          <div
            class=${classMap({
              'relative': true,
              'hover-text-base focus-within-text-primary-contrast': !this.disabled,
              'text-disabled': this.disabled,
            })}
            ?hidden=${this.units.length === 0}
          >
            <select
              style="min-width: 8rem"
              class=${classMap({
                'transition-colors rounded-s mx-xs px-s': true,
                'bg-contrast-5 appearance-none h-xs font-medium focus-outline-none': true,
                'hover-bg-contrast focus-bg-primary': !this.disabled,
              })}
              ?disabled=${this.disabled}
            >
              ${this.units.map(({ label, value }) => {
                return html`<option value=${value}>${label ?? value}</option>`;
              })}
            </select>
          </div>

          <datalist id="list">
            ${this.options.map(({ label, value }) => {
              if (this._value.some(item => item.value === value)) return;
              return html`<option value=${value}>${label ?? value}</option>`;
            })}
          </datalist>

          <div
            class=${classMap({ 'ml-auto': true, 'mr-xs': isSummaryItem })}
            ?hidden=${!this.__newItem}
          >
            <button
              aria-label=${this.t('submit')}
              style=${lineSize}
              class=${classMap({
                'flex-shrink-0 ring-inset ring-success-50 focus-outline-none': true,
                'w-xs h-xs': isSummaryItem,
                'flex items-center justify-center rounded-s transition-colors': true,
                'bg-contrast-5 text-disabled cursor-default': isAddButtonDisabled,
                'bg-contrast-5 text-body cursor-pointer': !isAddButtonDisabled,
                'hover-bg-success hover-text-success-contrast': !isAddButtonDisabled,
                'focus-ring-2': !isAddButtonDisabled,
              })}
              ?disabled=${isAddButtonDisabled}
              @click=${addItem}
            >
              <iron-icon icon="lumo:plus" class="icon-inline text-l"></iron-icon>
            </button>
          </div>
        </div>
      </div>

      <div
        class=${classMap({
          'mt-s leading-xs text-error': true,
          'text-xs': isSummaryItem,
          'text-s': !isSummaryItem,
        })}
        ?hidden=${!this.__isErrorVisible || !this._errorMessage || this.disabled || this.readonly}
      >
        ${this._errorMessage}
      </div>
    `;
  }

  protected get _value(): Item[] {
    const value = super._value;
    if (this.simpleValue) return ((value as string[]) ?? []).map(value => ({ value }));
    return (value ?? []) as Item[];
  }

  protected set _value(newValue: Item[]) {
    if (this.simpleValue) {
      super._value = newValue.map(({ value }) => value);
    } else {
      super._value = newValue;
    }
  }
}
