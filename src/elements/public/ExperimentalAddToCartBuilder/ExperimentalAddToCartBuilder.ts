import type { PropertyDeclarations, TemplateResult } from 'lit-element';
import type { InternalSummaryControl } from '../../internal/InternalSummaryControl/InternalSummaryControl';
import type { NucleonElement } from '../NucleonElement/NucleonElement';
import type { Resource } from '@foxy.io/sdk/core';
import type { Rels } from '@foxy.io/sdk/backend';
import type { Data } from './types';
import type { ScopeRule } from '../../../utils/user-scope';

import { TranslatableMixin } from '../../../mixins/translatable';
import { ResponsiveMixin } from '../../../mixins/responsive';
import { BooleanSelector } from '@foxy.io/sdk/core';
import { decode, encode } from 'html-entities';
import { InternalForm } from '../../internal/InternalForm/InternalForm';
import { previewCSS } from './preview.css';
import { unsafeHTML } from 'lit-html/directives/unsafe-html';
import { html, svg } from 'lit-element';
import { ifDefined } from 'lit-html/directives/if-defined';
import { classMap } from '../../../utils/class-map';
import { canReadCollection } from '../../../utils/user-scope';

import debounce from 'lodash-es/debounce';
import hljsxml from 'highlight.js/lib/languages/xml.js';
import hljs from 'highlight.js/lib/core.js';

const NS = 'experimental-add-to-cart-builder';
const Base = ResponsiveMixin(TranslatableMixin(InternalForm, NS));
hljs.registerLanguage('xml', hljsxml);

// Notes about encoding for HMAC signing:
//
// API does not support HTML entities in attribute values. Good thing is that
// encoding is optional for HTML attributes, except for the quote character.
// Since we use double quotes for attributes, they can't appear in the attribute values.
//
// API supports % encoding for URLs, but only in the query parameter values. Query parameter
// names must never be encoded. This is why we limit the allowed characters in the custom field names.

function encodeAttributeValue(value: string, isCartSigningOn: boolean) {
  if (isCartSigningOn) {
    if (decode(value) !== value) throw new Error('error_html_entities_present');
    if (value.includes('"')) throw new Error('error_double_quotes_present');
  }

  return value.replace(/"/g, '&quot;');
}

function escapeAttributeValue(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const ITEMS_FORM_HEIGHT_MESSAGE = 'foxy-items-form-preview-height';
const ITEMS_FORM_MAX_HEIGHT = 4000;

// Runs inside the sandboxed preview frame, which the parent can't read directly.
// The page starts light whatever the system's colour scheme, unlike the plain
// HTML form's, until the store's theme gives it the form's own colours.
const itemsFormPageCSS = `<style>
  html { color-scheme: light; background: #fff; transition: background-color 0.2s; }
  body { margin: 0; padding: 1rem; }
</style>`;

// The store's theme arrives after the form, as a style in the head. The page
// takes the form's card colour with a little of its text colour, so that light
// text from a dark theme stays readable and the form stands out from the page.
const itemsFormThemeScript = `<script>
  const paint = () => {
    const form = document.querySelector('foxy-items-form');
    if (!form) return;
    const style = getComputedStyle(form);
    const surface = style.getPropertyValue('--lumo-base-color').trim();
    const text = style.getPropertyValue('--lumo-header-text-color').trim();
    if (!surface || !text) return;
    const root = document.documentElement.style;
    root.background = 'color-mix(in srgb, ' + surface + ' 95%, ' + text + ')';
    root.color = text;
  };
  new MutationObserver(paint).observe(document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true,
  });
</script>`;

const itemsFormHeightScript = `<script>
  const post = () => {
    const height = document.documentElement.scrollHeight;
    parent.postMessage({ type: '${ITEMS_FORM_HEIGHT_MESSAGE}', height }, '*');
  };
  addEventListener('load', post);
  if (typeof ResizeObserver === 'function') new ResizeObserver(post).observe(document.documentElement);
</script>`;

// JSON that can sit inside an inline script: `<` could close the script or open a comment, and
// U+2028/U+2029 end a line in older JavaScript string literals.
function toScriptJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

// The preview frame has an opaque origin and can't request the store's settings itself. The
// markup stays in a template until the items form script has loaded (so its settings listener
// exists) and the settings are handed over, because the items form requests them as soon as
// it connects.
function itemsFormPreviewBody(
  snippet: string,
  script: string,
  store: string,
  settings: Record<string, unknown>
) {
  const detail = toScriptJson({ store, settings });
  return `<template id="snippet">${snippet}</template>
<script type="module">
  try {
    await import(${toScriptJson(script)});
  } catch {}
  dispatchEvent(new CustomEvent('foxy-product-settings', { detail: ${detail} }));
  document.body.prepend(document.getElementById('snippet').content);
</script>`;
}

let didWarnAboutDeprecation = false;

/** Lets tests observe the once-per-page warning regardless of test order. */
export function resetDeprecationWarning(): void {
  didWarnAboutDeprecation = false;
}

/**
 * WARNING: this element is marked as experimental and is subject to change in future releases.
 * We will not be maintaining backwards compatibility for elements in the experimental namespace.
 * If you are using this element, please make sure to use a fixed version of the package in your `package.json`.
 *
 * This element allows you to create an add-to-cart form and link for your store.
 *
 * @deprecated No longer maintained and will be removed in a future release.
 *
 * @element foxy-experimental-add-to-cart-builder
 */
export class ExperimentalAddToCartBuilder extends Base<Data> {
  static get properties(): PropertyDeclarations {
    return {
      ...super.properties,
      defaultDomain: { attribute: 'default-domain' },
      encodeHelper: { attribute: 'encode-helper' },
      itemsFormScript: { attribute: 'items-form-script' },
      localeCodes: { attribute: 'locale-codes' },
      store: {},
      storeSettings: { attribute: false },
      __outputType: { attribute: false },
      __previousUnsignedCode: { attribute: false },
      __previousSignedCode: { attribute: false },
      __signingState: { attribute: false },
      __openState: { attribute: false },
    };
  }

  /** Default host domain for stores that don't use a custom domain name, e.g. `foxycart.com`. */
  defaultDomain: string | null = null;

  /** URL of the HMAC encoder endpoint. */
  encodeHelper: string | null = null;

  /**
   * URL of the `foxy-items-form` script. When set, the preview offers an "Items form" output
   * next to the HTML form. When `null`, only the HTML form is available.
   */
  itemsFormScript: string | null = null;

  /** URL of the `fx:locale_codes` property helper. This will be used to determine the currency code. */
  localeCodes: string | null = null;

  /** URL of the store this add-to-cart code is created for. */
  store: string | null = null;

  /**
   * What the store's public product settings endpoint serves. When set, the items form preview is
   * given it instead of requesting it, since a sandboxed frame can't reach the store's catalog.
   */
  storeSettings: Record<string, unknown> | null = null;

  private readonly __signingSeparator = `--${Date.now()}${(Math.random() * 100000).toFixed(0)}--`;

  private readonly __outputOptions = [
    { label: 'option_html_form', value: 'html-form' },
    { label: 'option_items_form', value: 'items-form' },
  ];

  private readonly __emptyOptions = [
    { label: 'option_false', value: 'false' },
    { label: 'option_true', value: 'true' },
    { label: 'option_reset', value: 'reset' },
  ];

  private readonly __cartOptions = [
    { label: 'option_add', value: 'add' },
    { label: 'option_checkout', value: 'checkout' },
    { label: 'option_redirect', value: 'redirect' },
  ];

  private readonly __signAsync = debounce(async (html: string, encodeHelper: string) => {
    if (html === this.__previousUnsignedCode && this.__previousSignedCode) return;

    const isCancelled = () => html !== this.__previousUnsignedCode;
    this.__signingState = 'busy';

    try {
      const res = await new ExperimentalAddToCartBuilder.API(this).fetch(encodeHelper, {
        headers: { 'Content-Type': 'text/plain' },
        method: 'POST',
        body: html,
      });

      if (!isCancelled()) {
        if (res.ok) {
          const result = (await res.json()).result as string;
          if (!isCancelled()) {
            this.__signingState = 'idle';
            this.__previousSignedCode = result.replace(/value="--OPEN--" data-replace/gi, 'value');
          }
        } else {
          this.__signingState = 'fail';
        }
      }
    } catch {
      if (!isCancelled()) this.__signingState = 'fail';
    }
  }, 500);

  private readonly __handleWindowMessage = (evt: MessageEvent) => {
    const iframe = this.renderRoot.querySelector<HTMLIFrameElement>('#itemsFormPreview');
    if (!iframe || evt.source !== iframe.contentWindow) return;
    if (evt.data?.type !== ITEMS_FORM_HEIGHT_MESSAGE) return;

    const height = Number(evt.data.height);
    if (!Number.isFinite(height)) return;
    iframe.style.height = `${Math.min(ITEMS_FORM_MAX_HEIGHT, Math.max(0, height))}px`;
  };

  private __outputType: 'html-form' | 'items-form' = 'html-form';

  private __previousUnsignedCode = '';

  private __previousSignedCode = '';

  private __signingState: 'idle' | 'busy' | 'fail' = 'idle';

  private __openState: boolean[] = [];

  // No scope collection: the builder never saves its own data. It reads the store, its template
  // sets and item categories, and posts the code to the encode helper. Encode has no rule: signing
  // runs automatically with no control to hide, and a denial shows the existing failure state.
  get scopeRules(): ScopeRule[] {
    const item = 'items:item-group:item';

    return [
      { path: 'cart-settings:template-set-uri', collection: 'templates' },
      { path: `${item}:basics-group:item-category-uri`, collection: 'item_categories' },
      { path: `${item}:custom-options:dialog:category-group`, collection: 'item_categories' },
    ];
  }

  get hiddenSelector(): BooleanSelector {
    const alwaysMatch = [super.hiddenSelector.toString()];
    alwaysMatch.unshift('header:copy-id', 'header:copy-json', 'undo');
    return new BooleanSelector(alwaysMatch.join(' ').trim());
  }

  connectedCallback(): void {
    super.connectedCallback();

    if (!didWarnAboutDeprecation) {
      didWarnAboutDeprecation = true;
      console.warn(
        'foxy-experimental-add-to-cart-builder is deprecated. It is no longer maintained and will be removed in a future release.'
      );
    }

    window.addEventListener('message', this.__handleWindowMessage);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('message', this.__handleWindowMessage);
  }

  renderBody(): TemplateResult {
    const addToCartCode = this.__getAddToCartCode();
    const isItemsForm = !!this.itemsFormScript && this.__outputType === 'items-form';
    const itemsFormCode = isItemsForm ? this.__getItemsFormCode() : null;
    const itemsFormPreviewHtml =
      itemsFormCode && this.storeSettings && this.itemsFormScript
        ? itemsFormPreviewBody(
            itemsFormCode.snippet,
            this.itemsFormScript,
            itemsFormCode.store,
            this.storeSettings
          )
        : itemsFormCode?.snippet ?? '';
    const previewError = itemsFormCode ? itemsFormCode.error : addToCartCode.formHTMLError;
    const previewCode = itemsFormCode ? itemsFormCode.snippet : addToCartCode.formHTML;
    const isSigning = !isItemsForm && this.__signingState !== 'idle';
    const isSignBusy = !isItemsForm && this.__signingState === 'busy';
    const storeUrl = this.data?._links['fx:store'].href ?? this.store ?? void 0;
    const store = this.__storeLoader?.data;
    const formHtmlState = previewError?.startsWith('items_form_')
      ? 'paused'
      : previewError?.split('_')[0] ?? 'paused';

    return html`
      <div class="grid gap-m items-start sm-grid-cols-2 md-grid-cols-3 h-full overflow-auto">
        <foxy-internal-summary-control layout="section" class="space-y-s" infer="items">
          ${this.form.items?.map((product, index) => {
            return html`
              <foxy-internal-summary-control
                layout="details"
                label=${ifDefined(product.name.trim() || void 0)}
                infer="item-group"
                ?open=${ifDefined(this.__openState[index])}
                @toggle=${(evt: CustomEvent) => {
                  const details = evt.currentTarget as InternalSummaryControl;
                  this.__openState[index] = details.open;
                  this.__openState = [...this.__openState];
                }}
              >
                <foxy-internal-experimental-add-to-cart-builder-item-control
                  item-categories=${ifDefined(store?._links['fx:item_categories'].href)}
                  currency-code=${ifDefined(this.__resolvedCurrencyCode ?? void 0)}
                  store=${ifDefined(storeUrl)}
                  index=${index}
                  infer="item"
                  ?use-cart-validation=${ifDefined(store?.use_cart_validation)}
                  .defaultItemCategory=${this.__defaultItemCategory}
                  @remove=${() => {
                    const newProducts = this.form.items?.filter((_, i) => i !== index);
                    this.edit({ items: newProducts });
                    this.__openState = this.__openState.filter((_, i) => i !== index);
                  }}
                >
                </foxy-internal-experimental-add-to-cart-builder-item-control>
              </foxy-internal-summary-control>
            `;
          })}

          <foxy-internal-button
            class="w-full"
            theme="success"
            ?disabled=${this.disabled}
            @click=${() => {
              const newItem = { name: '', price: 0, custom_options: [], sub_frequency: '1m' };
              const existingItems = this.form.items ?? [];
              this.edit({ items: [...existingItems, newItem] });
              this.__openState = [...new Array(existingItems.length).fill(false), true];
            }}
          >
            <foxy-i18n infer="add-product" key="caption"></foxy-i18n>
          </foxy-internal-button>
        </foxy-internal-summary-control>

        <div class="space-y-m md-col-span-2 sticky top-0">
          <foxy-internal-summary-control infer="preview">
            ${this.itemsFormScript
              ? html`
                  <foxy-internal-select-control
                    layout="summary-item"
                    infer="output"
                    .options=${this.__outputOptions}
                    .getValue=${() => this.__outputType}
                    .setValue=${(value: unknown) => {
                      this.__outputType = value === 'items-form' ? 'items-form' : 'html-form';
                    }}
                  >
                  </foxy-internal-select-control>
                `
              : ''}
            ${previewError
              ? html`
                  <div class="flex flex-col gap-xs items-center justify-center p-xl">
                    <foxy-spinner layout="no-label" infer="unavailable" state=${formHtmlState}>
                    </foxy-spinner>
                    <foxy-i18n
                      class="${formHtmlState === 'error' ? 'text-error' : 'text-tertiary'} text-s"
                      infer="unavailable"
                      key=${previewError}
                    >
                    </foxy-i18n>
                  </div>
                `
              : html`
                  <div class="flex">
                    ${itemsFormCode
                      ? html`
                          <iframe
                            id="itemsFormPreview"
                            sandbox="allow-scripts allow-forms allow-popups"
                            srcdoc="${itemsFormPageCSS}${itemsFormPreviewHtml}${itemsFormHeightScript}${itemsFormThemeScript}"
                            style="margin: calc(-1 * (0.625em + (var(--lumo-border-radius) / 4) - 1px))"
                            class="flex-1 transition-all filter"
                          >
                          </iframe>
                        `
                      : html`
                          <iframe
                            srcdoc="${previewCSS}${addToCartCode.formHTML}"
                            style="margin: calc(-1 * (0.625em + (var(--lumo-border-radius) / 4) - 1px))"
                            class=${classMap({
                              'flex-1 transition-all filter': true,
                              'blur-sm': this.__signingState !== 'idle',
                            })}
                            @load=${(evt: Event) => {
                              const iframe = evt.currentTarget as HTMLIFrameElement;
                              const view = iframe.contentWindow as
                                | (Window & typeof globalThis)
                                | null;
                              const root = view?.document.documentElement;
                              if (!view || !root) return;
                              // The frame can load before it has a layout, which reads as 0.
                              const fit = () => (iframe.style.height = root.scrollHeight + 'px');
                              fit();
                              new view.ResizeObserver(fit).observe(root);
                            }}
                          >
                          </iframe>
                        `}
                  </div>

                  <div
                    class="flex leading-s text-s min-w-0 relative"
                    style="gap: calc(0.625em + (var(--lumo-border-radius) / 4) - 1px)"
                  >
                    <div
                      style="font-family: monospace; max-height: calc(8 * (1em * var(--lumo-line-height-s)))"
                      class=${classMap({
                        'break-all overflow-auto flex-1 min-w-0 transition-all filter': true,
                        'blur-sm': isSigning,
                      })}
                    >
                      <code class="whitespace-pre"
                        >${unsafeHTML(hljs.highlight(previewCode, { language: 'xml' }).value)}</code
                      >
                    </div>

                    <div
                      style="top: calc(0.625em + (var(--lumo-border-radius) / 4) - 1px); right: calc(0.625em + (var(--lumo-border-radius) / 4) - 1px)"
                      class=${classMap({
                        'absolute right-0 bg-base rounded-s transition-opacity': true,
                        'opacity-0 pointer-events-none': !isSignBusy,
                      })}
                    >
                      <div class="bg-contrast-10 rounded-s">
                        <foxy-spinner infer="spinner" class="-mx-xs" style="transform: scale(0.8)">
                        </foxy-spinner>
                      </div>
                    </div>

                    <foxy-copy-to-clipboard
                      infer="copy-to-clipboard"
                      text=${previewCode}
                      class=${classMap({
                        'flex-shrink-0 text-m transition-opacity': true,
                        'opacity-0 pointer-events-none': isSignBusy,
                      })}
                    >
                    </foxy-copy-to-clipboard>
                  </div>

                  ${isItemsForm
                    ? ''
                    : html`
                        <div
                          class="flex items-start text-xs leading-xs text-secondary"
                          style="gap: calc(0.625em + (var(--lumo-border-radius) / 4) - 1px)"
                        >
                          ${svg`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" class="flex-shrink-0 text-contrast-70" style="width: 1.25em"><path fill-rule="evenodd" d="M15 8A7 7 0 1 1 1 8a7 7 0 0 1 14 0ZM9 5a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM6.75 8a.75.75 0 0 0 0 1.5h.75v1.75a.75.75 0 0 0 1.5 0v-2.5A.75.75 0 0 0 8.25 8h-1.5Z" clip-rule="evenodd" /></svg>`}
                          <p>
                            <foxy-i18n infer="" key="edits_tip"></foxy-i18n>
                            <a
                              target="_blank"
                              class="rounded font-medium underline transition-colors cursor-pointer hover-opacity-80 focus-outline-none focus-ring-2 focus-ring-primary-50"
                              href="https://wiki.foxycart.com/v/2.0/products"
                            >
                              <foxy-i18n infer="" key="edits_docs"></foxy-i18n>
                            </a>
                          </p>
                        </div>
                      `}
                `}
          </foxy-internal-summary-control>

          <foxy-internal-summary-control infer="link">
            ${addToCartCode.linkHrefError
              ? html`
                  <p class="text-tertiary">
                    <foxy-i18n infer="unavailable" key=${addToCartCode.linkHrefError}> </foxy-i18n>
                  </p>
                `
              : html`
                  <div
                    class="flex items-center leading-s min-w-0 relative"
                    style="gap: calc(0.625em + (var(--lumo-border-radius) / 4) - 1px)"
                  >
                    <foxy-i18n infer="" key="direct_link"></foxy-i18n>
                    <a
                      target="_blank"
                      style="max-width: 30rem"
                      href=${addToCartCode.linkHref}
                      class=${classMap({
                        'font-medium truncate ml-auto min-w-0 rounded-s': true,
                        'transition-all filter': true,
                        'hover-underline': true,
                        'focus-outline-none focus-ring-2 focus-ring-primary-50': true,
                        'blur-sm': this.__signingState !== 'idle',
                      })}
                    >
                      ${addToCartCode.linkHref}
                    </a>
                    <div
                      style="top: calc(0.625em + (var(--lumo-border-radius) / 4) - 1px); right: calc(0.625em + (var(--lumo-border-radius) / 4) - 1px)"
                      class=${classMap({
                        'absolute right-0 bg-base rounded-s transition-opacity': true,
                        'opacity-0 pointer-events-none': this.__signingState !== 'busy',
                      })}
                    >
                      <div class="bg-contrast-10 rounded-s">
                        <foxy-spinner
                          infer="spinner"
                          state=${this.__signingState === 'fail' ? 'error' : 'busy'}
                          class="-mx-xs"
                          style="transform: scale(0.8)"
                        >
                        </foxy-spinner>
                      </div>
                    </div>
                    <foxy-copy-to-clipboard
                      infer="copy-to-clipboard"
                      text=${addToCartCode.linkHref}
                      class=${classMap({
                        'flex-shrink-0 text-m transition-opacity': true,
                        'opacity-0 pointer-events-none': this.__signingState === 'busy',
                      })}
                    >
                    </foxy-copy-to-clipboard>
                  </div>
                `}
          </foxy-internal-summary-control>

          ${this.renderTemplateOrSlot()}

          <foxy-internal-summary-control infer="cart-settings">
            <foxy-internal-resource-picker-control
              layout="summary-item"
              first=${ifDefined(this.__storeLoader?.data?._links['fx:template_sets'].href)}
              infer="template-set-uri"
              item="foxy-template-set-card"
            >
            </foxy-internal-resource-picker-control>

            <foxy-internal-select-control
              layout="summary-item"
              infer="empty"
              .options=${this.__emptyOptions}
            >
            </foxy-internal-select-control>

            <foxy-internal-select-control
              layout="summary-item"
              infer="cart"
              .options=${this.__cartOptions}
            >
            </foxy-internal-select-control>

            ${this.form.cart === 'redirect'
              ? html`
                  <foxy-internal-text-control layout="summary-item" infer="redirect">
                  </foxy-internal-text-control>
                `
              : ''}

            <foxy-internal-text-control layout="summary-item" infer="coupon">
            </foxy-internal-text-control>
          </foxy-internal-summary-control>
        </div>
      </div>

      <foxy-nucleon
        class="hidden"
        infer=""
        href=${ifDefined(this.__defaultTemplateSetHref)}
        id="defaultTemplateSetLoader"
        @update=${() => this.requestUpdate()}
      >
      </foxy-nucleon>

      <foxy-nucleon
        class="hidden"
        infer=""
        href=${ifDefined(this.__defaultItemCategoryHref)}
        id="defaultItemCategoryLoader"
        @update=${() => this.requestUpdate()}
      >
      </foxy-nucleon>

      <foxy-nucleon
        class="hidden"
        infer=""
        href=${ifDefined(this.localeCodes ?? void 0)}
        id="localeCodesHelperLoader"
        @update=${() => this.requestUpdate()}
      >
      </foxy-nucleon>

      <foxy-nucleon
        class="hidden"
        infer=""
        href=${ifDefined(this.form.template_set_uri ?? void 0)}
        id="templateSetLoader"
        @update=${() => this.requestUpdate()}
      >
      </foxy-nucleon>

      <foxy-nucleon
        class="hidden"
        infer=""
        href=${ifDefined(this.data?._links['fx:store'].href ?? this.store ?? void 0)}
        id="storeLoaderId"
        @update=${() => this.requestUpdate()}
      >
      </foxy-nucleon>

      ${this.form.items?.map((product, index) => {
        return html`
          <foxy-nucleon
            class="hidden"
            infer=""
            href=${ifDefined(product.item_category_uri ?? void 0)}
            id="itemCategoryLoaderProduct${index}"
            @update=${() => this.requestUpdate()}
          >
          </foxy-nucleon>

          ${product.custom_options.map((option, i) => {
            return html`
              <foxy-nucleon
                class="hidden"
                infer=""
                href=${ifDefined(option.item_category_uri ?? void 0)}
                id="itemCategoryLoaderProduct${index}Option${i}"
                @update=${() => this.requestUpdate()}
              >
              </foxy-nucleon>
            `;
          })}
        `;
      })}
    `;
  }

  updated(changes: Map<keyof this, unknown>): void {
    super.updated(changes);

    if (this.in('idle') && !this.form.items?.length) {
      this.edit({ items: [{ name: '', price: 0, sub_frequency: '1m', custom_options: [] }] });
      this.__openState = [true];
    }

    if (this.form.items?.length && !this.__openState.length) {
      this.__openState = [true, ...new Array(this.form.items.length - 1).fill(false)];
    }
  }

  submit(): void {
    // Do nothing – this form is not meant to be submitted.
  }

  private get __defaultTemplateSetHref() {
    try {
      const url = new URL(this.__storeLoader?.data?._links['fx:template_sets'].href ?? '');
      url.searchParams.set('code', 'DEFAULT');
      return url.toString();
    } catch {
      return undefined;
    }
  }

  private get __defaultItemCategoryHref() {
    try {
      const url = new URL(this.__storeLoader?.data?._links['fx:item_categories'].href ?? '');
      url.searchParams.set('code', 'DEFAULT');
      return url.toString();
    } catch {
      return undefined;
    }
  }

  private get __resolvedCurrencyCode() {
    type Loader = NucleonElement<Resource<Rels.LocaleCodes>>;

    const localeCodesLoader = this.renderRoot.querySelector<Loader>('#localeCodesHelperLoader');
    const currentLocale = this.__resolvedTemplateSet?.locale_code;
    const allLocales = localeCodesLoader?.data?.values;
    const localeInfo = currentLocale ? allLocales?.[currentLocale] : void 0;

    return localeInfo ? /Currency: ([A-Z]{3})/g.exec(localeInfo)?.[1]?.toUpperCase() : void 0;
  }

  private get __resolvedTemplateSet() {
    type TemplateSetsLoader = NucleonElement<Resource<Rels.TemplateSets>>;
    type TemplateSetLoader = NucleonElement<Resource<Rels.TemplateSet>>;
    const $ = <T extends Element>(s: string) => this.renderRoot.querySelector<T>(s);

    return (
      $<TemplateSetLoader>('#templateSetLoader')?.data ??
      $<TemplateSetsLoader>('#defaultTemplateSetLoader')?.data?._embedded['fx:template_sets'][0]
    );
  }

  private get __defaultItemCategory() {
    type Loader = NucleonElement<Resource<Rels.ItemCategories>>;
    return this.renderRoot.querySelector<Loader>('#defaultItemCategoryLoader')?.data?._embedded[
      'fx:item_categories'
    ][0];
  }

  private get __resolvedCartUrl() {
    const store = this.__storeLoader?.data;

    if (store) {
      if (store.use_remote_domain) {
        return `https://${store.store_domain}/cart`;
      } else if (this.defaultDomain !== null) {
        return `https://${store.store_domain}.${this.defaultDomain}/cart`;
      }
    }

    return null;
  }

  // The code needs the store and its template set, plus the item categories the items link to.
  // Without read access to them it can never be built, so the builder stops waiting.
  private get __canReadExtraData() {
    const scope = this.currentUserScope;
    if (!canReadCollection(scope, 'stores') || !canReadCollection(scope, 'templates')) return false;
    if (canReadCollection(scope, 'item_categories')) return true;

    return !this.form.items?.some(item => {
      return item.item_category_uri || item.custom_options?.some(o => o.item_category_uri);
    });
  }

  private get __storeLoader() {
    type Loader = NucleonElement<Resource<Rels.Store>>;
    return this.renderRoot.querySelector<Loader>('#storeLoaderId');
  }

  private __getItemCategoryLoader(productIndex: number, optionIndex?: number) {
    type Loader = NucleonElement<Resource<Rels.ItemCategory>>;
    const prefix = `#itemCategoryLoaderProduct${productIndex}`;
    const selector = typeof optionIndex === 'number' ? `${prefix}Option${optionIndex}` : prefix;
    return this.renderRoot.querySelector<Loader>(selector);
  }

  private __getAddToCartFormHTML() {
    const currencyCode = this.__resolvedCurrencyCode;
    const templateSet = this.__resolvedTemplateSet;
    const cartUrl = this.__resolvedCartUrl;
    const store = this.__storeLoader?.data;

    if (!this.defaultDomain || !templateSet || !store || !currencyCode || !cartUrl) {
      throw new Error('loading_extra_data_needed');
    }

    const isHmacOn = store.use_cart_validation;
    const encodedAction = encodeAttributeValue(cartUrl, isHmacOn);
    let hasAtLeastOneFieldset = false;
    let output = `<form action="${encodedAction}" method="post" target="_blank">`;
    let level = 1;

    const newline = () => `\n${' '.repeat(level * 2)}`;
    const addHiddenInput = (name: string, value: string) => {
      const encodedValue = encodeAttributeValue(value, isHmacOn);
      const encodedName = encodeAttributeValue(name, isHmacOn);
      output += `${newline()}<input type="hidden" name="${encodedName}" value="${encodedValue}">`;
    };

    if (templateSet.code !== 'DEFAULT') addHiddenInput('template_set', templateSet.code);
    if (this.form.empty && this.form.empty !== 'false') addHiddenInput('empty', this.form.empty);
    if (this.form.cart === 'checkout') addHiddenInput('cart', 'checkout');
    if (this.form.redirect) addHiddenInput('redirect', this.form.redirect);
    if (this.form.coupon) addHiddenInput('coupon', this.form.coupon);

    const items = this.form.items ?? [];
    const hasMoreThanOneProduct = items.length > 1;

    for (let productIndex = 0; productIndex < items.length; ++productIndex) {
      const itemCategoryLoader = this.__getItemCategoryLoader(productIndex);
      const itemCategory = itemCategoryLoader?.data;
      const product = items[productIndex];

      if (product.item_category_uri && !itemCategory) throw new Error('loading_extra_data_needed');

      const resolvedMinQty = Math.max(1, product.quantity_min ?? 1);
      const resolvedMaxQty = Math.max(resolvedMinQty, product.quantity_max ?? Infinity);
      const varyQty =
        resolvedMinQty !== resolvedMaxQty &&
        product.expires_format !== 'minutes' &&
        !product.hide_quantity;

      const varyPrice = product.price_configurable;
      const varyptions = product.custom_options.some(
        (v, i, a) => v.value_configurable || a.findIndex(vv => vv.name === v.name) !== i
      );

      const resolvedName =
        product.name.trim() || this.t('items.item-group.item.basics-group.name.placeholder');

      const needsFieldset =
        hasAtLeastOneFieldset || (hasMoreThanOneProduct && (varyPrice || varyQty || varyptions));

      if (needsFieldset) {
        hasAtLeastOneFieldset = true;
        output += `${newline()}<fieldset>`;
        level++;
        output += `${newline()}<legend>${encode(resolvedName)}</legend>`;
      }

      const prefix = productIndex === 0 ? '' : `${productIndex + 1}:`;
      addHiddenInput(`${prefix}name`, resolvedName);
      const price = `${product.price}${currencyCode}`;

      if (product.price_configurable) {
        const encodedNoCurrencyPrice = encodeAttributeValue(product.price.toFixed(2), isHmacOn);
        output += `${newline()}<label>`;
        level++;
        output += `${newline()}<span>${encode(this.t('preview.price_label'))}</span>`;

        if (store.use_cart_validation) {
          output += `${newline()}<input required name="${prefix}price" value="--OPEN--" data-replace="${encodedNoCurrencyPrice}">`;
        } else {
          output += `${newline()}<input required name="${prefix}price" value="${encodedNoCurrencyPrice}">`;
        }

        level--;
        output += `${newline()}</label>`;
      } else {
        addHiddenInput(`${prefix}price`, price);
      }

      if (itemCategory && itemCategory.code !== 'DEFAULT') {
        addHiddenInput(`${prefix}category`, itemCategory.code);
      }

      if (product.code) {
        addHiddenInput(`${prefix}code`, product.code);
      } else if (store.use_cart_validation) {
        throw new Error('paused_code_required');
      }

      if (product.parent_code) addHiddenInput(`${prefix}parent_code`, product.parent_code);

      if (product.image) {
        addHiddenInput(`${prefix}image`, product.image);
        if (product.url) addHiddenInput(`${prefix}url`, product.url);
      }

      if (product.sub_enabled) {
        if (product.sub_frequency) {
          addHiddenInput(`${prefix}sub_frequency`, product.sub_frequency);

          if (product.sub_startdate) {
            if (product.sub_startdate_format === 'yyyymmdd') {
              const date = new Date(product.sub_startdate);
              const year = date.getFullYear();
              const month = (date.getMonth() + 1).toString().padStart(2, '0');
              const day = date.getDate().toString().padStart(2, '0');
              addHiddenInput(`${prefix}sub_startdate`, `${year}${month}${day}`);
            } else {
              addHiddenInput(`${prefix}sub_startdate`, String(product.sub_startdate));
            }
          }

          if (product.sub_enddate) {
            if (product.sub_enddate_format === 'yyyymmdd') {
              const date = new Date(product.sub_enddate);
              const year = date.getFullYear();
              const month = (date.getMonth() + 1).toString().padStart(2, '0');
              const day = date.getDate().toString().padStart(2, '0');
              addHiddenInput(`${prefix}sub_enddate`, `${year}${month}${day}`);
            } else {
              addHiddenInput(`${prefix}sub_enddate`, String(product.sub_enddate));
            }
          }
        }
      }

      if (product.discount_name && product.discount_type && product.discount_details) {
        addHiddenInput(
          `${prefix}discount_${product.discount_type}`,
          `${product.discount_name}{${product.discount_details}}`
        );
      }

      if (product.expires_value) {
        if (product.expires_format === 'timestamp') {
          addHiddenInput(`${prefix}expires`, product.expires_value.toFixed(0));
        } else {
          addHiddenInput(`${prefix}expires`, product.expires_value.toFixed(0));
        }
      }

      if (varyQty) {
        output += `${newline()}<label>`;
        level++;
        output += `${newline()}<span>${encode(this.t('preview.quantity_label'))}</span>`;

        const encodedName = encodeAttributeValue(`${prefix}quantity`, isHmacOn);
        output += `${newline()}<input type="number" name="${encodedName}"`;
        output += ` min="${encodeAttributeValue(String(resolvedMinQty), isHmacOn)}"`;

        if (resolvedMaxQty !== Infinity)
          output += ` max="${encodeAttributeValue(String(resolvedMaxQty), isHmacOn)}"`;
        if (store.use_cart_validation) {
          const encodedQuantity = encodeAttributeValue(String(product.quantity ?? 1), isHmacOn);
          output += ` value="--OPEN--" data-replace="${encodedQuantity}">`;
        } else {
          output += ` value="${encodeAttributeValue(String(product.quantity ?? 1), isHmacOn)}">`;
        }

        level--;
        output += `${newline()}</label>`;
      } else if ((product.quantity ?? 1) > 1) {
        addHiddenInput(`${prefix}quantity`, (product.quantity ?? 1).toString());
      }

      if (product.expires_format !== 'minutes') {
        if (resolvedMinQty !== 1) {
          addHiddenInput(`${prefix}quantity_min`, resolvedMinQty.toFixed(0));
        }
        if (resolvedMaxQty !== Infinity) {
          addHiddenInput(`${prefix}quantity_max`, resolvedMaxQty.toFixed(0));
        }
      }

      if (product.length) addHiddenInput(`${prefix}length`, product.length.toFixed(3));
      if (product.width) addHiddenInput(`${prefix}width`, product.width.toFixed(3));
      if (product.height) addHiddenInput(`${prefix}height`, product.height.toFixed(3));
      if (product.weight) addHiddenInput(`${prefix}weight`, product.weight.toFixed(3));

      if (store.features_multiship) {
        output += `${newline()}<label>`;
        level++;
        output += `${newline()}<span>${encode(this.t('preview.shipto_label'))}</span>`;

        if (store.use_cart_validation) {
          output += `${newline()}<input name="${prefix}shipto" value="--OPEN--" data-replace="">`;
        } else {
          output += `${newline()}<input name="${prefix}shipto" value="">`;
        }

        level--;
        output += `${newline()}</label>`;
      }

      const groupedCustomOptions = product.custom_options.reduce((acc, option) => {
        if (!acc[option.name]) acc[option.name] = [];
        acc[option.name].push(option);
        return acc;
      }, {} as Record<string, Required<Data>['items'][number]['custom_options']>);

      for (const optionName in groupedCustomOptions) {
        const group = groupedCustomOptions[optionName];

        if (group.length === 1) {
          const optionIndex = product.custom_options.indexOf(group[0]);
          const itemCategory = this.__getItemCategoryLoader(productIndex, optionIndex)?.data;
          const modifiers = this.__getOptionModifiers(group[0], itemCategory ?? null, currencyCode);
          const value = `${group[0].value ?? ''}${modifiers}`;
          const name = `${prefix}${optionName}`;

          if (group[0].value_configurable) {
            output += `${newline()}<label>`;
            level++;
            output += `${newline()}<span>${encode(optionName)}:</span>`;
            output += `${newline()}<input name="${encodeAttributeValue(name, isHmacOn)}" `;

            if (store.use_cart_validation) {
              output += `value="--OPEN--" data-replace="${encodeAttributeValue(value, isHmacOn)}"`;
            } else {
              output += `value="${encodeAttributeValue(value, isHmacOn)}"`;
            }

            if (group[0].required) {
              output += ` placeholder="${encode(this.t('preview.required'))}" required>`;
            } else {
              output += '>';
            }

            level--;
            output += `${newline()}</label>`;
          } else {
            addHiddenInput(name, value);
          }
        } else {
          output += `${newline()}<label>`;
          level++;
          output += `${newline()}<span>${encode(optionName)}:</span>`;
          output += `${newline()}<select name="${prefix}${optionName}">`;
          level++;

          group.forEach(option => {
            const optionIndex = product.custom_options.indexOf(option);
            const itemCategory = this.__getItemCategoryLoader(productIndex, optionIndex)?.data;
            const modifiers = this.__getOptionModifiers(option, itemCategory ?? null, currencyCode);
            const encodedValue = encodeAttributeValue(
              `${option.value ?? ''}${modifiers}`,
              isHmacOn
            );
            const encodedCaption = encode(option.value ?? '');
            output += `${newline()}<option value="${encodedValue}">${encodedCaption}</option>`;
          });

          level--;
          output += `${newline()}</select>`;
          level--;
          output += `${newline()}</label>`;
        }
      }

      if (needsFieldset) {
        level--;
        output += `${newline()}</fieldset>`;
      }
    }

    const submitCaptionSuffix = this.form.cart === 'checkout' ? 'checkout' : 'cart';
    const encodedSubmitCaption = encode(this.t(`preview.submit_caption_${submitCaptionSuffix}`));

    output += `${newline()}<button type="submit">${encodedSubmitCaption}</button>`;
    level--;
    output += `${newline()}</form>`;

    return output;
  }

  private __getItemsFormCode(): { snippet: string; store: string; error: string | null } {
    try {
      const snippet = this.__getItemsFormSnippet();
      const host = new URL(this.__resolvedCartUrl!).host;
      // The items form follows the theme of its store with `.foxycart.com` added to a bare name.
      return { snippet, store: host.includes('.') ? host : `${host}.foxycart.com`, error: null };
    } catch (err) {
      return { snippet: '', store: '', error: err.message };
    }
  }

  // The items form only reads a subset of what the HTML form can express. Anything outside of it
  // throws, so we never show a snippet that adds something different to the cart.
  private __getItemsFormSnippet() {
    if (!this.__canReadExtraData) throw new Error('error_access_denied');

    const store = this.__storeLoader?.data;
    if (!store) throw new Error('loading_extra_data_needed');
    if (store.use_cart_validation) throw new Error('items_form_hmac');

    const currencyCode = this.__resolvedCurrencyCode;
    const templateSet = this.__resolvedTemplateSet;
    const cartUrl = this.__resolvedCartUrl;

    if (!this.defaultDomain || !templateSet || !currencyCode || !cartUrl || !this.itemsFormScript) {
      throw new Error('loading_extra_data_needed');
    }

    if (this.form.cart === 'redirect') throw new Error('items_form_redirect');

    const items = this.form.items ?? [];

    for (let index = 0; index < items.length; ++index) {
      const product = items[index];

      if (product.item_category_uri && !this.__getItemCategoryLoader(index)?.data) {
        throw new Error('loading_extra_data_needed');
      }

      if (product.price_configurable) throw new Error('items_form_open_price');
      if (product.custom_options.length > 0) throw new Error('items_form_options');
      if (product.sub_enabled && product.sub_frequency) throw new Error('items_form_subscription');

      if (product.discount_name && product.discount_type && product.discount_details) {
        throw new Error('items_form_discount');
      }

      // The items form drops every field of an item that has no code.
      if (!product.code) throw new Error('paused_code_required');
    }

    const attr = (name: string, value: string | number) => {
      return ` ${name}="${escapeAttributeValue(String(value))}"`;
    };

    const host = new URL(cartUrl).host;
    const cart = this.form.cart === 'checkout' ? 'checkout' : 'add';
    let output = `<script type="module" src="${escapeAttributeValue(
      this.itemsFormScript
    )}"></script>`;
    output += `\n<foxy-items-form store-theme${attr('store', host)}${attr(
      'currency',
      currencyCode.toLowerCase()
    )}${attr('cart', cart)}>`;

    const addHiddenInput = (name: string, value: string) => {
      output += `\n  <input type="hidden"${attr('name', name)}${attr('value', value)}>`;
    };

    if (templateSet.code !== 'DEFAULT') addHiddenInput('template_set', templateSet.code);
    if (this.form.empty && this.form.empty !== 'false') addHiddenInput('empty', this.form.empty);
    if (this.form.coupon) addHiddenInput('coupon', this.form.coupon);

    for (let index = 0; index < items.length; ++index) {
      const product = items[index];
      const itemCategory = this.__getItemCategoryLoader(index)?.data;
      const resolvedMinQty = Math.max(1, product.quantity_min ?? 1);
      const resolvedMaxQty = Math.max(resolvedMinQty, product.quantity_max ?? Infinity);
      const name =
        product.name.trim() || this.t('items.item-group.item.basics-group.name.placeholder');

      let item = `\n  <foxy-item${attr('name', name)}${attr('price', product.price)}`;
      item += attr('code', product.code!);
      item += attr('quantity', product.quantity ?? 1);

      if (itemCategory && itemCategory.code !== 'DEFAULT')
        item += attr('category', itemCategory.code);
      if (product.parent_code) item += attr('parent_code', product.parent_code);

      if (product.image) {
        item += attr('image', product.image);
        if (product.url) item += attr('url', product.url);
      }

      if (product.expires_value) item += attr('expires', product.expires_value.toFixed(0));

      if (product.expires_format !== 'minutes') {
        if (resolvedMinQty !== 1) item += attr('quantity_min', resolvedMinQty.toFixed(0));
        if (resolvedMaxQty !== Infinity) item += attr('quantity_max', resolvedMaxQty.toFixed(0));
      }

      if (product.length) item += attr('length', product.length.toFixed(3));
      if (product.width) item += attr('width', product.width.toFixed(3));
      if (product.height) item += attr('height', product.height.toFixed(3));
      if (product.weight) item += attr('weight', product.weight.toFixed(3));

      output += `${item}></foxy-item>`;
    }

    return `${output}\n</foxy-items-form>`;
  }

  private __getAddToCartLinkHref() {
    const currencyCode = this.__resolvedCurrencyCode;
    const templateSet = this.__resolvedTemplateSet;
    const cartUrl = this.__resolvedCartUrl;
    const store = this.__storeLoader?.data;

    if (!this.defaultDomain || !templateSet || !store || !currencyCode || !cartUrl) {
      throw new Error('loading_extra_data_needed');
    }

    const query = new Map<string, string>();
    const setOrThrow = (name: string, value: string) => {
      if (store.use_cart_validation) {
        if (['&', '%', '=', '#'].some(c => name.includes(c))) {
          throw new Error('error_special_characters_present');
        } else {
          query.set(name, encodeURIComponent(value));
        }
      } else {
        query.set(encodeURIComponent(name), encodeURIComponent(value));
      }
    };

    if (templateSet.code !== 'DEFAULT') setOrThrow('template_set', templateSet.code);
    if (this.form.cart === 'checkout') setOrThrow('cart', 'checkout');
    if (this.form.redirect) setOrThrow('redirect', this.form.redirect);
    if (this.form.coupon) setOrThrow('coupon', this.form.coupon);
    if (this.form.empty && this.form.empty !== 'false') {
      setOrThrow('empty', this.form.empty);
    }

    for (let index = 0; index < (this.form.items?.length ?? 0); ++index) {
      const product = this.form.items![index];
      const prefix = index === 0 ? '' : `${index + 1}:`;
      const itemCategory = this.__getItemCategoryLoader(index)?.data;

      if (product.item_category_uri && !itemCategory) {
        throw new Error('loading_extra_data_needed');
      }

      if (product.price_configurable) {
        throw new Error('error_price_configurable');
      }

      if (new Set(product.custom_options.map(v => v.name)).size < product.custom_options.length) {
        throw new Error('error_duplicate_custom_option_names');
      }

      if (itemCategory && itemCategory.code !== 'DEFAULT') {
        setOrThrow(`${prefix}category`, itemCategory.code);
      }

      setOrThrow(`${prefix}name`, product.name);
      setOrThrow(`${prefix}price`, `${product.price}${currencyCode}`);

      if (product.code) {
        setOrThrow(`${prefix}code`, product.code);
      } else if (store.use_cart_validation) {
        throw new Error('paused_code_required');
      }

      if (product.parent_code) setOrThrow(`${prefix}parent_code`, product.parent_code);

      if (product.image) {
        setOrThrow(`${prefix}image`, product.image);
        if (product.url) setOrThrow(`${prefix}url`, product.url);
      }

      if (product.sub_enabled) {
        if (product.sub_frequency) {
          setOrThrow(`${prefix}sub_frequency`, product.sub_frequency);

          if (product.sub_startdate) {
            if (product.sub_startdate_format === 'yyyymmdd') {
              const date = new Date(product.sub_startdate);
              const year = date.getFullYear();
              const month = (date.getMonth() + 1).toString().padStart(2, '0');
              const day = date.getDate().toString().padStart(2, '0');
              setOrThrow(`${prefix}sub_startdate`, `${year}${month}${day}`);
            } else {
              setOrThrow(`${prefix}sub_startdate`, String(product.sub_startdate));
            }
          }

          if (product.sub_enddate) {
            if (product.sub_enddate_format === 'yyyymmdd') {
              const date = new Date(product.sub_enddate);
              const year = date.getFullYear();
              const month = (date.getMonth() + 1).toString().padStart(2, '0');
              const day = date.getDate().toString().padStart(2, '0');
              setOrThrow(`${prefix}sub_enddate`, `${year}${month}${day}`);
            } else {
              setOrThrow(`${prefix}sub_enddate`, String(product.sub_enddate));
            }
          }
        }
      }

      if (product.discount_name && product.discount_type && product.discount_details) {
        setOrThrow(
          `${prefix}discount_${product.discount_type}`,
          `${product.discount_name}{${product.discount_details}}`
        );
      }

      if (product.expires_value) {
        if (product.expires_format === 'timestamp') {
          setOrThrow(`${prefix}expires`, product.expires_value.toFixed(0));
        } else {
          setOrThrow(`${prefix}expires`, product.expires_value.toFixed(0));
        }
      }

      if ((product.quantity ?? 1) > 1) {
        setOrThrow(`${prefix}quantity`, (product.quantity ?? 1).toFixed(0));
      }

      if (product.expires_format !== 'minutes') {
        if (product.quantity_min) {
          setOrThrow(`${prefix}quantity_min`, product.quantity_min.toString());
        }
        if (product.quantity_max) {
          setOrThrow(`${prefix}quantity_max`, product.quantity_max.toString());
        }
      }

      if (product.weight) setOrThrow(`${prefix}weight`, product.weight.toFixed(3));
      if (product.length) setOrThrow(`${prefix}length`, product.length.toFixed(3));
      if (product.width) setOrThrow(`${prefix}width`, product.width.toFixed(3));
      if (product.height) setOrThrow(`${prefix}height`, product.height.toFixed(3));

      for (let optionIndex = 0; optionIndex < product.custom_options.length; ++optionIndex) {
        const option = product.custom_options[optionIndex];
        if (option.value_configurable) throw new Error('error_option_value_configurable');

        const itemCategory = this.__getItemCategoryLoader(index, optionIndex)?.data;
        const modifiers = this.__getOptionModifiers(option, itemCategory ?? null, currencyCode);
        setOrThrow(`${prefix}${option.name}`, `${option.value ?? ''}${modifiers}`);
      }
    }

    return `${cartUrl}?${Array.from(query.entries())
      .map(([key, value]) => `${key}=${value}`)
      .join('&')}`;
  }

  private __getAddToCartCode() {
    if (!this.__canReadExtraData) {
      return {
        linkHref: '',
        linkHrefError: 'error_access_denied',
        formHTML: '',
        formHTMLError: 'error_access_denied',
      };
    }

    const store = this.__storeLoader?.data;
    if (!this.encodeHelper || !store) {
      return {
        linkHref: '',
        linkHrefError: 'loading_extra_data_needed',
        formHTML: '',
        formHTMLError: 'loading_extra_data_needed',
      };
    }

    const checkEquality = store.use_cart_validation;
    let formHTMLError: string | null = null;
    let linkHrefError: string | null = null;
    let formHTML = '';
    let linkHref = '';

    try {
      formHTML = this.__getAddToCartFormHTML();
    } catch (err) {
      formHTMLError = err.message;
    }

    let unsignedCode = formHTML;

    try {
      linkHref = this.__getAddToCartLinkHref();
      if (linkHref) {
        const linkHTML = `<a href="${encodeAttributeValue(
          linkHref,
          checkEquality
        )}">Add to cart</a>`;
        unsignedCode = `${formHTML}${this.__signingSeparator}${linkHTML}`;
      }
    } catch (err) {
      linkHrefError = err.message;
      linkHref = '';
    }

    if (unsignedCode === this.__previousUnsignedCode && this.__previousSignedCode) {
      const [formHTML, linkHTML] = this.__previousSignedCode.split(this.__signingSeparator);
      return {
        linkHref: linkHTML ? decode(linkHTML.substring(9, linkHTML.length - 17)) : '',
        linkHrefError,
        formHTML,
        formHTMLError,
      };
    }

    this.__previousUnsignedCode = unsignedCode;
    this.__previousSignedCode = '';

    if (store.use_cart_validation) this.__signAsync(unsignedCode, this.encodeHelper);
    return { formHTML, formHTMLError, linkHref, linkHrefError };
  }

  private __getOptionModifiers(
    option: Required<Data>['items'][number]['custom_options'][number],
    optionItemCategory: Resource<Rels.ItemCategory> | null,
    currencyCode: string
  ) {
    if (option.value_configurable) return '';
    const modifiers = [];

    if (option.price) {
      const operator = option.replace_price ? ':' : Math.sign(option.price) === -1 ? '-' : '+';
      if (option.replace_price || option.price !== 0)
        modifiers.push(`p${operator}${Math.abs(option.price)}${currencyCode}`);
    }

    if (option.weight) {
      const operator = option.replace_weight ? ':' : Math.sign(option.weight) === -1 ? '-' : '+';
      if (option.replace_weight || option.weight !== 0)
        modifiers.push(`w${operator}${Math.abs(option.weight)}`);
    }

    if (option.item_category_uri && !optionItemCategory) return '';
    if (optionItemCategory) modifiers.push(`y:${optionItemCategory.code}`);

    if (option.code) {
      const operator = option.replace_code ? ':' : '+';
      if (option.replace_code || option.code !== '') modifiers.push(`c${operator}${option.code}`);
    }

    return modifiers.length ? `{${modifiers.join('|')}}` : '';
  }
}
