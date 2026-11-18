import { client as checkoutClient } from "@foxy.io/sdk/checkout";
import type { PaymentController, PaymentMethodSelectorOption } from "../types";
import {
  defaultTheme,
  type DesignSystemTheme,
} from "@foxy.io/design-system/theme";

import { useEffect, useRef, useState } from "react";
import { useTheme } from "styled-components";
import {
  deriveInputMetrics,
  parseFontShorthand,
} from "@/lib/theme-attribute-sync";
import {
  extractColorFromShorthand,
  sanitizeCssValueOrDefault,
} from "../stripe/style-hooks";

// Theme tokens are customer-controllable (public `theme-*` HTML attributes,
// see `theme-mixin.ts`) and get interpolated directly into this file's CSS
// *source text*, not into a CSS custom property reference — so every token
// value must be sanitized before interpolation. A value that fails
// sanitization (e.g. contains `;`, `}`, `url(`, or `@import`) falls back to
// the corresponding default-theme value rather than breaking the stylesheet.
const DEFAULT_FONT_FAMILY = parseFontShorthand(
  defaultTheme.font.body,
).fontFamily;

const ADYEN_WEB_VERSION = "6.36.0";

// `surface` holds the text colors for the payment-method panel, which is painted
// with `background.surface`. Text outside the panel stays on `theme`.
export function buildAdyenEmbeddedStyles(
  theme: DesignSystemTheme,
  surface: DesignSystemTheme = theme,
): string {
  const metrics = deriveInputMetrics({
    controlSize: theme.size.control,
    borderWidth: theme.size.fieldBorderWidth,
    fontBody: theme.font.body,
  });
  const { fontFamily: rawFontFamily } = parseFontShorthand(theme.font.body);
  const fontFamily = sanitizeCssValueOrDefault(
    rawFontFamily,
    DEFAULT_FONT_FAMILY,
  );

  const rawInputColor =
    extractColorFromShorthand(theme.border.field) ?? theme.color.secondary;
  const rawRingColor =
    extractColorFromShorthand(theme.outline.primary) ?? theme.color.primary;
  const inputColor = sanitizeCssValueOrDefault(
    rawInputColor,
    defaultTheme.color.secondary,
  );
  const ringColor = sanitizeCssValueOrDefault(
    rawRingColor,
    defaultTheme.color.primary,
  );

  // Adyen's `--adyen-sdk-spacer-*` scale is a set of multiples of a single 4px
  // base unit, and the multipliers below (0.5 … 16) are written against that
  // base. `space.xs` is the DS 4px grid unit and is the correct token to feed
  // it — `space.md` (12px) is a mid-scale *semantic* gap, and passing it here
  // inflates every derived Adyen measurement 3x (the payment-method radio, for
  // one, lands at 48px against a 20px DS radio).
  const spacing = sanitizeCssValueOrDefault(
    theme.space.xs,
    defaultTheme.space.xs,
  );
  const radius = sanitizeCssValueOrDefault(
    theme.borderRadius.control,
    defaultTheme.borderRadius.control,
  );
  const buttonBackground = sanitizeCssValueOrDefault(
    theme.background.buttonPrimary,
    defaultTheme.background.buttonPrimary,
  );
  // The Adyen pay button uses the CTA background (buttonPrimary), so its
  // text is the matching onButtonPrimary token.
  const buttonForeground = sanitizeCssValueOrDefault(
    theme.color.onButtonPrimary,
    defaultTheme.color.onButtonPrimary,
  );
  const colorBody = sanitizeCssValueOrDefault(
    theme.color.body,
    defaultTheme.color.body,
  );
  const colorSecondary = sanitizeCssValueOrDefault(
    theme.color.secondary,
    defaultTheme.color.secondary,
  );
  const colorError = sanitizeCssValueOrDefault(
    theme.color.error,
    defaultTheme.color.error,
  );
  const colorPrimary = sanitizeCssValueOrDefault(
    theme.color.primary,
    defaultTheme.color.primary,
  );
  const surfaceBody = sanitizeCssValueOrDefault(
    surface.color.body,
    defaultTheme.color.body,
  );
  const surfaceSecondary = sanitizeCssValueOrDefault(
    surface.color.secondary,
    defaultTheme.color.secondary,
  );
  const surfaceError = sanitizeCssValueOrDefault(
    surface.color.error,
    defaultTheme.color.error,
  );
  const surfacePrimary = sanitizeCssValueOrDefault(
    surface.color.primaryText,
    defaultTheme.color.primaryText,
  );
  const backgroundSurface = sanitizeCssValueOrDefault(
    theme.background.surface,
    defaultTheme.background.surface,
  );
  const backgroundDisabledField = sanitizeCssValueOrDefault(
    theme.background.disabledField,
    defaultTheme.background.disabledField,
  );
  const backgroundItemHighlighted = sanitizeCssValueOrDefault(
    theme.background.itemHighlighted,
    defaultTheme.background.itemHighlighted,
  );
  const borderWidth = sanitizeCssValueOrDefault(
    theme.size.fieldBorderWidth,
    defaultTheme.size.fieldBorderWidth,
  );
  // Adyen's payment-method rows are the counterpart of the DS option cards the
  // native options render as, which use the larger `md` radius — not the `sm`
  // field radius the rest of the Adyen scale is built from.
  const cardRadius = sanitizeCssValueOrDefault(
    theme.borderRadius.md,
    defaultTheme.borderRadius.md,
  );
  const rawFieldShadow = sanitizeCssValueOrDefault(theme.shadow.field, "none");
  const fieldShadowRule =
    rawFieldShadow === "none"
      ? ""
      : `
.foxy-adyen-embedded .adyen-checkout__input:not(:focus):not(.adyen-checkout__input--focus):not(.adyen-checkout__input--error) {
  box-shadow: ${rawFieldShadow};
}
`;
  const radioSize = sanitizeCssValueOrDefault(
    theme.size.radio,
    defaultTheme.size.radio,
  );
  const radioIndicatorSize = sanitizeCssValueOrDefault(
    theme.size.radioIndicator,
    defaultTheme.size.radioIndicator,
  );

  return `
.foxy-adyen-embedded {
  --foxy-adyen-input-height: ${metrics.heightPx}px;
  --foxy-adyen-input-padding-x: ${metrics.paddingX};
  --foxy-adyen-input-padding-y: ${metrics.paddingY};
  --foxy-adyen-label-input-gap: calc(var(--foxy-adyen-spacing) * 2);
  --foxy-adyen-input-text-size: ${metrics.fontSize};
  --foxy-adyen-spacing: ${spacing};
  --foxy-adyen-radius: ${radius};
  --foxy-adyen-button-background: ${buttonBackground};
  --foxy-adyen-button-background-hover: color-mix(in srgb, var(--foxy-adyen-button-background) 90%, transparent);
  --foxy-adyen-button-foreground: ${buttonForeground};
  --adyen-sdk-color-label-primary: ${surfaceBody};
  --adyen-sdk-color-label-secondary: ${surfaceSecondary};
  --adyen-sdk-color-label-tertiary: ${surfaceSecondary};
  --adyen-sdk-color-label-disabled: ${surfaceSecondary};
  --adyen-sdk-color-label-critical: ${surfaceError};
  --adyen-sdk-color-label-highlight: ${surfacePrimary};
  --adyen-sdk-color-label-on-color: var(--foxy-adyen-button-foreground);
  --adyen-sdk-color-background-primary: ${backgroundSurface};
  --adyen-sdk-color-background-primary-hover: ${backgroundItemHighlighted};
  /* Adyen paints the expanded/selected payment-method panel with the secondary
     background. disabledField makes the *selected* method read as disabled, so
     these track the normal surface and the DS list-hover fill instead. */
  --adyen-sdk-color-background-secondary: ${backgroundSurface};
  --adyen-sdk-color-background-secondary-hover: ${backgroundItemHighlighted};
  --adyen-sdk-color-background-secondary-active: ${backgroundItemHighlighted};
  --adyen-sdk-color-background-tertiary: ${backgroundDisabledField};
  --adyen-sdk-color-background-disabled: ${backgroundDisabledField};
  --adyen-sdk-color-background-critical-strong: ${colorError};
  --adyen-sdk-color-background-inverse-primary: ${colorBody};
  --adyen-sdk-color-background-inverse-primary-hover: ${colorSecondary};
  --adyen-sdk-color-background-always-dark: var(--foxy-adyen-button-background);
  --adyen-sdk-color-background-always-dark-active: var(--foxy-adyen-button-background);
  --adyen-sdk-color-outline-primary: ${inputColor};
  --adyen-sdk-color-outline-primary-hover: ${inputColor};
  --adyen-sdk-color-outline-primary-active: ${ringColor};
  --adyen-sdk-color-outline-secondary: ${inputColor};
  --adyen-sdk-color-outline-tertiary: ${colorSecondary};
  --adyen-sdk-color-outline-disabled: ${inputColor};
  --adyen-sdk-color-outline-critical: ${colorError};
  --adyen-sdk-color-separator-primary: ${inputColor};
  --adyen-sdk-text-caption-font-size: 0.75rem;
  --adyen-sdk-text-caption-line-height: 1.125rem;
  --adyen-sdk-text-body-font-size: var(--foxy-adyen-input-text-size);
  --adyen-sdk-text-body-line-height: 1.25rem;
  --adyen-sdk-text-body-font-weight: 400;
  --adyen-sdk-text-body-stronger-font-weight: 500;
  --adyen-sdk-text-subtitle-font-size: var(--foxy-adyen-input-text-size);
  --adyen-sdk-text-subtitle-font-weight: 500;
  --adyen-sdk-text-subtitle-stronger-font-weight: 600;
  --adyen-sdk-text-subtitle-line-height: 1.25rem;
  --adyen-sdk-text-title-font-size: var(--foxy-adyen-input-text-size);
  --adyen-sdk-text-title-font-weight: 600;
  --adyen-sdk-text-title-line-height: 1.25rem;
  --adyen-sdk-spacer-000: 0px;
  --adyen-sdk-spacer-010: calc(var(--foxy-adyen-spacing) * 0.5);
  --adyen-sdk-spacer-020: var(--foxy-adyen-label-input-gap);
  --adyen-sdk-spacer-030: calc(var(--foxy-adyen-spacing) * 1.5);
  --adyen-sdk-spacer-040: calc(var(--foxy-adyen-spacing) * 2);
  --adyen-sdk-spacer-050: calc(var(--foxy-adyen-spacing) * 2.5);
  --adyen-sdk-spacer-060: var(--foxy-adyen-input-padding-x);
  --adyen-sdk-spacer-070: calc(var(--foxy-adyen-spacing) * 4);
  --adyen-sdk-spacer-080: calc(var(--foxy-adyen-spacing) * 5);
  --adyen-sdk-spacer-090: calc(var(--foxy-adyen-spacing) * 6);
  --adyen-sdk-spacer-100: calc(var(--foxy-adyen-spacing) * 8);
  --adyen-sdk-spacer-110: var(--foxy-adyen-input-height);
  --adyen-sdk-spacer-120: calc(var(--foxy-adyen-spacing) * 12);
  --adyen-sdk-spacer-130: calc(var(--foxy-adyen-spacing) * 14);
  --adyen-sdk-spacer-140: calc(var(--foxy-adyen-spacing) * 16);
  --adyen-sdk-border-radius-xs: calc(var(--foxy-adyen-radius) * 0.25);
  --adyen-sdk-border-radius-s: calc(var(--foxy-adyen-radius) * 0.5);
  --adyen-sdk-border-radius-m: calc(var(--foxy-adyen-radius) * 1);
  --adyen-sdk-border-radius-l: calc(var(--foxy-adyen-radius) * 1.5);
  --adyen-sdk-border-radius-xl: calc(var(--foxy-adyen-radius) * 1.75);
  /* width-s is Adyen's resting element border and has to match the DS one so
     its rows and fields don't sit as hairlines next to 2px native ones;
     width-m and width-l are emphasis steps above it. */
  --adyen-sdk-border-width-s: ${borderWidth};
  --adyen-sdk-border-width-m: calc(${borderWidth} + 1px);
  --adyen-sdk-border-width-l: calc(${borderWidth} + 2px);
  --adyen-sdk-shadow-low: none;
  --adyen-sdk-focus-ring-color: ${ringColor};
  color: ${colorBody};
  display: grid;
  font-family: ${fontFamily};
  gap: calc(var(--foxy-adyen-spacing) * 2);
}

.foxy-adyen-embedded__message {
  color: ${colorSecondary};
  font-size: 0.875rem;
  margin: 0;
}

.foxy-adyen-embedded__message--error {
  color: ${colorError};
}

.foxy-adyen-embedded .adyen-checkout-brand-wrapper {
  order: 2;
}

.foxy-adyen-embedded .adyen-checkout__payment-methods-list {
  gap: calc(var(--foxy-adyen-spacing) * 2);
}

.foxy-adyen-embedded .adyen-checkout__payment-method {
  border-radius: ${cardRadius};
}

.foxy-adyen-embedded .adyen-checkout__payment-method__header {
  padding: 9px calc(var(--foxy-adyen-spacing) * 3);
}

.foxy-adyen-embedded .adyen-checkout__payment-method__header__details {
  font-family: ${fontFamily};
}

/* Sized and weighted off the DS radio tokens rather than left to Adyen's own
   spacer scale, so it matches the native radios it sits next to. */
.foxy-adyen-embedded .adyen-checkout__payment-method__radio {
  background: transparent !important;
  border: ${borderWidth} solid ${inputColor} !important;
  border-radius: 50% !important;
  box-sizing: border-box !important;
  width: ${radioSize} !important;
  height: ${radioSize} !important;
  flex: none !important;
  inset: auto !important;
  position: relative;
}

.foxy-adyen-embedded .adyen-checkout__payment-method__radio::after {
  content: none;
}

.foxy-adyen-embedded .adyen-checkout__payment-method__radio--selected {
  background: transparent !important;
  border: ${borderWidth} solid ${colorPrimary} !important;
}

.foxy-adyen-embedded .adyen-checkout__payment-method__radio--selected::after {
  content: "";
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: ${radioIndicatorSize};
  height: ${radioIndicatorSize};
  border-radius: 50%;
  background: ${colorPrimary};
}

${fieldShadowRule}
.foxy-adyen-embedded .adyen-checkout__dropdown__list {
  padding: calc(var(--foxy-adyen-spacing) * 1);
}

.foxy-adyen-embedded .adyen-checkout__dropdown__element {
  border: none;
  border-radius: var(--adyen-sdk-border-radius-s);
  padding: calc(var(--foxy-adyen-spacing) * 1.5) calc(var(--foxy-adyen-spacing) * 2);
}

.foxy-adyen-embedded .adyen-checkout__dropdown__element:hover {
  background: var(--adyen-sdk-color-background-secondary);
  border-radius: var(--adyen-sdk-border-radius-s);
}

.foxy-adyen-embedded .adyen-checkout__dropdown__element.adyen-checkout__dropdown__element--active {
  box-shadow: none;
  border-radius: var(--adyen-sdk-border-radius-s);
}
`;
}

// Adyen's card fields are cross-origin iframes ("secured fields") that the
// stylesheet above cannot reach — they take their text styling from this
// `styles` config instead. Without it the card number, expiry and CVC render in
// Adyen's default face and colour regardless of the theme. The Drop-in paints
// their box with the surface colour (never `background.field`), so the text
// colours come from the surface set, not the field set.
export function buildAdyenSecuredFieldStyles(
  theme: DesignSystemTheme,
  surface: DesignSystemTheme = theme,
): Record<string, Record<string, string>> {
  const metrics = deriveInputMetrics({
    controlSize: theme.size.control,
    borderWidth: theme.size.fieldBorderWidth,
    fontBody: theme.font.body,
  });
  const { fontFamily: rawFontFamily } = parseFontShorthand(theme.font.body);

  const base = {
    color: sanitizeCssValueOrDefault(
      surface.color.body,
      defaultTheme.color.body,
    ),
    fontFamily: sanitizeCssValueOrDefault(rawFontFamily, DEFAULT_FONT_FAMILY),
    fontSize: metrics.fontSize,
    fontSmoothing: "antialiased",
  };
  const secondary = sanitizeCssValueOrDefault(
    surface.color.secondary,
    defaultTheme.color.secondary,
  );
  const error = sanitizeCssValueOrDefault(
    surface.color.error,
    defaultTheme.color.error,
  );

  return {
    base,
    placeholder: { ...base, color: secondary },
    error: { ...base, color: error },
    validated: base,
  };
}

type AdyenStatus = "loading" | "ready" | "unavailable" | "error";

type AdyenComponent = {
  mount?: (element: HTMLElement) => unknown;
  unmount?: () => unknown;
  isAvailable?: () => Promise<unknown>;
  submit?: () => unknown;
  closeActivePaymentMethod?: () => void;
};

type AdyenCheckoutLike = {
  [key: string]: unknown;
};

type AdyenComponentConstructor = new (
  checkout: AdyenCheckoutLike,
  props?: Record<string, unknown>,
) => AdyenComponent;

type CheckoutClientLike = {
  adyenEmbedded?: AdyenCheckoutLike | null;
};

type PendingRequest = {
  resolve: (value: Record<string, unknown>) => void;
  reject: (reason: Error) => void;
};

/** The `actions` Adyen passes to `onSubmit` and `onAdditionalDetails`. */
type AdyenActions = {
  resolve?: (response: Record<string, unknown>) => void;
  reject?: () => void;
};

type AdyenEmbeddedOptionProps = {
  option: PaymentMethodSelectorOption;
  disabled?: boolean;
  onControllerReady?: (controller: PaymentController | null) => void;
  loadingMessage?: string;
  unavailableMessage?: string;
  loadErrorMessage?: string;
  submitErrorMessage?: string;
  onSelect?: () => void;
};

type AdyenWindow = Window & {
  AdyenWeb?: Record<string, unknown>;
};

function getAdyenAssetBaseUrl(environment: string): string {
  return `https://checkoutshopper-${environment}.cdn.adyen.com/checkoutshopper/sdk/${ADYEN_WEB_VERSION}`;
}

function getAdyenCssUrl(environment: string): string {
  const scripts = Array.from(document.scripts);
  const adyenScript = scripts.find((script) =>
    script.src.includes("/checkoutshopper/sdk/"),
  );

  if (adyenScript?.src) {
    return adyenScript.src.replace(/\/adyen\.js(?:\?.*)?$/, "/adyen.css");
  }

  return `${getAdyenAssetBaseUrl(environment)}/adyen.css`;
}

function ensureAdyenCss(environment: string): void {
  if (typeof document === "undefined") return;

  const href = getAdyenCssUrl(environment);
  const existing = document.head.querySelector(
    `link[data-foxy-adyen-css="true"][href="${href}"]`,
  );
  if (existing) return;

  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  link.dataset.foxyAdyenCss = "true";
  document.head.append(link);
}

function ensureAdyenEmbeddedStyles(
  theme: DesignSystemTheme,
  surface?: DesignSystemTheme,
): void {
  if (typeof document === "undefined") return;

  const css = buildAdyenEmbeddedStyles(theme, surface);
  let style = document.head.querySelector(
    'style[data-foxy-adyen-embedded-styles="true"]',
  ) as HTMLStyleElement | null;

  if (!style) {
    style = document.createElement("style");
    style.dataset.foxyAdyenEmbeddedStyles = "true";
    document.head.append(style);
  }

  if (style.textContent !== css) {
    style.textContent = css;
  }
}

function getAdyenWindow(): AdyenWindow | undefined {
  if (typeof window === "undefined") return undefined;
  return window as AdyenWindow;
}

function getAdyenComponentConstructor(
  checkout: AdyenCheckoutLike,
  componentName: string,
): AdyenComponentConstructor | undefined {
  const fromCheckout = checkout[componentName];
  if (typeof fromCheckout === "function") {
    return fromCheckout as AdyenComponentConstructor;
  }

  const fromNamespace = getAdyenWindow()?.AdyenWeb?.[componentName];
  if (typeof fromNamespace === "function") {
    return fromNamespace as AdyenComponentConstructor;
  }

  return undefined;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function toError(value: unknown, fallback: string): Error {
  if (value instanceof Error) return value;
  if (typeof value === "string" && value.trim()) return new Error(value);

  const record = asRecord(value);
  const message =
    typeof record?.message === "string" && record.message.trim()
      ? record.message
      : fallback;

  return new Error(message);
}

function settleRequest(
  request: PendingRequest | null,
  result: Record<string, unknown> | Error,
): void {
  if (!request) return;

  if (result instanceof Error) {
    request.reject(result);
    return;
  }

  request.resolve(result);
}

function cleanupAdyenComponent(
  component: AdyenComponent | null,
  container: HTMLElement | null | undefined,
): void {
  try {
    component?.unmount?.();
  } catch {
    container?.replaceChildren();
    return;
  }

  container?.replaceChildren();
}

export default function AdyenEmbeddedOption({
  option,
  disabled,
  onControllerReady,
  loadingMessage = "Loading payment details...",
  unavailableMessage = "This payment method is currently unavailable.",
  loadErrorMessage = "Unable to load this payment method. Choose a different payment method or try again.",
  submitErrorMessage = "Unable to submit this payment method. Try again.",
  onSelect,
}: AdyenEmbeddedOptionProps) {
  const { tokens, surfaceTokens } = useTheme() as {
    tokens: DesignSystemTheme;
    surfaceTokens?: DesignSystemTheme;
  };
  const [status, setStatus] = useState<AdyenStatus>("loading");
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const componentRef = useRef<AdyenComponent | null>(null);
  const readyPromiseRef = useRef<Promise<void> | null>(null);
  const statusRef = useRef<AdyenStatus>("loading");
  const errorRef = useRef<string | null>(null);
  const tokenizationRequestRef = useRef<PendingRequest | null>(null);
  /** A `handleAction()` waiting for the Drop-in's `onAdditionalDetails`. */
  const actionRequestRef = useRef<PendingRequest | null>(null);
  /**
   * The Drop-in waits on these until the store answers the submit (or the
   * continue). They answer it with the next 3DS action; a new submit rejects
   * them so the Drop-in is ready again.
   */
  const heldActionsRef = useRef<AdyenActions | null>(null);
  /** Set while held actions are rejected on purpose, so that is not shown as a failed payment. */
  const releasingRef = useRef(false);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    errorRef.current = error;
  }, [error]);

  // Kept as its own effect (not folded into the mount/unmount effect below):
  // `tokens` is a fresh object identity on every parent re-render (see
  // element.tsx's #buildThemeTokens()), so if this effect's dependency array
  // included `tokens`, the Drop-in mount effect would tear down and recreate
  // the Adyen SDK component on every theme-unrelated re-render too. This
  // effect only re-injects CSS text (idempotent, guarded by ensureAdyenEmbeddedStyles's
  // own textContent comparison) and never touches the mounted component.
  useEffect(() => {
    ensureAdyenEmbeddedStyles(tokens, surfaceTokens);
  }, [tokens, surfaceTokens]);

  // Same reasoning as `tokens` above, one level down: `option.adyenEmbedded` is
  // rebuilt from the API state on every options refresh (see element.tsx's
  // #createAdyenEmbeddedConfig), so its identity changes whenever *anything*
  // about the checkout changes — a billing address edit included. Keying the
  // mount effect on the config's values instead keeps the Drop-in, and whatever
  // the shopper has already typed into it, alive across those refreshes.
  const adyenConfigKey = option.adyenEmbedded
    ? JSON.stringify([
        option.adyenEmbedded.environment,
        option.adyenEmbedded.clientKey,
        option.adyenEmbedded.paymentMethodsResponse,
      ])
    : "";

  // Read during render rather than sampled inside the effect below. The gateway
  // config reaches this element through the API JSON before the Adyen SDK
  // instance finishes resolving, so the first mount can land while this is still
  // null — and an effect that only sampled it would latch the load error for the
  // rest of the session. As a dependency it re-runs the mount when the SDK
  // arrives instead. The SDK caches the instance per configuration, so this does
  // not reintroduce the identity churn `adyenConfigKey` exists to avoid.
  const checkout = (checkoutClient as CheckoutClientLike).adyenEmbedded ?? null;

  useEffect(() => {
    const adyenOption = option.adyenEmbedded;
    const container = containerRef.current;

    onControllerReady?.(null);
    tokenizationRequestRef.current = null;
    cleanupAdyenComponent(componentRef.current, container);
    componentRef.current = null;
    setStatus("loading");
    setError(null);

    if (!adyenOption || !container) return;

    const Component = checkout
      ? getAdyenComponentConstructor(checkout, "Dropin")
      : undefined;

    if (!checkout || !Component) {
      setStatus("error");
      setError(loadErrorMessage);
      return;
    }

    ensureAdyenCss(adyenOption.environment);
    ensureAdyenEmbeddedStyles(tokens, surfaceTokens);
    // Note: CSS re-injection on theme changes alone is handled by the
    // dedicated effect above; this call only guarantees the styles exist
    // before this effect proceeds to mount the Drop-in.

    let cancelled = false;
    let localComponent: AdyenComponent | null = null;

    if (cancelled) return;

    const component = new Component(checkout, {
      showRadioButton: true,
      showPayButton: false,
      paymentMethodsConfiguration: new Proxy({} as Record<string, unknown>, {
        // `styles` is only meaningful to the card-family components; the rest
        // ignore the key, so it's simpler to hand every component the same
        // config than to enumerate Adyen's component names here.
        get: () => ({
          showPayButton: false,
          styles: buildAdyenSecuredFieldStyles(tokens, surfaceTokens),
        }),
      }),
      disableFinalAnimation: true,
      readOnly: Boolean(disabled),
      onSelect: () => {
        onSelect?.();
      },
      // Nothing is paid here: the state data goes back from tokenize() to
      // the checkout, which submits it, and the store calls Adyen. The
      // Drop-in waits on `actions` until a 3DS step needs it.
      onSubmit: (state: unknown, _component: unknown, actions: unknown) => {
        heldActionsRef.current = asRecord(actions) as AdyenActions | null;
        const request = tokenizationRequestRef.current;
        tokenizationRequestRef.current = null;
        const stateData = asRecord(asRecord(state)?.data);
        settleRequest(
          request,
          stateData ? { stateData } : new Error(submitErrorMessage),
        );
      },
      // The Drop-in finished a 3DS step: its data goes to the store through
      // `continueCheckOut`'s `sdkResult`, never straight to Adyen from here.
      onAdditionalDetails: (
        state: unknown,
        _component: unknown,
        actions: unknown,
      ) => {
        heldActionsRef.current = asRecord(actions) as AdyenActions | null;
        const request = actionRequestRef.current;
        actionRequestRef.current = null;
        const details = asRecord(asRecord(state)?.data);
        settleRequest(request, details ?? new Error(submitErrorMessage));
      },
      onPaymentFailed: (result: unknown) => {
        if (releasingRef.current) return;
        const normalizedError = toError(result, submitErrorMessage);
        setError(normalizedError.message);
        settleRequest(tokenizationRequestRef.current, normalizedError);
        settleRequest(actionRequestRef.current, normalizedError);
        tokenizationRequestRef.current = null;
        actionRequestRef.current = null;
      },
      onError: (error: unknown) => {
        const normalizedError = toError(error, submitErrorMessage);
        setStatus("error");
        setError(normalizedError.message);
        settleRequest(tokenizationRequestRef.current, normalizedError);
        settleRequest(actionRequestRef.current, normalizedError);
        tokenizationRequestRef.current = null;
        actionRequestRef.current = null;
      },
    });

    localComponent = component;
    componentRef.current = component;

    const releaseHeldActions = (): void => {
      const actions = heldActionsRef.current;
      heldActionsRef.current = null;
      if (!actions?.reject) return;
      releasingRef.current = true;
      try {
        actions.reject();
      } catch {
        // The Drop-in may already have moved on.
      } finally {
        releasingRef.current = false;
      }
    };

    const controller: PaymentController = {
      tokenize: async () => {
        if (statusRef.current === "loading" && readyPromiseRef.current) {
          await readyPromiseRef.current;
        }

        if (statusRef.current === "unavailable") {
          throw new Error(unavailableMessage);
        }

        if (statusRef.current === "error") {
          throw new Error(errorRef.current ?? loadErrorMessage);
        }

        const mountedComponent = componentRef.current;
        if (!mountedComponent?.submit) {
          throw new Error(loadErrorMessage);
        }

        releaseHeldActions();

        return await new Promise((resolve, reject) => {
          tokenizationRequestRef.current = {
            resolve,
            reject,
          };

          try {
            mountedComponent.submit?.();
          } catch (error) {
            tokenizationRequestRef.current = null;
            reject(toError(error, submitErrorMessage));
          }
        });
      },
      handleAction: (params) =>
        new Promise((resolve, reject) => {
          const actions = heldActionsRef.current;
          const action = asRecord(params.action);
          if (!actions?.resolve || !action) {
            reject(new Error(submitErrorMessage));
            return;
          }

          heldActionsRef.current = null;
          actionRequestRef.current = { resolve, reject };
          const resultCode =
            typeof params.resultCode === "string"
              ? params.resultCode
              : "Pending";
          actions.resolve({ resultCode, action });
        }),
      deselect: () => {
        try {
          componentRef.current?.closeActivePaymentMethod?.();
        } catch {
          // Ignore — the Drop-in may not be mounted yet or may already be
          // in a clean state.
        }
      },
    };

    onControllerReady?.(controller);

    try {
      component.mount?.(container);
    } catch (error) {
      localComponent = null;
      componentRef.current = null;
      cleanupAdyenComponent(component, container);
      onControllerReady?.(null);
      setStatus("error");
      setError(toError(error, loadErrorMessage).message);
      return;
    }

    const readyPromise = Promise.resolve(component.isAvailable?.())
      .then(() => {
        if (cancelled) return;
        setStatus("ready");
        setError(null);
      })
      .catch(() => {
        if (cancelled) return;
        setStatus("unavailable");
        setError(unavailableMessage);
      })
      .finally(() => {
        if (readyPromiseRef.current === readyPromise) {
          readyPromiseRef.current = null;
        }
      });

    readyPromiseRef.current = readyPromise;

    return () => {
      cancelled = true;
      readyPromiseRef.current = null;
      settleRequest(
        tokenizationRequestRef.current,
        new Error(submitErrorMessage),
      );
      settleRequest(actionRequestRef.current, new Error(submitErrorMessage));
      tokenizationRequestRef.current = null;
      actionRequestRef.current = null;
      heldActionsRef.current = null;
      cleanupAdyenComponent(localComponent, container);
      onControllerReady?.(null);

      if (componentRef.current === localComponent) {
        componentRef.current = null;
      }
    };
  }, [
    adyenConfigKey,
    checkout,
    disabled,
    loadErrorMessage,
    onControllerReady,
    onSelect,
    option.id,
    submitErrorMessage,
    unavailableMessage,
  ]);

  if (!option.adyenEmbedded) {
    return null;
  }

  return (
    <div className="foxy-adyen-embedded">
      <div
        ref={containerRef}
        data-adyen-embedded-component="true"
        data-adyen-embedded-status={status}
        aria-disabled={disabled ? "true" : undefined}
      />
      {status === "loading" ? (
        <p className="foxy-adyen-embedded__message">{loadingMessage}</p>
      ) : null}
      {error ? (
        <p className="foxy-adyen-embedded__message foxy-adyen-embedded__message--error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
