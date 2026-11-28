import { InternalEditableControl } from '../InternalEditableControl/InternalEditableControl';
import { html, PropertyDeclarations, TemplateResult } from 'lit-element';
import { classMap } from '../../../utils/class-map';
import { isHelpClick, renderHelpTooltip } from '../../../utils/render-help-tooltip';

export class InternalSwitchControl extends InternalEditableControl {
  static get properties(): PropertyDeclarations {
    return {
      ...super.properties,
      helperTextAsTooltip: { type: Boolean, attribute: 'helper-text-as-tooltip' },
      falseAlias: { attribute: 'false-alias' },
      trueAlias: { attribute: 'true-alias' },
      invert: { type: Boolean },
    };
  }

  helperTextAsTooltip = false;

  falseAlias: string | null = null;

  trueAlias: string | null = null;

  invert = false;

  renderControl(): TemplateResult {
    const checked = this.invert ? !this._value : !!this._value;
    return html`
      <div class="flex items-start gap-s leading-xs text-m">
        <div class="flex-1">
          <label class="text-m text-body" for="input" part="label">${this.label}</label>
          ${this.helperTextAsTooltip
            ? ''
            : html`<p class="text-xs text-secondary" style="max-width: 32rem">
                ${this.helperText}
              </p>`}
          <p
            class="text-xs text-error"
            style="max-width: 32rem"
            ?hidden=${this.disabled || this.readonly}
          >
            ${this._errorMessage}
          </p>
        </div>

        ${this.readonly
          ? html`<p class="text-secondary">${checked ? this.t('checked') : this.t('unchecked')}</p>`
          : html`
              <div style="height: calc(1em * var(--lumo-line-height-xs))" class="flex items-center">
                <div
                  style="border-radius: var(--lumo-size-xl); width: calc((1em * var(--lumo-line-height-xs)) - 3px + var(--lumo-space-m))"
                  class=${classMap({
                    'cursor-pointer group transition-colors relative': true,
                    'flex flex-shrink-0 items-center': true,
                    'bg-success': !this.disabled && checked,
                    'bg-contrast-20 hover-bg-contrast-30': !this.disabled && !checked,
                    'bg-contrast-10': this.disabled,
                    'focus-within-ring-2 focus-within-ring-primary-50': true,
                  })}
                  @click=${() => (this._value = !this._value)}
                >
                  <div
                    style="margin: 1.5px; width: calc((1em * var(--lumo-line-height-xs)) - 6px); height: calc((1em * var(--lumo-line-height-xs)) - 6px)"
                    class=${classMap({
                      'transition-all transform block rounded-full': true,
                      'translate-x-m': checked,
                      'translate-x-0': !checked,
                      'bg-base': this.disabled,
                      'bg-tint': !this.disabled,
                    })}
                  ></div>

                  <input
                    class="opacity-0 absolute inset-0 focus-outline-none"
                    type="checkbox"
                    id="input"
                    switch
                    ?disabled=${this.disabled}
                    ?readonly=${this.readonly}
                    ?checked=${checked}
                    @change=${(evt: Event) => {
                      const checkbox = evt.currentTarget as HTMLInputElement;
                      this._value = this.invert ? !checkbox.checked : checkbox.checked;
                    }}
                  />
                </div>
              </div>
            `}
        ${this.helperTextAsTooltip && this.helperText ? renderHelpTooltip(this.helperText) : ''}
      </div>
    `;
  }

  protected get _value(): boolean {
    const originalValue = super._value;
    if (this.trueAlias && originalValue === this.trueAlias) return true;
    if (this.falseAlias && originalValue === this.falseAlias) return false;
    return !!originalValue;
  }

  protected set _value(value: boolean) {
    if (this.trueAlias && value === true) super._value = this.trueAlias;
    else if (this.falseAlias && value === false) super._value = this.falseAlias;
    else super._value = value;
  }

  protected _handleHostClick(evt: MouseEvent): void {
    const composedPath = evt.composedPath() as HTMLElement[];
    const noOp = new Set(['INPUT', 'LABEL']);
    if (!isHelpClick(evt) && !composedPath.some(el => noOp.has(el.tagName))) {
      this.renderRoot.querySelector('input')?.click();
      super._handleHostClick(evt);
    }
  }
}
