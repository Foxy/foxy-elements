import { CSSResultArray, html, PropertyValues, TemplateResult } from 'lit-element';
import { ifDefined } from 'lit-html/directives/if-defined';
import { styleMap } from 'lit-html/directives/style-map';
import { renderMarkdown } from '../lib/markdown';
import { ALL_KEYS, registerMessages } from '../lib/messages';
import { productDescription, productName } from '../lib/price';
import { PurchaseElement } from '../lib/PurchaseElement';
import { productImage } from '../lib/render';
import { splitSections, Section } from '../lib/sections';
import { productJsonLd } from '../lib/structured-data';
import {
  backdropStyles,
  baseStyles,
  CARD,
  controlStyles,
  pageStyles,
  PHOTO_MAX_HEIGHT,
} from '../lib/styles';
import type { CatalogProduct, ProductImage } from '../lib/types';

const NS = 'storefront-product-page';

registerMessages(NS, ALL_KEYS);

type DescriptionLayout = 'none' | 'tabs' | 'accordion' | 'auto';

/** A part of the description shown as a tab or an accordion section; `details` holds the list of details. */
interface Part {
  label: string;
  nodes: Node[];
  details?: boolean;
}

/** The description, rendered once per product, language and layout. */
interface Description {
  key: string;
  text: string;
  /** The whole description, when it isn't split. */
  nodes: Node[];
  /** A short first paragraph shown beside the price, when the description is split. */
  lead: Node | null;
  /** The parts, when the description is split; empty otherwise. */
  parts: Part[];
  /** Whether the list of details is one of the parts. */
  detailsInParts: boolean;
}

let instances = 0;

/** The width from which the page has two columns (the `md` breakpoint), and its sections are tabs. */
const WIDE = 768;

const SECTIONS = `w-full box-border min-w-0 px-card md-px-card-xl pt-s pb-card md-pb-card-xl text-description text-m leading-m ${CARD}`;

const TITLE = 'foxy-product-section-title text-header text-l font-medium';

const CHIP =
  'foxy-product-chip inline-block px-s border border-contrast-20 bg-contrast-5 text-secondary text-xs leading-m no-underline';

const PANEL = `flex flex-col gap-m box-border min-w-0 p-card md-p-card-xl ${CARD}`;

/**
 * A whole product page: photos, brand, name, live price and stock, option
 * pickers, the chosen variant's modifiers, quantity, the add button, the
 * description and a list of details. It adds through a
 * `<form action="https://<store>/cart">` built in the page's light DOM, which
 * 2.0's `foxycart.js` takes over.
 *
 * It owns one schema.org `Product` block in the document's `<head>`, with
 * `@id` set to the page's address and `#product`: it is replaced when the
 * product or the chosen variant changes, and removed when the element leaves
 * the page. A block of the page's own with that `@id` is updated instead,
 * and put back as it was.
 *
 * @element foxy-product-page
 * @csspart main - The card with the photos and what is bought.
 * @csspart gallery - The photos.
 * @csspart name - The product's name.
 * @csspart price - The live price.
 * @csspart controls - The form with the choices and the add button.
 * @csspart button - The add button.
 * @csspart description - The description, when it isn't split into sections.
 * @csspart details - The list of details.
 * @csspart sections - The description's sections, as tabs or an accordion.
 */
export class ProductPage extends PurchaseElement {
  protected readonly defaultHeadingLevel = 1;

  protected readonly saysInStock = true;

  static get storefrontAttributes(): string[] {
    return [...super.storefrontAttributes, 'sku-param', 'description-layout', 'collection-href'];
  }

  static get styles(): CSSResultArray {
    return [...super.styles, baseStyles, backdropStyles, controlStyles, pageStyles];
  }

  private __sectionsId = `foxy-product-sections-${++instances}`;

  private __images: ProductImage[] = [];

  private __photo = 0;

  /** The shape of the main photo, from its stated size until it loads. */
  private __heroSize: [number, number] | null = null;

  private __description: Description | null = null;

  private __section = { sku: '', selected: 0 };

  private __wide = false;

  private __resizes: ResizeObserver | null = null;

  private __jsonLd: { script: HTMLScriptElement; own: boolean; original: string } | null = null;

  constructor() {
    super();
    this.ns = NS;
  }

  /**
   * How the description's top-level headings are shown: `auto` (the
   * default: with three or more, tabs when the element is wide and an
   * accordion when it is narrow), `tabs`, `accordion`, or `none` (as written).
   */
  get descriptionLayout(): DescriptionLayout {
    const value = this.getAttribute('description-layout');
    return value === 'tabs' || value === 'accordion' || value === 'none' ? value : 'auto';
  }

  set descriptionLayout(value: DescriptionLayout) {
    this.setAttribute('description-layout', value);
  }

  /** The page for a collection the product is in, with `{id}` for its id; unset, its name isn't a link. */
  get collectionHref(): string {
    return this.getAttribute('collection-href') ?? '';
  }

  set collectionHref(value: string) {
    this.setAttribute('collection-href', value);
  }

  /**
   * The name of a query parameter of the page's address that holds the SKU,
   * so one page serves every product: `sku-param="sku"` reads `?sku=…`.
   * A `sku` attribute wins over it.
   */
  get skuParam(): string {
    return this.getAttribute('sku-param') ?? '';
  }

  set skuParam(value: string) {
    this.setAttribute('sku-param', value);
  }

  /**
   * The catalog's product. Setting it shows that product with no request,
   * as a preview of one not yet saved does; it also sets `sku`.
   */
  get product(): CatalogProduct | null | undefined {
    return super.product;
  }

  set product(value: CatalogProduct | null | undefined) {
    this.setProduct(value);
    if (value && this.getAttribute('sku') !== value.sku) this.setAttribute('sku', value.sku);
  }

  protected get quantityStyle(): 'stepper' | 'none' {
    return 'stepper';
  }

  protected get wantedSku(): string {
    const fromPage = this.skuParam && new URLSearchParams(location.search).get(this.skuParam);
    return this.sku.trim() || fromPage?.trim() || '';
  }

  connectedCallback(): void {
    super.connectedCallback();
    // Swapped in the next frame: changing the layout while the observer is
    // reporting would make it report again in the same frame.
    this.__resizes = new ResizeObserver(() =>
      requestAnimationFrame(() => {
        const wide = this.getBoundingClientRect().width >= WIDE;
        if (wide === this.__wide) return;
        this.__wide = wide;
        if (this.descriptionLayout === 'auto') this.requestUpdate();
      })
    );
    this.__resizes.observe(this);
    // A move (2.0's sidecart wraps the page content) disconnects and
    // reconnects without a render, so the block removed on disconnect comes
    // back here.
    this.__updateJsonLd();
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.__resizes?.disconnect();
    this.__resizes = null;
    this.__removeJsonLd();
  }

  updated(changes: PropertyValues): void {
    super.updated(changes);
    this.__updateJsonLd();
  }

  protected layout(product: CatalogProduct): TemplateResult {
    const locale = this.locale;
    const t = this.tr;
    const chosen = this.chosen;
    const { brand, name, price, note } = this.summary(product, {
      name: 'text-header font-medium text-xxl md-text-xxxl leading-xs',
      brand: 'text-m font-medium text-primary',
      price: 'text-price text-xl',
      note: 'text-m',
    });
    const description = this.__describe(product, locale);
    const split = description.parts.length > 0;

    // A variant with photos of its own shows them once it's chosen.
    const images = (chosen?.definition.images?.length ? chosen : product).definition.images ?? [];
    const changed =
      images.length !== this.__images.length ||
      images.some((image, index) => image.src !== this.__images[index]?.src);
    if (changed) {
      this.__images = images;
      this.__photo = 0;
      this.__heroSize =
        images[0]?.width && images[0]?.height ? [images[0].width, images[0].height] : null;
    }

    const definition = product.definition;
    const row = (term: string, value: string) =>
      html`<div>
        <dt class="text-secondary">${term}</dt>
        <dd class="text-body break-words">${value}</dd>
      </div>`;
    const list = html`<dl class="foxy-product-detail-list">
      ${definition.brand ? row(t('brand'), definition.brand) : ''}
      ${row(t('sku'), (chosen ?? product).sku)}
      ${definition.gtin ? row(t('gtin'), definition.gtin) : ''}
      ${definition.mpn ? row(t('mpn'), definition.mpn) : ''}
      ${Object.keys(definition.properties ?? {}).map(property => {
        const value = definition.properties![property];
        return row(property, Array.isArray(value) ? value.join(', ') : String(value));
      })}
    </dl>`;
    const details = html`<section class=${`foxy-product-details ${PANEL}`} part="details">
      <h2 class="text-header text-xl font-medium">${t('details')}</h2>
      ${list}
    </section>`;

    let below: TemplateResult;
    if (split) {
      below = html`${this.__sections(product, description, list)}${description.detailsInParts
        ? ''
        : details}`;
    } else {
      below = html`${description.text.trim()
        ? html`<section
            class=${`foxy-product-description overflow-x-auto text-description text-m leading-m ${PANEL}`}
            part="description"
          >
            ${description.nodes}
          </section>`
        : ''}${details}`;
    }

    return html`<div class="foxy-product-page flex flex-col gap-l">
      <article
        class=${`foxy-product-main grid grid-cols-1 md-grid-cols-2 items-start gap-l md-gap-xl p-card md-p-card-xl ${CARD}`}
        part="main"
      >
        ${this.__gallery()}
        <div class="foxy-product-info flex flex-col gap-m min-w-0 md-sticky md-top-m">
          <div class="foxy-product-summary flex flex-col gap-xs">
            ${this.__chips(product)}${name}${brand ?? ''}
            <div class="foxy-product-price-row flex flex-wrap items-baseline gap-m mt-s">
              ${price}${note}
            </div>
            ${split && description.lead ? description.lead : ''}
          </div>
          ${this.controls('p-m rounded-l bg-panel')}
        </div>
      </article>
      <div class="foxy-product-below flex flex-wrap gap-l">${below}</div>
    </div>`;
  }

  /** The description split as the layout asks, rendered once per product, language and layout. */
  private __describe(product: CatalogProduct, locale: string): Description {
    const layout = this.descriptionLayout;
    const text = productDescription(product, locale);
    const key = JSON.stringify([product.sku, locale, layout, text]);
    if (this.__description?.key === key) return this.__description;

    const rendered = renderMarkdown(text);
    const all = Array.from(rendered.childNodes);
    const { intro, sections } = splitSections(rendered);
    // Three or more headings are what make sections worth their clicks;
    // fewer leave the details beside the description.
    const many = sections.length >= 3;
    const wanted = layout === 'tabs' || layout === 'accordion' || (layout === 'auto' && many);
    const t = this.tr;

    let lead: Node | null = null;
    const parts: Part[] = [];
    let detailsInParts = false;
    if (wanted) {
      // A single short paragraph before the first heading reads as the
      // product's lead, beside the price; anything longer is a section.
      const [only] = intro.filter(node => node instanceof HTMLElement);
      const blocks = intro.filter(node => node instanceof HTMLElement || node.textContent?.trim());
      if (
        blocks.length === 1 &&
        only instanceof HTMLParagraphElement &&
        only.textContent!.length <= 280
      ) {
        lead = only;
      } else if (blocks.length) {
        parts.push({ label: t('description_section'), nodes: intro });
      }
      parts.push(
        ...sections.map((section: Section) => ({ label: section.label, nodes: section.nodes }))
      );
      if (many) {
        // A section of the merchant's that is already called "Details" takes the list too.
        const label = t('details');
        const same = parts.find(
          part => part.label.toLocaleLowerCase(locale) === label.toLocaleLowerCase(locale)
        );
        if (same) same.details = true;
        else parts.push({ label, nodes: [], details: true });
        detailsInParts = true;
      }
    }

    const split = wanted && parts.length >= 2;
    if (split && lead instanceof HTMLElement)
      lead.className = 'foxy-product-lead mt-s text-description text-m leading-m';
    this.__description = {
      key,
      text,
      nodes: split ? [] : all,
      lead: split ? lead : null,
      parts: split ? parts : [],
      detailsInParts: split && detailsInParts,
    };
    return this.__description;
  }

  /** Tabs when the element is wide enough for two columns, else an accordion; `auto` decides by width. */
  private __sections(
    product: CatalogProduct,
    description: Description,
    list: TemplateResult
  ): TemplateResult {
    const layout = this.descriptionLayout;
    if (layout === 'auto') this.__wide = this.getBoundingClientRect().width >= WIDE;
    const kind =
      layout === 'auto'
        ? this.__wide
          ? 'tabs'
          : 'accordion'
        : layout === 'accordion'
        ? 'accordion'
        : 'tabs';
    // A re-render keeps the shopper's section; another product starts at the first.
    if (this.__section.sku !== product.sku) this.__section = { sku: product.sku, selected: 0 };
    const parts = description.parts;
    const selected = Math.min(this.__section.selected, parts.length - 1);
    const select = (index: number, focus = false) => {
      this.__section.selected = index;
      this.requestUpdate();
      if (focus) {
        void this.updateComplete.then(() =>
          this.renderRoot.querySelector<HTMLElement>(`#${this.__sectionsId}-tab-${index}`)?.focus()
        );
      }
    };
    const content = (part: Part) => html`${part.nodes}${part.details ? list : ''}`;

    if (kind === 'accordion') {
      return html`<div
        class=${`foxy-product-sections ${SECTIONS}`}
        part="sections"
        data-layout="accordion"
      >
        ${parts.map(
          (part, index) => html`<details
            class="foxy-product-section"
            ?open=${index === selected}
            @toggle=${(event: Event) => {
              if ((event.target as HTMLDetailsElement).open) this.__section.selected = index;
            }}
          >
            <summary
              class="flex items-center justify-between gap-m py-m bg-panel-header cursor-pointer"
            >
              <h2 class=${TITLE}>${part.label}</h2>
            </summary>
            <div class="foxy-product-panel flex flex-col gap-m overflow-x-auto">
              ${content(part)}
            </div>
          </details>`
        )}
      </div>`;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      const current = Number((event.target as HTMLElement).dataset.index);
      if (Number.isNaN(current)) return;
      const last = parts.length - 1;
      const next =
        event.key === 'ArrowRight'
          ? current === last
            ? 0
            : current + 1
          : event.key === 'ArrowLeft'
          ? current === 0
            ? last
            : current - 1
          : event.key === 'Home'
          ? 0
          : event.key === 'End'
          ? last
          : -1;
      if (next < 0) return;
      event.preventDefault();
      select(next, true);
    };

    // A panel that isn't shown is `hidden="until-found"`, so the browser's
    // find still reaches its text, and shows it with its tab.
    return html`<div
      class=${`foxy-product-sections ${SECTIONS}`}
      part="sections"
      data-layout="tabs"
    >
      <div
        class="foxy-product-tablist flex gap-xs mb-l overflow-x-auto border-b border-panel-divider bg-panel-header"
        role="tablist"
        @keydown=${onKeyDown}
      >
        ${parts.map(
          (part, index) => html`<button
            type="button"
            class="foxy-product-tab flex-none px-m py-m border-b-2 border-transparent bg-transparent text-secondary text-m font-medium cursor-pointer hover-text-header"
            part="tab"
            role="tab"
            id=${`${this.__sectionsId}-tab-${index}`}
            data-index=${index}
            aria-controls=${`${this.__sectionsId}-panel-${index}`}
            aria-selected=${String(index === selected)}
            tabindex=${index === selected ? 0 : -1}
            @click=${() => select(index)}
          >
            ${part.label}
          </button>`
        )}
      </div>
      ${parts.map(
        (part, index) => html`<div
          class="foxy-product-panel flex flex-col gap-m overflow-x-auto"
          part="panel"
          role="tabpanel"
          id=${`${this.__sectionsId}-panel-${index}`}
          aria-labelledby=${`${this.__sectionsId}-tab-${index}`}
          tabindex="0"
          hidden=${ifDefined(index === selected ? undefined : 'until-found')}
          @beforematch=${() => select(index)}
        >
          ${content(part)}
        </div>`
      )}
    </div>`;
  }

  /** The collections the product is in, root first, as chips; links when `collection-href` says where. */
  private __chips(product: CatalogProduct): TemplateResult | string {
    const collections = (product.collections ?? []).filter(collection => collection?.name);
    if (!collections.length) return '';
    const pattern = this.collectionHref.trim();
    return html`<ul class="foxy-product-chips flex flex-wrap gap-xs mb-s">
      ${collections.map(
        ({ id, name }) => html`<li>
          ${pattern
            ? html`<a
                class=${CHIP}
                href=${pattern.split('{id}').join(encodeURIComponent(String(id)))}
                >${name}</a
              >`
            : html`<span class=${CHIP}>${name}</span>`}
        </li>`
      )}
    </ul>`;
  }

  private __gallery(): TemplateResult {
    const images = this.__images;
    const index = Math.min(this.__photo, Math.max(images.length - 1, 0));
    const show = (at: number) => {
      if (at === this.__photo) return;
      this.__photo = at;
      this.requestUpdate();
    };
    // The frame takes the main photo's shape, so a photo shown from the
    // thumbnails fits inside it rather than moving them. It is the column's
    // width unless that would make it taller than the cap, so the main photo
    // is never letterboxed.
    const size = this.__heroSize;
    const shape: Record<string, string> = size
      ? {
          aspectRatio: `${size[0]} / ${size[1]}`,
          width: `min(100%, ${PHOTO_MAX_HEIGHT} * ${size[0] / size[1]})`,
          maxHeight: PHOTO_MAX_HEIGHT,
        }
      : { maxHeight: PHOTO_MAX_HEIGHT };
    // `load` doesn't bubble, so the frame listens for its photo's in the capture phase.
    const onLoad = (event: Event) => {
      const image = event.target as HTMLImageElement;
      if (index !== 0 || !image.naturalWidth || !image.naturalHeight) return;
      const [width, height] = this.__heroSize ?? [0, 0];
      if (width === image.naturalWidth && height === image.naturalHeight) return;
      this.__heroSize = [image.naturalWidth, image.naturalHeight];
      this.requestUpdate();
    };

    return html`<div
      class="foxy-product-gallery flex flex-col gap-s min-w-0"
      part="gallery"
      ?hidden=${!images.length}
    >
      <div
        class="foxy-product-hero w-full mx-auto overflow-hidden rounded-l"
        style=${styleMap(shape)}
        @load=${{ handleEvent: onLoad, capture: true }}
      >
        ${productImage(images[index], false, null, 'block w-full h-full object-contain') ?? ''}
      </div>
      ${images.length > 1
        ? html`<div class="foxy-product-thumbs">
            ${images.map(
              (image, at) => html`<button
                class="p-0 overflow-hidden rounded-s border-2 border-contrast-10 bg-contrast-5 cursor-pointer"
                type="button"
                aria-label=${this.tr('show_photo', { number: at + 1 })}
                aria-current=${String(at === index)}
                @click=${() => show(at)}
                @focus=${() => show(at)}
                @pointerenter=${() => show(at)}
              >
                ${
                  // The button's label says which photo; the photo's own text would repeat the hero's.
                  productImage(image, true, '', 'block w-full h-full object-cover') ?? ''
                }
              </button>`
            )}
          </div>`
        : ''}
    </div>`;
  }

  private __updateJsonLd(): void {
    const product = this.purchased;
    if (!product || !this.isConnected) {
      this.__removeJsonLd();
      return;
    }
    const shown = this.chosen ?? product;
    const url = location.href.split('#')[0];
    const id = `${url}#product`;
    const data = productJsonLd(
      shown,
      productName(shown, this.locale),
      this.requestedCurrency,
      url,
      id
    );
    // `<` escaped, so a name can't close the script.
    const text = JSON.stringify(data).replace(/</g, '\\u003c');

    let block = this.__jsonLd;
    if (block && (!block.script.isConnected || jsonLdId(block.script) !== id)) {
      this.__removeJsonLd();
      block = null;
    }
    if (!block) {
      const existing = Array.from(
        document.querySelectorAll<HTMLScriptElement>('script[type="application/ld+json"]')
      ).find(script => jsonLdId(script) === id);
      if (existing) {
        block = { script: existing, own: false, original: existing.textContent ?? '' };
      } else {
        const script = document.createElement('script');
        script.type = 'application/ld+json';
        document.head.append(script);
        block = { script, own: true, original: '' };
      }
      this.__jsonLd = block;
    }
    if (block.script.textContent !== text) block.script.textContent = text;
  }

  private __removeJsonLd(): void {
    const block = this.__jsonLd;
    this.__jsonLd = null;
    if (!block) return;
    if (block.own) block.script.remove();
    else block.script.textContent = block.original;
  }
}

/** A JSON-LD block's `@id`, if it has one. */
function jsonLdId(script: HTMLScriptElement): string | null {
  try {
    const data = JSON.parse(script.textContent ?? '');
    return data && typeof data['@id'] === 'string' ? data['@id'] : null;
  } catch {
    return null;
  }
}
