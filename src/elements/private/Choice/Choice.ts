import '@polymer/iron-icon';
import '@vaadin/vaadin-lumo-styles/icons';
import '@vaadin/vaadin-text-field/vaadin-integer-field';
import '@vaadin/vaadin-text-field/vaadin-number-field';
import '@vaadin/vaadin-text-field/vaadin-text-area';
import '@vaadin/vaadin-text-field/vaadin-text-field';

import { CSSResultArray, PropertyDeclarations, TemplateResult, css, html } from 'lit-element';

import { AttributePart } from 'lit-html';
import { ChoiceChangeEvent } from './ChoiceChangeEvent';
import { FrequencyInput } from '../FrequencyInput/FrequencyInput';
import { ScopedElementsMap } from '@open-wc/scoped-elements';
import { Translatable } from '../../../mixins/translatable';
import { interpret } from 'xstate';
import { machine } from './machine';
import { spread } from '@open-wc/lit-helpers/src/spread';

const VALUE_OTHER = `@foxy.io/elements::other[${(Math.pow(10, 10) * Math.random()).toFixed(0)}]`;

function radio(
  readonly: boolean,
  disabled: boolean,
  checked: boolean,
  attrs: (part: AttributePart) => void,
  label: TemplateResult
) {
  const enabledBg = checked ? 'option-on' : 'bg-contrast-20 group-hover-bg-contrast-30 option-off';
  const disabledBg = checked ? 'bg-primary-50' : 'bg-contrast-10';
  const scale = checked ? 'scale-100' : 'scale-0';
  let color = 'choice-label';
  if (readonly) color = 'text-secondary';
  if (disabled) color = 'text-disabled';
  const ease = 'transition ease-in-out duration-200';
  const dotBg = readonly ? 'bg-contrast-70' : 'option-dot';
  const dot = `${ease} ${disabled || readonly ? '' : 'shadow-xs'} transform ${scale} ${dotBg}`;
  const bg = readonly ? '' : disabled ? disabledBg : enabledBg;
  const border = `border ${readonly ? 'border-dashed border-contrast-30' : 'border-transparent'}`;

  return html`
    <label class="group flex items-center ${disabled || readonly ? '' : 'cursor-pointer'}">
      <div class="item flex items-center justify-center flex-shrink-0">
        <div class="flex radio rounded-full ${border} ${ease} ${bg} focus-within-shadow-outline">
          <div class="dot m-auto rounded-full ${dot}"></div>
          <input type="radio" class="sr-only" .checked=${checked} ...=${attrs} />
        </div>
      </div>
      <div class="font-lumo leading-m ${color}">${label}</div>
    </label>
  `;
}

function check(
  readonly: boolean,
  disabled: boolean,
  checked: boolean,
  attrs: (part: AttributePart) => void,
  label: TemplateResult
) {
  const enabledBg = checked ? 'option-on' : 'bg-contrast-20 group-hover-bg-contrast-30 option-off';
  const disabledBg = checked ? 'bg-primary-50' : 'bg-contrast-10';
  const scale = checked ? 'scale-100' : 'scale-0';
  let color = 'choice-label';
  if (readonly) color = 'text-secondary';
  if (disabled) color = 'text-disabled';
  const ease = 'transition ease-in-out duration-200';
  const dot = `${ease} transform ${scale} ${readonly ? 'text-contrast-70' : 'option-mark'}`;
  const bg = readonly ? '' : disabled ? disabledBg : enabledBg;
  const border = `border ${readonly ? 'border-dashed border-contrast-30' : 'border-transparent'}`;

  return html`
    <label class="group flex items-center ${disabled || readonly ? '' : 'cursor-pointer'}">
      <div class="item flex items-center justify-center flex-shrink-0 text-primary-contrast">
        <div class="check rounded-s ${border} ${ease} ${bg} focus-within-shadow-outline">
          <iron-icon icon="lumo:checkmark" class="block w-full h-full ${dot}"></iron-icon>
          <input type="checkbox" class="sr-only" .checked=${checked} ...=${attrs} />
        </div>
      </div>
      <div class="font-lumo leading-m ${color}">${label}</div>
    </label>
  `;
}

/** @deprecated – use internal controls instead */
export class Choice extends Translatable {
  public static get scopedElements(): ScopedElementsMap {
    return {
      'vaadin-integer-field': customElements.get('vaadin-integer-field'),
      'vaadin-number-field': customElements.get('vaadin-number-field'),
      'vaadin-text-field': customElements.get('vaadin-text-field'),
      'x-frequency-input': FrequencyInput,
      'vaadin-text-area': customElements.get('vaadin-text-area'),
      'iron-icon': customElements.get('iron-icon'),
    };
  }

  public static get styles(): CSSResultArray {
    return [
      super.styles,
      css`
        :host {
          --item-width: calc((var(--lumo-space-m) * 2) + 1.25rem);
        }
        .ml-xxl {
          margin-left: var(--item-width);
        }
        .item {
          height: var(--lumo-size-l);
          width: var(--item-width);
        }
        .radio {
          height: 1.25rem;
          width: 1.25rem;
        }
        .check {
          height: 1.125rem;
          width: 1.125rem;
        }
        .dot {
          height: 0.5rem;
          width: 0.5rem;
        }
        .option-on {
          background-color: var(
            --lumo-option-selected-color,
            var(--lumo-primary-color, hsl(214, 90%, 45.5%))
          );
        }
        .option-off {
          border-color: var(--lumo-option-border-color, transparent);
        }
        .option-dot {
          background-color: var(--lumo-option-selected-text-color, var(--lumo-tint, #fff));
        }
        .option-mark {
          color: var(--lumo-option-selected-text-color, var(--lumo-tint, #fff));
        }
        .choice-label {
          color: var(
            --x-choice-label-color,
            var(--lumo-body-text-color, hsla(214, 40%, 16%, 0.94))
          );
        }
      `,
    ];
  }

  public static get properties(): PropertyDeclarations {
    return {
      ...super.properties,
      defaultCustomValue: { type: String, attribute: 'default-custom-value' },
      disabled: { type: Boolean },
      readonly: { type: Boolean },
      custom: { type: Boolean },
      type: { type: String },
      min: { type: Number },
      max: { type: Number },
      value: { type: Array },
      items: { type: Array },
      getText: { attribute: false },
    };
  }

  public getText: (value: string) => string = v => v;

  private __service = interpret(machine)
    .onChange(() => this.requestUpdate())
    .onTransition(({ changed }) => changed && this.requestUpdate())
    .start();

  public get defaultCustomValue(): string {
    return this.__service.state.context.defaultCustomValue;
  }

  public set defaultCustomValue(data: string) {
    this.__service.send('SET_DEFAULT_CUSTOM_VALUE', { data });
  }

  public get readonly(): boolean {
    return this.__service.state.matches('mutability.readonly');
  }

  public set readonly(data: boolean) {
    this.__service.send('SET_READONLY', { data });
  }

  public get disabled(): boolean {
    return this.__service.state.matches('interactivity.disabled');
  }

  public set disabled(data: boolean) {
    this.__service.send('SET_DISABLED', { data });
  }

  public get custom(): boolean {
    return this.__service.state.matches('extension.present');
  }

  public set custom(data: boolean) {
    this.__service.send('SET_CUSTOM', { data });
  }

  public get type(): 'text' | 'textarea' | 'integer' | 'number' | 'frequency' {
    return this.__service.state.context.type;
  }

  public set type(data: 'text' | 'textarea' | 'integer' | 'number' | 'frequency') {
    this.__service.send('SET_TYPE', { data });
  }

  public get min(): number | null {
    return this.__service.state.context.min;
  }

  public set min(data: number | null) {
    this.__service.send('SET_MIN', { data });
  }

  public get max(): number | null {
    return this.__service.state.context.max;
  }

  public set max(data: number | null) {
    this.__service.send('SET_MAX', { data });
  }

  public get value(): null | string | string[] {
    return this.__service.state.context.value;
  }

  public set value(data: null | string | string[]) {
    this.__service.send('SET_VALUE', { data });
  }

  public get items(): string[] {
    return this.__service.state.context.items;
  }

  public set items(data: string[]) {
    this.__service.send('SET_ITEMS', { data });
  }

  public render(): TemplateResult {
    const items = this.custom ? [...this.items, VALUE_OTHER] : this.items;
    const multiple = Array.isArray(this.value);
    const otherChecked = this.__service.state.matches('extension.present.selected');

    const children = html`
      ${items.map((item, index, array) => {
        const other = this.custom && index === array.length - 1;
        const checked = other
          ? otherChecked
          : multiple
          ? !!this.value?.includes(item)
          : item === String(this.value);
        const disabled = this.disabled || !this._isI18nReady;
        const attributes = spread({
          'value': other ? VALUE_OTHER : item,
          'name': multiple ? item : 'choice',
          'data-testid': `item-${item}`,
          '?disabled': disabled,
          '@change': (evt: Event) => {
            if (this.readonly) return evt.preventDefault();

            const checked = (evt.target as HTMLInputElement).checked;
            const newItem = item === VALUE_OTHER ? this.defaultCustomValue : item;
            const value = this.value;

            if (Array.isArray(value)) {
              if (item === VALUE_OTHER) {
                this.value = checked ? [...value, newItem] : value.slice(0, value.length - 1);
              } else {
                this.value = checked ? [newItem, ...value] : value.filter(v => v !== newItem);
              }
            } else {
              this.value = checked ? newItem : null;
            }

            this.dispatchEvent(new ChoiceChangeEvent(this.value));
          },
        });
        const label = html`
          <div>
            ${item === VALUE_OTHER
              ? this._t('choice.other').toString()
              : html`<slot name=${`${item}-label`}>${this.getText(item)}</slot>`}
          </div>
        `;
        return html`
          <div class="ml-xxl border-t border-panel-divider ${index ? '' : 'hidden'}"></div>
          ${multiple
            ? check(this.readonly, disabled, checked, attributes, label)
            : radio(this.readonly, disabled, checked, attributes, label)}
          <div class="mr-m ml-xxl">
            ${item === VALUE_OTHER && otherChecked ? this.__field : ''}
            ${item !== VALUE_OTHER ? html`<slot name=${item}></slot>` : ''}
          </div>
        `;
      })}
    `;

    return html`<form>${children}</form> `;
  }

  private get __field() {
    const handleInput = (evt: Event) => {
      evt.stopPropagation();
      const customValue = (evt.target as HTMLInputElement).value;

      if (Array.isArray(this.value)) {
        this.value = this.value.slice(0, this.value.length - 1).concat(customValue);
      } else {
        this.value = customValue;
      }

      this.dispatchEvent(new ChoiceChangeEvent(this.value));
    };

    const attributes = spread({
      'placeholder': this._t('choice.other').toString(),
      'class': 'w-full mb-m',
      'value': this.__service.state.context.customValue,
      'max': this.max,
      'min': this.min,
      'ns': this.ns,
      '?disabled': this.disabled,
      '?readonly': this.readonly,
      'data-testid': 'field',
      '@change': handleInput,
    });

    if (this.type === 'frequency') {
      return html`<x-frequency-input ...=${attributes}></x-frequency-input>`;
    } else if (this.type === 'integer') {
      return html`<vaadin-integer-field ...=${attributes} has-controls></vaadin-integer-field>`;
    } else if (this.type === 'number') {
      return html`<vaadin-number-field ...=${attributes} has-controls></vaadin-number-field>`;
    } else if (this.type === 'textarea') {
      return html`<vaadin-text-area ...=${attributes}></vaadin-text-area>`;
    } else {
      return html`<vaadin-text-field ...=${attributes}></vaadin-text-field>`;
    }
  }
}
