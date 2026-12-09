import type { CSSResultArray, PropertyDeclarations, TemplateResult } from 'lit-element';
import type { Option } from '../InternalSelectControl/types';

import { InternalEditableControl } from '../InternalEditableControl/InternalEditableControl';
import { isHelpClick, renderHelpTooltip } from '../../../utils/render-help-tooltip';
import { html, css } from 'lit-element';
import { classMap } from '../../../utils/class-map';
import { live } from 'lit-html/directives/live';

/**
 * Internal control picking one of a few ordered options with a stepped slider,
 * in a summary item row: the label, a short track with a dot per option, and
 * the picked option's label. The row is as tall as the other summary items.
 *
 * @since 1.62.0
 * @element foxy-internal-slider-control
 */
export class InternalSliderControl extends InternalEditableControl {
  static get properties(): PropertyDeclarations {
    return {
      ...super.properties,
      helperTextAsTooltip: { type: Boolean, attribute: 'helper-text-as-tooltip' },
      options: { type: Array },
      __isErrorVisible: { attribute: false },
    };
  }

  static get styles(): CSSResultArray {
    return [
      super.styles,
      css`
        .slider {
          --thumb: 0.875rem;
          position: relative;
          width: 8rem;
          height: calc(1em * var(--lumo-line-height-xs));
        }

        .slider > * {
          position: absolute;
          top: 50%;
          transform: translate(-50%, -50%);
          border-radius: 999px;
          pointer-events: none;
        }

        .slider > input {
          -webkit-appearance: none;
          appearance: none;
          inset: 0;
          top: 0;
          transform: none;
          width: 100%;
          height: 100%;
          margin: 0;
          opacity: 0;
          cursor: pointer;
          pointer-events: auto;
        }

        .slider > input:disabled {
          cursor: default;
        }

        /* The native thumb is invisible, but sized as the drawn one so they line up. */
        .slider > input::-webkit-slider-thumb {
          -webkit-appearance: none;
          width: var(--thumb);
          height: var(--thumb);
        }

        .slider > input::-moz-range-thumb {
          width: var(--thumb);
          height: var(--thumb);
          border: 0;
        }

        .track {
          left: calc(var(--thumb) / 2);
          right: calc(var(--thumb) / 2);
          height: 2px;
          transform: translateY(-50%);
        }

        .tick {
          width: 4px;
          height: 4px;
        }

        .thumb {
          width: var(--thumb);
          height: var(--thumb);
          box-shadow: 0 0 0 2px var(--lumo-base-color);
          transition: left 0.1s ease;
        }

        .slider > input:focus-visible ~ .thumb {
          box-shadow: 0 0 0 2px var(--lumo-base-color), 0 0 0 4px var(--lumo-primary-color-50pct);
        }
      `,
    ];
  }

  /**
   * In the summary item row, puts the helper text behind a (?) icon at the
   * end of the row instead of under it.
   */
  helperTextAsTooltip = false;

  /** The steps, in order from the start of the track. */
  options: Option[] = [];

  private __isErrorVisible = false;

  reportValidity(): void {
    this.__isErrorVisible = true;
    super.reportValidity();
  }

  renderControl(): TemplateResult {
    const tooltip = this.helperTextAsTooltip && !!this.helperText;
    const labels = this.options.map(o => ('label' in o ? this.t(o.label) : o.rawLabel));
    const index = this.options.findIndex(o => o.value === this._value);
    const last = Math.max(this.options.length - 1, 1);
    const at = (i: number) => `calc(var(--thumb) / 2 + (100% - var(--thumb)) * ${i / last})`;
    const active = !this.disabled && !this.readonly;
    const fill = this.disabled ? 'var(--lumo-contrast-30pct)' : 'var(--lumo-primary-color)';
    // Wide enough for the longest label, so the track doesn't move as the value changes.
    const width = Math.max(0, ...labels.map(l => l.length), this.placeholder.length);

    return html`
      <div class="leading-xs">
        <div class="flex items-center gap-s">
          <label class="text-m text-body flex-1 whitespace-nowrap" for="input">
            ${this.label}
          </label>

          <div class="slider flex-shrink-0" ?hidden=${this.readonly}>
            <input
              type="range"
              id="input"
              min="0"
              max=${this.options.length - 1}
              step="1"
              aria-valuetext=${index === -1 ? this.placeholder : labels[index]}
              ?disabled=${this.disabled}
              .value=${live(String(Math.max(index, 0)))}
              @blur=${() => (this.__isErrorVisible = true)}
              @input=${(evt: Event) => {
                evt.stopPropagation();
                const option = this.options[Number((evt.target as HTMLInputElement).value)];
                if (option) this._value = option.value;
              }}
              @change=${(evt: Event) => evt.stopPropagation()}
            />
            <div class="track" style="background: var(--lumo-contrast-20pct)"></div>
            ${index > 0
              ? html`<div
                  class="track"
                  style="right: auto; width: calc((100% - var(--thumb)) * ${index /
                  last}); background: ${fill}"
                ></div>`
              : ''}
            ${this.options.map(
              (_, i) => html`
                <div
                  class="tick"
                  style="left: ${at(i)}; background: ${i <= index
                    ? fill
                    : 'var(--lumo-contrast-30pct)'}"
                ></div>
              `
            )}
            ${index === -1
              ? ''
              : html`<div class="thumb" style="left: ${at(index)}; background: ${fill}"></div>`}
          </div>

          <div
            class=${classMap({
              'text-right whitespace-nowrap flex-shrink-0': true,
              'font-medium text-body': active,
              'text-secondary': this.readonly || index === -1,
              'text-disabled': this.disabled,
            })}
            style="min-width: ${this.readonly ? 0 : width}ch"
            data-testid="value"
          >
            ${index === -1 ? this.placeholder : labels[index]}
          </div>

          ${tooltip ? renderHelpTooltip(this.helperText) : ''}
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

  protected _handleHostClick(evt: MouseEvent): void {
    const composedPath = evt.composedPath() as HTMLElement[];
    const noOp = new Set(['INPUT', 'LABEL', 'BUTTON']);
    if (!isHelpClick(evt) && !composedPath.some(el => noOp.has(el.tagName))) {
      this.renderRoot.querySelector('input')?.focus();
      super._handleHostClick(evt);
    }
  }
}
