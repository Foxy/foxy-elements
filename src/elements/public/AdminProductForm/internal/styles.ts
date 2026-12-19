import { css } from 'lit-element';

// The form's own boxes and gaps match the padding of a summary list's rows,
// calc(0.625em + (var(--lumo-border-radius) / 4) - 1px), written out in full: the npm
// build processes each css`` template as plain text, so it can't hold a ${}.

/** The form's own. */
export const formStyles = css`
  .pd-invalid {
    background-color: var(--lumo-error-color-10pct);
  }

  /* The dialog has no box of its own, so the spacing around it gives it no gap after the
     form. A stylesheet, since a dialog resets its own inline display on every update. */
  [data-testid='delete-confirmation'],
  [data-testid='add-variants-dialog'] {
    display: contents;
  }

  /* A section the form leaves out for now. A stylesheet, since a control resets its own
     inline display on every update. */
  .pd-section-hidden {
    display: none;
  }

  /* Groups in a section as far apart as the sections are: the section's own grid puts
     1px between its rows, so each margin is 1px less. */
  .pd-section > :not([hidden]) ~ :not([hidden]) {
    margin-top: calc(var(--lumo-space-m) - 1px);
  }

  /* An info notice, padded as a summary list's rows are. */
  .pd-note {
    gap: calc(0.625em + (var(--lumo-border-radius) / 4) - 1px);
    padding: calc(0.625em + (var(--lumo-border-radius) / 4) - 1px);
  }

  .pd-note > svg {
    width: 1.25em;
    height: calc(1em * var(--lumo-line-height-s));
  }
`;

/** Rows of summary lists drawn in the form's dialogs: buttons that open, sorting, swatches. */
export const rowStyles = css`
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

  /* A value's swatch in its row: its image, or its color. */
  .pd-swatch {
    flex-shrink: 0;
    width: 1.25rem;
    height: 1.25rem;
    border-radius: 999px;
  }

  img.pd-swatch {
    object-fit: cover;
  }

  .pd-swatch-color {
    box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.2);
  }

  /* The SKUs a save deletes, in the dialog that asks first. */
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

  .pd-mono {
    font-family: ui-monospace, Menlo, monospace;
    overflow-wrap: anywhere;
  }

  /* A row of a summary list that pads its own rows, such as a swatch's image. */
  .pd-bare {
    padding: 0;
  }

  .pd-swipe > .pd-swipe-row {
    padding: calc(0.625em + (var(--lumo-border-radius) / 4) - 1px);
  }

  /* A title over a line about it, such as an image's alt text over its URL. */
  .pd-stack {
    display: grid;
    gap: 0.125rem;
    min-width: 0;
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

  .pd-pick-chips {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.375rem;
  }

  .pd-pick {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    box-sizing: border-box;
    max-width: 100%;
    min-height: 2rem;
    padding: 0 0.625rem;
    border: 1px dashed var(--lumo-contrast-30pct);
    border-radius: 999px;
    background: transparent;
    color: var(--lumo-secondary-text-color);
    font: inherit;
    cursor: pointer;
  }

  .pd-pick:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .pd-pick:focus-visible {
    outline: 2px solid var(--lumo-primary-color-50pct);
    outline-offset: 2px;
  }

  .pd-pick-label {
    overflow-wrap: anywhere;
  }

  .pd-pick-on {
    border-style: solid;
    border-color: var(--lumo-primary-color-50pct);
    background: var(--lumo-base-color);
    color: var(--lumo-body-text-color);
    font-weight: 500;
  }

  .pd-pick-check {
    flex-shrink: 0;
    box-sizing: border-box;
    width: 1rem;
    height: 1rem;
    padding: 0.125rem;
    border: 1px solid var(--lumo-contrast-40pct);
    border-radius: 50%;
    color: transparent;
  }

  .pd-pick-on .pd-pick-check {
    border-color: var(--lumo-primary-color);
    background: var(--lumo-primary-color);
    color: var(--lumo-primary-contrast-color);
  }
`;
