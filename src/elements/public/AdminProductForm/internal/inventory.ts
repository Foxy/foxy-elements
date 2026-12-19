import type { ProductDefinition } from '../types';
import type { AdminProductForm } from '../AdminProductForm';
import type { TemplateResult } from 'lit-html';

import { groupProducts, stockSummary } from '../listing';
import { editDefinition } from './fields';
import { ifDefined } from 'lit-html/directives/if-defined';
import { html } from 'lit-html';

/** A code that identifies the product in feeds and search, or its brand. */
export type Identifier = 'brand' | 'gtin' | 'mpn';

/** A brand or code row, its inherited value as the placeholder. Emptied, it's inherited again. */
export function identifierRow(
  form: AdminProductForm,
  key: Identifier,
  inherited: ProductDefinition | undefined
): TemplateResult {
  // Trimmed once the field is left, or before its Enter saves, not as it's typed: that would
  // drop the space before the next word. Capture, so Enter trims before the input saves.
  const trim = {
    capture: true,
    handleEvent: (evt: Event) => {
      if (evt.type === 'keydown' && (evt as KeyboardEvent).key !== 'Enter') return;
      const value = form.form.definition?.[key];
      // A saved value is left as it is, so passing through its field changes nothing.
      const saved = (form.data?.definition as ProductDefinition | undefined)?.[key];
      if (typeof value === 'string' && value !== value.trim() && value !== saved) {
        editDefinition(form, key, value.trim());
      }
    },
  };

  return html`
    <foxy-internal-text-control
      layout="summary-item"
      infer=${key}
      helper-text-as-tooltip
      placeholder=${ifDefined(inherited?.[key] || undefined)}
      .getValue=${() => form.form.definition?.[key] ?? ''}
      .setValue=${(value: string) => editDefinition(form, key, value.trim() ? value : '')}
      @focusout=${trim}
      @keydown=${trim}
    >
    </foxy-internal-text-control>
  `;
}

/**
 * The Inventory section's groups: the codes stock tools match the item by; tracking and the
 * count; the low-stock alert with the count it goes off at; then a link to the inventory.
 */
export function renderInventory(
  form: AdminProductForm,
  inherited: ProductDefinition | undefined
): TemplateResult {
  const level = form.form.stock_level;
  // A count, 0 included, is what tracks the stock.
  const tracked = level !== null && level !== undefined;

  return html`
    <foxy-internal-summary-control
      infer="general"
      data-testid="identifiers"
      .label=${''}
      .helperText=${''}
    >
      ${identifierRow(form, 'gtin', inherited)} ${identifierRow(form, 'mpn', inherited)}
    </foxy-internal-summary-control>

    <foxy-internal-summary-control infer="stock" data-testid="stock" .label=${''} .helperText=${''}>
      <foxy-internal-switch-control
        infer="track-stock"
        .getValue=${() => tracked}
        .setValue=${(on: boolean) =>
          // Back on, the saved count if there is one.
          form.edit({ stock_level: on ? form.data?.stock_level ?? 0 : null })}
      >
      </foxy-internal-switch-control>
      ${tracked
        ? html`
            <foxy-internal-number-control
              layout="summary-item"
              infer=${form.form.product_type === 'template'
                ? 'stock-level-template'
                : 'stock-level'}
              step="1"
              .getValue=${() => form.form.stock_level ?? undefined}
              .setValue=${(value: number | null | undefined) =>
                // Emptied, it counts none rather than switching tracking off under the cursor.
                form.edit({ stock_level: typeof value === 'number' && !isNaN(value) ? value : 0 })}
            >
            </foxy-internal-number-control>
          `
        : ''}
    </foxy-internal-summary-control>
    ${tracked
      ? html`
          <foxy-internal-summary-control
            infer="stock"
            data-testid="low-stock-alert"
            .label=${''}
            .helperText=${''}
          >
            ${renderLowStockAlert(form, inherited)}
          </foxy-internal-summary-control>
        `
      : ''}
    ${form.inventoryHref
      ? html`<a class="text-s text-primary font-medium" href=${form.inventoryHref}>
          ${form.t('sections.inventory.open_inventory')}
        </a>`
      : ''}
  `;
}

/**
 * The low-stock alert's rows: a switch, and the count it goes off at while on. Off is a
 * threshold of 0, which the API takes as never low; on, a blank count uses the one inherited
 * or the store's.
 */
function renderLowStockAlert(
  form: AdminProductForm,
  inherited: ProductDefinition | undefined
): TemplateResult {
  const on = form.form.definition?.low_stock_threshold !== 0;

  return html`
    <foxy-internal-switch-control
      infer="low-stock-alert"
      .getValue=${() => on}
      .setValue=${(value: boolean) => {
        // Back on, the saved count if it had one, else the inherited or the store's.
        const saved = (form.data?.definition as ProductDefinition | undefined)?.low_stock_threshold;
        const back = typeof saved === 'number' && saved > 0 ? saved : NaN;
        editDefinition(form, 'low_stock_threshold', value ? back : 0);
      }}
    >
    </foxy-internal-switch-control>
    ${on
      ? html`
          <foxy-internal-number-control
            layout="summary-item"
            infer="low-stock-threshold"
            step="1"
            min="1"
            placeholder=${String(inherited?.low_stock_threshold ?? form.lowStockThreshold)}
            .getValue=${() => form.form.definition?.low_stock_threshold ?? undefined}
            .setValue=${(value: number) => editDefinition(form, 'low_stock_threshold', value)}
          >
          </foxy-internal-number-control>
        `
      : ''}
  `;
}

/** The stock to tell in the header, such as "12 in stock • 1 low"; untracked, nothing. */
export function inventorySummary(form: AdminProductForm): string {
  const data = form.data;
  // A template is never sold, so its stock isn't told.
  if (form.form.product_type === 'template') return '';
  if (!data || data.product_type === 'variant') {
    const level = form.form.stock_level;
    if (level === null || level === undefined) return '';
    return form.t('sections.inventory.in_stock', { count: level });
  }

  if (data.variant_count) {
    const counts = form.variantStock;
    if (!counts) return '';
    return [
      counts.out ? form.t('sections.inventory.out', { count: counts.out }) : '',
      counts.low ? form.t('sections.inventory.low', { count: counts.low }) : '',
    ]
      .filter(Boolean)
      .join(' • ');
  }

  const group = groupProducts([data])[0];
  const stock = group && stockSummary(group, form.lowStockThreshold);
  if (!stock || stock.state === 'untracked') return '';
  return [
    form.t('sections.inventory.in_stock', { count: stock.units }),
    stock.out ? form.t('sections.inventory.out', { count: stock.out }) : '',
    stock.low ? form.t('sections.inventory.low', { count: stock.low }) : '',
  ]
    .filter(Boolean)
    .join(' • ');
}
