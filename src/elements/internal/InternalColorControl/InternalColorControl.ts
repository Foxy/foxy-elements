import type { CSSResultArray, PropertyDeclarations, TemplateResult } from 'lit-element';

import { InternalEditableControl } from '../InternalEditableControl/InternalEditableControl';
import { isHelpClick, renderHelpTooltip } from '../../../utils/render-help-tooltip';
import { html, css } from 'lit-element';
import { ifDefined } from 'lit-html/directives/if-defined';
import { live } from 'lit-html/directives/live';

/** `#RRGGBB` or `#RRGGBBAA`. */
const HEX_COLOR = /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/;

/**
 * Internal control for a color: the value as text, its opacity in percent,
 * and a swatch that opens the system color picker. Takes any text, but the
 * opacity field and the swatch only follow `#RRGGBB` and `#RRGGBBAA`; the
 * owner validates the rest. While empty, `fallback` shows in the swatch and
 * as the placeholder.
 *
 * @since 1.62.0
 * @element foxy-internal-color-control
 */
export class InternalColorControl extends InternalEditableControl {
  static get properties(): PropertyDeclarations {
    return {
      ...super.properties,
      helperTextAsTooltip: { type: Boolean, attribute: 'helper-text-as-tooltip' },
      fallback: {},
      layout: { reflect: true },
      __isErrorVisible: { attribute: false },
    };
  }

  static get styles(): CSSResultArray {
    return [
      super.styles,
      css`
        :host(:not([layout='summary-item'])) .row {
          display: grid;
          gap: var(--lumo-space-xs);
        }

        :host([layout='summary-item']) .box {
          display: contents;
        }

        .row input {
          appearance: none;
          margin: 0;
          border: 0;
          padding: 0;
          background: transparent;
          color: inherit;
          font: inherit;
          text-align: right;
        }

        .row input:focus {
          outline: none;
        }

        .hex {
          width: 14ch;
        }

        .alpha {
          width: 3.5ch;
        }

        .faint {
          color: var(--lumo-tertiary-text-color);
        }

        .swatch {
          position: relative;
          flex: none;
          /* one line tall, so the row is as tall as the other summary items */
          width: calc(1em * var(--lumo-line-height-xs));
          height: calc(1em * var(--lumo-line-height-xs));
          border-radius: var(--lumo-border-radius-s);
          background: linear-gradient(var(--swatch), var(--swatch)),
            repeating-conic-gradient(#ccc 0 25%, #fff 0 50%) 0 0 / 8px 8px;
          box-shadow: inset 0 0 0 1px var(--lumo-contrast-20pct);
          cursor: pointer;
        }

        .swatch.empty {
          background: linear-gradient(
            to top right,
            transparent calc(50% - 1px),
            var(--lumo-contrast-40pct) calc(50% - 1px) calc(50% + 1px),
            transparent calc(50% + 1px)
          );
        }

        .swatch:focus-within {
          box-shadow: inset 0 0 0 1px var(--lumo-contrast-20pct),
            0 0 0 2px var(--lumo-primary-color-50pct);
        }

        /* Invisible but the size of the swatch: Safari opens its color popover at the
           input's box, and a clipped 0×0 input sends it to the corner of the screen. */
        .swatch input {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          opacity: 0;
          cursor: pointer;
        }

        /* standalone: the label above a box that holds the swatch, then the value and opacity */
        :host(:not([layout='summary-item'])) .box {
          display: flex;
          align-items: center;
          gap: var(--lumo-space-s);
          height: var(--lumo-size-m);
          padding-right: var(--lumo-space-m);
          border: 1px solid var(--lumo-contrast-20pct);
          border-radius: var(--lumo-border-radius-m);
          background: var(--lumo-base-color);
          overflow: hidden;
        }

        :host(:not([layout='summary-item'])) .box:focus-within {
          border-color: var(--lumo-primary-color-50pct);
        }

        :host(:not([layout='summary-item'])) .swatch {
          order: -1;
          align-self: stretch;
          width: var(--lumo-size-m);
          height: auto;
          border-radius: 0;
          box-shadow: 1px 0 var(--lumo-contrast-20pct);
        }

        :host(:not([layout='summary-item'])) .swatch:focus-within {
          box-shadow: 1px 0 var(--lumo-contrast-20pct),
            inset 0 0 0 2px var(--lumo-primary-color-50pct);
        }

        :host(:not([layout='summary-item'])) .hex {
          flex: 1;
          width: auto;
          min-width: 0;
          text-align: left;
        }

        :host(:not([layout='summary-item'])) label[for='hex'] {
          font-size: var(--lumo-font-size-s);
          font-weight: 500;
        }
      `,
    ];
  }

  /**
   * In the `summary-item` layout, puts the helper text behind a (?) icon at
   * the end of the row instead of under it.
   */
  helperTextAsTooltip = false;

  /** `#RRGGBB` or `#RRGGBBAA` in force while the value is empty: shown in the swatch and as the placeholder. */
  fallback = '';

  /** `summary-item` is one row for a summary control. Anything else puts the label above a bordered box. */
  layout: 'summary-item' | 'standalone' | null = null;

  private __isErrorVisible = false;

  reportValidity(): void {
    this.__isErrorVisible = true;
    super.reportValidity();
  }

  renderControl(): TemplateResult {
    const value = String(this._value ?? '');
    const label = this.label;
    const rgb = HEX_COLOR.test(value) ? value.slice(0, 7).toUpperCase() : '';
    const alpha =
      rgb && value.length === 9 ? Math.round((parseInt(value.slice(7), 16) / 255) * 100) : 100;
    const fallback = !value && HEX_COLOR.test(this.fallback) ? this.fallback.toUpperCase() : '';
    const shown = rgb || fallback;
    const tooltip = this.helperTextAsTooltip && !!this.helperText;
    const locked = this.disabled || this.readonly;

    return html`
      <div class="leading-xs">
        <div class="row flex items-center gap-s">
          <label class="text-m text-body flex-1 whitespace-nowrap" for="hex">${label}</label>

          <span class="box">
            <input
              class="hex text-m font-medium"
              id="hex"
              aria-describedby=${ifDefined(this.helperText && !tooltip ? 'helper' : undefined)}
              placeholder=${fallback || this.placeholder}
              autocomplete="off"
              spellcheck="false"
              ?disabled=${this.disabled}
              ?readonly=${this.readonly}
              .value=${live(value)}
              @blur=${() => (this.__isErrorVisible = true)}
              @input=${(evt: Event) => this.__set((evt.target as HTMLInputElement).value)}
            />

            <span class="text-m font-medium ${rgb ? '' : 'faint'}" ?hidden=${!shown}>
              <input
                class="alpha"
                inputmode="numeric"
                data-testid="alpha"
                aria-label=${this.t('color_alpha', { field: label })}
                placeholder="100"
                ?disabled=${this.disabled}
                ?readonly=${this.readonly}
                .value=${live(rgb ? String(alpha) : '')}
                @input=${(evt: Event) => {
                  const typed = (evt.target as HTMLInputElement).value.trim();
                  if (!/^\d{1,3}$/.test(typed) || Number(typed) > 100) return;
                  const byte = Math.round((Number(typed) / 100) * 255)
                    .toString(16)
                    .toUpperCase()
                    .padStart(2, '0');
                  this.__set(shown + (typed === '100' ? '' : byte));
                }}
              />%
            </span>

            <label
              class="swatch ${shown ? '' : 'empty'}"
              style="--swatch: ${rgb ? value : fallback || 'transparent'}"
            >
              <input
                type="color"
                data-testid="picker"
                aria-label=${this.t('color_pick', { field: label })}
                ?disabled=${locked}
                .value=${live((shown || '#000000').slice(0, 7).toLowerCase())}
                @input=${(evt: Event) => {
                  const picked = (evt.target as HTMLInputElement).value.toUpperCase();
                  this.__set(picked + (rgb ? value.slice(7) : ''));
                }}
              />
            </label>
          </span>

          ${tooltip ? renderHelpTooltip(this.helperText) : ''}
        </div>

        <div style="max-width: 32rem">
          <p class="text-xs text-secondary" id="helper" ?hidden=${tooltip || !this.helperText}>
            ${this.helperText}
          </p>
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

  protected _handleHostClick(evt: MouseEvent): void {
    const composedPath = evt.composedPath() as HTMLElement[];
    const noOp = new Set(['INPUT', 'LABEL', 'BUTTON']);
    if (!isHelpClick(evt) && !composedPath.some(el => noOp.has(el.tagName))) {
      this.renderRoot.querySelector<HTMLInputElement>('#hex')?.focus();
      super._handleHostClick(evt);
    }
  }

  private __set(text: string) {
    this._value = text.trim();
  }
}
