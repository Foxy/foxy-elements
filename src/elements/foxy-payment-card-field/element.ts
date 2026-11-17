import type { CardEmbedTokenizeErrorCode } from "@foxy.io/sdk/checkout";
import { getRequiredEnvVar } from "@/lib/required-env";
import { ALWAYS_VALID } from "@/lib/validity";
import {
  THEME_DEFINITION_BY_ATTRIBUTE,
  ThemeMixin,
  type ThemeAttributeName,
  type ThemeMixinMethods,
  type ThemePropertyValues,
} from "@/lib/theme-mixin";
import {
  deriveInputMetrics,
  type DerivedInputMetrics,
} from "@/lib/theme-attribute-sync";
import { defaultTheme } from "@foxy.io/design-system/theme";

export const PAYMENT_CARD_FIELD_ELEMENT_TAG = "foxy-payment-card-field";

export const paymentCardFieldEvents = {
  load: "load",
  resize: "resize",
  tokenizationSuccess: "tokenizationsuccess",
  tokenizationError: "tokenizationerror",
  errorMessageChange: "errormessagechange",
} as const;

// app-php serves the card-entry shell and the vault mint it posts to on the
// tokenization origin, which is not the host foxy-ach-field uses. Both values
// are inlined at build time: the element has never read a runtime origin.
const DEFAULT_CARD_SECURE_ORIGIN = getRequiredEnvVar("VITE_CARD_EMBED_ORIGIN");
const DEFAULT_EMBED_PATH = getRequiredEnvVar("VITE_CARD_EMBED_PATH");

type PaymentCardFieldMode = "card" | "card_csc";
type EmbedValidationField = "cc_number" | "cc_exp" | "cc_csc" | "form";
type EmbedValidationCode =
  | "value_missing"
  | "pattern_mismatch"
  | "range_underflow"
  | "card_brand_unsupported"
  | "invalid_state"
  // Refusals the mint makes that no client-side check can. They have no native
  // constraint equivalent, so toValidityFlags leaves them on customError.
  | "card_number_invalid"
  | "card_expiry_invalid"
  | "card_csc_invalid";

export type PaymentCardFieldOption = {
  mode: PaymentCardFieldMode;
  // The config key the shell resolves everything from: gateway, live/test
  // credentials and accepted brands. A gateway id resolves none of that.
  templateSetId?: number;
  // The checkout session the mint binds the reference to. Absent for
  // portal/admin card save, which rests on the vault's claim and TTL instead.
  sessionId?: string;
  // The saved card a card_csc mint confirms. Without it the mint falls back to
  // the customer's default card.
  paymentMethodId?: string;
  translationCardNumberLabel?: string;
  translationCardNumberPlaceholder?: string;
  translationCardExpirationLabel?: string;
  translationCardExpirationPlaceholder?: string;
  translationCardCscLabel?: string;
  translationCardCscPlaceholder?: string;
};

type TokenizeDeferred = {
  resolve: (value: TokenizationSuccessEventDetail) => void;
  reject: (error: Error) => void;
  timeoutId: number;
};

type TokenizationSuccessEventDetail = {
  token: string;
  requestId?: string;
  cardBrand?: string;
  last4?: string;
  expirationMonth?: number;
  expirationYear?: number;
};

type TokenizationErrorEventDetail = {
  code: CardEmbedTokenizeErrorCode;
  message?: string;
  requestId?: string;
};

type ResizeEventDetail = {
  height: string;
};

type PaymentCardFieldEventMap = HTMLElementEventMap & {
  load: Event;
  resize: CustomEvent<ResizeEventDetail>;
  tokenizationsuccess: CustomEvent<TokenizationSuccessEventDetail>;
  tokenizationerror: CustomEvent<TokenizationErrorEventDetail>;
  errormessagechange: Event;
};

const THEME_ATTR_TO_QUERY_KEY = {
  "theme-background-field": "theme_background",
  "theme-color-secondary": "theme_input_placeholder_color",
  "theme-color-body": "theme_input_text_color",
  "theme-color-error": "theme_input_error_text_color",
} as const satisfies Partial<Record<ThemeAttributeName, string>>;

type ThemeQueryAttributeName = keyof typeof THEME_ATTR_TO_QUERY_KEY;

const THEME_QUERY_ATTRIBUTE_NAMES = Object.keys(
  THEME_ATTR_TO_QUERY_KEY,
) as ThemeQueryAttributeName[];

const MODE_ATTRIBUTE = "mode";
const DISABLED_ATTRIBUTE = "disabled";
const LANG_ATTRIBUTE = "lang";
const TEMPLATE_SET_ID_ATTRIBUTE = "template-set-id";
const SESSION_ID_ATTRIBUTE = "session-id";
const PAYMENT_METHOD_ID_ATTRIBUTE = "payment-method-id";
const TRANSLATION_CARD_NUMBER_LABEL_ATTRIBUTE = "translation-card-number-label";
const TRANSLATION_CARD_NUMBER_PLACEHOLDER_ATTRIBUTE =
  "translation-card-number-placeholder";
const TRANSLATION_CARD_EXPIRATION_LABEL_ATTRIBUTE =
  "translation-card-expiration-label";
const TRANSLATION_CARD_EXPIRATION_PLACEHOLDER_ATTRIBUTE =
  "translation-card-expiration-placeholder";
const TRANSLATION_CARD_CSC_LABEL_ATTRIBUTE = "translation-card-csc-label";
const TRANSLATION_CARD_CSC_PLACEHOLDER_ATTRIBUTE =
  "translation-card-csc-placeholder";

const TRANSLATION_ATTRIBUTE_TO_KEY = {
  [TRANSLATION_CARD_NUMBER_LABEL_ATTRIBUTE]: "cc_number_label",
  [TRANSLATION_CARD_NUMBER_PLACEHOLDER_ATTRIBUTE]: "cc_number_placeholder",
  [TRANSLATION_CARD_EXPIRATION_LABEL_ATTRIBUTE]: "cc_exp_label",
  [TRANSLATION_CARD_EXPIRATION_PLACEHOLDER_ATTRIBUTE]: "cc_exp_placeholder",
  [TRANSLATION_CARD_CSC_LABEL_ATTRIBUTE]: "cc_csc_label",
  [TRANSLATION_CARD_CSC_PLACEHOLDER_ATTRIBUTE]: "cc_csc_placeholder",
} as const;

type TranslationAttributeName = keyof typeof TRANSLATION_ATTRIBUTE_TO_KEY;
const TRANSLATION_ATTRIBUTE_NAMES = Object.keys(
  TRANSLATION_ATTRIBUTE_TO_KEY,
) as TranslationAttributeName[];

const TRANSLATION_PROPERTY_TO_ATTRIBUTE = {
  translationCardNumberLabel: TRANSLATION_CARD_NUMBER_LABEL_ATTRIBUTE,
  translationCardNumberPlaceholder:
    TRANSLATION_CARD_NUMBER_PLACEHOLDER_ATTRIBUTE,
  translationCardExpirationLabel: TRANSLATION_CARD_EXPIRATION_LABEL_ATTRIBUTE,
  translationCardExpirationPlaceholder:
    TRANSLATION_CARD_EXPIRATION_PLACEHOLDER_ATTRIBUTE,
  translationCardCscLabel: TRANSLATION_CARD_CSC_LABEL_ATTRIBUTE,
  translationCardCscPlaceholder: TRANSLATION_CARD_CSC_PLACEHOLDER_ATTRIBUTE,
} as const;

type TranslationPropertyName = keyof typeof TRANSLATION_PROPERTY_TO_ATTRIBUTE;

function normalizeStringAttribute(
  value: string | null | undefined,
): string | undefined {
  return value?.trim() || undefined;
}

function normalizeUrl(secureOrigin: string): URL | null {
  try {
    const url = new URL(secureOrigin);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return new URL(DEFAULT_EMBED_PATH, `${url.origin}/`);
  } catch {
    return null;
  }
}

function normalizeValidationField(value: unknown): EmbedValidationField | null {
  switch (value) {
    case "cc-number":
    case "cc_number":
      return "cc_number";
    case "cc-exp":
    case "cc_exp":
      return "cc_exp";
    case "cc-csc":
    case "cc_csc":
      return "cc_csc";
    case "form":
      return "form";
    default:
      return null;
  }
}

function toValidationMessage(
  field: EmbedValidationField,
  code: EmbedValidationCode | null,
): string | null {
  if (!code) return null;

  if (field === "cc_number") {
    return code === "card_brand_unsupported"
      ? "This card brand is not accepted."
      : "Please enter a valid card number.";
  }

  if (field === "cc_exp") {
    return "Please enter a valid expiration date.";
  }

  if (field === "cc_csc") {
    return "Please enter a valid security code.";
  }

  return "Card details are invalid.";
}

// The embed already knows why a field failed, so report it as the matching
// constraint rather than collapsing everything onto customError. That is what
// lets a consumer reading `validity` tell a blank field from a malformed one
// and pick its own wording. `card_brand_unsupported` and `invalid_state` have
// no native equivalent -- they are business rules, not format problems -- so
// they stay customError, as does an invalid field that sent no code.
function toValidityFlags(code: EmbedValidationCode | null): ValidityStateFlags {
  switch (code) {
    case "value_missing":
      return { valueMissing: true };
    case "pattern_mismatch":
      return { patternMismatch: true };
    case "range_underflow":
      return { rangeUnderflow: true };
    default:
      return { customError: true };
  }
}

// Copy per refusal context. Deliberately exhaustive with no default: the union
// comes from the SDK, so a context added there fails typecheck here rather than
// reaching a shopper as a blank message.
function toErrorMessage(code: CardEmbedTokenizeErrorCode): string {
  switch (code) {
    case "invalid_state":
      return "Secure card fields are not ready yet.";
    case "invalid_config":
      return "Secure card embed configuration is incomplete.";
    case "tokenization_failed":
      return "Unable to tokenize card details.";
    case "tokenization_network_error":
      return "Could not reach the payment service. Please try again.";
    case "card_number_invalid":
      return "Please enter a valid card number.";
    case "card_expiry_invalid":
      return "Please enter a valid expiration date.";
    case "card_csc_invalid":
      return "Please enter a valid security code.";
    case "card_brand_unsupported":
      return "This card brand is not accepted.";
    case "saved_card_unavailable":
      return "Your saved card is unavailable. Please enter a card.";
    case "tokenization_config_stale":
      return "This store's payment settings changed. Please re-enter your card.";
    case "tokenization_not_supported_for_provider":
      return "This payment gateway does not accept cards entered here.";
    case "rate_limited":
      return "Too many attempts. Please wait and try again.";
    case "malformed_request":
    case "method_not_allowed":
      return "Unable to tokenize card details.";
  }
}

const TOKENIZE_ERROR_CODES = new Set<string>([
  "invalid_state",
  "invalid_config",
  "tokenization_failed",
  "tokenization_network_error",
  "card_number_invalid",
  "card_expiry_invalid",
  "card_csc_invalid",
  "card_brand_unsupported",
  "saved_card_unavailable",
  "tokenization_config_stale",
  "tokenization_not_supported_for_provider",
  "rate_limited",
  "malformed_request",
  "method_not_allowed",
] satisfies CardEmbedTokenizeErrorCode[]);

function isTokenizeErrorCode(
  value: unknown,
): value is CardEmbedTokenizeErrorCode {
  return typeof value === "string" && TOKENIZE_ERROR_CODES.has(value);
}

function normalizeMode(value: string | null | undefined): PaymentCardFieldMode {
  return value === "card_csc" ? "card_csc" : "card";
}

function normalizeTemplateSetId(
  value: string | null | undefined,
): number | undefined {
  if (value === null || value === undefined) return undefined;
  const parsed = Number.parseInt(value.trim(), 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}

const ThemeableHTMLElement = ThemeMixin(HTMLElement);

export class PaymentCardFieldElement extends ThemeableHTMLElement {
  static formAssociated = true;

  static get observedAttributes(): string[] {
    return [
      MODE_ATTRIBUTE,
      DISABLED_ATTRIBUTE,
      LANG_ATTRIBUTE,
      TEMPLATE_SET_ID_ATTRIBUTE,
      SESSION_ID_ATTRIBUTE,
      PAYMENT_METHOD_ID_ATTRIBUTE,
      ...TRANSLATION_ATTRIBUTE_NAMES,
      ...ThemeableHTMLElement.themeAttributeNames,
    ];
  }

  private _disabled = false;
  private _mode: PaymentCardFieldMode = "card";
  private _lang: string | undefined;
  private _templateSetId: number | undefined;
  private _sessionId: string | undefined;
  private _paymentMethodId: string | undefined;
  private _iframe: HTMLIFrameElement | null = null;
  private _port: MessagePort | null = null;
  private _fallbackRequestCounter = 0;
  private _pendingTokenizes = new Map<string, TokenizeDeferred>();
  private _ready = false;
  private _fieldValidation = new Map<
    EmbedValidationField,
    { valid: boolean; message: string | null; code: EmbedValidationCode | null }
  >();
  private _focused = false;
  private _touched = false;
  private _invalid = false;
  private _errorMessage = "";
  private _internals: ElementInternals | null;

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._internals =
      typeof this.attachInternals === "function"
        ? this.attachInternals()
        : null;

    this._disabled = this.hasAttribute(DISABLED_ATTRIBUTE);
    this._mode = normalizeMode(this.getAttribute(MODE_ATTRIBUTE));
    this._lang = this.getAttribute(LANG_ATTRIBUTE)?.trim() || undefined;
    this._templateSetId = normalizeTemplateSetId(
      this.getAttribute(TEMPLATE_SET_ID_ATTRIBUTE),
    );
    this._sessionId =
      this.getAttribute(SESSION_ID_ATTRIBUTE)?.trim() || undefined;
    this._paymentMethodId =
      this.getAttribute(PAYMENT_METHOD_ID_ATTRIBUTE)?.trim() || undefined;
    this._syncPublicStates();
  }

  addEventListener<K extends keyof PaymentCardFieldEventMap>(
    type: K,
    listener: (
      this: PaymentCardFieldElement,
      event: PaymentCardFieldEventMap[K],
    ) => void,
    options?: boolean | AddEventListenerOptions,
  ): void;
  addEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions,
  ): void;
  addEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions,
  ): void {
    super.addEventListener(type, listener, options);
  }

  removeEventListener<K extends keyof PaymentCardFieldEventMap>(
    type: K,
    listener: (
      this: PaymentCardFieldElement,
      event: PaymentCardFieldEventMap[K],
    ) => void,
    options?: boolean | EventListenerOptions,
  ): void;
  removeEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | EventListenerOptions,
  ): void;
  removeEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | EventListenerOptions,
  ): void {
    super.removeEventListener(type, listener, options);
  }

  get mode(): PaymentCardFieldMode {
    return this._mode;
  }

  set mode(value: PaymentCardFieldMode) {
    const normalized = normalizeMode(value);
    const changed = this._mode !== normalized;

    if (changed) this._mode = normalized;

    // Reflected even when the state did not change. `card` is this element's
    // own default, so assigning it is a no-op for state — and returning here
    // would leave the field with no `mode` attribute at all, invisible to
    // attribute selectors, CSS and devtools. Assigned before the write so
    // attributeChangedCallback sees the state it is about to be told about and
    // stops, which is what keeps the iframe from mounting twice.
    if (this.getAttribute(MODE_ATTRIBUTE) !== normalized) {
      this.setAttribute(MODE_ATTRIBUTE, normalized);
    }

    if (!changed) return;

    this._syncAggregateValidity();
    if (this.isConnected) this._mountIframe();
  }

  get templateSetId(): number | undefined {
    return this._templateSetId;
  }

  set templateSetId(value: number | undefined) {
    if (this._templateSetId === value) return;

    this._templateSetId = value;
    if (value === undefined) {
      this.removeAttribute(TEMPLATE_SET_ID_ATTRIBUTE);
    } else if (this.getAttribute(TEMPLATE_SET_ID_ATTRIBUTE) !== String(value)) {
      this.setAttribute(TEMPLATE_SET_ID_ATTRIBUTE, String(value));
    }

    if (this.isConnected) this._mountIframe();
  }

  get sessionId(): string | undefined {
    return this._sessionId;
  }

  set sessionId(value: string | undefined) {
    if (this._sessionId === value) return;

    this._sessionId = value;
    if (value === undefined) {
      this.removeAttribute(SESSION_ID_ATTRIBUTE);
    } else if (this.getAttribute(SESSION_ID_ATTRIBUTE) !== value) {
      this.setAttribute(SESSION_ID_ATTRIBUTE, value);
    }

    if (this.isConnected) this._mountIframe();
  }

  get paymentMethodId(): string | undefined {
    return this._paymentMethodId;
  }

  set paymentMethodId(value: string | undefined) {
    if (this._paymentMethodId === value) return;

    this._paymentMethodId = value;
    if (value === undefined) {
      this.removeAttribute(PAYMENT_METHOD_ID_ATTRIBUTE);
    } else if (this.getAttribute(PAYMENT_METHOD_ID_ATTRIBUTE) !== value) {
      this.setAttribute(PAYMENT_METHOD_ID_ATTRIBUTE, value);
    }

    if (this.isConnected) this._mountIframe();
  }

  get disabled(): boolean {
    return this._disabled;
  }

  set disabled(value: boolean) {
    const normalized = Boolean(value);
    if (this._disabled === normalized) return;

    this._applyDisabledState(normalized);
    if (normalized) {
      this.setAttribute(DISABLED_ATTRIBUTE, "");
    } else {
      this.removeAttribute(DISABLED_ATTRIBUTE);
    }
  }

  get translationCardNumberLabel(): string | undefined {
    return this._getTranslationProperty("translationCardNumberLabel");
  }

  set translationCardNumberLabel(value: string | undefined) {
    this._setTranslationProperty("translationCardNumberLabel", value);
  }

  get translationCardNumberPlaceholder(): string | undefined {
    return this._getTranslationProperty("translationCardNumberPlaceholder");
  }

  set translationCardNumberPlaceholder(value: string | undefined) {
    this._setTranslationProperty("translationCardNumberPlaceholder", value);
  }

  get translationCardExpirationLabel(): string | undefined {
    return this._getTranslationProperty("translationCardExpirationLabel");
  }

  set translationCardExpirationLabel(value: string | undefined) {
    this._setTranslationProperty("translationCardExpirationLabel", value);
  }

  get translationCardExpirationPlaceholder(): string | undefined {
    return this._getTranslationProperty("translationCardExpirationPlaceholder");
  }

  set translationCardExpirationPlaceholder(value: string | undefined) {
    this._setTranslationProperty("translationCardExpirationPlaceholder", value);
  }

  get translationCardCscLabel(): string | undefined {
    return this._getTranslationProperty("translationCardCscLabel");
  }

  set translationCardCscLabel(value: string | undefined) {
    this._setTranslationProperty("translationCardCscLabel", value);
  }

  get translationCardCscPlaceholder(): string | undefined {
    return this._getTranslationProperty("translationCardCscPlaceholder");
  }

  set translationCardCscPlaceholder(value: string | undefined) {
    this._setTranslationProperty("translationCardCscPlaceholder", value);
  }

  formDisabledCallback(disabled: boolean): void {
    this.disabled = disabled;
  }

  // `ElementInternals` does not mirror these onto the element, so a consumer
  // reading which constraint failed needs them forwarded explicitly.
  get validity(): ValidityState {
    return this._internals?.validity ?? ALWAYS_VALID;
  }

  get validationMessage(): string {
    return this._internals?.validationMessage ?? "";
  }

  /**
   * The card error the shopper should see, in the frame's own translation:
   * the first field they left invalid, or every empty one after a refused
   * tokenize. Empty when there is none. Show it below the field and re-read
   * it on `errormessagechange`. The frame describes its inputs with the same
   * text for screen readers.
   */
  get errorMessage(): string {
    return this._errorMessage;
  }

  get willValidate(): boolean {
    return this._internals?.willValidate ?? false;
  }

  checkValidity(): boolean {
    return this._internals?.checkValidity() ?? true;
  }

  reportValidity(): boolean {
    return this._internals?.reportValidity() ?? true;
  }

  connectedCallback(): void {
    window.addEventListener("message", this._onEmbedAnnounce);
    this._mountIframe();
  }

  disconnectedCallback(): void {
    window.removeEventListener("message", this._onEmbedAnnounce);
    this._teardown();
  }

  attributeChangedCallback(
    name: string,
    oldValue: string | null,
    newValue: string | null,
  ): void {
    if (oldValue === newValue) return;

    if (name === MODE_ATTRIBUTE) {
      const normalized = normalizeMode(newValue);
      if (newValue !== null && newValue !== normalized) {
        this.setAttribute(MODE_ATTRIBUTE, normalized);
        return;
      }

      if (this._mode === normalized) return;
      this._mode = normalized;
      if (this.isConnected) this._mountIframe();
      return;
    }

    if (name === DISABLED_ATTRIBUTE) {
      this._applyDisabledState(newValue !== null);
      return;
    }

    if (name === LANG_ATTRIBUTE) {
      this._lang = newValue?.trim() || undefined;
      if (this.isConnected) this._mountIframe();
      return;
    }

    if (name === TEMPLATE_SET_ID_ATTRIBUTE) {
      this._templateSetId = normalizeTemplateSetId(newValue);
      if (this.isConnected) this._mountIframe();
      return;
    }

    if (name === SESSION_ID_ATTRIBUTE) {
      this._sessionId = newValue?.trim() || undefined;
      if (this.isConnected) this._mountIframe();
      return;
    }

    if (name === PAYMENT_METHOD_ID_ATTRIBUTE) {
      this._paymentMethodId = newValue?.trim() || undefined;
      if (this.isConnected) this._mountIframe();
      return;
    }

    if (
      TRANSLATION_ATTRIBUTE_NAMES.includes(name as TranslationAttributeName)
    ) {
      if (this.isConnected) this._mountIframe();
      return;
    }

    if (
      !ThemeableHTMLElement.themeAttributeNames.includes(
        name as ThemeAttributeName,
      )
    ) {
      return;
    }
    if (!this.isConnected) return;

    this._mountIframe();
  }

  clear(): void {
    this._postPort({ type: "clear" });
  }

  tokenize(requestId?: string): Promise<TokenizationSuccessEventDetail> {
    if (!this._port || !this._ready) {
      const error = this._emitTokenizeError("invalid_state", requestId);
      return Promise.reject(error);
    }

    const normalizedRequestId =
      requestId ??
      `card-tokenize-${++this._fallbackRequestCounter}-${Date.now()}`;

    if (this._pendingTokenizes.has(normalizedRequestId)) {
      const error = this._emitTokenizeError(
        "invalid_state",
        normalizedRequestId,
        `Tokenization request "${normalizedRequestId}" is already pending.`,
      );
      return Promise.reject(error);
    }

    return new Promise((resolve, reject) => {
      const timeoutId = window.setTimeout(() => {
        this._pendingTokenizes.delete(normalizedRequestId);
        reject(
          this._emitTokenizeError("tokenization_failed", normalizedRequestId),
        );
      }, 30000);

      this._pendingTokenizes.set(normalizedRequestId, {
        resolve,
        reject,
        timeoutId,
      });
      this._postPort({ type: "tokenization_request", id: normalizedRequestId });
    });
  }

  private _teardown(): void {
    this._ready = false;
    this._focused = false;
    this._touched = false;
    this._invalid = false;
    this._syncPublicStates();
    this._setErrorMessage("");

    this._disconnectPort();
    this._rejectPendingTokenizes("Card tokenization aborted.");

    this._iframe?.remove();
    this._iframe = null;
  }

  private _mountIframe(): void {
    const shadowRoot = this.shadowRoot;
    if (!shadowRoot) return;

    this._ready = false;
    this._fieldValidation.clear();
    this._setErrorMessage("");
    this._disconnectPort();
    this._rejectPendingTokenizes("Card tokenization aborted.");
    this._iframe?.remove();
    this._iframe = null;

    const iframe = document.createElement("iframe");
    iframe.setAttribute("part", "iframe");
    iframe.setAttribute("scrolling", "no");
    iframe.title =
      this._mode === "card_csc"
        ? "Secure card security code"
        : "Secure card details";
    iframe.style.display = "block";
    iframe.style.width = "100%";
    const initialHeight = this._resolveInitialIframeHeight();
    iframe.style.height = initialHeight;
    iframe.style.minHeight = initialHeight;
    iframe.style.border = "0";
    iframe.style.background = "transparent";
    iframe.style.overflow = "hidden";
    iframe.style.visibility = "hidden";
    iframe.style.opacity = "0";
    iframe.style.transition = "opacity 120ms ease";
    iframe.addEventListener("focus", this._onIframeFocus);
    iframe.addEventListener("blur", this._onIframeBlur);
    iframe.addEventListener("pointerdown", this._onIframePointerDown);

    const iframeUrl = this._buildIframeUrl();
    if (iframeUrl) {
      iframe.src = iframeUrl;
    } else {
      iframe.setAttribute(
        "srcdoc",
        "<!doctype html><html><body></body></html>",
      );
    }

    iframe.addEventListener("load", () => this._connectPort(iframe));

    const hostStyle = document.createElement("style");
    hostStyle.textContent = ":host { display: block; }";
    while (shadowRoot.firstChild) shadowRoot.removeChild(shadowRoot.firstChild);
    shadowRoot.appendChild(hostStyle);
    shadowRoot.appendChild(iframe);
    this._iframe = iframe;
  }

  private _resolveThemeMetrics(): DerivedInputMetrics {
    return deriveInputMetrics({
      controlSize:
        this.getThemeProperty("themeSizeControl") ?? defaultTheme.size.control,
      borderWidth:
        this.getThemeProperty("themeSizeFieldBorderWidth") ??
        this.getThemeProperty("themeSizeBorderWidth") ??
        defaultTheme.size.fieldBorderWidth,
      fontBody:
        this.getThemeProperty("themeFontBody") ?? defaultTheme.font.body,
    });
  }

  private _resolveInitialIframeHeight(): string {
    const metrics = this._resolveThemeMetrics();
    return `${metrics.heightPx}px`;
  }

  // The card-entry shell pulls the embed in with a dynamic import(), which the
  // iframe's `load` event does not wait for. The connect posted from that load
  // listener can therefore reach a document with no message listener yet, and a
  // transferred MessagePort delivered to nobody is simply lost -- the embed then
  // queues its "ready" forever and the field never becomes visible. The embed
  // announces once it can receive, so answer that with a fresh port.
  private _onEmbedAnnounce = (event: MessageEvent<unknown>): void => {
    const iframe = this._iframe;
    if (!iframe) return;

    // This hands out a live port, so only ever to our own frame.
    if (!event.source || event.source !== iframe.contentWindow) return;

    const url = normalizeUrl(DEFAULT_CARD_SECURE_ORIGIN);
    if (!url || event.origin !== url.origin) return;

    const data = event.data;
    if (!data || typeof data !== "object") return;
    if ((data as Record<string, unknown>)["type"] !== "awaiting-connect") return;

    this._connectPort(iframe);
  };

  private _onIframeFocus = (): void => {
    if (this._disabled) return;
    this._focused = true;
    this._touched = true;
    this._syncPublicStates();
  };

  private _onIframePointerDown = (): void => {
    if (this._disabled) return;
    // Chrome does not fire the focus event on cross-origin iframe elements
    // when the user clicks inside them. pointerdown fires reliably before
    // the click is processed inside the iframe, so we use it as a proxy
    // to set the focused state on click.
    this._focused = true;
    this._touched = true;
    this._syncPublicStates();
  };

  private _onIframeBlur = (): void => {
    this._focused = false;
    this._syncPublicStates();
  };

  private _applyIframeHeight(nextHeight: string): void {
    if (!this._iframe) return;

    const normalizedHeight = nextHeight.trim();
    if (!normalizedHeight) return;

    const numericHeight = Number.parseFloat(normalizedHeight);
    if (Number.isFinite(numericHeight) && numericHeight <= 0) {
      this._iframe.style.height = this._resolveInitialIframeHeight();
      return;
    }

    this._iframe.style.height = normalizedHeight;
  }

  private _buildIframeUrl(): string | null {
    const url = normalizeUrl(DEFAULT_CARD_SECURE_ORIGIN);
    if (!url) return null;

    url.searchParams.set("mode", this._mode);

    if (this._lang) {
      url.searchParams.set("lang", this._lang);
    }

    if (this._templateSetId !== undefined) {
      url.searchParams.set("template_set_id", String(this._templateSetId));
    }

    // Forwarded exactly as given. The mint rejects a session id it could not
    // have issued; dropping a malformed one here would mint a sessionless
    // reference instead, which is spendable from any session at all.
    if (this._sessionId) {
      url.searchParams.set("session_id", this._sessionId);
    }

    if (this._mode === "card_csc" && this._paymentMethodId) {
      url.searchParams.set("payment_method_id", this._paymentMethodId);
    }

    for (const attrName of THEME_QUERY_ATTRIBUTE_NAMES) {
      const value = this.getThemeProperty(
        THEME_DEFINITION_BY_ATTRIBUTE[attrName].property,
      );
      if (!value) continue;
      url.searchParams.set(THEME_ATTR_TO_QUERY_KEY[attrName], value);
    }

    const metrics = this._resolveThemeMetrics();

    url.searchParams.set("theme_input_height", `${metrics.heightPx}px`);
    url.searchParams.set(
      "theme_input_padding",
      `${metrics.paddingY} ${metrics.paddingX}`,
    );
    url.searchParams.set("theme_input_padding_x", metrics.paddingX);
    url.searchParams.set("theme_input_padding_y", metrics.paddingY);
    url.searchParams.set("theme_font_sans", metrics.fontFamily);
    url.searchParams.set("theme_input_font_size", metrics.fontSize);

    for (const attrName of TRANSLATION_ATTRIBUTE_NAMES) {
      const value = this.getAttribute(attrName)?.trim();
      if (!value) continue;
      url.searchParams.set(
        `translations_${TRANSLATION_ATTRIBUTE_TO_KEY[attrName]}`,
        value,
      );
    }

    return url.toString();
  }

  private _getTranslationProperty(
    name: TranslationPropertyName,
  ): string | undefined {
    return normalizeStringAttribute(
      this.getAttribute(TRANSLATION_PROPERTY_TO_ATTRIBUTE[name]),
    );
  }

  private _setTranslationProperty(
    name: TranslationPropertyName,
    value: string | undefined,
  ): void {
    this._setStringAttribute(TRANSLATION_PROPERTY_TO_ATTRIBUTE[name], value);
  }

  private _setStringAttribute(name: string, value: string | undefined): void {
    const normalized = normalizeStringAttribute(value);

    if (normalized === undefined) {
      this.removeAttribute(name);
      return;
    }

    if (this.getAttribute(name) !== normalized) {
      this.setAttribute(name, normalized);
    }
  }

  private _connectPort(iframe: HTMLIFrameElement): void {
    const contentWindow = iframe.contentWindow;
    const url = normalizeUrl(DEFAULT_CARD_SECURE_ORIGIN);

    if (!contentWindow || !url) return;

    if (this._port) {
      this._port.onmessage = null;
      this._port.close();
    }

    const channel = new MessageChannel();
    channel.port1.onmessage = (event) => this._handlePortMessage(event);
    channel.port1.start();

    contentWindow.postMessage("connect", url.origin, [channel.port2]);
    this._port = channel.port1;
    this._syncDisabledState();
  }

  private _handlePortMessage(event: MessageEvent<string>): void {
    if (typeof event.data !== "string") return;

    let data: unknown;

    try {
      data = JSON.parse(event.data);
    } catch {
      return;
    }

    if (!data || typeof data !== "object") return;

    const payload = data as Record<string, unknown>;
    const type = payload["type"];
    if (type === "ready") {
      this._ready = true;
      if (this._iframe) {
        this._iframe.style.visibility = "visible";
        this._iframe.style.opacity = "1";
      }
      this.dispatchEvent(
        new Event(paymentCardFieldEvents.load, {
          bubbles: true,
          composed: true,
        }),
      );
      return;
    }

    if (type === "resize") {
      const height = payload["height"];
      if (typeof height !== "string") return;

      this._applyIframeHeight(height);
      this.dispatchEvent(
        new CustomEvent<ResizeEventDetail>(paymentCardFieldEvents.resize, {
          detail: { height },
          bubbles: true,
          composed: true,
        }),
      );
      return;
    }

    if (type === "error_text") {
      const message = payload["message"];
      if (typeof message === "string") this._setErrorMessage(message);
      return;
    }

    if (type === "validation") {
      this._handleValidationPayload(payload);
      return;
    }

    if (type === "focus") {
      if (this._disabled) return;
      this._focused = true;
      this._touched = true;
      this._syncPublicStates();
      return;
    }

    if (type === "blur") {
      this._focused = false;
      this._syncPublicStates();
      return;
    }

    if (type === "tokenization_response") {
      const requestId = payload["id"];
      const token = payload["token"];
      const brand = payload["brand"];
      const last4Digits = payload["last4Digits"];
      const expirationMonth = payload["expirationMonth"];
      const expirationYear = payload["expirationYear"];

      if (typeof requestId !== "string") return;

      const pending = this._pendingTokenizes.get(requestId);
      if (!pending) return;

      this._pendingTokenizes.delete(requestId);
      window.clearTimeout(pending.timeoutId);

      if (typeof token === "string" && token) {
        const detail: TokenizationSuccessEventDetail = { token, requestId };

        if (typeof brand === "string" && brand) {
          detail.cardBrand = brand;
        }

        if (typeof last4Digits === "string" && last4Digits) {
          detail.last4 = last4Digits;
        }

        if (typeof expirationMonth === "number") {
          detail.expirationMonth = expirationMonth;
        }

        if (typeof expirationYear === "number") {
          detail.expirationYear = expirationYear;
        }

        this.dispatchEvent(
          new CustomEvent<TokenizationSuccessEventDetail>(
            paymentCardFieldEvents.tokenizationSuccess,
            {
              detail,
              bubbles: true,
              composed: true,
            },
          ),
        );
        pending.resolve(detail);
      } else {
        // The mint names why it refused, and those contexts are the whole point
        // of the vault error contract: before it, an expired reference, a
        // replay and an unsupported brand all reached the host as one generic
        // card-number error. A client-side validation failure sends no code,
        // and stays a generic failure.
        const code = payload["code"];
        pending.reject(
          this._emitTokenizeError(
            isTokenizeErrorCode(code) ? code : "tokenization_failed",
            requestId,
          ),
        );
      }
    }
  }

  private _handleValidationPayload(payload: Record<string, unknown>): void {
    const field = normalizeValidationField(payload["field"]);
    const valid = payload["valid"];
    const code = payload["code"];

    if (!field || typeof valid !== "boolean") return;
    if (
      !(
        typeof code === "string" ||
        code === null ||
        typeof code === "undefined"
      )
    )
      return;

    const validationCode =
      valid || typeof code !== "string"
        ? null
        : (code as EmbedValidationCode);
    const message = toValidationMessage(field, validationCode);
    this._fieldValidation.set(field, { valid, message, code: validationCode });

    if (field === "form") {
      this._updateFormValidity(valid, message, validationCode);
      return;
    }

    this._syncAggregateValidity();
  }

  private _updateFormValidity(
    valid: boolean,
    message: string | null,
    code: EmbedValidationCode | null,
  ): void {
    this._invalid = !valid;
    this._syncPublicStates();

    if (!this._internals) return;

    if (valid) {
      this._internals.setValidity({});
      return;
    }

    this._internals.setValidity(
      toValidityFlags(code),
      message?.trim() || "Card details are invalid.",
    );
  }

  private _applyDisabledState(disabled: boolean): void {
    if (this._disabled === disabled) return;

    this._disabled = disabled;
    if (disabled) this._focused = false;
    this._syncPublicStates();
    this._syncDisabledState();

    if (disabled) {
      this._internals?.setValidity({});
      return;
    }

    this._syncAggregateValidity();
  }

  private _syncAggregateValidity(): void {
    const activeFields: EmbedValidationField[] =
      this._mode === "card_csc"
        ? ["cc_csc"]
        : ["cc_number", "cc_exp", "cc_csc"];
    const activeStates = activeFields
      .map((name) => this._fieldValidation.get(name))
      .filter(
        (
          state,
        ): state is {
          valid: boolean;
          message: string | null;
          code: EmbedValidationCode | null;
        } => state !== undefined,
      );
    const invalid = activeStates.find((state) => !state.valid);

    if (invalid) {
      this._updateFormValidity(false, invalid.message ?? null, invalid.code);
      return;
    }

    if (activeStates.length > 0) {
      this._updateFormValidity(true, null, null);
      return;
    }

    const formState = this._fieldValidation.get("form");
    this._updateFormValidity(
      formState?.valid ?? true,
      formState?.message ?? null,
      formState?.code ?? null,
    );
  }

  private _setErrorMessage(message: string): void {
    if (message === this._errorMessage) return;
    this._errorMessage = message;
    this.dispatchEvent(
      new Event(paymentCardFieldEvents.errorMessageChange, {
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _syncPublicStates(): void {
    const isDisabled = this._disabled;
    const isFocused = this._focused && !isDisabled;
    const isUserInvalid = this._touched && this._invalid;
    const isUserValid = this._touched && !this._invalid;

    this._toggleState("disabled", isDisabled);
    this._toggleState("focused", isFocused);
    this._toggleState("user-invalid", isUserInvalid);
    this._toggleState("user-valid", isUserValid);
  }

  private _toggleState(name: string, enabled: boolean): void {
    if (enabled) {
      this._internals?.states?.add(name);
      return;
    }

    this._internals?.states?.delete(name);
  }

  private _syncDisabledState(): void {
    this._postPort({ type: this._disabled ? "disable" : "enable" });
  }

  private _disconnectPort(): void {
    if (!this._port) return;

    this._port.onmessage = null;
    this._port.close();
    this._port = null;
  }

  private _rejectPendingTokenizes(message: string): void {
    for (const [requestId, deferred] of this._pendingTokenizes) {
      window.clearTimeout(deferred.timeoutId);
      deferred.reject(new Error(`${message} Request: ${requestId}.`));
      this._pendingTokenizes.delete(requestId);
    }
  }

  private _postPort(message: Record<string, unknown>): void {
    if (!this._port) return;
    this._port.postMessage(JSON.stringify(message));
  }

  private _emitTokenizeError(
    code: CardEmbedTokenizeErrorCode,
    requestId?: string,
    message = toErrorMessage(code),
  ): Error {
    this.dispatchEvent(
      new CustomEvent<TokenizationErrorEventDetail>(
        paymentCardFieldEvents.tokenizationError,
        {
          detail: { code, message, requestId },
          bubbles: true,
          composed: true,
        },
      ),
    );

    return new Error(message);
  }
}

export interface PaymentCardFieldElement
  extends ThemePropertyValues, ThemeMixinMethods {}

if (
  typeof window !== "undefined" &&
  !customElements.get(PAYMENT_CARD_FIELD_ELEMENT_TAG)
) {
  customElements.define(
    PAYMENT_CARD_FIELD_ELEMENT_TAG,
    PaymentCardFieldElement,
  );
}

declare global {
  interface HTMLElementTagNameMap {
    [PAYMENT_CARD_FIELD_ELEMENT_TAG]: PaymentCardFieldElement;
  }
}
