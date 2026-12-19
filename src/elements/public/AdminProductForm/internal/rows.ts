import type { SVGTemplateResult, TemplateResult } from 'lit-html';
import type { LitElement } from 'lit-element';
import type { NucleonElement } from '../../NucleonElement/NucleonElement';

import { ifDefined } from 'lit-html/directives/if-defined';
import { html, svg } from 'lit-html';

/** The grip that shows a row or tile can be dragged. */
export const GRIP_ICON = html`
  <svg
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    stroke-width="1.6"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d="M6 4h.01M10 4h.01M6 8h.01M10 8h.01M6 12h.01M10 12h.01"></path>
  </svg>
`;

/** A plus, reorder arrows, a check, a pencil and an ×, drawn on the 16px grid the form's icons use. */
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

export function move<T>(list: T[], from: number, to: number): T[] {
  const result = [...list];
  result.splice(to, 0, ...result.splice(from, 1));
  return result;
}

/** `list` without the item at `index`. */
export function without<T>(list: T[], index: number): T[] {
  return list.filter((_, i) => i !== index);
}

/** How many rows a row slides while the row at `from` is dragged over `over`. */
function sortShift(index: number, from: number | null, over: number | null): number {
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
// Assumes rows of one height, as images do; measure each row if a row grows.
export function sortSlotAt(first: HTMLElement | null, clientY: number, count: number): number {
  if (!first || count === 0) return 0;
  const step = first.offsetHeight + 1; // A summary's rows are 1px apart.
  // The slide as it is drawn now, part way through its transition or not.
  const slide = new DOMMatrix(getComputedStyle(first).transform).m42;
  const top = first.getBoundingClientRect().top - slide;
  return Math.min(count - 1, Math.max(0, Math.floor((clientY - top) / step)));
}

/**
 * Starts dragging `node`, carrying its position: Firefox starts a drag only when it
 * carries data.
 */
export function startDrag(evt: DragEvent, index: number, node: HTMLElement, x = 16, y = 16): void {
  if (!evt.dataTransfer) return;
  evt.dataTransfer.setData('text/plain', String(index));
  evt.dataTransfer.effectAllowed = 'move';
  evt.dataTransfer.setDragImage(node, x, y);
}

/**
 * A row of a summary list while the list is reordered, as image tiles are: the whole row is
 * the drag handle, and the up and down arrows move it. While a row is dragged, the rows
 * between it and where it would land slide out of the way.
 */
export function sortableRow(params: {
  testid: string;
  index: number;
  /** What the row is called, for screen readers. */
  name: string;
  /** How to move a row, as its title and in its name. */
  hint: string;
  /** The position of the row being dragged, and of where it would land. */
  from: number | null;
  over: number | null;
  /** How many rows the list has, which bound where a row can move. */
  count: number;
  /** The row's `data-name`, if it has one. */
  dataName?: string;
  onDragStart: () => void;
  onDragEnd: () => void;
  /** Moves the row to `to`, which is a place in the list. */
  onMove: (to: number) => void;
  content: TemplateResult;
}): TemplateResult {
  const { index, from } = params;
  const shift = sortShift(index, from, params.over);
  return html`
    <div
      class="pd-sortable ${from === null ? '' : 'pd-sorting'} ${from === index
        ? 'pd-dragging'
        : ''}"
      style=${shift ? `transform: translateY(calc(${shift} * (100% + 1px)))` : ''}
      data-testid=${params.testid}
      data-name=${ifDefined(params.dataName)}
      data-index=${index}
      role="button"
      tabindex="0"
      aria-label=${`${params.name}. ${params.hint}`}
      title=${params.hint}
      draggable="true"
      @dragstart=${(evt: DragEvent) => {
        startDrag(evt, index, evt.currentTarget as HTMLElement);
        params.onDragStart();
      }}
      @dragend=${params.onDragEnd}
      @keydown=${(evt: KeyboardEvent) => {
        let step = 0;
        if (evt.key === 'ArrowUp') step = -1;
        else if (evt.key === 'ArrowDown') step = 1;
        if (!step) return;
        evt.preventDefault();
        const to = index + step;
        if (to >= 0 && to < params.count) params.onMove(to);
      }}
    >
      <span class="pd-grip" aria-hidden="true">${GRIP_ICON}</span>
      ${params.content}
    </div>
  `;
}

/** A summary list's row with Remove behind it, a swipe or a hover away. Locked, the row alone. */
export function swipeRow(params: {
  testid: string;
  removeTestid: string;
  removeText: string;
  removeLabel?: string;
  locked: boolean;
  onRemove: () => void;
  content: TemplateResult;
}): TemplateResult {
  if (params.locked) return params.content;
  return html`
    <foxy-swipe-actions class="pd-swipe" data-testid=${params.testid}>
      ${params.content}
      <foxy-internal-button
        slot="action"
        theme="primary error"
        class="h-full rounded-none"
        data-testid=${params.removeTestid}
        aria-label=${ifDefined(params.removeLabel)}
        @click=${params.onRemove}
      >
        ${params.removeText}
      </foxy-internal-button>
    </foxy-swipe-actions>
  `;
}

/** The last row of a summary list, which adds a row in a dialog. */
export function addRow(params: {
  testid: string;
  text: string;
  disabled?: boolean;
  onClick: (opener: HTMLElement) => void;
}): TemplateResult {
  return html`
    <div>
      <button
        type="button"
        class="pd-row-button"
        data-testid=${params.testid}
        aria-haspopup="dialog"
        ?disabled=${!!params.disabled}
        @click=${(evt: Event) => params.onClick(evt.currentTarget as HTMLElement)}
      >
        <span class="text-primary font-medium">
          ${params.text} ${inlineIcon('add', `${params.testid}-icon`)}
        </span>
      </button>
    </div>
  `;
}

/** A dialog's Remove, which looks and sits as a form's Delete does. */
export function removeButton(params: {
  testid: string;
  text: string;
  disabled: boolean;
  onClick: () => void;
}): TemplateResult {
  return html`
    <div class="flex">
      <foxy-internal-button
        theme="error"
        data-testid=${params.testid}
        ?disabled=${params.disabled}
        @click=${params.onClick}
      >
        ${params.text}
      </foxy-internal-button>
    </div>
  `;
}

/** Reorder, or Done while reordering, on a list's title line. */
export function reorderToggle(params: {
  testid: string;
  reordering: boolean;
  t: (key: string) => string;
  onToggle: () => void;
}): TemplateResult {
  const key = params.reordering ? 'done' : 'reorder';
  return html`
    <foxy-internal-button
      theme="tertiary-inline"
      class="text-m"
      data-testid=${params.testid}
      aria-pressed=${params.reordering ? 'true' : 'false'}
      @click=${params.onToggle}
    >
      ${params.t(key)} ${inlineIcon(key, `${params.testid}-icon`)}
    </foxy-internal-button>
  `;
}

/** A list's title, drawn by the control so an action can sit on its line. */
export function listTitle(
  testid: string,
  title: string,
  action: TemplateResult | ''
): TemplateResult {
  return html`
    <div class="leading-s mb-s flex items-center justify-between gap-s">
      <p class="font-medium text-body text-l" data-testid=${testid}>${title}</p>
      ${action}
    </div>
  `;
}

/**
 * A dialog that edits a copy until Save or Create, as the product form's lists use: alert,
 * closable and editable, with the form handed to the controls in it.
 */
export function productFormDialog(params: {
  testid: string;
  /** The text keys of its title and of its Save button. */
  header: string;
  saveKey: string;
  nucleon: NucleonElement<any> | null;
  /** False keeps the dialog open, such as to show what is wrong. */
  beforeSave: () => boolean;
  content: () => TemplateResult;
  onHide: (cancelled: boolean) => void;
}): TemplateResult {
  return html`
    <foxy-internal-admin-product-form-dialog
      infer=""
      data-testid=${params.testid}
      header=${params.header}
      save-key=${params.saveKey}
      alert
      closable
      editable
      .nucleon=${params.nucleon}
      .beforeSave=${params.beforeSave}
      .content=${params.content}
      @hide=${(evt: CustomEvent<{ cancelled: boolean }>) => params.onHide(evt.detail.cancelled)}
    >
    </foxy-internal-admin-product-form-dialog>
  `;
}

/**
 * Focuses what `selector` finds in `dialog`'s window, once `host` and the dialog have drawn
 * what changed.
 */
export async function focusInDialog(
  host: LitElement,
  dialog: LitElement | null,
  selector: string
): Promise<void> {
  await host.updateComplete;
  await dialog?.updateComplete;
  (dialog ?? host).renderRoot.querySelector<HTMLElement>(selector)?.focus();
}
