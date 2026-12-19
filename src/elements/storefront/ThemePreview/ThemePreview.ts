import '../../internal/InternalButton/index';
import '@vaadin/vaadin-checkbox';
import '@vaadin/vaadin-text-field/vaadin-text-area';
import '@vaadin/vaadin-text-field/vaadin-text-field';
import '../../public/I18n/index';
import '../lib/translations';

import type { Resource } from '@foxy.io/sdk/core';
import type { Rels } from '@foxy.io/sdk/products';
import { css, CSSResultArray, html, PropertyValues, TemplateResult } from 'lit-element';
import type { HALJSONResource } from '../../public/NucleonElement/types';
import { parseLook, shareLook, StoreLook, UNREAD_LOOK } from '../lib/look';
import { MessageKey, registerMessages } from '../lib/messages';
import { formatPrice, resolveCurrency, resolveLocale } from '../lib/price';
import { StorefrontBase } from '../lib/ProductElement';
import {
  backdropStyles,
  baseStyles,
  BUTTON,
  BUTTON_SECONDARY,
  CARD,
  controlStyles,
  INPUT,
  NOTE_TONES,
  tileStyles,
} from '../lib/styles';

const NS = 'theme-preview';

// Nucleon's data type wants a self link. The settings have none, and Nucleon reads it only when it is there.
type StoreSettings = Resource<Rels.StoreSettings> & HALJSONResource;

const KEYS: MessageKey[] = [
  'add_to_cart',
  'choose',
  'in_stock',
  'price_was',
  'quantity',
  'quantity_decrease',
  'quantity_increase',
  'required',
  'sold_out',
];

registerMessages(NS, KEYS);

// The sample's classes are the real elements' own, so the merchant's CSS for
// those classes and parts applies to it. Whole literals, for the Tailwind build.
const PILL =
  'foxy-product-pill inline-flex items-center justify-center box-border h-m px-m rounded-s border border-option bg-base text-body text-m cursor-pointer';
const STEP =
  'w-m h-field bg-contrast-5 text-secondary text-l leading-none cursor-pointer hover-bg-contrast-10 disabled-opacity-50 disabled-cursor-not-allowed';
const PANEL = `flex flex-col gap-m box-border min-w-0 p-card ${CARD}`;

const LIST_PRICE = 32;
const PRICE = 24.5;
const SIZES = ['S', 'M', 'L', 'XL'];

/**
 * A fixed sample page for a store's theme: one of each part the theme styles,
 * with the same classes and parts as the product elements, and the form
 * controls of the donation form, items form and portal. A click on it does
 * nothing, so it can sit in a page that is editing the theme.
 *
 * Its `href` is the store's settings in the catalog
 * (`https://<store>/s/products/store/settings`). With `store-theme`, it shows
 * the theme they hold, or the settings the page gives in their place. The
 * sample is the same whether they load or not.
 *
 * @element foxy-theme-preview
 * @csspart name - The headings.
 * @csspart price - A price.
 * @csspart list-price - The struck-through price beside it.
 * @csspart note - A note under a price.
 * @csspart brand - The secondary text.
 * @csspart link - The text link.
 * @csspart tile - The sample card.
 * @csspart media - The card's photo block.
 * @csspart button - The primary button, enabled and disabled.
 * @csspart more - The secondary button.
 * @csspart option - A group of options.
 * @csspart value - One option.
 * @csspart field - A labelled field.
 * @csspart label - A field's label.
 * @csspart input - A text control or a drop-down.
 * @csspart error - A field's error text.
 * @csspart stepper - The quantity control.
 * @csspart sections - The panel.
 * @csspart tab - The panel's header button.
 * @csspart panel - The panel's content.
 * @csspart form - The card around the form controls.
 */
export class ThemePreview extends StorefrontBase<StoreSettings> {
  static get observedAttributes(): string[] {
    return Array.from(new Set([...super.observedAttributes, 'currency', 'lang']));
  }

  static get styles(): CSSResultArray {
    return [
      ...super.styles,
      baseStyles,
      controlStyles,
      tileStyles,
      backdropStyles,
      css`
        :host {
          height: auto;
          max-width: none;
        }
        /*
         * Masonry by columns: each section keeps its own height, so the page stays
         * short. The sections' order is what balances three columns.
         */
        .foxy-theme-preview-grid {
          columns: 3 15rem;
          column-gap: var(--lumo-space-m, 1rem);
        }
        .foxy-theme-preview-grid > section {
          break-inside: avoid;
          min-width: 0;
          margin-bottom: var(--lumo-space-m, 1rem);
        }
        /* The first tab's label starts where the panel's text does, at the card padding. */
        .foxy-theme-preview-grid .foxy-product-tablist {
          padding-inline: calc(
            var(--lumo-card-padding, var(--lumo-space-l, 1.5rem)) - var(--lumo-space-m, 1rem)
          );
        }
        /* A landscape photo block: the sample is about the card, not the photo. */
        .foxy-theme-preview-grid .foxy-product-tile-media {
          --_image-ratio: 2 / 1;
        }
        a.foxy-product-text-link:focus-visible {
          outline: none;
          box-shadow: 0 0 0 2px var(--lumo-primary-color-50pct);
        }
        /* As the product page draws it: a divider its tabs' underline covers. */
        .foxy-theme-preview-grid .foxy-product-tablist {
          box-shadow: inset 0 -1px 0 var(--lumo-panel-divider-color, var(--lumo-contrast-10pct, hsla(214, 57%, 24%, 0.1)));
        }
        .foxy-product-tab[aria-selected='true'] {
          border-bottom-color: var(--lumo-primary-color);
          color: var(--lumo-header-text-color);
        }
      `,
    ];
  }

  /** The look its own settings give, for the look URL they were loaded for. */
  private __ownLook: {
    url: string;
    look: Promise<StoreLook>;
    resolve: (look: StoreLook) => void;
  } | null = null;

  constructor() {
    super();
    this.ns = NS;
  }

  get currency(): string {
    return this.getAttribute('currency') ?? '';
  }

  set currency(value: string) {
    this.setAttribute('currency', value);
  }

  attributeChangedCallback(name: string, oldValue: string | null, value: string | null): void {
    super.attributeChangedCallback(name, oldValue, value);
    if (name === 'currency' || name === 'lang') this.requestUpdate();
  }

  updated(changes: PropertyValues): void {
    super.updated(changes);
    this.__settleOwnLook();
  }

  render(): TemplateResult {
    const lng = resolveLocale(this);
    const t = (key: MessageKey, values?: Record<string, string | number>) =>
      this.t(key, { lng, ...values });
    // A sample has no catalog to ask, so a currency that isn't asked for is the dollar.
    const currency = resolveCurrency(this) ?? 'USD';
    const money = (amount: number) => formatPrice(amount, currency, lng);
    const price = html`${money(PRICE)}
      <s
        class="foxy-product-list-price ml-s text-s font-normal text-list-price"
        part="list-price"
        aria-label=${t('price_was', { price: money(LIST_PRICE) })}
        >${money(LIST_PRICE)}</s
      >`;

    // Nothing in the sample goes anywhere: not a link, a button or a submit.
    const stop = (event: Event) => {
      if ((event.target as Element).closest?.('a, button, foxy-internal-button, form')) {
        event.preventDefault();
      }
    };

    return html`<div
      class="foxy-theme-preview-grid"
      @click=${stop}
      @submit=${(event: Event) => event.preventDefault()}
    >
      <section data-section="text" class=${`flex flex-col gap-s ${PANEL}`}>
        <h2 class="foxy-product-name text-header font-medium text-xl leading-xs" part="name">
          Sample heading
        </h2>
        <p class="text-body text-m">
          Body text sits under a heading and carries most of what a page says.
        </p>
        <p class="text-description text-m leading-m">
          A description reads a little quieter than body text, and runs longer.
        </p>
        <p class="foxy-product-brand text-s text-secondary" part="brand">Secondary text</p>
        <p class="foxy-product-price text-price text-l" part="price">${price}</p>
        <a
          class="foxy-product-text-link text-primary text-m underline rounded-s"
          part="link"
          href="#"
          >A text link</a
        >
        <p
          class=${`foxy-product-note text-s ${NOTE_TONES.success}`}
          part="note"
          data-tone="success"
        >
          ${t('in_stock')}
        </p>
        <p class=${`foxy-product-note text-s ${NOTE_TONES.notice}`} part="note" data-tone="notice">
          ${t('sold_out')}
        </p>
      </section>

      <section data-section="buttons" class=${`flex flex-col gap-m ${PANEL}`}>
        <button type="button" class=${`${BUTTON} w-full`} part="button">${t('add_to_cart')}</button>
        <button type="button" class=${`${BUTTON_SECONDARY} w-full`} part="more">Secondary</button>
        <button type="button" class=${`${BUTTON} w-full`} part="button" disabled>
          ${t('add_to_cart')}
        </button>
      </section>

      <section data-section="card">
        <article
          class=${`foxy-product-tile flex flex-col h-full overflow-hidden ${CARD}`}
          part="tile"
        >
          <div
            class="foxy-product-tile-media foxy-product-tile-no-photo block overflow-hidden bg-contrast-5"
            part="media"
          ></div>
          <div class="foxy-product-tile-body flex flex-col flex-grow gap-xs p-card">
            <h3 class="foxy-product-name text-header font-medium text-m leading-xs" part="name">
              Sample product
            </h3>
            <p class="foxy-product-brand text-s text-secondary" part="brand">Sample brand</p>
            <p class="foxy-product-tile-price text-price text-m">
              <span class="foxy-product-price" part="price">${price}</span>
            </p>
            <div class="foxy-product-tile-action flex mt-auto pt-s">
              <button type="button" class=${`${BUTTON} flex-1`} part="button">
                ${t('add_to_cart')}
              </button>
            </div>
          </div>
        </article>
      </section>

      <section data-section="forms" class=${`flex flex-col gap-m p-card ${CARD}`} part="form">
        <vaadin-text-field
          class="w-full"
          label="Name"
          placeholder="Your name"
          value="Alex"
        ></vaadin-text-field>
        <vaadin-text-area
          class="w-full"
          label="Comment"
          placeholder="Anything to add?"
        ></vaadin-text-area>
        <vaadin-checkbox checked>Remember me</vaadin-checkbox>
        <foxy-internal-button class="w-full" theme="primary">Submit</foxy-internal-button>
      </section>

      <section data-section="options" class=${PANEL}>
        <fieldset class="foxy-product-option flex flex-col min-w-0" part="option">
          <legend class="mb-s text-s font-medium text-body">Size</legend>
          <div class="foxy-product-values flex flex-wrap gap-s">
            ${SIZES.map(
              (size, index) => html`<input
                  class="foxy-product-radio sr-only"
                  type="radio"
                  name="theme-preview-size"
                  id=${`theme-preview-size-${index}`}
                  value=${size}
                  ?checked=${index === 1}
                /><label class=${PILL} part="value" for=${`theme-preview-size-${index}`}
                  >${size}</label
                >`
            )}
          </div>
        </fieldset>
      </section>

      <section data-section="fields" class=${`flex flex-col gap-m ${PANEL}`}>
        <div class="foxy-product-field flex flex-col gap-xs" part="field">
          <label
            class="foxy-product-field-label text-s font-medium text-body"
            part="label"
            for="theme-preview-text"
            >Engraving
            <span class="foxy-product-hint font-normal text-secondary">(optional)</span></label
          >
          <input
            class=${`${INPUT} w-full`}
            part="input"
            id="theme-preview-text"
            type="text"
            placeholder="Up to 20 characters"
          />
        </div>
        <div class="foxy-product-field flex flex-col gap-xs" part="field">
          <label
            class="foxy-product-field-label text-s font-medium text-body"
            part="label"
            for="theme-preview-select"
            >Color</label
          >
          <select class=${`${INPUT} w-full`} part="input" id="theme-preview-select">
            <option>${t('choose')}</option>
            <option>Red</option>
            <option>Blue</option>
          </select>
        </div>
        <div class="foxy-product-field flex flex-col gap-xs" part="field">
          <label
            class="foxy-product-field-label text-s font-medium text-body"
            part="label"
            for="theme-preview-quantity"
            >${t('quantity')}</label
          >
          <div
            class="foxy-product-stepper flex items-stretch self-start overflow-hidden rounded-field border border-field"
            part="stepper"
          >
            <button type="button" class=${STEP} aria-label=${t('quantity_decrease')}>−</button>
            <input
              class="box-border w-xl bg-field text-body text-m text-center"
              id="theme-preview-quantity"
              inputmode="numeric"
              value="2"
            />
            <button type="button" class=${STEP} aria-label=${t('quantity_increase')}>+</button>
          </div>
        </div>
        <div class="foxy-product-field flex flex-col gap-xs" part="field">
          <label
            class="foxy-product-field-label text-s font-medium text-body"
            part="label"
            for="theme-preview-invalid"
            >Gift message
            <span class="foxy-product-hint font-normal text-error" data-tone="notice"
              >(required)</span
            ></label
          >
          <input
            class=${`${INPUT} w-full`}
            part="input"
            id="theme-preview-invalid"
            type="text"
            aria-invalid="true"
            aria-describedby="theme-preview-invalid-error"
          />
          <p
            class="foxy-product-error text-s text-error"
            part="error"
            id="theme-preview-invalid-error"
          >
            ${t('required')}
          </p>
        </div>
      </section>

      <section data-section="panel">
        <div
          class=${`foxy-product-sections w-full box-border min-w-0 pb-card ${CARD}`}
          part="sections"
        >
          <div
            class="foxy-product-tablist flex gap-xs mb-l overflow-x-auto bg-panel-header"
            role="tablist"
          >
            <button
              type="button"
              class="foxy-product-tab flex-none px-m py-m border-b-2 border-transparent bg-transparent text-secondary text-m font-medium cursor-pointer hover-text-header"
              part="tab"
              role="tab"
              id="theme-preview-tab"
              aria-controls="theme-preview-panel"
              aria-selected="true"
            >
              Details
            </button>
            <button
              type="button"
              class="foxy-product-tab flex-none px-m py-m border-b-2 border-transparent bg-transparent text-secondary text-m font-medium cursor-pointer hover-text-header"
              part="tab"
              role="tab"
              aria-selected="false"
            >
              Shipping
            </button>
          </div>
          <div
            class="foxy-product-panel flex flex-col gap-m overflow-x-auto px-card text-description text-m leading-m"
            part="panel"
            role="tabpanel"
            id="theme-preview-panel"
            aria-labelledby="theme-preview-tab"
          >
            A panel groups longer content under a header.
          </div>
        </div>
      </section>
    </div>`;
  }

  protected get notFoundWarning(): string {
    return `[Foxy] No store settings at ${this.href}.`;
  }

  // Its `data` is the store's settings, so the look comes from there and isn't requested again.
  protected loadLook(url: string): Promise<StoreLook> {
    if (this.__ownLook?.url !== url) {
      // A look no longer loaded may still be shared: it gets what a store that can't be read gets.
      this.__ownLook?.resolve(UNREAD_LOOK);
      let resolve: (look: StoreLook) => void = () => undefined;
      const look = new Promise<StoreLook>(settle => (resolve = settle));
      this.__ownLook = { url, look, resolve };
      this.__settleOwnLook();
    }
    return shareLook(url, this.__ownLook.look);
  }

  private __settleOwnLook(): void {
    const own = this.__ownLook;
    if (!own) return;
    // Settings it no longer loads, as when `href` is cleared, mustn't keep a shared look waiting.
    if (own.url !== this.lookUrl) own.resolve(UNREAD_LOOK);
    else if (this.data) own.resolve(parseLook(this.data));
    else if (this.in('fail')) own.resolve(UNREAD_LOOK);
  }
}
