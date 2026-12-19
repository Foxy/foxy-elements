import type { TemplateResult } from 'lit-html';
import type { Data } from '../types';

import { html } from 'lit-html';

/** How many of the variants it deletes the dialog names; it counts the rest. */
const LISTED = 20;

/**
 * The body of the dialog that asks before a save deletes variants: those it re-makes from
 * others, those it deletes for good with their stock (the first 20, then how many more), then
 * Go back or Delete and save. Its classes are in the row styles, which the form's dialogs have.
 */
export function renderDeleteConfirmation(params: {
  t: (key: string, options?: Record<string, unknown>) => string;
  /** Every variant the save deletes. */
  all: Data[];
  /** The variants among them that combinations still to be made replace. */
  remadeFrom: Data[];
  /** How many combinations the save makes again. */
  remadeTo: number;
  onCancel: () => void;
  onConfirm: () => void;
}): TemplateResult {
  const { t, all, remadeFrom } = params;
  const count = all.length;
  const deleting = all.filter(v => !remadeFrom.includes(v));

  return html`
    <div class="grid gap-m font-lumo text-m text-body" data-testid="delete-confirmation-body">
      <p class="font-medium">${t('delete-variants.title', { count })}</p>
      ${remadeFrom.length
        ? html`
            <p class="text-s" data-testid="confirm-remade">
              ${t('delete-variants.remade', { from: remadeFrom.length, to: params.remadeTo })}
            </p>
          `
        : ''}
      ${deleting.length
        ? html`
            <p class="text-s">${t('delete-variants.message')}</p>
            <ul class="pd-delete-list">
              ${deleting
                .slice(0, LISTED)
                .map(
                  variant => html`
                    <li data-testid="deleting">
                      <span class="pd-mono">${variant.sku}</span> · ${stockNote(variant, t)}
                    </li>
                  `
                )}
            </ul>
            ${deleting.length > LISTED
              ? html`<p class="text-s" data-testid="deleting-more">
                  ${t('delete-variants.more', { count: deleting.length - LISTED })}
                </p>`
              : ''}
          `
        : ''}
      <!-- One above the other: the confirm button's label is too long to share a line. -->
      <div class="grid gap-s">
        <foxy-internal-button
          theme="primary error"
          data-testid="delete-confirm"
          @click=${params.onConfirm}
        >
          ${t('delete-variants.button', { count })}
        </foxy-internal-button>
        <foxy-internal-button data-testid="delete-cancel" @click=${params.onCancel}>
          ${t('delete-variants.cancel')}
        </foxy-internal-button>
      </div>
    </div>
  `;
}

/** What has focus, inside shadow roots too, to give it back when a dialog closes. */
export function focusedElement(): HTMLElement | undefined {
  let element = document.activeElement;
  while (element?.shadowRoot?.activeElement) element = element.shadowRoot.activeElement;
  return element instanceof HTMLElement ? element : undefined;
}

/** A deleted variant's stock in words: not tracked, none, or how many. */
function stockNote(
  variant: Data,
  t: (key: string, options?: Record<string, unknown>) => string
): string {
  if (variant.stock_level === null || variant.stock_level === undefined) {
    return t('delete-variants.untracked');
  }
  if (variant.stock_level === 0) return t('delete-variants.no_stock');
  return t('delete-variants.in_stock', { count: variant.stock_level });
}
