import { css } from 'lit-element';

/** The product form's description layout, buttons and icon buttons. */
export const sectionStyles = css`
  .pd-icon-button:focus-visible {
    outline: 2px solid var(--lumo-primary-color-50pct);
    outline-offset: -2px;
  }

  /* The preview's toggle sits on the description's label row. Open, the
     preview sits beside the description while both have room, and below it
     after. */
  .pd-description {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas: 'text' 'body';
    align-items: start;
    gap: var(--lumo-space-s) var(--lumo-space-l);
  }

  .pd-description > foxy-internal-summary-control {
    grid-area: text;
    min-width: 0;
  }

  @media (min-width: 60rem) {
    .pd-description:has(> [open]) {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      grid-template-areas: 'text body';
    }
  }

  .pd-button-danger {
    background: var(--lumo-error-color);
    color: var(--lumo-error-contrast-color);
    font-weight: 600;
  }

  .pd-icon-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2.125rem;
    height: 2.125rem;
    border-radius: var(--lumo-border-radius-s);
    cursor: pointer;
  }

  .pd-icon-button:hover {
    background: var(--lumo-contrast-10pct);
  }

  .pd-mono {
    font-family: ui-monospace, Menlo, monospace;
    overflow-wrap: anywhere;
  }

  .pd-delete-list {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    margin: 0;
    padding: 0.625rem 0.875rem 0.625rem 1.875rem;
    border-radius: var(--lumo-border-radius-m);
    background: var(--lumo-error-color-10pct);
    font-size: var(--lumo-font-size-s);
    list-style: disc;
  }
`;

/** Field labels in body text, so they stand apart from the helper text under them. */
export const labelStyles = css`
  vaadin-text-field:not([focused]):not([readonly]):not([disabled])::part(label),
  vaadin-text-area:not([focused]):not([readonly]):not([disabled])::part(label) {
    color: var(--lumo-body-text-color);
  }
`;

/** The rows of a list of values, the small fields in them and the icon buttons beside them. */
export const rowStyles = css`
  .pd-icon-button {
    display: inline-flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    width: 1.75rem;
    height: 1.75rem;
    border-radius: var(--lumo-border-radius-s);
    color: var(--lumo-secondary-text-color);
    cursor: pointer;
  }

  .pd-icon-button:hover:not(:disabled) {
    background: var(--lumo-contrast-10pct);
    color: var(--lumo-body-text-color);
  }

  .pd-icon-button:disabled {
    opacity: 0.3;
    cursor: default;
  }

  .pd-icon-button.pd-danger:hover:not(:disabled) {
    background: var(--lumo-error-color-10pct);
    color: var(--lumo-error-text-color);
  }

  .pd-icon-button:focus-visible,
  .pd-text-button:focus-visible {
    outline: 2px solid var(--lumo-primary-color-50pct);
    outline-offset: 1px;
  }

  .pd-input {
    box-sizing: border-box;
    width: 100%;
    min-width: 0;
    height: 2.25rem;
    padding: 0 0.625rem;
    border: 1px solid var(--lumo-contrast-20pct);
    border-radius: var(--lumo-border-radius-s);
    background: var(--lumo-base-color);
    color: inherit;
    font: inherit;
    font-size: var(--lumo-font-size-s);
  }

  .pd-input::placeholder {
    color: var(--lumo-tertiary-text-color);
  }

  .pd-input:focus {
    border-color: var(--lumo-primary-color);
    outline: 2px solid var(--lumo-primary-color-50pct);
    outline-offset: -1px;
  }

  .pd-input[aria-invalid='true'] {
    border-color: var(--lumo-error-color);
  }

  .pd-input:disabled {
    opacity: 0.6;
  }

  .pd-input-small {
    height: 1.875rem;
    padding: 0 0.5rem;
  }

  .pd-mono {
    font-family: ui-monospace, Menlo, monospace;
  }

  .pd-values {
    display: grid;
    gap: 0.375rem;
  }

  .pd-value-head,
  .pd-value-main {
    display: grid;
    grid-template-columns: var(--pd-columns);
    gap: 0.5rem;
    align-items: center;
  }

  .pd-value-head {
    padding: 0 0.625rem;
    color: var(--lumo-secondary-text-color);
    font-size: var(--lumo-font-size-xs);
    font-weight: 500;
  }

  .pd-value {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.5rem;
    padding: 0.625rem;
    border-radius: var(--lumo-border-radius-m);
    background: var(--lumo-contrast-5pct);
  }

  .pd-value-extra {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.375rem 0.75rem;
    font-size: var(--lumo-font-size-xs);
  }

  .pd-text-button {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    height: 1.875rem;
    padding: 0 0.5rem;
    border-radius: var(--lumo-border-radius-s);
    color: var(--lumo-secondary-text-color);
    font-size: var(--lumo-font-size-xs);
    white-space: nowrap;
    cursor: pointer;
  }

  .pd-text-button:hover {
    color: var(--lumo-body-text-color);
  }

  .pd-text-button.pd-set {
    color: var(--lumo-body-text-color);
    font-weight: 500;
  }

  .pd-text-button > svg {
    transition: transform 0.15s;
  }

  .pd-text-button[aria-expanded='true'] > svg {
    transform: rotate(90deg);
  }

  .pd-amounts {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
    gap: 0.5rem 0.75rem;
    padding-top: 0.5rem;
    border-top: 1px solid var(--lumo-contrast-10pct);
  }

  .pd-small-field {
    display: grid;
    gap: 0.1875rem;
    align-content: start;
    min-width: 0;
    font-size: var(--lumo-font-size-xs);
    font-weight: 500;
  }

  .pd-small-field > input {
    font-weight: 400;
  }

  .pd-small-field > span:not(.text-error) {
    color: var(--lumo-secondary-text-color);
    font-weight: 400;
  }

  .pd-url {
    display: inline-flex;
    flex: 1 1 14rem;
    align-items: center;
    gap: 0.25rem;
    min-width: 0;
    max-width: 24rem;
  }

  .pd-icon-button[aria-pressed='true'] {
    background: var(--lumo-primary-color-10pct);
    color: var(--lumo-primary-text-color);
  }

  /* After an inline button's words, not in its suffix: the suffix hangs past the button's edge. */
  .pd-inline-icon {
    display: inline-block;
    width: 1em;
    height: 1em;
    margin-left: 0.25em;
    vertical-align: -0.125em;
  }

  /* Out of reordering, a row sits in swipe actions with Remove behind it, as image rows
     do. Swipe actions are the summary's row then, so the row inside pads itself and the
     swipe actions don't. */
  .pd-swipe {
    display: block;
    padding: 0;
  }

  /* A color row, laid out as a summary list's text rows are: its label, then the color. */
  .pd-color-row {
    display: flex;
    align-items: center;
    gap: var(--lumo-space-s);
    line-height: var(--lumo-line-height-xs);
  }

  .pd-color-input {
    flex-shrink: 0;
    width: 1.25rem;
    height: 1.25rem;
    padding: 0;
    border: 0;
    border-radius: 999px;
    background: transparent;
    cursor: pointer;
  }

  .pd-color-input:disabled {
    cursor: default;
  }

  .pd-color-input::-webkit-color-swatch-wrapper {
    padding: 0;
  }

  .pd-color-input::-webkit-color-swatch {
    border: 0;
    border-radius: 999px;
    box-shadow: inset 0 0 0 1px var(--lumo-contrast-20pct);
  }

  .pd-color-input::-moz-color-swatch {
    border: 0;
    border-radius: 999px;
  }

  .pd-color-input:focus-visible {
    outline: 2px solid var(--lumo-primary-color-50pct);
    outline-offset: 2px;
  }

  .pd-color-clear {
    display: inline-flex;
    padding: 0;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: var(--lumo-tertiary-text-color);
    cursor: pointer;
  }

  .pd-color-clear:hover {
    color: var(--lumo-body-text-color);
  }

  .pd-color-clear .pd-inline-icon {
    margin-left: 0;
  }

  /* A row of a summary list that pads its own rows, such as a swatch's image. */
  .pd-bare {
    padding: 0;
  }

  .pd-swipe > .pd-swipe-row {
    padding: calc(0.625em + (var(--lumo-border-radius) / 4) - 1px);
  }

  /* A row while its list is reordered, as image rows are: the whole row is the drag
     handle, and while one is dragged the rows between it and where it would land slide out
     of the way. Only then: a drop changes the order and drops the transforms in one
     render, which must not animate. */
  .pd-sortable {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    cursor: grab;
    outline: none;
  }

  .pd-sortable:focus-visible {
    box-shadow: inset 0 0 0 2px var(--lumo-primary-color-50pct);
  }

  .pd-sortable.pd-sorting {
    position: relative;
    transition: transform 0.15s ease;
  }

  .pd-sortable.pd-dragging {
    z-index: 1;
    opacity: 0.4;
  }

  @media (prefers-reduced-motion: reduce) {
    .pd-sortable.pd-sorting {
      transition: none;
    }
  }

  .pd-grip {
    display: inline-flex;
    color: var(--lumo-tertiary-text-color);
  }

  .pd-sortable:hover .pd-grip {
    color: var(--lumo-body-text-color);
  }

  /* A summary row that opens something: its label, a value, and a chevron. */
  .pd-row-button {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    width: 100%;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: var(--lumo-border-radius-s);
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
    outline: none;
  }

  .pd-row-button:focus-visible {
    box-shadow: 0 0 0 2px var(--lumo-primary-color-50pct);
  }

  .pd-row-button:disabled {
    color: var(--lumo-disabled-text-color);
    cursor: default;
  }
`;

/** A dialog in the middle of the page, and its buttons. */
export const dialogStyles = css`
  .pd-button:focus-visible {
    outline: 2px solid var(--lumo-primary-color-50pct);
    outline-offset: -2px;
  }

  .pd-button {
    height: 2.25rem;
    padding: 0 0.875rem;
    border-radius: var(--lumo-border-radius-s);
    font-size: var(--lumo-font-size-s);
    cursor: pointer;
  }

  .pd-button:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .pd-button-primary {
    background: var(--lumo-primary-color);
    color: var(--lumo-primary-contrast-color);
    font-weight: 600;
  }

  .pd-button-secondary {
    background: var(--lumo-contrast-10pct);
  }

  .pd-overlay {
    position: fixed;
    top: 0;
    right: 0;
    bottom: 0;
    left: 0;
    box-sizing: border-box;
    width: 100%;
    max-width: none;
    height: 100%;
    max-height: none;
    margin: 0;
    padding: 1rem;
    border: 0;
    background: rgba(26, 39, 55, 0.45);
    color: inherit;
  }

  .pd-overlay[open] {
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .pd-overlay::backdrop {
    background: transparent;
  }

  .pd-dialog {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    box-sizing: border-box;
    width: 30rem;
    max-width: 100%;
    max-height: 100%;
    padding: 1.375rem;
    overflow-y: auto;
    border-radius: var(--lumo-border-radius-l);
    background: var(--lumo-base-color);
    box-shadow: 0 16px 40px rgba(26, 39, 55, 0.25);
  }
`;
