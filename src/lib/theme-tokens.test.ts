import { describe, expect, it } from "vitest";
import { defaultTheme } from "@foxy.io/design-system/theme";
import {
  THEME_PROPERTY_TO_ATTRIBUTE,
  type ThemePropertyName,
} from "./theme-mixin";
import {
  THEME_PROPERTY_TOKEN_PATHS,
  buildSurfaceTokens,
  buildThemeTokens,
  type SurfaceThemePropertyName,
} from "./theme-tokens";

const PROPERTIES = (
  Object.keys(THEME_PROPERTY_TO_ATTRIBUTE) as ThemePropertyName[]
).filter((name) => !name.startsWith("themeSurface")) as Exclude<
  ThemePropertyName,
  SurfaceThemePropertyName
>[];

describe("buildThemeTokens", () => {
  it("maps every theme property", () => {
    expect(Object.keys(THEME_PROPERTY_TOKEN_PATHS).sort()).toEqual(
      [...PROPERTIES].sort(),
    );
  });

  it.each(PROPERTIES)("puts %s on its token", (property) => {
    const [group, key] = THEME_PROPERTY_TOKEN_PATHS[property];
    const tokens = buildThemeTokens((name) =>
      name === property ? "override" : undefined,
    ) as Record<string, Record<string, string>>;

    expect(tokens[group][key]).toBe("override");
    // The path has to exist in the design system, so a typo here fails.
    expect(
      (defaultTheme as Record<string, Record<string, string>>)[group][key],
    ).toBeDefined();
  });

  it.each(PROPERTIES)(
    "leaves every other token alone when only %s is set",
    (property) => {
      const [group, key] = THEME_PROPERTY_TOKEN_PATHS[property];
      const tokens = buildThemeTokens((name) =>
        name === property ? "override" : undefined,
      ) as Record<string, Record<string, string>>;
      const expected = structuredClone(defaultTheme) as Record<
        string,
        Record<string, string>
      >;
      expected[group][key] = "override";
      // These two also feed the fallbacks tested below.
      if (property === "themeColorPrimary")
        expected.color.primaryText = "override";
      if (property === "themeColorError")
        expected.background.errorSolid = "override";

      expect(tokens).toEqual(expected);
    },
  );

  it.each([
    ["themeTextTransformFieldLabel", "textTransform", "fieldLabel"],
    ["themeLetterSpacingFieldLabel", "letterSpacing", "fieldLabel"],
  ])("sets %s on %s.%s", (property, group, key) => {
    const tokens = buildThemeTokens((name) =>
      name === property ? "override" : undefined,
    ) as Record<string, Record<string, string>>;

    expect(
      THEME_PROPERTY_TOKEN_PATHS[property as (typeof PROPERTIES)[number]],
    ).toEqual([group, key]);
    expect(tokens[group][key]).toBe("override");
  });

  it("falls back to defaultTheme when nothing is set", () => {
    expect(buildThemeTokens(() => undefined)).toEqual(defaultTheme);
  });

  it("keeps a token group that no theme property maps to", () => {
    const tokens = buildThemeTokens(() => undefined);

    expect(tokens.easing).toEqual(defaultTheme.easing);
    expect(tokens.zIndex).toEqual(defaultTheme.zIndex);
  });
});

describe("buildSurfaceTokens", () => {
  it("returns tokens when no surface property is set", () => {
    const tokens = buildThemeTokens(() => undefined);
    expect(buildSurfaceTokens(tokens, () => undefined)).toBe(tokens);
  });

  it("lays themeSurfaceColorBody over color.body", () => {
    const tokens = buildThemeTokens((name) =>
      name === "themeColorBody" ? "#111111" : undefined,
    );
    const surface = buildSurfaceTokens(tokens, (name) =>
      name === "themeSurfaceColorBody" ? "#EEEEEE" : undefined,
    );

    expect(surface.color.body).toBe("#EEEEEE");
    expect(tokens.color.body).toBe("#111111");
    expect({ ...surface.color, body: tokens.color.body }).toEqual(tokens.color);
    expect({ ...surface, color: tokens.color }).toEqual(tokens);
  });

  it("lays themeSurfaceColorPrimaryText over color.primaryText", () => {
    const tokens = buildThemeTokens(() => undefined);
    const surface = buildSurfaceTokens(tokens, (name) =>
      name === "themeSurfaceColorPrimaryText" ? "#EEEEEE" : undefined,
    );

    expect(surface.color.primaryText).toBe("#EEEEEE");
    expect(surface.color.primary).toBe(tokens.color.primary);
    expect("themeSurfaceColorPrimary" in THEME_PROPERTY_TO_ATTRIBUTE).toBe(
      false,
    );
  });
});

describe("accent text and error fill properties", () => {
  it.each([
    [
      "themeColorPrimaryText",
      "color",
      "primaryText",
      "theme-color-primary-text",
    ],
    [
      "themeBackgroundErrorSolid",
      "background",
      "errorSolid",
      "theme-background-error-solid",
    ],
  ])("maps %s to %s.%s", (property, group, key, attribute) => {
    const tokens = buildThemeTokens((name) =>
      name === property ? "#123456" : undefined,
    ) as Record<string, Record<string, string>>;

    expect(tokens[group][key]).toBe("#123456");
    expect(THEME_PROPERTY_TO_ATTRIBUTE[property as ThemePropertyName]).toBe(
      attribute,
    );
  });
});

describe("accent and error fallbacks", () => {
  const build = (set: Record<string, string>) =>
    buildThemeTokens((name) => set[name]);

  it("themeColorPrimary sets color.primaryText when that is unset", () => {
    const tokens = build({ themeColorPrimary: "#112233" });
    expect(tokens.color.primary).toBe("#112233");
    expect(tokens.color.primaryText).toBe("#112233");
  });

  it("themeColorError sets background.errorSolid when that is unset", () => {
    const tokens = build({ themeColorError: "#445566" });
    expect(tokens.color.error).toBe("#445566");
    expect(tokens.background.errorSolid).toBe("#445566");
  });

  it("an explicit themeColorPrimaryText wins over the fallback", () => {
    const tokens = build({
      themeColorPrimary: "#112233",
      themeColorPrimaryText: "#AABBCC",
    });
    expect(tokens.color.primaryText).toBe("#AABBCC");
  });

  it("an explicit themeBackgroundErrorSolid wins over the fallback", () => {
    const tokens = build({
      themeColorError: "#445566",
      themeBackgroundErrorSolid: "#AABBCC",
    });
    expect(tokens.background.errorSolid).toBe("#AABBCC");
  });

  it("keeps the design system defaults when nothing is set", () => {
    const tokens = build({});
    expect(tokens.color.primaryText).toBe(defaultTheme.color.primaryText);
    expect(tokens.background.errorSolid).toBe(
      defaultTheme.background.errorSolid,
    );
  });
});
