import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ALWAYS_VALID } from "@/lib/validity";
import { THEME_PROPERTY_TO_ATTRIBUTE } from "@/lib/theme-mixin";
import { deriveInputMetrics } from "@/lib/theme-attribute-sync";
import { defaultTheme } from "@foxy.io/design-system/theme";

import {
  ACH_FIELD_ELEMENT_TAG,
  AchFieldElement,
  achFieldEvents,
} from "./element";
import { createButton } from "./utils";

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

type HostedFieldState = {
  complete: boolean;
  empty: boolean;
  errorCode: string | null;
  focused?: boolean;
  touched?: boolean;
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
    throw new Error("Missing fake ElementInternals for ACH field test.");
  }

  return internals;
}

function createField(
  type: AchFieldElement["type"],
  group = "ach-unit-group",
): AchFieldElement {
  const element = document.createElement(
    ACH_FIELD_ELEMENT_TAG,
  ) as AchFieldElement;
  element.type = type;
  element.group = group;
  document.body.append(element);
  return element;
}

function attachFakeControllerSource(host: AchFieldElement): {
  postMessage: ReturnType<typeof vi.fn>;
} {
  const entry = (
    host as unknown as {
      _registryEntry?: { controllerIframe?: HTMLIFrameElement | null };
    }
  )._registryEntry;
  if (!entry) {
    throw new Error("Missing registry entry for ACH field test.");
  }

  const source = {
    postMessage: vi.fn(),
  };

  entry.controllerIframe = {
    contentWindow: source,
  } as unknown as HTMLIFrameElement;

  return source;
}

function getExpectedOrigin(host: AchFieldElement): string {
  const secureOrigin = (host as unknown as { _secureOrigin: string })
    ._secureOrigin;
  return new URL(secureOrigin, window.location.origin).origin;
}

function dispatchHostedChange(
  host: AchFieldElement,
  fields: Partial<Record<AchFieldElement["type"], HostedFieldState>>,
  options?: {
    changedFields?: AchFieldElement["type"][];
  },
): void {
  const source = attachFakeControllerSource(host);
  const onWindowMessage = (
    host as unknown as { _onWindowMessage: (event: MessageEvent) => void }
  )._onWindowMessage;

  const changedFields = options?.changedFields?.map((fieldName) =>
    fieldName.replace(/-/g, "_"),
  );

  onWindowMessage({
    data: {
      type: "change",
      fields: Object.entries(fields).reduce(
        (result, [fieldName, state]) => {
          if (!state) return result;

          result[fieldName.replace(/-/g, "_")] = state;
          return result;
        },
        {} as Record<string, HostedFieldState>,
      ),
      changedFields: changedFields ?? [],
    },
    origin: getExpectedOrigin(host),
    source,
  } as unknown as MessageEvent);
}

function dispatchTokenizationError(
  host: AchFieldElement,
  code: "invalid_state" | "validation_failed",
  requestId?: string,
): void {
  const source = attachFakeControllerSource(host);

  const onWindowMessage = (
    host as unknown as { _onWindowMessage: (event: MessageEvent) => void }
  )._onWindowMessage;

  onWindowMessage({
    data: { type: "tokenization_response", id: requestId, token: null, code },
    origin: getExpectedOrigin(host),
    source,
  } as unknown as MessageEvent);
}

function dispatchHostedReady(
  host: AchFieldElement,
  registeredFields: AchFieldElement["type"][],
): void {
  const source = attachFakeControllerSource(host);

  const onWindowMessage = (
    host as unknown as { _onWindowMessage: (event: MessageEvent) => void }
  )._onWindowMessage;

  onWindowMessage({
    data: {
      type: "ready",
      registeredFields: registeredFields.map((fieldName) =>
        fieldName.replace(/-/g, "_"),
      ),
    },
    origin: getExpectedOrigin(host),
    source,
  } as unknown as MessageEvent);
}

const THEME_PROPERTY_MAPPINGS = Object.entries(THEME_PROPERTY_TO_ATTRIBUTE) as [
  string,
  string,
][];

describe("AchFieldElement events", () => {
  beforeEach(() => {
    installFakeInternals();
    document.body.innerHTML = "";
    document.documentElement.style.removeProperty("--font-body");
    document.documentElement.style.removeProperty("--size-control");
    document.documentElement.style.removeProperty("--size-border-width");
  });

  afterEach(() => {
    document.body.innerHTML = "";
    document.documentElement.style.removeProperty("--font-body");
    document.documentElement.style.removeProperty("--size-control");
    document.documentElement.style.removeProperty("--size-border-width");
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  // FX-264: the setter returned early when the assigned value already matched
  // the element's state, before it reached `setAttribute`. `routing-number` is
  // the default, so assigning it reflected nothing and the field stayed
  // unreachable by `foxy-ach-field[type="routing-number"]`.
  it("reflects type to an attribute even when the value is the element's default", () => {
    const field = createField("routing-number");

    expect(field.getAttribute("type")).toBe("routing-number");
    expect(
      document.querySelectorAll('foxy-ach-field[type="routing-number"]'),
    ).toHaveLength(1);
  });

  it("reflects type before the element is connected", () => {
    const field = document.createElement(
      ACH_FIELD_ELEMENT_TAG,
    ) as AchFieldElement;

    field.type = "routing-number";

    expect(field.isConnected).toBe(false);
    expect(field.getAttribute("type")).toBe("routing-number");
  });

  it("keeps reflecting a type change away from and back to the default", () => {
    const field = createField("routing-number");

    field.type = "account-number";
    expect(field.getAttribute("type")).toBe("account-number");
    expect(field.type).toBe("account-number");

    field.type = "routing-number";
    expect(field.getAttribute("type")).toBe("routing-number");
    expect(field.type).toBe("routing-number");
  });

  // An unrecognised value falls back to the default, which is exactly the case
  // the old early return swallowed: state and attribute both have to end up on
  // the fallback.
  it("reflects the fallback type when the assigned value is not a field name", () => {
    const field = createField("account-number");

    field.type = "not-a-field" as AchFieldElement["type"];

    expect(field.type).toBe("routing-number");
    expect(field.getAttribute("type")).toBe("routing-number");
  });

  it("dispatches change only for field instances whose values changed", () => {
    const routing = createField("routing-number");
    const account = createField("account-number", routing.group);

    const routingChange = vi.fn();
    const accountChange = vi.fn();
    routing.addEventListener(achFieldEvents.change, routingChange);
    account.addEventListener(achFieldEvents.change, accountChange);

    dispatchHostedChange(
      routing,
      {
        "routing-number": {
          complete: true,
          empty: false,
          errorCode: null,
        },
        "account-number": {
          complete: false,
          empty: true,
          errorCode: null,
        },
      },
      { changedFields: ["routing-number"] },
    );

    expect(routingChange).toHaveBeenCalledTimes(1);
    expect(accountChange).not.toHaveBeenCalled();
  });

  it("emits native-like focus and blur transitions per field", () => {
    const routing = createField("routing-number");

    const onChange = vi.fn();
    const onFocus = vi.fn();
    const onBlur = vi.fn();
    routing.addEventListener(achFieldEvents.change, onChange);
    routing.addEventListener(achFieldEvents.focus, onFocus);
    routing.addEventListener(achFieldEvents.blur, onBlur);

    dispatchHostedChange(
      routing,
      {
        "routing-number": {
          complete: false,
          empty: true,
          errorCode: null,
          focused: true,
        },
      },
      { changedFields: [] },
    );
    dispatchHostedChange(
      routing,
      {
        "routing-number": {
          complete: false,
          empty: true,
          errorCode: null,
          focused: true,
        },
      },
      { changedFields: [] },
    );
    dispatchHostedChange(
      routing,
      {
        "routing-number": {
          complete: false,
          empty: true,
          errorCode: null,
          focused: false,
        },
      },
      { changedFields: [] },
    );

    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(onBlur).toHaveBeenCalledTimes(1);
    expect(onChange).not.toHaveBeenCalled();

    const focusEvent = onFocus.mock.calls[0]?.[0] as FocusEvent;
    const blurEvent = onBlur.mock.calls[0]?.[0] as FocusEvent;
    expect(focusEvent.bubbles).toBe(false);
    expect(blurEvent.bubbles).toBe(false);
  });

  it("dispatches change when the hosted value is cleared", () => {
    const routing = createField("routing-number");
    const onChange = vi.fn();

    routing.addEventListener(achFieldEvents.change, onChange);

    dispatchHostedChange(
      routing,
      {
        "routing-number": {
          complete: false,
          empty: true,
          errorCode: "required",
          focused: false,
          touched: false,
        },
      },
      { changedFields: ["routing-number"] },
    );

    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("exposes the failing constraint through validity and validationMessage", () => {
    const routing = createField("routing-number");

    // `ElementInternals` keeps `validity` to itself, so without the element
    // forwarding it a consumer can only learn that something is wrong, not
    // which constraint failed -- and cannot substitute its own localized copy.
    // A pristine field is already incomplete, so it starts out valueMissing.
    expect(routing.validity.valueMissing).toBe(true);
    expect(routing.validity.valid).toBe(false);

    dispatchHostedChange(routing, {
      "routing-number": { complete: false, empty: true, errorCode: null },
    });

    expect(routing.validity.valueMissing).toBe(true);
    expect(routing.validity.badInput).toBe(false);
    expect(routing.validity.valid).toBe(false);
    expect(routing.validationMessage).toBe("Please complete routing number.");

    dispatchHostedChange(routing, {
      "routing-number": {
        complete: true,
        empty: false,
        errorCode: "invalid_routing_number",
      },
    });

    // The distinction is the point: a consumer can render one message for a
    // blank field and another for a malformed one.
    expect(routing.validity.badInput).toBe(true);
    expect(routing.validity.valueMissing).toBe(false);
    expect(routing.validationMessage).toBe("Please check routing number.");

    dispatchHostedChange(routing, {
      "routing-number": { complete: true, empty: false, errorCode: null },
    });

    expect(routing.validity.valid).toBe(true);
    expect(routing.validationMessage).toBe("");
  });

  it("reports valid when element internals are unavailable", () => {
    const routing = createField("routing-number");
    // Mirrors `checkValidity()`, which already answers true without internals.
    Reflect.set(routing, "_internals", null);

    expect(routing.validity).toEqual(ALWAYS_VALID);
    expect(routing.validity.valid).toBe(true);
    expect(routing.validationMessage).toBe("");
    expect(routing.willValidate).toBe(false);
    expect(routing.checkValidity()).toBe(true);
  });

  it("uses built-in validity flags for incomplete and invalid hosted state", () => {
    const routing = createField("routing-number");
    const internals = getInternals(routing);

    dispatchHostedChange(routing, {
      "routing-number": {
        complete: false,
        empty: true,
        errorCode: null,
      },
    });

    expect(internals.setValidity).toHaveBeenLastCalledWith(
      { valueMissing: true },
      "Please complete routing number.",
    );

    dispatchHostedChange(routing, {
      "routing-number": {
        complete: true,
        empty: false,
        errorCode: "invalid_routing_number",
      },
    });

    expect(internals.setValidity).toHaveBeenLastCalledWith(
      { badInput: true },
      "Please check routing number.",
    );

    dispatchHostedChange(routing, {
      "routing-number": {
        complete: true,
        empty: false,
        errorCode: null,
      },
    });

    expect(internals.setValidity).toHaveBeenLastCalledWith({});
  });

  it("computes validity per field instance, not entire session", () => {
    const routing = createField("routing-number");
    const account = createField("account-number", routing.group);
    const routingInternals = getInternals(routing);

    dispatchHostedChange(routing, {
      "routing-number": {
        complete: true,
        empty: false,
        errorCode: null,
      },
      "account-number": {
        complete: false,
        empty: true,
        errorCode: null,
      },
    });

    expect(routingInternals.setValidity).toHaveBeenLastCalledWith({});

    account.remove();
  });

  it("omits sessionId from tokenizationerror detail", () => {
    const routing = createField("routing-number");
    const onTokenizationError = vi.fn();
    routing.addEventListener(
      achFieldEvents.tokenizationError,
      onTokenizationError,
    );

    dispatchTokenizationError(routing, "validation_failed", "req-1");

    expect(onTokenizationError).toHaveBeenCalledTimes(1);
    const event = onTokenizationError.mock.calls[0]?.[0] as CustomEvent<{
      code: string;
      requestId?: string;
    }>;

    expect(event.detail).toEqual({
      code: "validation_failed",
      requestId: "req-1",
    });
    expect("sessionId" in event.detail).toBe(false);
  });

  it("emits tokenizationerror when tokenize times out", async () => {
    vi.useFakeTimers();

    const routing = createField("routing-number");
    attachFakeControllerSource(routing);
    dispatchHostedReady(routing, [
      "routing-number",
      "account-number",
      "account-type",
      "account-holder-name",
    ]);

    const onTokenizationError = vi.fn();
    routing.addEventListener(
      achFieldEvents.tokenizationError,
      onTokenizationError,
    );

    const tokenizePromise = routing.tokenize("req-timeout");

    await vi.advanceTimersByTimeAsync(30000);

    await expect(tokenizePromise).rejects.toThrow(
      "ACH tokenization timed out.",
    );
    expect(onTokenizationError).toHaveBeenCalledTimes(1);
    expect(
      (
        onTokenizationError.mock.calls[0]?.[0] as CustomEvent<{
          code: string;
          requestId?: string;
        }>
      ).detail,
    ).toEqual({
      code: "tokenization_timeout",
      requestId: "req-timeout",
    });
  });

  it("reports an error code only once the customer has left the field", () => {
    const routing = createField("routing-number");

    dispatchHostedChange(routing, {
      "routing-number": {
        complete: false,
        empty: true,
        errorCode: "required",
        touched: false,
      },
    });
    expect(routing.errorCode).toBeNull();

    dispatchHostedChange(routing, {
      "routing-number": {
        complete: false,
        empty: false,
        errorCode: "routing_number_length",
        touched: true,
      },
    });
    expect(routing.errorCode).toBe("routing_number_length");
  });

  it("sends its error message to the field frame, and again when fields register", () => {
    const routing = createField("routing-number");
    const source = attachFakeControllerSource(routing);
    const expected = {
      type: "set_error_message",
      field: "routing_number",
      message: "Enter a 9-digit routing number.",
    };

    routing.errorMessage = "  Enter a 9-digit routing number. ";
    expect(routing.getAttribute("error-message")).toBe(
      "Enter a 9-digit routing number.",
    );
    expect(source.postMessage).toHaveBeenLastCalledWith(
      expected,
      getExpectedOrigin(routing),
    );

    source.postMessage.mockClear();
    (
      routing as unknown as { _onWindowMessage: (event: MessageEvent) => void }
    )._onWindowMessage({
      data: { type: "ready", registeredFields: ["routing_number"] },
      origin: getExpectedOrigin(routing),
      source,
    } as unknown as MessageEvent);
    expect(source.postMessage).toHaveBeenCalledWith(
      expected,
      getExpectedOrigin(routing),
    );

    routing.errorMessage = "";
    expect(routing.hasAttribute("error-message")).toBe(false);
    expect(source.postMessage).toHaveBeenLastCalledWith(
      { ...expected, message: "" },
      getExpectedOrigin(routing),
    );
  });

  it("clears hosted state when the form resets", () => {
    const routing = createField("routing-number");
    const internals = getInternals(routing);

    dispatchHostedChange(routing, {
      "routing-number": {
        complete: true,
        empty: false,
        errorCode: "invalid_routing_number",
        focused: true,
        touched: true,
      },
    });

    expect(internals.states.has("focused")).toBe(true);
    expect(internals.states.has("user-invalid")).toBe(true);

    const source = attachFakeControllerSource(routing);

    routing.formResetCallback();

    expect(source.postMessage).toHaveBeenCalledWith(
      { type: "clear" },
      getExpectedOrigin(routing),
    );
    expect(internals.states.has("focused")).toBe(false);
    expect(internals.states.has("user-invalid")).toBe(false);
    expect(internals.setValidity).toHaveBeenLastCalledWith(
      { valueMissing: true },
      "Please complete routing number.",
    );
  });

  it("passes lang through iframe URL params", async () => {
    const field = createField("routing-number");
    field.lang = "fr-CA";
    await Promise.resolve();

    const iframe = field.shadowRoot?.querySelector(
      "iframe:not([data-role='controller'])",
    ) as HTMLIFrameElement | null;
    expect(iframe).toBeTruthy();

    const src = iframe?.getAttribute("src") ?? "";
    const url = new URL(src, window.location.origin);
    expect(url.searchParams.get("lang")).toBe("fr-CA");
  });

  it("reflects theme attributes through camelCase properties", () => {
    const field = createField("routing-number");
    const fieldRecord = field as unknown as Record<string, string | undefined>;

    for (const [propertyName, attributeName] of THEME_PROPERTY_MAPPINGS) {
      const fromAttribute = `${attributeName}-value`;
      field.setAttribute(attributeName, fromAttribute);
      expect(fieldRecord[propertyName]).toBe(fromAttribute);

      const fromProperty = `${propertyName}-value`;
      fieldRecord[propertyName] = fromProperty;
      expect(field.getAttribute(attributeName)).toBe(fromProperty);

      fieldRecord[propertyName] = undefined;
      expect(field.hasAttribute(attributeName)).toBe(false);
    }

    field.themeSizeControl = " 3rem ";
    expect(field.getAttribute("theme-size-control")).toBe("3rem");
  });

  it("uses CSS custom properties as default theme values", async () => {
    const field = document.createElement(
      ACH_FIELD_ELEMENT_TAG,
    ) as AchFieldElement;
    field.type = "routing-number";
    field.group = "ach-unit-group";
    field.style.setProperty("--font-body", "400 1rem/1.25 Figtree, sans-serif");
    field.style.setProperty("--size-control", "3rem");
    field.style.setProperty("--size-border-width", "0px");
    document.body.append(field);
    await Promise.resolve();

    expect(field.themeFontBody).toBe("400 1rem/1.25 Figtree, sans-serif");
    expect(field.themeSizeControl).toBe("3rem");

    const iframe = field.shadowRoot?.querySelector(
      "iframe:not([data-role='controller'])",
    ) as HTMLIFrameElement | null;
    expect(iframe).toBeTruthy();

    const src = iframe?.getAttribute("src") ?? "";
    const url = new URL(src, window.location.origin);
    expect(url.searchParams.get("input_font")).toBe("Figtree, sans-serif");
    expect(url.searchParams.get("input_height")).toBe("48px");
  });

  it.each([
    [
      {
        "theme-size-border-width": "0.0625rem",
        "theme-size-field-border-width": "0.125rem",
      },
      "60px",
    ],
    [{ "theme-size-border-width": "0.125rem" }, "60px"],
    [{}, "62px"],
  ])(
    "sizes the embed with the field border width %j",
    async (attrs, height) => {
      const field = createField("routing-number");
      field.setAttribute("theme-size-control", "4rem");
      for (const [k, v] of Object.entries(attrs)) field.setAttribute(k, v);
      await Promise.resolve();

      const iframe = field.shadowRoot?.querySelector(
        "iframe:not([data-role='controller'])",
      ) as HTMLIFrameElement | null;
      expect(getComputedStyle(iframe as HTMLIFrameElement).height).toBe(height);
    },
  );

  it("derives the outer iframe's initial height from defaultTheme when no theme is configured at all", async () => {
    const field = createField("routing-number");
    await Promise.resolve();

    const iframe = field.shadowRoot?.querySelector(
      "iframe:not([data-role='controller'])",
    ) as HTMLIFrameElement | null;
    expect(iframe).toBeTruthy();

    const expectedMetrics = deriveInputMetrics({
      controlSize: defaultTheme.size.control,
      borderWidth: defaultTheme.size.borderWidth,
      fontBody: defaultTheme.font.body,
    });
    const expectedHeight = `${expectedMetrics.heightPx}px`;

    const computedStyle = getComputedStyle(iframe as HTMLIFrameElement);
    expect(computedStyle.height).toBe(expectedHeight);
    expect(computedStyle.minHeight).toBe(expectedHeight);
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
