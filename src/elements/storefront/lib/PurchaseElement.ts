import { html, PropertyValues, TemplateResult } from 'lit-element';
import { ifDefined } from 'lit-html/directives/if-defined';
import { styleMap } from 'lit-html/directives/style-map';
import { analyticsDetail, analyticsItem } from './analytics';
import { cartUrl } from './catalog';
import { submitToCart } from './cart';
import {
  cartFields,
  chosenProduct,
  invalidModifiers,
  livePrice,
  modifierAmount,
  modifierValues,
  offeredModifiers,
  presetModifiers,
  purchasePrice,
  PurchaseState,
  quantityBounds,
} from './choices';
import { chooseKey } from './messages';
import {
  hasOptionControls,
  keepOffered,
  parseChoices,
  productOptions,
  ProductOption,
  valueStates,
} from './options';
import { formatPrice, productName } from './price';
import { ProductElement } from './ProductElement';
import { buttonText, priceContent, priceParts, productImage, stockNote } from './render';
import { BUTTON, INPUT, NOTE_TONES } from './styles';
import type { CatalogProduct, OptionValue, ProductModifier } from './types';

let instances = 0;

const ROWS = 'foxy-product-rows flex flex-col overflow-hidden rounded-field border border-option';
const ROW =
  'foxy-product-row flex items-center gap-s box-border px-m py-s bg-base text-header text-m cursor-pointer';
const PILL_VALUES = 'foxy-product-values flex flex-wrap gap-s';
const SWATCH_VALUES = 'foxy-product-values flex flex-wrap gap-m';
const PILL =
  'foxy-product-pill inline-flex items-center justify-center box-border h-m px-m rounded-s border border-option bg-base text-body text-m cursor-pointer';
const SWATCH =
  'foxy-product-swatch flex flex-col items-center gap-xs text-xs text-secondary cursor-pointer';
const STEP =
  'w-m h-field bg-contrast-5 text-secondary text-l leading-none cursor-pointer hover-bg-contrast-10 disabled-opacity-50 disabled-cursor-not-allowed';

type OptionStyle = 'buttons' | 'rows' | 'select';

/** The classes of the parts of a product's summary, which differ by element. */
export interface SummaryClasses {
  name: string;
  brand: string;
  price: string;
  note: string;
}

interface RadioItem {
  value: string;
  checked: boolean;
  disabled: boolean;
  choose: () => void;
  labelClass: string;
  label: TemplateResult | string;
}

/** A heading of `level` 1–6. */
export function heading(
  level: number,
  className: string,
  content: unknown,
  part = 'name'
): TemplateResult {
  switch (level) {
    case 1:
      return html`<h1 class=${className} part=${part}>${content}</h1>`;
    case 2:
      return html`<h2 class=${className} part=${part}>${content}</h2>`;
    case 3:
      return html`<h3 class=${className} part=${part}>${content}</h3>`;
    case 4:
      return html`<h4 class=${className} part=${part}>${content}</h4>`;
    case 5:
      return html`<h5 class=${className} part=${part}>${content}</h5>`;
    default:
      return html`<h6 class=${className} part=${part}>${content}</h6>`;
  }
}

/**
 * What the elements a shopper chooses and adds from share: the product's
 * brand, name, live price and stock, and the choices before the add: option
 * pickers (values with no variant left out, sold-out ones shown but not
 * choosable), the chosen variant's modifiers, quantity, and a button that
 * says what is still missing. The merchant's own content shows until the
 * product has loaded.
 *
 * The controls are a form with no `action`. The add itself is sent as a
 * form built in the page's light DOM, which 2.0's `foxycart.js` takes over as
 * it would any add-to-cart form, and the browser posts when 2.0 isn't on the page.
 */
export abstract class PurchaseElement extends ProductElement {
  static get storefrontAttributes(): string[] {
    return [...super.storefrontAttributes, 'value', 'label', 'heading-level', 'option-style'];
  }

  /** The product the shopper's choices are for; they start over for another. */
  protected purchased: CatalogProduct | null = null;

  protected state: PurchaseState = { choices: {}, variantSku: null, modifiers: {}, quantity: 1 };

  private __id = `foxy-product-${++instances}`;

  private __restart = false;

  private __showErrors = false;

  private __viewed = '';

  protected abstract readonly quantityStyle: 'stepper' | 'none';

  protected abstract readonly defaultHeadingLevel: number;

  /** Whether "In stock" is said, or only what's notable. */
  protected abstract readonly saysInStock: boolean;

  /** Preselected options, as a query string: `color=Black&size=M`. */
  get value(): string {
    return this.getAttribute('value') ?? '';
  }

  set value(value: string) {
    this.setAttribute('value', value);
  }

  get label(): string {
    return this.getAttribute('label') ?? '';
  }

  set label(value: string) {
    this.setAttribute('label', value);
  }

  /**
   * How a parent's options are offered: `buttons` (the default; swatches
   * for values with a colour or photo), `rows` (a list, each value with its
   * price) or `select` (drop-downs).
   */
  get optionStyle(): OptionStyle {
    const style = this.getAttribute('option-style');
    return style === 'rows' || style === 'select' ? style : 'buttons';
  }

  set optionStyle(value: OptionStyle) {
    this.setAttribute('option-style', value);
  }

  /** The name's heading level, 1–6. */
  get headingLevel(): number {
    const level = Number(this.getAttribute('heading-level'));
    return Number.isInteger(level) && level >= 1 && level <= 6 ? level : this.defaultHeadingLevel;
  }

  set headingLevel(value: number) {
    this.setAttribute('heading-level', String(value));
  }

  /** The product the choices so far add, if they name one. */
  get chosen(): CatalogProduct | undefined {
    return this.purchased ? chosenProduct(this.purchased, this.state) : undefined;
  }

  updated(changes: PropertyValues): void {
    super.updated(changes);
    const product = this.purchased;
    const store = this.storeDomain;
    if (!product || !store) return;
    const viewed = `${store}\n${product.sku}`;
    if (viewed === this.__viewed) return;
    this.__viewed = viewed;
    const { item, currency } = analyticsItem(product, this.locale, this.requestedCurrency);
    this.track('view_item', analyticsDetail([item], currency));
  }

  /** Everything around the controls, which `controls()` renders. */
  protected abstract layout(product: CatalogProduct): TemplateResult;

  protected attributeChanged(name: string): void {
    // A new `value` starts the shopper's choices over.
    if (name === 'value') this.__restart = true;
    super.attributeChanged(name);
  }

  protected renderContent(): TemplateResult {
    const product = this.product;
    const store = this.storeDomain;
    if (!store && this.started) {
      this.warn(`[Foxy] ${this.localName} needs a store attribute or a 2.0 loader.js on the page.`);
    }
    if (!product || !store) {
      this.purchased = null;
      return html`<slot></slot>`;
    }
    if (product !== this.purchased || this.__restart) this.__start(product);
    return this.layout(product);
  }

  /** One unit's price with the chosen modifiers; `null` until a variant is chosen. */
  protected get livePrice(): {
    price: number;
    listPrice: number | null;
    currency: string | null;
  } | null {
    return this.purchased ? livePrice(this.purchased, this.state, this.requestedCurrency) : null;
  }

  /** Brand, name, and the price and stock that follow the shopper's choices. */
  protected summary(
    product: CatalogProduct,
    classes: SummaryClasses
  ): {
    brand: TemplateResult | null;
    name: TemplateResult;
    price: TemplateResult;
    note: TemplateResult;
  } {
    const t = this.tr;
    const locale = this.locale;
    const brandClass = `foxy-product-brand ${classes.brand}`;
    const brand = product.definition.brand
      ? html`<p class=${brandClass} part="brand">${product.definition.brand}</p>`
      : null;
    const name = heading(
      this.headingLevel,
      `foxy-product-name ${classes.name}`,
      productName(product, locale)
    );

    const live = this.livePrice;
    const price = html`<p
      class=${`foxy-product-price ${classes.price}`}
      part="price"
      aria-live="polite"
    >
      ${live
        ? priceParts(live.price, live.listPrice, live.currency, locale, t)
        : priceContent(product, this.requestedCurrency, locale, t)}
    </p>`;

    const chosen = this.chosen;
    const stock = stockNote(chosen ?? product, this.look.lowStockThreshold, t);
    // Before a variant is chosen, only "sold out" is known of the product.
    const said =
      chosen || stock?.tone === 'notice'
        ? stock ?? (this.saysInStock ? { text: t('in_stock'), tone: 'success' as const } : null)
        : null;
    const note = html`<p
      class=${`foxy-product-note ${classes.note} ${
        said?.tone === 'notice' ? NOTE_TONES.notice : NOTE_TONES.success
      }`}
      part="note"
      data-tone=${ifDefined(said?.tone)}
      ?hidden=${!said}
    >
      ${said?.text ?? ''}
    </p>`;
    return { brand, name, price, note };
  }

  /** The shopper's choices and the add button, in a form of their own. */
  protected controls(choicesClass = ''): TemplateResult {
    const product = this.purchased!;
    const children: TemplateResult[] = [];

    if (hasOptionControls(product)) {
      productOptions(product).forEach((option, index) => {
        const style = this.optionStyle;
        if (
          style === 'select' ||
          (style === 'buttons' && this.__tooManyForButtons(option, index))
        ) {
          children.push(this.__optionSelect(option, index));
        } else if (style === 'rows') {
          children.push(this.__optionRows(option, index));
        } else {
          children.push(this.__optionPills(option, index));
        }
      });
    } else if (product._embedded?.variants?.length) {
      const variants = product._embedded.variants;
      children.push(
        this.optionStyle === 'rows' ? this.__variantRows(variants) : this.__variantSelect(variants)
      );
    }

    for (const modifier of offeredModifiers(product, this.state)) {
      children.push(
        modifier.type === 'text' ? this.__textModifier(modifier) : this.__selectModifier(modifier)
      );
    }

    return html`<form
      class="foxy-product-controls flex flex-col gap-m"
      part="controls"
      novalidate
      @submit=${this.__submit}
    >
      ${children.length
        ? // What there is to choose sits together, so a page can set it apart.
          html`<div
            class=${`foxy-product-choices flex flex-col gap-m ${choicesClass}`}
            part="choices"
          >
            ${children}
          </div>`
        : ''}
      ${this.__quantity()} ${this.__button()}
    </form>`;
  }

  private __start(product: CatalogProduct): void {
    this.__restart = false;
    this.__showErrors = false;
    this.purchased = product;
    const initial = parseChoices(this.value);
    const variants = product._embedded?.variants ?? [];
    const optionControls = hasOptionControls(product);
    this.state = {
      choices: optionControls ? keepOffered(product, initial) : {},
      variantSku:
        !optionControls && variants.length
          ? (variants.find(v => v.is_in_stock) ?? variants[0]).sku
          : null,
      modifiers: {},
      quantity: 1,
    };
    // `value` presets modifiers too, as a link's does.
    this.state.modifiers = presetModifiers(this.chosen ?? product, initial);
    this.__settle();
  }

  /** The currency the chosen product's amounts are in, or the parent's until one is chosen. */
  private get __currency(): string | null {
    return purchasePrice(this.chosen ?? this.purchased!, this.requestedCurrency).currency;
  }

  private __money(amount: number, currency = this.__currency): string {
    return formatPrice(amount, currency, this.locale);
  }

  /** Brings modifier values and quantity in line with the chosen product. */
  private __settle(): void {
    const { state } = this;
    const product = this.purchased!;
    state.modifiers = modifierValues(offeredModifiers(product, state), state.modifiers);
    const { min, max } = quantityBounds(this.chosen ?? product);
    state.quantity = Math.min(max, Math.max(min, state.quantity));
  }

  private __changed(settle = false): void {
    if (settle) this.__settle();
    this.requestUpdate();
  }

  private __choose(name: string, value: string): void {
    this.state.choices = keepOffered(this.purchased!, { ...this.state.choices, [name]: value });
    this.__changed(true);
  }

  /** More plain values than fit as buttons, such as a long list of sizes, go in a drop-down. */
  private __tooManyForButtons(option: ProductOption, index: number): boolean {
    const values = this.__optionStates(option, index);
    return values.length > 8 && !values.some(({ color, image }) => color || image);
  }

  private __optionStates(option: ProductOption, index: number) {
    const states = valueStates(this.purchased!, index, this.state.choices);
    const photos = this.__valuePhotos(option);
    return option.values
      .filter(({ value }) => states.get(value) !== 'missing')
      .map(value => ({
        ...value,
        image: value.image ?? photos.get(value.value),
        soldOut: states.get(value.value) === 'sold-out',
      }));
  }

  /**
   * Photos for an option's values, taken from the variants: each value's
   * is the first photo of a variant that has it. Only when every value
   * gets a different photo that isn't the product's, which is what says the
   * photos follow this option (a colour) and not another (a size).
   */
  private __valuePhotos(option: ProductOption): Map<string, OptionValue['image']> {
    const product = this.purchased!;
    const shared = product.definition.images?.[0]?.src;
    const photos = new Map<string, OptionValue['image']>();
    for (const { value } of option.values) {
      const photo = (product._embedded?.variants ?? []).find(
        variant => variant.option_values?.[option.name]?.toLowerCase() === value.toLowerCase()
      )?.definition.images?.[0];
      if (photo && photo.src !== shared) photos.set(value, photo);
    }
    const distinct = new Set(Array.from(photos.values()).map(photo => photo!.src)).size;
    return photos.size === option.values.length && distinct === photos.size ? photos : new Map();
  }

  /** A fieldset of visually hidden radios, each followed by its label. */
  private __radios(
    name: string,
    legend: TemplateResult | string,
    groupClass: string,
    items: RadioItem[],
    swatches = false
  ): TemplateResult {
    return html`<fieldset class="foxy-product-option flex flex-col min-w-0" part="option">
      <legend class="mb-s text-s font-medium text-body">${legend}</legend>
      <div class=${groupClass} ?data-swatches=${swatches}>
        ${items.map((item, index) => {
          const id = `${this.__id}-${name}-${index}`;
          // No field of this name reaches the cart: the cart form is built apart.
          return html`<input
              class="foxy-product-radio sr-only"
              type="radio"
              name=${`${this.__id}-${name}`}
              id=${id}
              .value=${item.value}
              .checked=${item.checked}
              ?disabled=${item.disabled}
              @change=${item.choose}
            /><label class=${item.labelClass} part="value" for=${id}>${item.label}</label>`;
        })}
      </div>
    </fieldset>`;
  }

  /** One row of a list: a photo or colour when there is one, the name, and what it costs. */
  private __row(
    text: string,
    media: { image?: OptionValue['image']; color?: string },
    price: string
  ): TemplateResult {
    const image = productImage(media.image, true, '', 'block w-full h-full object-cover');
    // Set as a style property, so a value that isn't a colour is ignored.
    const swatch =
      image || media.color
        ? html`<span
            class="foxy-product-row-media flex-none w-l h-l overflow-hidden rounded-s"
            aria-hidden="true"
            style=${styleMap(image ? {} : { backgroundColor: media.color! })}
            >${image ?? ''}</span
          >`
        : '';
    return html`${swatch}<span class="foxy-product-row-label flex-1 min-w-0">${text}</span>${price
        ? html`<span class="foxy-product-row-price flex-none font-medium text-header tabular-nums"
            >${price}</span
          >`
        : ''}`;
  }

  private __optionRows(option: ProductOption, index: number): TemplateResult {
    const t = this.tr;
    const values = this.__optionStates(option, index);
    const prices = values.map(({ value }) => this.__valuePrice(option, value));
    const showPrices = prices.every(price => price !== null);
    return this.__radios(
      option.name,
      option.label,
      ROWS,
      values.map((value, at) => ({
        value: value.value,
        checked: value.value === this.state.choices[option.name],
        disabled: value.soldOut,
        choose: () => this.__choose(option.name, value.value),
        labelClass: ROW,
        label: this.__row(
          value.soldOut ? t('value_sold_out', { label: value.label }) : value.label,
          value,
          showPrices ? prices[at]! : ''
        ),
      }))
    );
  }

  private __variantRows(variants: CatalogProduct[]): TemplateResult {
    const t = this.tr;
    return this.__radios(
      'variant',
      t('variant'),
      ROWS,
      variants.map(variant => {
        const name = variant.definition.name ?? variant.display_name ?? variant.sku;
        const { price, currency } = purchasePrice(variant, this.requestedCurrency);
        return {
          value: variant.sku,
          checked: variant.sku === this.state.variantSku,
          disabled: !variant.is_in_stock,
          choose: () => {
            this.state.variantSku = variant.sku;
            this.__changed(true);
          },
          labelClass: ROW,
          label: this.__row(
            variant.is_in_stock ? name : t('value_sold_out', { label: name }),
            {},
            price === null ? '' : this.__money(price, currency)
          ),
        };
      })
    );
  }

  private __optionPills(option: ProductOption, index: number): TemplateResult {
    const t = this.tr;
    const values = this.__optionStates(option, index);
    const chosen = values.find(({ value }) => value === this.state.choices[option.name]);
    const swatches = values.some(({ color, image }) => color || image);
    const legend = html`${option.label}
      <span class="foxy-product-hint font-normal text-secondary">${chosen?.label ?? ''}</span>`;

    return this.__radios(
      option.name,
      legend,
      swatches ? SWATCH_VALUES : PILL_VALUES,
      values.map(value => {
        const text = value.soldOut ? t('value_sold_out', { label: value.label }) : value.label;
        let label: TemplateResult | string = text;
        if (swatches) {
          // A colour says more than a photo at this size, so it comes first.
          const image = value.color
            ? null
            : productImage(value.image, true, '', 'block w-full h-full object-cover');
          label = html`<span
              class="foxy-product-swatch-ring block box-border w-l h-l p-xs rounded-full border-2 border-option bg-base"
              aria-hidden="true"
              ><span
                class="foxy-product-swatch-dot block w-full h-full overflow-hidden rounded-full"
                style=${styleMap(value.color ? { backgroundColor: value.color } : {})}
                >${image ?? ''}</span
              ></span
            ><span>${text}</span>`;
        }
        return {
          value: value.value,
          checked: value === chosen,
          disabled: value.soldOut,
          choose: () => this.__choose(option.name, value.value),
          labelClass: swatches ? SWATCH : PILL,
          label,
        };
      }),
      swatches
    );
  }

  private __field(
    id: string,
    label: string,
    control: TemplateResult,
    hint?: { text: string; tone?: 'notice' }
  ): TemplateResult {
    return html`<div class="foxy-product-field flex flex-col gap-xs" part="field">
      <label class="foxy-product-field-label text-s font-medium text-body" part="label" for=${id}
        >${label}${hint
          ? html` <span
              class=${`foxy-product-hint font-normal ${
                hint.tone ? NOTE_TONES.notice : 'text-secondary'
              }`}
              data-tone=${ifDefined(hint.tone)}
              >${hint.text}</span
            >`
          : ''}</label
      >
      ${control}
    </div>`;
  }

  /** "Choose a size": lowercased, as it sits mid-sentence. */
  private __missingLabel(option: ProductOption): string {
    const name = option.label.toLowerCase();
    return this.tr(chooseKey(name), { option: name });
  }

  private __optionSelect(option: ProductOption, index: number): TemplateResult {
    const t = this.tr;
    const id = `${this.__id}-${option.name}`;
    const offered = this.__optionStates(option, index);
    // A price beside each value only when each has one price and they differ.
    const prices = offered.map(({ value }) => this.__valuePrice(option, value));
    const showPrices = prices.every(price => price !== null) && new Set(prices).size > 1;
    const current = this.state.choices[option.name] ?? '';

    // The empty first item matches no value, so choosing it clears the choice.
    const select = html`<select
      class=${`${INPUT} w-full`}
      part="input"
      id=${id}
      @change=${(event: Event) =>
        this.__choose(option.name, (event.target as HTMLSelectElement).value)}
    >
      <option value="" .selected=${current === ''}>${this.__missingLabel(option)}</option>
      ${offered.map((value, at) => {
        let text = value.soldOut ? t('value_sold_out', { label: value.label }) : value.label;
        if (showPrices) text = t('value_price', { label: text, price: prices[at]! });
        return html`<option
          .value=${value.value}
          .selected=${value.value === current}
          ?disabled=${value.soldOut}
        >
          ${text}
        </option>`;
      })}
    </select>`;
    return this.__field(id, option.label, select);
  }

  /** The one price every variant with this value has, given the other choices, as text; else `null`. */
  private __valuePrice(option: ProductOption, value: string): string | null {
    const wanted: Record<string, string> = { ...this.state.choices, [option.name]: value };
    const prices = new Set(
      (this.purchased!._embedded?.variants ?? [])
        .filter(variant =>
          Object.keys(wanted).every(
            name => variant.option_values?.[name]?.toLowerCase() === wanted[name].toLowerCase()
          )
        )
        .map(variant => {
          const { price, currency } = purchasePrice(variant, this.requestedCurrency);
          return price === null ? null : this.__money(price, currency);
        })
    );
    const [price] = Array.from(prices);
    return prices.size === 1 ? price ?? null : null;
  }

  private __variantSelect(variants: CatalogProduct[]): TemplateResult {
    const t = this.tr;
    const id = `${this.__id}-variant`;
    const select = html`<select
      class=${`${INPUT} w-full`}
      part="input"
      id=${id}
      @change=${(event: Event) => {
        this.state.variantSku = (event.target as HTMLSelectElement).value;
        this.__changed(true);
      }}
    >
      ${variants.map(variant => {
        const name = variant.definition.name ?? variant.display_name ?? variant.sku;
        return html`<option
          .value=${variant.sku}
          .selected=${variant.sku === this.state.variantSku}
          ?disabled=${!variant.is_in_stock}
        >
          ${variant.is_in_stock ? name : t('value_sold_out', { label: name })}
        </option>`;
      })}
    </select>`;
    return this.__field(id, t('variant'), select);
  }

  private __modifierHint(
    modifier: ProductModifier,
    amount: number
  ): { text: string; tone?: 'notice' } | undefined {
    const t = this.tr;
    const price = this.__money(amount);
    if (modifier.required) {
      return {
        text: amount ? t('required_hint_price', { price }) : t('required_hint'),
        tone: 'notice',
      };
    }
    // An optional choice starts on a value, so only free text says it can be left empty.
    if (modifier.type === 'select') return undefined;
    return { text: amount ? t('optional_hint_price', { price }) : t('optional_hint') };
  }

  /** The error line under a modifier's control, shown after a refused add. */
  private __problem(modifier: ProductModifier): 'required' | 'too-long' | undefined {
    return this.__showErrors
      ? invalidModifiers(this.purchased!, this.state).get(modifier.name)
      : undefined;
  }

  private __error(modifier: ProductModifier, id: string): TemplateResult {
    const t = this.tr;
    const problem = this.__problem(modifier);
    let message = '';
    if (problem === 'required') message = t('required');
    else if (problem === 'too-long') message = t('too_long', { max: modifier.max_length ?? 255 });
    return html`<p
      class="foxy-product-error text-s text-error"
      part="error"
      id=${`${id}-error`}
      ?hidden=${!problem}
    >
      ${message}
    </p>`;
  }

  private __textModifier(modifier: ProductModifier): TemplateResult {
    const t = this.tr;
    const id = `${this.__id}-modifier-${modifier.name}`;
    const amount = modifierAmount(modifier, 'x', this.__currency);
    const max = modifier.max_length ?? 255;
    const value = this.state.modifiers[modifier.name] ?? '';
    const problem = this.__problem(modifier);
    const control = html`<input
        class=${`${INPUT} w-full`}
        part="input"
        id=${id}
        type="text"
        maxlength=${max}
        ?required=${Boolean(modifier.required)}
        placeholder=${ifDefined(modifier.max_length ? t('up_to', { max }) : undefined)}
        aria-invalid=${String(Boolean(problem))}
        aria-describedby=${ifDefined(problem ? `${id}-error` : undefined)}
        .value=${value}
        @input=${(event: Event) => {
          this.state.modifiers[modifier.name] = (event.target as HTMLInputElement).value;
          this.__changed();
        }}
      />${modifier.max_length
        ? html`<p class="foxy-product-counter text-xs text-secondary text-right">
            ${t('counter', { count: value.length, max })}
          </p>`
        : ''}${this.__error(modifier, id)}`;
    return this.__field(
      id,
      modifier.label || modifier.name,
      control,
      this.__modifierHint(modifier, amount)
    );
  }

  private __selectModifier(modifier: ProductModifier): TemplateResult {
    const t = this.tr;
    const id = `${this.__id}-modifier-${modifier.name}`;
    const current = this.state.modifiers[modifier.name] ?? '';
    const problem = this.__problem(modifier);
    // Only a required choice starts empty; an optional one has no "none"
    // unless the merchant declared one.
    const control = html`<select
        class=${`${INPUT} w-full`}
        part="input"
        id=${id}
        ?required=${Boolean(modifier.required)}
        aria-invalid=${String(Boolean(problem))}
        aria-describedby=${ifDefined(problem ? `${id}-error` : undefined)}
        @change=${(event: Event) => {
          this.state.modifiers[modifier.name] = (event.target as HTMLSelectElement).value;
          this.__changed();
        }}
      >
        ${modifier.required
          ? html`<option value="" .selected=${current === ''}>${t('choose')}</option>`
          : ''}
        ${(modifier.values ?? []).map(value => {
          const amount = modifierAmount(modifier, value.value, this.__currency);
          const label = value.label || value.value;
          return html`<option .value=${value.value} .selected=${value.value === current}>
            ${amount ? `${label} ${t('modifier_price', { price: this.__money(amount) })}` : label}
          </option>`;
        })}</select
      >${this.__error(modifier, id)}`;
    return this.__field(
      id,
      modifier.label || modifier.name,
      control,
      this.__modifierHint(modifier, 0)
    );
  }

  private __quantity(): TemplateResult | string {
    const t = this.tr;
    const { min, max } = quantityBounds(this.chosen ?? this.purchased!);
    if (this.quantityStyle === 'none' || max <= min) return '';

    const id = `${this.__id}-quantity`;
    const quantity = this.state.quantity;
    const set = (value: number) => {
      this.state.quantity = Math.min(max, Math.max(min, Math.round(value) || min));
      this.__changed();
    };
    const stepper = html`<div
      class="foxy-product-stepper flex items-stretch self-start overflow-hidden rounded-field border border-field"
      part="stepper"
    >
      <button
        class=${STEP}
        type="button"
        id=${`${id}-fewer`}
        aria-label=${t('quantity_decrease')}
        ?disabled=${quantity <= min}
        @click=${() => set(this.state.quantity - 1)}
      >
        −
      </button>
      <input
        class="box-border w-xl bg-field text-body text-m text-center"
        id=${id}
        inputmode="numeric"
        .value=${String(quantity)}
        @change=${(event: Event) => set(Number((event.target as HTMLInputElement).value))}
      />
      <button
        class=${STEP}
        type="button"
        id=${`${id}-more`}
        aria-label=${t('quantity_increase')}
        ?disabled=${quantity >= max}
        @click=${() => set(this.state.quantity + 1)}
      >
        +
      </button>
    </div>`;
    return this.__field(id, t('quantity'), stepper);
  }

  private __button(): TemplateResult {
    const t = this.tr;
    const product = this.purchased!;
    const { state } = this;
    const chosen = this.chosen;
    const missing = hasOptionControls(product)
      ? productOptions(product).find(({ name }) => state.choices[name] === undefined)
      : undefined;
    const price = this.livePrice;

    let text: TemplateResult | string;
    if (!product.is_in_stock || (chosen && !chosen.is_in_stock)) text = t('sold_out');
    else if (missing) text = this.__missingLabel(missing);
    else if (!chosen || !price) text = t('unavailable');
    else {
      text = buttonText(
        this.label || t('add_to_cart'),
        this.__money(Math.round(price.price * state.quantity * 100) / 100)
      );
    }

    return html`<button
      class=${`${BUTTON} foxy-product-add w-full`}
      part="button"
      type="submit"
      id=${`${this.__id}-add`}
      ?disabled=${!chosen || !chosen.is_in_stock || !price}
    >
      ${text}
    </button>`;
  }

  private __submit = async (event: Event): Promise<void> => {
    event.preventDefault();
    const product = this.purchased;
    const chosen = this.chosen;
    const store = this.storeDomain;
    if (!product || !store || !chosen?.is_in_stock) return;

    if (invalidModifiers(product, this.state).size) {
      this.__showErrors = true;
      this.requestUpdate();
      await this.updateComplete;
      this.renderRoot.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }

    const price = this.livePrice;
    if (price) {
      const { item } = analyticsItem(product, this.locale, this.requestedCurrency, {
        chosen,
        price: price.price,
        quantity: this.state.quantity,
      });
      this.addStarted(analyticsDetail([item], price.currency));
    }
    submitToCart(cartUrl(store), cartFields(product, this.state));
  };
}
