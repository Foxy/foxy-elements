import type { CSSResultArray, PropertyDeclarations, TemplateResult } from 'lit-element';
import type { TextFieldElement } from '@vaadin/vaadin-text-field';

import { InternalEditableControl } from '../InternalEditableControl/InternalEditableControl';
import { html, css, svg } from 'lit-element';
import { ifDefined } from 'lit-html/directives/if-defined';
import { classMap } from '../../../utils/class-map';
import { live } from 'lit-html/directives/live';

/**
 * Internal control displaying a basic text box.
 *
 * @since 1.17.0
 * @element foxy-internal-text-control
 */
export class InternalTextControl extends InternalEditableControl {
  static get properties(): PropertyDeclarations {
    return {
      ...super.properties,
      helperTextAsTooltip: { type: Boolean, attribute: 'helper-text-as-tooltip' },
      layout: {},
      prefix: {},
      suffix: {},
      __isErrorVisible: { attribute: false },
    };
  }

  static get styles(): CSSResultArray {
    return [
      super.styles,
      css`
        input::-webkit-contacts-auto-fill-button {
          visibility: hidden;
          display: none !important;
          pointer-events: none;
          position: absolute;
          right: 0;
        }
      `,
    ];
  }

  /**
   * In the `summary-item` layout, puts the helper text behind a (?) icon at
   * the end of the row instead of under it.
   */
  helperTextAsTooltip = false;

  layout: 'summary-item' | 'standalone' | 'pill' | null = null;

  prefix: string | null = null;

  suffix: string | null = null;

  private __isErrorVisible = false;

  reportValidity(): void {
    this.__isErrorVisible = true;
    super.reportValidity();
  }

  renderControl(): TemplateResult {
    if (this.layout === 'summary-item') return this.__renderSummaryItemLayout();
    if (this.layout === 'pill') return this.__renderPillLayout();

    return html`
      <vaadin-text-field
        error-message=${ifDefined(this._errorMessage)}
        helper-text=${this.helperText}
        placeholder=${this.placeholder}
        label=${this.label}
        class="w-full"
        ?clear-button-visible=${!this.suffix}
        ?disabled=${this.disabled}
        ?readonly=${this.readonly}
        .checkValidity=${this._checkValidity}
        .value=${this._value}
        @keydown=${(evt: KeyboardEvent) => evt.key === 'Enter' && this.nucleon?.submit()}
        @input=${(evt: CustomEvent) => {
          const field = evt.currentTarget as TextFieldElement;
          this._value = field.value;
        }}
      >
        ${this.prefix ? html`<div slot="prefix">${this.prefix}</div>` : ''}
        ${this.suffix ? html`<div class="pr-s font-medium" slot="suffix">${this.suffix}</div>` : ''}
      </vaadin-text-field>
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
    const noOp = new Set(['INPUT', 'LABEL', 'BUTTON']);
    const isHelp = composedPath.some(el => el.id === 'help');
    if (!isHelp && !composedPath.some(el => noOp.has(el.tagName))) {
      this.renderRoot.querySelector('input')?.focus();
      super._handleHostClick(evt);
    }
  }

  private __renderSummaryItemLayout() {
    const tooltip = this.helperTextAsTooltip && !!this.helperText;

    return html`
      <div class="leading-xs">
        <div class="flex items-center gap-xs">
          <label class="text-m text-body flex-1 whitespace-nowrap" for="input">${this.label}</label>

          ${this.prefix ? html`<div>${this.prefix}</div>` : ''}

          <input
            placeholder=${this.placeholder}
            class=${classMap({
              'w-full appearance-none text-right bg-transparent transition-colors': true,
              'text-m rounded-s focus-outline-none': true,
              'text-secondary': this.readonly,
              'text-disabled': this.disabled,
              'font-medium': !this.readonly,
            })}
            type="text"
            id="input"
            .value=${live(this._value)}
            ?disabled=${this.disabled}
            ?readonly=${this.readonly}
            @keydown=${(evt: KeyboardEvent) => evt.key === 'Enter' && this.nucleon?.submit()}
            @blur=${() => (this.__isErrorVisible = true)}
            @input=${(evt: Event) => {
              evt.stopPropagation();
              this._value = (evt.target as HTMLInputElement).value;
            }}
          />

          ${this.suffix ? html`<div class="font-medium text-secondary">${this.suffix}</div>` : ''}

          <button
            aria-label=${this.t('clear')}
            class=${classMap({
              'flex-shrink-0 rounded-full transition-colors': true,
              'focus-outline-none focus-ring-2 focus-ring-primary-50': true,
              'cursor-pointer text-tertiary hover-text-body': !this.disabled,
              'cursor-default text-disabled': this.disabled,
            })}
            style="width: 1em; height: 1em;"
            ?disabled=${this.disabled}
            ?hidden=${this.readonly || !this._value}
            @click=${() => {
              this._value = '';
              this.dispatchEvent(new CustomEvent('clear'));
            }}
          >
            ${svg`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" style="width: 1em; height: 1em; transform: scale(1.25); margin-right: -0.16em"><path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" /></svg>`}
          </button>

          ${tooltip ? this.__renderHelp() : ''}
        </div>

        <div style="max-width: 32rem">
          <p class="text-xs text-secondary" ?hidden=${tooltip}>${this.helperText}</p>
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

  /** The (?) icon and its tooltip, as in the switch control. */
  private __renderHelp() {
    return html`
      <div
        class="transition-colors text-tertiary flex-shrink-0 cursor-pointer hover-text-body"
        id="help"
      >
        ${svg`<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" style="width: calc(1em * var(--lumo-line-height-xs)); height: calc(1em * var(--lumo-line-height-xs)); margin-right: -0.12em"><path stroke-linecap="round" stroke-linejoin="round" d="M9.879 7.519c1.171-1.025 3.071-1.025 4.242 0 1.172 1.025 1.172 2.687 0 3.712-.203.179-.43.326-.67.442-.745.361-1.45.999-1.45 1.827v.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 5.25h.008v.008H12v-.008Z" /></svg>`}
      </div>
      <vcf-tooltip
        for="help"
        style="--lumo-base-color: black; max-width: 30rem"
        class="mt-s"
        theme="light"
        position="bottom"
      >
        <span class="text-s" style="color: white">${this.helperText}</span>
      </vcf-tooltip>
    `;
  }

  private __renderPillLayout() {
    const content = this._value || this.placeholder;
    const contentClass =
      'relative block whitespace-pre text-center text-xl font-medium px-s py-xs -my-xs opacity-0';

    return html`
      <div class="text-center flex items-center gap-s relative" style="min-width: 6rem">
        <span class=${contentClass}>${content}</span>
        <input
          placeholder=${this.placeholder}
          aria-label=${this.label}
          class=${classMap({
            'text-center appearance-none transition-all text-xl font-medium rounded': true,
            'focus-outline-none focus-ring-2 focus-ring-primary-50': true,
            'px-s py-xs -my-xs absolute inset-0': true,
            'hover-bg-contrast-10': !this.disabled && !this.readonly,
            'bg-transparent': this.readonly,
            'bg-contrast-5': !this.readonly,
            'text-disabled': this.disabled && !this.readonly,
          })}
          ?disabled=${this.disabled}
          ?readonly=${this.readonly}
          .value=${this._value ?? ''}
          @keydown=${(evt: KeyboardEvent) => {
            if (evt.key === 'Enter') {
              evt.preventDefault();
              this.nucleon?.submit();
            }
          }}
          @input=${(evt: Event) => {
            const input = evt.currentTarget as HTMLInputElement;
            this._value = input.value;
          }}
        />
      </div>
    `;
  }
}
