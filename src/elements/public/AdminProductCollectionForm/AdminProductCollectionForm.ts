import type { PropertyDeclarations } from 'lit-element';
import type { TemplateResult } from 'lit-html';
import type { NucleonV8N } from '../NucleonElement/types';
import type { Data } from './types';

import { TranslatableMixin } from '../../../mixins/translatable';
import { isImageUrl } from '../AdminProductForm/catalog';
import { itemHref } from '../AdminProductForm/internal/links';
import { InternalForm } from '../../internal/InternalForm/InternalForm';
import { ifDefined } from 'lit-html/directives/if-defined';
import { getResourceId } from '@foxy.io/sdk/core';
import slugify from '@sindresorhus/slugify';
import { html } from 'lit-html';

const NS = 'admin-product-collection-form';
const Base = TranslatableMixin(InternalForm, NS);

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** A slug made from a name: "Men’s iPhone Cases" becomes "mens-iphone-cases". */
const toSlug = (name: string) =>
  slugify(name, { decamelize: false, customReplacements: [['’', '']] });

/**
 * Form element for a product collection (`fx:product_collection`).
 *
 * Collections form a tree via `parent_id`. The `path` field is server-computed
 * and read-only. While the slug is empty, or still the one made from the name,
 * typing a name fills it in.
 *
 * @element foxy-admin-product-collection-form
 * @since 1.62.0
 */
export class AdminProductCollectionForm extends Base<Data> {
  static get properties(): PropertyDeclarations {
    return {
      ...super.properties,
      productCollections: { attribute: 'product-collections' },
      itemCategories: { attribute: 'item-categories' },
      __failedImage: { attribute: false },
    };
  }

  static get v8n(): NucleonV8N<Data> {
    return [
      ({ name }) => !!name || 'name:v8n_required',
      ({ name }) => !name || name.length <= 255 || 'name:v8n_too_long',
      ({ slug }) => !!slug || 'slug:v8n_required',
      ({ slug }) => !slug || slug.length <= 255 || 'slug:v8n_too_long',
      ({ slug }) => !slug || SLUG_PATTERN.test(slug) || 'slug:v8n_invalid',
      ({ image }) => !image || image.length <= 500 || 'image:v8n_too_long',
      ({ image }) => !image || isImageUrl(image) || 'image:v8n_invalid',
    ];
  }

  /** Link to the `fx:product_collections` collection used by the parent picker. */
  productCollections: string | null = null;

  /** Link to the store's `fx:item_categories`, used by the item category picker. */
  itemCategories: string | null = null;

  // The picker works in hrefs; the collection stores parent_id. A collection's
  // href is /product_collections/{id}, beside this one's own.
  private readonly __parentGetValue = () => {
    const id = this.form.parent_id;
    if (typeof id !== 'number') return undefined;
    const self = this.data?._links.self.href;
    if (self) return new URL(`../product_collections/${id}`, self).toString();
    const list = this.productCollections;
    return list ? itemHref(list, 'product_collections', id) : undefined;
  };

  // A collection can't sit under itself or under one of its own descendants.
  private readonly __extendParentFilter = (params: URLSearchParams) => {
    const data = this.data;
    if (!data) return;
    params.set('id:not', String(getResourceId(data._links.self.href)));
    params.set('path:not', `${data.path}/*`);
  };

  // Fills the slug from the name while it's empty or still the one made from the name.
  // A saved slug stays as it is: changing it changes this collection's path and its
  // children's.
  private readonly __nameSetValue = (name: string) => {
    const slug = this.form.slug ?? '';
    const follows = slug === toSlug(this.form.name ?? '') && slug !== this.data?.slug;
    this.edit(!slug || follows ? { name, slug: toSlug(name) } : { name });
  };

  // An image link that failed to load, so its preview stays out of the way.
  private __failedImage: string | null = null;

  private readonly __parentSetValue = (href: string) => {
    const id = href ? getResourceId(href) : null;
    this.edit({ parent_id: typeof id === 'number' ? id : null });
  };

  renderBody(): TemplateResult {
    const image = this.form.image;
    const showPreview = !!image && isImageUrl(image) && image !== this.__failedImage;

    return html`
      ${this.renderHeader()}
      ${showPreview
        ? html`
            <div class="rounded overflow-hidden bg-contrast-5">
              <img
                class="block w-full object-contain"
                style="max-height: 12rem"
                src=${image!}
                alt=""
                data-testid="image-preview"
                @error=${() => (this.__failedImage = image ?? null)}
              />
            </div>
          `
        : ''}

      <foxy-internal-summary-control infer="general">
        <foxy-internal-text-control
          layout="summary-item"
          infer="name"
          .setValue=${this.__nameSetValue}
        >
        </foxy-internal-text-control>
        <foxy-internal-text-control layout="summary-item" infer="slug" helper-text-as-tooltip>
        </foxy-internal-text-control>
        <foxy-internal-text-control
          layout="summary-item"
          infer="image"
          helper-text-as-tooltip
          .setValue=${(image: string) => this.edit({ image: image || null })}
        >
        </foxy-internal-text-control>
      </foxy-internal-summary-control>

      <foxy-internal-summary-control infer="organization">
        <foxy-internal-resource-picker-control
          layout="summary-item"
          first=${ifDefined(this.productCollections ?? undefined)}
          infer="parent"
          helper-text-as-tooltip
          property="parent_id"
          item="foxy-admin-product-collection-card"
          .itemProps=${{ '.indent': true }}
          .getValue=${this.__parentGetValue}
          .setValue=${this.__parentSetValue}
          .extendFilter=${this.__extendParentFilter}
        >
        </foxy-internal-resource-picker-control>
        <foxy-internal-resource-picker-control
          layout="summary-item"
          first=${ifDefined(this.itemCategories ?? undefined)}
          infer="item-category"
          helper-text-as-tooltip
          property="item_category_uri"
          item="foxy-item-category-card"
          .searchFields=${['name', 'code']}
          .setValue=${(href: string) => this.edit({ item_category_uri: href || null })}
        >
        </foxy-internal-resource-picker-control>
      </foxy-internal-summary-control>

      <foxy-internal-summary-control infer="display">
        <foxy-internal-number-control
          layout="summary-item"
          infer="sort-order"
          helper-text-as-tooltip
          step="1"
          property="sort_order"
        >
        </foxy-internal-number-control>
      </foxy-internal-summary-control>

      ${super.renderBody()}
    `;
  }
}
