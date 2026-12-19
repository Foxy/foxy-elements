import '../../public/I18n/index';
import './translations';

import type { Resource } from '@foxy.io/sdk/core';
import type { Rels } from '@foxy.io/sdk/products';
import { PropertyValues, TemplateResult } from 'lit-element';
import { NucleonElement } from '../../public/NucleonElement/NucleonElement';
import type { HALJSONResource } from '../../public/NucleonElement/types';
import { ResponsiveMixin } from '../../../mixins/responsive';
import { ThemeableMixin } from '../../../mixins/themeable';
import { TranslatableMixin } from '../../../mixins/translatable';
import { track, AnalyticsDetail, AnalyticsEvent } from './analytics';
import { foxy2Global, withCurrency } from './catalog';
import {
  applyLook,
  DEFAULT_LOOK,
  fetchLook,
  LOOK_ATTRIBUTES,
  lookUrl,
  sharedLook,
  StoreLook,
  syncLookAttributes,
  watchLook,
} from './look';
import { MessageKey } from './messages';
import { resolveCurrency, resolveLocale } from './price';
import { Translate } from './render';
import { watchFoxy2Session, whenParsed } from './session';
import { StorefrontAPI } from './StorefrontAPI';
import { themes } from './themes';
import type { CatalogProduct } from './types';

/**
 * Calls `show` with the look `request` gives for `url`'s store, unless the
 * element has left the page by then.
 */
function showLoadedLook(
  element: HTMLElement,
  url: string,
  request: Promise<StoreLook>,
  show: (look: StoreLook) => void
): void {
  void request.then(look => {
    // Settings the page gave in the meantime are newer than the request's.
    if (element.isConnected && sharedLook(url) === request) show(look);
  });
}

/**
 * Keeps the store's look on the element: `request`'s, and again whenever
 * the page replaces it. Calls `onLook` after each. Returns a function that
 * stops it, a look still on its way included.
 */
function followLook(
  element: HTMLElement,
  url: string,
  request: Promise<StoreLook>,
  onLook: (look: StoreLook) => void
): () => void {
  const store = new URL(url).host;
  let following = true;
  const show = (look: StoreLook): void => {
    if (!following) return;
    applyLook(element, store, look);
    onLook(look);
  };
  showLoadedLook(element, url, request, show);
  const unwatch = watchLook((changed, look) => {
    if (changed === store && element.isConnected) show(look);
  });
  return () => {
    following = false;
    unwatch();
  };
}

const Base = ThemeableMixin(ResponsiveMixin(TranslatableMixin(NucleonElement)));

/**
 * The base every storefront element builds on: a `NucleonElement` whose
 * `href` is a catalog URL, with this library's i18n, breakpoint attributes
 * and Tailwind with Lumo's variables. Its requests go through the `fetch`
 * event first, and to the network when no page handles it. The request for
 * `href` is sent as soon as the element is on the page, so a page that
 * handles `fetch` events adds its listener before the elements' script runs.
 *
 * It keeps the store's look on the element once the page is parsed, and
 * warns once in the console when its `href` can't be loaded.
 */
export class StorefrontBase<TData extends HALJSONResource> extends Base<TData> {
  static readonly API = StorefrontAPI;

  /** The Lumo variables each theme sets: `customElements.get("foxy-product-link").themes`. */
  static readonly themes = themes;

  static get observedAttributes(): string[] {
    return Array.from(new Set([...super.observedAttributes, 'store-theme', ...LOOK_ATTRIBUTES]));
  }

  private __look: StoreLook = DEFAULT_LOOK;

  private __followedLookUrl = '';

  private __unfollowLook: (() => void) | null = null;

  private __started = false;

  private __warned = new Set<string>();

  connectedCallback(): void {
    super.connectedCallback();
    syncLookAttributes(this);
    whenParsed(() => {
      if (!this.isConnected || this.__started) return;
      this.__started = true;
      this.__followLook();
      this.parsedCallback();
    });
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.__started = false;
    this.__unfollowLook?.();
    this.__unfollowLook = null;
    this.__followedLookUrl = '';
  }

  attributeChangedCallback(name: string, oldValue: string | null, value: string | null): void {
    super.attributeChangedCallback(name, oldValue, value);
    if (LOOK_ATTRIBUTES.includes(name)) syncLookAttributes(this);
    if (name === 'store-theme') {
      // Added after the look was fetched: the shared request answers again from its cache.
      const url = this.lookUrl;
      if (value !== null && url && this.isConnected) {
        const store = new URL(url).host;
        showLoadedLook(this, url, this.loadLook(url), look => applyLook(this, store, look));
      }
    }
  }

  updated(changes: PropertyValues): void {
    super.updated(changes);
    if (this.__started) this.__followLook();
    if (this.in('fail')) this.__warnFailure();
  }

  /** Whether the page around the element has been parsed since it was connected. */
  protected get started(): boolean {
    return this.__started;
  }

  /** The store's domain: `href`'s host. `null` without an absolute `href`. */
  protected get storeHost(): string | null {
    try {
      return this.href ? new URL(this.href).host || null : null;
    } catch {
      return null;
    }
  }

  /** Where the store's look is served: beside the catalog `href` is on. `null` without an absolute `href`. */
  protected get lookUrl(): string | null {
    try {
      return this.href ? lookUrl(this.href) : null;
    } catch {
      return null;
    }
  }

  protected get look(): StoreLook {
    return this.__look;
  }

  /** Whether the merchant wrote anything inside the tag. */
  protected get hasFallback(): boolean {
    return Array.from(this.childNodes).some(
      node => node instanceof Element || Boolean(node.textContent?.trim())
    );
  }

  /** What the console is told when the catalog has nothing at `href`. */
  protected get notFoundWarning(): string {
    return `[Foxy] Nothing at ${this.href}.`;
  }

  /**
   * The store's look from `url`, shared by every element on the page. An
   * element whose own `data` is the store's settings gives the look from
   * that instead, so the settings aren't requested twice.
   */
  protected loadLook(url: string): Promise<StoreLook> {
    return fetchLook(url, this);
  }

  /** Called once the page around the element has been parsed, each time it is connected. */
  protected parsedCallback(): void {
    // For subclasses.
  }

  /** Called when the store's look changes what the element says. */
  protected lookChanged(): void {
    this.requestUpdate();
  }

  /** Warns the merchant in the console, once per message. */
  protected warn(message: string): void {
    if (this.__warned.has(message)) return;
    this.__warned.add(message);
    console.warn(message);
  }

  protected async _fetch<TResult = TData>(...args: Parameters<Window['fetch']>): Promise<TResult> {
    // A detached element's `fetch` event reaches no host page. Connecting sends the request again.
    if (!this.isConnected) return new Promise<TResult>(() => undefined);
    return super._fetch<TResult>(...args);
  }

  // Only a warning here: each element decides what a failure shows, such as the merchant's
  // content, or the collection's status message when it has none.
  private __warnFailure(): void {
    const failure = this.failure as unknown;
    if (failure instanceof Response && failure.status === 404) {
      this.warn(this.notFoundWarning);
    } else {
      const reason =
        failure instanceof Response ? `it answered ${failure.status}` : String(failure);
      this.warn(`[Foxy] Could not load ${this.href}: ${reason}.`);
    }
  }

  private __followLook(): void {
    const url = this.lookUrl;
    if (!url || url === this.__followedLookUrl) return;
    this.__followedLookUrl = url;
    this.__unfollowLook?.();
    this.__unfollowLook = followLook(this, url, this.loadLook(url), look => {
      const before = this.__look;
      this.__look = look;
      const changesContent =
        look.lowStockThreshold !== before.lowStockThreshold ||
        look.productUrl !== before.productUrl;
      if (changesContent && this.__started) this.lookChanged();
    });
  }
}

/**
 * What the elements for one product share: an `href` naming the product in
 * the catalog, the merchant's fallback content, the store's look, and
 * re-rendering when the shopper's currency changes.
 *
 * Everything they render is in their shadow root. The merchant's content
 * inside the tag stays in light DOM and shows through a slot until the
 * element has something of its own to show, and stays when the product
 * can't be loaded.
 */
export abstract class ProductElement extends StorefrontBase<Resource<Rels.Product>> {
  /** Attributes this element reads directly, kept in step with its properties synchronously. */
  static get storefrontAttributes(): string[] {
    return ['currency', 'lang'];
  }

  static get observedAttributes(): string[] {
    return Array.from(new Set([...super.observedAttributes, ...this.storefrontAttributes]));
  }

  private __shown: { data: Resource<Rels.Product> | null; product: CatalogProduct | null } = {
    data: null,
    product: null,
  };

  private __unwatch: (() => void) | null = null;

  private __requestedCurrency: string | null = null;

  private __pendingAdd: { count: number; detail: AnalyticsDetail } | null = null;

  get currency(): string {
    return this.getAttribute('currency') ?? '';
  }

  set currency(value: string) {
    this.setAttribute('currency', value);
  }

  /**
   * The catalog's product, once loaded; `null` before that and when it can't
   * be. Read-only: it is `data` with each price's currency filled in. Set
   * `data` to show a product without a request.
   */
  get product(): CatalogProduct | null {
    const data = this.data;
    // The same object for the same data: a new one starts the shopper's choices over.
    if (this.__shown.data !== data) {
      const product = data && withCurrency(data as unknown as CatalogProduct, null);
      this.__shown = { data, product };
    }
    return this.__shown.product;
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.__unwatch?.();
    this.__unwatch = null;
  }

  attributeChangedCallback(name: string, oldValue: string | null, value: string | null): void {
    super.attributeChangedCallback(name, oldValue, value);
    const constructor = this.constructor as typeof ProductElement;
    if (this.started && constructor.storefrontAttributes.includes(name)) {
      this.attributeChanged(name);
    }
  }

  render(): TemplateResult {
    return this.renderContent();
  }

  protected get notFoundWarning(): string {
    return `[Foxy] No product at ${this.href}.`;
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

  /** This element's messages, in the shopper's language when the page has them. */
  protected get tr(): Translate {
    const lng = this.locale;
    return (key: MessageKey, values?: Record<string, string | number>) =>
      this.t(key, { lng, ...values });
  }

  protected parsedCallback(): void {
    super.parsedCallback();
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
      if (resolveCurrency(this) !== this.__requestedCurrency) this.requestUpdate();
    });
    this.requestUpdate();
  }

  /** What the shadow root shows: the merchant's content is `<slot></slot>`. */
  protected abstract renderContent(): TemplateResult;

  /** Called for a change to any of `storefrontAttributes`. */
  protected attributeChanged(_name: string): void {
    this.requestUpdate();
  }

  /** Reports `event` for this element: see `track`. */
  protected track(event: AnalyticsEvent, detail: AnalyticsDetail): void {
    void track(this, this.lookUrl, event, detail);
  }

  /**
   * Remembers what the shopper just asked the cart to add. It is reported
   * as `add_to_cart` once 2.0's `foxycart.js` says the cart took it; a page
   * that leaves for the cart can't know, and reports nothing.
   */
  protected addStarted(detail: AnalyticsDetail): void {
    this.__pendingAdd = { count: foxy2Global()?.json?.item_count ?? 0, detail };
  }
}
