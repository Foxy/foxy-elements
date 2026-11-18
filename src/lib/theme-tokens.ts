import { defaultTheme } from "@foxy.io/design-system/theme";
import type { ThemePropertyName } from "./theme-mixin";

export type FieldThemePropertyName = Extract<
  ThemePropertyName,
  `themeField${string}`
>;

export type SurfaceThemePropertyName = Extract<
  ThemePropertyName,
  `themeSurface${string}`
>;

type TokenPath = readonly [group: keyof typeof defaultTheme, key: string];

/**
 * Where each theme property lands in the design system's token tree. Names
 * mirror the token path: `themeBorderRadiusSm` is `borderRadius.sm`.
 */
export const THEME_PROPERTY_TOKEN_PATHS: Record<
  Exclude<ThemePropertyName, SurfaceThemePropertyName | FieldThemePropertyName>,
  TokenPath
> = {
  themeBackgroundSurface: ["background", "surface"],
  themeBackgroundField: ["background", "field"],
  themeColorBody: ["color", "body"],
  themeColorPrimary: ["color", "primary"],
  themeColorPrimaryText: ["color", "primaryText"],
  themeBackgroundButtonPrimary: ["background", "buttonPrimary"],
  themeColorOnPrimary: ["color", "onPrimary"],
  themeBackgroundButtonOutline: ["background", "buttonOutline"],
  themeBackgroundButtonOutlineHover: ["background", "buttonOutlineHover"],
  themeBackgroundButtonOutlineActive: ["background", "buttonOutlineActive"],
  themeColorOnButtonOutline: ["color", "onButtonOutline"],
  themeBackgroundDisabledField: ["background", "disabledField"],
  themeColorSecondary: ["color", "secondary"],
  themeBorderDefault: ["border", "default"],
  themeColorFaint: ["color", "faint"],
  themeBackgroundPage: ["background", "page"],
  themeColorError: ["color", "error"],
  themeBackgroundError: ["background", "error"],
  themeBackgroundErrorSolid: ["background", "errorSolid"],
  themeBackgroundPopup: ["background", "popup"],
  themeBorderField: ["border", "field"],
  themeBorderFieldHover: ["border", "fieldHover"],
  themeBorderFieldFocus: ["border", "fieldFocus"],
  themeBorderFieldInvalid: ["border", "fieldInvalid"],
  themeOutlinePrimary: ["outline", "primary"],
  themeFontBody: ["font", "body"],
  themeBorderRadiusSm: ["borderRadius", "sm"],
  themeBorderRadiusXs: ["borderRadius", "xs"],
  themeBorderRadiusMd: ["borderRadius", "md"],
  themeBorderRadiusPill: ["borderRadius", "pill"],
  themeSpace2xs: ["space", "2xs"],
  themeSpaceXs: ["space", "xs"],
  themeSpaceSm: ["space", "sm"],
  themeSpaceMd: ["space", "md"],
  themeSpaceLg: ["space", "lg"],
  themeSpaceXl: ["space", "xl"],
  themeSpace2xl: ["space", "2xl"],
  themeSizeControlSm: ["size", "controlSm"],
  themeSizeControl: ["size", "control"],
  themeSizeControlLg: ["size", "controlLg"],
  themeSizeBorderWidth: ["size", "borderWidth"],
  themeSizeFieldBorderWidth: ["size", "fieldBorderWidth"],
  themeSizeButtonBorderWidth: ["size", "buttonBorderWidth"],
  themeBorderButtonOutline: ["border", "buttonOutline"],
  themeBorderButtonOutlineHover: ["border", "buttonOutlineHover"],
  themeBorderRadiusControl: ["borderRadius", "control"],
  themeBorderRadiusButton: ["borderRadius", "button"],
  themeShadowSurface: ["shadow", "surface"],
  themeShadowPopup: ["shadow", "popup"],
  themeShadowField: ["shadow", "field"],
  themeShadowButton: ["shadow", "button"],
  themeTextTransformButton: ["textTransform", "button"],
  themeLetterSpacingButton: ["letterSpacing", "button"],
  themeTextTransformFieldLabel: ["textTransform", "fieldLabel"],
  themeLetterSpacingFieldLabel: ["letterSpacing", "fieldLabel"],
  themeFontLabel: ["font", "label"],
  themeFontCaption: ["font", "caption"],
  themeFontH3: ["font", "h3"],
  themeFontButtonSm: ["font", "buttonSm"],
  themeFontButtonMd: ["font", "buttonMd"],
  themeFontButtonLg: ["font", "buttonLg"],
};

const POPUP_FOLLOWS: readonly [ThemePropertyName, string, string][] = [
  ["themeBorderDefault", "border", "popup"],
  ["themeBorderRadiusMd", "borderRadius", "popup"],
  ["themeBorderRadiusSm", "borderRadius", "popupSm"],
  ["themeBorderRadiusXs", "borderRadius", "popupXs"],
];

/**
 * The tokens handed to the design system's `ThemeProvider`: `defaultTheme`
 * with every theme property the host set laid over its token. Starting from
 * `defaultTheme` means a token group the design system adds later is never
 * dropped.
 */
export function buildThemeTokens(
  read: (property: ThemePropertyName) => string | undefined,
): typeof defaultTheme {
  const tokens: Record<string, Record<string, unknown>> = {};
  for (const [group, value] of Object.entries(defaultTheme)) {
    tokens[group] = { ...(value as object) };
  }

  for (const [property, [group, key]] of Object.entries(
    THEME_PROPERTY_TOKEN_PATHS,
  )) {
    const value = read(property as ThemePropertyName);
    if (value !== undefined) tokens[group][key] = value;
  }

  // A host that sets only the accent or error color expects its text (links)
  // and its solid fill to follow.
  const primary = read("themeColorPrimary");
  if (primary !== undefined && read("themeColorPrimaryText") === undefined) {
    tokens.color.primaryText = primary;
  }
  const error = read("themeColorError");
  if (error !== undefined && read("themeBackgroundErrorSolid") === undefined) {
    tokens.background.errorSolid = error;
  }

  // Popups read their own border and radius tokens, which have no theme
  // property; they follow the shared ones the host set, as before the split.
  for (const [property, group, key] of POPUP_FOLLOWS) {
    const value = read(property);
    if (value !== undefined) tokens[group][key] = value;
  }

  // Outline button text sits on the page, so it reads like the body text.
  if (read("themeColorOnButtonOutline") === undefined) {
    tokens.color.onButtonOutline = tokens.color.body;
  }

  // Fields and buttons draw their borders like the host's shared ones until
  // the host sets them: button width follows field width, which follows the
  // shared width; outline buttons follow the field borders.
  if (read("themeSizeFieldBorderWidth") === undefined) {
    tokens.size.fieldBorderWidth = tokens.size.borderWidth;
  }
  if (read("themeSizeButtonBorderWidth") === undefined) {
    tokens.size.buttonBorderWidth = tokens.size.fieldBorderWidth;
  }
  // A host border width must not change when a field is hovered, focused or
  // invalid, so the state borders keep their color but take the field's width.
  const width = String(tokens.border.field).split(" ")[0];
  // Only a leading length can be reused; "none" or "solid 2px red" can't.
  if (
    read("themeBorderField") !== undefined &&
    /^\d*\.?\d+[a-z]*$/.test(width)
  ) {
    for (const [property, key] of [
      ["themeBorderFieldHover", "fieldHover"],
      ["themeBorderFieldFocus", "fieldFocus"],
      ["themeBorderFieldInvalid", "fieldInvalid"],
    ] as const) {
      if (read(property) !== undefined) continue;
      const [, ...rest] = defaultTheme.border[key].split(" ");
      tokens.border[key] = [width, ...rest].join(" ");
    }
  }
  if (read("themeBorderButtonOutline") === undefined) {
    tokens.border.buttonOutline = tokens.border.field;
  }
  if (read("themeBorderButtonOutlineHover") === undefined) {
    tokens.border.buttonOutlineHover = tokens.border.fieldHover;
  }

  return tokens as unknown as typeof defaultTheme;
}

/** Outline button text follows the set's own body color unless the host set it. */
function followBody(
  color: Record<string, unknown>,
  read: (property: ThemePropertyName) => string | undefined,
) {
  if (read("themeColorOnButtonOutline") === undefined) {
    color.onButtonOutline = color.body;
  }
  return color;
}

/** The `color.*` key each surface text property lays over. */
const SURFACE_PROPERTY_COLOR_KEYS: Record<
  SurfaceThemePropertyName,
  keyof typeof defaultTheme.color
> = {
  themeSurfaceColorBody: "body",
  themeSurfaceColorSecondary: "secondary",
  themeSurfaceColorFaint: "faint",
  themeSurfaceColorPrimaryText: "primaryText",
  themeSurfaceColorError: "error",
};

/**
 * `tokens` with each surface text property the host set laid over its
 * `color.*` key. Text on surface, popup and field backgrounds reads these.
 */
export function buildSurfaceTokens(
  tokens: typeof defaultTheme,
  read: (property: ThemePropertyName) => string | undefined,
): typeof defaultTheme {
  let color: Record<string, unknown> | undefined;
  for (const [property, key] of Object.entries(SURFACE_PROPERTY_COLOR_KEYS)) {
    const value = read(property as ThemePropertyName);
    if (value !== undefined) (color ??= { ...tokens.color })[key] = value;
  }
  return color
    ? ({ ...tokens, color: followBody(color, read) } as typeof defaultTheme)
    : tokens;
}

/** The `color.*` key each field text property lays over. */
const FIELD_PROPERTY_COLOR_KEYS: Record<
  FieldThemePropertyName,
  keyof typeof defaultTheme.color
> = {
  themeFieldColorBody: "body",
  themeFieldColorSecondary: "secondary",
  themeFieldColorFaint: "faint",
  themeFieldColorPrimaryText: "primaryText",
  themeFieldColorError: "error",
};

/**
 * `surfaceTokens` with each field text property the host set laid over its
 * `color.*` key. Text inside field boxes (typed value, placeholder, in-box
 * error) reads these. Returns `surfaceTokens` itself when none is set.
 */
export function buildFieldTokens(
  surfaceTokens: typeof defaultTheme,
  read: (property: ThemePropertyName) => string | undefined,
): typeof defaultTheme {
  let color: Record<string, unknown> | undefined;
  for (const [property, key] of Object.entries(FIELD_PROPERTY_COLOR_KEYS)) {
    const value = read(property as ThemePropertyName);
    if (value !== undefined)
      (color ??= { ...surfaceTokens.color })[key] = value;
  }
  return color
    ? ({
        ...surfaceTokens,
        color: followBody(color, read),
      } as typeof defaultTheme)
    : surfaceTokens;
}
