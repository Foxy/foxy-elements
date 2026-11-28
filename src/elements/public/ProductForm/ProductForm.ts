import type { CSSResultArray, LitElement, PropertyDeclarations } from 'lit-element';
import type { TemplateResult } from 'lit-html';
import type { NucleonV8N } from '../NucleonElement/types';
import type { BooleanSelector, Resource } from '@foxy.io/sdk/core';
import type { Rels } from '@foxy.io/sdk/backend';
import type { ListedCollection } from '../ProductList/listing';
import type { DescriptionPreview } from './internal/InternalProductFormDescriptionPreviewControl/InternalProductFormDescriptionPreviewControl';
import type { FormDialog } from '../FormDialog/FormDialog';
import type {
  Data,
  ProductDefinition,
  ProductDefinitionImage,
  ProductModifier,
  PendingCombination,
  ProductOption,
  QueuedImage,
} from './types';
import type { Combination } from './catalog';

import { getResourceId } from '@foxy.io/sdk/core';
import {
  ImageTooLargeError,
  LIMITS,
  MAX_IMAGE_BYTES,
  combinationKey,
  defaultSkuPattern,
  isRemoval,
  mergeModifiers,
  skuForCombination,
  skuPatternError,
  validateModifiers,
  validateOptions,
} from './catalog';
import { TranslatableMixin } from '../../../mixins/translatable';
import { InternalForm } from '../../internal/InternalForm/InternalForm';
import { ifDefined } from 'lit-html/directives/if-defined';
import { html, svg } from 'lit-html';
import { css } from 'lit-element';
import {
  DEFAULT_LOW_STOCK_THRESHOLD,
  collectionTree,
  groupProducts,
  loadAll,
  loadAllProducts,
  stockSummary,
} from '../ProductList/listing';
import { dialogStyles, sectionStyles } from './internal/styles';

const NS = 'product-form';
const Base = TranslatableMixin(InternalForm, NS);

type SectionKey =
  | 'general'
  | 'inventory'
  | 'stock-rules'
  | 'variants'
  | 'modifiers'
  | 'storefront'
  | 'properties'
  | 'catalog';

/**
 * What a new product leaves for after its first save: rows by their path, sections by
 * their key. It keeps Type, Template, Name, SKU, Price, Description, Item category,
 * Collection and Hide from the catalog.
 */
const NEW_PRODUCT_HIDDEN = [
  'general:list-price',
  'general:weight',
  'general:brand',
  'images',
  'properties',
  'modifiers',
  'variants',
  'inventory',
];

/** Fields the API replaces as one when a product sets any of them. */
const PRICING_GROUP = ['price', 'list_price', 'prices', 'list_prices'];

/** Codes that identify the product in feeds and search. */
const IDENTIFIERS = ['brand', 'gtin', 'mpn'] as const;

/** The label each item category weight unit goes by. */
const WEIGHT_UNITS: Record<string, string> = { LBS: 'lb', KGS: 'kg' };

/**
 * Form element for creating or editing a Foxy Product (`fx:product`).
 *
 * A product that inherits (a variant from its parent, any other product from a
 * template) shows the inherited values as placeholders for its empty fields.
 *
 * An element in the `description-preview` slot is shown in a collapsible
 * Preview beside the description. While it is open, the form fires
 * `description-preview` events with the product as the storefront would show
 * it, unsaved edits included, and the layout chosen for its sections, for
 * that element to draw.
 *
 * @element foxy-product-form
 * @since 1.62.0
 */
export class ProductForm extends Base<Data> {
  static get properties(): PropertyDeclarations {
    return {
      ...super.properties,
      productCollections: { attribute: 'product-collections' },
      itemCategories: { attribute: 'item-categories' },
      defaultDomain: { attribute: 'default-domain' },
      storefrontElementsHref: { attribute: 'storefront-elements-href' },
      currencyCode: { attribute: 'currency-code' },
      getProductPageHref: { attribute: false },
      getThumbnailUrl: { attribute: false },
      lowStockThreshold: { type: Number, attribute: 'low-stock-threshold' },
      storefrontScript: { attribute: 'storefront-script' },
      inventoryHref: { attribute: 'inventory-href' },
      parentProduct: { attribute: false },
      generatedCount: { attribute: false },
      __deleteConfirmed: { attribute: false },
      __saveAttempted: { attribute: false },
      __confirming: { attribute: false },
      __variants: { attribute: false },
      __queuedImages: { attribute: false },
      __ticked: { attribute: false },
      __declined: { attribute: false },
      __marked: { attribute: false },
      skuPattern: { attribute: false },
      failedImageUploads: { attribute: false },
      failedCombinations: { attribute: false },
      failedDeletions: { attribute: false },
      __savingCombinations: { attribute: false },
    };
  }

  static get styles(): CSSResultArray {
    return [
      ...super.styles,
      dialogStyles,
      sectionStyles,
      css`
        .pd-invalid {
          background-color: var(--lumo-error-color-10pct);
        }

        /* The variant dialog has no box of its own, so the Variants section's spacing
           gives it no gap after the combinations. A stylesheet, since the dialog resets
           its own inline display on every update. */
        [data-testid='variant-dialog'] {
          display: contents;
        }

        /* A section the form leaves out for now. A stylesheet, since a control resets its own
           inline display on every update. */
        .pd-section-hidden {
          display: none;
        }

        /* Groups in a section as far apart as the sections are: the section's own grid puts
           1px between its rows, so each margin is 1px less. */
        .pd-section > :not([hidden]) ~ :not([hidden]) {
          margin-top: calc(var(--lumo-space-m) - 1px);
        }
      `,
    ];
  }

  static get v8n(): NucleonV8N<Data> {
    return [
      ({ sku }) => !!sku || 'sku:v8n_required',
      ({ sku }) => !sku || sku.length <= 255 || 'sku:v8n_too_long',
      // The API takes a product with no name of its own when it inherits one.
      ({ definition }, host: ProductForm) =>
        !!(definition as ProductDefinition | undefined)?.name ||
        !!host.__inherited?.name ||
        'name:v8n_required',
      ({ definition }) => {
        const price = (definition as ProductDefinition | undefined)?.price;
        if (price === undefined || price === null || price === '') return true;
        return Number(price) >= 0 || 'price:v8n_negative';
      },
      ({ definition }, host: ProductForm) => {
        const own = (definition as ProductDefinition | undefined)?.modifiers;
        const names = mergeModifiers(host.__inheritedModifiers, own ?? []).map(m => m.name);
        const options = (definition as ProductDefinition | undefined)?.options;
        return validateOptions(options, names).length === 0 || 'options:v8n_invalid';
      },
      (form, host: ProductForm) => {
        // Validation first runs while the element is still being constructed.
        const confirmed = (host.__deleteConfirmed ?? '').split(' ');
        const agreed = host.__variantsToDeleteBy(form).every(v => confirmed.includes(v.sku));
        return agreed || 'options:v8n_confirm_delete';
      },
      (form, host: ProductForm) =>
        host.__variantLimitLeftBy(form) >= 0 || 'combinations:v8n_too_many',
      // Checked against the edited options, so a pattern an added option outgrew stops the save too.
      (form, host: ProductForm) => {
        if (!host.__pendingBy(form).length) return true;
        const options = (form.definition as ProductDefinition | undefined)?.options ?? [];
        const error = skuPatternError(host.skuPattern || defaultSkuPattern(options), options);
        return !error || `combinations:${error}`;
      },
      (form, host: ProductForm) => {
        const def = form.definition as ProductDefinition | undefined;
        const optionNames = (
          host.__isVariantForm(form) ? host.__parentOptions : def?.options ?? []
        ).map(option => option.name);
        const errors = validateModifiers(def?.modifiers, host.__inheritedModifiers, optionNames);
        return errors.length === 0 || 'modifiers:v8n_invalid';
      },
      (form, host: ProductForm) => {
        if (!host.__isVariantForm(form)) return true;
        for (const option of host.__parentOptions) {
          const value = form.option_values?.[option.name]?.toLowerCase();
          if (!option.values.some(v => v.value.toLowerCase() === value)) {
            return `option-values:${option.name}:v8n_required`;
          }
        }
        return true;
      },
    ];
  }

  /** Link to the `fx:product_collections` collection for this store, used by the collection picker. */
  productCollections: string | null = null;

  /** Link to the store's `fx:item_categories`, used by the item category picker. */
  itemCategories: string | null = null;

  /** Host domain for stores without a custom domain, such as `foxycart.com`, for the add-to-cart link. */
  defaultDomain: string | null = null;

  /**
   * The product this one inherits from: its parent, or its template. Loaded
   * with the product; set it for a new variant, which has nothing to load yet.
   */
  parentProduct: Data | null = null;

  /** Returns the URL of a product's page for its `self` link, for the link to a variant's own page. */
  getProductPageHref: ((href: string) => string) | null = null;

  /**
   * Returns the URL of a small version of a product image, given the image's URL. Every
   * preview in the form uses it; without it, or when that URL doesn't load, the image itself
   * is shown, scaled down.
   */
  getThumbnailUrl: ((src: string) => string) | null = null;

  /** ISO 4217 code of the store's currency, for its prices. Unset, they're shown as plain numbers. */
  currencyCode: string | null = null;

  /** URL of the page that sets the store's look for the storefront elements. */
  storefrontElementsHref: string | null = null;

  /** URL of the `foxy-products.js` module the storefront snippets load. No snippets without it. */
  storefrontScript: string | null = null;

  /** URL of the page that lists stock for every product. */
  inventoryHref: string | null = null;

  /** The store's low-stock number, which a product without its own uses. */
  lowStockThreshold = DEFAULT_LOW_STOCK_THRESHOLD;

  /** How many variants the last generate created, until the product is loaded afresh. */
  generatedCount: number | null = null;

  /** The names of the queued files the save that created the product couldn't upload. */
  failedImageUploads: string[] = [];

  /** The combinations the last save couldn't make, such as `Midnight Navy, L`. They stay pending. */
  failedCombinations: string[] = [];

  /** The SKUs of the variants the last save couldn't delete. They stay marked. */
  failedDeletions: string[] = [];

  /**
   * The SKU pattern for the combinations made on save, such as `{parent}-{size}-{color}`.
   * Empty means the default for the edited options.
   */
  skuPattern = '';

  private __queuedImages: QueuedImage[] = [];

  /** The combinations the merchant ticked to make on save. */
  private __ticked: PendingCombination[] = [];

  /** The keys of re-made combinations the merchant unticked. */
  private __declined: string[] = [];

  /** The `self` links of the variants marked for deletion on save. */
  private __marked: string[] = [];

  /** Whether the save is deleting marked variants and making combinations. */
  private __savingCombinations = false;

  private __nextQueuedImageId = 0;

  private __confirming = false;

  /** Whether the form's only edit is the empty one that makes pending changes count as an edit. */
  private __pendingEdit = false;

  /** What had focus when each dialog opened. */
  private __openers = new Map<string, HTMLElement | null>();

  /** Whether a save was tried, after which the fields that stopped it stand out. */
  private __saveAttempted = false;

  private __store: Resource<Rels.Store> | null = null;

  /** The active variants of a product that has any, with the options they were loaded for. */
  private __variants: { options: ProductOption[]; list: Data[] } | null = null;

  /** Stops following changes to the variants made in their own dialogs. */
  private __untrackVariants: (() => void) | null = null;

  /** Whether this form is telling the variants list to reload, which it needn't hear itself. */
  private __sharingVariants = false;

  /** The SKUs the merchant agreed to delete, so a further removal asks again. */
  private __deleteConfirmed = '';

  /** The `inherit_from_id` the form last had, so only a change to it loads a template. */
  private __seenInheritFrom: number | null | undefined = undefined;

  private readonly __kindGetValue = () =>
    this.form.product_type === 'template' ? 'template' : 'standalone';

  // A template doesn't start from another template, so choosing one drops the one picked.
  private readonly __kindSetValue = (kind: string) => {
    if (kind === 'template') this.edit({ product_type: 'template', inherit_from_id: null });
    else this.edit({ product_type: 'standalone' });
  };

  // A product's href is /products/{id}, whether the list is /products or /stores/{id}/products.
  private readonly __templateGetValue = () => {
    const id = this.form.inherit_from_id;
    const products = this.__productsHref;
    if (!id || !products) return undefined;
    const url = new URL(products);
    url.search = '';
    url.pathname = `${url.pathname.replace(/(\/stores\/[^/]+)?\/products\/?$/, '')}/products/${id}`;
    return url.toString();
  };

  private readonly __templateSetValue = (href: string) => {
    const id = getResourceId(href);
    this.edit({ inherit_from_id: typeof id === 'number' ? id : null });
  };

  private readonly __templateExtendFilter = (params: URLSearchParams) => {
    params.set('product_type', 'template');
    const id = this.data && getResourceId(this.data._links.self.href);
    if (typeof id === 'number') params.set('id:not', String(id));
  };

  // The picker works in hrefs; the product stores collection_id. A collection's
  // href is /product_collections/{id} beside /products/{id} and /stores/{id}.
  private readonly __collectionGetValue = () => {
    const id = this.form.collection_id;
    if (!id) return undefined;
    const self = this.data?._links.self.href;
    if (self) return new URL(`../product_collections/${id}`, self).toString();
    if (!this.productCollections) return undefined;
    // The list is /product_collections or /stores/{id}/product_collections.
    const url = new URL(this.productCollections);
    url.search = '';
    const base = url.pathname.replace(/(\/stores\/[^/]+)?\/product_collections\/?$/, '');
    url.pathname = `${base}/product_collections/${id}`;
    return url.toString();
  };

  // By path, so that each collection follows its parent in the picker.
  private get __collectionsHref(): string | undefined {
    if (!this.productCollections) return undefined;
    try {
      const url = new URL(this.productCollections);
      url.searchParams.set('order', 'path asc');
      return url.toString();
    } catch {
      return this.productCollections;
    }
  }

  private readonly __collectionSetValue = (href: string) => {
    const id = getResourceId(href);
    this.edit({ collection_id: typeof id === 'number' ? id : null });
  };

  /** Each collection's name after its ancestors', by path, such as "Apparel › T-Shirts". */
  private __collectionTrails = new Map<string, string>();

  private readonly __collectionGetDisplayValueOptions = (collection: ListedCollection | null) => ({
    label: (collection && this.__collectionTrails.get(collection.path)) ?? collection?.name ?? '',
  });

  /** The store's item category names by code, for a category the product inherits. */
  private __categoryNames = new Map<string, string>();

  /** The weight unit of each of the store's item categories, by code. */
  private __categoryUnits = new Map<string, string>();

  private get __itemCategoriesHref(): string | undefined {
    if (this.itemCategories) return this.itemCategories;
    const store = this.data?._links['fx:store']?.href;
    return store ? `${store}/item_categories` : undefined;
  }

  // The picker works in hrefs; the product stores the category's code. The
  // value is the store's categories narrowed to that code, which loads the
  // category for its name.
  private readonly __categoryGetValue = () => {
    const code = this.form.definition?.category_code;
    const categories = this.__itemCategoriesHref;
    if (!code || !categories) return undefined;
    const url = new URL(categories);
    url.searchParams.set('code', code);
    url.searchParams.set('limit', '1');
    return url.toString();
  };

  private readonly __categorySetValue = async (href: string) => {
    let code = '';
    if (href) {
      try {
        code = (await this._fetch<Resource<Rels.ItemCategory>>(href)).code;
      } catch {
        return;
      }
    }
    const definition = { ...(this.form.definition as ProductDefinition | undefined) };
    if (code) definition.category_code = code;
    else delete definition.category_code;
    this.edit({ definition });
  };

  // A code that matches no category is shown as it is.
  private readonly __categoryGetDisplayValueOptions = (
    categories: Resource<Rels.ItemCategories> | null
  ) => ({
    label:
      categories?._embedded?.['fx:item_categories']?.[0]?.name ??
      this.form.definition?.category_code,
  });

  private readonly __handleOpenVariant = (
    evt: CustomEvent<{ href: string; opener: HTMLElement }>
  ) => {
    const dialog = this.__variantDialog;
    if (!dialog) return;
    dialog.header = 'header_update';
    dialog.href = evt.detail.href;
    void dialog.show(evt.detail.opener);
  };

  /** Opens the variant form to make a combination now, filled in as the save would make it. */
  private readonly __handleMakeVariant = async (
    evt: CustomEvent<{ values: Combination; opener: HTMLElement }>
  ) => {
    const dialog = this.__variantDialog;
    const product = this.data;
    if (!dialog || !product) return;
    dialog.header = 'header_create';
    dialog.href = '';
    await dialog.show(evt.detail.opener);
    const form = dialog.renderRoot.querySelector<ProductForm>('#form');
    form?.edit(this.__newVariant(product, evt.detail.values));
  };

  get hiddenSelector(): BooleanSelector {
    const alwaysMatch = [super.hiddenSelector.toString()];

    const type = this.data?.product_type;

    // A variant inherits from its parent, and a template from nothing.
    if (this.__isVariant || this.form.product_type === 'template') {
      alwaysMatch.unshift('general:template');
    }

    // The kind is chosen once, when the product is created; a variant is never a template.
    if (this.href || this.__isVariant) alwaysMatch.unshift('general:kind');

    // A template's stock is only where new products start, so nothing draws on it.
    if (type === 'template') alwaysMatch.unshift('stock-rules');

    // A stock rule's dialog says which one it is; its form needs no header or dates of its own.
    alwaysMatch.unshift('stock-rules:dialog:header', 'stock-rules:dialog:timestamps');

    // A template is never listed, so there's nothing to hide it from.
    if (this.form.product_type === 'template') alwaysMatch.unshift('general:hidden');
    if (type !== 'template') alwaysMatch.unshift('template-products');

    // These sub-collections need the saved product's links.
    if (!this.href) {
      alwaysMatch.unshift('tags', 'stock-rules', 'template-products');
    }

    // A new product starts with what it is and where it sits in the catalog; the rest
    // comes once it's saved. A new variant needs its options, images and stock, so it
    // keeps them.
    if (this.__isNewProduct) {
      alwaysMatch.unshift(...NEW_PRODUCT_HIDDEN);
    }

    return new (super.hiddenSelector.constructor as new (s: string) => BooleanSelector)(
      alwaysMatch.join(' ').trim()
    );
  }

  /**
   * Offers to drop everything the product changes from its parent or template, so it
   * follows it again everywhere at once.
   */
  renderHeaderActions(data: Data): TemplateResult | null {
    const reset = this.__resetDefinition;
    const parent = this.parentProduct;
    if (!reset || !parent || this.disabled || this.readonly) {
      return super.renderHeaderActions(data);
    }
    if (this.hiddenSelector.matches('header:reset', true)) return super.renderHeaderActions(data);

    return html`
      <foxy-internal-button
        theme="tertiary-inline"
        data-testid="reset-overrides"
        @click=${() => this.edit({ definition: reset })}
      >
        ${this.t(`header.reset_${parent.product_type === 'template' ? 'template' : 'parent'}`)}
      </foxy-internal-button>
      ${super.renderHeaderActions(data)}
    `;
  }

  /** Names the product as last saved: its name and SKU, either one alone, or just "Product". */
  get headerTitleOptions(): Record<string, unknown> {
    const options = super.headerTitleOptions;
    const data = this.data;
    if (!data) {
      // A new template is titled as one as soon as it's chosen.
      const isTemplate = this.form.product_type === 'template';
      return isTemplate ? { ...options, context: 'new_template' } : options;
    }
    const name = data.compiled_definition?.name || data.definition?.name || '';
    const sku = data.sku || '';
    const context = name && sku ? 'name_sku' : name ? 'name' : sku ? 'sku' : 'existing';
    return { ...options, name, sku, context };
  }

  /** The kind of product, then its stock when there's any to tell, such as "Standalone product · 12 in stock". */
  get headerSubtitleKey(): string {
    return this.__inventorySummary ? 'subtitle_with_stock' : this.__subtitleTypeKey;
  }

  get headerSubtitleOptions(): Record<string, unknown> {
    return {
      ...super.headerSubtitleOptions,
      type: this.t(`header.${this.__subtitleTypeKey}`),
      stock: this.__inventorySummary,
    };
  }

  private get __subtitleTypeKey(): string {
    return `subtitle_${this.data?.product_type ?? 'standalone'}`;
  }

  renderBody(): TemplateResult {
    const parent = this.parentProduct;
    const inherited = this.__inherited;
    const isTemplate = this.form.product_type === 'template';
    const isVariant = this.__isVariant;
    const ownOptions = this.form.definition?.options ?? [];
    const optionNames = (isVariant ? this.__parentOptions : ownOptions).map(option => option.name);
    const modifiers = mergeModifiers(
      this.__inheritedModifiers,
      this.form.definition?.modifiers ?? []
    );
    const modifierNames = modifiers.map(modifier => modifier.name);
    const categoryFrom = this.__inheritedCategory;
    const invalid = (prefix: string) =>
      this.__saveAttempted && this.errors.some(error => error.startsWith(prefix))
        ? 'pd-invalid'
        : '';

    return html`
      ${this.renderHeader()}
      ${this.__renderSection(
        'general',
        html`
          <!-- What the product is, and what it starts from: chosen first. -->
          ${this.hiddenSelector.matches('general:kind', true) &&
          this.hiddenSelector.matches('general:template', true)
            ? ''
            : html`
                <foxy-internal-summary-control
                  infer="general"
                  data-testid="kind"
                  .label=${''}
                  .helperText=${''}
                >
                  ${this.hiddenSelector.matches('general:kind', true)
                    ? ''
                    : html`<foxy-internal-select-control
                        layout="summary-item"
                        infer="kind"
                        helper-text-as-tooltip
                        .helperText=${this.t(
                          `general.kind.helper_text_${isTemplate ? 'template' : 'product'}`
                        )}
                        .options=${[
                          { value: 'standalone', label: 'option_product' },
                          { value: 'template', label: 'option_template' },
                        ]}
                        .getValue=${this.__kindGetValue}
                        .setValue=${this.__kindSetValue}
                      >
                      </foxy-internal-select-control>`}
                  <foxy-internal-resource-picker-control
                    layout="summary-item"
                    first=${ifDefined(this.__productsHref)}
                    infer="template"
                    helper-text-as-tooltip
                    item="foxy-product-card"
                    .getValue=${this.__templateGetValue}
                    .setValue=${this.__templateSetValue}
                    .extendFilter=${this.__templateExtendFilter}
                    .searchFields=${['sku']}
                    .getDisplayValueOptions=${(resource: Data | null) => {
                      const name = (resource?.compiled_definition as ProductDefinition | undefined)
                        ?.name;
                      return { label: name ? `${name} (${resource?.sku})` : resource?.sku ?? '' };
                    }}
                  >
                  </foxy-internal-resource-picker-control>
                </foxy-internal-summary-control>
              `}

          <foxy-internal-summary-control
            infer="general"
            data-testid="basics"
            .label=${''}
            .helperText=${''}
          >
            <foxy-internal-text-control
              layout="summary-item"
              infer="name"
              class=${invalid('name:')}
              property="definition.name"
              placeholder=${ifDefined(inherited?.name ?? undefined)}
            >
            </foxy-internal-text-control>

            <foxy-internal-text-control layout="summary-item" infer="sku" class=${invalid('sku:')}>
            </foxy-internal-text-control>

            <foxy-internal-number-control
              layout="summary-item"
              infer="price"
              class=${invalid('price:')}
              min="0"
              property="definition.price"
              placeholder=${ifDefined(inherited?.price?.toString() ?? undefined)}
              suffix=${ifDefined(this.currencyCode ?? undefined)}
              .helperText=${''}
              .setValue=${(value: number) => this.__setDefinitionNumber('price', value)}
            >
            </foxy-internal-number-control>

            <foxy-internal-number-control
              layout="summary-item"
              infer="list-price"
              helper-text-as-tooltip
              min="0"
              property="definition.list_price"
              placeholder=${ifDefined(this.__listPricePlaceholder)}
              suffix=${ifDefined(this.currencyCode ?? undefined)}
              .setValue=${(value: number) => this.__setDefinitionNumber('list_price', value)}
            >
            </foxy-internal-number-control>

            <foxy-internal-number-control
              layout="summary-item"
              infer="weight"
              min="0"
              placeholder=${ifDefined(inherited?.weight?.toString() ?? undefined)}
              suffix=${ifDefined(this.__weightUnit ?? undefined)}
              .getValue=${() => this.form.definition?.weight}
              .setValue=${(value: number) => this.__setDefinitionNumber('weight', value)}
            >
            </foxy-internal-number-control>
          </foxy-internal-summary-control>

          ${isVariant && this.__parentOptions.length
            ? html`
                <!-- Which combination of its parent's options this variant is: no title of its own. -->
                <foxy-internal-summary-control
                  infer="option-values"
                  data-testid="option-values"
                  .label=${''}
                  .helperText=${''}
                >
                  ${this.__parentOptions.map(
                    option => html`
                      <foxy-internal-select-control
                        layout="summary-item"
                        infer="option"
                        class=${invalid(`option-values:${option.name}:`)}
                        data-option=${option.name}
                        .label=${option.label || option.name}
                        .helperText=${''}
                        .v8nPrefix=${`option-values:${option.name}:`}
                        .options=${option.values.map(v => ({
                          rawLabel: v.label || v.value,
                          value: v.value,
                        }))}
                        .getValue=${() => this.__getOptionValue(option)}
                        .setValue=${(value: string) => this.__setOptionValue(option, value)}
                      >
                      </foxy-internal-select-control>
                    `
                  )}
                </foxy-internal-summary-control>
              `
            : ''}

          <foxy-internal-product-form-images-control infer="images">
          </foxy-internal-product-form-images-control>

          <div class="pd-description">
            <foxy-internal-summary-control
              infer=""
              data-testid="description"
              .label=${''}
              .helperText=${''}
            >
              <foxy-internal-text-area-control
                layout="summary-item"
                infer="description"
                property="definition.description"
                rows="6"
                placeholder=${ifDefined(inherited?.description ?? undefined)}
              >
              </foxy-internal-text-area-control>
            </foxy-internal-summary-control>
            ${this.querySelector(':scope > [slot="description-preview"]')
              ? html`
                  <foxy-internal-product-form-description-preview-control
                    infer="description-preview"
                    .product=${this.__previewProduct}
                  >
                  </foxy-internal-product-form-description-preview-control>
                `
              : ''}
          </div>
        `,
        false
      )}
      ${this.__renderSection(
        'properties',
        // The list draws its own title, as images do.
        html`
          <foxy-internal-product-form-properties-control infer="properties">
          </foxy-internal-product-form-properties-control>
        `,
        false
      )}
      ${this.__renderSection(
        'modifiers',
        html`
          <foxy-internal-product-form-modifiers-control
            infer="modifiers"
            .inherited=${this.__inheritedModifiers}
            .inheritedFrom=${parent?.product_type === 'template' ? 'template' : 'parent'}
            .optionNames=${optionNames}
          >
          </foxy-internal-product-form-modifiers-control>
        `,
        // The list draws its own title, as images do, so Reorder can sit on its line.
        false
      )}
      ${this.__cartHost &&
      this.data &&
      !isTemplate &&
      !this.hiddenSelector.matches('storefront', true)
        ? this.__renderSection(
            'storefront',
            html`
              <foxy-internal-product-form-storefront-control
                infer="storefront"
                host=${this.__cartHost}
                script=${ifDefined(this.storefrontScript ?? undefined)}
                look-href=${ifDefined(this.storefrontElementsHref ?? undefined)}
                .product=${this.data}
                .variants=${this.variants}
                .modifiers=${this.__savedModifiers}
              >
              </foxy-internal-product-form-storefront-control>
            `
          )
        : ''}

      <foxy-internal-async-list-control
        layout="details"
        infer="template-products"
        first=${ifDefined(this.__templateProductsHref)}
        item="foxy-product-card"
        wide
      >
      </foxy-internal-async-list-control>

      ${isVariant || isTemplate
        ? ''
        : this.__renderSection(
            'variants',
            // Combinations under the options. A variant opens in its own form, which saves on its own.
            html`
              <foxy-internal-product-form-options-control
                infer="options"
                .modifierNames=${modifierNames}
                .savedOptions=${this.__variants?.options ?? this.savedOptions}
                .variants=${this.variants}
              >
              </foxy-internal-product-form-options-control>

              ${this.form.definition?.options?.length
                ? html`
                    <foxy-internal-product-form-combinations-control
                      infer="combinations"
                      @combinations-open-variant=${this.__handleOpenVariant}
                      @combinations-make-variant=${this.__handleMakeVariant}
                    >
                    </foxy-internal-product-form-combinations-control>
                  `
                : ''}
              ${this.form.definition?.options?.length
                ? html`
                    <foxy-form-dialog
                      infer="variant-dialog"
                      data-testid="variant-dialog"
                      form="foxy-product-form"
                      parent=${ifDefined(this.data?._links['fx:product_variants']?.href)}
                      wide
                      .props=${{
                        // A variant's form reads this form's own text.
                        'ns': NS,
                        '.parentProduct': this.data,
                        '.itemCategories': this.itemCategories,
                        '.currencyCode': this.currencyCode,
                      }}
                    >
                    </foxy-form-dialog>
                  `
                : ''}
            `
          )}
      ${this.__renderSection(
        'catalog',
        html`
          <!-- Who makes it, and how it's organized and listed. -->
          <foxy-internal-summary-control
            infer="general"
            data-testid="organization"
            .label=${''}
            .helperText=${''}
          >
            ${this.__renderIdentifier('brand', inherited)}
            <foxy-internal-resource-picker-control
              layout="summary-item"
              first=${ifDefined(this.__itemCategoriesHref)}
              infer="category"
              helper-text-as-tooltip
              item="foxy-item-category-card"
              placeholder=${ifDefined(
                categoryFrom
                  ? this.t(`general.category.from_${categoryFrom.from}`, {
                      category: this.__categoryNames.get(categoryFrom.code) ?? categoryFrom.code,
                    })
                  : undefined
              )}
              .searchFields=${['name', 'code']}
              .getValue=${this.__categoryGetValue}
              .setValue=${this.__categorySetValue}
              .getDisplayValueOptions=${this.__categoryGetDisplayValueOptions}
            >
            </foxy-internal-resource-picker-control>

            <foxy-internal-resource-picker-control
              layout="summary-item"
              first=${ifDefined(this.__collectionsHref)}
              infer="collection"
              helper-text-as-tooltip
              property="collection_id"
              .getValue=${this.__collectionGetValue}
              .setValue=${this.__collectionSetValue}
              .getDisplayValueOptions=${this.__collectionGetDisplayValueOptions}
              .searchFields=${['name', 'path']}
              item="foxy-product-collection-card"
            >
            </foxy-internal-resource-picker-control>

            ${this.hiddenSelector.matches('general:hidden', true)
              ? ''
              : html`
                  <foxy-internal-switch-control infer="hidden" helper-text-as-tooltip>
                  </foxy-internal-switch-control>
                `}
          </foxy-internal-summary-control>

          ${this.hiddenSelector.matches('tags', true)
            ? ''
            : html`
                <foxy-internal-async-list-control
                  layout="details"
                  infer="tags"
                  create-icon
                  first=${ifDefined(this.data?._links['fx:product_tags']?.href)}
                  item="foxy-product-tag-card"
                  form="foxy-product-tag-form"
                  alert
                >
                </foxy-internal-async-list-control>
              `}
        `,
        !this.__isNewProduct
      )}
      ${this.__renderSection(
        'inventory',
        html`
          <!-- The codes that identify the item, as stock tools match it by them. -->
          <foxy-internal-summary-control
            infer="general"
            data-testid="identifiers"
            .label=${''}
            .helperText=${''}
          >
            ${this.__renderIdentifier('gtin', inherited)}
            ${this.__renderIdentifier('mpn', inherited)}
          </foxy-internal-summary-control>

          <!-- Tracking and the count; the low-stock alert, with the count it goes off at, in a group of its own. -->
          <foxy-internal-summary-control
            infer="stock"
            data-testid="stock"
            .label=${''}
            .helperText=${''}
          >
            <foxy-internal-switch-control
              infer="track-stock"
              .getValue=${() => this.__tracksStock}
              .setValue=${(on: boolean) =>
                // Back on, the saved count if there is one.
                this.edit({ stock_level: on ? this.data?.stock_level ?? 0 : null })}
            >
            </foxy-internal-switch-control>
            ${this.__tracksStock ? this.__renderStockLevel(isTemplate) : ''}
          </foxy-internal-summary-control>
          ${this.__tracksStock
            ? html`
                <foxy-internal-summary-control
                  infer="stock"
                  data-testid="low-stock-alert"
                  .label=${''}
                  .helperText=${''}
                >
                  ${this.__renderLowStockAlert(inherited)}
                </foxy-internal-summary-control>
              `
            : ''}
          ${this.inventoryHref
            ? html`<a class="text-s text-primary font-medium" href=${this.inventoryHref}>
                ${this.t('sections.inventory.open_inventory')}
              </a>`
            : ''}
        `
      )}
      ${this.hiddenSelector.matches('stock-rules', true)
        ? ''
        : this.__renderSection(
            'stock-rules',
            // The list draws its own title, count and Add button, collapsed until opened.
            html`
              <foxy-internal-async-list-control
                layout="details"
                infer="stock-rules"
                create-icon
                first=${ifDefined(this.data?._links['fx:product_stock_rules']?.href)}
                item="foxy-product-stock-rule-card"
                form="foxy-product-stock-rule-form"
                .formProps=${{ products: this.__productsHref }}
                alert
              >
              </foxy-internal-async-list-control>
            `,
            false
          )}
      ${this.__isNewProduct
        ? html`
            <!-- What waits for the first save, so the short form doesn't look like all there is.
                 An info notice, as the template config form's. -->
            <div
              role="note"
              class="flex items-start rounded bg-primary-10 text-body leading-s"
              style="gap: calc(0.625em + (var(--lumo-border-radius) / 4) - 1px); padding: calc(0.625em + (var(--lumo-border-radius) / 4) - 1px)"
              data-testid="new-product-note"
            >
              ${svg`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" class="flex-shrink-0 text-primary" style="width: 1.25em; height: calc(1em * var(--lumo-line-height-s))"><path fill-rule="evenodd" d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-7-4a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM9 9a.75.75 0 0 0 0 1.5h.253a.25.25 0 0 1 .244.304l-.459 2.066A1.75 1.75 0 0 0 10.747 15H11a.75.75 0 0 0 0-1.5h-.253a.25.25 0 0 1-.244-.304l.459-2.066A1.75 1.75 0 0 0 9.253 9H9Z" clip-rule="evenodd" /></svg>`}
              <p>${this.t(isTemplate ? 'new_template_note' : 'new_product_note')}</p>
            </div>
          `
        : ''}
      ${super.renderBody()} ${this.__renderDeleteConfirmation()}
    `;
  }

  /** The active variants of this product. */
  get variants(): Data[] {
    return this.__variants?.list ?? [];
  }

  /** The options as last saved, which the variants were made from. */
  get savedOptions(): ProductOption[] {
    return this.data?.compiled_definition?.options ?? this.data?.definition?.options ?? [];
  }

  /** The variants a save will delete: those using an option or a value the edited options no longer have. */
  get variantsToDelete(): Data[] {
    return this.__variantsToDeleteBy(this.form);
  }

  /** Whether the product has changes that aren't saved, queued images, ticked combinations and marked variants included. */
  get hasChanges(): boolean {
    return (
      // The form's first update is sent while it is still being constructed.
      (this.__queuedImages ?? []).length > 0 ||
      (this.__ticked ?? []).length > 0 ||
      (this.__marked ?? []).length > 0 ||
      this.in({ idle: { snapshot: 'dirty' } }) ||
      this.in({ idle: { template: 'dirty' } })
    );
  }

  updated(changes: Map<keyof this, unknown>): void {
    super.updated(changes);
    // A save leaves what it couldn't do pending on a clean form, and the pattern is checked with them.
    const pending = this.__ticked.length > 0 || this.__marked.length > 0;
    if ((pending && this.in({ idle: { snapshot: 'clean' } })) || changes.has('skuPattern')) {
      this.__syncPendingEdit();
    }
    this.__showOrLeave('delete-confirmation');
    this.__keepFromAutofill();
    this.__syncTemplate();
  }

  /**
   * Keeps `parentProduct` the template picked, so its values show as placeholders as
   * soon as it's chosen: picked, changed, cleared or undone, before a save. Only a
   * change to `inherit_from_id` does this, so a `parentProduct` set from outside stays,
   * and a variant's parent is left alone.
   */
  private __syncTemplate() {
    const id = this.form.inherit_from_id ?? null;
    if (id === this.__seenInheritFrom) return;
    const first = this.__seenInheritFrom === undefined;
    this.__seenInheritFrom = id;
    if (first || this.__isVariant) return;

    const href = this.parentProduct?._links?.self?.href;
    if (id === (href ? getResourceId(href) : null)) return;
    if (id === null) {
      this.parentProduct = null;
      return;
    }

    const templateHref = this.__templateGetValue();
    if (!templateHref) return;
    this._fetch<Data>(templateHref)
      .then(template => {
        // Another may have been picked while this one loaded.
        if ((this.form.inherit_from_id ?? null) === id) this.parentProduct = template;
      })
      .catch(() => void 0);
  }

  /**
   * Product fields aren't logins or addresses: password managers are asked
   * to leave them alone, as browsers are.
   */
  private __keepFromAutofill() {
    const controls = this.renderRoot.querySelectorAll<LitElement>(
      'foxy-internal-text-control, foxy-internal-number-control, foxy-internal-text-area-control, foxy-internal-product-form-description-control'
    );
    type Field = HTMLElement & { autocomplete?: string; inputElement?: HTMLInputElement };
    type Input = HTMLInputElement | HTMLTextAreaElement;
    const ignore = (input: Input) =>
      Object.assign(input.dataset, {
        '1pIgnore': '',
        'lpignore': 'true',
        'bwignore': '',
        'formType': 'other',
      });

    for (const control of controls) {
      control.updateComplete.then(() => {
        const fields = control.renderRoot.querySelectorAll<Field>(
          'vaadin-text-field, vaadin-number-field, vaadin-text-area'
        );
        for (const field of fields) {
          const input = field.inputElement;
          if (!input || input.dataset.formType === 'other') continue;
          // The field copies its own autocomplete onto the input.
          field.autocomplete = 'off';
          ignore(input);
        }

        // A summary row draws a plain input or textarea of its own.
        for (const input of control.renderRoot.querySelectorAll<Input>('input, textarea')) {
          if (input.dataset.formType === 'other') continue;
          input.autocomplete = 'off';
          ignore(input);
        }
      });
    }
  }

  /**
   * A dialog is in the page only while it is open. Shown as a modal, the
   * browser moves focus into it, keeps it there and closes it on Escape; what
   * had focus before gets it back when the dialog is gone.
   */
  private __showOrLeave(testid: string) {
    const dialog = this.renderRoot.querySelector<HTMLDialogElement>(
      `dialog[data-testid="${testid}"]`
    );

    if (dialog && !dialog.open) {
      let opener = document.activeElement;
      while (opener?.shadowRoot?.activeElement) opener = opener.shadowRoot.activeElement;
      this.__openers.set(testid, opener instanceof HTMLElement ? opener : null);
      dialog.showModal();
    } else if (!dialog && this.__openers.has(testid)) {
      const opener = this.__openers.get(testid);
      this.__openers.delete(testid);
      if (opener?.isConnected) opener.focus();
    }
  }

  /** The combinations a save will make: the ticked ones, and those re-made from variants a change to the options deletes. */
  get pendingCombinations(): readonly PendingCombination[] {
    return this.__pendingBy(this.form);
  }

  /** Whether the save is deleting marked variants and making combinations. */
  get combinationsSaving(): boolean {
    return this.__savingCombinations;
  }

  get href(): string {
    return super.href;
  }

  set href(value: string) {
    // Pending changes belong to the product they were made on.
    if (value !== super.href) this.__clearPending();
    super.href = value;
  }

  get data(): Data | null {
    return super.data;
  }

  set data(value: Data | null) {
    // Pending changes belong to the product they were made on, and so do the variants they use.
    const before = super.data?._links?.self?.href ?? null;
    const changed = (value?._links?.self?.href ?? null) !== before;
    if (changed) {
      this.__clearPending();
      this.__variants = null;
    }
    super.data = value;
    if (changed && before && value) void this.__reloadVariants();
  }

  /** The `self` links of the variants a save will delete because the merchant marked them. */
  get variantsMarkedForDeletion(): readonly string[] {
    return this.__marked ?? [];
  }

  /** How many more variants the product can have after the save, which is the limit less those that stay and those to make. */
  get variantLimitLeft(): number {
    return this.__variantLimitLeftBy(this.form);
  }

  // Validation runs inside the state machine, so these read only the form they're given and fields.
  private __pendingBy(form: Partial<Data>): PendingCombination[] {
    const declined = this.__declined ?? [];
    const ticked = this.__ticked ?? [];
    const tickedKeys = new Set(ticked.map(p => combinationKey(p.values)));
    const remade = this.__remadeBy(form).filter(({ values }) => {
      const key = combinationKey(values);
      return !declined.includes(key) && !tickedKeys.has(key);
    });
    return [...remade, ...ticked];
  }

  private __variantLimitLeftBy(form: Partial<Data>): number {
    const staying = this.variants.length - this.__variantsToDeleteBy(form).length;
    return LIMITS.variants - staying - this.__pendingBy(form).length;
  }

  /** Tells listeners the pending changes changed, and checks the form again. */
  private __pendingChanged() {
    this.__syncPendingEdit();
    this.dispatchEvent(new CustomEvent('update'));
  }

  /**
   * Makes pending changes an edit, which is what checks them and offers Save and Undo, and takes
   * that empty edit back once nothing is pending.
   */
  private __syncPendingEdit() {
    const pending = this.__ticked.length > 0 || this.__marked.length > 0;
    if (!pending && this.__pendingEdit && this.in({ idle: { snapshot: 'dirty' } })) {
      this.__pendingEdit = false;
      super.undo();
    } else if (this.hasChanges) {
      if (this.in({ idle: { snapshot: 'clean' } })) this.__pendingEdit = true;
      this.edit({});
    }
  }

  private __clearPending() {
    this.__pendingEdit = false;
    this.__ticked = [];
    this.__declined = [];
    this.__marked = [];
    this.skuPattern = '';
    this.failedCombinations = [];
    this.failedDeletions = [];
  }

  /** Makes a combination on save. Does nothing for one that has a variant, or past the limit. */
  tickCombination(values: Combination): void {
    this.tickCombinations([values]);
  }

  /** Makes each combination on save, all or none: none if they'd take the product past the limit. */
  tickCombinations(list: Combination[]): void {
    const options = this.form.definition?.options ?? [];
    const sold = new Set(this.variants.map(v => combinationKey(v.option_values ?? {})));
    const pending = new Set(this.pendingCombinations.map(p => combinationKey(p.values)));
    const wanted = new Map<string, Combination>();

    for (const values of list) {
      const declared = this.__declared(options, values);
      const key = declared && combinationKey(declared);
      if (declared && key && !sold.has(key) && !pending.has(key)) wanted.set(key, declared);
    }

    if (wanted.size === 0 || wanted.size > this.variantLimitLeft) return;

    const back = this.__declined.filter(key => wanted.has(key));
    this.__declined = this.__declined.filter(key => !back.includes(key));
    this.__ticked = [
      ...this.__ticked,
      ...[...wanted].filter(([key]) => !back.includes(key)).map(([, values]) => ({ values })),
    ];
    this.__pendingChanged();
  }

  /** Stops making a combination on save. */
  untickCombination(values: Combination): void {
    const key = combinationKey(values);
    const remade = this.__remadeBy(this.form).some(p => combinationKey(p.values) === key);
    this.__ticked = this.__ticked.filter(p => combinationKey(p.values) !== key);
    if (remade && !this.__declined.includes(key)) this.__declined = [...this.__declined, key];
    this.__pendingChanged();
  }

  /** Deletes a variant on save. */
  markVariantForDeletion(href: string): void {
    const exists = this.variants.some(v => v._links.self.href === href);
    if (!exists || this.__marked.includes(href)) return;
    this.__marked = [...this.__marked, href];
    this.__pendingChanged();
  }

  /** Keeps a variant marked for deletion. */
  unmarkVariantForDeletion(href: string): void {
    this.__marked = this.__marked.filter(marked => marked !== href);
    this.__pendingChanged();
  }

  /** Applies an edit, then drops what it leaves pointing at values that are gone. */
  edit(changes: Partial<Data>): void {
    if (Object.keys(changes).length) this.__pendingEdit = false;
    super.edit(changes);
    this.__reconcile();
  }

  /** Drops ticks, declined re-makes and marks whose combination or variant no longer exists. */
  private __reconcile() {
    // The form's first edit comes while it is still being constructed.
    if (!this.__ticked) return;

    const options = this.form.definition?.options ?? [];
    const remade = new Set(this.__remadeBy(this.form).map(p => combinationKey(p.values)));
    const lost = new Set(this.__lostBy(this.form));

    this.__ticked = this.__ticked.flatMap(tick => {
      const values = this.__declared(options, tick.values);
      return values ? [{ ...tick, values }] : [];
    });
    this.__declined = this.__declined.filter(key => remade.has(key));
    this.__marked = this.__marked.filter(href =>
      this.variants.some(v => v._links.self.href === href && !lost.has(v))
    );
  }

  /** The combination with each value as the options declare it, or `null` if one isn't theirs. */
  private __declared(options: ProductOption[], values: Combination): Combination | null {
    if (!options.length || Object.keys(values).some(name => !options.some(o => o.name === name))) {
      return null;
    }

    const declared: Combination = {};
    for (const option of options) {
      const wanted = values[option.name]?.toLowerCase();
      const found = option.values.find(v => v.value.toLowerCase() === wanted);
      if (!found) return null;
      declared[option.name] = found.value;
    }

    return declared;
  }

  /**
   * The combinations to make again because of how the options were edited: for each variant,
   * one per value of an option added to the saved ones, and one under the new value of a value
   * renamed at the same position. Each carries the fields its variant sets.
   */
  private __remadeBy(form: Partial<Data>, sources?: Map<Data, string[]>): PendingCombination[] {
    const saved = this.__variants?.options ?? [];
    const list = this.__variants?.list ?? [];
    const edited = form.definition?.options ?? [];
    // An option taken away deletes every variant, and none is re-made.
    if (!list.length || saved.some(s => !edited.some(e => e.name === s.name))) return [];

    const remade = new Map<string, PendingCombination>();
    const added = edited.some(e => !saved.some(s => s.name === e.name));
    const marked = this.__marked ?? [];

    for (const variant of list) {
      // A variant marked for deletion goes, and isn't made again.
      if (marked.includes(variant._links.self.href)) continue;

      let combinations: Combination[] = [{}];
      let changed = added;
      let gone = false;

      for (const option of edited) {
        const was = saved.find(s => s.name === option.name);
        if (!was) {
          combinations = combinations.flatMap(c =>
            option.values.map(v => ({ ...c, [option.name]: v.value }))
          );
          continue;
        }

        const old = variant.option_values?.[option.name]?.toLowerCase();
        let value = option.values.find(v => v.value.toLowerCase() === old);

        if (!value) {
          // Another value in the old one's place, which the option didn't have, is a rename.
          const renamed = option.values[was.values.findIndex(v => v.value.toLowerCase() === old)];
          const isNew = !was.values.some(
            v => v.value.toLowerCase() === renamed?.value.toLowerCase()
          );
          if (renamed && isNew) [value, changed] = [renamed, true];
        }

        if (!value) {
          gone = true;
          break;
        }

        combinations = combinations.map(c => ({ ...c, [option.name]: value!.value }));
      }

      if (gone || !changed) continue;

      const carry: Record<string, unknown> = {};
      for (const key of ['price', 'weight', 'name', 'description', 'images'] as const) {
        const own = variant.definition?.[key];
        const empty =
          own === undefined || own === null || own === '' || (Array.isArray(own) && !own.length);
        if (!empty) carry[key] = own;
      }
      if (variant.hidden) carry.hidden = true;

      for (const values of combinations) {
        const key = combinationKey(values);
        sources?.set(variant, [...(sources.get(variant) ?? []), key]);
        if (remade.has(key)) continue;
        remade.set(key, {
          values,
          ...(Object.keys(carry).length ? { carry: carry as PendingCombination['carry'] } : {}),
          remade: true,
        });
      }
    }

    return [...remade.values()];
  }

  /** The variants that use an option or a value the edited options no longer have. */
  private __lostBy(form: Partial<Data>): Data[] {
    const saved = this.__variants?.options ?? [];
    const edited = form.definition?.options ?? [];
    if (!this.__variants?.list.length || !saved.length) return [];

    return this.__variants.list.filter(variant =>
      saved.some(option => {
        const value = variant.option_values?.[option.name]?.toLowerCase();
        if (value === undefined) return false;
        const kept = edited.find(o => o.name === option.name);
        return !kept?.values.some(v => v.value.toLowerCase() === value);
      })
    );
  }

  /** Files picked for a product that isn't created yet, in the order picked. */
  get queuedImages(): readonly QueuedImage[] {
    return this.__queuedImages;
  }

  /**
   * Keeps files for a product that isn't created yet, and uploads them once a
   * save creates it. Returns the files over the size limit, which it doesn't keep.
   */
  queueImages(files: File[]): File[] {
    const tooLarge = files.filter(file => file.size > MAX_IMAGE_BYTES);
    const queued = files
      .filter(file => !tooLarge.includes(file))
      .map(file => ({
        id: this.__nextQueuedImageId++,
        file,
        preview: URL.createObjectURL(file),
      }));
    this.failedImageUploads = [];
    this.__queuedImages = [...this.__queuedImages, ...queued];
    this.dispatchEvent(new CustomEvent('update'));
    return tooLarge;
  }

  /** Drops a queued file. */
  unqueueImage(id: number): void {
    const image = this.__queuedImages.find(queued => queued.id === id);
    if (image) URL.revokeObjectURL(image.preview);
    this.__queuedImages = this.__queuedImages.filter(queued => queued.id !== id);
    this.dispatchEvent(new CustomEvent('update'));
  }

  /** Drops the unsaved changes, queued files, ticked combinations, marked variants and the SKU pattern included. */
  undo(): void {
    for (const image of this.__queuedImages ?? []) URL.revokeObjectURL(image.preview);
    this.__queuedImages = [];
    this.__clearPending();
    this.failedImageUploads = [];
    super.undo();
  }

  /** Drops every unsaved change. */
  discard(): void {
    this.__deleteConfirmed = '';
    this.undo();
    this.dispatchEvent(new CustomEvent('update'));
  }

  /**
   * Saves the product. When that would delete variants, asks first, and saves once the merchant
   * agrees. With only combinations to make or variants to delete left, saves just those.
   */
  submit(reportValidity = true): void {
    this.__saveAttempted = true;
    if (this.__savingCombinations) return;
    // The SKU pattern isn't an edit, so it's checked again here.
    this.__syncPendingEdit();

    // Past the limit, validation refuses the save, so there's nothing to ask about yet.
    if (this.variantLimitLeft < 0) return super.submit(reportValidity);

    const skus = this.variantsToDelete.map(variant => variant.sku).join(' ');
    if (skus && this.__deleteConfirmed !== skus) {
      this.__confirming = true;
      return;
    }

    super.submit(reportValidity);
  }

  private async __reloadVariants() {
    if (!this.data) return;
    this.__variants = await this.__loadVariants(this.data);
    // A variant marked for deletion may be gone already, deleted elsewhere, and a
    // combination to make may have been made already, in the variant form.
    const marked = this.__marked.filter(href =>
      this.variants.some(v => v._links.self.href === href)
    );
    const made = new Set(this.variants.map(v => combinationKey(v.option_values ?? {})));
    const ticked = this.__ticked.filter(tick => !made.has(combinationKey(tick.values)));
    if (marked.length === this.__marked.length && ticked.length === this.__ticked.length) return;
    this.__marked = marked;
    this.__ticked = ticked;
    this.__pendingChanged();
  }

  connectedCallback(): void {
    super.connectedCallback();
    // A variant changed, added or deleted in its own dialog changes what the
    // options here can remove, and what's still missing.
    this.__untrackVariants = ProductForm.Rumour(this.group).track(update => {
      const href = this.data?._links['fx:product_variants']?.href;
      if (!href || !this.__variants || this.__sharingVariants) return;
      const page = {
        _links: { self: { href } },
        _embedded: { 'fx:products': this.__variants.list },
      };
      try {
        if (update(page) !== page) this.__reloadVariants();
      } catch {
        this.__reloadVariants();
      }
    });
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.__untrackVariants?.();
    this.__untrackVariants = null;
  }

  /** Tells the variants list to load them again, after this form changed them. */
  private __shareVariantsChanged(product = this.data) {
    const href = product?._links['fx:product_variants']?.href;
    if (!href) return;
    this.__sharingVariants = true;
    try {
      const source = 'https://nucleon.element/void';
      ProductForm.Rumour(this.group).share({ source, data: null, related: [href] });
    } finally {
      this.__sharingVariants = false;
    }
  }

  /** A "?" after a field's label, which says what `key` translates to. */
  /**
   * The weight unit of the product's item category, such as "lb", shown after the weight:
   * the store's default category's without one of its own; unknown, null.
   */
  private get __weightUnit(): string | null {
    const code = this.form.definition?.category_code || this.__inheritedCategory?.code || 'DEFAULT';
    return WEIGHT_UNITS[this.__categoryUnits.get(code) ?? ''] ?? null;
  }

  // An emptied field is left out, so the product inherits it again.
  /** A brand or code row, its inherited value as the placeholder. */
  private __renderIdentifier(
    key: (typeof IDENTIFIERS)[number],
    inherited: ProductDefinition | undefined
  ) {
    return html`
      <foxy-internal-text-control
        layout="summary-item"
        infer=${key}
        helper-text-as-tooltip
        placeholder=${ifDefined(inherited?.[key] || undefined)}
        .getValue=${() => this.form.definition?.[key] ?? ''}
        .setValue=${(value: string) => this.__setDefinitionText(key, value)}
      >
      </foxy-internal-text-control>
    `;
  }

  private __setDefinitionText(key: (typeof IDENTIFIERS)[number], value: string) {
    const definition = { ...(this.form.definition as ProductDefinition | undefined) };
    const text = value.trim();
    if (text) definition[key] = text;
    else delete definition[key];
    this.edit({ definition });
  }

  private __setDefinitionNumber(
    key: 'price' | 'list_price' | 'weight' | 'low_stock_threshold',
    value: number
  ) {
    const definition = { ...(this.form.definition as ProductDefinition | undefined) };
    if (Number.isFinite(value)) definition[key] = value;
    else delete definition[key];
    this.edit({ definition });
  }

  /** Whether the product tracks its stock: it has a count, 0 included. */
  private get __tracksStock(): boolean {
    const level = this.form.stock_level;
    return level !== null && level !== undefined;
  }

  /** The stock count, shown while stock is tracked. */
  private __renderStockLevel(isTemplate: boolean) {
    return html`
      <foxy-internal-number-control
        layout="summary-item"
        infer=${isTemplate ? 'stock-level-template' : 'stock-level'}
        step="1"
        .getValue=${() => this.form.stock_level ?? undefined}
        .setValue=${(value: number | null | undefined) =>
          // Emptied, it counts none rather than switching tracking off under the cursor.
          this.edit({ stock_level: typeof value === 'number' && !isNaN(value) ? value : 0 })}
      >
      </foxy-internal-number-control>
    `;
  }

  /**
   * The low-stock alert's rows, in a group under the stock count: a switch, and the count it
   * goes off at while on. Off is a threshold of 0, which the API takes as never
   * low; on, a blank count uses the one inherited or the store's.
   */
  private __renderLowStockAlert(inherited: ProductDefinition | undefined) {
    const threshold = this.form.definition?.low_stock_threshold;
    const on = threshold !== 0;

    return html`
      <foxy-internal-switch-control
        infer="low-stock-alert"
        .getValue=${() => on}
        .setValue=${(value: boolean) => {
          // Back on, the saved count if it had one, else the inherited or the store's.
          const saved = (this.data?.definition as ProductDefinition | undefined)
            ?.low_stock_threshold;
          const back = typeof saved === 'number' && saved > 0 ? saved : NaN;
          this.__setDefinitionNumber('low_stock_threshold', value ? back : 0);
        }}
      >
      </foxy-internal-switch-control>
      ${on
        ? html`
            <foxy-internal-number-control
              layout="summary-item"
              infer="low-stock-threshold"
              step="1"
              min="1"
              placeholder=${String(inherited?.low_stock_threshold ?? this.lowStockThreshold)}
              .getValue=${() => this.form.definition?.low_stock_threshold ?? undefined}
              .setValue=${(value: number) =>
                this.__setDefinitionNumber('low_stock_threshold', value)}
            >
            </foxy-internal-number-control>
          `
        : ''}
    `;
  }

  /** The general section goes without a title: it is the product itself. */
  private __renderSection(
    key: SectionKey,
    body: TemplateResult,
    titled = true,
    described = titled
  ) {
    return html`
      <foxy-internal-summary-control
        infer=""
        layout="section"
        class="pd-section ${this.hiddenSelector.matches(key, true) ? 'pd-section-hidden' : ''}"
        data-testid="section-${key}"
        label=${titled ? this.t(`sections.${key}.title`) : ''}
        helper-text=${described ? this.t(`sections.${key}.description`) : ''}
      >
        ${body}
      </foxy-internal-summary-control>
    `;
  }

  /** The stock to tell in the subtitle, such as "12 in stock · 1 low"; untracked, nothing. */
  private get __inventorySummary(): string {
    const data = this.data;
    // A template is never sold, so its stock isn't told.
    if (this.form.product_type === 'template') return '';
    if (!data || data.product_type === 'variant') {
      const level = this.form.stock_level;
      if (level === null || level === undefined) return '';
      return this.t('sections.inventory.in_stock', { count: level });
    }

    const group = groupProducts([data, ...this.variants])[0];
    const stock = group && stockSummary(group, this.lowStockThreshold);
    if (!stock || stock.state === 'untracked') return '';
    return [
      this.t('sections.inventory.in_stock', { count: stock.units }),
      stock.out ? this.t('sections.inventory.out', { count: stock.out }) : '',
      stock.low ? this.t('sections.inventory.low', { count: stock.low }) : '',
    ]
      .filter(Boolean)
      .join(' • ');
  }

  private get __savedModifiers(): ProductModifier[] {
    const data = this.data;
    if (!data) return [];
    return (data.compiled_definition?.modifiers?.filter(m => !isRemoval(m)) ??
      mergeModifiers(
        this.__inheritedModifiers,
        data.definition?.modifiers ?? []
      )) as ProductModifier[];
  }

  private __renderDeleteConfirmation(): TemplateResult | string {
    if (!this.__confirming) return '';
    const all = this.variantsToDelete;
    const count = all.length;
    const sources = new Map<Data, string[]>();
    this.__remadeBy(this.form, sources);
    const pending = this.pendingCombinations;
    const pendingKeys = new Set(pending.map(p => combinationKey(p.values)));
    // A variant is re-made when a combination that replaces it is still going to be made.
    const remadeFrom = all.filter(v => sources.get(v)?.some(key => pendingKeys.has(key)));
    const deleting = all.filter(v => !remadeFrom.includes(v));
    const remadeTo = pending.filter(p => p.remade).length;
    const cancel = () => (this.__confirming = false);

    return html`
      <dialog
        class="pd-overlay"
        role="alertdialog"
        data-testid="delete-confirmation"
        aria-labelledby="delete-confirmation-title"
        @cancel=${cancel}
      >
        <div class="pd-dialog">
          <h2 id="delete-confirmation-title" class="text-l font-medium">
            ${this.t('variants.confirm_title', { count })}
          </h2>
          ${remadeFrom.length
            ? html`
                <p class="text-s" data-testid="confirm-remade">
                  ${this.t('variants.confirm_remade', { from: remadeFrom.length, to: remadeTo })}
                </p>
              `
            : ''}
          ${deleting.length
            ? html`<p class="text-s">${this.t('variants.confirm_message')}</p>`
            : ''}
          <ul class="pd-delete-list">
            ${deleting.map(
              variant => html`
                <li data-testid="deleting">
                  <span class="pd-mono">${variant.sku}</span> ·
                  ${variant.stock_level === null || variant.stock_level === undefined
                    ? this.t('variants.confirm_untracked')
                    : variant.stock_level === 0
                    ? this.t('variants.confirm_no_stock')
                    : this.t('variants.confirm_in_stock', { count: variant.stock_level })}
                </li>
              `
            )}
          </ul>
          <div class="flex justify-end" style="gap: 0.5rem; padding-top: 0.25rem">
            <button
              type="button"
              class="pd-button pd-button-secondary"
              data-testid="delete-cancel"
              autofocus
              @click=${cancel}
            >
              ${this.t('variants.confirm_cancel')}
            </button>
            <button
              type="button"
              class="pd-button pd-button-danger"
              data-testid="delete-confirm"
              @click=${() => {
                this.__deleteConfirmed = all.map(variant => variant.sku).join(' ');
                this.__confirming = false;
                // Validation reads the agreement, and only runs on an edit.
                this.edit({});
                this.submit();
              }}
            >
              ${this.t('variants.confirm_button', { count })}
            </button>
          </div>
        </div>
      </dialog>
    `;
  }

  /**
   * Uploads an image for this product and returns its permanent URL. Needs the
   * `fx:create_upload_url` link, which the admin backend adds to a saved
   * product. Rejects with `ImageTooLargeError` for a file over the size limit.
   */
  async uploadImage(file: File): Promise<string> {
    const createUploadUrl = this.data?._links['fx:create_upload_url']?.href;
    if (!createUploadUrl) throw new Error('This product has no fx:create_upload_url link.');
    return this.__uploadTo(createUploadUrl, file);
  }

  private async __uploadTo(createUploadUrl: string, file: File): Promise<string> {
    if (file.size > MAX_IMAGE_BYTES) throw new ImageTooLargeError();

    type Upload = {
      upload_url: string;
      upload_fields: Record<string, string>;
      max_bytes?: number;
      image_url: string;
    };

    let upload: Upload;
    try {
      upload = await this._fetch<Upload>(createUploadUrl, {
        method: 'POST',
        body: JSON.stringify({ type: file.type, size: file.size }),
      });
    } catch (err) {
      throw err instanceof Response && err.status === 413 ? new ImageTooLargeError() : err;
    }

    if (typeof upload.max_bytes === 'number' && file.size > upload.max_bytes) {
      throw new ImageTooLargeError();
    }

    // A signed form for storage: plain fetch, since API credentials mustn't go there.
    // Storage reads the fields in order and takes none after the file.
    const body = new FormData();
    for (const [name, value] of Object.entries(upload.upload_fields)) body.append(name, value);
    body.append('file', file);
    const response = await fetch(upload.upload_url, { method: 'POST', body });
    if (!response.ok) throw new Error(`Image upload failed with ${response.status}.`);

    return upload.image_url;
  }

  /**
   * Creates a variant for every combination of the saved options that has
   * none yet, through `fx:generate_variants`, and reloads the variants.
   * Resolves with how many were created; rejects with the API's message.
   *
   * @param skuPattern Such as `{parent}-{size}-{color}`. The API's default without it.
   */
  async generateVariants(skuPattern?: string): Promise<number> {
    const href = this.data?._links['fx:generate_variants']?.href;
    if (!href) throw new Error('This product has no fx:generate_variants link.');

    let result: { _embedded?: { 'fx:products'?: Data[] } };
    try {
      result = await this._fetch(href, {
        method: 'POST',
        body: JSON.stringify(skuPattern ? { sku_pattern: skuPattern } : {}),
      });
    } catch (err) {
      let message = '';
      if (err instanceof Response) {
        const body = await err.json().catch(() => null);
        message = body?._embedded?.['fx:errors']?.[0]?.message ?? '';
      }
      throw new Error(message);
    }

    // A standalone becomes a parent, and its variant count changes.
    this.refresh();
    this.__shareVariantsChanged();

    this.generatedCount = result._embedded?.['fx:products']?.length ?? 0;
    return this.generatedCount;
  }

  // Validation runs inside the state machine, so this reads only the form it's given and fields.
  private __variantsToDeleteBy(form: Partial<Data>): Data[] {
    const list = this.__variants?.list ?? [];
    if (!list.length) return [];

    const lost = this.__lostBy(form);
    const marked = this.__marked ?? [];
    // Adding an option re-makes every variant, which deletes the old one.
    const adding = this.__addsOptionBy(form);

    return list.filter(
      variant => adding || lost.includes(variant) || marked.includes(variant._links.self.href)
    );
  }

  /** Whether the edited options add one to a product with variants. */
  private __addsOptionBy(form: Partial<Data>): boolean {
    const saved = this.__variants?.options ?? [];
    if (!this.__variants?.list.length) return false;
    return (form.definition?.options ?? []).some(e => !saved.some(s => s.name === e.name));
  }

  // The store's products collection. A product's own href is /products/{id}.
  private get __productsHref(): string | undefined {
    if (this.parent) return this.parent;
    const store = this.data?._links['fx:store']?.href;
    return store ? `${store}/products` : undefined;
  }

  private get __templateProductsHref(): string | undefined {
    const products = this.__productsHref;
    if (!products || !this.data || this.data.product_type !== 'template') return;
    const url = new URL(products);
    url.searchParams.set('inherit_from_id', String(getResourceId(this.data._links.self.href)));
    return url.toString();
  }

  private get __cartHost(): string | undefined {
    const store = this.__store;
    if (!store) return;
    const host = store.use_remote_domain
      ? store.store_domain
      : this.defaultDomain && `${store.store_domain}.${this.defaultDomain}`;
    return host || undefined;
  }

  /** A variant, saved or new, of a parent rather than a product using a template. */
  private get __isVariant(): boolean {
    return this.__isVariantForm(this.form);
  }

  /** A product not saved yet that isn't a variant, which starts with its basics alone. */
  private get __isNewProduct(): boolean {
    return !this.href && !this.data && !this.__isVariant;
  }

  private __isVariantForm(form: Partial<Data>): boolean {
    if (form.product_type) return form.product_type === 'variant';
    const parentType = this.parentProduct?.product_type;
    return !!parentType && parentType !== 'template';
  }

  /** The options a variant picks its values from, which are its parent's. */
  private get __parentOptions(): ProductOption[] {
    const parent = this.parentProduct;
    return parent?.compiled_definition?.options ?? parent?.definition?.options ?? [];
  }

  /** The compiled modifiers of the product this one inherits from. */
  /**
   * What an empty list price shows: the inherited one while the product sets none of the
   * pricing group, which would replace it, else the price, its own or inherited.
   */
  private get __listPricePlaceholder(): string | undefined {
    const own = (this.form.definition ?? {}) as Record<string, unknown>;
    const inherited = this.__inherited;
    const ownPricing = PRICING_GROUP.some(key => own[key] !== undefined && own[key] !== null);
    const value =
      (ownPricing ? undefined : inherited?.list_price) ??
      this.form.definition?.price ??
      inherited?.price;
    return value === undefined || value === null ? undefined : String(value);
  }

  /**
   * The product's definition without what overrides its parent's or template's, or null
   * when nothing does. A field the parent has goes, the pricing group as one, as the API
   * replaces it; so do changes and removals of inherited modifiers. What the product adds
   * (fields and modifiers the parent doesn't have) stays.
   */
  private get __resetDefinition(): ProductDefinition | null {
    const inherited = this.__inherited;
    if (!this.parentProduct || !inherited) return null;
    const own = (this.form.definition ?? {}) as Record<string, unknown>;
    const has = (key: string) => inherited[key as keyof ProductDefinition] !== undefined;
    const pricingInherited = PRICING_GROUP.some(has);
    const inheritedNames = new Set(this.__inheritedModifiers.map(modifier => modifier.name));
    const kept: Record<string, unknown> = {};
    let changed = false;

    for (const [key, value] of Object.entries(own)) {
      if (value === undefined || value === null) continue;
      if (key === 'modifiers' && Array.isArray(value)) {
        const additions = (value as (ProductModifier | { name: string; remove: true })[]).filter(
          modifier => !isRemoval(modifier) && !inheritedNames.has(modifier.name)
        );
        if (additions.length !== value.length) changed = true;
        if (additions.length) kept.modifiers = additions;
      } else if (PRICING_GROUP.includes(key) ? pricingInherited : has(key)) {
        changed = true;
      } else {
        kept[key] = value;
      }
    }

    return changed ? (kept as ProductDefinition) : null;
  }

  private get __inheritedModifiers(): ProductModifier[] {
    const parent = this.parentProduct;
    if (!parent) return [];
    const compiled = parent.compiled_definition?.modifiers;
    const modifiers = compiled ?? parent.definition?.modifiers ?? [];
    return modifiers.filter(m => !isRemoval(m)) as ProductModifier[];
  }

  // Stored as declared on the parent; matched case-insensitively.
  private __getOptionValue(option: ProductOption): string | undefined {
    const stored = this.form.option_values?.[option.name]?.toLowerCase();
    return option.values.find(v => v.value.toLowerCase() === stored)?.value;
  }

  private __setOptionValue(option: ProductOption, value: string) {
    const values: Record<string, string> = {};
    for (const { name } of this.__parentOptions) {
      const current = name === option.name ? value : this.form.option_values?.[name];
      if (current) values[name] = current;
    }
    this.edit({ option_values: values });
  }

  /** What the storefront would show: each field this product leaves empty is inherited. */
  private get __previewProduct(): DescriptionPreview['product'] {
    const own = Object.entries(this.form.definition ?? {}).filter(([, value]) =>
      typeof value === 'string' ? value.trim() !== '' : value !== null && value !== undefined
    );
    return {
      sku: this.form.sku ?? '',
      product_type: this.form.product_type ?? 'standalone',
      definition: { ...this.__inherited, ...Object.fromEntries(own) },
      is_in_stock: true,
    };
  }

  /** Field placeholders show what an empty field inherits. */
  private get __inherited(): ProductDefinition | undefined {
    // Its own definition when the parent comes without the compiled one, as options do.
    const parent = this.parentProduct;
    return (parent?.compiled_definition ?? parent?.definition) as ProductDefinition | undefined;
  }

  /**
   * The category a product without one of its own takes, and where from. A category
   * compiled in that neither the product nor what it inherits from sets comes from its
   * collection.
   */
  private get __inheritedCategory(): { code: string; from: string } | null {
    if (this.form.definition?.category_code) return null;
    const fromParent = this.__inherited?.category_code;
    if (fromParent) {
      const from = this.parentProduct?.product_type === 'template' ? 'template' : 'parent';
      return { code: fromParent, from };
    }
    const compiled = this.data?.compiled_definition?.category_code;
    if (compiled && !this.data?.definition?.category_code) {
      return { code: compiled, from: 'collection' };
    }
    return null;
  }

  protected async _sendGet(): Promise<Data> {
    const product = await super._sendGet();

    // super._fetch, so the requests go through NucleonElement's fetch event and
    // the demo router can answer them. All are best-effort: without them the
    // form only loses placeholders, names or the add-to-cart link.
    const parentHref = product?._links?.['fx:parent_product']?.href;
    const storeHref = product?._links?.['fx:store']?.href;
    const collectionsHref = this.__collectionsHref;
    const categoriesHref =
      this.itemCategories ?? (storeHref ? `${storeHref}/item_categories` : undefined);
    const [parent, store, collections, categories] = await Promise.all([
      parentHref ? super._fetch<Data>(parentHref).catch(() => null) : null,
      storeHref && ['standalone', 'variant', 'parent'].includes(product.product_type)
        ? super._fetch<Resource<Rels.Store>>(storeHref).catch(() => null)
        : null,
      collectionsHref
        ? loadAll<ListedCollection>(collectionsHref, 'fx:product_collections', url =>
            super._fetch(url)
          ).catch(() => [])
        : [],
      categoriesHref
        ? loadAll<Resource<Rels.ItemCategory>>(categoriesHref, 'fx:item_categories', url =>
            super._fetch(url)
          ).catch(() => [])
        : [],
    ]);

    this.parentProduct = parent;
    this.__store = store;
    this.__collectionTrails = new Map(collectionTree(collections).map(c => [c.path, c.trail]));
    this.__categoryNames = new Map(
      (categories as Resource<Rels.ItemCategory>[]).map(c => [c.code, c.name])
    );
    this.__categoryUnits = new Map(
      (categories as Resource<Rels.ItemCategory>[]).map(c => [c.code, c.default_weight_unit])
    );
    this.__variants = await this.__loadVariants(product);

    return product;
  }

  /**
   * Creates the product, then uploads the files queued for it and adds them to
   * its images, all as one save: the form stays busy, and a dialog around it
   * stays open, until they're in. The product is created whatever happens to
   * them; the ones that couldn't be added are named in `failedImageUploads`.
   */
  protected async _sendPost(
    edits: Partial<Data>,
    options?: { mode: 'collection' | 'action' }
  ): Promise<Data> {
    const pending = this.pendingCombinations;
    const product = await super._sendPost(edits, options);
    if (options?.mode === 'action') return product;

    const result = await this.__addQueuedImages(product);
    await this.__savePending(result, pending, []);
    return result;
  }

  /**
   * Uploads the files queued for a product just created and adds them to its images. Never
   * throws: the ones that couldn't be added are named in `failedImageUploads`.
   */
  private async __addQueuedImages(product: Data): Promise<Data> {
    const queued = this.__queuedImages;
    if (queued.length === 0) return product;

    const createUploadUrl = product._links['fx:create_upload_url']?.href;
    const saved = product.definition?.images ?? [];
    const name = product.definition?.name ?? '';
    const alt = name ? this.t('images.alt_default', { name }) : '';
    const added: ProductDefinitionImage[] = [];
    const failed: string[] = [];

    for (const image of queued) {
      try {
        if (!createUploadUrl) throw new Error('This product has no fx:create_upload_url link.');
        added.push({ src: await this.__uploadTo(createUploadUrl, image.file), alt });
      } catch {
        failed.push(image.file.name);
      } finally {
        URL.revokeObjectURL(image.preview);
        this.__queuedImages = this.__queuedImages.filter(({ id }) => id !== image.id);
      }
    }

    if (added.length === 0) {
      this.failedImageUploads = failed;
      return product;
    }

    try {
      const definition = { ...product.definition, images: [...saved, ...added] };
      const result = await super._sendPatch({ definition } as Partial<Data>);
      this.failedImageUploads = failed;
      return result;
    } catch {
      // Not thrown: the product exists, and saving again would create another.
      this.failedImageUploads = queued.map(image => image.file.name);
      return product;
    }
  }

  /**
   * Saves the product's changes, and the variants to delete and combinations to make with them.
   * Adding an option to a product with variants deletes them all first, since the API refuses
   * it otherwise; the combinations they grow into are made after the product is saved.
   */
  protected async _sendPatch(edits: Partial<Data>): Promise<Data> {
    // Read before the save, which changes the options these come from.
    const pending = this.pendingCombinations;
    const marked = this.__marked;
    const live = this.__addsOptionBy(this.form) ? this.variants : [];
    // Re-made combinations go when their variants do, so ticks keep them and what they carry.
    this.__ticked = [...pending];

    const deleted: string[] = [];
    let product: Data;

    try {
      for (const variant of live) {
        await this._fetch(variant._links.self.href, { method: 'DELETE' });
        deleted.push(variant._links.self.href);
      }
      // Confirming a deletion is an empty edit, which leaves nothing of the product's to save.
      product = Object.keys(edits).length ? await super._sendPatch(edits) : this.data!;
    } catch (err) {
      // Nothing is saved yet, so the save fails, with the variants that are left to make again.
      if (deleted.length) {
        await this.__reloadVariants();
        this.__deleteConfirmed = '';
        this.__shareVariantsChanged();
      }
      throw err;
    }

    // Removing an option value deletes the variants that use it.
    const reload = !!edits.definition || deleted.length > 0;
    const left = marked.filter(href => !deleted.includes(href));
    await this.__savePending(product, pending, left, reload);
    return product;
  }

  /**
   * Deletes the marked variants and makes the pending combinations on a saved product, then
   * reloads its variants. Never throws, since the product is saved: what fails stays pending,
   * the combinations that couldn't be made are named in `failedCombinations`, and the variants
   * that couldn't be deleted in `failedDeletions`.
   */
  private async __savePending(
    product: Data,
    pending: readonly PendingCombination[],
    marked: readonly string[],
    reload = false
  ): Promise<void> {
    if (!reload && !pending.length && !marked.length) {
      this.__declined = [];
      this.failedCombinations = [];
      this.failedDeletions = [];
      return;
    }

    const failedDeletes: string[] = [];
    const failed: PendingCombination[] = [];
    const href = product._links['fx:product_variants']?.href;
    const options = product.definition?.options ?? [];
    this.__savingCombinations = true;
    this.dispatchEvent(new CustomEvent('update'));

    try {
      for (const variant of marked) {
        try {
          await this._fetch(variant, { method: 'DELETE' });
        } catch {
          failedDeletes.push(variant);
        }
      }

      for (const combination of pending) {
        try {
          if (!href) throw new Error('This product has no fx:product_variants link.');
          const { hidden, ...definition } = combination.carry ?? {};
          const body = {
            ...this.__newVariant(product, combination.values),
            ...(Object.keys(definition).length ? { definition } : {}),
            ...(hidden ? { hidden } : {}),
          };
          await this._fetch(href, { method: 'POST', body: JSON.stringify(body) });
        } catch {
          failed.push(combination);
        }
      }

      this.__variants = await this.__loadVariants(product);
    } finally {
      this.__savingCombinations = false;
    }

    this.__ticked = failed;
    this.__declined = [];
    this.__marked = failedDeletes.filter(h => this.variants.some(v => v._links.self.href === h));
    this.failedDeletions = this.variants
      .filter(v => this.__marked.includes(v._links.self.href))
      .map(v => v.sku);
    this.__deleteConfirmed = '';
    this.failedCombinations = failed.map(({ values }) =>
      options
        .map(o => o.values.find(v => v.value === values[o.name])?.label || values[o.name])
        .join(', ')
    );
    this.__shareVariantsChanged(product);
    this.dispatchEvent(new CustomEvent('update'));
  }

  /** What a variant of a saved product is made with: its SKU from the pattern, and its option values. */
  private __newVariant(product: Data, values: Combination): Partial<Data> {
    const options = product.definition?.options ?? [];
    const pattern = this.skuPattern || defaultSkuPattern(options);
    return { sku: skuForCombination(pattern, product.sku, options, values), option_values: values };
  }

  /** The dialog a variant opens in. */
  private get __variantDialog(): FormDialog | null {
    return this.renderRoot.querySelector<FormDialog>('[data-testid="variant-dialog"]');
  }

  /** Every active variant of a product with options, to tell which ones a change deletes. */
  private async __loadVariants(
    product: Data
  ): Promise<{ options: ProductOption[]; list: Data[] } | null> {
    const href = product?._links?.['fx:product_variants']?.href;
    const options = product?.definition?.options ?? [];
    const type = product?.product_type;
    if (!href || type === 'variant' || type === 'template') return null;
    if (!options.length && !product.variant_count) return null;

    try {
      return { options, list: await loadAllProducts(href, url => super._fetch(url)) };
    } catch {
      return null;
    }
  }
}
