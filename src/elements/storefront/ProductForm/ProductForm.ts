import { CSSResultArray, html, TemplateResult } from 'lit-element';
import { ALL_KEYS, registerMessages } from '../lib/messages';
import { PurchaseElement } from '../lib/PurchaseElement';
import { baseStyles, CARD, controlStyles } from '../lib/styles';
import type { CatalogProduct } from '../lib/types';

const NS = 'storefront-product-form';

registerMessages(NS, ALL_KEYS);

/**
 * Everything a shopper chooses for one product, in a card: its name, price
 * and stock; a parent's options, with values that don't exist left out and
 * sold-out ones shown but not choosable; the chosen variant's modifiers;
 * and quantity. The add is sent as a `<form action="https://<store>/cart">`
 * built in the page's light DOM, so 2.0's `foxycart.js` takes it over as it
 * would any add-to-cart form.
 *
 * Its `href` is the product's catalog URL,
 * `https://<store>/s/products/<encoded SKU>`.
 *
 * @element foxy-product-form
 * @csspart form - The card.
 * @csspart name - The product's name.
 * @csspart brand - The product's brand.
 * @csspart price - The live price.
 * @csspart note - The stock note.
 * @csspart controls - The form with the choices and the add button.
 * @csspart button - The add button.
 */
export class ProductForm extends PurchaseElement {
  protected readonly defaultHeadingLevel = 2;

  protected readonly saysInStock = false;

  static get storefrontAttributes(): string[] {
    return [...super.storefrontAttributes, 'show-quantity'];
  }

  static get styles(): CSSResultArray {
    return [...super.styles, baseStyles, controlStyles];
  }

  constructor() {
    super();
    this.ns = NS;
  }

  get showQuantity(): boolean {
    return this.hasAttribute('show-quantity');
  }

  set showQuantity(value: boolean) {
    this.toggleAttribute('show-quantity', value);
  }

  protected get quantityStyle(): 'stepper' | 'none' {
    return this.showQuantity ? 'stepper' : 'none';
  }

  protected layout(product: CatalogProduct): TemplateResult {
    const { brand, name, price, note } = this.summary(product, {
      name: 'text-header font-medium text-xl leading-xs',
      brand: 'text-s text-secondary',
      price: 'text-price text-l',
      note: 'text-s',
    });
    return html`<div
      class=${`foxy-product-form flex flex-col gap-m p-card max-w-modal ${CARD}`}
      part="form"
    >
      <div class="foxy-product-summary flex flex-col gap-xs">
        ${name}${brand ?? ''}${price}${note}
      </div>
      ${this.controls()}
    </div>`;
  }
}
