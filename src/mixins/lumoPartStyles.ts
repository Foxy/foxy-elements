import type { CSSResult } from 'lit-element';

import { css } from 'lit-element';
import { registerStyles } from '@vaadin/vaadin-themable-mixin/register-styles';

/**
 * Makes Vaadin form fields, toggles and checkboxes honour the Lumo part tokens
 * (`--lumo-field-*`, `--lumo-option-*`, `--lumo-text-field-size`). With no token set every
 * rule resolves to what Lumo draws on its own.
 */

type Finalizable = {
  prototype: { _template?: HTMLTemplateElement & { __polymerFinalized?: boolean } };
  _includeMatchingThemes?: (template: HTMLTemplateElement) => void;
};

/**
 * Vaadin reads the registered styles when it defines an element. Many elements import their
 * Vaadin tags before this module is evaluated, so for those tags we add the styles by hand.
 * That works until the first instance is created, which is later than any import.
 */
function register(tag: string, styles: CSSResult): void {
  // Registering after the definition makes Vaadin warn, and the warning does not apply here.
  const warn = console.warn;
  console.warn = () => void 0;

  try {
    registerStyles(tag, styles);
  } finally {
    console.warn = warn;
  }

  const definition = customElements.get(tag) as unknown as Finalizable | undefined;
  const template = definition?.prototype._template;
  if (definition?._includeMatchingThemes && template && !template.__polymerFinalized) {
    definition._includeMatchingThemes(template);
  }
}

/**
 * `--lumo-text-field-size` is declared by Lumo on the field itself, so a value set by an
 * ancestor never reaches it. Inheriting it lets the ancestor's value through, and every rule
 * that reads it gets Lumo's own default as a fallback. The `small` theme sets its own value
 * with a stronger selector and still wins.
 */
const size = css`
  :host {
    --lumo-text-field-size: inherit;
  }

  :host::before {
    height: var(--lumo-text-field-size, var(--lumo-size-m));
  }

  [part='value'],
  [part='input-field'] ::slotted(input),
  [part='input-field'] ::slotted(textarea),
  [part='input-field'] ::slotted([part='value']) {
    min-height: var(--lumo-text-field-size, var(--lumo-size-m));
  }
`;

/**
 * The border is an inset shadow so it does not change the size of the field, and the focus
 * ring is repeated with it because Lumo's ring replaces any other shadow. Lumo's hover,
 * read-only, disabled and invalid backgrounds have stronger selectors and keep working.
 */
const box = css`
  [part='input-field'] {
    background-color: var(--lumo-field-background, var(--lumo-contrast-10pct));
    border-radius: var(--lumo-field-border-radius, var(--lumo-border-radius));
    box-shadow: inset 0 0 0 1px var(--lumo-field-border-color, transparent);
  }

  :host([focus-ring]) [part='input-field'] {
    box-shadow: 0 0 0 2px var(--lumo-primary-color-50pct),
      inset 0 0 0 1px var(--lumo-field-border-color, transparent);
  }

  :host([invalid][focus-ring]) [part='input-field'] {
    box-shadow: 0 0 0 2px var(--lumo-error-color-50pct),
      inset 0 0 0 1px var(--lumo-field-border-color, transparent);
  }
`;

const area = css`
  [part='input-field'],
  [part='input-field'] ::slotted(textarea) {
    padding-top: calc(
      (var(--lumo-text-field-size, var(--lumo-size-m)) - 1em * var(--lumo-line-height-s)) / 2
    );
    padding-bottom: calc(
      (var(--lumo-text-field-size, var(--lumo-size-m)) - 1em * var(--lumo-line-height-s)) / 2
    );
  }
`;

// Select, combo box, date picker and time picker draw their toggle in their own shadow root.
const chevron = css`
  [part='toggle-button'] {
    color: var(--lumo-field-chevron-color, var(--lumo-contrast-60pct));
  }

  :host(:not([readonly])) [part='toggle-button']:hover {
    color: var(--lumo-field-chevron-color, var(--lumo-contrast-90pct));
  }
`;

const selectChevron = css`
  :host(:hover:not([readonly]):not([disabled])) [part='toggle-button'] {
    color: var(--lumo-field-chevron-color, var(--lumo-contrast-80pct));
  }
`;

// Disabled boxes keep Lumo's own colours, so the rules skip them.
const checkbox = css`
  :host([checked]:not([disabled])) [part='checkbox'],
  :host([indeterminate]:not([disabled])) [part='checkbox'] {
    background-color: var(--lumo-option-selected-color, var(--lumo-primary-color));
  }

  :host(:not([disabled])) [part='checkbox']::after {
    border-color: var(--lumo-option-selected-text-color, var(--lumo-primary-contrast-color));
  }

  :host([indeterminate]:not([disabled])) [part='checkbox']::after {
    background-color: var(--lumo-option-selected-text-color, var(--lumo-primary-contrast-color));
  }
`;

const radio = css`
  :host([checked]:not([disabled])) [part='radio'] {
    background-color: var(--lumo-option-selected-color, var(--lumo-primary-color));
  }

  :host(:not([disabled])) [part='radio']::after {
    border-color: var(--lumo-option-selected-text-color, var(--lumo-primary-contrast-color));
  }
`;

// The date and time pickers inside `vaadin-date-time-picker` set the size to `auto` on their
// ancestors on purpose, which the fields must not pick up.
const dateTimeFieldSize = css`
  :host {
    --lumo-text-field-size: var(--lumo-size-m);
  }
`;

[
  'vaadin-text-field',
  'vaadin-number-field',
  'vaadin-integer-field',
  'vaadin-password-field',
  'vaadin-email-field',
  'vaadin-select-text-field',
  'vaadin-date-picker-text-field',
  'vaadin-time-picker-text-field',
].forEach(tag =>
  register(
    tag,
    css`
      ${size}${box}
    `
  )
);

// The text area includes Lumo's text field styles by name, so it does not get the ones above.
register(
  'vaadin-text-area',
  css`
    ${size}${box}${area}
  `
);

register('vaadin-date-time-picker-date-text-field', dateTimeFieldSize);
register('vaadin-date-time-picker-time-text-field', dateTimeFieldSize);

['vaadin-combo-box', 'vaadin-date-picker', 'vaadin-time-picker'].forEach(tag =>
  register(tag, chevron)
);

register(
  'vaadin-select',
  css`
    ${chevron}${selectChevron}
  `
);
register('vaadin-checkbox', checkbox);
register('vaadin-radio-button', radio);
