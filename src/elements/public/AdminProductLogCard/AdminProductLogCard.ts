import type { TemplateResult } from 'lit-html';
import type { Data, ProductLogChange } from './types';

import { ConfigurableMixin } from '../../../mixins/configurable';
import { TranslatableMixin } from '../../../mixins/translatable';
import { InternalCard } from '../../internal/InternalCard/InternalCard';
import { html, svg } from 'lit-html';

const NS = 'admin-product-log-card';
const Base = ConfigurableMixin(TranslatableMixin(InternalCard, NS));

const TYPES = ['created', 'updated', 'deleted', 'stock_adjustment', 'stock_reset'];
const SOURCES = ['mit_admin', 'mit_api', 'mit_system', 'cit_customer_portal'];
const STOCK_TYPES = ['stock_adjustment', 'stock_reset'];
/** Why the API deleted a product itself, as `details.reason` gives it. */
const DELETE_REASONS = ['parent_deleted', 'option_removed', 'option_value_removed'];
/** Heroicons (MIT), 20px solid: one for each kind of entry. */
const ICONS = {
  created:
    'M10.75 4.75a.75.75 0 0 0-1.5 0v4.5h-4.5a.75.75 0 0 0 0 1.5h4.5v4.5a.75.75 0 0 0 1.5 0v-4.5h4.5a.75.75 0 0 0 0-1.5h-4.5v-4.5Z',
  updated:
    'm2.695 14.762-1.262 3.155a.5.5 0 0 0 .65.65l3.155-1.262a4 4 0 0 0 1.343-.886L17.5 5.501a2.121 2.121 0 0 0-3-3L3.58 13.419a4 4 0 0 0-.885 1.343Z',
  deleted:
    'M8.75 1A2.75 2.75 0 0 0 6 3.75v.443c-.795.077-1.584.176-2.365.298a.75.75 0 1 0 .23 1.482l.149-.022.841 10.518A2.75 2.75 0 0 0 7.596 19h4.807a2.75 2.75 0 0 0 2.742-2.53l.841-10.52.149.023a.75.75 0 0 0 .23-1.482A41.03 41.03 0 0 0 14 4.193V3.75A2.75 2.75 0 0 0 11.25 1h-2.5ZM10 4c.84 0 1.673.025 2.5.075V3.75c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25v.325C8.327 4.025 9.16 4 10 4ZM8.58 7.72a.75.75 0 0 0-1.5.06l.3 7.5a.75.75 0 1 0 1.5-.06l-.3-7.5Zm4.34.06a.75.75 0 1 0-1.5-.06l-.3 7.5a.75.75 0 1 0 1.5.06l.3-7.5Z',
  stock:
    'M2.24 6.8a.75.75 0 0 0 1.06-.04l1.95-2.1v8.59a.75.75 0 0 0 1.5 0V4.66l1.95 2.1a.75.75 0 1 0 1.1-1.02l-3.25-3.5a.75.75 0 0 0-1.1 0L2.2 5.74a.75.75 0 0 0 .04 1.06Zm8 6.4a.75.75 0 0 0-.04 1.06l3.25 3.5a.75.75 0 0 0 1.1 0l3.25-3.5a.75.75 0 1 0-1.1-1.02l-1.95 2.1V6.75a.75.75 0 0 0-1.5 0v8.59l-1.95-2.1a.75.75 0 0 0-1.06-.04Z',
  order:
    'M1 1.75A.75.75 0 0 1 1.75 1h1.628a1.75 1.75 0 0 1 1.734 1.51L5.18 3a65.25 65.25 0 0 1 13.36 1.412.75.75 0 0 1 .58.875 48.645 48.645 0 0 1-1.618 6.2.75.75 0 0 1-.712.513H6a2.503 2.503 0 0 0-2.292 1.5H17.25a.75.75 0 0 1 0 1.5H2.76a.75.75 0 0 1-.748-.807 4.002 4.002 0 0 1 2.716-3.486L3.626 2.716a.25.25 0 0 0-.248-.216H1.75A.75.75 0 0 1 1 1.75ZM6 17.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0ZM15.5 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z',
  reset:
    'M15.312 11.424a5.5 5.5 0 0 1-9.201 2.466l-.312-.311h2.433a.75.75 0 0 0 0-1.5H3.989a.75.75 0 0 0-.75.75v4.242a.75.75 0 0 0 1.5 0v-2.43l.31.31a7 7 0 0 0 11.712-3.138.75.75 0 0 0-1.449-.39Zm1.23-3.723a.75.75 0 0 0 .219-.53V2.929a.75.75 0 0 0-1.5 0V5.36l-.31-.31A7 7 0 0 0 3.239 8.188a.75.75 0 1 0 1.448.389A5.5 5.5 0 0 1 13.89 6.11l.311.31h-2.432a.75.75 0 0 0 0 1.5h4.243a.75.75 0 0 0 .53-.219Z',
  problem:
    'M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495ZM10 5a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 10 5Zm0 9a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z',
  other:
    'M3 10a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0ZM8.5 10a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0ZM15.5 8.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z',
};
/** The icon's circle: as tall as the title and the line under it. */
const AVATAR_SIZE =
  'calc((var(--lumo-font-size-m) + var(--lumo-font-size-s)) * var(--lumo-line-height-s) + var(--lumo-space-xs))';
/** How many changed fields an edit names before "and 3 more". */
const MAX_FIELDS = 2;
/** The longest text an edit shows as a value; a field with longer text shows only its name. */
const MAX_VALUE_LENGTH = 30;

/** A value short and plain enough to show: nothing, a number, yes or no, or a short line of text. */
function isShort(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'number' || typeof value === 'boolean') return true;
  return typeof value === 'string' && value.length <= MAX_VALUE_LENGTH && !value.includes('\n');
}

/** A field's name in words, for a field the translations don't name: `discount_details` → "Discount details". */
function humanize(name: string): string {
  const words = name.replace(/[._]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * What kind of entry this is, for its title and icon. A failed stock change says only that it
 * failed: "Stock change failed". Stock that went down for a transaction was taken by that order:
 * "Stock taken by order". Neither names a source.
 */
function entryKind(data: Data): {
  isStock: boolean;
  stock: ProductLogChange | undefined;
  failed: boolean;
  takenByOrder: boolean;
  typeKey: string;
  icon: keyof typeof ICONS;
  tint: string;
} {
  const isStock = STOCK_TYPES.includes(data.type);
  const stock = isStock ? data.changes?.stock_level : undefined;
  const failed = isStock && !!data.error_message;
  const takenByOrder =
    isStock && !failed && !!data.transaction_id && Number(stock?.after) < Number(stock?.before);

  let typeKey = 'type_other';
  if (failed) typeKey = 'type_stock_failed';
  else if (takenByOrder) typeKey = 'type_stock_taken_by_order';
  else if (TYPES.includes(data.type)) typeKey = `type_${data.type}`;

  let icon: keyof typeof ICONS = 'other';
  if (failed || data.details?.oversold) icon = 'problem';
  else if (takenByOrder) icon = 'order';
  else if (data.type === 'stock_adjustment') icon = 'stock';
  else if (data.type === 'stock_reset') icon = 'reset';
  else if (data.type === 'created' || data.type === 'updated' || data.type === 'deleted') {
    icon = data.type;
  }

  let tint = '';
  if (icon === 'problem' || icon === 'deleted') tint = 'error';
  else if (icon === 'created') tint = 'success';
  return { isStock, stock, failed, takenByOrder, typeKey, icon, tint };
}

/**
 * Card element for an entry in a product's log (`fx:product_log`): what
 * happened and when, who or what did it, and a short line in plain words
 * about what changed.
 *
 * @element foxy-admin-product-log-card
 * @since 1.62.0
 */
export class AdminProductLogCard extends Base<Data> {
  renderBody(): TemplateResult {
    const data = this.data;
    // Empty lines as tall as an entry's first two, so the spinner's states have room.
    if (!data) {
      return html`
        <div class="flex items-center" style="gap: var(--lumo-space-m)" aria-hidden="true">
          ${this.__renderAvatar(null, '')}
          <div class="grid gap-xs text-m font-lumo leading-s">
            <div>&ZeroWidthSpace;</div>
            <div class="text-s">&ZeroWidthSpace;</div>
          </div>
        </div>
      `;
    }

    // A stock entry says its count on the line under the title: "14 → 12", or for one that
    // failed, "2 requested, 1 left".
    const details = data.details ?? {};
    const { requested, available } = details;
    const { isStock, stock, failed, takenByOrder, typeKey, icon, tint } = entryKind(data);
    const shortage = failed && requested != null && available != null;
    const sourceKey = SOURCES.includes(data.source ?? '')
      ? `source_${data.source}`
      : 'source_other';
    const reason = String(details.reason ?? '');
    let stockLine: TemplateResult | null = null;
    if (shortage) {
      stockLine = html`
        <foxy-i18n
          data-testid="shortage"
          infer=""
          key="stock_shortage"
          .options=${{ requested, available }}
        >
        </foxy-i18n>
      `;
    } else if (stock && !failed) {
      stockLine = html`<span data-testid="stock"
        >${this.__change(stock.before, stock.after)}</span
      >`;
    }
    const summary = [
      stockLine,
      isStock && details.oversold
        ? html`<foxy-i18n data-testid="oversold" infer="" key="oversold"></foxy-i18n>`
        : null,
      data.type === 'deleted' && DELETE_REASONS.includes(reason)
        ? html`
            <foxy-i18n data-testid="reason" infer="" key=${`deleted_${reason}`} .options=${details}>
            </foxy-i18n>
          `
        : null,
      ...(isStock || data.type === 'created' || data.type === 'deleted' ? [] : this.__fields()),
      data.transaction_id
        ? html`
            <foxy-i18n
              data-testid="transaction"
              infer=""
              key="transaction"
              .options=${{ id: data.transaction_id }}
            >
            </foxy-i18n>
          `
        : null,
    ].filter(part => part !== null);

    return html`
      <div class="flex items-center" style="gap: var(--lumo-space-m)">
        ${this.__renderAvatar(icon, tint)}
        <div class="grid gap-xs text-body text-m font-lumo leading-s flex-1 min-w-0">
          <div class="flex justify-between items-center" style="gap: 0.75rem">
            <span class="font-medium truncate" data-testid="title">
              <foxy-i18n data-testid="type" infer="" key=${typeKey} .options=${{ type: data.type }}>
              </foxy-i18n>
              ${data.source && !failed && !takenByOrder
                ? html`
                    <foxy-i18n
                      data-testid="source"
                      infer=""
                      key=${sourceKey}
                      .options=${{ source: data.source }}
                    >
                    </foxy-i18n>
                  `
                : ''}
            </span>
            <span class="text-s text-tertiary flex-shrink-0" data-testid="date">
              <foxy-i18n infer="" key="date" .options=${{ value: data.date_created }}></foxy-i18n>
            </span>
          </div>

          ${summary.length
            ? html`
                <div class="text-s text-secondary" data-testid="summary">
                  ${summary.map(
                    (part, index) => html`
                      ${index > 0
                        ? html`<span class="text-tertiary" aria-hidden="true">&bull;</span>`
                        : ''}
                      ${part}
                    `
                  )}
                </div>
              `
            : ''}
          ${data.error_message && !shortage
            ? html`<p class="text-s text-error" data-testid="error">${data.error_message}</p>`
            : ''}
        </div>
      </div>
    `;
  }

  /**
   * An edit's changed fields in words, for the line under the title: the short ones first, with
   * their values ("Price: 17.99 → 19.99"), the rest by name only, and "and 3 more" past the first two.
   */
  private __fields(): TemplateResult[] {
    const fields = Object.entries(this.data?.changes ?? {});
    // IDs and dates mean nothing to read, so those fields show only their name.
    const plain = ([field, change]: [string, ProductLogChange]) =>
      !/_(id|at)$/.test(field) && isShort(change?.before) && isShort(change?.after);
    const sorted = [...fields.filter(plain), ...fields.filter(field => !plain(field))];
    const more = sorted.length - MAX_FIELDS;

    return sorted.slice(0, MAX_FIELDS).map((field, index, shown) => {
      const [path, change] = field;
      const name = path.replace(/^definition\./, '');
      const label = this.t(`field_${name}`, { defaultValue: humanize(name) });
      const last = index === shown.length - 1 && more > 0;
      return html`
        <span data-testid="field">
          ${plain(field) ? html`${label}: ${this.__change(change?.before, change?.after)}` : label}
          ${last ? this.t('and_more', { count: more }) : ''}
        </span>
      `;
    });
  }

  /** A round icon for the kind of entry, tinted green or red when it matters. The title says it in words. */
  private __renderAvatar(icon: keyof typeof ICONS | null, tint: string): TemplateResult {
    // Whole class names, so Tailwind finds them.
    let colors = 'text-body bg-contrast-5';
    if (tint === 'error') colors = 'text-error bg-error-10';
    else if (tint === 'success') colors = 'text-success bg-success-10';
    return html`
      <div
        class="flex flex-shrink-0 rounded-full ${colors}"
        style="width: ${AVATAR_SIZE}; height: ${AVATAR_SIZE}"
        aria-hidden="true"
        data-testid="icon"
        data-icon=${icon ?? ''}
      >
        ${icon
          ? svg`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" class="m-auto" style="width: 50%; height: 50%"><path fill-rule="evenodd" clip-rule="evenodd" d=${ICONS[icon]} /></svg>`
          : ''}
      </div>
    `;
  }

  /** "14 → 12", with the arrow read out as a word. */
  private __change(before: unknown, after: unknown): TemplateResult {
    return html`
      ${this.__value(before)}
      <span aria-hidden="true">→</span>
      <foxy-i18n class="sr-only" infer="" key="becomes"></foxy-i18n>
      ${this.__value(after)}
    `;
  }

  private __value(value: unknown): string {
    if (value === null || value === undefined || value === '') return '—';
    if (typeof value === 'boolean') return this.t(value ? 'yes' : 'no');
    return String(value);
  }
}
