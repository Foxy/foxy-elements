import { CSSResultArray, html, TemplateResult } from 'lit-element';
import { styleMap } from 'lit-html/directives/style-map';
import { analyticsDetail, analyticsItem, tileLists } from '../lib/analytics';
import { addToCartHref, sendCartLink } from '../lib/cart';
import { productPageHref } from '../lib/look';
import { registerMessages } from '../lib/messages';
import { isOneClick, productOptions } from '../lib/options';
import { productName } from '../lib/price';
import { ProductElement } from '../lib/ProductElement';
import { heading } from '../lib/PurchaseElement';
import { priceContent, productImage, stockNote, Translate } from '../lib/render';
import { BUTTON, baseStyles, CARD, NOTE_TONES, tileStyles } from '../lib/styles';
import type { CatalogProduct } from '../lib/types';

const NS = 'storefront-product-tile';

registerMessages(NS, [
  'add_to_cart',
  'sold_out',
  'only_left',
  'price_range',
  'price_was',
  'more_values',
  'more_values_label',
]);

/**
 * One product in a grid: image, name, brand, colours, price, and a one-click
 * add for a product that can be added without choosing anything. The photo
 * and name link to the merchant's own product page, where a product with
 * options or a required modifier is chosen. The add link is in the shadow
 * root, so a click on it is sent to the cart as a form in the page's light
 * DOM, which 2.0's `foxycart.js` takes over.
 *
 * @element foxy-product-tile
 * @csspart tile - The card.
 * @csspart media - The photo's frame.
 * @csspart name - The product's name.
 * @csspart brand - The product's brand.
 * @csspart price - The price.
 * @csspart note - The stock note.
 * @csspart button - The add button.
 */
export class ProductTile extends ProductElement {
  static get storefrontAttributes(): string[] {
    return [...super.storefrontAttributes, 'href', 'quick-add', 'label', 'heading-level'];
  }

  static get styles(): CSSResultArray {
    return [...super.styles, baseStyles, tileStyles];
  }

  constructor() {
    super();
    this.ns = NS;
  }

  /**
   * The merchant's page for this product; `{sku}` is replaced with its SKU.
   * Unset, the store's own setting is used.
   */
  get href(): string {
    return this.getAttribute('href') ?? '';
  }

  set href(value: string) {
    this.setAttribute('href', value);
  }

  /** `never` leaves the add button out; anything else shows it when one click can add the product. */
  get quickAdd(): 'auto' | 'never' {
    return this.getAttribute('quick-add') === 'never' ? 'never' : 'auto';
  }

  set quickAdd(value: 'auto' | 'never') {
    this.setAttribute('quick-add', value);
  }

  /** The add button's text. Unset, the translated default. */
  get label(): string {
    return this.getAttribute('label') ?? '';
  }

  set label(value: string) {
    this.setAttribute('label', value);
  }

  /** The name's heading level, 1–6. Default 3. */
  get headingLevel(): number {
    const level = Number(this.getAttribute('heading-level'));
    return Number.isInteger(level) && level >= 1 && level <= 6 ? level : 3;
  }

  set headingLevel(value: number) {
    this.setAttribute('heading-level', String(value));
  }

  /**
   * The catalog's product. `foxy-product-collection` sets it from its list,
   * so a grid needs no request per tile; setting it also sets `sku`. A
   * parent given without its variants shows its own price, not a range.
   */
  get product(): CatalogProduct | null | undefined {
    return super.product;
  }

  set product(value: CatalogProduct | null | undefined) {
    this.setProduct(value);
    if (value && this.getAttribute('sku') !== value.sku) this.setAttribute('sku', value.sku);
  }

  protected renderContent(): TemplateResult {
    const product = this.product;
    const store = this.storeDomain;
    if (!product || !store) return html`<slot></slot>`;

    const t = this.tr;
    const locale = this.locale;
    const name = productName(product, locale);
    const pageHref = productPageHref(this.href.trim() || this.look.productUrl || '', product);
    const stock = stockNote(product, this.look.lowStockThreshold, t);
    const image = productImage(
      product.definition.images?.[0],
      true,
      null,
      'block w-full h-full object-cover'
    );
    const select = () => this.track('select_item', this.__detail(product, false));

    // The name link says the same as the photo's; one tab stop is enough.
    const mediaClass = image
      ? 'foxy-product-tile-media block overflow-hidden bg-contrast-5'
      : 'foxy-product-tile-media foxy-product-tile-no-photo block overflow-hidden bg-contrast-5';
    const media = pageHref
      ? html`<a
          class=${mediaClass}
          part="media"
          href=${pageHref}
          tabindex="-1"
          aria-hidden="true"
          @click=${select}
          >${image ?? ''}</a
        >`
      : html`<div class=${mediaClass} part="media">${image ?? ''}</div>`;

    const title = pageHref
      ? html`<a class="no-underline hover-underline" href=${pageHref} @click=${select}>${name}</a>`
      : name;
    const action = this.__action(product, store, pageHref, t);

    return html`<article
      class=${`foxy-product-tile flex flex-col h-full overflow-hidden ${CARD}`}
      part="tile"
    >
      ${media}
      <div class="foxy-product-tile-body flex flex-col flex-grow gap-xs p-m">
        ${heading(
          this.headingLevel,
          'foxy-product-name text-header font-medium text-m leading-xs',
          title
        )}
        ${product.definition.brand
          ? html`<p class="foxy-product-brand text-s text-secondary" part="brand">
              ${product.definition.brand}
            </p>`
          : ''}
        ${this.__swatches(product, t)}
        <p class="foxy-product-tile-price text-price text-m">
          <span class="foxy-product-price" part="price"
            >${priceContent(product, this.requestedCurrency, locale, t)}</span
          >
        </p>
        ${stock
          ? html`<p
              class=${`foxy-product-note text-xs ${NOTE_TONES[stock.tone]}`}
              part="note"
              data-tone=${stock.tone}
            >
              ${stock.text}
            </p>`
          : ''}
        ${action
          ? html`<div class="foxy-product-tile-action flex mt-auto pt-s">${action}</div>`
          : ''}
      </div>
    </article>`;
  }

  /** The event detail for this product, as listed, or as added in one click. */
  private __detail(product: CatalogProduct, added: boolean) {
    const list = tileLists.get(this);
    const { item, currency } = analyticsItem(product, this.locale, this.requestedCurrency, {
      chosen: added ? product : undefined,
      list,
    });
    return analyticsDetail([item], currency, added ? undefined : list);
  }

  /**
   * Up to five colours of the first option whose values have one, and how
   * many more there are, so a shopper sees what it comes in.
   */
  private __swatches(product: CatalogProduct, t: Translate): TemplateResult | string {
    const option = productOptions(product).find(({ values }) => values.some(({ color }) => color));
    const colored = option?.values.filter(({ color }) => color) ?? [];
    if (!option || colored.length < 2) return '';
    const count = colored.length - 5;
    return html`<ul
      class="foxy-product-tile-swatches flex flex-wrap items-center gap-xs"
      aria-label=${option.label}
    >
      ${colored
        .slice(0, 5)
        .map(
          value => html`<li>
            <span
              class="foxy-product-tile-swatch"
              aria-hidden="true"
              style=${styleMap({ backgroundColor: value.color! })}
            ></span
            ><span class="foxy-product-sr sr-only">${value.label}</span>
          </li>`
        )}
      ${count > 0
        ? html`<li class="foxy-product-tile-more text-xs text-secondary">
            <span aria-hidden="true">${t('more_values', { count })}</span
            ><span class="foxy-product-sr sr-only">${t('more_values_label', { count })}</span>
          </li>`
        : ''}
    </ul>`;
  }

  /**
   * The add button, only for a product one click can add: anything else is
   * chosen or read about on its page, which the tile's photo and name link to.
   */
  private __action(
    product: CatalogProduct,
    store: string,
    pageHref: string | null,
    t: Translate
  ): TemplateResult | null {
    if (!product.is_in_stock) return null;
    const oneClick = isOneClick(product);
    if (!oneClick && !pageHref) {
      this.warn(`[Foxy] ${product.sku} needs choices; give foxy-product-tile an href to its page.`);
    }
    if (!oneClick || this.quickAdd === 'never') return null;

    const onClick = (event: MouseEvent) => {
      if (sendCartLink(event, event.currentTarget as HTMLAnchorElement)) {
        this.addStarted(this.__detail(product, true));
      }
    };
    return html`<a
      class=${`${BUTTON} flex-1`}
      part="button"
      href=${addToCartHref(store, product.sku)}
      rel="nofollow"
      @click=${onClick}
      >${this.label || t('add_to_cart')}</a
    >`;
  }
}
