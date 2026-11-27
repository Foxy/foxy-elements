import { css } from 'lit-element';

/** The product form's description layout, buttons and icon buttons. */
export const sectionStyles = css`
  /* The preview's toggle sits on the description's label row. Open, the
     preview sits beside the description while both have room, and below it
     after. */
  .pd-description {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas: 'text';
    align-items: start;
    gap: var(--lumo-space-s) var(--lumo-space-l);
  }

  /* A row for the preview only when there is one, so an empty row adds no gap. */
  .pd-description:has(> :nth-child(2)) {
    grid-template-areas: 'text' 'body';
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
    font-weight: 500;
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

/** Rows of summary lists drawn in the form's dialogs: buttons that open, sorting, swatches. */
export const rowStyles = css`
  .pd-mono {
    font-family: ui-monospace, Menlo, monospace;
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

  /* A summary row that opens something, such as a value's dialog. */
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
