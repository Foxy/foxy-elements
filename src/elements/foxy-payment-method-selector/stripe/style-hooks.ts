import { useTheme } from "styled-components";
import type { StripeElementsOptions } from "@stripe/stripe-js";
import {
  deriveInputMetrics,
  parseFontShorthand,
  remToPx,
  type DerivedInputMetrics,
} from "@/lib/theme-attribute-sync";
import type { DesignSystemTheme } from "@foxy.io/design-system/theme";

export type HostedFieldStyleAttributes = {
  inputHeight?: string;
  inputPadding?: string;
  inputPaddingX?: string;
  inputPaddingY?: string;
  inputBackground?: string;
  inputPlaceholderColor?: string;
  inputFont?: string;
  inputTextColor?: string;
  inputTextColorError?: string;
  inputTextSize?: string;
  inputLineHeight?: string;
};

type StripeAppearance = NonNullable<StripeElementsOptions["appearance"]>;
type StripeRules = NonNullable<StripeAppearance["rules"]>;
type StripeRuleInput = Record<string, Record<string, string>>;
type StripeFonts = NonNullable<StripeElementsOptions["fonts"]>;

const DEFAULT_STRIPE_APPEARANCE: StripeAppearance = {
  theme: "flat",
  inputs: "spaced",
  labels: "above",
};

export function sanitizeCssValue(value: string): string | undefined {
  const normalized = value.trim();
  if (!normalized) return undefined;
  // `;` and `{`/`}` let a value that is interpolated into raw CSS source text
  // (as opposed to a structured config object or a `var(--name, fallback)`
  // reference) break out of the declaration it was meant to fill and inject
  // new rules — e.g. `red}body{display:none` closes the current rule and
  // opens a new one, with no semicolon involved. No legitimate theme value
  // (colors, font shorthands, spacing/radius lengths) needs any of these
  // characters, so rejecting them outright is safe.
  //
  // `image-set(`/`-webkit-image-set(`/`image(`/`element(`/`src(` are all
  // <url>-equivalent or image-valued CSS functions that can reference an
  // external resource (a bare quoted URL, not necessarily wrapped in
  // `url(...)`) and are valid wherever `url(...)` is valid (e.g. a
  // `background:` sink) — so they must be blocked alongside `url(` for the
  // same reason. `src()` isn't supported in image contexts by any shipping
  // browser today, but per the CSS Values spec it's a defined `<url>`
  // equivalent, so it's blocked pre-emptively rather than waiting for that
  // to change. No legitimate theme value needs any of these.
  //
  // This is a blocklist, not an allowlist, and blocklists for CSS-function
  // syntax are inherently prone to missing the next url-equivalent the spec
  // adds. Do not treat this list as closed — if this sanitizer is going to
  // be relied on long-term, it should be replaced with an allowlist keyed to
  // expected value shape (color / length / a fixed set of known-safe
  // functions), not extended indefinitely one function name at a time.
  if (
    /(url\s*\(|@import|expression\s*\(|-webkit-image-set\s*\(|image-set\s*\(|image\s*\(|element\s*\(|src\s*\(|[;{}])/i.test(
      normalized,
    )
  )
    return undefined;
  return normalized;
}

// For call sites that interpolate a theme-derived value directly into raw CSS
// source text (e.g. a `<style>` tag's textContent), rather than into a
// structured config object whose fields are dropped individually when unset.
// A value that fails sanitization degrades to the given safe default instead
// of leaving a hole in the stylesheet or aborting the whole build.
export function sanitizeCssValueOrDefault(value: string, fallback: string): string {
  return sanitizeCssValue(value) ?? fallback;
}

function mergeStripeRules(
  ...ruleSets: Array<StripeRuleInput | undefined>
): StripeRules {
  const merged: StripeRuleInput = {};

  for (const ruleSet of ruleSets) {
    if (!ruleSet) continue;

    for (const [selector, declarations] of Object.entries(ruleSet)) {
      merged[selector] = {
        ...(merged[selector] ?? {}),
        ...declarations,
      };
    }
  }

  return merged as StripeRules;
}

// Stripe renders in a cross-origin iframe, so a font the host page has loaded
// is not available to it — the family name has to be paired with a stylesheet
// passed through `Elements`' `fonts` option. This is an allowlist rather than a
// generic name→URL builder because `theme-font-body` is customer-controllable
// and would otherwise be interpolated straight into a request URL.
//
// `foxy-tokenization-embed`'s `applyFont.ts` does the same job for the hosted
// fields against the full Google Fonts catalogue; if this list needs to grow
// much beyond the families the DS itself ships, share that one instead of
// extending this.
const STRIPE_WEBFONT_CSS_SRC_BY_FAMILY: Record<string, string> = {
  "albert sans":
    "https://fonts.googleapis.com/css2?family=Albert+Sans:wght@400;500;600;700&display=swap",
  inter:
    "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap",
};

function getPrimaryFontFamilyName(value: string | undefined): string | undefined {
  const first = value?.split(",")[0]?.trim().replace(/^['"]|['"]$/g, "");
  return first ? first.toLowerCase() : undefined;
}

function normalizeFontFamilyForStripe(
  value: string | undefined,
): string | undefined {
  if (!value) return undefined;

  const normalized = value.trim();
  if (!normalized) return undefined;

  // `@fontsource-variable/inter` registers the family as "Inter Variable"; the
  // hosted webfont is plain "Inter".
  if (/inter\s*variable/i.test(normalized)) {
    return "Inter, sans-serif";
  }

  return normalized;
}

export function extractColorFromShorthand(shorthand: string): string | undefined {
  const match = shorthand.match(/#[0-9a-fA-F]{3,8}$/);
  return match ? match[0] : undefined;
}

// `field` holds the text colors for text drawn inside field boxes. It falls
// back to `surface`, which falls back to `theme`.
export function buildHostedFieldStyleAttributes(
  theme: DesignSystemTheme,
  surface: DesignSystemTheme = theme,
  field: DesignSystemTheme = surface,
): HostedFieldStyleAttributes {
  const metrics = deriveInputMetrics({
    controlSize: theme.size.control,
    borderWidth: theme.size.fieldBorderWidth,
    fontBody: theme.font.body,
  });

  return {
    inputHeight: sanitizeCssValue(`${metrics.heightPx}px`),
    inputPadding: sanitizeCssValue(`${metrics.paddingY} ${metrics.paddingX}`),
    inputPaddingX: sanitizeCssValue(metrics.paddingX),
    inputPaddingY: sanitizeCssValue(metrics.paddingY),
    inputLineHeight: "1.25",
    inputBackground: sanitizeCssValue(theme.background.field),
    inputPlaceholderColor: sanitizeCssValue(field.color.secondary),
    inputFont: sanitizeCssValue(metrics.fontFamily),
    inputTextColor: sanitizeCssValue(field.color.body),
    inputTextColorError: sanitizeCssValue(field.color.error),
    inputTextSize: sanitizeCssValue(metrics.fontSize),
  };
}

const STRIPE_INPUT_LINE_HEIGHT = 1.25;

function deriveStripeInputPaddingY(
  theme: DesignSystemTheme,
  metrics: DerivedInputMetrics,
): string {
  const controlPx = Number.parseFloat(remToPx(theme.size.control));
  const borderPx = Number.parseFloat(remToPx(theme.size.fieldBorderWidth));
  const fontPx = Number.parseFloat(metrics.fontSize);

  if (![controlPx, borderPx, fontPx].every(Number.isFinite)) return "0px";

  const lineBoxPx = fontPx * STRIPE_INPUT_LINE_HEIGHT;
  const paddingPx = (controlPx - 2 * borderPx - lineBoxPx) / 2;

  return `${Math.max(Math.round(paddingPx), 0)}px`;
}

// The base unit Stripe and Adyen multiply throughout their UI (Adyen by up to
// 16), so it must move gently with density: a tenth of the control height.
// 40px gives the 4px grid unit; 32px gives 3.2px; 48px gives 4.8px.
export function deriveSpacingUnit(
  theme: DesignSystemTheme,
): string | undefined {
  const controlPx = Number.parseFloat(remToPx(theme.size.control));
  return Number.isFinite(controlPx)
    ? `${Number((controlPx / 10).toFixed(3))}px`
    : undefined;
}

// `font.label` is a CSS font shorthand; the weight is its first token. Anything
// unreadable falls back to the weight Stripe labels used before it was themed.
function parseLabelFontWeight(shorthand: string | undefined): string {
  const match = shorthand?.trim().match(/^(?:\S+\s+)*?(\d{3}|normal|bold)\s+[\d.]+(?:px|rem|em)/i);
  const weight = match?.[1].toLowerCase();
  if (weight === "normal") return "400";
  if (weight === "bold") return "700";
  return weight ?? "500";
}

export function buildStripeAppearanceFromTokens(
  theme: DesignSystemTheme,
  surface: DesignSystemTheme = theme,
  field: DesignSystemTheme = surface,
): StripeAppearance {
  const metrics = deriveInputMetrics({
    controlSize: theme.size.control,
    borderWidth: theme.size.fieldBorderWidth,
    fontBody: theme.font.body,
  });
  const { fontFamily: rawFontFamily } = parseFontShorthand(theme.font.body);
  const fontFamily = normalizeFontFamilyForStripe(sanitizeCssValue(rawFontFamily));

  const colorPrimary = sanitizeCssValue(theme.color.primary);
  const colorBackground = sanitizeCssValue(theme.background.surface);
  // Stripe's `.Input` is a form field, not a surface — it has to track
  // `background.field` so it matches the native inputs beside it. `.Block` and
  // the `colorBackground` variable stay on `background.surface`.
  const fieldBackgroundColor = sanitizeCssValue(theme.background.field);
  const colorText = sanitizeCssValue(theme.color.body);
  // `none` is Stripe's own default, so it is left out and the appearance of an
  // unthemed store does not change.
  const fieldShadow = sanitizeCssValue(theme.shadow.field);
  const colorDanger = sanitizeCssValue(theme.color.error);
  // The ring replaces boxShadow on :focus and --invalid, so it re-adds the
  // field shadow after itself.
  const keepFieldShadow =
    fieldShadow && fieldShadow !== "none" ? `, ${fieldShadow}` : "";
  const colorTextSecondary = sanitizeCssValue(theme.color.secondary);
  // Text typed into `.Input` sits on the field background, so it reads the
  // field set. Only emitted when it differs, so the default appearance is
  // unchanged.
  const inputTextColor = sanitizeCssValue(field.color.body);
  const inputPlaceholderColor = sanitizeCssValue(field.color.secondary);
  const inputErrorColor = sanitizeCssValue(field.color.error);
  // Tabs sit on `background.surface`, not in a field box.
  const tabTextColor = sanitizeCssValue(surface.color.body);
  const borderColor = sanitizeCssValue(
    extractColorFromShorthand(theme.border.field) ?? theme.color.secondary,
  );
  const cardBackgroundColor = colorBackground;
  const colorPrimaryForeground = sanitizeCssValue(theme.color.onPrimary);
  const focusColor = sanitizeCssValue(
    extractColorFromShorthand(theme.outline.primary) ?? theme.color.primary,
  );

  const fontSizeBase = metrics.fontSize;
  const labelFontSize = metrics.fontSize;
  // `spacingUnit` is the *base* unit Stripe multiplies throughout the Payment
  // Element. Feeding it `space.md` (a 12px mid-scale semantic gap) inflated
  // every derived measurement 3x — 290px-tall tabs, ~120px between field rows,
  // and a tab row wide enough to clip. It follows the control height instead.
  const spacingUnit = deriveSpacingUnit(theme) ?? "0.25rem";
  // The gap between fields in Stripe's grid is a layout gap, not a multiple of
  // the base unit, so it comes straight from the DS field-grid token.
  const gridSpacing = sanitizeCssValue(theme.space.md) ?? "0.75rem";
  const borderRadius = sanitizeCssValue(theme.borderRadius.control);
  const borderWidth = sanitizeCssValue(theme.size.fieldBorderWidth) ?? "0.125rem";
  // Stripe's rule set has no `height`, so the field is sized by padding.
  // Vertical padding is whatever is left over after the border box and the
  // text's own line box are subtracted from the DS control height, which lands
  // `.Input` on the same height as a native DS input.
  const inputPadding = `${deriveStripeInputPaddingY(theme, metrics)} ${metrics.paddingX}`;

  // Stripe draws labels inside its iframe, so Field.Label's styles do not reach
  // them. Text transform and letter spacing come from the same tokens Field.Label
  // reads; the weight comes from font.label.
  const labelWeight = parseLabelFontWeight(theme.font.label);
  const labelTextTransform = sanitizeCssValue(theme.textTransform.fieldLabel);
  const labelLetterSpacing = sanitizeCssValue(theme.letterSpacing.fieldLabel);
  const labelRule = (extra: Record<string, string> = {}) => ({
    ...(fontFamily ? { fontFamily } : {}),
    fontSize: labelFontSize,
    fontWeight: labelWeight,
    ...(labelTextTransform ? { textTransform: labelTextTransform } : {}),
    ...(labelLetterSpacing ? { letterSpacing: labelLetterSpacing } : {}),
    ...extra,
  });

  const variables: NonNullable<StripeAppearance["variables"]> = {
    ...(colorPrimary ? { colorPrimary } : {}),
    ...(colorBackground ? { colorBackground } : {}),
    ...(colorText ? { colorText } : {}),
    ...(colorDanger ? { colorDanger } : {}),
    ...(colorPrimaryForeground
      ? { tabIconSelectedColor: colorPrimaryForeground, buttonColorText: colorPrimaryForeground }
      : {}),
    ...(colorTextSecondary
      ? {
          colorTextSecondary,
          colorTextPlaceholder: colorTextSecondary,
          tabIconColor: colorTextSecondary,
          tabIconMoreColor: colorTextSecondary,
          iconColor: colorTextSecondary,
        }
      : {}),
    ...(colorText
      ? {
          tabIconHoverColor: colorText,
          tabIconMoreHoverColor: colorText,
          iconHoverColor: colorText,
          iconMenuColor: colorText,
          iconMenuHoverColor: colorText,
          iconMenuOpenColor: colorText,
        }
      : {}),
    ...(fontFamily ? { fontFamily } : {}),
    fontSizeBase,
    fontWeightNormal: "400",
    fontWeightMedium: "500",
    spacingUnit,
    gridColumnSpacing: gridSpacing,
    gridRowSpacing: gridSpacing,
    ...(borderRadius ? { borderRadius } : {}),
    ...(colorPrimary ? { buttonColorBackground: colorPrimary } : {}),
    ...(focusColor ? { focusBoxShadow: `0 0 0 2px ${focusColor}` } : {}),
  };

  const rules = mergeStripeRules(
    {
      ".Input": {
        padding: inputPadding,
        ...(fontFamily ? { fontFamily } : {}),
        fontSize: fontSizeBase,
        lineHeight: "1.25",
        ...(borderRadius ? { borderRadius } : {}),
        ...(fieldShadow && fieldShadow !== "none" ? { boxShadow: fieldShadow } : {}),
      },
      ".Block": { boxShadow: "none" },
      ".Label": labelRule({ marginBottom: "0.5rem" }),
      ".Label--focused": labelRule(),
      ".Label--empty": labelRule(),
      ".Label--invalid": labelRule(),
      ".Label--floating": labelRule(),
      ".Label--resting": labelRule(),
      ".TabLabel": { fontSize: labelFontSize },
      ".TabLabel--selected": { fontSize: labelFontSize },
      ".TabLabel--selected:hover": { fontSize: labelFontSize },
    },
    borderColor
      ? {
          ".Tab": { border: `${borderWidth} solid ${borderColor}` },
          ".Input": { border: `${borderWidth} solid ${borderColor}` },
          ".Tab--selected": { border: `${borderWidth} solid ${borderColor}` },
          ".CheckboxInput": { border: `${borderWidth} solid ${borderColor}` },
        }
      : undefined,
    cardBackgroundColor
      ? {
          ".Block": { backgroundColor: cardBackgroundColor },
          ".Tab": { backgroundColor: cardBackgroundColor },
        }
      : undefined,
    fieldBackgroundColor
      ? { ".Input": { backgroundColor: fieldBackgroundColor } }
      : undefined,
    borderColor
      ? {
          ".Block": { border: `1px solid ${borderColor}` },
          ".BlockDivider": { backgroundColor: borderColor },
        }
      : undefined,
    borderRadius ? { ".Block": { borderRadius } } : undefined,
    colorPrimary
      ? {
          ".Tab--selected": { backgroundColor: colorPrimary },
          ".Tab--selected:hover": { backgroundColor: colorPrimary },
        }
      : undefined,
    colorText
      ? {
          ".Link": { color: colorText },
          ".SecondaryLink": { color: colorText },
          ".TermsLink": { color: colorText },
          ".Action": { color: colorText },
          ".Tab": { color: colorText },
          ".TabLabel": { color: colorText },
          ".Tab--selected": { color: colorText },
          ".Tab--selected:hover": { color: colorText },
          ".TabLabel--selected": { color: colorText },
          ".TabIcon": { color: colorText, fill: colorText },
          ".TabIcon--selected": { color: colorText, fill: colorText },
          ".Button": { color: colorText },
          ".MenuIcon": { fill: colorText },
          ".MenuIcon--open": { fill: colorText },
        }
      : undefined,
    colorPrimaryForeground
      ? {
          ".Tab--selected": { color: colorPrimaryForeground },
          ".Tab--selected:hover": { color: colorPrimaryForeground },
          ".TabLabel--selected": { color: colorPrimaryForeground },
          ".TabLabel--selected:hover": { color: colorPrimaryForeground },
          ".TabIcon--selected": { color: colorPrimaryForeground, fill: colorPrimaryForeground },
        }
      : undefined,
    inputTextColor && inputTextColor !== colorText
      ? { ".Input": { color: inputTextColor } }
      : undefined,
    inputPlaceholderColor && inputPlaceholderColor !== colorTextSecondary
      ? { ".Input::placeholder": { color: inputPlaceholderColor } }
      : undefined,
    inputErrorColor && inputErrorColor !== colorDanger
      ? { ".Input--invalid": { color: inputErrorColor } }
      : undefined,
    // Tabs are painted with `background.surface`, so their text and icons read
    // the surface set. The selected tab sits on the primary fill and keeps its
    // own foreground below.
    tabTextColor && tabTextColor !== colorText
      ? {
          ".Tab": { color: tabTextColor },
          ".TabLabel": { color: tabTextColor },
          ".TabIcon": { color: tabTextColor, fill: tabTextColor },
        }
      : undefined,
    focusColor
      ? {
          ".Input:focus": {
            boxShadow: `0 0 0 2px ${focusColor}${keepFieldShadow}`,
          },
          ".Tab--selected": { boxShadow: `0 0 0 2px ${focusColor}` },
        }
      : undefined,
    colorDanger
      ? {
          ".Input--invalid": {
            boxShadow: `0 0 0 2px ${colorDanger}${keepFieldShadow}`,
          },
          ".Error": { color: colorDanger },
        }
      : undefined,
  );

  return { ...DEFAULT_STRIPE_APPEARANCE, variables, rules };
}

function getStripeFonts(
  appearanceFontFamily: string | undefined,
  configuredFonts: StripeFonts | undefined,
): StripeFonts | undefined {
  if (configuredFonts && configuredFonts.length) return configuredFonts;

  const family = getPrimaryFontFamilyName(appearanceFontFamily);
  const cssSrc = family ? STRIPE_WEBFONT_CSS_SRC_BY_FAMILY[family] : undefined;

  return cssSrc ? [{ cssSrc }] : undefined;
}

export function getStripeFontsForAppearance(
  appearance: StripeElementsOptions["appearance"] | undefined,
  configuredFonts?: StripeFonts,
): StripeFonts | undefined {
  const appearanceFontFamily =
    appearance?.variables && "fontFamily" in appearance.variables
      ? String(appearance.variables.fontFamily)
      : undefined;
  return getStripeFonts(appearanceFontFamily, configuredFonts);
}

export function mergeStripeAppearance(
  baseAppearance: StripeAppearance,
  configuredAppearance: StripeElementsOptions["appearance"] | undefined,
): StripeAppearance {
  if (!configuredAppearance) {
    return baseAppearance;
  }

  return {
    ...baseAppearance,
    ...configuredAppearance,
    variables: {
      ...(baseAppearance.variables ?? {}),
      ...(configuredAppearance.variables ?? {}),
    },
    rules: {
      ...(baseAppearance.rules ?? {}),
      ...(configuredAppearance.rules ?? {}),
    },
  };
}

export function resolveDesignTokens(theme: DesignSystemTheme) {
  return {
    primary: sanitizeCssValue(theme.color.primary),
    background: sanitizeCssValue(theme.background.field),
    foreground: sanitizeCssValue(theme.color.body),
    destructive: sanitizeCssValue(theme.color.error),
    mutedForeground: sanitizeCssValue(theme.color.secondary),
    border: sanitizeCssValue(extractColorFromShorthand(theme.border.field) ?? theme.color.secondary),
    radius: sanitizeCssValue(theme.borderRadius.control),
  };
}

type ThemeWithSurface = {
  tokens: DesignSystemTheme;
  surfaceTokens?: DesignSystemTheme;
  fieldTokens?: DesignSystemTheme;
};

export function useHostedFieldStyleAttributes(): HostedFieldStyleAttributes {
  const { tokens, surfaceTokens, fieldTokens } = useTheme() as ThemeWithSurface;
  return buildHostedFieldStyleAttributes(tokens, surfaceTokens, fieldTokens);
}

export function useResolvedHostedFieldStyleAttributes(): {
  ready: boolean;
  styleAttributes: HostedFieldStyleAttributes;
} {
  const { tokens, surfaceTokens, fieldTokens } = useTheme() as ThemeWithSurface;
  return {
    ready: true,
    styleAttributes: buildHostedFieldStyleAttributes(tokens, surfaceTokens, fieldTokens),
  };
}

export function useStripeTokenAppearance(enabled: boolean) {
  const { tokens, surfaceTokens, fieldTokens } = useTheme() as ThemeWithSurface;

  const appearance = enabled
    ? buildStripeAppearanceFromTokens(tokens, surfaceTokens, fieldTokens)
    : DEFAULT_STRIPE_APPEARANCE;
  const appearanceSignature = JSON.stringify(appearance);

  return { appearance, appearanceSignature };
}
