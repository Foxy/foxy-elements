import type { CSSResultArray, PropertyDeclarations, TemplateResult } from 'lit-element';

import { InternalEditableControl } from '../InternalEditableControl/InternalEditableControl';
import { isHelpClick, renderHelpTooltip } from '../../../utils/render-help-tooltip';
import { html, css } from 'lit-element';
import { ifDefined } from 'lit-html/directives/if-defined';
import { live } from 'lit-html/directives/live';

/** `#RRGGBB` or `#RRGGBBAA`. */
const HEX_COLOR = /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/;

/** Whether the system picker can set opacity: `<input type="color" alpha>`. */
const PICKER_ALPHA = typeof document !== 'undefined' && 'alpha' in document.createElement('input');

/**
 * A color input's value as `#RRGGBB`, or `#RRGGBBAA` when it isn't opaque. With
 * `alpha` the input gives `color(srgb r g b / a)` rather than a hex.
 */
export function pickedToHex(picked: string): string {
  if (HEX_COLOR.test(picked)) return picked.toUpperCase();
  const match =
    /^color\(srgb\s+([\d.e-]+)\s+([\d.e-]+)\s+([\d.e-]+)(?:\s*\/\s*([\d.e-]+)(%?))?\s*\)$/i.exec(
      picked.trim()
    );
  if (!match) return '';
  const byte = (unit: number) =>
    Math.round(Math.min(1, Math.max(0, unit)) * 255)
      .toString(16)
      .padStart(2, '0');
  const [, r, g, b, a, percent] = match;
  const alpha = a === undefined ? 1 : Number(a) / (percent ? 100 : 1);
  const hex = `#${byte(Number(r))}${byte(Number(g))}${byte(Number(b))}`;
  return (alpha >= 1 ? hex : hex + byte(alpha)).toUpperCase();
}

/**
 * Internal control for a color: the value as text and a swatch that opens the
 * system color picker, with its opacity control where the browser has one.
 * Takes any text, but the swatch only follows `#RRGGBB` and `#RRGGBBAA`; the
 * owner validates the rest. While empty, `fallback` shows in the swatch and
 * as the placeholder.
 *
 * @part helper-text - The helper text under the row, such as a warning to color.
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
      __draft: { attribute: false },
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

  // The text as typed, kept while the field is being edited: an owner may give
  // back a different value for it, such as an inherited color for an empty one.
  private __draft: string | null = null;

  reportValidity(): void {
    this.__isErrorVisible = true;
    super.reportValidity();
  }

  renderControl(): TemplateResult {
    const value = String(this._value ?? '');
    const label = this.label;
    const rgb = HEX_COLOR.test(value) ? value.slice(0, 7).toUpperCase() : '';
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
              .value=${live(this.__draft ?? value)}
              @blur=${() => {
                this.__draft = null;
                this.__isErrorVisible = true;
              }}
              @input=${(evt: Event) => {
                this.__draft = (evt.target as HTMLInputElement).value;
                this.__set(this.__draft);
              }}
            />

            <label
              class="swatch ${shown ? '' : 'empty'}"
              style="--swatch: ${rgb ? value : fallback || 'transparent'}"
            >
              <input
                type="color"
                alpha
                data-testid="picker"
                aria-label=${this.t('color_pick', { field: label })}
                ?disabled=${locked}
                .value=${live(
                  PICKER_ALPHA ? shown || '#000000' : (shown || '#000000').slice(0, 7).toLowerCase()
                )}
                @input=${(evt: Event) => {
                  const picked = pickedToHex((evt.target as HTMLInputElement).value);
                  if (!picked) return;
                  // A picker with no opacity control keeps the opacity the value had.
                  this.__set(
                    PICKER_ALPHA ? picked : picked.slice(0, 7) + (rgb ? value.slice(7) : '')
                  );
                }}
              />
            </label>
          </span>

          ${tooltip ? renderHelpTooltip(this.helperText) : ''}
        </div>

        <div style="max-width: 32rem">
          <p class="text-xs text-secondary" id="helper" part="helper-text" ?hidden=${tooltip || !this.helperText}>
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
