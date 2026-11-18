import { describe, expect, it } from "vitest";
import { defaultTheme } from "@foxy.io/design-system/theme";
import {
  THEME_PROPERTY_TO_ATTRIBUTE,
  type ThemePropertyName,
} from "./theme-mixin";
import {
  THEME_PROPERTY_TOKEN_PATHS,
  buildFieldTokens,
  buildSurfaceTokens,
  buildThemeTokens,
  type FieldThemePropertyName,
  type SurfaceThemePropertyName,
} from "./theme-tokens";

const PROPERTIES = (
  Object.keys(THEME_PROPERTY_TO_ATTRIBUTE) as ThemePropertyName[]
).filter(
  (name) => !name.startsWith("themeSurface") && !name.startsWith("themeField"),
) as Exclude<
  ThemePropertyName,
  SurfaceThemePropertyName | FieldThemePropertyName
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
      if (property === "themeColorBody")
        expected.color.onButtonOutline = "override";
      // Field and button borders follow the shared width and field border.
      if (property === "themeSizeBorderWidth") {
        expected.size.fieldBorderWidth = "override";
        expected.size.buttonBorderWidth = "override";
      }
      if (property === "themeSizeFieldBorderWidth")
        expected.size.buttonBorderWidth = "override";
      if (property === "themeBorderField")
        expected.border.buttonOutline = "override";
      if (property === "themeBorderFieldHover")
        expected.border.buttonOutlineHover = "override";
      // Popups follow the shared border and radius steps.
      if (property === "themeBorderDefault") expected.border.popup = "override";
      if (property === "themeBorderRadiusMd")
        expected.borderRadius.popup = "override";
      if (property === "themeBorderRadiusSm")
        expected.borderRadius.popupSm = "override";
      if (property === "themeBorderRadiusXs")
        expected.borderRadius.popupXs = "override";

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

  it.each([
    ["themeBorderDefault", "border", "popup"],
    ["themeBorderRadiusMd", "borderRadius", "popup"],
    ["themeBorderRadiusSm", "borderRadius", "popupSm"],
    ["themeBorderRadiusXs", "borderRadius", "popupXs"],
  ])("copies %s to the popup token %s.%s", (property, group, key) => {
    const tokens = buildThemeTokens((name) =>
      name === property ? "override" : undefined,
    ) as Record<string, Record<string, string>>;

    expect(tokens[group][key]).toBe("override");
  });

  it("keeps the design system's popup tokens when nothing is set", () => {
    const { border, borderRadius } = buildThemeTokens(() => undefined);

    expect(border.popup).toBe(defaultTheme.border.popup);
    expect(borderRadius.popup).toBe(defaultTheme.borderRadius.popup);
    expect(borderRadius.popupSm).toBe(defaultTheme.borderRadius.popupSm);
    expect(borderRadius.popupXs).toBe(defaultTheme.borderRadius.popupXs);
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
    expect({
      ...surface.color,
      body: tokens.color.body,
      onButtonOutline: tokens.color.onButtonOutline,
    }).toEqual(tokens.color);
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

describe("buildFieldTokens", () => {
  it("returns the surface tokens when no field property is set", () => {
    const surface = buildThemeTokens(() => undefined);
    expect(buildFieldTokens(surface, () => undefined)).toBe(surface);
  });

  it("lays each field property over its color key on the surface set", () => {
    const tokens = buildThemeTokens(() => undefined);
    const surface = buildSurfaceTokens(tokens, (name) =>
      name === "themeSurfaceColorBody" ? "#EEEEEE" : undefined,
    );
    const values = {
      themeFieldColorBody: "#010101",
      themeFieldColorSecondary: "#020202",
      themeFieldColorFaint: "#030303",
      themeFieldColorPrimaryText: "#040404",
      themeFieldColorError: "#050505",
    } as Record<string, string>;
    const field = buildFieldTokens(surface, (name) => values[name]);

    expect(field.color.body).toBe("#010101");
    expect(field.color.secondary).toBe("#020202");
    expect(field.color.faint).toBe("#030303");
    expect(field.color.primaryText).toBe("#040404");
    expect(field.color.error).toBe("#050505");
    expect(surface.color.body).toBe("#EEEEEE");
    expect(field.color.primary).toBe(surface.color.primary);
  });

  it("keeps the surface value for a field property that is unset", () => {
    const tokens = buildThemeTokens(() => undefined);
    const surface = buildSurfaceTokens(tokens, (name) =>
      name === "themeSurfaceColorSecondary" ? "#DDDDDD" : undefined,
    );
    const field = buildFieldTokens(surface, (name) =>
      name === "themeFieldColorBody" ? "#010101" : undefined,
    );

    expect(field.color.body).toBe("#010101");
    expect(field.color.secondary).toBe("#DDDDDD");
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

describe("outline button tokens", () => {
  it.each([
    ["themeBackgroundButtonOutline", "background", "buttonOutline"],
    ["themeBackgroundButtonOutlineHover", "background", "buttonOutlineHover"],
    ["themeBackgroundButtonOutlineActive", "background", "buttonOutlineActive"],
    ["themeColorOnButtonOutline", "color", "onButtonOutline"],
  ])("maps %s to %s.%s", (property, group, key) => {
    expect(
      THEME_PROPERTY_TOKEN_PATHS[property as (typeof PROPERTIES)[number]],
    ).toEqual([group, key]);
  });

  it("follows each set's own color.body when themeColorOnButtonOutline is unset", () => {
    const set: Record<string, string> = {
      themeColorBody: "#111111",
      themeSurfaceColorBody: "#222222",
      themeFieldColorBody: "#333333",
    };
    const read = (name: ThemePropertyName) => set[name];
    const tokens = buildThemeTokens(read);
    const surface = buildSurfaceTokens(tokens, read);
    const field = buildFieldTokens(surface, read);

    expect(tokens.color.onButtonOutline).toBe("#111111");
    expect(surface.color.onButtonOutline).toBe("#222222");
    expect(field.color.onButtonOutline).toBe("#333333");
  });

  it("keeps the same objects when nothing in a set changes", () => {
    const read = (name: ThemePropertyName) =>
      name === "themeColorBody" ? "#111111" : undefined;
    const tokens = buildThemeTokens(read);

    expect(buildSurfaceTokens(tokens, read)).toBe(tokens);
    expect(buildFieldTokens(tokens, read)).toBe(tokens);
  });

  it("uses themeColorOnButtonOutline in every set when it is set", () => {
    const set: Record<string, string> = {
      themeColorBody: "#111111",
      themeSurfaceColorBody: "#222222",
      themeFieldColorBody: "#333333",
      themeColorOnButtonOutline: "#FF0000",
    };
    const read = (name: ThemePropertyName) => set[name];
    const tokens = buildThemeTokens(read);
    const surface = buildSurfaceTokens(tokens, read);
    const field = buildFieldTokens(surface, read);

    expect(tokens.color.onButtonOutline).toBe("#FF0000");
    expect(surface.color.onButtonOutline).toBe("#FF0000");
    expect(field.color.onButtonOutline).toBe("#FF0000");
  });
});

describe("border width and outline border tokens", () => {
  it.each([
    ["themeSizeFieldBorderWidth", "size", "fieldBorderWidth"],
    ["themeSizeButtonBorderWidth", "size", "buttonBorderWidth"],
    ["themeBorderButtonOutline", "border", "buttonOutline"],
    ["themeBorderButtonOutlineHover", "border", "buttonOutlineHover"],
    ["themeBorderFieldHover", "border", "fieldHover"],
    ["themeBorderFieldFocus", "border", "fieldFocus"],
    ["themeBorderFieldInvalid", "border", "fieldInvalid"],
  ])("maps %s to %s.%s", (property, group, key) => {
    expect(
      THEME_PROPERTY_TOKEN_PATHS[property as (typeof PROPERTIES)[number]],
    ).toEqual([group, key]);
    expect(
      (THEME_PROPERTY_TO_ATTRIBUTE as Record<string, string>)[property],
    ).toBe(property.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`));
  });

  const sets = (set: Record<string, string>) => {
    const read = (name: ThemePropertyName) => set[name];
    const tokens = buildThemeTokens(read);
    const surface = buildSurfaceTokens(tokens, read);
    const field = buildFieldTokens(surface, read);
    return [tokens, surface, field];
  };

  it("fills field and button width from themeSizeBorderWidth in every set", () => {
    const set = {
      themeSizeBorderWidth: "0.125rem",
      themeSurfaceColorBody: "#222222",
      themeFieldColorBody: "#333333",
    };
    for (const t of sets(set)) {
      expect(t.size.fieldBorderWidth).toBe("0.125rem");
      expect(t.size.buttonBorderWidth).toBe("0.125rem");
    }
  });

  it("fills button width from themeSizeFieldBorderWidth", () => {
    const [t] = sets({
      themeSizeBorderWidth: "0.125rem",
      themeSizeFieldBorderWidth: "0rem",
    });
    expect(t.size.fieldBorderWidth).toBe("0rem");
    expect(t.size.buttonBorderWidth).toBe("0rem");
  });

  it("fills outline borders from the field borders in every set", () => {
    const set = {
      themeBorderField: "0.125rem solid #123456",
      themeSurfaceColorBody: "#222222",
      themeFieldColorBody: "#333333",
    };
    for (const t of sets(set)) {
      expect(t.border.buttonOutline).toBe("0.125rem solid #123456");
      expect(t.border.buttonOutlineHover).toBe(t.border.fieldHover);
    }
  });

  it("lets explicitly set properties win", () => {
    const [t] = sets({
      themeSizeBorderWidth: "0.125rem",
      themeSizeFieldBorderWidth: "0.25rem",
      themeSizeButtonBorderWidth: "0.5rem",
      themeBorderField: "a",
      themeBorderButtonOutline: "b",
      themeBorderButtonOutlineHover: "c",
    });
    expect(t.size.fieldBorderWidth).toBe("0.25rem");
    expect(t.size.buttonBorderWidth).toBe("0.5rem");
    expect(t.border.buttonOutline).toBe("b");
    expect(t.border.buttonOutlineHover).toBe("c");
  });

  it("gives the design system defaults for empty input", () => {
    const [t] = sets({});
    expect(t.size.fieldBorderWidth).toBe("0.0625rem");
    expect(t.size.buttonBorderWidth).toBe("0.0625rem");
    expect(t.border.buttonOutline).toBe(defaultTheme.border.field);
    expect(t.border.buttonOutlineHover).toBe(defaultTheme.border.fieldHover);
  });
});

describe("field state borders", () => {
  it("keeps the default state colors at the width of themeBorderField", () => {
    const t = buildThemeTokens((name) =>
      name === "themeBorderField" ? "0.125rem solid #2B4C7E" : undefined,
    );
    expect(t.border.fieldHover).toBe("0.125rem solid #737373");
    expect(t.border.fieldFocus).toBe("0.125rem solid #1A1A1A");
    expect(t.border.fieldInvalid).toBe("0.125rem solid #C1272D");
    expect(t.border.buttonOutlineHover).toBe(t.border.fieldHover);
  });

  it.each(["none", "solid 2px #2B4C7E", "var(--my-border)"])(
    "keeps the default state borders when themeBorderField %s starts with no width",
    (value) => {
      const t = buildThemeTokens((name) =>
        name === "themeBorderField" ? value : undefined,
      );
      expect(t.border.fieldHover).toBe(defaultTheme.border.fieldHover);
      expect(t.border.fieldFocus).toBe(defaultTheme.border.fieldFocus);
      expect(t.border.fieldInvalid).toBe(defaultTheme.border.fieldInvalid);
    },
  );

  it("lets each state property win over the width fallback", () => {
    const set: Record<string, string> = {
      themeBorderField: "0.125rem solid #2B4C7E",
      themeBorderFieldHover: "0.25rem solid #111111",
      themeBorderFieldFocus: "0.25rem solid #222222",
      themeBorderFieldInvalid: "0.25rem solid #333333",
    };
    const t = buildThemeTokens((name) => set[name]);
    expect(t.border.fieldHover).toBe("0.25rem solid #111111");
    expect(t.border.fieldFocus).toBe("0.25rem solid #222222");
    expect(t.border.fieldInvalid).toBe("0.25rem solid #333333");
    expect(t.border.buttonOutlineHover).toBe("0.25rem solid #111111");
  });

  it("gives the design system defaults for empty input", () => {
    const t = buildThemeTokens(() => undefined);
    expect(t.border.fieldHover).toBe(defaultTheme.border.fieldHover);
    expect(t.border.fieldFocus).toBe(defaultTheme.border.fieldFocus);
    expect(t.border.fieldInvalid).toBe(defaultTheme.border.fieldInvalid);
  });
});

describe("field and button shadows", () => {
  it.each([
    ["themeShadowField", "field", "theme-shadow-field"],
    ["themeShadowButton", "button", "theme-shadow-button"],
  ] as const)("maps %s to shadow.%s", (property, key, attribute) => {
    const tokens = buildThemeTokens((name) =>
      name === property ? "1px 1px 0px 0px #000000" : undefined,
    );

    expect(THEME_PROPERTY_TO_ATTRIBUTE[property]).toBe(attribute);
    expect(THEME_PROPERTY_TOKEN_PATHS[property]).toEqual(["shadow", key]);
    expect(tokens.shadow[key]).toBe("1px 1px 0px 0px #000000");
  });

  it("leaves both shadows at none when unset", () => {
    const tokens = buildThemeTokens(() => undefined);

    expect(tokens.shadow.field).toBe("none");
    expect(tokens.shadow.button).toBe("none");
  });
});

describe("space steps and control heights", () => {
  const CASES = [
    ["themeSpace2xs", "theme-space-2xs", "space", "2xs"],
    ["themeSpaceXs", "theme-space-xs", "space", "xs"],
    ["themeSpaceSm", "theme-space-sm", "space", "sm"],
    ["themeSpaceMd", "theme-space-md", "space", "md"],
    ["themeSpaceLg", "theme-space-lg", "space", "lg"],
    ["themeSpaceXl", "theme-space-xl", "space", "xl"],
    ["themeSpace2xl", "theme-space-2xl", "space", "2xl"],
    ["themeSizeControlSm", "theme-size-control-sm", "size", "controlSm"],
    ["themeSizeControl", "theme-size-control", "size", "control"],
    ["themeSizeControlLg", "theme-size-control-lg", "size", "controlLg"],
  ] as const;

  it.each(CASES)(
    "%s is %s and sets %s.%s",
    (property, attribute, group, key) => {
      expect(
        (THEME_PROPERTY_TO_ATTRIBUTE as Record<string, string>)[property],
      ).toBe(attribute);
      expect(
        (THEME_PROPERTY_TOKEN_PATHS as Record<string, readonly string[]>)[
          property
        ],
      ).toEqual([group, key]);

      const tokens = buildThemeTokens((name) =>
        name === property ? "9rem" : undefined,
      ) as Record<string, Record<string, string>>;
      expect(tokens[group][key]).toBe("9rem");
    },
  );

  it("keeps the design system values when none is set", () => {
    const tokens = buildThemeTokens(() => undefined);
    expect(tokens.space).toEqual(defaultTheme.space);
    expect(tokens.size).toEqual(defaultTheme.size);
  });
});
