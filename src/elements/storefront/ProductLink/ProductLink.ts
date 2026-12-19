import { CSSResultArray, html, TemplateResult } from 'lit-element';
import { ifDefined } from 'lit-html/directives/if-defined';
import { analyticsDetail, analyticsItem } from '../lib/analytics';
import { addToCartHref, sendCartLink } from '../lib/cart';
import { skuOfProductHref } from '../lib/catalog';
import { livePrice, presetModifiers } from '../lib/choices';
import { productPageHref } from '../lib/look';
import { registerMessages } from '../lib/messages';
import { isOneClick, parseChoices } from '../lib/options';
import { productPrice } from '../lib/price';
import { ProductElement } from '../lib/ProductElement';
import { buttonText, chooseLabel, priceContent, priceParts } from '../lib/render';
import { BUTTON, baseStyles, linkStyles } from '../lib/styles';

const NS = 'storefront-product-link';

registerMessages(NS, [
  'add_to_cart',
  'sold_out',
  'price_range',
  'price_was',
  'choose_options',
  'choose_a',
  'choose_an',
  'choose_some',
  'choose_two',
]);

/**
 * A link that adds one product to the cart: `<a href="https://<store>/cart?sku=…">`,
 * so it works without JavaScript. The link is in the element's shadow root,
 * where 2.0's `foxycart.js` can't see it, so a click on it is sent to the cart
 * as a form in the page's light DOM, which 2.0 takes over and opens its
 * sidecart for. For a product without choices, or one variant; a parent's SKU
 * can't be added, because the 2.0 cart has nowhere to choose its options, so
 * its link goes to the product's page instead.
 *
 * Its `href` is the product's catalog URL,
 * `https://<store>/s/products/<encoded SKU>`. The cart link is made from
 * that URL alone, so it is there before the catalog answers, and stays when
 * the catalog can't be read.
 *
 * @element foxy-product-link
 * @csspart link - The link: a button, or a text link with `appearance="text"`.
 * @csspart price - The price after the label.
 * @csspart list-price - The struck-through list price.
 */
export class ProductLink extends ProductElement {
  static get storefrontAttributes(): string[] {
    return [
      ...super.storefrontAttributes,
      'quantity',
      'label',
      'checkout',
      'show-price',
      'appearance',
      'value',
    ];
  }

  static get styles(): CSSResultArray {
    return [...super.styles, baseStyles, linkStyles];
  }

  constructor() {
    super();
    this.ns = NS;
  }

  /**
   * Values for the product's modifiers, as a query string:
   * `tailpiece=Stop tailpiece`. Sent with the add, so a product with a
   * required modifier can be added in one click; a value the cart would
   * refuse is left out.
   */
  get value(): string {
    return this.getAttribute('value') ?? '';
  }

  set value(value: string) {
    this.setAttribute('value', value);
  }

  /** Units to add; 1 when unset. */
  get quantity(): number {
    const value = Number(this.getAttribute('quantity'));
    return Number.isInteger(value) && value > 0 ? value : 1;
  }

  set quantity(value: number) {
    this.setAttribute('quantity', String(value));
  }

  get label(): string {
    return this.getAttribute('label') ?? '';
  }

  set label(value: string) {
    this.setAttribute('label', value);
  }

  /** Goes straight to checkout (`cart=checkout`) instead of the cart. */
  get checkout(): boolean {
    return this.hasAttribute('checkout');
  }

  set checkout(value: boolean) {
    this.toggleAttribute('checkout', value);
  }

  /**
   * Whether the price follows the text. Unset, it does unless the merchant
   * wrote their own `label`; `show-price="false"` turns it off.
   */
  get showPrice(): boolean {
    const value = this.getAttribute('show-price');
    return value === null ? !this.label : value !== 'false';
  }

  set showPrice(value: boolean) {
    this.setAttribute('show-price', value ? '' : 'false');
  }

  /** `text` is a plain text link; anything else a button. */
  get appearance(): 'button' | 'text' {
    return this.getAttribute('appearance') === 'text' ? 'text' : 'button';
  }

  set appearance(value: 'button' | 'text') {
    this.setAttribute('appearance', value);
  }

  protected renderContent(): TemplateResult {
    const store = this.storeHost;
    const product = this.product;
    // The href names the SKU, so the link works before the catalog answers, and when it can't.
    const sku = product?.sku ?? skuOfProductHref(this.href);
    const t = this.tr;

    if (!store || !sku) return html`<slot></slot>`;

    const className =
      this.appearance === 'text'
        ? 'foxy-product-text-link text-primary text-m underline rounded-s'
        : BUTTON;
    const modifiers = product ? presetModifiers(product, parseChoices(this.value)) : {};

    if (product && !isOneClick(product, modifiers)) {
      const variant = product._embedded?.variants?.[0]?.sku;
      this.warn(
        product.product_type === 'parent'
          ? `[Foxy] foxy-product-link can't add ${sku}: it comes in variants, and the cart can't ask which. Point the link at one variant's SKU${
              variant ? ` (such as ${variant})` : ''
            }, or use foxy-product-form.`
          : `[Foxy] foxy-product-link can't add ${sku}: it needs a value for a required modifier. Give it one in the link's value attribute, or use foxy-product-form.`
      );
      if (this.hasFallback) return html`<slot></slot>`;
      // With nothing of the merchant's to show, it says what is needed and
      // goes to where that can be chosen, when the store says where that is.
      const page = productPageHref(this.look.productUrl ?? '', product);
      return html`<a
        class=${className}
        part="link"
        href=${ifDefined(page ?? undefined)}
        role=${ifDefined(page ? undefined : 'link')}
        aria-disabled=${ifDefined(page ? undefined : 'true')}
        >${buttonText(chooseLabel(product, t, modifiers))}</a
      >`;
    }

    if (product && !product.is_in_stock) {
      // No href: it isn't a link any more, so neither 2.0 nor a click adds it.
      return html`<a class=${className} part="link" rel="nofollow" role="link" aria-disabled="true"
        >${buttonText(t('sold_out'))}</a
      >`;
    }

    const requested = this.requestedCurrency;
    const locale = this.locale;
    const label = this.label || t('add_to_cart');
    const href = addToCartHref(store, sku, {
      ...modifiers,
      quantity: this.quantity > 1 ? String(this.quantity) : undefined,
      cart: this.checkout ? 'checkout' : undefined,
    });
    // One unit, with the modifiers' amounts, as the cart will charge it.
    const live =
      product && Object.keys(modifiers).length
        ? livePrice(product, { choices: {}, variantSku: null, modifiers, quantity: 1 }, requested)
        : null;

    let price: TemplateResult | undefined;
    if (this.showPrice && product) {
      const unit = live ?? productPrice(product, requested);
      // The link adds them all at once, so it shows what they all cost,
      // rounded to the currency's own decimals only when it is shown.
      const times = (amount: number) => amount * this.quantity;
      const content =
        unit.price === null
          ? priceContent(product, requested, locale, t)
          : priceParts(
              times(unit.price),
              unit.listPrice === null ? null : times(unit.listPrice),
              unit.currency,
              locale,
              t
            );
      price = html`<span class="foxy-product-price" part="price">${content}</span>`;
    }

    const onClick = (event: MouseEvent) => {
      const link = event.currentTarget as HTMLAnchorElement;
      if (!sendCartLink(event, link) || !product) return;
      const { item, currency } = analyticsItem(product, locale, requested, {
        chosen: product,
        price: live?.price,
        quantity: this.quantity,
      });
      this.addStarted(analyticsDetail([item], live ? live.currency : currency));
    };

    return html`<a class=${className} part="link" rel="nofollow" href=${href} @click=${onClick}
      >${buttonText(label, price)}</a
    >`;
  }
}
