import type { LitElement } from 'lit-element';

type Field = HTMLElement & { autocomplete?: string; inputElement?: HTMLInputElement };
type Input = HTMLInputElement | HTMLTextAreaElement;

const CONTROLS =
  'foxy-internal-text-control, foxy-internal-number-control, foxy-internal-text-area-control';

/** Asks password managers to leave an input alone, as `autocomplete="off"` asks browsers. */
function ignore(input: Input) {
  Object.assign(input.dataset, {
    '1pIgnore': '',
    'lpignore': 'true',
    'bwignore': '',
    'formType': 'other',
  });
}

/**
 * Product fields aren't logins or addresses: the text and number fields of the controls in
 * `root` turn browsers and password managers away, once each control has drawn.
 */
export function keepFromAutofill(root: ParentNode): void {
  for (const control of root.querySelectorAll<LitElement>(CONTROLS)) {
    control.updateComplete.then(() => {
      const fields = control.renderRoot.querySelectorAll<Field>(
        'vaadin-text-field, vaadin-number-field, vaadin-text-area'
      );
      for (const field of fields) {
        const input = field.inputElement;
        if (!input || input.dataset.formType === 'other') continue;
        // The field copies its own autocomplete onto the input.
        field.autocomplete = 'off';
        ignore(input);
      }

      // A summary row draws a plain input or textarea of its own.
      for (const input of control.renderRoot.querySelectorAll<Input>('input, textarea')) {
        if (input.dataset.formType === 'other') continue;
        input.autocomplete = 'off';
        ignore(input);
      }
    });
  }
}
