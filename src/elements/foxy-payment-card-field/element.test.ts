import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ALWAYS_VALID } from "@/lib/validity";
import {
  THEME_ATTRIBUTE_NAMES,
  THEME_PROPERTY_TO_ATTRIBUTE,
} from "@/lib/theme-mixin";

import {
  PAYMENT_CARD_FIELD_ELEMENT_TAG,
  PaymentCardFieldElement,
} from "./element";
import { createButton } from "./utils";
import { defaultTheme } from "@foxy.io/design-system/theme";

type FakeInternals = {
  checkValidity: ReturnType<typeof vi.fn>;
  labels: HTMLLabelElement[];
  reportValidity: ReturnType<typeof vi.fn>;
  setValidity: ReturnType<typeof vi.fn>;
  states: Set<string>;
  validationMessage: string;
  validity: ValidityState;
  willValidate: boolean;
};

const internalsByElement = new WeakMap<HTMLElement, FakeInternals>();

function installFakeInternals(): void {
  Object.defineProperty(HTMLElement.prototype, "attachInternals", {
    configurable: true,
    value: function attachInternals(this: HTMLElement): FakeInternals {
      const internals: FakeInternals = {
        checkValidity: vi.fn(() => true),
        labels: [],
        reportValidity: vi.fn(() => true),
        setValidity: vi.fn(),
        states: new Set<string>(),
        validationMessage: "",
        validity: { ...ALWAYS_VALID },
        willValidate: true,
      };

      // Record what `setValidity` was given, so the element's `validity` and
      // `validationMessage` getters have real internals state to forward.
      internals.setValidity.mockImplementation(
        (flags?: ValidityStateFlags, message?: string) => {
          const valid = !flags || Object.keys(flags).length === 0;
          internals.validity = { ...ALWAYS_VALID, ...flags, valid };
          internals.validationMessage = valid ? "" : (message ?? "");
        },
      );
      internalsByElement.set(this, internals);
      return internals;
    },
  });
}

function getInternals(element: HTMLElement): FakeInternals {
  const internals = internalsByElement.get(element);
  if (!internals) {
    throw new Error("Missing fake ElementInternals for card field test.");
  }

  return internals;
}

const THEME_PROPERTY_MAPPINGS = (
  Object.entries(THEME_PROPERTY_TO_ATTRIBUTE) as [string, string][]
).map(([propertyName, attributeName]) => {
  return [propertyName, attributeName, `${attributeName}-value`] as const;
});

const STRING_PROPERTY_MAPPINGS = [
  [
    "translationCardNumberLabel",
    "translation-card-number-label",
    "Card number",
  ],
  [
    "translationCardExpirationPlaceholder",
    "translation-card-expiration-placeholder",
    "MM / YY",
  ],
  ["translationCardCscPlaceholder", "translation-card-csc-placeholder", "CVV"],
  ...THEME_PROPERTY_MAPPINGS,
];

describe("PaymentCardFieldElement", () => {
  beforeEach(() => {
    installFakeInternals();
    document.body.innerHTML = "";
    document.documentElement.style.removeProperty("--font-sans");
    document.documentElement.style.removeProperty("--input-height");
  });

  afterEach(() => {
    document.body.innerHTML = "";
    document.documentElement.style.removeProperty("--font-sans");
    document.documentElement.style.removeProperty("--input-height");
    vi.restoreAllMocks();
  });

  it.each(STRING_PROPERTY_MAPPINGS as Array<[string, string, string]>)(
    "reflects %s through %s",
    (propertyName, attributeName, value) => {
      const element = document.createElement(
        PAYMENT_CARD_FIELD_ELEMENT_TAG,
      ) as PaymentCardFieldElement;

      (element as unknown as Record<string, string | undefined>)[propertyName] =
        value;

      expect(element.getAttribute(attributeName)).toBe(value);
      expect(
        (element as unknown as Record<string, string | undefined>)[
          propertyName
        ],
      ).toBe(value);

      (element as unknown as Record<string, string | undefined>)[propertyName] =
        undefined;

      expect(element.hasAttribute(attributeName)).toBe(false);
    },
  );

  it("observes explicit translation and template-set-id attributes and omits demo attributes", () => {
    expect(PaymentCardFieldElement.observedAttributes).toContain(
      "translation-card-number-label",
    );
    expect(PaymentCardFieldElement.observedAttributes).toContain(
      "translation-card-csc-placeholder",
    );
    expect(PaymentCardFieldElement.observedAttributes).toContain("disabled");
    // INTERIM: template-set-id is now a real observed attribute. Removed when
    // card token vaulting lands.
    expect(PaymentCardFieldElement.observedAttributes).toContain(
      "template-set-id",
    );
    expect(PaymentCardFieldElement.observedAttributes).not.toContain(
      "demo-mode",
    );
    expect(PaymentCardFieldElement.observedAttributes).toContain("lang");

    for (const attributeName of THEME_ATTRIBUTE_NAMES) {
      expect(PaymentCardFieldElement.observedAttributes).toContain(
        attributeName,
      );
    }
  });

  it("applies disabled state through formDisabledCallback", () => {
    const element = document.createElement(
      PAYMENT_CARD_FIELD_ELEMENT_TAG,
    ) as PaymentCardFieldElement;
    document.body.append(element);

    const internals = getInternals(element);
    element.formDisabledCallback(true);

    expect(element.disabled).toBe(true);
    expect(internals.states.has("disabled")).toBe(true);
  });

  it("supports declarative disabled attribute reflection", () => {
    const element = document.createElement(
      PAYMENT_CARD_FIELD_ELEMENT_TAG,
    ) as PaymentCardFieldElement;
    element.setAttribute("disabled", "");
    document.body.append(element);

    const internals = getInternals(element);
    expect(element.disabled).toBe(true);
    expect(internals.states.has("disabled")).toBe(true);

    element.removeAttribute("disabled");

    expect(element.disabled).toBe(false);
    expect(internals.states.has("disabled")).toBe(false);
  });

  it("tracks focused and user validity using ElementInternals states", () => {
    const element = document.createElement(
      PAYMENT_CARD_FIELD_ELEMENT_TAG,
    ) as PaymentCardFieldElement;
    document.body.append(element);

    const internals = getInternals(element);
    const privateElement = element as unknown as {
      _focused: boolean;
      _touched: boolean;
      _invalid: boolean;
      _syncPublicStates: () => void;
    };

    privateElement._focused = true;
    privateElement._touched = true;
    privateElement._invalid = false;
    privateElement._syncPublicStates();

    expect(internals.states.has("focused")).toBe(true);
    expect(internals.states.has("user-valid")).toBe(true);
    expect(internals.states.has("user-invalid")).toBe(false);

    privateElement._invalid = true;
    privateElement._syncPublicStates();

    expect(internals.states.has("user-valid")).toBe(false);
    expect(internals.states.has("user-invalid")).toBe(true);
    expect(element.hasAttribute("data-focused")).toBe(false);
    expect(element.hasAttribute("data-user-invalid")).toBe(false);
  });

  it("encodes translation attributes into iframe URL params", () => {
    const element = document.createElement(
      PAYMENT_CARD_FIELD_ELEMENT_TAG,
    ) as PaymentCardFieldElement;

    element.setAttribute("translation-card-number-label", "Card number");
    element.setAttribute("translation-card-csc-label", "Security Code");
    document.body.append(element);

    const iframe = element.shadowRoot?.querySelector("iframe");
    expect(iframe).toBeTruthy();

    const url = new URL(
      iframe?.getAttribute("src") ?? "",
      window.location.origin,
    );
    expect(url.searchParams.get("translations_cc_number_label")).toBe(
      "Card number",
    );
    expect(url.searchParams.get("translations_cc_csc_label")).toBe(
      "Security Code",
    );
  });

  it("includes lang and embed mode in iframe URL params", () => {
    const element = document.createElement(
      PAYMENT_CARD_FIELD_ELEMENT_TAG,
    ) as PaymentCardFieldElement;
    element.lang = "es-MX";
    element.mode = "card_csc";
    document.body.append(element);

    const iframe = element.shadowRoot?.querySelector("iframe");
    expect(iframe).toBeTruthy();

    const url = new URL(
      iframe?.getAttribute("src") ?? "",
      window.location.origin,
    );
    expect(url.searchParams.get("lang")).toBe("es-MX");
    expect(url.searchParams.get("mode")).toBe("card_csc");
  });

  it.each([
    [
      {
        "theme-size-border-width": "0.0625rem",
        "theme-size-field-border-width": "0.125rem",
      },
      64 - 2 * 2,
    ],
    [{ "theme-size-border-width": "0.125rem" }, 64 - 2 * 2],
    [{}, 64 - 2 * 1],
  ])("sizes the embed with the field border width %j", (attrs, heightPx) => {
    const element = document.createElement(
      PAYMENT_CARD_FIELD_ELEMENT_TAG,
    ) as PaymentCardFieldElement;
    element.setAttribute("theme-size-control", "4rem");
    for (const [k, v] of Object.entries(attrs)) element.setAttribute(k, v);
    document.body.append(element);

    const iframe = element.shadowRoot?.querySelector("iframe");
    const url = new URL(
      iframe?.getAttribute("src") ?? "",
      window.location.origin,
    );
    expect(iframe?.style.height).toBe(`${heightPx}px`);
    expect(url.searchParams.get("theme_input_height")).toBe(`${heightPx}px`);
  });

  it("uses CSS custom properties as default theme values", () => {
    const element = document.createElement(
      PAYMENT_CARD_FIELD_ELEMENT_TAG,
    ) as PaymentCardFieldElement;
    element.style.setProperty(
      "--font-body",
      "400 1rem/1.25 Figtree, sans-serif",
    );
    element.style.setProperty("--size-control", "4rem");
    document.body.append(element);

    expect(element.themeFontBody).toBe("400 1rem/1.25 Figtree, sans-serif");
    expect(element.themeSizeControl).toBe("4rem");

    // 4rem = 64px at the default 16px root font size; border width falls
    // back to the design system's default (1px each side).
    const expectedHeightPx = 64 - 2 * 1;

    const iframe = element.shadowRoot?.querySelector("iframe");
    expect(iframe).toBeTruthy();
    expect(iframe?.style.height).toBe(`${expectedHeightPx}px`);

    const url = new URL(
      iframe?.getAttribute("src") ?? "",
      window.location.origin,
    );
    expect(url.searchParams.get("theme_font_sans")).toBe("Figtree, sans-serif");
    expect(url.searchParams.get("theme_input_height")).toBe(
      `${expectedHeightPx}px`,
    );
  });

  it("falls back to card mode for unsupported mode values", () => {
    const element = document.createElement(
      PAYMENT_CARD_FIELD_ELEMENT_TAG,
    ) as PaymentCardFieldElement;
    element.setAttribute("mode", "unsupported-mode");
    document.body.append(element);

    expect(element.mode).toBe("card");
    expect(element.getAttribute("mode")).toBe("card");
  });

  // FX-264: the setter returned early when the assigned value already matched
  // the element's state, before it reached `setAttribute`. `card` is the
  // default, so assigning it reflected nothing and the field stayed unreachable
  // by `foxy-payment-card-field[mode="card"]`.
  it("reflects mode to an attribute even when the value is the element's default", () => {
    const element = document.createElement(
      PAYMENT_CARD_FIELD_ELEMENT_TAG,
    ) as PaymentCardFieldElement;
    document.body.append(element);

    element.mode = "card";

    expect(element.getAttribute("mode")).toBe("card");
    expect(
      document.querySelectorAll('foxy-payment-card-field[mode="card"]'),
    ).toHaveLength(1);
  });

  it("reflects mode before the element is connected", () => {
    const element = document.createElement(
      PAYMENT_CARD_FIELD_ELEMENT_TAG,
    ) as PaymentCardFieldElement;

    element.mode = "card";

    expect(element.isConnected).toBe(false);
    expect(element.getAttribute("mode")).toBe("card");
  });

  // Reflecting the no-op assignment must not cost a second iframe mount: the
  // attribute write reaches attributeChangedCallback, which remounts whenever
  // it sees a genuinely new mode.
  it("does not remount the iframe when mode is reassigned its current value", () => {
    const element = document.createElement(
      PAYMENT_CARD_FIELD_ELEMENT_TAG,
    ) as PaymentCardFieldElement;
    document.body.append(element);

    const before = element.shadowRoot?.querySelector("iframe");
    expect(before).toBeTruthy();

    element.mode = "card";

    expect(element.shadowRoot?.querySelector("iframe")).toBe(before);
  });

  it("keeps reflecting a mode change away from and back to the default", () => {
    const element = document.createElement(
      PAYMENT_CARD_FIELD_ELEMENT_TAG,
    ) as PaymentCardFieldElement;
    document.body.append(element);

    element.mode = "card_csc";
    expect(element.getAttribute("mode")).toBe("card_csc");
    expect(element.mode).toBe("card_csc");

    element.mode = "card";
    expect(element.getAttribute("mode")).toBe("card");
    expect(element.mode).toBe("card");
  });

  it("uses VITE_CARD_EMBED_ORIGIN and VITE_CARD_EMBED_PATH to build the iframe URL", () => {
    const element = document.createElement(
      PAYMENT_CARD_FIELD_ELEMENT_TAG,
    ) as PaymentCardFieldElement;
    document.body.append(element);

    const iframe = element.shadowRoot?.querySelector("iframe");
    expect(iframe).toBeTruthy();

    const url = new URL(
      iframe?.getAttribute("src") ?? "",
      window.location.origin,
    );
    const expectedOrigin = new URL(
      import.meta.env.VITE_CARD_EMBED_ORIGIN,
      window.location.origin,
    ).origin;
    expect(url.origin).toBe(expectedOrigin);
    expect(url.pathname).toBe(import.meta.env.VITE_CARD_EMBED_PATH);
  });

  it("puts the checkout session id on the shell URL", () => {
    const element = document.createElement(
      PAYMENT_CARD_FIELD_ELEMENT_TAG,
    ) as PaymentCardFieldElement;
    element.setAttribute("session-id", "a1b2c3,d4-e5");
    document.body.append(element);

    const iframe = element.shadowRoot?.querySelector("iframe");
    const url = new URL(
      iframe?.getAttribute("src") ?? "",
      window.location.origin,
    );

    expect(url.searchParams.get("session_id")).toBe("a1b2c3,d4-e5");
  });

  it("puts the saved payment method id on the shell URL", () => {
    const element = document.createElement(
      PAYMENT_CARD_FIELD_ELEMENT_TAG,
    ) as PaymentCardFieldElement;
    element.mode = "card_csc";
    element.paymentMethodId = "5";
    document.body.append(element);

    const iframe = element.shadowRoot?.querySelector("iframe");
    const url = new URL(
      iframe?.getAttribute("src") ?? "",
      window.location.origin,
    );

    expect(url.searchParams.get("payment_method_id")).toBe("5");
  });

  it("omits session_id entirely when no session is set", () => {
    const element = document.createElement(
      PAYMENT_CARD_FIELD_ELEMENT_TAG,
    ) as PaymentCardFieldElement;
    document.body.append(element);

    const iframe = element.shadowRoot?.querySelector("iframe");
    const url = new URL(
      iframe?.getAttribute("src") ?? "",
      window.location.origin,
    );

    expect(url.searchParams.has("session_id")).toBe(false);
  });

  it("rejects tokenize with invalid_state when iframe is not ready", async () => {
    const element = document.createElement(
      PAYMENT_CARD_FIELD_ELEMENT_TAG,
    ) as PaymentCardFieldElement;
    document.body.append(element);

    await expect(element.tokenize()).rejects.toThrow(
      "Secure card fields are not ready yet.",
    );
  });

  // The shell loads the embed with a dynamic import(), which the iframe's
  // `load` event does not wait for. The connect posted on load can land in a
  // document that has no listener yet and is then lost, leaving the field
  // invisible forever. The embed announces once it can receive, so answering
  // that announcement is what actually closes the handshake.
  it("connects when the embed announces it can receive a connect", () => {
    const element = document.createElement(
      PAYMENT_CARD_FIELD_ELEMENT_TAG,
    ) as PaymentCardFieldElement;
    document.body.append(element);

    const privateElement = element as unknown as {
      _iframe: HTMLIFrameElement | null;
    };
    const iframe = privateElement._iframe;
    expect(iframe).toBeTruthy();

    const postMessage = vi.fn();
    const contentWindow = { postMessage } as unknown as Window;
    Object.defineProperty(iframe, "contentWindow", {
      configurable: true,
      value: contentWindow,
    });

    const event = new MessageEvent("message", {
      data: { type: "awaiting-connect" },
      origin: "http://localhost:5173",
    });
    Object.defineProperty(event, "source", { value: contentWindow });
    window.dispatchEvent(event);

    expect(postMessage).toHaveBeenCalledWith(
      "connect",
      "http://localhost:5173",
      [expect.any(MessagePort)],
    );
  });

  // The announcement hands out a live MessagePort, so it must not be answerable
  // by any other frame that happens to post the same payload.
  it("ignores an announcement that is not from its own iframe", () => {
    const element = document.createElement(
      PAYMENT_CARD_FIELD_ELEMENT_TAG,
    ) as PaymentCardFieldElement;
    document.body.append(element);

    const privateElement = element as unknown as {
      _iframe: HTMLIFrameElement | null;
    };
    const postMessage = vi.fn();
    Object.defineProperty(privateElement._iframe, "contentWindow", {
      configurable: true,
      value: { postMessage } as unknown as Window,
    });

    const event = new MessageEvent("message", {
      data: { type: "awaiting-connect" },
      origin: "http://localhost:5173",
    });
    Object.defineProperty(event, "source", {
      value: { postMessage: vi.fn() } as unknown as Window,
    });
    window.dispatchEvent(event);

    expect(postMessage).not.toHaveBeenCalled();
  });

  it("resolves tokenize with metadata from tokenization_response payload", async () => {
    const element = document.createElement(
      PAYMENT_CARD_FIELD_ELEMENT_TAG,
    ) as PaymentCardFieldElement;
    document.body.append(element);

    const postMessage = vi.fn();
    const privateElement = element as unknown as {
      _port: {
        close: () => void;
        onmessage: ((event: MessageEvent<string>) => void) | null;
        postMessage: (message: string) => void;
      };
      _ready: boolean;
      _handlePortMessage: (event: MessageEvent<string>) => void;
    };

    privateElement._port = { close: vi.fn(), onmessage: null, postMessage };
    privateElement._ready = true;

    let eventDetail:
      | {
          token: string;
          requestId?: string;
          cardBrand?: string;
          last4?: string;
          expirationMonth?: number;
          expirationYear?: number;
        }
      | undefined;

    element.addEventListener(
      "tokenizationsuccess",
      (event) => {
        eventDetail = (
          event as CustomEvent<{
            token: string;
            requestId?: string;
            cardBrand?: string;
            last4?: string;
            expirationMonth?: number;
            expirationYear?: number;
          }>
        ).detail;
      },
      { once: true },
    );

    const resultPromise = element.tokenize("card-request-1");

    privateElement._handlePortMessage({
      data: JSON.stringify({
        type: "tokenization_response",
        id: "card-request-1",
        token: "tok_test_card",
        brand: "visa",
        last4Digits: "1111",
        expirationMonth: 12,
        expirationYear: 2030,
      }),
    } as MessageEvent<string>);

    await expect(resultPromise).resolves.toEqual({
      token: "tok_test_card",
      requestId: "card-request-1",
      cardBrand: "visa",
      last4: "1111",
      expirationMonth: 12,
      expirationYear: 2030,
    });

    expect(eventDetail).toEqual({
      token: "tok_test_card",
      requestId: "card-request-1",
      cardBrand: "visa",
      last4: "1111",
      expirationMonth: 12,
      expirationYear: 2030,
    });
    expect(postMessage).toHaveBeenCalledWith(
      JSON.stringify({ type: "tokenization_request", id: "card-request-1" }),
    );
  });

  it("rejects duplicate tokenize request IDs while the original request is pending", async () => {
    const element = document.createElement(
      PAYMENT_CARD_FIELD_ELEMENT_TAG,
    ) as PaymentCardFieldElement;
    document.body.append(element);

    const postMessage = vi.fn();
    const privateElement = element as unknown as {
      _port: {
        close: () => void;
        onmessage: ((event: MessageEvent<string>) => void) | null;
        postMessage: (message: string) => void;
      };
      _ready: boolean;
      _handlePortMessage: (event: MessageEvent<string>) => void;
    };

    privateElement._port = { close: vi.fn(), onmessage: null, postMessage };
    privateElement._ready = true;

    const firstRequest = element.tokenize("card-request-duplicate");

    await expect(element.tokenize("card-request-duplicate")).rejects.toThrow(
      'Tokenization request "card-request-duplicate" is already pending.',
    );

    expect(postMessage).toHaveBeenCalledTimes(1);

    privateElement._handlePortMessage({
      data: JSON.stringify({
        type: "tokenization_response",
        id: "card-request-duplicate",
        token: "tok_test_card",
      }),
    } as MessageEvent<string>);

    await expect(firstRequest).resolves.toEqual({
      token: "tok_test_card",
      requestId: "card-request-duplicate",
    });
  });

  it("exposes the frame's error text and announces each change", () => {
    const element = document.createElement(
      PAYMENT_CARD_FIELD_ELEMENT_TAG,
    ) as PaymentCardFieldElement;
    document.body.append(element);

    const privateElement = element as unknown as {
      _handlePortMessage: (event: MessageEvent<string>) => void;
    };
    const send = (message: unknown) =>
      privateElement._handlePortMessage({
        data: JSON.stringify({ type: "error_text", message }),
      } as MessageEvent<string>);
    let changes = 0;
    element.addEventListener("errormessagechange", () => (changes += 1));

    send("Enter a date as MM/YY or MM/YYYY.");
    expect(element.errorMessage).toBe("Enter a date as MM/YY or MM/YYYY.");
    expect(changes).toBe(1);

    send("Enter a date as MM/YY or MM/YYYY.");
    send(42);
    expect(changes).toBe(1);

    send("");
    expect(element.errorMessage).toBe("");
    expect(changes).toBe(2);
  });

  it("exposes validity and validationMessage to consumers", () => {
    const element = document.createElement(
      PAYMENT_CARD_FIELD_ELEMENT_TAG,
    ) as PaymentCardFieldElement;
    document.body.append(element);

    const privateElement = element as unknown as {
      _handlePortMessage: (event: MessageEvent<string>) => void;
    };

    expect(element.validity.valid).toBe(true);
    expect(element.validationMessage).toBe("");

    privateElement._handlePortMessage({
      data: JSON.stringify({
        type: "validation",
        field: "form",
        valid: false,
        code: "value_missing",
      }),
    } as MessageEvent<string>);

    expect(element.validity.valid).toBe(false);
    expect(element.validationMessage).toBe("Card details are invalid.");

    // The embed's code decides the constraint, so a consumer can tell this
    // apart from a malformed value and word the two differently.
    expect(element.validity.valueMissing).toBe(true);
    expect(element.validity.customError).toBe(false);

    privateElement._handlePortMessage({
      data: JSON.stringify({
        type: "validation",
        field: "form",
        valid: true,
        code: null,
      }),
    } as MessageEvent<string>);

    expect(element.validity.valid).toBe(true);
    expect(element.validationMessage).toBe("");
  });

  // `card_brand_unsupported` and `invalid_state` are business rules with no
  // native constraint to match, so they stay on customError by design.
  it.each([
    ["value_missing", "valueMissing"],
    ["pattern_mismatch", "patternMismatch"],
    ["range_underflow", "rangeUnderflow"],
    ["card_brand_unsupported", "customError"],
    ["invalid_state", "customError"],
  ] as const)("maps the %s embed code onto %s", (code, flag) => {
    const element = document.createElement(
      PAYMENT_CARD_FIELD_ELEMENT_TAG,
    ) as PaymentCardFieldElement;
    document.body.append(element);

    const internals = getInternals(element);
    const privateElement = element as unknown as {
      _handlePortMessage: (event: MessageEvent<string>) => void;
    };

    privateElement._handlePortMessage({
      data: JSON.stringify({
        type: "validation",
        field: "form",
        valid: false,
        code,
      }),
    } as MessageEvent<string>);

    expect(internals.setValidity).toHaveBeenLastCalledWith(
      { [flag]: true },
      "Card details are invalid.",
    );
    expect(element.validity[flag]).toBe(true);
    expect(element.validity.valid).toBe(false);
  });

  it("falls back to customError when an invalid field sends no code", () => {
    const element = document.createElement(
      PAYMENT_CARD_FIELD_ELEMENT_TAG,
    ) as PaymentCardFieldElement;
    document.body.append(element);

    const internals = getInternals(element);
    const privateElement = element as unknown as {
      _handlePortMessage: (event: MessageEvent<string>) => void;
    };

    privateElement._handlePortMessage({
      data: JSON.stringify({ type: "validation", field: "form", valid: false }),
    } as MessageEvent<string>);

    expect(internals.setValidity).toHaveBeenLastCalledWith(
      { customError: true },
      "Card details are invalid.",
    );
    expect(element.validity.customError).toBe(true);
  });

  it("reports valid when element internals are unavailable", () => {
    const element = document.createElement(
      PAYMENT_CARD_FIELD_ELEMENT_TAG,
    ) as PaymentCardFieldElement;
    document.body.append(element);

    // Mirrors `checkValidity()`, which already answers true without internals.
    Reflect.set(element, "_internals", null);

    expect(element.validity).toEqual(ALWAYS_VALID);
    expect(element.validationMessage).toBe("");
    expect(element.willValidate).toBe(false);
    expect(element.checkValidity()).toBe(true);
  });

  it("restores previously known invalid state when re-enabled", () => {
    const element = document.createElement(
      PAYMENT_CARD_FIELD_ELEMENT_TAG,
    ) as PaymentCardFieldElement;
    document.body.append(element);

    const internals = getInternals(element);
    const privateElement = element as unknown as {
      _handlePortMessage: (event: MessageEvent<string>) => void;
    };

    privateElement._handlePortMessage({
      data: JSON.stringify({
        type: "validation",
        field: "cc_number",
        valid: false,
        code: "pattern_mismatch",
      }),
    } as MessageEvent<string>);

    expect(internals.setValidity).toHaveBeenLastCalledWith(
      { patternMismatch: true },
      "Please enter a valid card number.",
    );

    element.disabled = true;
    expect(internals.setValidity).toHaveBeenLastCalledWith({});

    element.disabled = false;
    expect(internals.setValidity).toHaveBeenLastCalledWith(
      { patternMismatch: true },
      "Please enter a valid card number.",
    );
  });
  it("reports the refusal context the mint sent rather than a generic failure", async () => {
    const element = document.createElement(
      PAYMENT_CARD_FIELD_ELEMENT_TAG,
    ) as PaymentCardFieldElement;
    document.body.append(element);

    const privateElement = element as unknown as {
      _port: {
        close: () => void;
        onmessage: ((event: MessageEvent<string>) => void) | null;
        postMessage: (message: string) => void;
      };
      _ready: boolean;
      _handlePortMessage: (event: MessageEvent<string>) => void;
    };

    privateElement._port = {
      close: vi.fn(),
      onmessage: null,
      postMessage: vi.fn(),
    };
    privateElement._ready = true;

    let errorDetail: { code: string; message?: string } | undefined;
    element.addEventListener(
      "tokenizationerror",
      (event) => {
        errorDetail = (event as CustomEvent<{ code: string; message?: string }>)
          .detail;
      },
      { once: true },
    );

    const resultPromise = element.tokenize("card-request-refused");

    privateElement._handlePortMessage({
      data: JSON.stringify({
        type: "tokenization_response",
        id: "card-request-refused",
        token: null,
        code: "card_brand_unsupported",
      }),
    } as MessageEvent<string>);

    await expect(resultPromise).rejects.toThrow();
    expect(errorDetail?.code).toBe("card_brand_unsupported");
  });

  it("still reports tokenization_failed when a refusal carries no context", async () => {
    const element = document.createElement(
      PAYMENT_CARD_FIELD_ELEMENT_TAG,
    ) as PaymentCardFieldElement;
    document.body.append(element);

    const privateElement = element as unknown as {
      _port: {
        close: () => void;
        onmessage: ((event: MessageEvent<string>) => void) | null;
        postMessage: (message: string) => void;
      };
      _ready: boolean;
      _handlePortMessage: (event: MessageEvent<string>) => void;
    };

    privateElement._port = {
      close: vi.fn(),
      onmessage: null,
      postMessage: vi.fn(),
    };
    privateElement._ready = true;

    let errorDetail: { code: string } | undefined;
    element.addEventListener(
      "tokenizationerror",
      (event) => {
        errorDetail = (event as CustomEvent<{ code: string }>).detail;
      },
      { once: true },
    );

    const resultPromise = element.tokenize("card-request-bare");

    privateElement._handlePortMessage({
      data: JSON.stringify({
        type: "tokenization_response",
        id: "card-request-bare",
        token: null,
      }),
    } as MessageEvent<string>);

    await expect(resultPromise).rejects.toThrow();
    expect(errorDetail?.code).toBe("tokenization_failed");
  });

  it("mints a fresh reference on every tokenize call", async () => {
    const element = document.createElement(
      PAYMENT_CARD_FIELD_ELEMENT_TAG,
    ) as PaymentCardFieldElement;
    document.body.append(element);

    const postMessage = vi.fn();
    const privateElement = element as unknown as {
      _port: {
        close: () => void;
        onmessage: ((event: MessageEvent<string>) => void) | null;
        postMessage: (message: string) => void;
      };
      _ready: boolean;
      _handlePortMessage: (event: MessageEvent<string>) => void;
    };

    privateElement._port = { close: vi.fn(), onmessage: null, postMessage };
    privateElement._ready = true;

    const first = element.tokenize("submit-1");
    privateElement._handlePortMessage({
      data: JSON.stringify({
        type: "tokenization_response",
        id: "submit-1",
        token: "tok_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      }),
    } as MessageEvent<string>);
    await expect(first).resolves.toMatchObject({
      token: "tok_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    });

    const second = element.tokenize("submit-2");
    privateElement._handlePortMessage({
      data: JSON.stringify({
        type: "tokenization_response",
        id: "submit-2",
        token: "tok_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      }),
    } as MessageEvent<string>);
    await expect(second).resolves.toMatchObject({
      token: "tok_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    });

    // References are single-use with a 5-minute TTL, so the element must ask
    // the iframe again on every submit and never hand back the previous one.
    expect(postMessage).toHaveBeenCalledTimes(2);
  });

  it("marks the field a server-side refusal blames", () => {
    const element = document.createElement(
      PAYMENT_CARD_FIELD_ELEMENT_TAG,
    ) as PaymentCardFieldElement;
    document.body.append(element);

    const privateElement = element as unknown as {
      _handlePortMessage: (event: MessageEvent<string>) => void;
    };

    privateElement._handlePortMessage({
      data: JSON.stringify({
        type: "validation",
        field: "cc_exp",
        valid: false,
        code: "card_expiry_invalid",
      }),
    } as MessageEvent<string>);

    expect(element.validity.valid).toBe(false);
    expect(element.validationMessage).not.toBe("");
  });
});

describe("story submit button", () => {
  it("takes its shape and text style from the button tokens", () => {
    const button = createButton("Submit");
    // The browser normalizes a bare "0" to "0px", so normalize the default the same way.
    const probe = document.createElement("span");
    probe.style.letterSpacing = defaultTheme.letterSpacing.button;

    expect(button.style.borderRadius).toBe(defaultTheme.borderRadius.button);
    expect(button.style.textTransform).toBe(defaultTheme.textTransform.button);
    expect(button.style.letterSpacing).toBe(probe.style.letterSpacing);
  });
});
