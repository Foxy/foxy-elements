import type { TextAreaElement } from '@vaadin/vaadin-text-field/vaadin-text-area';
import type { PropertyDeclarations, TemplateResult } from 'lit-element';

import { InternalEditableControl } from '../InternalEditableControl/InternalEditableControl';
import { ifDefined } from 'lit-html/directives/if-defined';
import { classMap } from '../../../utils/class-map';
import { live } from 'lit-html/directives/live';
import { html } from 'lit-element';

/**
 * Internal control displaying a basic text area box.
 *
 * With `layout="summary-item"`, it is a row of a summary control: the label
 * on its own line and the text below it, the full width of the row. There,
 * Enter starts a new line rather than submitting the form.
 *
 * @since 1.17.0
 * @element foxy-internal-text-area-control
 */
export class InternalTextAreaControl extends InternalEditableControl {
  static get properties(): PropertyDeclarations {
    return {
      ...super.properties,
      layout: {},
      rows: { type: Number },
      __isErrorVisible: { attribute: false },
    };
  }

  layout: 'summary-item' | null = null;

  /** How many lines of text the summary item shows before it scrolls. */
  rows = 3;

  private __isErrorVisible = false;

  reportValidity(): void {
    this.__isErrorVisible = true;
    super.reportValidity();
  }

  renderControl(): TemplateResult {
    if (this.layout === 'summary-item') return this.__renderSummaryItemLayout();

    return html`
      <vaadin-text-area
        error-message=${ifDefined(this._errorMessage)}
        helper-text=${this.helperText}
        placeholder=${this.placeholder}
        label=${this.label}
        class="w-full"
        ?disabled=${this.disabled}
        ?readonly=${this.readonly}
        .checkValidity=${this._checkValidity}
        .value=${this._value}
        @keydown=${(evt: KeyboardEvent) => evt.key === 'Enter' && this.nucleon?.submit()}
        @input=${(evt: CustomEvent) => {
          const area = evt.currentTarget as TextAreaElement;
          this._value = area.value;
        }}
      >
      </vaadin-text-area>
    `;
  }

  protected get _value(): string {
    return (super._value as string | undefined) ?? '';
  }

  protected set _value(newValue: string) {
    super._value = newValue as unknown | undefined;
  }

  protected _handleHostClick(evt: MouseEvent): void {
    if (this.layout !== 'summary-item') return;
    const composedPath = evt.composedPath() as HTMLElement[];
    const noOp = new Set(['TEXTAREA', 'LABEL', 'BUTTON']);
    if (!composedPath.some(el => noOp.has(el.tagName))) {
      this.renderRoot.querySelector('textarea')?.focus();
      super._handleHostClick(evt);
    }
  }

  private __renderSummaryItemLayout() {
    return html`
      <div class="leading-xs grid gap-xs">
        <label class="text-m text-body mb-xs" for="input">${this.label}</label>

        <textarea
          placeholder=${this.placeholder}
          class=${classMap({
            'block w-full appearance-none bg-transparent transition-colors': true,
            'text-m rounded-s focus-outline-none': true,
            'text-secondary': this.readonly,
            'text-disabled': this.disabled,
            'font-medium': !this.readonly,
          })}
          style="resize: vertical; padding: 0; border: 0; margin: 0"
          rows=${this.rows}
          id="input"
          .value=${live(this._value)}
          ?disabled=${this.disabled}
          ?readonly=${this.readonly}
          @blur=${() => (this.__isErrorVisible = true)}
          @input=${(evt: Event) => {
            evt.stopPropagation();
            this._value = (evt.target as HTMLTextAreaElement).value;
          }}
        ></textarea>

        <div style="max-width: 32rem">
          <p class="text-xs text-secondary">${this.helperText}</p>
          <p
            class="text-xs text-error"
            ?hidden=${!this.__isErrorVisible || this.disabled || this.readonly}
          >
            ${this._errorMessage}
          </p>
        </div>
      </div>
    `;
  }
}
