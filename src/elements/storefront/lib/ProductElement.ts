import '../../public/I18n/index';

import { html, LitElement, TemplateResult } from 'lit-element';
import { InferrableMixin } from '../../../mixins/inferrable';
import { TranslatableMixin } from '../../../mixins/translatable';
import { track, AnalyticsDetail, AnalyticsEvent } from './analytics';
import { fetchProduct, foxy2Global, resolveStoreDomain, withCurrency } from './catalog';
import {
  applyLook,
  DEFAULT_LOOK,
  fetchLook,
  LOOK_ATTRIBUTES,
  StoreLook,
  syncLookAttributes,
  watchLook,
} from './look';
import { MessageKey } from './messages';
import { resolveCurrency, resolveLocale } from './price';
import { Translate } from './render';
import { watchFoxy2Session, whenParsed } from './session';
import { themes } from './themes';
import type { CatalogProduct } from './types';

/**
 * Keeps the store's look on the element: fetched once per store per page,
 * and again whenever the page replaces it. Calls `onLook` after each.
 * Returns a function that stops it.
 */
export function followLook(
  element: HTMLElement,
  store: string,
  onLook: (look: StoreLook) => void
): () => void {
  const show = (look: StoreLook): void => {
    applyLook(element, store, look);
    onLook(look);
  };
  const request = fetchLook(store);
  void request.then(look => {
    // Settings the page gave in the meantime are newer than the request's.
    if (element.isConnected && fetchLook(store) === request) show(look);
  });
  return watchLook((changed, look) => {
    if (changed === store && element.isConnected) show(look);
  });
}

/**
 * The store's own CSS, put in a shadow root after the element's styles, so
 * its rules for the elements' class names reach inside. The same CSS is also
 * in the document, where its variables reach the elements.
 */
export function customCssNode(css: string | null): HTMLStyleElement | null {
  if (!css) return null;
  const style = document.createElement('style');
  style.dataset.foxyStoreCss = '';
  style.textContent = css;
  return style;
}

/** The base every storefront element builds on: Lit, shadow DOM and this library's i18n. */
export const StorefrontBase = TranslatableMixin(InferrableMixin(LitElement));

/**
 * What the elements for one product share: the `sku` and `store`
 * attributes, the merchant's fallback content, one catalog request per SKU,
 * the store's look, and re-rendering when the shopper's currency changes.
 *
 * Everything they render is in their shadow root. The merchant's content
 * inside the tag stays in light DOM and shows through a slot until the
 * element has something of its own to show.
 */
export abstract class ProductElement extends StorefrontBase {
  /** The CSS variables each theme sets: `customElements.get("foxy-product-link").themes`. */
  static readonly themes = themes;

  /** Attributes this element reads directly, kept in step with its properties synchronously. */
  static get storefrontAttributes(): string[] {
    return ['sku', 'store', 'currency', 'lang', ...Object.keys(LOOK_ATTRIBUTES)];
  }

  static get observedAttributes(): string[] {
    return Array.from(new Set([...super.observedAttributes, ...this.storefrontAttributes]));
  }

  private __product: CatalogProduct | null | undefined;

  private __look: StoreLook = DEFAULT_LOOK;

  private __customCss: HTMLStyleElement | null = null;

  private __lookStore = '';

  private __unfollowLook: (() => void) | null = null;

  private __loadedKey = '';

  private __started = false;

  private __unwatch: (() => void) | null = null;

  private __requestedCurrency: string | null = null;

  private __pendingAdd: { count: number; detail: AnalyticsDetail } | null = null;

  private __warned = new Set<string>();

  get sku(): string {
    return this.getAttribute('sku') ?? '';
  }

  set sku(value: string) {
    this.setAttribute('sku', value);
  }

  get store(): string {
    return this.getAttribute('store') ?? '';
  }

  set store(value: string) {
    this.setAttribute('store', value);
  }

  get currency(): string {
    return this.getAttribute('currency') ?? '';
  }

  set currency(value: string) {
    this.setAttribute('currency', value);
  }

  /** The catalog's product, once loaded; `null` when the store has no such SKU. */
  get product(): CatalogProduct | null | undefined {
    return this.__product;
  }

  connectedCallback(): void {
    super.connectedCallback();
    syncLookAttributes(this);
    whenParsed(() => {
      if (!this.isConnected || this.__started) return;
      this.__started = true;
      // Re-rendering replaces a link, and with it the shopper's focus, so
      // only a change of currency does.
      this.__unwatch = watchFoxy2Session(event => {
        const pending = this.__pendingAdd;
        if (event === 'cart-submit' && pending) {
          this.__pendingAdd = null;
          // The cart holds more than before only when it took the add.
          if ((foxy2Global()?.json?.item_count ?? 0) > pending.count)
            this.track('add_to_cart', pending.detail);
        }
        const requested = this.__requestedCurrency;
        // The session may also be the first to say which store this is.
        this.load();
        if (resolveCurrency(this) !== requested) this.requestUpdate();
      });
      this.load();
    });
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.__started = false;
    this.__unwatch?.();
    this.__unwatch = null;
    this.__unfollowLook?.();
    this.__unfollowLook = null;
    this.__lookStore = '';
  }

  attributeChangedCallback(name: string, oldValue: string | null, value: string | null): void {
    super.attributeChangedCallback(name, oldValue, value);
    if (Object.prototype.hasOwnProperty.call(LOOK_ATTRIBUTES, name)) {
      syncLookAttributes(this);
      return;
    }
    const constructor = this.constructor as typeof ProductElement;
    if (!this.__started || !constructor.storefrontAttributes.includes(name)) return;
    if (name === 'sku' || name === 'store') this.load();
    else this.attributeChanged(name);
  }

  render(): TemplateResult {
    return html`${this.renderContent()}${this.__customCss ?? ''}`;
  }

  protected get look(): StoreLook {
    return this.__look;
  }

  protected get started(): boolean {
    return this.__started;
  }

  protected get storeDomain(): string | null {
    return resolveStoreDomain(this);
  }

  protected get locale(): string {
    return resolveLocale(this);
  }

  /**
   * The currency the page wants, remembered so a session change re-renders
   * only for a new one. Each price is shown in the currency the catalog
   * says it is in.
   */
  protected get requestedCurrency(): string | null {
    return (this.__requestedCurrency = resolveCurrency(this));
  }

  /** The SKU to load. */
  protected get wantedSku(): string {
    return this.sku.trim();
  }

  /** Whether the merchant wrote anything inside the tag. */
  protected get hasFallback(): boolean {
    return Array.from(this.childNodes).some(
      node => node instanceof Element || Boolean(node.textContent?.trim())
    );
  }

  /** This element's messages, in the shopper's language when the page has them. */
  protected get tr(): Translate {
    const lng = this.locale;
    return (key: MessageKey, values?: Record<string, string | number>) =>
      this.t(key, { lng, ...values });
  }

  /** What the shadow root shows: the merchant's content is `<slot></slot>`. */
  protected abstract renderContent(): TemplateResult;

  /** Called for a change to any attribute but `sku`, `store` and the look's. */
  protected attributeChanged(_name: string): void {
    this.requestUpdate();
  }

  /** Called when the store's look changes what the element says. */
  protected lookChanged(): void {
    this.requestUpdate();
  }

  /** Sets the product without a request, for an element handed one. */
  protected setProduct(product: CatalogProduct | null | undefined): void {
    this.__product = product && withCurrency(product, null);
    if (product) this.__loadedKey = `${this.storeDomain}\n${product.sku}`;
    // A collection hands a tile its product before the tile is in the page,
    // and the look only applies to a connected element: `load()` follows it
    // once the element starts.
    if (this.isConnected) this.__followLook();
    this.requestUpdate();
  }

  protected load(): void {
    const store = this.storeDomain;
    const sku = this.wantedSku;
    const key = `${store}\n${sku}`;
    this.__followLook();
    // Also when it is connected again: 2.0 moves the page's content into a
    // wrapper the first time its sidecart opens, and what is rendered, with
    // the shopper's choices, is still right.
    if (key === this.__loadedKey) return;
    this.__loadedKey = key;
    this.__product = undefined;
    this.requestUpdate();
    if (!store || !sku) return;

    fetchProduct(store, sku).then(
      product => {
        if (key !== this.__loadedKey) return;
        if (!product) this.warn(`[Foxy] No product with SKU "${sku}" in ${store}.`);
        this.__product = product;
        this.requestUpdate();
      },
      // The cart is the authority, so a catalog outage changes nothing shown.
      (error: unknown) => console.warn(error)
    );
  }

  /** Reports `event` for this element: see `track`. */
  protected track(event: AnalyticsEvent, detail: AnalyticsDetail): void {
    void track(this, this.storeDomain, event, detail);
  }

  /**
   * Remembers what the shopper just asked the cart to add. It is reported
   * as `add_to_cart` once 2.0's `foxycart.js` says the cart took it; a page
   * that leaves for the cart can't know, and reports nothing.
   */
  protected addStarted(detail: AnalyticsDetail): void {
    this.__pendingAdd = { count: foxy2Global()?.json?.item_count ?? 0, detail };
  }

  /** Warns the merchant in the console, once per message. */
  protected warn(message: string): void {
    if (this.__warned.has(message)) return;
    this.__warned.add(message);
    console.warn(message);
  }

  private __followLook(): void {
    const store = this.storeDomain;
    if (!store || store === this.__lookStore) return;
    this.__lookStore = store;
    this.__unfollowLook?.();
    this.__unfollowLook = followLook(this, store, look => {
      const before = this.__look;
      this.__look = look;
      if (look.customCss !== before.customCss) {
        this.__customCss = customCssNode(look.customCss);
        this.requestUpdate();
      }
      const changesContent =
        look.buttonText !== before.buttonText ||
        look.lowStockThreshold !== before.lowStockThreshold ||
        look.productUrl !== before.productUrl;
      if (changesContent && this.__started) this.lookChanged();
    });
  }
}
