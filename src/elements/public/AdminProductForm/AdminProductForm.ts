import type { CSSResultArray, PropertyDeclarations } from 'lit-element';
import type { TemplateResult } from 'lit-html';
import type { NucleonV8N } from '../NucleonElement/types';
import type { BooleanSelector, Resource } from '@foxy.io/sdk/core';
import type { Rels } from '@foxy.io/sdk/backend';
import type { ListedCollection } from './listing';
import type { VariantStock } from '../AdminProductCard/variant-stock';
import type { SwipeAction } from '../../internal/InternalAsyncListControl/types';
import type { InternalAdminProductFormDialog } from './internal/InternalAdminProductFormDialog/InternalAdminProductFormDialog';
import type {
  Data,
  ProductDefinition,
  ProductDefinitionImage,
  ProductModifier,
  PendingCombination,
  ProductOption,
  ProductOptionValue,
  QueuedImage,
} from './types';
import type { Combination } from './catalog';

import { getResourceId } from '@foxy.io/sdk/core';
import {
  LIMITS,
  MAX_IMAGE_BYTES,
  allCombinations,
  combinationKey,
  countCombinations,
  defaultSkuPattern,
  findValue,
  hasOptionValues,
  isBlank,
  mergeModifiers,
  newCombinationCount,
  optionValuesPattern,
  skuForCombination,
  skuPatternError,
  validateModifiers,
  validateOptions,
} from './catalog';
import { loadVariantStock, variantStockCache } from '../AdminProductCard/variant-stock';
import {
  inheritedCategory,
  inheritedDefinition,
  inheritedModifiers,
  listPricePlaceholder,
  resetDefinition,
} from './internal/inheritance';
import {
  addsOption,
  declaredCombination,
  isDeclaredKey,
  newCombinations,
  remadeCombinations,
  variantsToDelete,
  withRenames,
} from './internal/variants';
import { itemHref, orderedByPath, withParams } from './internal/links';
import { uploadImage } from './internal/upload';
import { identifierRow, inventorySummary, renderInventory } from './internal/inventory';
import { focusedElement, renderDeleteConfirmation } from './internal/delete-confirmation';
import { keepFromAutofill } from './internal/autofill';
import { editDefinition, editPricing } from './internal/fields';
import { TemplateSetCurrencies, effectivePricing, savedCodes } from './internal/currencies';
import { TranslatableMixin } from '../../../mixins/translatable';
import { FetchEvent } from '../NucleonElement/FetchEvent';
import { InternalForm } from '../../internal/InternalForm/InternalForm';
import { ifDefined } from 'lit-html/directives/if-defined';
import { Option, Type } from '../QueryBuilder/types';
import { html, svg } from 'lit-html';
import {
  DEFAULT_LOW_STOCK_THRESHOLD,
  collectionTree,
  compiledOrOwn,
  loadAll,
  loadAllProducts,
  productName,
} from './listing';
import { formStyles, rowStyles } from './internal/styles';
import { INLINE_ICONS, addRow } from './internal/rows';

const NS = 'admin-product-form';

/** Where the form serves the combinations a save makes, for the list of them. */
const PENDING_HREF = `foxy://${NS}/pending`;
const Base = TranslatableMixin(InternalForm, NS);

type SectionKey =
  | 'general'
  | 'inventory'
  | 'stock-rules'
  | 'transactions'
  | 'logs'
  | 'variants'
  | 'modifiers'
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

/**
 * What Save found an edit of the options deletes and re-makes. `key` names the saved and
 * edited options it was looked up for.
 */
type SaveLookup = {
  key: string;
  /** Whether the edit adds an option, which deletes every variant before the product saves. */
  adding: boolean;
  deleted: Data[];
  remade: PendingCombination[];
  /** How many combinations it re-makes, counted, when too many to build. */
  tooMany: number;
  /** The keys of the combinations each variant grows into. */
  sources: Map<Data, string[]>;
};

/** The label each item category weight unit goes by. */
const WEIGHT_UNITS: Record<string, string> = { LBS: 'lb', KGS: 'kg' };

/**
 * Form element for creating or editing a Foxy Product (`fx:product`).
 *
 * A product that inherits (a variant from its parent, any other product from a
 * template) shows the inherited values as placeholders for its empty fields.
 *
 * @element foxy-admin-product-form
 * @since 1.62.0
 */
export class AdminProductForm extends Base<Data> {
  static get properties(): PropertyDeclarations {
    return {
      ...super.properties,
      productCollections: { attribute: 'product-collections' },
      itemCategories: { attribute: 'item-categories' },
      defaultDomain: { attribute: 'default-domain' },
      currencyCode: { attribute: 'currency-code' },
      localeCodes: { attribute: 'locale-codes' },
      getTransactionPageHref: { attribute: false },
      getThumbnailUrl: { attribute: false },
      lowStockThreshold: { type: Number, attribute: 'low-stock-threshold' },
      inventoryHref: { attribute: 'inventory-href' },
      parentProduct: { attribute: false },
      __deleteConfirmed: { attribute: false },
      __saveAttempted: { attribute: false },
      __variantStock: { attribute: false },
      __variantCounts: { attribute: false },
      __currencies: { attribute: false },
      __queuedImages: { attribute: false },
      __ticked: { attribute: false },
      __declined: { attribute: false },
      __makeNew: { attribute: false },
      __addPicks: { attribute: false },
      __addResult: { attribute: false },
      __adding: { attribute: false },
      __lookup: { attribute: false },
      skuPattern: { attribute: false },
      failedImageUploads: { attribute: false },
      failedCombinations: { attribute: false },
      __savingCombinations: { attribute: false },
    };
  }

  static get styles(): CSSResultArray {
    return [...super.styles, rowStyles, formStyles];
  }

  static get v8n(): NucleonV8N<Data> {
    return [
      ({ sku }) => !!sku || 'sku:v8n_required',
      ({ sku }) => !sku || sku.length <= 255 || 'sku:v8n_too_long',
      // The API takes a product with no name of its own when it inherits one.
      ({ definition }, host: AdminProductForm) =>
        !!(definition as ProductDefinition | undefined)?.name ||
        !!host.__inherited?.name ||
        'name:v8n_required',
      ({ definition }) => {
        const price = (definition as ProductDefinition | undefined)?.price;
        if (isBlank(price)) return true;
        return Number(price) >= 0 || 'price:v8n_negative';
      },
      ({ definition }, host: AdminProductForm) => {
        const own = (definition as ProductDefinition | undefined)?.modifiers;
        const names = mergeModifiers(host.__inheritedModifiers, own ?? []).map(m => m.name);
        const options = (definition as ProductDefinition | undefined)?.options;
        return validateOptions(options, names).length === 0 || 'options:v8n_invalid';
      },
      // Until Save looks up the variants an edit deletes, the edit isn't agreed to.
      (form, host: AdminProductForm) => {
        if (!host.__affectsVariants(form)) return true;
        const lookup = host.__lookupFor(form);
        // Validation first runs while the element is still being constructed.
        const confirmed = host.__deleteConfirmed ?? [];
        const agreed = !!lookup && lookup.deleted.every(v => confirmed.includes(v.sku));
        return agreed || 'options:v8n_confirm_delete';
      },
      (form, host: AdminProductForm) =>
        host.__variantLimitLeftBy(form) >= 0 || 'combinations:v8n_too_many',
      // Checked against the edited options, so a pattern an added option outgrew stops the save too.
      (form, host: AdminProductForm) => {
        if (!host.__pendingBy(form).length) return true;
        const options = (form.definition as ProductDefinition | undefined)?.options ?? [];
        const error = skuPatternError(host.skuPattern || defaultSkuPattern(options), options);
        return !error || `combinations:${error}`;
      },
      (form, host: AdminProductForm) => {
        const def = form.definition as ProductDefinition | undefined;
        const optionNames = (
          host.__isVariantForm(form) ? host.__parentOptions : def?.options ?? []
        ).map(option => option.name);
        const errors = validateModifiers(def?.modifiers, host.__inheritedModifiers, optionNames);
        return errors.length === 0 || 'modifiers:v8n_invalid';
      },
      (form, host: AdminProductForm) => {
        if (!host.__isVariantForm(form)) return true;
        for (const option of host.__parentOptions) {
          if (!findValue(option.values, form.option_values?.[option.name])) {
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

  /** Returns the URL of a transaction's page for its `self` link, for the Transactions list. */
  getTransactionPageHref: ((href: string) => string) | null = null;

  /**
   * Returns the URL of a small version of a product image, given the image's URL. Every
   * preview in the form uses it; without it, or when that URL doesn't load, the image itself
   * is shown, scaled down.
   */
  getThumbnailUrl: ((src: string) => string) | null = null;

  /** ISO 4217 code of the store's currency, for its prices. Unset, they're shown as plain numbers. */
  currencyCode: string | null = null;

  /**
   * URL of the `fx:locale_codes` property helper, which tells the currency of each template set
   * locale. Without it, the prices in other currencies the product has are shown and edited, but
   * the form doesn't look for the currencies the store sells in.
   */
  localeCodes: string | null = null;

  /** URL of the page that lists stock for every product. */
  inventoryHref: string | null = null;

  /** The store's low-stock number, which a product without its own uses. */
  lowStockThreshold = DEFAULT_LOW_STOCK_THRESHOLD;

  /** The names of the queued files the save that created the product couldn't upload. */
  failedImageUploads: string[] = [];

  /** The combinations the last save couldn't make, such as `Midnight Navy, L`. They stay pending. */
  failedCombinations: string[] = [];

  /**
   * The SKU pattern for the combinations made on save, such as `{parent}-{size}-{color}`.
   * Empty means the default for the edited options.
   */
  skuPattern = '';

  private __queuedImages: QueuedImage[] = [];

  /**
   * The combinations added to make on save one by one, and those a failed save left: not made, or
   * re-made from variants it deleted.
   */
  private __ticked: PendingCombination[] = [];

  /** The keys of combinations the merchant chose not to make, until a value they use changes. */
  private __declined: string[] = [];

  /** Whether the save makes the combinations of values added to the options. Never saved. */
  private __makeNew = true;

  /** The values chosen in Add variants, by option name. */
  private __addPicks: Record<string, string[]> = {};

  /** What the last Add did, until the choice changes. */
  private __addResult: { added: number; existing: number; left: number } | null = null;

  private __adding = false;

  /** The combinations the added values make, for the options they were built from. */
  private __newMemo: { key: string; list: PendingCombination[] } | null = null;

  /** What the pending list last showed, so it reloads only when that changes. */
  private __pendingSeen = '';

  /**
   * What Save found an edit of the options deletes and re-makes, for the options it looked
   * up; null until then.
   */
  private __lookup: SaveLookup | null = null;

  /** Whether Save is looking up the variants an edit deletes. */
  private __lookingUp = false;

  /** Whether the save is making combinations. */
  private __savingCombinations = false;

  private __nextQueuedImageId = 0;

  /** Whether the form's only edit is the empty one that makes pending changes count as an edit. */
  private __pendingEdit = false;

  /** Whether a save was tried, after which the fields that stopped it stand out. */
  private __saveAttempted = false;

  /** The currencies the store's template sets sell in, loaded as needed; null when not looked for. */
  private __currencies: TemplateSetCurrencies | null = null;

  /** What `__currencies` was made for. */
  private __currenciesKey = '';

  /** How many variants are low or out of stock, null while asked for or when there are none. */
  private __variantStock: VariantStock | null = null;

  /** What `__variantStock` was asked for, so it is asked for again only when that changes. */
  private __variantStockKey = '';

  /** How many variants use each removed value, by `<option>\u0000<value>`; null while asked for. */
  private __variantCounts = new Map<string, number | null>();

  /** Values the options editor has removed in its own copy, by `<option>\u0000<value>`. */
  private __draftRemoved: string[] = [];

  /** Counts that answer after a reset are for a product state that is gone. */
  private __countsEpoch = 0;

  /** Stops following changes to the variants made in their own dialogs. */
  private __untrackVariants: (() => void) | null = null;

  /** Reads the product again once a save in progress ends; set while it waits. */
  private __refreshWhenIdle: (() => void) | null = null;

  private readonly __slotObserver = new MutationObserver(() => this.requestUpdate());

  /** Whether this form is telling the variants list to reload, which it needn't hear itself. */
  private __sharingVariants = false;

  /** The SKUs the merchant agreed to delete, so a further removal asks again. */
  private __deleteConfirmed: string[] = [];

  /** The `inherit_from_id` the form last had, so only a change to it loads a template. */
  private __seenInheritFrom: number | null | undefined = undefined;

  private readonly __kindGetValue = () =>
    this.form.product_type === 'template' ? 'template' : 'standalone';

  // A template doesn't start from another template, so choosing one drops the one picked.
  private readonly __kindSetValue = (kind: string) => {
    if (kind === 'template') this.edit({ product_type: 'template', inherit_from_id: null });
    else this.edit({ product_type: 'standalone' });
  };

  private readonly __templateGetValue = () => {
    const id = this.form.inherit_from_id;
    const products = this.__productsHref;
    return id && products ? itemHref(products, 'products', id) : undefined;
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
    const list = this.productCollections;
    return list ? itemHref(list, 'product_collections', id) : undefined;
  };

  // By path, so that each collection follows its parent in the picker.
  private get __collectionsHref(): string | undefined {
    return this.productCollections ? orderedByPath(this.productCollections) : undefined;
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

  /** The store's item categories by code: their names for a category the product inherits, and their weight units. */
  private __categories = new Map<string, Resource<Rels.ItemCategory>>();

  private __itemCategoriesOf(storeHref: string | undefined): string | undefined {
    if (this.itemCategories) return this.itemCategories;
    return storeHref ? `${storeHref}/item_categories` : undefined;
  }

  // The picker works in hrefs; the product stores the category's code. The
  // value is the store's categories narrowed to that code, which loads the
  // category for its name.
  private readonly __categoryGetValue = () => {
    const code = this.form.definition?.category_code;
    const categories = this.__itemCategoriesOf(this.data?._links['fx:store']?.href);
    return code && categories ? withParams(categories, { code, limit: '1' }) : undefined;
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
    editDefinition(this, 'category_code', code);
  };

  // A code that matches no category is shown as it is.
  private readonly __categoryGetDisplayValueOptions = (
    categories: Resource<Rels.ItemCategories> | null
  ) => ({
    label:
      categories?._embedded?.['fx:item_categories']?.[0]?.name ??
      this.form.definition?.category_code,
  });

  get hiddenSelector(): BooleanSelector {
    const alwaysMatch = [super.hiddenSelector.toString()];

    const type = this.data?.product_type;

    // A variant inherits from its parent, and a template from nothing.
    if (this.__isVariant || this.form.product_type === 'template') {
      alwaysMatch.unshift('general:template');
    }

    // The kind is chosen once, when the product is created; a variant is never a template.
    if (this.href || this.__isVariant) alwaysMatch.unshift('general:kind');

    // Only a product a customer can buy has transactions: not a template, nor a parent, whose variants are bought.
    if (type === 'template' || type === 'parent') alwaysMatch.unshift('transactions');

    // A template's stock is only where new products start, so nothing draws on it.
    if (type === 'template') alwaysMatch.unshift('stock-rules');

    // A stock rule's dialog says which one it is; its form needs no header or dates of its own.
    alwaysMatch.unshift('stock-rules:dialog:header', 'stock-rules:dialog:timestamps');

    // A template is never listed, so there's nothing to hide it from.
    if (this.form.product_type === 'template') alwaysMatch.unshift('general:hidden');
    if (type !== 'template') alwaysMatch.unshift('template-products');

    // These sub-collections need the saved product's links.
    if (!this.href) {
      alwaysMatch.unshift('tags', 'stock-rules', 'template-products', 'transactions', 'logs');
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
   * follows it again everywhere at once. Anything put into the `header:actions:after`
   * slot or template goes on the same line.
   */
  renderHeaderActions(data: Data): TemplateResult | null {
    const base = super.renderHeaderActions(data);
    const reset = this.__renderResetAction();
    const after = this.__hasHeaderActionsAfter
      ? this.renderTemplateOrSlot('header:actions:after')
      : null;
    if (!reset && !after) return base;
    return html`${reset}${base}${after}`;
  }

  // The header renders its actions line only when there's something on it, so it has
  // to see slotted content come and go.
  private get __hasHeaderActionsAfter() {
    const name = 'header:actions:after';
    return !!this.templates[name] || !!this.querySelector(`:scope > [slot="${name}"]`);
  }

  private __renderResetAction() {
    const reset = resetDefinition(this.parentProduct, this.form.definition);
    const parent = this.parentProduct;
    if (!reset || !parent || this.disabled || this.readonly) return null;
    if (this.hiddenSelector.matches('header:reset', true)) return null;

    return html`
      <foxy-internal-button
        theme="tertiary-inline"
        data-testid="reset-overrides"
        @click=${() => this.edit({ definition: reset })}
      >
        ${this.t(`header.reset_${parent.product_type === 'template' ? 'template' : 'parent'}`)}
      </foxy-internal-button>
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
    const name = productName(data);
    const sku = data.sku || '';
    let context = 'existing';
    if (name && sku) context = 'name_sku';
    else if (name) context = 'name';
    else if (sku) context = 'sku';
    return { ...options, name, sku, context };
  }

  /** The kind of product, then its stock when there's any to tell, such as "Standalone product · 12 in stock". */
  get headerSubtitleKey(): string {
    return inventorySummary(this) ? 'subtitle_with_stock' : this.__subtitleTypeKey;
  }

  get headerSubtitleOptions(): Record<string, unknown> {
    return {
      ...super.headerSubtitleOptions,
      type: this.t(`header.${this.__subtitleTypeKey}`),
      stock: inventorySummary(this),
    };
  }

  private get __subtitleTypeKey(): string {
    return `subtitle_${this.data?.product_type ?? 'standalone'}`;
  }

  renderBody(): TemplateResult {
    const isTemplate = this.form.product_type === 'template';
    const isVariant = this.__isVariant;
    const options = isVariant ? this.__parentOptions : this.form.definition?.options ?? [];

    return html`
      ${this.renderHeader()} ${this.__renderSection('general', this.__renderGeneral(), false)}
      ${this.__renderSection(
        'properties',
        // The list draws its own title, as images do.
        html`
          <foxy-internal-admin-product-form-properties-control infer="properties">
          </foxy-internal-admin-product-form-properties-control>
        `,
        false
      )}
      ${this.__renderSection(
        'modifiers',
        html`
          <foxy-internal-admin-product-form-modifiers-control
            infer="modifiers"
            .inherited=${this.__inheritedModifiers}
            .optionNames=${options.map(option => option.name)}
            .currencyCodes=${this.__priceCodes}
          >
          </foxy-internal-admin-product-form-modifiers-control>
        `,
        // The list draws its own title, as images do, so Reorder can sit on its line.
        false
      )}

      <foxy-internal-async-list-control
        layout="details"
        infer="template-products"
        first=${ifDefined(this.__templateProductsHref)}
        item="foxy-admin-product-card"
        .itemProps=${{ '.currencyCode': this.currencyCode }}
        wide
      >
      </foxy-internal-async-list-control>

      ${isVariant || isTemplate
        ? ''
        : this.__renderSection('variants', this.__renderVariants(), !this.__showsVariantsList)}
      ${this.__renderSection('catalog', this.__renderCatalog(), !this.__isNewProduct)}
      ${this.__renderSection('inventory', renderInventory(this, this.__inherited))}
      ${this.__renderUnlessHidden(
        'stock-rules',
        // The list draws its own title, count and Add button, collapsed until opened.
        () => html`
          <foxy-internal-async-list-control
            layout="details"
            infer="stock-rules"
            create-icon
            first=${ifDefined(this.data?._links['fx:product_stock_rules']?.href)}
            item="foxy-admin-product-stock-rule-card"
            form="foxy-admin-product-stock-rule-form"
            .formProps=${{
              'products': this.__productsHref,
              '.currencyCode': this.currencyCode,
            }}
            alert
          >
          </foxy-internal-async-list-control>
        `,
        false
      )}
      ${this.__renderUnlessHidden(
        'transactions',
        // The orders this product was bought in, newest first.
        () => html`
          <foxy-internal-async-list-control
            infer="transactions"
            first=${ifDefined(this.__transactionsHref)}
            limit="5"
            item="foxy-transaction-card"
            hide-delete-button
            .getPageHref=${this.getTransactionPageHref}
            .filters=${this.__transactionsFilters}
            .extendFilter=${this.__orderTransactions}
          >
          </foxy-internal-async-list-control>
        `,
        false
      )}
      ${this.__renderUnlessHidden(
        'logs',
        // What happened to the product, newest first.
        () => html`
          <foxy-internal-async-list-control
            infer="logs"
            limit="5"
            first=${ifDefined(this.data?._links['fx:product_logs']?.href)}
            item="foxy-admin-product-log-card"
            .filters=${this.__logsFilters}
            .extendFilter=${this.__orderLogs}
          >
          </foxy-internal-async-list-control>
        `,
        false
      )}
      ${this.__isNewProduct ? this.__renderNewProductNote() : ''} ${super.renderBody()}

      <foxy-internal-admin-product-form-dialog
        infer="delete-variants"
        data-testid="delete-confirmation"
        header="header"
        alert
        closable
        .content=${() => this.__renderDeleteConfirmation()}
      >
      </foxy-internal-admin-product-form-dialog>

      <foxy-internal-admin-product-form-dialog
        infer="add-variants"
        data-testid="add-variants-dialog"
        header="header"
        save-key="submit"
        alert
        closable
        editable
        .saveDisabled=${this.__addSaveDisabled}
        .beforeSave=${() => {
          void this.__addAndClose();
          return false;
        }}
        .content=${() => this.__renderAddVariantsDialog()}
      >
      </foxy-internal-admin-product-form-dialog>
    `;
  }

  /** The store's transactions with an item of this product, once it's saved. */
  private get __transactionsHref(): string | undefined {
    const store = this.data?._links['fx:store']?.href;
    const self = this.data?._links.self.href;
    if (!store || !self) return;
    const url = new URL(`${store.replace(/\/$/, '')}/transactions`);
    // The API filters by an item's field only with the items zoomed in.
    url.searchParams.set('zoom', 'items');
    url.searchParams.set('items:product_id', String(getResourceId(self)));
    return url.toString();
  }

  /** What the product's transactions can be filtered by: their status and date. */
  private readonly __transactionsFilters: Option[] = [
    {
      label: 'option_status',
      path: 'status',
      type: Type.String,
      list: [
        { label: 'option_status_completed', value: '' },
        { label: 'option_status_approved', value: 'approved' },
        { label: 'option_status_authorized', value: 'authorized' },
        { label: 'option_status_captured', value: 'captured' },
        { label: 'option_status_declined', value: 'declined' },
        { label: 'option_status_pending', value: 'pending' },
        { label: 'option_status_refunded', value: 'refunded' },
        { label: 'option_status_rejected', value: 'rejected' },
        { label: 'option_status_voided', value: 'voided' },
      ],
    },
    { label: 'option_transaction_date', path: 'transaction_date', type: Type.Date },
  ];

  /** Newest transactions first, unless the filter orders them itself. */
  private readonly __orderTransactions = (params: URLSearchParams): void => {
    if (!params.has('order')) params.set('order', 'transaction_date desc');
  };

  /** Saved variants are listed this many to a page, and filtered only when there are more. */
  private static readonly __VARIANTS_PAGE = 20;

  private __variantFilters: { key: string; filters: Option[] } = { key: '', filters: [] };

  /** What the saved variants can be filtered by: their codes, stock and each saved option. */
  private get __variantsFilters(): Option[] {
    const options = this.savedOptions;
    const key = JSON.stringify(options);
    if (this.__variantFilters.key !== key) {
      this.__variantFilters = {
        key,
        filters: [
          { label: 'option_sku', path: 'sku', type: Type.String },
          { label: 'option_stock', path: 'stock_level', type: Type.Number },
          ...options.map(option => ({
            label: option.name,
            path: `option:${option.name}`,
            type: Type.Any,
            // The values are matched as one pattern, which can't say "not".
            negatable: false,
            list: option.values.map(({ value }) => ({ rawLabel: value, value })),
          })),
        ],
      };
    }
    return this.__variantFilters.filters;
  }

  /** The API holds option values as one text, so the chosen ones become a single pattern on it. */
  private readonly __filterVariantsByOptions = (params: URLSearchParams): void => {
    const chosen: Record<string, string> = {};
    for (const key of Array.from(new Set(params.keys()))) {
      if (!key.startsWith('option:')) continue;
      const value = params.get(key);
      if (value) chosen[key.slice('option:'.length)] = value;
      params.delete(key);
    }
    const pattern = optionValuesPattern(chosen);
    if (pattern) params.set('option_values', pattern);
  };

  private readonly __variantsBulkActions = [
    {
      name: 'remove',
      onClick: async (selection: Data[]): Promise<void> => {
        try {
          for (const variant of selection) {
            await this._fetch(variant._links.self.href, { method: 'DELETE' });
          }
        } finally {
          this.__shareVariantsChanged();
        }
      },
    },
  ];

  /** What the product's log can be filtered by: what happened, where from, and when. */
  private readonly __logsFilters: Option[] = [
    {
      label: 'option_type',
      path: 'type',
      type: Type.String,
      list: [
        { label: 'option_type_value_created', value: 'created' },
        { label: 'option_type_value_updated', value: 'updated' },
        { label: 'option_type_value_deleted', value: 'deleted' },
        { label: 'option_type_value_stock_adjustment', value: 'stock_adjustment' },
      ],
    },
    {
      label: 'option_source',
      path: 'source',
      type: Type.String,
      list: [
        { label: 'option_source_value_mit_admin', value: 'mit_admin' },
        { label: 'option_source_value_mit_api', value: 'mit_api' },
        { label: 'option_source_value_mit_system', value: 'mit_system' },
      ],
    },
    { label: 'option_date_created', path: 'date_created', type: Type.Date },
  ];

  /** Newest entries first, unless the filter orders them itself. */
  private readonly __orderLogs = (params: URLSearchParams): void => {
    if (!params.has('order')) params.set('order', 'date_created desc');
  };

  /** The product itself, with no title: what it is, its basics, images and description. */
  private __renderGeneral(): TemplateResult {
    const inherited = this.__inherited;
    const isTemplate = this.form.product_type === 'template';

    return html`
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
                item="foxy-admin-product-card"
                .itemProps=${{ '.currencyCode': this.currencyCode }}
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
          class=${this.__invalid('name:')}
          property="definition.name"
          placeholder=${ifDefined(inherited?.name ?? undefined)}
        >
        </foxy-internal-text-control>

        <foxy-internal-text-control
          layout="summary-item"
          infer="sku"
          class=${this.__invalid('sku:')}
        >
        </foxy-internal-text-control>

        <foxy-internal-number-control
          layout="summary-item"
          infer="weight"
          min="0"
          placeholder=${ifDefined(inherited?.weight?.toString() ?? undefined)}
          suffix=${ifDefined(this.__weightUnit ?? undefined)}
          .getValue=${() => this.form.definition?.weight}
          .setValue=${(value: number) => editDefinition(this, 'weight', value)}
        >
        </foxy-internal-number-control>
      </foxy-internal-summary-control>

      <!-- The prices, in the store currency and in others: no title of their own. -->
      <foxy-internal-summary-control
        infer="general"
        data-testid="prices"
        .label=${''}
        .helperText=${''}
      >
        <foxy-internal-number-control
          layout="summary-item"
          infer="price"
          class=${this.__invalid('price:')}
          min="0"
          property="definition.price"
          placeholder=${ifDefined(inherited?.price?.toString() ?? undefined)}
          suffix=${ifDefined(this.currencyCode ?? undefined)}
          .helperText=${''}
          .setValue=${(value: number) => editDefinition(this, 'price', value)}
        >
        </foxy-internal-number-control>

        <foxy-internal-number-control
          layout="summary-item"
          infer="list-price"
          helper-text-as-tooltip
          min="0"
          property="definition.list_price"
          placeholder=${ifDefined(listPricePlaceholder(this.form.definition, inherited))}
          suffix=${ifDefined(this.currencyCode ?? undefined)}
          .setValue=${(value: number) => editPricing(this, 'list_price', value, inherited)}
        >
        </foxy-internal-number-control>

        ${this.__currenciesHidden
          ? ''
          : html`
              <foxy-internal-admin-product-form-currencies-control
                infer="other-currencies"
                .source=${this.__currencies}
                .inherited=${inherited}
                .optionValues=${this.__pricedOptionValues}
                .currencyCode=${this.currencyCode}
              >
              </foxy-internal-admin-product-form-currencies-control>
            `}
      </foxy-internal-summary-control>

      ${this.__isVariant && this.__parentOptions.length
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
                    class=${this.__invalid(`option-values:${option.name}:`)}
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

      <foxy-internal-admin-product-form-images-control infer="images">
      </foxy-internal-admin-product-form-images-control>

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
    `;
  }

  /** Marks a field that stopped a save, once one was tried. */
  private __invalid(prefix: string): string {
    return this.__saveAttempted && this.errors.some(error => error.startsWith(prefix))
      ? 'pd-invalid'
      : '';
  }

  private get __showsVariantsList(): boolean {
    return !this.__isNewProduct && !!(this.savedOptions.length || this.data?.variant_count);
  }

  /** The saved variants, which head the section, then the options and the combinations they make. A variant opens in its own form, which saves on its own. */
  private __renderVariants(): TemplateResult {
    const modifiers = mergeModifiers(
      this.__inheritedModifiers,
      this.form.definition?.modifiers ?? []
    );
    const modifierNames = modifiers.map(modifier => modifier.name);

    return html`
      ${this.__showsVariantsList ? this.__renderVariantsList() : ''}
      <foxy-internal-admin-product-form-options-control
        infer="options"
        .modifierNames=${modifierNames}
        .currencyCodes=${this.__priceCodes}
        .savedOptions=${this.savedOptions}
        .variantCounts=${this.__variantCounts}
      >
      </foxy-internal-admin-product-form-options-control>

      ${this.__renderPending()} ${this.__renderMakeNew()}
      ${this.__showsVariantsList ? '' : this.__renderAddVariants()}
    `;
  }

  private __renderVariantsList(): TemplateResult {
    return html`
      <foxy-internal-async-list-control
        infer="variants-list"
        data-testid="variants-list"
        first=${ifDefined(this.data?._links['fx:product_variants']?.href)}
        limit=${AdminProductForm.__VARIANTS_PAGE}
        item="foxy-admin-product-card"
        form="foxy-admin-product-form"
        create-icon
        ?hide-create-button=${!this.__addOptions(this.form).length}
        .label=${this.t('variants-list.label_count', { count: this.data?.variant_count ?? 0 })}
        .helperText=${this.__variantsHelperText}
        .createHandler=${(opener: HTMLElement) => this.__openAddVariants(opener)}
        wide
        .formProps=${{
          'ns': NS,
          '.parentProduct': this.data,
          '.itemCategories': this.itemCategories,
          '.currencyCode': this.currencyCode,
        }}
        .bulkActions=${this.__variantsBulkActions}
        .filters=${(this.data?.variant_count ?? 0) > AdminProductForm.__VARIANTS_PAGE
          ? this.__variantsFilters
          : []}
        .extendFilter=${this.__filterVariantsByOptions}
      >
      </foxy-internal-async-list-control>
    `;
  }

  /** The edited options with the values chosen in Add variants, in the options' order. */
  private __addSlice(form: Partial<Data>): ProductOption[] {
    const options = (form.definition?.options ?? []).filter(o => !isBlank(o.name));
    return options.map(option => {
      const chosen = new Set(this.__addPicks[option.name] ?? []);
      const values = (option.values ?? []).filter(
        v => typeof v?.value === 'string' && chosen.has(v.value)
      );
      return { ...option, values };
    });
  }

  /** The options Add variants offers: those with a value to pick, while the form makes variants. */
  private __addOptions(form: Partial<Data>): ProductOption[] {
    const options = (form.definition?.options ?? []).filter(
      o => !isBlank(o.name) && (o.values ?? []).some(v => typeof v?.value === 'string')
    );
    return options.length && this.__makesVariants(form) ? options : [];
  }

  /** How many combinations the picks make, and whether they fit the room the product has. */
  private __addTotals(form: Partial<Data>): { count: number; fits: boolean } {
    const count = countCombinations(this.__addSlice(form));
    // Variants that exist already take no room, and at most all those the product has do.
    const fits =
      count <=
      Math.max(0, this.variantLimitLeft) +
        (form.variant_count ?? 0) +
        this.__pendingBy(form).length;
    return { count, fits };
  }

  private get __addSaveDisabled(): boolean {
    const { count, fits } = this.__addTotals(this.form);
    return !count || !fits || this.__adding || this.disabled || this.readonly;
  }

  private get __addDialog(): InternalAdminProductFormDialog | null {
    return this.renderRoot.querySelector('[data-testid="add-variants-dialog"]');
  }

  /** A new product has no list to hold the trigger, so its row stands alone, while there are values to pick. */
  private __renderAddVariants(): TemplateResult | string {
    if (!this.__addOptions(this.form).length) return '';
    return addRow({
      testid: 'add-variants',
      text: this.t('add-variants.label'),
      disabled: this.disabled || this.readonly,
      onClick: opener => this.__openAddVariants(opener),
    });
  }

  private async __openAddVariants(opener: HTMLElement) {
    this.__addPicks = {};
    this.__addResult = null;
    await this.updateComplete;
    await this.__addDialog?.showOnce(opener);
  }

  /** Adds, and closes the dialog when it all went in. Otherwise the result line says what didn't. */
  private async __addAndClose() {
    await this.__addVariants();
    const result = this.__addResult;
    if (result && result.added > 0 && result.left === 0) await this.__addDialog?.hide();
  }

  /** A round tick, filled while the value is picked. The chip is the control. */
  private __pickCheck() {
    return svg`<svg class="pd-pick-check" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${INLINE_ICONS.done}></path></svg>`;
  }

  private __togglePick(option: ProductOption, value: string) {
    const picked = this.__addPicks[option.name] ?? [];
    this.__addPicks = {
      ...this.__addPicks,
      [option.name]: picked.includes(value) ? picked.filter(v => v !== value) : [...picked, value],
    };
    this.__addResult = null;
  }

  /** What the Add variants dialog shows: a group of chips for each option, and what the picks make. */
  private __renderAddVariantsDialog(): TemplateResult {
    const form = this.form;
    const options = this.__addOptions(form);
    if (!options.length) return html``;

    const { count, fits } = this.__addTotals(form);
    const result = this.__addResult;
    const locked = this.__adding || this.disabled || this.readonly;

    return html`
      <div class="grid gap-m">
        ${options.map((option, index) => {
          const picked = this.__addPicks[option.name] ?? [];
          return html`
            <div role="group" aria-labelledby=${`add-variants-label-${index}`} class="grid gap-xs">
              <span id=${`add-variants-label-${index}`} class="text-s text-secondary">
                ${option.label || option.name}
              </span>
              <div class="pd-pick-chips">
                ${option.values
                  .filter(v => typeof v?.value === 'string')
                  .map(({ value, label }) => {
                    const on = picked.includes(value);
                    return html`
                      <button
                        type="button"
                        class="pd-pick ${on ? 'pd-pick-on' : ''}"
                        aria-pressed=${on ? 'true' : 'false'}
                        data-testid="add-variants-chip"
                        data-option=${option.name}
                        data-value=${value}
                        ?disabled=${locked}
                        @click=${() => this.__togglePick(option, value)}
                      >
                        ${this.__pickCheck()}
                        <span class="pd-pick-label">${label || value}</span>
                      </button>
                    `;
                  })}
              </div>
            </div>
          `;
        })}
        <p class="text-s text-secondary" data-testid="add-variants-count">
          ${this.t('add-variants.makes', { count })}
        </p>
        ${fits
          ? ''
          : html`
              <p class="text-s text-error" role="note" data-testid="add-variants-too-large">
                ${this.t('add-variants.too_large')}
              </p>
            `}
        ${result
          ? html`
              <p class="text-s" role="status" data-testid="add-variants-result">
                ${result.added ? this.t('add-variants.result_added', { count: result.added }) : ''}
                ${result.existing
                  ? this.t('add-variants.result_existing', { count: result.existing })
                  : ''}
                ${result.left ? this.t('add-variants.result_left', { count: result.left }) : ''}
              </p>
            `
          : ''}
      </div>
    `;
  }

  /**
   * Makes the chosen slice's combinations that don't have a variant yet, up to the limit left.
   * Only the values a product has saved can have variants, so only they are looked up.
   */
  private async __addVariants(): Promise<void> {
    const slice = this.__addSlice(this.form);
    const count = countCombinations(slice);
    if (!count || this.__adding) return;

    this.__adding = true;
    this.__addResult = null;
    if (this.status?.key === 'variants_add_lookup_failed') this.status = null;
    try {
      let existing: Set<string>;
      try {
        existing = await this.__existingIn(slice);
      } catch {
        // Without what exists, it can't tell which combinations are new, so none is ticked.
        this.status = { key: 'variants_add_lookup_failed', type: 'error' };
        return;
      }
      const pending = new Set(this.pendingCombinations.map(p => combinationKey(p.values)));
      const inPending = [...pending].filter(key => this.__inSlice(key, slice)).length;
      const left = Math.max(0, this.variantLimitLeft);

      // The slice must fit what is left, plus what is there already, before it is built.
      if (count > left + existing.size + inPending) {
        this.__addResult = { added: 0, existing: existing.size + inPending, left: count };
        return;
      }

      const fresh = allCombinations(slice).filter(values => {
        const key = combinationKey(values);
        return !existing.has(key) && !pending.has(key);
      });
      const before = this.pendingCombinations.length;
      this.tickCombinations(fresh.slice(0, left));
      const added = this.pendingCombinations.length - before;
      this.__addResult = { added, existing: count - fresh.length, left: fresh.length - added };
    } finally {
      this.__adding = false;
    }
  }

  /** Whether a combination key names values of the slice only. */
  private __inSlice(key: string, slice: ProductOption[]): boolean {
    const pairs = new Map(
      key.split('&').map(pair => pair.split('=').map(decodeURIComponent) as [string, string])
    );
    return (
      pairs.size === slice.length &&
      slice.every(option => {
        const value = pairs.get(option.name.toLowerCase());
        return value !== undefined && !!findValue(option.values, value);
      })
    );
  }

  /** The keys of the variants in the slice, from one lookup per chosen saved value of one option. */
  private async __existingIn(slice: ProductOption[]): Promise<Set<string>> {
    const found = new Set<string>();
    const href = this.data?._links['fx:product_variants']?.href;
    const saved = this.__savedDefinitionOptions;
    if (!href) return found;

    // A variant has a saved value of every option, so one with none chosen leaves nothing to find.
    const chosen = slice.map(option => {
      const before = saved.find(o => o.name === option.name);
      return before ? option.values.flatMap(v => findValue(before.values, v.value) ?? []) : [];
    });
    if (chosen.some(values => !values.length)) return found;

    const fewest = chosen.reduce(
      (best, values, i) => (values.length < chosen[best].length ? i : best),
      0
    );
    const seen = new Set<string>();
    for (const { value } of chosen[fewest]) {
      const url = new URL(href);
      url.searchParams.set('option_values', optionValuesPattern({ [slice[fewest].name]: value }));
      const variants = await loadAllProducts(url.toString(), page => this._fetch(page));
      for (const variant of variants) {
        const self = variant._links.self.href;
        if (variant.deleted_at || seen.has(self)) continue;
        seen.add(self);
        const inside = slice.every(option =>
          option.values.some(v => hasOptionValues(variant, { [option.name]: v.value }))
        );
        if (!inside) continue;
        const held: Combination = {};
        for (const { name } of slice) held[name] = variant.option_values![name];
        found.add(combinationKey(held));
      }
    }

    return found;
  }

  /**
   * The switch that makes the combinations of added values on save, when they fit the limit;
   * otherwise how many they'd be and how many fit.
   */
  private __renderMakeNew(): TemplateResult | string {
    const { count, room } = this.__newCombinationsBy(this.form);
    if (!count) return '';

    if (count > room) {
      return html`
        <p class="text-s text-secondary" role="note" data-testid="make-new-too-many">
          ${this.t('make-new.too_many', { count, left: Math.max(0, room) })}
        </p>
      `;
    }

    return html`
      <foxy-internal-summary-control infer="" .label=${''} .helperText=${''}>
        <foxy-internal-switch-control
          infer="make-new"
          data-testid="make-new"
          helper-text-as-tooltip
          .getValue=${() => this.__makeNew}
          .setValue=${(value: boolean) => {
            this.__makeNew = value;
            this.__pendingChanged();
          }}
        >
        </foxy-internal-switch-control>
      </foxy-internal-summary-control>
    `;
  }

  /** The combinations the save makes, with what the last save couldn't do and the limit. */
  private __renderPending(): TemplateResult | string {
    if (!this.form.definition?.options?.length) return '';
    const pending = this.pendingCombinations;
    const failed = this.failedCombinations;
    const carry = pending.some(p => p.carry);
    const atLimit = this.variantLimitLeft <= 0;
    const tooMany = this.__saveAttempted && this.errors.includes('combinations:v8n_too_many');

    let limitNote: TemplateResult | string = '';
    if (tooMany) {
      limitNote = html`<p class="text-xs text-error" role="alert" data-testid="pending-too-many">
        ${this.t('pending-list.v8n_too_many')}
      </p>`;
    } else if (atLimit) {
      limitNote = html`<p class="text-s text-secondary" role="status" data-testid="pending-limit">
        ${this.t('pending-list.limit')}
      </p>`;
    }

    return html`
      ${failed.length || carry || atLimit || tooMany
        ? html`
            <div class="leading-s">
              ${failed.length
                ? html`<p class="text-xs text-error" role="alert" data-testid="pending-failed">
                    ${this.t('pending-list.failed', { list: failed.join('; ') })}
                  </p>`
                : ''}
              ${carry
                ? html`<p class="text-xs text-error" data-testid="pending-carry-warning">
                    ${this.t('pending-list.carry_warning')}
                  </p>`
                : ''}
              ${limitNote}
            </div>
          `
        : ''}
      ${pending.length
        ? html`
            <foxy-internal-async-list-control
              infer="pending-list"
              data-testid="pending-list"
              first=${PENDING_HREF}
              limit=${AdminProductForm.__VARIANTS_PAGE}
              item="foxy-admin-product-card"
              hide-create-button
              hide-delete-button
              wide
              .label=${this.t('pending-list.label', { count: pending.length })}
              .itemProps=${{ '.currencyCode': this.currencyCode }}
              .actions=${this.__pendingActions}
              .bulkActions=${this.__pendingBulkActions}
              @fetch=${this.__handlePendingFetch}
            >
            </foxy-internal-async-list-control>
          `
        : ''}
    `;
  }

  private readonly __pendingActions: SwipeAction<Data>[] = [
    {
      theme: 'contrast',
      state: 'idle',
      text: 'dont_make',
      onClick: (row: Data) => this.__dontMake([row.option_values ?? {}]),
    },
  ];

  private readonly __pendingBulkActions = [
    {
      name: 'dont_make',
      onClick: async (selection: Data[]): Promise<void> => {
        this.__dontMake(selection.map(row => row.option_values ?? {}));
      },
    },
  ];

  /** Answers the pending list from memory: a page of the combinations to make, or one of them. */
  private readonly __handlePendingFetch = (evt: Event) => {
    if (!(evt instanceof FetchEvent) || evt.defaultPrevented) return;
    const { url, method } = evt.request;
    if (!url.startsWith(PENDING_HREF)) return;
    evt.respondWith(Promise.resolve(this.__pendingResponse(new URL(url), method)));
  };

  private __pendingResponse(url: URL, method: string): Response {
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });
    const notFound = () => json({ message: 'Not found.' }, 404);
    if (method !== 'GET') return notFound();

    const rows = this.pendingCombinations.map(p => this.__pendingRow(p));
    const path = url.toString().split('?')[0];

    if (path !== PENDING_HREF) {
      const row = rows.find(row => row._links.self.href === path);
      return row ? json(row) : notFound();
    }

    const limit = Math.max(1, Number(url.searchParams.get('limit')) || 20);
    const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0);
    const page = rows.slice(offset, offset + limit);
    const at = (from: number) => {
      const link = new URL(url.toString());
      link.searchParams.set('limit', String(limit));
      link.searchParams.set('offset', String(from));
      return { href: link.toString() };
    };
    const last = Math.max(0, Math.floor((rows.length - 1) / limit) * limit);

    return json({
      _links: {
        self: { href: url.toString() },
        first: at(0),
        prev: at(Math.max(0, offset - limit)),
        next: at(offset + limit < rows.length ? offset + limit : offset),
        last: at(last),
      },
      _embedded: { 'fx:products': page },
      total_items: rows.length,
      returned_items: page.length,
      offset,
      limit,
    });
  }

  /** A combination to make, shaped as the variant it becomes, for a product card. */
  private __pendingRow(pending: PendingCombination) {
    const definition = this.form.definition;
    const options = definition?.options ?? [];
    const pattern = this.skuPattern || defaultSkuPattern(options);
    const image = definition?.images?.[0];
    const key = combinationKey(pending.values);
    return {
      _links: { self: { href: `${PENDING_HREF}/${encodeURIComponent(key)}` } },
      sku: skuForCombination(pattern, this.form.sku ?? '', options, pending.values),
      option_values: pending.values,
      product_type: 'variant',
      hidden: false,
      stock_level: null,
      stock_level_initial: null,
      variant_count: 0,
      definition: {
        name: definition?.name || this.__inherited?.name || '',
        ...(image ? { images: [image] } : {}),
      },
    };
  }

  /** Tells the pending list to load again when what it shows changes. */
  private __syncPendingList() {
    const definition = this.form.definition;
    const keys = this.pendingCombinations.map(p => combinationKey(p.values));
    // With none now or before, there's no list to tell.
    if (!keys.length && !this.__pendingSeen) return;
    const seen = JSON.stringify([
      keys,
      this.skuPattern,
      this.form.sku,
      definition?.name,
      definition?.images?.[0]?.src,
    ]);
    if (seen === this.__pendingSeen) return;
    this.__pendingSeen = keys.length ? seen : '';
    const source = 'https://nucleon.element/void';
    AdminProductForm.Rumour(this.group).share({ source, data: null, related: [PENDING_HREF] });
  }

  /** Who makes it, and how it's organized and listed. */
  private __renderCatalog(): TemplateResult {
    const inherited = this.__inherited;
    const categoryFrom = inheritedCategory(this.form.definition, this.parentProduct, this.data);

    return html`
      <foxy-internal-summary-control
        infer="general"
        data-testid="organization"
        .label=${''}
        .helperText=${''}
      >
        ${identifierRow(this, 'brand', inherited)}
        <foxy-internal-resource-picker-control
          layout="summary-item"
          first=${ifDefined(this.__itemCategoriesOf(this.data?._links['fx:store']?.href))}
          infer="category"
          helper-text-as-tooltip
          item="foxy-item-category-card"
          placeholder=${ifDefined(
            categoryFrom
              ? this.t(`general.category.from_${categoryFrom.from}`, {
                  category: this.__categories.get(categoryFrom.code)?.name ?? categoryFrom.code,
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
          .itemProps=${{ '.indent': true }}
          item="foxy-admin-product-collection-card"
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
              item="foxy-admin-product-tag-card"
              form="foxy-admin-product-tag-form"
              alert
            >
            </foxy-internal-async-list-control>
          `}
    `;
  }

  /**
   * What waits for the first save, so the short form doesn't look like all there is. An info
   * notice, as the template config form's.
   */
  private __renderNewProductNote(): TemplateResult {
    const isTemplate = this.form.product_type === 'template';

    return html`
      <div
        role="note"
        class="pd-note flex items-start rounded bg-primary-10 text-body leading-s"
        data-testid="new-product-note"
      >
        ${svg`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" class="flex-shrink-0 text-primary"><path fill-rule="evenodd" d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-7-4a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM9 9a.75.75 0 0 0 0 1.5h.253a.25.25 0 0 1 .244.304l-.459 2.066A1.75 1.75 0 0 0 10.747 15H11a.75.75 0 0 0 0-1.5h-.253a.25.25 0 0 1-.244-.304l.459-2.066A1.75 1.75 0 0 0 9.253 9H9Z" clip-rule="evenodd" /></svg>`}
        <p>${this.t(isTemplate ? 'new_template_note' : 'new_product_note')}</p>
      </div>
    `;
  }

  /** How many of the product's variants are low or out of stock; null until counted. */
  get variantStock(): VariantStock | null {
    return this.__variantStock;
  }

  /** The section's description, then such as "2 low stock · 1 out of stock" when there are any. */
  private get __variantsHelperText(): string {
    const stock = this.__variantStock;
    const counts = [
      stock?.low ? this.t('sections.variants.summary_low', { count: stock.low }) : '',
      stock?.out ? this.t('sections.variants.summary_out', { count: stock.out }) : '',
    ].filter(Boolean);
    return [this.t('sections.variants.description'), counts.join(' \u00b7 ')]
      .filter(Boolean)
      .join(' ');
  }

  /** The options as last saved, which the variants were made from. */
  get savedOptions(): ProductOption[] {
    return compiledOrOwn(this.data, 'options') ?? [];
  }

  /**
   * The variants the save will delete: those using an option or a value the edited options no
   * longer have, and all of them when an option is added. Known once Save has looked them up.
   */
  get variantsToDelete(): Data[] {
    return this.__lookupFor(this.form)?.deleted ?? [];
  }

  /** Whether there are combinations to make on save. */
  private get __hasPendingVariantChanges(): boolean {
    return this.pendingCombinations.length > 0;
  }

  /** Whether the product has changes that aren't saved, queued images and combinations to make included. */
  get hasChanges(): boolean {
    return (
      // The form's first update is sent while it is still being constructed.
      (this.__queuedImages ?? []).length > 0 ||
      this.__pendingBy(this.form ?? {}).length > 0 ||
      this.in({ idle: { snapshot: 'dirty' } }) ||
      this.in({ idle: { template: 'dirty' } })
    );
  }

  updated(changes: Map<keyof this, unknown>): void {
    super.updated(changes);
    // A save leaves what it couldn't do pending on a clean form, and the pattern is checked with them.
    if (
      (this.__hasPendingVariantChanges && this.in({ idle: { snapshot: 'clean' } })) ||
      changes.has('skuPattern')
    ) {
      this.__syncPendingEdit();
    }
    keepFromAutofill(this.renderRoot);
    // The dialog draws outside the form, so it redraws only when told to.
    if (this.__addDialog?.open) this.__addDialog.requestUpdate();
    this.__syncTemplate();
    this.__syncVariantCounts();
    this.__syncPendingList();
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
   * The combinations a save will make: those of values added to the options while the switch is
   * on, those added one by one, and, once Save has looked up the variants a change to the
   * options deletes, those re-made from them.
   */
  get pendingCombinations(): readonly PendingCombination[] {
    return this.__pendingBy(this.form);
  }

  /** Whether the save is making combinations. */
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
    // Pending changes belong to the product they were made on, and so do the counts they use.
    const before = super.data?._links?.self?.href ?? null;
    const changed = (value?._links?.self?.href ?? null) !== before;
    if (changed) {
      this.__clearPending();
      this.__resetVariantCounts();
      this.__saveAttempted = false;
    }
    super.data = value;
  }

  /**
   * How many more variants the product can have after the save, which is the limit less those
   * that stay and those to make. Until Save looks them up, the variants an edit deletes are
   * counted from the removed values' counts, and those it re-makes aren't known.
   */
  get variantLimitLeft(): number {
    return this.__variantLimitLeftBy(this.form);
  }

  // Validation runs inside the state machine, so these read only the form they're given and fields.
  private __pendingBy(form: Partial<Data>, withNew = true): PendingCombination[] {
    const declined = new Set(this.__declined ?? []);
    const looked = this.__lookupFor(form)?.remade ?? [];
    const remadeKeys = new Set(looked.map(p => combinationKey(p.values)));
    // A tick made before Save looked the variants up doesn't know what they carry, so a re-make
    // of the same combination wins over it.
    const ticked = (this.__ticked ?? []).filter(
      p =>
        p.carry ||
        declined.has(combinationKey(p.values)) ||
        !remadeKeys.has(combinationKey(p.values))
    );
    const taken = new Set(ticked.map(p => combinationKey(p.values)));
    const take = (list: PendingCombination[]) =>
      list.filter(({ values }) => {
        const key = combinationKey(values);
        if (declined.has(key) || taken.has(key)) return false;
        taken.add(key);
        return true;
      });
    const remade = take(looked);
    const makeNew = withNew && (this.__makeNew ?? true);
    const made = makeNew ? take(this.__newCombinationsBy(form).list) : [];
    return [...remade, ...made, ...ticked];
  }

  /** Whether the product makes variants: not a variant, nor a template. */
  private __makesVariants(form: Partial<Data>): boolean {
    const type = form.product_type ?? this.data?.product_type;
    return type !== 'template' && !this.__isVariantForm(form);
  }

  /**
   * The combinations of the values the edit adds to the options, and how many there are: every
   * combination on a product with no saved options. A renamed value isn't new, since its variants
   * are re-made instead. They are built only when they fit the limit left, `room`.
   */
  private __newCombinationsBy(form: Partial<Data>): {
    count: number;
    room: number;
    list: PendingCombination[];
  } {
    // Options being edited may have no values yet, or a value not typed in.
    const named = (options: ProductOption[] = []) =>
      options.map(o => ({
        ...o,
        values: (o.values ?? []).filter(v => typeof v?.value === 'string'),
      }));
    const edited = named(form.definition?.options ?? undefined);
    if (!edited.length || !this.__makesVariants(form)) return { count: 0, room: 0, list: [] };

    const saved = withRenames(named(this.__savedDefinitionOptions), edited);
    // The variants the edit keeps, and what else is pending, leave this much room.
    const kept = (form.variant_count ?? 0) - this.__deletedByEdit(form);
    const room = LIMITS.variants - kept - this.__pendingBy(form, false).length;
    const key = JSON.stringify([saved, edited, room]);
    const memo = this.__newMemo;
    const count = newCombinationCount(saved, edited);
    if (memo?.key === key) return { count, room, list: memo.list };

    const fits = count > 0 && count <= room;
    const list = fits ? newCombinations(saved, edited).map(values => ({ values })) : [];
    this.__newMemo = { key, list };
    return { count, room, list };
  }

  private __variantLimitLeftBy(form: Partial<Data>): number {
    const count = form.variant_count ?? 0;
    const lookup = this.__lookupFor(form);
    const pending = this.__pendingBy(form).length + (lookup?.tooMany ?? 0);
    const deleted = lookup ? lookup.deleted.length : this.__deletedByEdit(form);
    return LIMITS.variants - (count - deleted) - pending;
  }

  /**
   * How many variants an edit of the options deletes, before Save looks them up: every one when
   * it adds or takes away an option, otherwise those using the values it removes, as counted
   * (not known yet counts as none). A variant using two removed values counts twice, up to all.
   */
  private __deletedByEdit(form: Partial<Data>): number {
    const count = form.variant_count ?? 0;
    if (!count || !this.__affectsVariants(form)) return 0;
    if (this.__changesOptions(form)) return count;
    const counts = this.__variantCounts ?? new Map<string, number | null>();
    const removed = this.__removedValues(form)
      .map(([option, value]) => counts.get(`${option}\u0000${value}`) ?? 0)
      .reduce((sum, n) => sum + n, 0);
    return Math.min(removed, count);
  }

  /** The options as last saved, which the variants were made from and the edit is compared with. */
  private get __savedDefinitionOptions(): ProductOption[] {
    return this.data?.definition?.options ?? [];
  }

  /** Whether the edit adds or takes away an option. */
  private __changesOptions(form: Partial<Data>): boolean {
    const saved = this.__savedDefinitionOptions;
    const edited = form.definition?.options ?? [];
    return (
      edited.some(e => !saved.some(s => s.name === e.name)) ||
      saved.some(s => !edited.some(e => e.name === s.name))
    );
  }

  /** The saved values, by option, that an option the edit keeps no longer has: removed or renamed. */
  private __removedValues(form: Partial<Data>): [string, string][] {
    const saved = this.__savedDefinitionOptions;
    const removed: [string, string][] = [];
    for (const option of form.definition?.options ?? []) {
      const was = saved.find(o => o.name === option.name);
      for (const { value } of was?.values ?? []) {
        if (!findValue(option.values ?? [], value)) removed.push([option.name, value]);
      }
    }
    return removed;
  }

  /** Whether saving the edit deletes or re-makes variants, so Save looks them up first. */
  private __affectsVariants(form: Partial<Data>): boolean {
    // The count can lag behind the variants, so the link decides, not the count.
    if (!this.data?._links['fx:product_variants']?.href) return false;
    return this.__changesOptions(form) || this.__removedValues(form).length > 0;
  }

  private __lookupKey(form: Partial<Data>): string {
    return JSON.stringify([this.__savedDefinitionOptions, form.definition?.options ?? []]);
  }

  /** What Save looked up, if it was for these options. */
  private __lookupFor(form: Partial<Data>): SaveLookup | null {
    const lookup = this.__lookup;
    return lookup && lookup.key === this.__lookupKey(form) ? lookup : null;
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
    if (
      !this.__hasPendingVariantChanges &&
      this.__pendingEdit &&
      this.in({ idle: { snapshot: 'dirty' } })
    ) {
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
    this.__makeNew = true;
    this.__addPicks = {};
    this.__addResult = null;
    this.__lookup = null;
    this.skuPattern = '';
    this.failedCombinations = [];
  }

  /** Makes a combination on save. Does nothing past the limit. One that has a variant already counts as made. */
  tickCombination(values: Combination): void {
    this.tickCombinations([values]);
  }

  /** Makes each combination on save, all or none: none if they'd take the product past the limit. */
  tickCombinations(list: Combination[]): void {
    const options = this.form.definition?.options ?? [];
    const pending = new Set(this.pendingCombinations.map(p => combinationKey(p.values)));
    const wanted = new Map<string, Combination>();

    for (const values of list) {
      const declared = declaredCombination(options, values);
      const key = declared && combinationKey(declared);
      if (declared && key && !pending.has(key)) wanted.set(key, declared);
    }

    if (wanted.size === 0 || wanted.size > this.variantLimitLeft) return;

    // One no longer declined may be made again on its own, with what it carries.
    this.__declined = this.__declined.filter(key => !wanted.has(key));
    const now = new Set(this.__pendingBy(this.form).map(p => combinationKey(p.values)));
    this.__ticked = [
      ...this.__ticked,
      ...[...wanted].filter(([key]) => !now.has(key)).map(([, values]) => ({ values })),
    ];
    this.__pendingChanged();
  }

  /** Stops making a combination on save. */
  untickCombination(values: Combination): void {
    this.__dontMake([values]);
  }

  /** Stops making the combinations on save, until a value they use changes. */
  private __dontMake(list: Combination[]) {
    const keys = new Set(list.map(values => combinationKey(values)));
    this.__ticked = this.__ticked.filter(p => !keys.has(combinationKey(p.values)));
    const still = this.__pendingBy(this.form)
      .map(p => combinationKey(p.values))
      .filter(key => keys.has(key) && !this.__declined.includes(key));
    if (still.length) this.__declined = [...this.__declined, ...still];
    this.__pendingChanged();
  }

  /**
   * Applies an edit, then drops the ticks it leaves pointing at values that are gone, and forgets
   * not making a combination once a value it uses changes.
   */
  edit(changes: Partial<Data>): void {
    if (Object.keys(changes).length) this.__pendingEdit = false;
    super.edit(changes);
    // The form's first edit comes while it is still being constructed.
    if (!this.__ticked) return;
    const options = this.form.definition?.options ?? [];
    this.__ticked = this.__ticked.flatMap(tick => {
      const values = declaredCombination(options, tick.values);
      return values ? [{ ...tick, values }] : [];
    });
    const declined = this.__declined.filter(key => isDeclaredKey(options, key));
    if (declined.length !== this.__declined.length) this.__declined = declined;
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

  /** Drops the unsaved changes, queued files, ticked combinations and the SKU pattern included. */
  undo(): void {
    for (const image of this.__queuedImages ?? []) URL.revokeObjectURL(image.preview);
    this.__queuedImages = [];
    this.__clearPending();
    this.failedImageUploads = [];
    super.undo();
  }

  /** Drops every unsaved change. */
  discard(): void {
    this.__deleteConfirmed = [];
    this.__saveAttempted = false;
    this.undo();
    this.dispatchEvent(new CustomEvent('update'));
  }

  /**
   * Saves the product. When the edit deletes or re-makes variants, looks them up first, then
   * asks, and saves once the merchant agrees. With only combinations to make left, saves just those.
   */
  submit(reportValidity = true): void {
    this.__saveAttempted = true;
    if (this.__savingCombinations || this.__lookingUp) return;
    // The SKU pattern isn't an edit, so it's checked again here.
    this.__syncPendingEdit();

    if (!this.__affectsVariants(this.form)) return super.submit(reportValidity);

    // Errors other than those the lookup settles refuse the save without one.
    const settled = ['options:v8n_confirm_delete', 'combinations:v8n_too_many'];
    if (this.errors.some(error => !settled.includes(error))) return super.submit(reportValidity);

    const lookup = this.__lookupFor(this.form);
    if (!lookup) return void this.__lookUp(reportValidity);

    // Past the limit, validation refuses the save, so there's nothing to ask about yet.
    if (this.variantLimitLeft < 0) return super.submit(reportValidity);
    if (this.errors.includes('options:v8n_confirm_delete')) return void this.__askToDelete();

    super.submit(reportValidity);
  }

  /** Looks up what the edit deletes and re-makes, then carries on with the save. */
  private async __lookUp(reportValidity: boolean) {
    const opener = focusedElement();
    const form = this.form;
    const key = this.__lookupKey(form);
    const saved = this.__savedDefinitionOptions;
    const edited = form.definition?.options ?? [];
    let list: Data[];

    this.__lookingUp = true;
    if (this.status?.key === 'variants_lookup_failed') this.status = null;
    try {
      list = await this.__affectedVariants(form);
    } catch {
      // Without them it can't tell what the save deletes, so nothing is saved.
      this.status = { key: 'variants_lookup_failed', type: 'error' };
      return;
    } finally {
      this.__lookingUp = false;
    }

    // An edit made meanwhile needs a lookup of its own.
    if (this.__lookupKey(this.form) !== key) return;

    const variants = { options: saved, list };
    const adding = addsOption(variants, edited);
    const added = edited.filter(e => !saved.some(s => s.name === e.name));
    // Each variant grows into one combination per added option, or none when an option is taken
    // away; too many to build refuses the save.
    const removing = saved.some(s => !edited.some(e => e.name === s.name));
    const count = removing ? 0 : list.length * (added.length ? countCombinations(added) : 1);
    const sources = new Map<Data, string[]>();
    const tooMany = count > LIMITS.variants;
    const shown = (this.__makeNew ?? true) && this.__newCombinationsBy(form).list.length > 0;
    this.__lookup = {
      key,
      adding,
      deleted: variantsToDelete(variants, edited),
      remade: tooMany ? [] : remadeCombinations(variants, edited, sources),
      tooMany: tooMany ? count : 0,
      sources,
    };

    // Validation reads the lookup, and only runs on an edit.
    this.edit({});
    if (this.variantLimitLeft < 0) return super.submit(reportValidity);
    // The re-makes can leave no room for the new combinations the merchant saw, which then show
    // the too-many note instead; saving without them, behind the confirmation, would hide that.
    if (shown && !this.__newCombinationsBy(this.form).list.length) return;
    if (this.errors.includes('options:v8n_confirm_delete')) {
      return void this.__askToDelete(opener);
    }
    super.submit(reportValidity);
  }

  /**
   * The variants an edit of the options deletes or re-makes, as they are now: every one when it
   * adds or takes away an option; otherwise those using a value it removes or renames, one
   * lookup per value. A lookup by value can match more than the value, so each one found is
   * checked to hold it.
   */
  private async __affectedVariants(form: Partial<Data>): Promise<Data[]> {
    const href = this.data?._links['fx:product_variants']?.href;
    if (!href) return [];
    const load = async (url: string) =>
      (await loadAllProducts(url, page => this._fetch(page))).filter(v => !v.deleted_at);
    if (this.__changesOptions(form)) return load(href);

    const found = new Map<string, Data>();
    for (const [option, value] of this.__removedValues(form)) {
      const values = { [option]: value };
      const url = new URL(href);
      url.searchParams.set('option_values', optionValuesPattern(values));
      for (const variant of await load(url.toString())) {
        if (hasOptionValues(variant, values)) found.set(variant._links.self.href, variant);
      }
    }

    return [...found.values()];
  }

  connectedCallback(): void {
    super.connectedCallback();
    this.__slotObserver.observe(this, { childList: true });
    // A variant changed, added or deleted in its own dialog changes what the
    // options here can remove, and what's still missing.
    this.__untrackVariants = AdminProductForm.Rumour(this.group).track(update => {
      const href = this.data?._links['fx:product_variants']?.href;
      if (!href || this.__sharingVariants) return;
      // Without the variants at hand, a page with none is enough to tell a share of their link.
      const page = { _links: { self: { href } }, _embedded: { 'fx:products': [] } };
      try {
        if (update(page) !== page) this.__refreshVariantCounts();
      } catch {
        this.__refreshVariantCounts();
      }
    });
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.__slotObserver.disconnect();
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
      AdminProductForm.Rumour(this.group).share({ source, data: null, related: [href] });
    } finally {
      this.__sharingVariants = false;
    }
    this.__refreshVariantCounts();
  }

  /**
   * Forgets the counts of the variants, which are asked for again, and what Save looked up,
   * and reads the product again.
   */
  private __refreshVariantCounts() {
    const href = this.data?._links['fx:product_variants']?.href;
    if (href) {
      for (const key of [...variantStockCache.keys()]) {
        if (key.startsWith(`${href} `)) variantStockCache.delete(key);
      }
    }
    this.__resetVariantCounts();
    this.__lookup = null;
    this.requestUpdate();

    // A save in progress can't be refreshed, and its own response has the old count.
    if (this.in('idle')) return this.refresh();
    if (this.__refreshWhenIdle) return;
    const refresh = () => {
      if (!this.in('idle')) return;
      this.removeEventListener('update', refresh);
      this.__refreshWhenIdle = null;
      this.refresh();
    };
    this.__refreshWhenIdle = refresh;
    this.addEventListener('update', refresh);
  }

  /** Counts the variants using values the options editor removed in its copy, which the form has not seen yet. */
  countVariantsUsing(keys: string[]): void {
    if (keys.join('\n') === this.__draftRemoved.join('\n')) return;
    this.__draftRemoved = keys;
    this.requestUpdate();
  }

  private __resetVariantCounts() {
    this.__variantStock = null;
    this.__variantStockKey = '';
    this.__variantCounts = new Map();
    this.__countsEpoch++;
  }

  /** Asks for the counts the form shows, once for each thing they depend on. */
  private __syncVariantCounts() {
    const data = this.data;
    const href = data?._links?.['fx:product_variants']?.href;
    const type = data?.product_type;
    if (!data || !href || type === 'variant' || type === 'template') return;

    const epoch = this.__countsEpoch;
    const stockKey = `${href} ${this.lowStockThreshold}`;
    if (data.variant_count && stockKey !== this.__variantStockKey) {
      this.__variantStockKey = stockKey;
      loadVariantStock(href, this.lowStockThreshold, url => this._fetch(url)).then(stock => {
        if (epoch !== this.__countsEpoch || stockKey !== this.__variantStockKey) return;
        this.__variantStock = stock;
      });
    }

    // Only for the values an edit removes, one request each.
    const wanted = new Map<string, string>();
    for (const [option, value] of this.__removedValues(this.form)) {
      wanted.set(`${option}\u0000${value}`, optionValuesPattern({ [option]: value }));
    }

    for (const key of this.__draftRemoved) {
      const [option, value] = key.split('\u0000');
      wanted.set(key, optionValuesPattern({ [option]: value }));
    }

    const counts = new Map([...this.__variantCounts].filter(([key]) => wanted.has(key)));
    let changed = counts.size !== this.__variantCounts.size;
    for (const [key, pattern] of wanted) {
      if (counts.has(key)) continue;
      changed = true;
      counts.set(key, null);
      const url = new URL(href);
      url.searchParams.set('limit', '1');
      url.searchParams.set('option_values', pattern);
      this._fetch<{ total_items: number }>(url.toString())
        .then(page => page.total_items)
        .catch(() => null)
        .then(count => {
          if (epoch !== this.__countsEpoch || !this.__variantCounts.has(key)) return;
          this.__variantCounts = new Map(this.__variantCounts).set(key, count);
        });
    }
    if (changed) this.__variantCounts = counts;
  }

  /**
   * The weight unit of the product's item category, such as "lb", shown after the weight:
   * the store's default category's without one of its own; unknown, null.
   */
  private get __weightUnit(): string | null {
    const inherited = inheritedCategory(this.form.definition, this.parentProduct, this.data);
    const code = this.form.definition?.category_code || inherited?.code || 'DEFAULT';
    return WEIGHT_UNITS[this.__categories.get(code)?.default_weight_unit ?? ''] ?? null;
  }

  /** A section of the form; `titled` false leaves out its title and description. */
  private __renderSection(key: SectionKey, body: TemplateResult, titled = true) {
    return html`
      <foxy-internal-summary-control
        infer=""
        layout="section"
        class="pd-section ${this.hiddenSelector.matches(key, true) ? 'pd-section-hidden' : ''}"
        data-testid="section-${key}"
        label=${titled ? this.t(`sections.${key}.title`) : ''}
        helper-text=${titled ? this.t(`sections.${key}.description`) : ''}
      >
        ${body}
      </foxy-internal-summary-control>
    `;
  }

  /** A section whose body isn't built at all while it's hidden. */
  private __renderUnlessHidden(key: SectionKey, body: () => TemplateResult, titled = true) {
    return this.hiddenSelector.matches(key, true) ? '' : this.__renderSection(key, body(), titled);
  }

  /** The dialog that asks before a save deletes variants. */
  private get __deleteDialog(): InternalAdminProductFormDialog | null {
    return this.renderRoot.querySelector('[data-testid="delete-confirmation"]');
  }

  /** Opens the dialog that asks before the save deletes variants, unless it's open. */
  private async __askToDelete(opener = focusedElement()) {
    this.requestUpdate();
    await this.updateComplete;
    const dialog = this.__deleteDialog;
    if (dialog && !dialog.open) await dialog.show(opener);
  }

  private __renderDeleteConfirmation(): TemplateResult {
    const all = this.variantsToDelete;
    const sources = this.__lookupFor(this.form)?.sources ?? new Map<Data, string[]>();
    const pending = this.pendingCombinations;
    const pendingKeys = new Set(pending.map(p => combinationKey(p.values)));

    return renderDeleteConfirmation({
      t: (key, options) => this.t(key, options),
      all,
      // A variant is re-made when a combination that replaces it is still going to be made.
      remadeFrom: all.filter(v => sources.get(v)?.some(key => pendingKeys.has(key))),
      remadeTo: pending.filter(p => p.remade).length,
      onCancel: () => {
        // The variants may change before the next Save, which looks them up again.
        this.__lookup = null;
        void this.__deleteDialog?.hide(true);
      },
      onConfirm: () => {
        this.__deleteConfirmed = all.map(variant => variant.sku);
        // Validation reads the agreement, and only runs on an edit.
        this.edit({});
        this.submit();
        void this.__deleteDialog?.hide();
      },
    });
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

  private __uploadTo(createUploadUrl: string, file: File): Promise<string> {
    return uploadImage((href, init) => this._fetch(href, init), createUploadUrl, file);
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
    const id = String(getResourceId(this.data._links.self.href));
    return withParams(products, { inherit_from_id: id });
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
    return compiledOrOwn(this.parentProduct, 'options') ?? [];
  }

  /** The option values whose price changes the currencies control checks: a variant's own, or all of a parent's. */
  private get __pricedOptionValues(): ProductOptionValue[] {
    if (!this.__isVariant) {
      return this.form.definition?.options?.flatMap(option => option.values) ?? [];
    }
    return this.__parentOptions.flatMap(option => {
      const chosen = this.form.option_values?.[option.name]?.toLowerCase();
      return option.values.filter(v => v.value.toLowerCase() === chosen);
    });
  }

  /** The currencies the product has prices in, which its price changes can be set for. */
  private get __priceCodes(): string[] {
    return savedCodes(effectivePricing(this.form.definition, this.__inherited));
  }

  private get __inheritedModifiers(): ProductModifier[] {
    return inheritedModifiers(this.parentProduct);
  }

  // Stored as declared on the parent; matched case-insensitively.
  private __getOptionValue(option: ProductOption): string | undefined {
    return findValue(option.values, this.form.option_values?.[option.name])?.value;
  }

  private __setOptionValue(option: ProductOption, value: string) {
    const values: Record<string, string> = {};
    for (const { name } of this.__parentOptions) {
      const current = name === option.name ? value : this.form.option_values?.[name];
      if (current) values[name] = current;
    }
    this.edit({ option_values: values });
  }

  /** Whether the other currencies row is left out, and with it the loading of the currencies. */
  private get __currenciesHidden(): boolean {
    return (
      this.hiddenSelector.matches('other-currencies', true) ||
      this.hiddenSelector.matches('general:other-currencies', true)
    );
  }

  /** The store's template set currencies, when the form can look for them and shows them. */
  private __currenciesOf(storeHref: string | undefined): TemplateSetCurrencies | null {
    if (!storeHref || !this.localeCodes || this.__currenciesHidden) return null;

    const templateSets = `${storeHref}/template_sets`;
    // The same source while its inputs are the same, so a save doesn't reload it.
    const key = JSON.stringify([templateSets, this.localeCodes, this.currencyCode]);
    if (this.__currencies && key === this.__currenciesKey) return this.__currencies;
    this.__currenciesKey = key;

    return new TemplateSetCurrencies({
      templateSets,
      localeCodes: this.localeCodes,
      storeCurrency: this.currencyCode,
      fetch: url => super._fetch(url),
      onChange: () => this.requestUpdate(),
    });
  }

  /** Field placeholders show what an empty field inherits. */
  private get __inherited(): ProductDefinition | undefined {
    return inheritedDefinition(this.parentProduct);
  }

  protected async _sendGet(): Promise<Data> {
    const product = await super._sendGet();

    // super._fetch, so the requests go through NucleonElement's fetch event and
    // the demo router can answer them. All are best-effort: without them the
    // form only loses placeholders or names.
    const parentHref = product?._links?.['fx:parent_product']?.href;
    const storeHref = product?._links?.['fx:store']?.href;
    const collectionsHref = this.__collectionsHref;
    const categoriesHref = this.__itemCategoriesOf(storeHref);
    const [parent, collections, categories] = await Promise.all([
      parentHref ? super._fetch<Data>(parentHref).catch(() => null) : null,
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
    this.__currencies = this.__currenciesOf(storeHref);
    this.__collectionTrails = new Map(collectionTree(collections).map(c => [c.path, c.trail]));
    this.__categories = new Map(
      (categories as Resource<Rels.ItemCategory>[]).map(c => [c.code, c])
    );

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
    await this.__savePending(result, pending);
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
   * Saves the product's changes, and the combinations to make with them. Adding an option to a
   * product with variants deletes them all first, since the API refuses it otherwise; the
   * combinations they grow into are made after the product is saved. The API itself deletes
   * the variants using a value the save removes.
   */
  protected async _sendPatch(edits: Partial<Data>): Promise<Data> {
    // Read before the save, which changes the options these come from.
    const pending = this.pendingCombinations;
    const lookup = this.__lookupFor(this.form);
    const affects = this.__affectsVariants(this.form);
    const live = lookup?.adding ? lookup.deleted : [];
    const ticked = this.__ticked;

    const deleted: Data[] = [];
    let product: Data;

    try {
      for (const variant of live) {
        await this._fetch(variant._links.self.href, { method: 'DELETE' });
        deleted.push(variant);
      }
      // Confirming a deletion is an empty edit, which leaves nothing of the product's to save.
      product = Object.keys(edits).length ? await super._sendPatch(edits) : this.data!;
    } catch (err) {
      // Nothing is saved yet, so the save fails. What the deleted variants grow into stays
      // pending, with what they carry; the rest is looked up again on the next Save.
      if (deleted.length) {
        const keys = new Set(deleted.flatMap(variant => lookup?.sources.get(variant) ?? []));
        const tickedKeys = new Set(ticked.filter(p => p.carry).map(p => combinationKey(p.values)));
        const back = pending.filter(p => {
          const key = combinationKey(p.values);
          return p.remade && keys.has(key) && !tickedKeys.has(key);
        });
        const backKeys = new Set(back.map(p => combinationKey(p.values)));
        this.__ticked = [...back, ...ticked.filter(p => !backKeys.has(combinationKey(p.values)))];
        this.__deleteConfirmed = [];
        this.__shareVariantsChanged();
      }
      this.__lookup = null;
      throw err;
    }

    await this.__savePending(product, pending, affects);
    return product;
  }

  /**
   * Makes the pending combinations on a saved product, then tells the variants list and reads
   * the product again. Never throws, since the product is saved: what fails stays pending, and
   * the combinations that couldn't be made are named in `failedCombinations`. One the API
   * refuses because a variant has it already counts as made.
   */
  private async __savePending(
    product: Data,
    pending: readonly PendingCombination[],
    changed = false
  ): Promise<void> {
    this.__lookup = null;
    this.__saveAttempted = false;
    if (!changed && !pending.length) {
      this.__declined = [];
      this.failedCombinations = [];
      return;
    }

    const failed: PendingCombination[] = [];
    const href = product._links['fx:product_variants']?.href;
    const options = product.definition?.options ?? [];
    this.__savingCombinations = true;
    this.dispatchEvent(new CustomEvent('update'));

    try {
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
        } catch (err) {
          if (!(await isDuplicateCombination(err))) failed.push(combination);
        }
      }
    } finally {
      this.__savingCombinations = false;
    }

    this.__ticked = failed;
    this.__declined = [];
    this.__deleteConfirmed = [];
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
}

/**
 * Whether the API refused to make a variant because another has its option values already,
 * which it words as the values being "the same as the variant".
 */
async function isDuplicateCombination(err: unknown): Promise<boolean> {
  if (!(err instanceof Response)) return false;
  try {
    const body = await err.clone().json();
    const errors: { message?: string }[] = body?._embedded?.['fx:errors'] ?? [];
    return errors.some(error => !!error.message?.includes('are the same as the variant'));
  } catch {
    return false;
  }
}
