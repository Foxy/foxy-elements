import type { SVGTemplateResult, TemplateResult } from 'lit-html';

import { html, svg } from 'lit-html';

/**
 * Whether what the merchant is done with covers `path`: a field they have left, an entry
 * they closed (its path), or everything once a save was tried (`''`).
 */
export function isShown(path: string, shown: readonly string[]): boolean {
  return shown.some(done => done === '' || path === done || path.startsWith(`${done}.`));
}

/** The `path` of the field that a `focusout` event left, if it was one. */
export function leftField(evt: Event): string | undefined {
  const field = (evt.composedPath() as HTMLElement[]).find(node => node.dataset?.field);
  return field?.dataset.field;
}

export const ACCEPTED_IMAGE_TYPES = 'image/jpeg,image/png,image/gif,image/webp';

const ICON_PATHS = {
  up: 'M4 10l4-4 4 4',
  down: 'M4 6l4 4 4-4',
  left: 'M10 4L6 8l4 4',
  right: 'M6 4l4 4-4 4',
  remove: 'M4 4l8 8M12 4l-8 8',
  add: 'M8 3v10M3 8h10',
  grip: 'M6 4h.01M10 4h.01M6 8h.01M10 8h.01M6 12h.01M10 12h.01',
  link: 'M6.8 9.2l2.4-2.4M7.3 4.7l.9-.9a2.6 2.6 0 013.7 3.7l-.9.9M8.7 11.3l-.9.9a2.6 2.6 0 01-3.7-3.7l.9-.9',
};

export function icon(name: keyof typeof ICON_PATHS, filled = false): TemplateResult {
  return html`
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill=${filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d=${ICON_PATHS[name]}></path>
    </svg>
  `;
}

export const PLACEHOLDER_IMAGE =
  'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="40" height="40"%3E%3Crect width="40" height="40" fill="%23E8E8E8"/%3E%3C/svg%3E';

/** What a preview loads: the small version of the image where there is one. */
export function previewSrc(
  src: string | undefined,
  getThumbnailUrl: ((src: string) => string) | null | undefined
): string {
  if (!src) return PLACEHOLDER_IMAGE;
  return getThumbnailUrl?.(src) || src;
}

/** For a preview that fails: the image itself in place of its small version, then a placeholder. */
export function previewFallback(src: string | undefined): (evt: Event) => void {
  return evt => {
    const img = evt.currentTarget as HTMLImageElement;
    const tried = img.getAttribute('src');
    if (tried === PLACEHOLDER_IMAGE) return;
    img.setAttribute('src', src && tried !== src ? src : PLACEHOLDER_IMAGE);
  };
}

/** "Price +79.50 · Weight +0.5" for the changes a value makes, or nothing. */
export function amountSummary(
  item: { price_mod?: number | string; weight_mod?: number | string },
  t: (key: string, options?: Record<string, unknown>) => string
): string {
  const signed = (amount: number | string) => (Number(amount) > 0 ? `+${amount}` : String(amount));
  const isSet = (amount: number | string | undefined): amount is number | string =>
    amount !== undefined && amount !== '' && Number(amount) !== 0;
  return [
    isSet(item.price_mod) ? t('amounts_price', { amount: signed(item.price_mod) }) : '',
    isSet(item.weight_mod) ? t('amounts_weight', { amount: signed(item.weight_mod) }) : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

export function move<T>(list: T[], from: number, to: number): T[] {
  const result = [...list];
  result.splice(to, 0, ...result.splice(from, 1));
  return result;
}

/** Sets `key` to `value`, or removes it when the value is empty. */
export function withField<T>(item: T, key: string, value: unknown): T {
  const result = { ...item } as Record<string, unknown>;
  if (value === '' || value === undefined || value === null) delete result[key];
  else result[key] = value;
  return result as T;
}

/** A decimal amount as typed; a weight as a number. Empty removes the field. */
export function parseWeight(value: string): number | string | undefined {
  if (value === '') return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : value;
}

/** Plus, up and down arrows, a check and a pencil, drawn on the 16px grid the form's icons use. */
export const INLINE_ICONS = {
  add: 'M8 3v10M3 8h10',
  reorder: 'M5 13V3M2.5 5.5 5 3l2.5 2.5M11 3v10M8.5 10.5 11 13l2.5-2.5',
  done: 'M3 8.5 6.5 12 13 4.5',
  details: 'M10 3.5 12.5 6 6 12.5H3.5V10z',
  remove: 'M4.5 4.5 11.5 11.5M11.5 4.5 4.5 11.5',
};

/**
 * An icon after the words of an inline button: as tall as the letters, so the
 * line keeps its height, and stroked to match the button's medium weight.
 */
export function inlineIcon(name: keyof typeof INLINE_ICONS, testid: string): SVGTemplateResult {
  return svg`<svg class="pd-inline-icon" data-testid=${testid} viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${INLINE_ICONS[name]}></path></svg>`;
}

/**
 * A text row of a summary list, as the form's own fields are, for a dialog that edits a
 * copy: its mistake shows under it, since the form's own checks don't see the copy.
 */
export function summaryText(params: {
  /** The text namespace of its clear button, since it infers nothing: see `disabled`. */
  ns: string;
  label: string;
  placeholder: string;
  value: string | undefined;
  error: string | undefined;
  path: string;
  locked: boolean;
  testid: string;
  onChange: (value: string) => void;
}): TemplateResult {
  return html`
    <div data-field=${params.path} data-invalid=${params.error ? 'true' : 'false'}>
      <!-- No infer: an inferring control takes its disabled state from its parents. -->
      <foxy-internal-text-control
        layout="summary-item"
        ns=${params.ns}
        data-testid=${params.testid}
        .label=${params.label}
        .helperText=${''}
        .placeholder=${params.placeholder}
        .getValue=${() => params.value ?? ''}
        .setValue=${params.onChange}
        ?disabled=${params.locked}
      >
      </foxy-internal-text-control>
      ${params.error
        ? html`<p class="text-xs text-error" data-testid="${params.testid}-error">
            ${params.error}
          </p>`
        : ''}
    </div>
  `;
}

/**
 * A capture listener for a list of rows in a dialog: Enter presses the dialog's Save or
 * Create, rather than submitting the product form.
 */
export function enterSaves(dialog: () => { save: () => Promise<void> } | null): {
  capture: boolean;
  handleEvent: (evt: KeyboardEvent) => void;
} {
  return {
    capture: true,
    handleEvent: (evt: KeyboardEvent): void => {
      if (evt.key !== 'Enter') return;
      evt.stopPropagation();
      evt.preventDefault();
      void dialog()?.save();
    },
  };
}

/** As with images: how many rows a row slides while the row at `from` is dragged over `over`. */
export function sortShift(index: number, from: number | null, over: number | null): number {
  if (from === null || over === null) return 0;
  if (index === from) return over - from;
  if (from < index && index <= over) return -1;
  if (over <= index && index < from) return 1;
  return 0;
}

/**
 * The position a row dropped at `clientY` would take among `count` rows starting at `first`.
 * Reads the rows where they sit before sliding, so a row sliding under the pointer doesn't
 * change the answer.
 */
// ponytail: assumes rows of one height, as images do; measure each row if a row grows.
export function sortSlotAt(first: HTMLElement | null, clientY: number, count: number): number {
  if (!first || count === 0) return 0;
  const step = first.offsetHeight + 1; // A summary's rows are 1px apart.
  // The slide as it is drawn now, part way through its transition or not.
  const slide = new DOMMatrix(getComputedStyle(first).transform).m42;
  const top = first.getBoundingClientRect().top - slide;
  return Math.min(count - 1, Math.max(0, Math.floor((clientY - top) / step)));
}
