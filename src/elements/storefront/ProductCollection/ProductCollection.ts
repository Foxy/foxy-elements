import '../ProductTile/index';

import { CSSResultArray, html, LitElement, PropertyValues, TemplateResult } from 'lit-element';
import { ifDefined } from 'lit-html/directives/if-defined';
import { repeat } from 'lit-html/directives/repeat';
import { analyticsDetail, analyticsItem, tileLists, track } from '../lib/analytics';
import { CatalogQuery, fetchProducts, resolveStoreDomain } from '../lib/catalog';
import { applyFetchedLook, LOOK_ATTRIBUTES, syncLookAttributes } from '../lib/look';
import { MessageKey, registerMessages } from '../lib/messages';
import { resolveCurrency, resolveLocale } from '../lib/price';
import { InferrableMixin } from '../../../mixins/inferrable';
import { ResponsiveMixin } from '../../../mixins/responsive';
import { ThemeableMixin } from '../../../mixins/themeable';
import { TranslatableMixin } from '../../../mixins/translatable';
import { followLook } from '../lib/ProductElement';
import { Translate } from '../lib/render';
import { whenParsed } from '../lib/session';
import {
  backdropStyles,
  baseStyles,
  BUTTON_SECONDARY,
  collectionStyles,
  INPUT,
} from '../lib/styles';
import { themes } from '../lib/themes';
import type { CatalogProduct } from '../lib/types';

const NS = 'storefront-product-collection';

registerMessages(NS, [
  'count',
  'count_plural',
  'showing',
  'sort_by',
  'sort_name',
  'sort_price_ascending',
  'sort_price_descending',
  'sort_newest',
  'load_more',
  'collection_empty',
  'load_failed',
]);

const QUERY_ATTRIBUTES = [
  'store',
  'collection',
  'tag',
  'in-stock',
  'sort',
  'limit',
  'variant-prices',
];
const TILE_ATTRIBUTES = [
  'product-href',
  'quick-add',
  'label',
  'heading-level',
  'theme',
  'analytics',
  'lang',
  'show-count',
  'show-sort',
];

const SORTS: Array<[string, MessageKey]> = [
  ['name', 'sort_name'],
  ['price', 'sort_price_ascending'],
  ['-price', 'sort_price_descending'],
  ['-date_created', 'sort_newest'],
];

// A tile's parts, under names of their own on the collection.
const TILE_PARTS = ['tile', 'media', 'name', 'brand', 'price', 'note', 'button']
  .map(part => `${part}: tile-${part}`)
  .join(', ');

/**
 * A grid of `foxy-product-tile`s from the public catalog's list: by
 * collection or tag, sorted, with "Load more" for the next page. It lists
 * products and the parents of variants; hidden products aren't listed by
 * the catalog. The tiles are in its shadow root; their parts are exported
 * as `tile-*`.
 *
 * @element foxy-product-collection
 * @csspart toolbar - The count and the sort control above the grid.
 * @csspart grid - The list of tiles.
 * @csspart status - What is said when nothing could be listed.
 * @csspart more - The "Load more" button.
 */
export class ProductCollection extends ThemeableMixin(
  ResponsiveMixin(TranslatableMixin(InferrableMixin(LitElement)))
) {
  /** The Lumo variables each theme sets, as on the other product elements. */
  static readonly themes = themes;

  static get observedAttributes(): string[] {
    return Array.from(
      new Set([
        ...super.observedAttributes,
        ...QUERY_ATTRIBUTES,
        ...TILE_ATTRIBUTES,
        ...LOOK_ATTRIBUTES,
        'store-theme',
      ])
    );
  }

  static get styles(): CSSResultArray {
    return [...super.styles, baseStyles, backdropStyles, collectionStyles];
  }

  private __products: CatalogProduct[] = [];

  private __total = 0;

  private __lookStore = '';

  private __unfollowLook: (() => void) | null = null;

  private __next: string | null = null;

  private __loading = false;

  private __failed = false;

  private __request = 0;

  private __started = false;

  private __loadedQuery = '';

  /** The first product of the page "Load more" just loaded, to move the focus to. */
  private __focusFrom = -1;

  constructor() {
    super();
    this.ns = NS;
  }

  /** A product collection's id, as the catalog's `collection` filter takes it. */
  get collection(): string {
    return this.getAttribute('collection') ?? '';
  }

  set collection(value: string) {
    this.setAttribute('collection', value);
  }

  get tag(): string {
    return this.getAttribute('tag') ?? '';
  }

  set tag(value: string) {
    this.setAttribute('tag', value);
  }

  /** `price`, `name` or `date_created`, `-` first for descending. */
  get sort(): string {
    return this.getAttribute('sort') ?? '';
  }

  set sort(value: string) {
    this.setAttribute('sort', value);
  }

  /** Products a page, at most 100. */
  get limit(): number | null {
    const value = Number(this.getAttribute('limit'));
    return Number.isInteger(value) && value > 0 ? value : null;
  }

  set limit(value: number | null) {
    if (value === null) this.removeAttribute('limit');
    else this.setAttribute('limit', String(value));
  }

  /**
   * The merchant's product page for each tile, such as `/shop/{sku}`.
   * Unset, the store's own setting is used.
   */
  get productHref(): string {
    return this.getAttribute('product-href') ?? '';
  }

  set productHref(value: string) {
    this.setAttribute('product-href', value);
  }

  /**
   * Asks the catalog for each parent's variants with the list, so a tile
   * shows the range of their prices. Without it a parent's tile shows the
   * parent's own price.
   */
  get variantPrices(): boolean {
    return this.hasAttribute('variant-prices');
  }

  set variantPrices(value: boolean) {
    this.toggleAttribute('variant-prices', value);
  }

  /** Shows how many products the list has, above it. */
  get showCount(): boolean {
    return this.hasAttribute('show-count');
  }

  set showCount(value: boolean) {
    this.toggleAttribute('show-count', value);
  }

  /** Shows a "Sort by" control, which sets `sort`. */
  get showSort(): boolean {
    return this.hasAttribute('show-sort');
  }

  set showSort(value: boolean) {
    this.toggleAttribute('show-sort', value);
  }

  /** What Google Analytics calls this list in its reports. */
  get listName(): string {
    return this.getAttribute('list-name') ?? '';
  }

  set listName(value: string) {
    this.setAttribute('list-name', value);
  }

  get products(): CatalogProduct[] {
    return [...this.__products];
  }

  connectedCallback(): void {
    super.connectedCallback();
    syncLookAttributes(this);
    whenParsed(() => {
      if (!this.isConnected || this.__started) return;
      this.__started = true;
      const store = resolveStoreDomain(this);
      // 2.0 moves the page's content the first time its sidecart opens;
      // what is loaded, and how far the shopper has paged, is still right.
      if (this.__loadedQuery !== this.__queryKey()) this.__reload();
      else if (store) this.__followLook(store);
    });
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.__started = false;
    this.__unfollowLook?.();
    this.__unfollowLook = null;
    this.__lookStore = '';
  }

  attributeChangedCallback(name: string, oldValue: string | null, value: string | null): void {
    super.attributeChangedCallback(name, oldValue, value);
    if (LOOK_ATTRIBUTES.includes(name)) {
      syncLookAttributes(this);
      return;
    }
    if (name === 'store-theme') {
      // Added after the look was fetched: the shared request answers again from its cache.
      const store = resolveStoreDomain(this);
      if (value !== null && store && this.isConnected) applyFetchedLook(this, store);
      return;
    }
    if (!this.__started) return;
    if (QUERY_ATTRIBUTES.includes(name)) this.__reload();
    else if (TILE_ATTRIBUTES.includes(name)) this.requestUpdate();
  }

  render(): TemplateResult {
    const t = this.__tr;
    const loaded = !this.__failed && this.__products.length > 0;
    let status = '';
    if (this.__failed) status = t('load_failed');
    else if (!this.__loading && !this.__products.length) status = t('collection_empty');
    const more =
      this.__next && !this.__loading
        ? html`<button
              type="button"
              class=${BUTTON_SECONDARY}
              part="more"
              @click=${() => void this.__loadPage(this.__next)}
            >
              ${t('load_more')}
            </button>
            <p class="foxy-product-showing text-xs text-secondary">
              ${t('showing', { shown: this.__products.length, total: this.__total })}
            </p>`
        : '';
    const statusAndMore = html`<p
        class="foxy-product-status text-s text-secondary"
        part="status"
        role="status"
      >
        ${status}
      </p>
      <div class="foxy-product-more flex flex-col items-center gap-s mt-l">${more}</div>`;

    // Whatever the merchant wrote inside the tag shows until the first page has loaded.
    const hasFallback = Array.from(this.childNodes).some(
      node => node instanceof Element || Boolean(node.textContent?.trim())
    );
    if (this.__loading && !this.__products.length && hasFallback) {
      return html`<slot></slot>${statusAndMore}`;
    }

    return html`<div
        class="foxy-product-toolbar flex flex-wrap items-center justify-between gap-m mb-l"
        part="toolbar"
      >
        ${this.showCount && loaded
          ? html`<p class="foxy-product-count text-s text-secondary">
              ${t('count', { count: this.__total })}
            </p>`
          : ''}${this.showSort ? this.__sortControl(t) : ''}
      </div>
      <ul
        class="foxy-product-grid grid grid-cols-1 sm-grid-cols-2 md-grid-cols-3 lg-grid-cols-4 gap-l"
        part="grid"
      >
        ${repeat(
          this.__products,
          product => product.sku,
          product => this.__tile(product)
        )}
      </ul>
      ${statusAndMore}`;
  }

  updated(changes: PropertyValues): void {
    super.updated(changes);
    this.setAttribute('aria-busy', String(this.__loading));
    const list = this.__listIdentity();
    this.renderRoot.querySelectorAll('foxy-product-tile').forEach((tile, index) => {
      tileLists.set(tile, { ...list, index });
    });
    const first = this.__focusFrom;
    if (first >= 0) {
      this.__focusFrom = -1;
      // "Load more" goes away while loading, so focus moves to what it loaded.
      const tile = this.renderRoot.querySelectorAll('foxy-product-tile')[first] as
        | (Element & { updateComplete?: Promise<unknown> })
        | undefined;
      void tile?.updateComplete?.then(() =>
        tile.shadowRoot
          ?.querySelector<HTMLElement>('.foxy-product-name a, a.foxy-product-button[href]')
          ?.focus()
      );
    }
  }

  private get __tr(): Translate {
    const lng = resolveLocale(this);
    return (key, values) => this.t(key, { lng, ...values });
  }

  private __tile(product: CatalogProduct): TemplateResult {
    const value = (name: string) => this.getAttribute(name) ?? undefined;
    // A tile reads the store's theme itself, so the collection's own has to be on it to win.
    return html`<li>
      <foxy-product-tile
        exportparts=${TILE_PARTS}
        .productHref=${value('product-href') ?? ''}
        .quickAdd=${value('quick-add') === 'never' ? 'never' : 'auto'}
        label=${ifDefined(value('label'))}
        heading-level=${ifDefined(value('heading-level'))}
        theme=${ifDefined(value('theme'))}
        analytics=${ifDefined(value('analytics'))}
        .data=${product}
      ></foxy-product-tile>
    </li>`;
  }

  private __sortControl(t: Translate): TemplateResult {
    const current = this.sort || '-date_created';
    return html`<label
      class="foxy-product-sort flex items-center gap-s ml-auto text-s text-secondary"
      >${t('sort_by')}<select
        class=${INPUT}
        @change=${(event: Event) => (this.sort = (event.target as HTMLSelectElement).value)}
      >
        ${SORTS.map(
          ([value, key]) =>
            html`<option .value=${value} .selected=${value === current}>${t(key)}</option>`
        )}
      </select></label
    >`;
  }

  private __query(): CatalogQuery {
    const inStock = this.getAttribute('in-stock');
    return {
      collection: this.collection || undefined,
      tag: this.tag || undefined,
      inStock: inStock === null ? undefined : inStock !== 'false',
      sort: this.sort || undefined,
      limit: this.limit ?? undefined,
      variants: this.variantPrices,
    };
  }

  private __queryKey(): string {
    return JSON.stringify([resolveStoreDomain(this), this.__query()]);
  }

  private __reload(): void {
    this.__loadedQuery = this.__queryKey();
    this.__products = [];
    this.__total = 0;
    this.__next = null;
    void this.__loadPage(null);
  }

  private __followLook(store: string): void {
    if (store === this.__lookStore) return;
    this.__lookStore = store;
    this.__unfollowLook?.();
    // The tiles inherit the variables; the look's text is theirs to read.
    this.__unfollowLook = followLook(this, store, () => undefined);
  }

  private async __loadPage(next: string | null): Promise<void> {
    const store = resolveStoreDomain(this);
    if (!store) {
      console.warn(
        '[Foxy] foxy-product-collection needs a store attribute or a 2.0 loader.js on the page.'
      );
      return;
    }
    this.__followLook(store);
    const request = ++this.__request;
    this.__loading = true;
    this.__failed = false;
    this.requestUpdate();

    try {
      const page = await fetchProducts(store, this.__query(), next);
      if (request !== this.__request) return;
      const first = this.__products.length;
      this.__products.push(...page.products);
      this.__total = page.total;
      this.__next = page.next;
      this.__trackList(store, page.products, first);
      if (next) this.__focusFrom = first;
    } catch (error) {
      if (request !== this.__request) return;
      console.warn(error);
      this.__failed = true;
    } finally {
      if (request === this.__request) {
        this.__loading = false;
        this.requestUpdate();
      }
    }
  }

  /** What analytics is told of this list: the collection's id, else the tag. */
  private __listIdentity(): { id?: string; name?: string } {
    return { id: this.collection || this.tag || undefined, name: this.listName || undefined };
  }

  /** Reports the products one page of results added, once. */
  private __trackList(store: string, products: CatalogProduct[], first: number): void {
    if (!products.length) return;
    const list = this.__listIdentity();
    const requested = resolveCurrency(this);
    const items = products.map((product, index) =>
      analyticsItem(product, resolveLocale(this), requested, {
        list: { ...list, index: first + index },
      })
    );
    void track(
      this,
      store,
      'view_item_list',
      analyticsDetail(
        items.map(({ item }) => item),
        items[0].currency,
        list
      )
    );
  }
}
