import '../ProductTile/index';

import type { Resource } from '@foxy.io/sdk/core';
import type { Rels } from '@foxy.io/sdk/products';
import { CSSResultArray, html, PropertyValues, TemplateResult } from 'lit-element';
import { ifDefined } from 'lit-html/directives/if-defined';
import { repeat } from 'lit-html/directives/repeat';
import { analyticsDetail, analyticsItem, tileLists, track } from '../lib/analytics';
import { withCurrency } from '../lib/catalog';
import { productPageHref } from '../lib/look';
import { MessageKey, registerMessages } from '../lib/messages';
import { resolveCurrency, resolveLocale } from '../lib/price';
import { StorefrontBase } from '../lib/ProductElement';
import { Translate } from '../lib/render';
import {
  backdropStyles,
  baseStyles,
  BUTTON_SECONDARY,
  collectionStyles,
  INPUT,
} from '../lib/styles';
import type { CatalogProduct } from '../lib/types';
import type { ProductTile } from '../ProductTile/ProductTile';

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

const DEFAULT_SORT = '-date_created';

// A tile's parts, under names of their own on the collection.
const TILE_PARTS = ['tile', 'media', 'name', 'brand', 'price', 'note', 'button']
  .map(part => `${part}: tile-${part}`)
  .join(', ');

type ProductList = Resource<Rels.Products>;

/**
 * A grid of `foxy-product-tile`s from the public catalog's list, with "Load
 * more" for the next page. It lists products and the parents of variants;
 * hidden products aren't listed by the catalog. The tiles are in its shadow
 * root; their parts are exported as `tile-*`.
 *
 * Its `href` is the list's catalog URL,
 * `https://<store>/s/products?collection=…&tag=…&in_stock=…&sort=…&limit=…`,
 * with `zoom=variants` for each parent's variants (a parent's tile then
 * shows the range of their prices). Its tiles' requests are answered from
 * the list it loaded, so a grid makes one request a page.
 *
 * @element foxy-product-collection
 * @csspart toolbar - The count and the sort control above the grid.
 * @csspart grid - The list of tiles.
 * @csspart status - What is said when nothing could be listed.
 * @csspart more - The "Load more" button.
 */
export class ProductCollection extends StorefrontBase<ProductList> {
  static get observedAttributes(): string[] {
    return Array.from(new Set([...super.observedAttributes, ...TILE_ATTRIBUTES]));
  }

  static get styles(): CSSResultArray {
    return [...super.styles, baseStyles, backdropStyles, collectionStyles];
  }

  private __loadingMore = false;

  /** The list a "Load more" failed to continue. */
  private __moreFailedFor: ProductList | null = null;

  /** The list analytics was last told of. */
  private __reported: ProductList | null = null;

  /** The first product of the page "Load more" just loaded, to move the focus to. */
  private __focusFrom = -1;

  constructor() {
    super();
    this.ns = NS;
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

  /** Shows how many products the list has, above it. */
  get showCount(): boolean {
    return this.hasAttribute('show-count');
  }

  set showCount(value: boolean) {
    this.toggleAttribute('show-count', value);
  }

  /** Shows a "Sort by" control, which sets `sort` in `href`. */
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

  /** The products loaded so far, every page "Load more" added included. */
  get products(): CatalogProduct[] {
    const products = this.data?._embedded?.['fx:products'] ?? [];
    return products.map(product => withCurrency(product as unknown as CatalogProduct, null));
  }

  attributeChangedCallback(name: string, oldValue: string | null, value: string | null): void {
    super.attributeChangedCallback(name, oldValue, value);
    if (TILE_ATTRIBUTES.includes(name)) this.requestUpdate();
  }

  render(): TemplateResult {
    const t = this.__tr;
    const data = this.data;
    const products = data?._embedded?.['fx:products'] ?? [];
    const failed = this.in('fail') || (data !== null && this.__moreFailedFor === data);
    const next = this.__nextPageHref();

    let status = '';
    if (failed) status = t('load_failed');
    else if (this.in('idle') && data && !products.length) status = t('collection_empty');

    const more =
      next && !this.__loadingMore
        ? html`<button
              type="button"
              class=${BUTTON_SECONDARY}
              part="more"
              @click=${() => void this.__loadMore(next)}
            >
              ${t('load_more')}
            </button>
            <p class="foxy-product-showing text-xs text-secondary">
              ${t('showing', { shown: products.length, total: this.__total })}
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

    // Whatever the merchant wrote inside the tag shows until the first page
    // has loaded, and stays when it can't be.
    if (!data && this.hasFallback) return html`<slot></slot>`;

    return html`<div
        class="foxy-product-toolbar flex flex-wrap items-center justify-between gap-m mb-l"
        part="toolbar"
      >
        ${this.showCount && products.length && !failed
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
          products,
          // A tile asks for its product once, so a refetched list needs new tiles.
          product => product,
          product => this.__tile(product as unknown as CatalogProduct)
        )}
      </ul>
      ${statusAndMore}`;
  }

  updated(changes: PropertyValues): void {
    super.updated(changes);
    this.setAttribute('aria-busy', String(this.in('busy') || this.__loadingMore));
    const list = this.__listIdentity();
    this.renderRoot.querySelectorAll('foxy-product-tile').forEach((tile, index) => {
      tileLists.set(tile, { ...list, index });
    });
    this.__reportNewList();
    const first = this.__focusFrom;
    if (first >= 0) {
      this.__focusFrom = -1;
      const tile = this.renderRoot.querySelectorAll<ProductTile>('foxy-product-tile')[first];
      if (tile) void this.__focusWhenLoaded(tile);
    }
  }

  protected get notFoundWarning(): string {
    return `[Foxy] No product list at ${this.href}.`;
  }

  private get __tr(): Translate {
    const lng = resolveLocale(this);
    return (key, values) => this.t(key, { lng, ...values });
  }

  private get __total(): number {
    return this.data?.total_items ?? this.data?._embedded?.['fx:products']?.length ?? 0;
  }

  private __tile(product: CatalogProduct): TemplateResult {
    const value = (name: string) => this.getAttribute(name) ?? undefined;
    const productHref = productPageHref(this.productHref, product) ?? undefined;
    // A tile reads the store's theme itself, so the collection's own has to be on it to win.
    return html`<li>
      <foxy-product-tile
        exportparts=${TILE_PARTS}
        product-href=${ifDefined(productHref)}
        .quickAdd=${value('quick-add') === 'never' ? 'never' : 'auto'}
        label=${ifDefined(value('label'))}
        heading-level=${ifDefined(value('heading-level'))}
        theme=${ifDefined(value('theme'))}
        analytics=${ifDefined(value('analytics'))}
        .href=${product._links?.self?.href ?? ''}
      ></foxy-product-tile>
    </li>`;
  }

  private __sortControl(t: Translate): TemplateResult {
    const current = this.__sort || DEFAULT_SORT;
    return html`<label
      class="foxy-product-sort flex items-center gap-s ml-auto text-s text-secondary"
      >${t('sort_by')}<select
        class=${INPUT}
        @change=${(event: Event) => this.__sortBy((event.target as HTMLSelectElement).value)}
      >
        ${SORTS.map(
          ([value, key]) =>
            html`<option .value=${value} .selected=${value === current}>${t(key)}</option>`
        )}
      </select></label
    >`;
  }

  /** `href`'s query parameter `name`; empty when it has none or isn't a URL. */
  private __hrefParam(name: string): string {
    try {
      return new URL(this.href).searchParams.get(name) ?? '';
    } catch {
      return '';
    }
  }

  private get __sort(): string {
    return this.__hrefParam('sort');
  }

  /** Loads page 1 of the list in the new order. */
  private __sortBy(sort: string): void {
    try {
      const url = new URL(this.href);
      url.searchParams.set('sort', sort);
      url.searchParams.delete('cursor');
      this.href = url.href;
    } catch {
      // No list to sort.
    }
  }

  /** The list's next page, if it is on the list's origin: catalog requests go nowhere else. */
  private __nextPageHref(): string | null {
    const next = this.data?._links?.next?.href;
    if (!next) return null;
    try {
      const origin = new URL(this.href).origin;
      const url = new URL(next, origin);
      return url.origin === origin ? url.href : null;
    } catch {
      return null;
    }
  }

  private async __loadMore(next: string): Promise<void> {
    const href = this.href;
    const data = this.data;
    if (!data) return;
    this.__loadingMore = true;
    this.__moreFailedFor = null;
    this.requestUpdate();

    try {
      const page = await this._fetch<ProductList>(next);
      // A new href, a refresh or a reload has replaced the list this page continues.
      if (this.href !== href || this.data !== data || this.in('busy')) return;
      const first = data._embedded['fx:products'].length;
      // Setting `data` takes `href` from `self`, which the catalog writes its own way.
      const self = { ...data._links.self, href };
      const links: Partial<ProductList['_links']> = {
        ...data._links,
        self,
        next: page._links.next,
      };
      // The last page has no `next`, which the SDK's type can't say.
      if (!links.next) delete links.next;
      const products = [...data._embedded['fx:products'], ...page._embedded['fx:products']];
      const merged = {
        ...data,
        _links: links,
        _embedded: { ...data._embedded, 'fx:products': products },
      };
      this.__focusFrom = first;
      this.__reported = merged as ProductList;
      this.data = this.__reported;
      this.__trackList(this.products.slice(first), first);
    } catch (error) {
      if (this.href !== href || this.data !== data) return;
      this.__moreFailedFor = data;
      const reason = error instanceof Response ? `it answered ${error.status}` : String(error);
      this.warn(`[Foxy] Could not load ${next}: ${reason}.`);
    } finally {
      this.__loadingMore = false;
      this.requestUpdate();
    }
  }

  /** "Load more" goes away while loading, so focus moves to the first tile it loaded. */
  private async __focusWhenLoaded(tile: ProductTile): Promise<void> {
    while (tile.isConnected && tile.in('busy')) {
      await new Promise(resolve => tile.addEventListener('update', resolve, { once: true }));
    }
    await tile.updateComplete;
    tile.shadowRoot
      ?.querySelector<HTMLElement>('.foxy-product-name a, a.foxy-product-button[href]')
      ?.focus();
  }

  /** What analytics is told of this list: the collection's id, else the tag. */
  private __listIdentity(): { id?: string; name?: string } {
    const id = this.__hrefParam('collection') || this.__hrefParam('tag');
    return { id: id || undefined, name: this.listName || undefined };
  }

  /** Reports a list it hasn't reported yet: a new href's, or a refresh's. */
  private __reportNewList(): void {
    const data = this.data;
    if (!data || data === this.__reported) return;
    this.__reported = data;
    this.__trackList(this.products, 0);
  }

  private __trackList(products: CatalogProduct[], first: number): void {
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
      this.storeHost,
      'view_item_list',
      analyticsDetail(
        items.map(({ item }) => item),
        items[0].currency,
        list
      )
    );
  }
}
