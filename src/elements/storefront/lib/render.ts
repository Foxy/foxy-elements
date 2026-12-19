import { html, TemplateResult } from 'lit-element';
import { ifDefined } from 'lit-html/directives/if-defined';
import { isHttps } from './markdown';
import { chooseKey, MessageKey } from './messages';
import { productModifiers, productOptions } from './options';
import { formatPrice, priceRange, productPrice } from './price';
import type { CatalogProduct, ProductImage } from './types';

/** An element's translate function: a message key and its values. */
export type Translate = (key: MessageKey, values?: Record<string, string | number>) => string;

/** `$24.95`, with a struck-through list price beside it when there is one. */
export function priceParts(
  price: number,
  listPrice: number | null,
  currency: string | null,
  locale: string,
  t: Translate
): TemplateResult {
  const was =
    listPrice !== null && listPrice > price ? formatPrice(listPrice, currency, locale) : null;
  return html`${formatPrice(price, currency, locale)}${was === null
    ? ''
    : html` <s
        class="foxy-product-list-price ml-s text-s font-normal text-list-price"
        part="list-price"
        aria-label=${t('price_was', { price: was })}
        >${was}</s
      >`}`;
}

/**
 * The price: `$24.95`, a struck-through list price beside it, or
 * `$22.00 – $26.00` for a parent whose variants differ. Each amount is
 * formatted in the currency it is in, which `requested` only asks for.
 */
export function priceContent(
  product: CatalogProduct,
  requested: string | null,
  locale: string,
  t: Translate
): TemplateResult | string {
  const range = priceRange(product, requested);
  const isParent = product.product_type === 'parent';
  if (isParent && range && range.min !== range.max) {
    return t('price_range', {
      min: formatPrice(range.min, range.currency, locale),
      max: formatPrice(range.max, range.currency, locale),
    });
  }
  if (isParent && range) return priceParts(range.min, null, range.currency, locale, t);
  const { price, listPrice, currency } = productPrice(product, requested);
  return price === null ? '' : priceParts(price, isParent ? null : listPrice, currency, locale, t);
}

/** A button's text, `Add to cart · $24.95`, with the price in its own part that gives way when space is short. */
export function buttonText(label: string, price?: TemplateResult | string): TemplateResult {
  return html`<span
    class="foxy-product-button-text flex flex-wrap items-start justify-center gap-x-xs min-w-0 overflow-hidden pointer-events-none"
    ><span class="foxy-product-label">${label}</span>${price
      ? html`<span class="foxy-product-button-price h-0"> · ${price}</span>`
      : ''}</span
  >`;
}

/**
 * What to say about stock: sold out, or how few are left once that is at or
 * below the low-stock threshold: the product's own when it sets one (a
 * variant's definition includes its parent's), else the store's.
 * `null` when there's nothing to say.
 */
export function stockNote(
  product: CatalogProduct,
  storeLowStock: number,
  t: Translate
): { text: string; tone: 'notice' | 'success' } | null {
  if (!product.is_in_stock) return { text: t('sold_out'), tone: 'notice' };
  const left = product.stock_level;
  const own = product.definition.low_stock_threshold;
  const lowStock = typeof own === 'number' ? own : storeLowStock;
  if (typeof left === 'number' && left > 0 && left <= lowStock) {
    return { text: t('only_left', { count: left }), tone: 'success' };
  }
  return null;
}

/**
 * What is left to choose before one click can add it: a parent's options,
 * or else the required modifiers without a value in `modifiers` (a
 * variant's options are already its own values). "Choose size and colour"
 * for one or two; "Choose options" otherwise.
 */
export function chooseLabel(
  product: CatalogProduct,
  t: Translate,
  modifiers: Record<string, string> = {}
): string {
  const missing: Array<{ name: string; label?: string }> =
    product.product_type === 'parent'
      ? productOptions(product)
      : productModifiers(product).filter(({ name, required }) => required && !modifiers[name]);
  const [first, second, ...more] = missing.map(({ name, label }) => (label || name).toLowerCase());
  if (first && second && !more.length) return t('choose_two', { first, second });
  if (first && !second) return t(chooseKey(first), { option: first });
  return t('choose_options');
}

/** An `<img>` for a catalog image, with `className` on it; nothing unless its address is `https`. */
export function productImage(
  image: ProductImage | undefined,
  lazy: boolean,
  alt: string | null = null,
  className = ''
): TemplateResult | null {
  if (!image || !isHttps(image.src)) return null;
  return html`<img
    class=${ifDefined(className || undefined)}
    src=${image.src}
    alt=${alt ?? image.alt ?? ''}
    loading=${ifDefined(lazy ? 'lazy' : undefined)}
    width=${ifDefined(image.width || undefined)}
    height=${ifDefined(image.height || undefined)}
  />`;
}
