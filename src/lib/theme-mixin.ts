type ThemeDefinition = {
  property: `theme${string}`;
  attribute: `theme-${string}`;
  cssVariable: `--${string}`;
};

const THEME_DEFINITIONS = [
  {
    property: "themeBackgroundSurface",
    attribute: "theme-background-surface",
    cssVariable: "--background-surface",
  },
  {
    property: "themeBackgroundField",
    attribute: "theme-background-field",
    cssVariable: "--background-field",
  },
  {
    property: "themeColorBody",
    attribute: "theme-color-body",
    cssVariable: "--color-body",
  },
  {
    property: "themeColorPrimary",
    attribute: "theme-color-primary",
    cssVariable: "--color-primary",
  },
  {
    property: "themeColorPrimaryText",
    attribute: "theme-color-primary-text",
    cssVariable: "--color-primary-text",
  },
  {
    property: "themeBackgroundButtonPrimary",
    attribute: "theme-background-button-primary",
    cssVariable: "--background-button-primary",
  },
  {
    property: "themeColorOnPrimary",
    attribute: "theme-color-on-primary",
    cssVariable: "--color-on-primary",
  },
  {
    property: "themeBackgroundButtonOutline",
    attribute: "theme-background-button-outline",
    cssVariable: "--background-button-outline",
  },
  {
    property: "themeBackgroundButtonOutlineHover",
    attribute: "theme-background-button-outline-hover",
    cssVariable: "--background-button-outline-hover",
  },
  {
    property: "themeBackgroundButtonOutlineActive",
    attribute: "theme-background-button-outline-active",
    cssVariable: "--background-button-outline-active",
  },
  {
    property: "themeColorOnButtonOutline",
    attribute: "theme-color-on-button-outline",
    cssVariable: "--color-on-button-outline",
  },
  {
    property: "themeBackgroundDisabledField",
    attribute: "theme-background-disabled-field",
    cssVariable: "--background-disabled-field",
  },
  {
    property: "themeColorSecondary",
    attribute: "theme-color-secondary",
    cssVariable: "--color-secondary",
  },
  {
    property: "themeBorderDefault",
    attribute: "theme-border-default",
    cssVariable: "--border-default",
  },
  {
    property: "themeColorFaint",
    attribute: "theme-color-faint",
    cssVariable: "--color-faint",
  },
  {
    property: "themeBackgroundPage",
    attribute: "theme-background-page",
    cssVariable: "--background-page",
  },
  {
    property: "themeColorError",
    attribute: "theme-color-error",
    cssVariable: "--color-error",
  },
  {
    property: "themeBackgroundError",
    attribute: "theme-background-error",
    cssVariable: "--background-error",
  },
  {
    property: "themeBackgroundErrorSolid",
    attribute: "theme-background-error-solid",
    cssVariable: "--background-error-solid",
  },
  {
    property: "themeBackgroundPopup",
    attribute: "theme-background-popup",
    cssVariable: "--background-popup",
  },
  {
    property: "themeBorderField",
    attribute: "theme-border-field",
    cssVariable: "--border-field",
  },
  {
    property: "themeBorderFieldHover",
    attribute: "theme-border-field-hover",
    cssVariable: "--border-field-hover",
  },
  {
    property: "themeBorderFieldFocus",
    attribute: "theme-border-field-focus",
    cssVariable: "--border-field-focus",
  },
  {
    property: "themeBorderFieldInvalid",
    attribute: "theme-border-field-invalid",
    cssVariable: "--border-field-invalid",
  },
  {
    property: "themeBorderButtonOutline",
    attribute: "theme-border-button-outline",
    cssVariable: "--border-button-outline",
  },
  {
    property: "themeBorderButtonOutlineHover",
    attribute: "theme-border-button-outline-hover",
    cssVariable: "--border-button-outline-hover",
  },
  {
    property: "themeOutlinePrimary",
    attribute: "theme-outline-primary",
    cssVariable: "--outline-primary",
  },
  {
    property: "themeFontBody",
    attribute: "theme-font-body",
    cssVariable: "--font-body",
  },
  {
    property: "themeBorderRadiusSm",
    attribute: "theme-border-radius-sm",
    cssVariable: "--border-radius-sm",
  },
  {
    property: "themeBorderRadiusXs",
    attribute: "theme-border-radius-xs",
    cssVariable: "--border-radius-xs",
  },
  {
    property: "themeBorderRadiusMd",
    attribute: "theme-border-radius-md",
    cssVariable: "--border-radius-md",
  },
  {
    property: "themeBorderRadiusPill",
    attribute: "theme-border-radius-pill",
    cssVariable: "--border-radius-pill",
  },
  {
    property: "themeSpace2xs",
    attribute: "theme-space-2xs",
    cssVariable: "--space-2xs",
  },
  {
    property: "themeSpaceXs",
    attribute: "theme-space-xs",
    cssVariable: "--space-xs",
  },
  {
    property: "themeSpaceSm",
    attribute: "theme-space-sm",
    cssVariable: "--space-sm",
  },
  {
    property: "themeSpaceMd",
    attribute: "theme-space-md",
    cssVariable: "--space-md",
  },
  {
    property: "themeSpaceLg",
    attribute: "theme-space-lg",
    cssVariable: "--space-lg",
  },
  {
    property: "themeSpaceXl",
    attribute: "theme-space-xl",
    cssVariable: "--space-xl",
  },
  {
    property: "themeSpace2xl",
    attribute: "theme-space-2xl",
    cssVariable: "--space-2xl",
  },
  {
    property: "themeSizeControlSm",
    attribute: "theme-size-control-sm",
    cssVariable: "--size-control-sm",
  },
  {
    property: "themeSizeControl",
    attribute: "theme-size-control",
    cssVariable: "--size-control",
  },
  {
    property: "themeSizeControlLg",
    attribute: "theme-size-control-lg",
    cssVariable: "--size-control-lg",
  },
  {
    property: "themeSizeBorderWidth",
    attribute: "theme-size-border-width",
    cssVariable: "--size-border-width",
  },
  {
    property: "themeSizeFieldBorderWidth",
    attribute: "theme-size-field-border-width",
    cssVariable: "--size-field-border-width",
  },
  {
    property: "themeSizeButtonBorderWidth",
    attribute: "theme-size-button-border-width",
    cssVariable: "--size-button-border-width",
  },
  {
    property: "themeBorderRadiusControl",
    attribute: "theme-border-radius-control",
    cssVariable: "--border-radius-control",
  },
  {
    property: "themeBorderRadiusButton",
    attribute: "theme-border-radius-button",
    cssVariable: "--border-radius-button",
  },
  {
    property: "themeShadowSurface",
    attribute: "theme-shadow-surface",
    cssVariable: "--shadow-surface",
  },
  {
    property: "themeShadowPopup",
    attribute: "theme-shadow-popup",
    cssVariable: "--shadow-popup",
  },
  {
    property: "themeShadowField",
    attribute: "theme-shadow-field",
    cssVariable: "--shadow-field",
  },
  {
    property: "themeShadowButton",
    attribute: "theme-shadow-button",
    cssVariable: "--shadow-button",
  },
  {
    property: "themeTextTransformButton",
    attribute: "theme-text-transform-button",
    cssVariable: "--text-transform-button",
  },
  {
    property: "themeLetterSpacingButton",
    attribute: "theme-letter-spacing-button",
    cssVariable: "--letter-spacing-button",
  },
  {
    property: "themeTextTransformFieldLabel",
    attribute: "theme-text-transform-field-label",
    cssVariable: "--text-transform-field-label",
  },
  {
    property: "themeLetterSpacingFieldLabel",
    attribute: "theme-letter-spacing-field-label",
    cssVariable: "--letter-spacing-field-label",
  },
  {
    property: "themeFontLabel",
    attribute: "theme-font-label",
    cssVariable: "--font-label",
  },
  {
    property: "themeFontCaption",
    attribute: "theme-font-caption",
    cssVariable: "--font-caption",
  },
  {
    property: "themeFontH3",
    attribute: "theme-font-h3",
    cssVariable: "--font-h3",
  },
  {
    property: "themeFontButtonSm",
    attribute: "theme-font-button-sm",
    cssVariable: "--font-button-sm",
  },
  {
    property: "themeFontButtonMd",
    attribute: "theme-font-button-md",
    cssVariable: "--font-button-md",
  },
  {
    property: "themeFontButtonLg",
    attribute: "theme-font-button-lg",
    cssVariable: "--font-button-lg",
  },
  {
    property: "themeSurfaceColorBody",
    attribute: "theme-surface-color-body",
    cssVariable: "--surface-color-body",
  },
  {
    property: "themeSurfaceColorSecondary",
    attribute: "theme-surface-color-secondary",
    cssVariable: "--surface-color-secondary",
  },
  {
    property: "themeSurfaceColorFaint",
    attribute: "theme-surface-color-faint",
    cssVariable: "--surface-color-faint",
  },
  {
    property: "themeSurfaceColorPrimaryText",
    attribute: "theme-surface-color-primary-text",
    cssVariable: "--surface-color-primary-text",
  },
  {
    property: "themeSurfaceColorError",
    attribute: "theme-surface-color-error",
    cssVariable: "--surface-color-error",
  },
  {
    property: "themeFieldColorBody",
    attribute: "theme-field-color-body",
    cssVariable: "--field-color-body",
  },
  {
    property: "themeFieldColorSecondary",
    attribute: "theme-field-color-secondary",
    cssVariable: "--field-color-secondary",
  },
  {
    property: "themeFieldColorFaint",
    attribute: "theme-field-color-faint",
    cssVariable: "--field-color-faint",
  },
  {
    property: "themeFieldColorPrimaryText",
    attribute: "theme-field-color-primary-text",
    cssVariable: "--field-color-primary-text",
  },
  {
    property: "themeFieldColorError",
    attribute: "theme-field-color-error",
    cssVariable: "--field-color-error",
  },
] as const satisfies readonly ThemeDefinition[];

export type CanonicalThemeDefinition = (typeof THEME_DEFINITIONS)[number];
export type ThemePropertyName = CanonicalThemeDefinition["property"];
export type ThemeAttributeName = CanonicalThemeDefinition["attribute"];
export type ThemeCssVar = CanonicalThemeDefinition["cssVariable"];
export type ThemePropertyValues = Partial<Record<ThemePropertyName, string>>;

type ThemeLookupOptions = {
  includeCssVarDefaults?: boolean;
};

export type ThemeMixinMethods = {
  getThemeProperty(
    name: ThemePropertyName,
    options?: ThemeLookupOptions,
  ): string | undefined;
  setThemeProperty(name: ThemePropertyName, value: string | undefined): void;
  getThemeCssVarMap(
    definitions?: readonly CanonicalThemeDefinition[],
    options?: ThemeLookupOptions,
  ): Partial<Record<ThemeCssVar, string>>;
  syncThemeCssVarsToStyle(
    definitions?: readonly CanonicalThemeDefinition[],
  ): void;
};

export const THEME_ATTRIBUTE_NAMES = THEME_DEFINITIONS.map(
  ({ attribute }) => attribute,
) as ThemeAttributeName[];

export const THEME_PROPERTY_TO_ATTRIBUTE = Object.fromEntries(
  THEME_DEFINITIONS.map(({ property, attribute }) => [property, attribute]),
) as Record<ThemePropertyName, ThemeAttributeName>;

export const THEME_ATTRIBUTE_TO_CSS_VAR = Object.fromEntries(
  THEME_DEFINITIONS.map(({ attribute, cssVariable }) => [
    attribute,
    cssVariable,
  ]),
) as Record<ThemeAttributeName, ThemeCssVar>;

export const THEME_DEFINITION_BY_PROPERTY = Object.fromEntries(
  THEME_DEFINITIONS.map((definition) => [definition.property, definition]),
) as Record<ThemePropertyName, CanonicalThemeDefinition>;

export const THEME_DEFINITION_BY_ATTRIBUTE = Object.fromEntries(
  THEME_DEFINITIONS.map((definition) => [definition.attribute, definition]),
) as Record<ThemeAttributeName, CanonicalThemeDefinition>;

export type ThemeElement = HTMLElement &
  ThemePropertyValues &
  ThemeMixinMethods;

export type ThemeElementConstructor = abstract new (
  ...args: any[]
) => ThemeElement;

export type ThemeElementClass = ThemeElementConstructor & {
  readonly themeDefinitions: readonly CanonicalThemeDefinition[];
  readonly themeAttributeNames: readonly ThemeAttributeName[];
};

type ThemeInlineStyleSnapshot = {
  priority: string;
  value: string;
};

const THEME_INLINE_STYLE_SNAPSHOTS = Symbol("themeInlineStyleSnapshots");

function normalizeThemeValue(
  value: string | null | undefined,
): string | undefined {
  return value?.trim() || undefined;
}

function readThemeCssVarDefault(
  element: HTMLElement,
  cssVariable: ThemeCssVar,
): string | undefined {
  const inlineValue = normalizeThemeValue(
    element.style.getPropertyValue(cssVariable),
  );
  if (inlineValue) return inlineValue;

  if (typeof getComputedStyle === "function") {
    const computedValue = normalizeThemeValue(
      getComputedStyle(element).getPropertyValue(cssVariable),
    );
    if (computedValue) return computedValue;
  }

  if (typeof document === "undefined") return undefined;
  const root = document.documentElement;
  if (!root) return undefined;

  const rootInlineValue = normalizeThemeValue(
    root.style.getPropertyValue(cssVariable),
  );
  if (rootInlineValue) return rootInlineValue;

  if (typeof getComputedStyle === "function") {
    return normalizeThemeValue(
      getComputedStyle(root).getPropertyValue(cssVariable),
    );
  }

  return undefined;
}

export function getThemeDefinitionsByAttributeNames(
  attributeNames: readonly ThemeAttributeName[],
): CanonicalThemeDefinition[] {
  return attributeNames.map((attributeName) => {
    return THEME_DEFINITION_BY_ATTRIBUTE[attributeName];
  });
}

export function ThemeMixin(Base: typeof HTMLElement): ThemeElementClass {
  abstract class ThemeElement extends Base {
    static get themeDefinitions(): readonly CanonicalThemeDefinition[] {
      return THEME_DEFINITIONS;
    }

    static get themeAttributeNames(): readonly ThemeAttributeName[] {
      return THEME_ATTRIBUTE_NAMES;
    }

    getThemeProperty(
      name: ThemePropertyName,
      options: ThemeLookupOptions = {},
    ): string | undefined {
      const attributeValue = normalizeThemeValue(
        this.getAttribute(THEME_PROPERTY_TO_ATTRIBUTE[name]),
      );
      if (attributeValue) return attributeValue;
      if (options.includeCssVarDefaults === false) return undefined;

      return readThemeCssVarDefault(
        this,
        THEME_DEFINITION_BY_PROPERTY[name].cssVariable,
      );
    }

    setThemeProperty(name: ThemePropertyName, value: string | undefined): void {
      const normalized = normalizeThemeValue(value);
      const attributeName = THEME_PROPERTY_TO_ATTRIBUTE[name];

      if (normalized === undefined) {
        this.removeAttribute(attributeName);
        return;
      }

      if (this.getAttribute(attributeName) !== normalized) {
        this.setAttribute(attributeName, normalized);
      }
    }

    getThemeCssVarMap(
      definitions: readonly CanonicalThemeDefinition[] = THEME_DEFINITIONS,
      options: ThemeLookupOptions = {},
    ): Partial<Record<ThemeCssVar, string>> {
      const style: Partial<Record<ThemeCssVar, string>> = {};

      for (const definition of definitions) {
        const value = this.getThemeProperty(definition.property, options);
        if (!value) continue;
        style[definition.cssVariable] = value;
      }

      return style;
    }

    syncThemeCssVarsToStyle(
      definitions: readonly CanonicalThemeDefinition[] = THEME_DEFINITIONS,
    ): void {
      const themeCssVarMap = this.getThemeCssVarMap(definitions, {
        includeCssVarDefaults: false,
      });
      const styleSnapshots = ((
        this as ThemeElement & {
          [THEME_INLINE_STYLE_SNAPSHOTS]?: Map<
            ThemeCssVar,
            ThemeInlineStyleSnapshot
          >;
        }
      )[THEME_INLINE_STYLE_SNAPSHOTS] ??= new Map());

      for (const definition of definitions) {
        const tokenValue = themeCssVarMap[definition.cssVariable]?.trim();

        if (tokenValue) {
          if (!styleSnapshots.has(definition.cssVariable)) {
            styleSnapshots.set(definition.cssVariable, {
              priority: this.style.getPropertyPriority(definition.cssVariable),
              value: this.style.getPropertyValue(definition.cssVariable),
            });
          }

          this.style.setProperty(definition.cssVariable, tokenValue);
          continue;
        }

        const snapshot = styleSnapshots.get(definition.cssVariable);
        if (!snapshot) continue;

        if (snapshot.value) {
          this.style.setProperty(
            definition.cssVariable,
            snapshot.value,
            snapshot.priority,
          );
        } else {
          this.style.removeProperty(definition.cssVariable);
        }

        styleSnapshots.delete(definition.cssVariable);
      }
    }
  }

  for (const definition of THEME_DEFINITIONS) {
    Object.defineProperty(ThemeElement.prototype, definition.property, {
      configurable: true,
      enumerable: true,
      get(this: ThemeElement) {
        return this.getThemeProperty(definition.property);
      },
      set(this: ThemeElement, value: string | undefined) {
        this.setThemeProperty(definition.property, value);
      },
    });
  }

  return ThemeElement as ThemeElementClass;
}
