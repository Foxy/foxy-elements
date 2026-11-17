import type { AchHostedFieldsPublicState } from "@foxy.io/sdk/checkout";
import type { AchHostedFieldsTokenizeErrorCode } from "@foxy.io/sdk/checkout";
import { ALWAYS_VALID } from "@/lib/validity";
import {
  getThemeDefinitionsByAttributeNames,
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

export const ACH_FIELD_ELEMENT_TAG = "foxy-ach-field";

const DEFAULT_ACH_SECURE_ORIGIN =
  import.meta.env.VITE_EMBED_ORIGIN?.trim() || "https://embed.foxy.io";
const DEFAULT_EMBED_PATH = "/v2.html";

const DEFAULT_LABELS = {
  "routing-number": "Routing Number",
  "account-number": "Account Number",
  "account-type": "Account Type",
  "account-holder-name": "Name on Account",
} as const;

export type AchAccountTypeValue = "checking" | "savings";

export type AchHostedFieldName =
  | "routing-number"
  | "account-number"
  | "account-type"
  | "account-holder-name";

type AchFieldState = {
  empty: boolean;
  complete: boolean;
  errorCode: string | null;
  focused?: boolean;
  touched?: boolean;
};

type AchTokenizeResult = {
  token: string;
  requestId: string;
  last4: string;
  routingNumber: string;
  accountType: 'checking' | 'savings';
};

type TokenizeDeferred = {
  owner: AchFieldElement;
  resolve: (value: AchTokenizeResult) => void;
  reject: (error: Error) => void;
  timeoutId: number;
};

type ControllerRegistryEntry = {
  instances: Set<AchFieldElement>;
  host: AchFieldElement | null;
  controllerIframe: HTMLIFrameElement | null;
  pendingTokenizes: Map<string, TokenizeDeferred>;
  registeredFields: Set<AchHostedFieldName>;
  fieldStates: Partial<Record<AchHostedFieldName, AchFieldState>>;
};

const controllerRegistry = new Map<string, ControllerRegistryEntry>();

const TYPE_ATTRIBUTE = "type";
const GROUP_ATTRIBUTE = "group";
const PLACEHOLDER_ATTRIBUTE = "placeholder";
const ACCOUNT_TYPE_VALUES_ATTRIBUTE = "account-type-values";
const DISABLED_ATTRIBUTE = "disabled";
const LANG_ATTRIBUTE = "lang";
const ERROR_MESSAGE_ATTRIBUTE = "error-message";

const ACH_IFRAME_THEME_ATTRIBUTE_NAMES = [
  "theme-color-secondary",
  "theme-font-body",
  "theme-color-body",
  "theme-color-error",
  "theme-size-control",
  "theme-size-border-width",
  "theme-size-field-border-width",
] as const satisfies readonly ThemeAttributeName[];

const ACH_IFRAME_THEME_DEFINITIONS = getThemeDefinitionsByAttributeNames(
  ACH_IFRAME_THEME_ATTRIBUTE_NAMES,
);

export type AchLoadEventDetail = Record<string, never>;

export type AchTokenizationSuccessEventDetail = {
  token: string;
  requestId: string;
  last4: string;
  routingNumber: string;
  accountType: 'checking' | 'savings';
};

export type AchEmbedTokenizeErrorCode =
  | AchHostedFieldsTokenizeErrorCode
  | "tokenization_timeout";

export type AchTokenizationErrorEventDetail = {
  code: AchEmbedTokenizeErrorCode;
  requestId?: string;
};

type AchFieldElementEventMap = HTMLElementEventMap & {
  load: CustomEvent<AchLoadEventDetail>;
  change: Event;
  focus: FocusEvent;
  blur: FocusEvent;
  tokenizationsuccess: CustomEvent<AchTokenizationSuccessEventDetail>;
  tokenizationerror: CustomEvent<AchTokenizationErrorEventDetail>;
};

export const achFieldEvents = {
  load: "load",
  change: "change",
  focus: "focus",
  blur: "blur",
  tokenizationSuccess: "tokenizationsuccess",
  tokenizationError: "tokenizationerror",
} as const;

/** Maps public kebab-case field names to the snake_case names expected by the embed iframe protocol. */
const EMBED_FIELD_NAME: Record<AchHostedFieldName, string> = {
  "routing-number": "routing_number",
  "account-number": "account_number",
  "account-type": "account_type",
  "account-holder-name": "account_holder_name",
};

/** Maps snake_case embed field names back to public kebab-case names. */
const EMBED_TO_PUBLIC: Record<string, AchHostedFieldName> = {
  routing_number: "routing-number",
  account_number: "account-number",
  account_type: "account-type",
  account_holder_name: "account-holder-name",
};

function isAchFieldName(value: unknown): value is AchHostedFieldName {
  return (
    value === "routing-number" ||
    value === "account-number" ||
    value === "account-type" ||
    value === "account-holder-name"
  );
}

function parseChangedFields(
  value: unknown,
): Set<AchHostedFieldName> | undefined {
  if (!Array.isArray(value)) return undefined;

  return new Set(
    value
      .map((fieldName) =>
        typeof fieldName === "string" ? EMBED_TO_PUBLIC[fieldName] : undefined,
      )
      .filter(
        (fieldName): fieldName is AchHostedFieldName => fieldName !== undefined,
      ),
  );
}

function isTokenizeErrorCode(
  value: unknown,
): value is AchEmbedTokenizeErrorCode {
  return (
    value === "invalid_state" ||
    value === "validation_failed" ||
    value === "collect_timeout" ||
    value === "tokenization_network_error" ||
    value === "tokenization_timeout" ||
    value === "tokenization_failed" ||
    value === "unknown_error"
  );
}

function normalizeUrl(secureOrigin: string): URL | null {
  try {
    const origin = secureOrigin.replace(/\/$/, "");
    return new URL(`${origin}${DEFAULT_EMBED_PATH}`);
  } catch {
    return null;
  }
}

function normalizeOrigin(value: string): string | null {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

function generateSessionId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }

  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const random = (Math.random() * 16) | 0;
    const value = char === "x" ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

function parseAccountTypeValues(
  raw: string | null,
): AchAccountTypeValue[] | undefined {
  if (!raw) return undefined;

  const values = raw
    .split(",")
    .map((value) => value.trim())
    .filter(
      (value): value is AchAccountTypeValue =>
        value === "checking" || value === "savings",
    );

  return values.length > 0 ? values : undefined;
}

function stringifyAccountTypeValues(
  values: AchAccountTypeValue[] | undefined,
): string | null {
  if (!values?.length) return null;
  const uniqueValues = Array.from(new Set(values));
  return uniqueValues.join(",");
}

function createPristineFieldState(): AchFieldState {
  return {
    empty: true,
    complete: false,
    errorCode: null,
    focused: false,
    touched: false,
  };
}

function createNativeLikeFocusEvent(type: "focus" | "blur"): FocusEvent {
  return new FocusEvent(type, {
    bubbles: false,
    composed: false,
  });
}

const ThemeableHTMLElement = ThemeMixin(HTMLElement);

export class AchFieldElement extends ThemeableHTMLElement {
  static formAssociated = true;

  static get observedAttributes(): string[] {
    return [
      TYPE_ATTRIBUTE,
      GROUP_ATTRIBUTE,
      PLACEHOLDER_ATTRIBUTE,
      ACCOUNT_TYPE_VALUES_ATTRIBUTE,
      DISABLED_ATTRIBUTE,
      LANG_ATTRIBUTE,
      ERROR_MESSAGE_ATTRIBUTE,
      ...ThemeableHTMLElement.themeAttributeNames,
    ];
  }

  private _disabled = false;
  private _secureOrigin = DEFAULT_ACH_SECURE_ORIGIN;
  private _type: AchHostedFieldName = "routing-number";
  private _group = "";
  private _placeholder: string | undefined;
  private _lang: string | undefined;
  private _errorMessage = "";
  private _accountTypeValues: AchAccountTypeValue[] | undefined;

  private _fieldPublicState: Partial<AchHostedFieldsPublicState> = {};
  private _fallbackRequestCounter = 0;
  private _listening = false;
  private _isRegistered = false;
  private _renderScheduled = false;
  private _internals: ElementInternals | null;

  private readonly _onWindowMessage = (event: MessageEvent) => {
    const entry = this._registryEntry;
    if (!entry || entry.host !== this) return;

    const url = normalizeUrl(this._secureOrigin);
    if (!url || event.origin !== url.origin) return;
    if (event.source !== entry.controllerIframe?.contentWindow) return;

    const data = event.data;
    if (!data || typeof data !== "object") return;

    const payload = data as Record<string, unknown>;
    const type = payload["type"];
    if (typeof type !== "string") return;

    if (type === "ready") {
      const incomingFields = payload["registeredFields"];
      const registeredFields = Array.isArray(incomingFields)
        ? incomingFields
            .map((f) =>
              typeof f === "string" ? EMBED_TO_PUBLIC[f] : undefined,
            )
            .filter((f): f is AchHostedFieldName => f !== undefined)
        : [];

      entry.registeredFields = new Set(registeredFields);

      this._broadcast(achFieldEvents.load, {});
      // A field frame that just registered starts without the message.
      for (const instance of entry.instances) instance._syncErrorMessage();

      this._syncSessionValidity(entry);
      return;
    }

    if (type === "change") {
      const fields = payload["fields"];
      if (!fields || typeof fields !== "object") return;

      const changedFields =
        parseChangedFields(payload["changedFields"]) ?? new Set();

      for (const fieldName of Object.keys(
        DEFAULT_LABELS,
      ) as AchHostedFieldName[]) {
        const embedKey = EMBED_FIELD_NAME[fieldName];
        const entryStateRaw = (fields as Record<string, unknown>)[embedKey];
        if (!entryStateRaw || typeof entryStateRaw !== "object") continue;

        const entryState = entryStateRaw as Record<string, unknown>;
        const empty = entryState["empty"];
        const complete = entryState["complete"];
        const errorCode = entryState["errorCode"];
        const focused = entryState["focused"];
        const touched = entryState["touched"];

        if (
          typeof empty === "boolean" &&
          typeof complete === "boolean" &&
          (typeof errorCode === "string" || errorCode === null) &&
          (typeof focused === "boolean" || focused === undefined) &&
          (typeof touched === "boolean" || touched === undefined)
        ) {
          const normalized: AchFieldState = {
            empty,
            complete,
            errorCode,
            focused,
            touched,
          };

          entry.fieldStates[fieldName] = normalized;
        }
      }

      for (const instance of entry.instances) {
        const ownField = instance._type;
        const ownState = entry.fieldStates[ownField];
        if (!ownState) continue;

        const wasFocused = Boolean(instance._fieldPublicState.focused);
        const isFocused = Boolean(ownState.focused);
        instance._applyFieldPublicState(ownState);

        if (wasFocused !== isFocused) {
          instance.dispatchEvent(
            createNativeLikeFocusEvent(
              isFocused ? achFieldEvents.focus : achFieldEvents.blur,
            ),
          );
        }

        if (changedFields.has(ownField)) {
          instance.dispatchEvent(new Event(achFieldEvents.change));
        }
      }

      this._syncSessionValidity(entry);
      return;
    }

    if (type === "tokenization_response") {
      const token = payload["token"];
      const code = payload["code"];
      const requestId = payload["requestId"];
      const responseId = payload["id"];
      const normalizedRequestId =
        typeof requestId === "string"
          ? requestId
          : typeof responseId === "string"
            ? responseId
            : undefined;

      if (typeof token === "string" && token) {
        const last4 = payload["last4"];
        const routingNumber = payload["routingNumber"];
        const rawAccountType = payload["accountType"];

        if (typeof last4 !== "string" || !last4) {
          const error = this._emitTokenizationError("tokenization_failed", normalizedRequestId, "ACH tokenization response is missing last 4 digits.");
          if (normalizedRequestId) {
            const pending = entry.pendingTokenizes.get(normalizedRequestId);
            if (pending) { entry.pendingTokenizes.delete(normalizedRequestId); window.clearTimeout(pending.timeoutId); pending.reject(error); }
          }
          return;
        }
        if (typeof routingNumber !== "string" || !routingNumber) {
          const error = this._emitTokenizationError("tokenization_failed", normalizedRequestId, "ACH tokenization response is missing routing number.");
          if (normalizedRequestId) {
            const pending = entry.pendingTokenizes.get(normalizedRequestId);
            if (pending) { entry.pendingTokenizes.delete(normalizedRequestId); window.clearTimeout(pending.timeoutId); pending.reject(error); }
          }
          return;
        }
        if (rawAccountType !== "checking" && rawAccountType !== "savings") {
          const error = this._emitTokenizationError("tokenization_failed", normalizedRequestId, "ACH tokenization response has an invalid account type.");
          if (normalizedRequestId) {
            const pending = entry.pendingTokenizes.get(normalizedRequestId);
            if (pending) { entry.pendingTokenizes.delete(normalizedRequestId); window.clearTimeout(pending.timeoutId); pending.reject(error); }
          }
          return;
        }

        if (!normalizedRequestId) {
          this._emitTokenizationError("tokenization_failed", undefined, "ACH tokenization response is missing a request id.");
          return;
        }

        const successDetail: AchTokenizationSuccessEventDetail = {
          token,
          requestId: normalizedRequestId,
          last4,
          routingNumber,
          accountType: rawAccountType,
        };

        this._broadcast(achFieldEvents.tokenizationSuccess, successDetail);

        const pending = entry.pendingTokenizes.get(normalizedRequestId);
        if (!pending) return;

        entry.pendingTokenizes.delete(normalizedRequestId);
        window.clearTimeout(pending.timeoutId);
        pending.resolve(successDetail);

        return;
      }
      if (!isTokenizeErrorCode(code)) return;

      const error = this._emitTokenizationError(code, normalizedRequestId);

      if (normalizedRequestId) {
        const pending = entry.pendingTokenizes.get(normalizedRequestId);
        if (!pending) return;

        entry.pendingTokenizes.delete(normalizedRequestId);
        window.clearTimeout(pending.timeoutId);
        pending.reject(error);
      }

      return;
    }
  };

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._internals =
      typeof this.attachInternals === "function"
        ? this.attachInternals()
        : null;

    const type = this.getAttribute(TYPE_ATTRIBUTE);
    if (isAchFieldName(type)) this._type = type;

    this._group =
      this.getAttribute(GROUP_ATTRIBUTE)?.trim() || generateSessionId();
    this._placeholder =
      this.getAttribute(PLACEHOLDER_ATTRIBUTE)?.trim() || undefined;
    this._lang = this.getAttribute(LANG_ATTRIBUTE)?.trim() || undefined;
    this._accountTypeValues = parseAccountTypeValues(
      this.getAttribute(ACCOUNT_TYPE_VALUES_ATTRIBUTE),
    );
    this._disabled = this.hasAttribute(DISABLED_ATTRIBUTE);
  }

  addEventListener<K extends keyof AchFieldElementEventMap>(
    type: K,
    listener: (
      this: AchFieldElement,
      event: AchFieldElementEventMap[K],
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

  removeEventListener<K extends keyof AchFieldElementEventMap>(
    type: K,
    listener: (
      this: AchFieldElement,
      event: AchFieldElementEventMap[K],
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

  connectedCallback(): void {
    if (!this.hasAttribute(GROUP_ATTRIBUTE)) {
      this.setAttribute(GROUP_ATTRIBUTE, this._group);
    }

    this._isRegistered = true;
    this._registerInstance();
    this._scheduleRender();
    this._syncPublicStates();

    const entry = this._registryEntry;
    if (!entry) return;

    if (entry.host !== this) {
      this._syncDisabledState();
    }

    this._syncFormValidity(entry);
  }

  disconnectedCallback(): void {
    this._isRegistered = false;
    this._unregisterInstance();
  }

  formDisabledCallback(disabled: boolean): void {
    this.disabled = disabled;
  }

  formResetCallback(): void {
    this.clear();

    const nextState = createPristineFieldState();
    this._fieldPublicState = { ...nextState };
    this._syncPublicStates();

    const entry = this._registryEntry;
    if (!entry) {
      this._internals?.setValidity({});
      return;
    }

    entry.fieldStates[this._type] = nextState;
    this._syncSessionValidity(entry);
  }

  attributeChangedCallback(
    name: string,
    oldValue: string | null,
    newValue: string | null,
  ): void {
    if (oldValue === newValue) return;

    if (name === TYPE_ATTRIBUTE) {
      if (isAchFieldName(newValue)) this._type = newValue;
      this._scheduleRender();
      this._syncSessionValidity(this._registryEntry);
      return;
    }

    if (name === GROUP_ATTRIBUTE) {
      this._group = newValue?.trim() || generateSessionId();
      this._rekeyIfNeeded();
      return;
    }

    if (name === PLACEHOLDER_ATTRIBUTE) {
      this._placeholder = newValue?.trim() || undefined;
      this._scheduleRender();
      return;
    }

    if (name === ACCOUNT_TYPE_VALUES_ATTRIBUTE) {
      this._accountTypeValues = parseAccountTypeValues(newValue);
      this._scheduleRender();
      return;
    }

    if (name === DISABLED_ATTRIBUTE) {
      this._disabled = newValue !== null;
      this._syncDisabledState();
      return;
    }

    if (name === ERROR_MESSAGE_ATTRIBUTE) {
      this._errorMessage = newValue?.trim() ?? "";
      this._syncErrorMessage();
      return;
    }

    if (name === LANG_ATTRIBUTE) {
      this._lang = newValue?.trim() || undefined;
      this._scheduleRender();
      return;
    }

    if (
      !ThemeableHTMLElement.themeAttributeNames.includes(
        name as ThemeAttributeName,
      )
    ) {
      return;
    }
    if (!this._isRegistered) return;

    this._scheduleRender();
    this._syncDisabledState();
  }

  get type(): AchHostedFieldName {
    return this._type;
  }

  set type(value: AchHostedFieldName) {
    const normalized = isAchFieldName(value) ? value : "routing-number";
    const changed = normalized !== this._type;

    if (changed) this._type = normalized;

    // Reflected even when the state did not change. `routing-number` is this
    // element's own default, so assigning it is a no-op for state — and
    // returning here would leave the field with no `type` attribute at all,
    // invisible to attribute selectors, CSS and devtools. Assigned before the
    // write so attributeChangedCallback sees the state it is about to be told
    // about and stops.
    if (this.getAttribute(TYPE_ATTRIBUTE) !== normalized) {
      this.setAttribute(TYPE_ATTRIBUTE, normalized);
    }
  }

  get group(): string {
    return this._group;
  }

  set group(value: string) {
    const normalized = value.trim() || generateSessionId();
    if (normalized === this._group) return;

    this._group = normalized;
    if (this.getAttribute(GROUP_ATTRIBUTE) !== normalized) {
      this.setAttribute(GROUP_ATTRIBUTE, normalized);
    }
  }
  get placeholder(): string | undefined {
    return this._placeholder;
  }

  set placeholder(value: string | undefined) {
    const normalized = value?.trim() || undefined;
    if (normalized === this._placeholder) return;

    this._placeholder = normalized;
    if (normalized === undefined) {
      this.removeAttribute(PLACEHOLDER_ATTRIBUTE);
    } else if (this.getAttribute(PLACEHOLDER_ATTRIBUTE) !== normalized) {
      this.setAttribute(PLACEHOLDER_ATTRIBUTE, normalized);
    }
  }

  get accountTypeValues(): AchAccountTypeValue[] | undefined {
    return this._accountTypeValues ? [...this._accountTypeValues] : undefined;
  }

  set accountTypeValues(values: AchAccountTypeValue[] | undefined) {
    const normalized = values?.length ? [...new Set(values)] : undefined;
    const left = stringifyAccountTypeValues(this._accountTypeValues);
    const right = stringifyAccountTypeValues(normalized);
    if (left === right) return;

    this._accountTypeValues = normalized;
    if (right === null) {
      this.removeAttribute(ACCOUNT_TYPE_VALUES_ATTRIBUTE);
    } else if (this.getAttribute(ACCOUNT_TYPE_VALUES_ATTRIBUTE) !== right) {
      this.setAttribute(ACCOUNT_TYPE_VALUES_ATTRIBUTE, right);
    }
  }

  /**
   * Text the page shows for this field's error. The input inside the frame
   * uses it as its description, since a screen reader there can't reach the
   * page's text. Empty when there is no error.
   */
  get errorMessage(): string {
    return this._errorMessage;
  }

  set errorMessage(value: string | undefined) {
    const normalized = value?.trim() ?? "";
    if (normalized === this._errorMessage) return;

    this._errorMessage = normalized;
    if (!normalized) {
      this.removeAttribute(ERROR_MESSAGE_ATTRIBUTE);
    } else if (this.getAttribute(ERROR_MESSAGE_ATTRIBUTE) !== normalized) {
      this.setAttribute(ERROR_MESSAGE_ATTRIBUTE, normalized);
    }
  }

  /**
   * Why the field is invalid, once the customer has left it -- the same moment
   * it matches `:state(user-invalid)`. `null` before that and while valid, so
   * an untouched empty field reports nothing. Read it on `blur` and `change`.
   */
  get errorCode(): AchHostedFieldsPublicState["errorCode"] {
    const { touched, errorCode } = this._fieldPublicState;
    return touched && errorCode ? errorCode : null;
  }

  get disabled(): boolean {
    return this._disabled;
  }

  set disabled(value: boolean) {
    const normalized = Boolean(value);
    if (this._disabled === normalized) return;

    this._disabled = normalized;
    if (normalized) {
      this.setAttribute(DISABLED_ATTRIBUTE, "");
    } else {
      this.removeAttribute(DISABLED_ATTRIBUTE);
    }
  }

  clear(): void {
    this._postMessage({ type: "clear" });
  }

  async tokenize(requestId?: string): Promise<AchTokenizeResult> {
    const entry = this._registryEntry;
    if (!entry?.controllerIframe?.contentWindow) {
      throw this._emitTokenizationError(
        "invalid_state",
        requestId,
        "ACH controller iframe is not mounted.",
      );
    }

    const requiredFields = Object.values(EMBED_TO_PUBLIC);
    const hasAllFields = () => requiredFields.every((f) => entry.registeredFields.has(f));

    if (!hasAllFields()) {
      await new Promise<void>((resolve, reject) => {
        if (hasAllFields()) { resolve(); return; }

        let timeoutId: number;

        const onLoad = () => {
          if (hasAllFields()) {
            window.clearTimeout(timeoutId);
            this.removeEventListener(achFieldEvents.load, onLoad);
            resolve();
          }
        };

        timeoutId = window.setTimeout(() => {
          this.removeEventListener(achFieldEvents.load, onLoad);
          reject(
            this._emitTokenizationError(
              "invalid_state",
              requestId,
              "ACH fields did not register in time.",
            ),
          );
        }, 10000);

        this.addEventListener(achFieldEvents.load, onLoad);
      });
    }

    const normalizedRequestId =
      requestId ??
      `ach-tokenize-${++this._fallbackRequestCounter}-${Date.now()}`;

    return new Promise((resolve, reject) => {
      const timeoutId = window.setTimeout(() => {
        const pending = entry.pendingTokenizes.get(normalizedRequestId);
        if (!pending) return;

        entry.pendingTokenizes.delete(normalizedRequestId);
        pending.reject(
          this._emitTokenizationError(
            "tokenization_timeout",
            normalizedRequestId,
            "ACH tokenization timed out.",
          ),
        );
      }, 30000);

      entry.pendingTokenizes.set(normalizedRequestId, {
        owner: this,
        resolve,
        reject,
        timeoutId,
      });

      this._postMessage({
        type: "tokenization_request",
        id: normalizedRequestId,
      });
    });
  }

  // `ElementInternals` does not mirror these onto the element, so a consumer
  // reading which constraint failed needs them forwarded explicitly.
  get validity(): ValidityState {
    return this._internals?.validity ?? ALWAYS_VALID;
  }

  get validationMessage(): string {
    return this._internals?.validationMessage ?? "";
  }

  get willValidate(): boolean {
    return this._internals?.willValidate ?? false;
  }

  checkValidity(): boolean {
    return this._internals?.checkValidity() ?? true;
  }

  reportValidity(): boolean {
    if (!this._internals) return true;
    return this._internals.reportValidity();
  }

  private get _registryKey(): string {
    return [this._secureOrigin, this._merchantOrigin, this._group].join("|");
  }

  private get _registryEntry(): ControllerRegistryEntry | undefined {
    return controllerRegistry.get(this._registryKey);
  }

  private get _merchantOrigin(): string {
    return normalizeOrigin(window.location.origin) ?? window.location.origin;
  }

  private _rekeyIfNeeded(): void {
    if (!this._isRegistered) return;
    const previousKeys = Array.from(controllerRegistry.keys());
    const previousKey = previousKeys.find((key) => {
      const entry = controllerRegistry.get(key);
      return Boolean(entry?.instances.has(this));
    });

    this._unregisterInstance(previousKey);
    this._registerInstance();
    this._render();
    this._syncDisabledState();
  }

  private _registerInstance(): void {
    const key = this._registryKey;
    const entry = controllerRegistry.get(key) ?? {
      instances: new Set<AchFieldElement>(),
      host: null,
      controllerIframe: null,
      pendingTokenizes: new Map<string, TokenizeDeferred>(),
      registeredFields: new Set<AchHostedFieldName>(),
      fieldStates: {},
    };

    entry.instances.add(this);
    controllerRegistry.set(key, entry);

    if (!entry.host) {
      this._claimHost(entry);
    } else {
      this._stopListening();
    }

    this._syncFormValidity(entry);
  }

  private _unregisterInstance(explicitKey?: string): void {
    const key = explicitKey ?? this._registryKey;
    const entry = controllerRegistry.get(key);
    if (!entry) return;

    entry.instances.delete(this);

    for (const [requestId, deferred] of entry.pendingTokenizes) {
      if (deferred.owner !== this) continue;
      window.clearTimeout(deferred.timeoutId);
      deferred.reject(new Error("ACH field element was disconnected."));
      entry.pendingTokenizes.delete(requestId);
    }

    if (entry.host === this) {
      this._stopListening();
      entry.controllerIframe = null;

      const nextHost = Array.from(entry.instances)[0] ?? null;
      entry.host = nextHost;
      if (nextHost) nextHost._claimHost(entry);
    }

    if (entry.instances.size === 0) {
      const targetOrigin = normalizeUrl(this._secureOrigin)?.origin;
      if (targetOrigin && entry.controllerIframe?.contentWindow) {
        entry.controllerIframe.contentWindow.postMessage(
          { type: "destroy" },
          targetOrigin,
        );
      }

      entry.pendingTokenizes.forEach((deferred) => {
        window.clearTimeout(deferred.timeoutId);
        deferred.reject(new Error("ACH controller was destroyed."));
      });
      entry.pendingTokenizes.clear();

      controllerRegistry.delete(key);
      return;
    }

    this._syncSessionValidity(entry);
  }

  private _claimHost(entry: ControllerRegistryEntry): void {
    entry.host = this;
    entry.controllerIframe = null;
    this._startListening();
    this._scheduleRender();
  }

  private _scheduleRender(): void {
    if (this._renderScheduled) return;

    this._renderScheduled = true;
    queueMicrotask(() => {
      this._renderScheduled = false;
      if (!this._isRegistered || !this.isConnected) return;

      this._render();

      const entry = this._registryEntry;
      if (entry?.host === this) {
        entry.controllerIframe =
          this.shadowRoot?.querySelector("iframe[data-role='controller']") ??
          null;
      }
    });
  }

  private _startListening(): void {
    if (this._listening) return;
    this._listening = true;
    window.addEventListener("message", this._onWindowMessage);
  }

  private _stopListening(): void {
    if (!this._listening) return;
    this._listening = false;
    window.removeEventListener("message", this._onWindowMessage);
  }

  private _broadcast<T>(eventName: string, detail: T): void {
    const entry = this._registryEntry;
    if (!entry) return;

    for (const instance of entry.instances) {
      instance.dispatchEvent(
        new CustomEvent(eventName, {
          detail,
          bubbles: true,
          composed: true,
        }),
      );
    }
  }

  private _applyFieldPublicState(nextState: AchFieldState): void {
    this._fieldPublicState = {
      ...this._fieldPublicState,
      ...nextState,
    };
    this._syncPublicStates();
  }

  private _syncPublicStates(): void {
    const isFocused = Boolean(this._fieldPublicState.focused);
    const isUserInvalid = Boolean(
      this._fieldPublicState.touched && this._fieldPublicState.errorCode,
    );
    const isUserValid = Boolean(
      this._fieldPublicState.touched && !this._fieldPublicState.errorCode,
    );

    this._toggleState("focused", isFocused);
    this._toggleState("user-invalid", isUserInvalid);
    this._toggleState("user-valid", isUserValid);
    this._toggleState("disabled", this._disabled);
  }

  private _syncDisabledState(): void {
    this._toggleState("disabled", this._disabled);
    this._postMessage({
      type: this._disabled ? "disable" : "enable",
      field: EMBED_FIELD_NAME[this._type],
    });

    if (!this._disabled) {
      const entry = this._registryEntry;
      if (entry) this._syncFormValidity(entry);
      return;
    }

    this._internals?.setValidity({});
  }

  private _syncErrorMessage(): void {
    this._postMessage({
      type: "set_error_message",
      field: EMBED_FIELD_NAME[this._type],
      message: this._errorMessage,
    });
  }

  private _syncSessionValidity(
    entry: ControllerRegistryEntry | undefined,
  ): void {
    if (!entry) return;
    for (const instance of entry.instances) {
      instance._syncFormValidity(entry);
    }
  }

  private _syncFormValidity(entry: ControllerRegistryEntry): void {
    if (!this._internals) return;

    if (this._disabled) {
      this._internals.setValidity({});
      return;
    }

    const field = this._type;
    const state = entry.fieldStates[field];
    const label = DEFAULT_LABELS[field].toLowerCase();

    if (!state || !state.complete) {
      this._internals.setValidity(
        { valueMissing: true },
        `Please complete ${label}.`,
      );
      return;
    }

    if (state.errorCode) {
      this._internals.setValidity({ badInput: true }, `Please check ${label}.`);
      return;
    }

    this._internals.setValidity({});
  }

  private _toggleState(name: string, enabled: boolean): void {
    if (enabled) {
      this._internals?.states?.add(name);
    } else {
      this._internals?.states?.delete(name);
    }
  }

  private _getAssociatedLabelText(): string {
    const labels = this._internals?.labels;
    if (!labels?.length) return "";
    const clone = labels[0].cloneNode(true) as HTMLElement;
    clone.querySelectorAll('[aria-hidden="true"]').forEach((el) => el.remove());
    return clone.textContent?.trim() ?? "";
  }

  private _buildIframeUrl(mode: "controller" | "field"): string {
    const url = normalizeUrl(this._secureOrigin);
    if (!url) return "about:blank";

    url.searchParams.set(
      "mode",
      mode === "controller" ? "ach_controller" : "ach_field",
    );
    url.searchParams.set("channel_id", this._group);
    url.searchParams.set("origin", this._merchantOrigin);
    if (this._lang) {
      url.searchParams.set("lang", this._lang);
    }

    if (mode === "field") {
      const field = this._type;
      const theme = this.getThemeCssVarMap(ACH_IFRAME_THEME_DEFINITIONS);

      url.searchParams.set("field", EMBED_FIELD_NAME[field]);
      url.searchParams.set(
        "label",
        this._getAssociatedLabelText() || DEFAULT_LABELS[field],
      );

      if (this._placeholder) {
        url.searchParams.set("placeholder", this._placeholder);
      }

      if (field === "account-type" && this._accountTypeValues?.length) {
        url.searchParams.set(
          "account_type_values",
          this._accountTypeValues.join(","),
        );
      }

      const metrics = this._resolveThemeMetrics();

      url.searchParams.set("input_height", `${metrics.heightPx}px`);
      url.searchParams.set(
        "input_padding",
        `${metrics.paddingY} ${metrics.paddingX}`,
      );
      url.searchParams.set("input_padding_x", metrics.paddingX);
      url.searchParams.set("input_padding_y", metrics.paddingY);
      url.searchParams.set("input_font", metrics.fontFamily);
      url.searchParams.set("input_text_size", metrics.fontSize);

      if (theme["--color-secondary"]) {
        url.searchParams.set(
          "input_placeholder_color",
          theme["--color-secondary"],
        );
      }
      if (theme["--color-body"]) {
        url.searchParams.set("input_text_color", theme["--color-body"]);
      }
      if (theme["--color-error"]) {
        url.searchParams.set(
          "input_text_color_error",
          theme["--color-error"],
        );
      }
    }

    return url.toString();
  }

  private _postMessage(message: unknown): void {
    const entry = this._registryEntry;
    const targetOrigin = normalizeUrl(this._secureOrigin)?.origin;

    if (!entry?.controllerIframe?.contentWindow || !targetOrigin) return;

    try {
      entry.controllerIframe.contentWindow.postMessage(message, targetOrigin);
    } catch {
      // Ignore transient startup races while the controller iframe is still navigating.
    }
  }

  private _emitTokenizationError(
    code: AchEmbedTokenizeErrorCode,
    requestId?: string,
    message?: string,
  ): Error {
    this._broadcast(achFieldEvents.tokenizationError, { code, requestId });

    if (message) return new Error(message);
    return new Error(`ACH tokenization failed with code: ${code}`);
  }

  private _resolveThemeMetrics(): DerivedInputMetrics {
    return deriveInputMetrics({
      controlSize:
        this.getThemeProperty("themeSizeControl") || defaultTheme.size.control,
      borderWidth:
        this.getThemeProperty("themeSizeFieldBorderWidth") ||
        this.getThemeProperty("themeSizeBorderWidth") ||
        defaultTheme.size.fieldBorderWidth,
      fontBody:
        this.getThemeProperty("themeFontBody") || defaultTheme.font.body,
    });
  }

  private _resolveInitialIframeHeight(): string {
    const metrics = this._resolveThemeMetrics();
    return `${metrics.heightPx}px`;
  }

  private _render(): void {
    if (!this.shadowRoot) return;

    const isHost = this._registryEntry?.host === this;
    const initialIframeHeight = this._resolveInitialIframeHeight();

    this.shadowRoot.innerHTML = "";

    const style = document.createElement("style");
    style.textContent = `
      :host { display: block; background: transparent; }
      .controller { display: none; }
      iframe { width: 100%; height: ${initialIframeHeight}; min-height: ${initialIframeHeight}; border: 0; display: block; background: transparent; }
    `;

    this.shadowRoot.appendChild(style);

    if (isHost) {
      const controller = document.createElement("iframe");
      controller.className = "controller";
      controller.dataset.role = "controller";
      controller.title = "ACH controller";
      controller.src = this._buildIframeUrl("controller");
      controller.addEventListener("load", () => this._syncDisabledState());
      controller.setAttribute(
        "sandbox",
        "allow-forms allow-same-origin allow-scripts",
      );
      this.shadowRoot.appendChild(controller);
    }

    const fieldIframe = document.createElement("iframe");
    fieldIframe.title = `ACH ${this._type}`;
    fieldIframe.src = this._buildIframeUrl("field");
    fieldIframe.style.visibility = "hidden";
    fieldIframe.style.opacity = "0";
    fieldIframe.style.transition = "opacity 120ms ease";
    fieldIframe.addEventListener("load", () => {
      fieldIframe.style.visibility = "visible";
      fieldIframe.style.opacity = "1";
    });
    fieldIframe.setAttribute(
      "sandbox",
      "allow-forms allow-same-origin allow-scripts",
    );
    this.shadowRoot.appendChild(fieldIframe);

    if (isHost) {
      const entry = this._registryEntry;
      if (entry) {
        entry.controllerIframe =
          this.shadowRoot.querySelector("iframe[data-role='controller']") ??
          null;
      }
    }
  }
}

export interface AchFieldElement
  extends ThemePropertyValues, ThemeMixinMethods {}

if (
  typeof window !== "undefined" &&
  !customElements.get(ACH_FIELD_ELEMENT_TAG)
) {
  customElements.define(ACH_FIELD_ELEMENT_TAG, AchFieldElement);
}

declare global {
  interface HTMLElementTagNameMap {
    [ACH_FIELD_ELEMENT_TAG]: AchFieldElement;
  }
}
