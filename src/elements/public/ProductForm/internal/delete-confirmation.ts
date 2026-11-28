import type { TemplateResult } from 'lit-html';
import type { Data } from '../types';

import { html } from 'lit-html';

/**
 * Asks before a save deletes variants: those it re-makes from others, those it deletes for
 * good, with their stock, then Go back or Delete and save. Shown as a modal `<dialog>`: see
 * `showWhileRendered`.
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
    <dialog
      class="pd-overlay"
      role="alertdialog"
      data-testid="delete-confirmation"
      aria-labelledby="delete-confirmation-title"
      @cancel=${params.onCancel}
    >
      <div class="pd-dialog">
        <h2 id="delete-confirmation-title" class="text-l font-medium">
          ${t('variants.confirm_title', { count })}
        </h2>
        ${remadeFrom.length
          ? html`
              <p class="text-s" data-testid="confirm-remade">
                ${t('variants.confirm_remade', { from: remadeFrom.length, to: params.remadeTo })}
              </p>
            `
          : ''}
        ${deleting.length ? html`<p class="text-s">${t('variants.confirm_message')}</p>` : ''}
        <ul class="pd-delete-list">
          ${deleting.map(
            variant => html`
              <li data-testid="deleting">
                <span class="pd-mono">${variant.sku}</span> ·
                ${variant.stock_level === null || variant.stock_level === undefined
                  ? t('variants.confirm_untracked')
                  : variant.stock_level === 0
                  ? t('variants.confirm_no_stock')
                  : t('variants.confirm_in_stock', { count: variant.stock_level })}
              </li>
            `
          )}
        </ul>
        <div class="flex justify-end" style="gap: 0.5rem; padding-top: 0.25rem">
          <button
            type="button"
            class="pd-button pd-button-secondary"
            data-testid="delete-cancel"
            autofocus
            @click=${params.onCancel}
          >
            ${t('variants.confirm_cancel')}
          </button>
          <button
            type="button"
            class="pd-button pd-button-danger"
            data-testid="delete-confirm"
            @click=${params.onConfirm}
          >
            ${t('variants.confirm_button', { count })}
          </button>
        </div>
      </div>
    </dialog>
  `;
}

/**
 * Shows the `<dialog data-testid="{testid}">` in `root` as a modal once it's rendered, and
 * gives focus back to what had it once it's gone. As a modal, the browser moves focus into it,
 * keeps it there and closes it on Escape. `openers` keeps what had focus, by testid.
 */
export function showWhileRendered(
  root: ParentNode,
  testid: string,
  openers: Map<string, HTMLElement | null>
): void {
  const dialog = root.querySelector<HTMLDialogElement>(`dialog[data-testid="${testid}"]`);

  if (dialog && !dialog.open) {
    let opener = document.activeElement;
    while (opener?.shadowRoot?.activeElement) opener = opener.shadowRoot.activeElement;
    openers.set(testid, opener instanceof HTMLElement ? opener : null);
    dialog.showModal();
  } else if (!dialog && openers.has(testid)) {
    const opener = openers.get(testid);
    openers.delete(testid);
    if (opener?.isConnected) opener.focus();
  }
}
