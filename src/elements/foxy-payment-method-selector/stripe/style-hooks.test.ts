import { describe, expect, it } from "vitest";
import {
  defaultTheme,
  type DesignSystemTheme,
} from "@foxy.io/design-system/theme";

import {
  buildHostedFieldStyleAttributes,
  buildStripeAppearanceFromTokens,
  sanitizeCssValue,
  getStripeFontsForAppearance,
} from "./style-hooks";
import { remToPx } from "@/lib/theme-attribute-sync";

function rules(theme: DesignSystemTheme = defaultTheme) {
  return buildStripeAppearanceFromTokens(theme).rules as Record<
    string,
    Record<string, string>
  >;
}

function variables(theme: DesignSystemTheme = defaultTheme) {
  return buildStripeAppearanceFromTokens(theme).variables as Record<
    string,
    string
  >;
}

describe("buildStripeAppearanceFromTokens", () => {
  // Regression test: `spacingUnit` is the base unit Stripe multiplies through
  // the whole Payment Element. It used to be fed `space.md` (a 12px semantic
  // gap), which inflated every derived measurement 3x — 290px-tall tabs, a tab
  // row wide enough to clip, and ~120px between field rows. It now follows the
  // control height (a tenth of it) so density moves it gently.
  it("derives Stripe's base spacing unit from the control height", () => {
    const themeWith = (control: string, xs: string = defaultTheme.space.xs) =>
      ({
        ...defaultTheme,
        size: { ...defaultTheme.size, control },
        space: { ...defaultTheme.space, xs },
      }) as DesignSystemTheme;

    expect(variables().spacingUnit).toBe("4px");
    expect(variables(themeWith("2rem")).spacingUnit).toBe("3.2px");
    expect(variables(themeWith("3rem")).spacingUnit).toBe("4.8px");
    expect(variables(themeWith("2.5rem", "1rem")).spacingUnit).toBe("4px");
    expect(variables().spacingUnit).not.toBe(defaultTheme.space.md);
  });

  it("sets the field grid gap from space.md", () => {
    expect(variables().gridRowSpacing).toBe(defaultTheme.space.md);
    expect(variables().gridColumnSpacing).toBe(defaultTheme.space.md);
  });

  // `.Input` is a form field, not a surface: it has to match the native inputs
  // beside it, which paint `background.field`.
  it("paints .Input with background.field and .Block with background.surface", () => {
    const background: Record<string, string> = {
      ...defaultTheme.background,
      field: "#FFF8E1",
      surface: "#FFFFFF",
    };
    const theme = {
      ...defaultTheme,
      background,
    } as unknown as DesignSystemTheme;

    expect(rules(theme)[".Input"].backgroundColor).toBe("#FFF8E1");
    expect(rules(theme)[".Block"].backgroundColor).toBe("#FFFFFF");
  });

  // Stripe's labels are drawn inside its iframe, so they cannot inherit
  // Field.Label's styles and have to be given the same tokens.
  it("styles every .Label rule from the field label tokens and font.label weight", () => {
    const theme = {
      ...defaultTheme,
      font: { ...defaultTheme.font, label: "700 1rem/1.5 Figtree, sans-serif" },
      textTransform: { ...defaultTheme.textTransform, fieldLabel: "uppercase" },
      letterSpacing: { ...defaultTheme.letterSpacing, fieldLabel: "0.05rem" },
    } as unknown as DesignSystemTheme;
    const labelRules = Object.entries(rules(theme)).filter(([selector]) =>
      selector.startsWith(".Label"),
    );

    expect(labelRules.length).toBeGreaterThan(0);
    for (const [, declarations] of labelRules) {
      expect(declarations.fontWeight).toBe("700");
      expect(declarations.textTransform).toBe("uppercase");
      expect(declarations.letterSpacing).toBe("0.05rem");
    }
  });

  it("keeps the default label weight when font.label has no readable weight", () => {
    const theme = {
      ...defaultTheme,
      font: { ...defaultTheme.font, label: "1rem Figtree" },
    } as unknown as DesignSystemTheme;

    expect(rules(theme)[".Label"].fontWeight).toBe("500");
  });

  it("draws borders at the DS border width", () => {
    for (const selector of [
      ".Input",
      ".Tab",
      ".Tab--selected",
      ".CheckboxInput",
    ]) {
      expect(rules()[selector].border).toContain(
        `${defaultTheme.size.borderWidth} solid`,
      );
    }
  });

  it("uses size.fieldBorderWidth, not size.borderWidth, for field borders and metrics", () => {
    const theme = {
      ...defaultTheme,
      size: {
        ...defaultTheme.size,
        borderWidth: "0.0625rem",
        fieldBorderWidth: "0.125rem",
      },
    } as unknown as DesignSystemTheme;

    for (const selector of [
      ".Input",
      ".Tab",
      ".Tab--selected",
      ".CheckboxInput",
    ]) {
      expect(rules(theme)[selector].border).toContain("0.125rem solid");
    }
    // 2.5rem control minus two 2px borders.
    expect(buildHostedFieldStyleAttributes(theme).inputHeight).toBe("36px");
  });

  // Stripe's rule set has no `height`, so `.Input` is sized by padding. Total
  // height has to come out at `size.control` so the field lines up with the
  // native ones; it previously used a flat 0px and rendered at roughly half.
  it("pads .Input so its box height matches size.control", () => {
    const { padding, fontSize, lineHeight } = rules()[".Input"];
    const paddingYPx = Number.parseFloat(padding.split(" ")[0]);
    const borderPx = Number.parseFloat(
      remToPx(defaultTheme.size.borderWidth, 16),
    );
    const lineBoxPx =
      Number.parseFloat(fontSize) * Number.parseFloat(lineHeight);
    const controlPx = Number.parseFloat(defaultTheme.size.control) * 16;

    expect(paddingYPx * 2 + borderPx * 2 + lineBoxPx).toBe(controlPx);
  });
});

describe("getStripeFontsForAppearance", () => {
  // Stripe renders cross-origin, so the host page's webfont is not available
  // to it — a webfont family has to be paired with a stylesheet. The DS
  // default is the system font stack, which needs none.
  it("loads no webfont for the DS default system font", () => {
    const fonts = getStripeFontsForAppearance(
      buildStripeAppearanceFromTokens(defaultTheme),
    );

    expect(fonts ?? []).toHaveLength(0);
  });

  it("resolves a webfont stylesheet for an allowlisted body font", () => {
    const fonts = getStripeFontsForAppearance(
      buildStripeAppearanceFromTokens({
        ...defaultTheme,
        font: {
          ...defaultTheme.font,
          body: "400 1rem/1.5 'Albert Sans', sans-serif",
        },
      }),
    );

    expect(fonts).toHaveLength(1);
    expect((fonts as [{ cssSrc: string }])[0].cssSrc).toContain("Albert+Sans");
  });

  it("returns no stylesheet for a family outside the allowlist", () => {
    expect(
      getStripeFontsForAppearance({
        variables: { fontFamily: "Comic Sans MS" },
      }),
    ).toBeUndefined();
  });

  it("prefers an explicitly configured font over the allowlist", () => {
    const configured = [{ cssSrc: "https://example.test/font.css" }];

    expect(
      getStripeFontsForAppearance(
        buildStripeAppearanceFromTokens(defaultTheme),
        configured,
      ),
    ).toBe(configured);
  });
});

describe("sanitizeCssValue with shadow values", () => {
  it("accepts a valid box-shadow", () => {
    expect(sanitizeCssValue("0.25rem 0.25rem 0 rgba(0, 0, 0, 0.5)")).toBe(
      "0.25rem 0.25rem 0 rgba(0, 0, 0, 0.5)",
    );
  });

  it("rejects a value that breaks out of the declaration", () => {
    expect(sanitizeCssValue("x; } body { display:none")).toBeUndefined();
  });
});

const PAGE_THEME = {
  ...defaultTheme,
  color: { ...defaultTheme.color, body: "#111111", secondary: "#222222" },
} as unknown as DesignSystemTheme;
const SURFACE_THEME = {
  ...PAGE_THEME,
  color: { ...PAGE_THEME.color, body: "#EEEEEE", secondary: "#DDDDDD" },
} as unknown as DesignSystemTheme;

describe("surface text colors", () => {
  it("sets Stripe input text and placeholder from the surface set", () => {
    const appearance = buildStripeAppearanceFromTokens(
      PAGE_THEME,
      SURFACE_THEME,
    );
    const rules = appearance.rules as Record<string, Record<string, string>>;

    expect(rules[".Input"].color).toBe("#EEEEEE");
    expect(rules[".Input::placeholder"].color).toBe("#DDDDDD");
    expect((appearance.variables as Record<string, string>).colorText).toBe(
      "#111111",
    );
    expect(rules[".Label"].color).toBeUndefined();
  });

  it("leaves the Stripe appearance unchanged when the surface set equals tokens", () => {
    expect(
      buildStripeAppearanceFromTokens(PAGE_THEME, structuredClone(PAGE_THEME)),
    ).toEqual(buildStripeAppearanceFromTokens(PAGE_THEME));
    expect(
      (
        buildStripeAppearanceFromTokens(PAGE_THEME).rules as Record<
          string,
          Record<string, string>
        >
      )[".Input"].color,
    ).toBeUndefined();
  });

  it("gives hosted fields the surface text colors", () => {
    const attributes = buildHostedFieldStyleAttributes(
      PAGE_THEME,
      SURFACE_THEME,
    );

    expect(attributes.inputTextColor).toBe("#EEEEEE");
    expect(attributes.inputPlaceholderColor).toBe("#DDDDDD");
    expect(buildHostedFieldStyleAttributes(PAGE_THEME).inputTextColor).toBe(
      "#111111",
    );
  });

  it("sets Stripe tab text and icons from the surface set, not the selected tab", () => {
    const rules = buildStripeAppearanceFromTokens(PAGE_THEME, SURFACE_THEME)
      .rules as Record<string, Record<string, string>>;

    expect(rules[".Tab"].color).toBe("#EEEEEE");
    expect(rules[".TabLabel"].color).toBe("#EEEEEE");
    expect(rules[".TabIcon"].color).toBe("#EEEEEE");
    expect(rules[".TabIcon"].fill).toBe("#EEEEEE");
    expect(rules[".Tab--selected"].color).toBe(PAGE_THEME.color.onPrimary);
  });

  it("sets invalid Stripe input text from the surface error color", () => {
    const surface = {
      ...PAGE_THEME,
      color: { ...PAGE_THEME.color, error: "#FF8888" },
    } as unknown as DesignSystemTheme;
    const rules = buildStripeAppearanceFromTokens(PAGE_THEME, surface)
      .rules as Record<string, Record<string, string>>;

    expect(rules[".Input--invalid"].color).toBe("#FF8888");
  });
});

describe("field text colors", () => {
  const FIELD_THEME = {
    ...PAGE_THEME,
    color: {
      ...PAGE_THEME.color,
      body: "#010101",
      secondary: "#020202",
      error: "#030303",
    },
  } as unknown as DesignSystemTheme;

  it("sets Stripe input text, placeholder and invalid text from the field set", () => {
    const rules = buildStripeAppearanceFromTokens(
      PAGE_THEME,
      SURFACE_THEME,
      FIELD_THEME,
    ).rules as Record<string, Record<string, string>>;

    expect(rules[".Input"].color).toBe("#010101");
    expect(rules[".Input::placeholder"].color).toBe("#020202");
    expect(rules[".Input--invalid"].color).toBe("#030303");
    expect(rules[".Tab"].color).toBe("#EEEEEE");
  });

  it("gives hosted fields the field text colors", () => {
    const attributes = buildHostedFieldStyleAttributes(
      PAGE_THEME,
      SURFACE_THEME,
      FIELD_THEME,
    );

    expect(attributes.inputTextColor).toBe("#010101");
    expect(attributes.inputPlaceholderColor).toBe("#020202");
    expect(attributes.inputTextColorError).toBe("#030303");
  });

  it("matches the surface-only output when the field set is absent or equal", () => {
    const surfaceOnly = buildStripeAppearanceFromTokens(
      PAGE_THEME,
      SURFACE_THEME,
    );
    expect(
      buildStripeAppearanceFromTokens(
        PAGE_THEME,
        SURFACE_THEME,
        structuredClone(SURFACE_THEME),
      ),
    ).toEqual(surfaceOnly);
    expect(
      buildHostedFieldStyleAttributes(
        PAGE_THEME,
        SURFACE_THEME,
        structuredClone(SURFACE_THEME),
      ),
    ).toEqual(buildHostedFieldStyleAttributes(PAGE_THEME, SURFACE_THEME));
  });
});

describe("buildStripeAppearanceFromTokens field shadow", () => {
  const withShadow = (field: string) =>
    ({
      ...defaultTheme,
      shadow: { ...defaultTheme.shadow, field },
    }) as unknown as DesignSystemTheme;
  const inputRule = (theme: DesignSystemTheme) =>
    (
      buildStripeAppearanceFromTokens(theme).rules as Record<
        string,
        Record<string, string>
      >
    )[".Input"];

  it("draws shadow.field on .Input", () => {
    expect(inputRule(withShadow("2px 2px 0px 0px #112233")).boxShadow).toBe(
      "2px 2px 0px 0px #112233",
    );
  });

  describe("focus and invalid rings", () => {
    const rule = (theme: DesignSystemTheme, name: string) =>
      (
        buildStripeAppearanceFromTokens(theme).rules as Record<
          string,
          Record<string, string>
        >
      )[name];
    const withColors = (field: string) =>
      ({
        ...withShadow(field),
        color: {
          ...defaultTheme.color,
          primary: "#aa0000",
          error: "#bb0000",
        },
      }) as unknown as DesignSystemTheme;

    it("keeps the field shadow after the ring", () => {
      const theme = withColors("2px 2px 0px 0px #112233");
      expect(rule(theme, ".Input:focus").boxShadow).toMatch(
        /^0 0 0 2px .+, 2px 2px 0px 0px #112233$/,
      );
      expect(rule(theme, ".Input--invalid").boxShadow).toMatch(
        /^0 0 0 2px .+, 2px 2px 0px 0px #112233$/,
      );
    });

    it("is only the ring without a field shadow", () => {
      const theme = withColors("none");
      expect(rule(theme, ".Input:focus").boxShadow).toMatch(/^0 0 0 2px [^,]+$/);
      expect(rule(theme, ".Input--invalid").boxShadow).toMatch(
        /^0 0 0 2px [^,]+$/,
      );
    });
  });

  it("omits boxShadow when the field shadow is none", () => {
    expect(inputRule(withShadow("none"))).not.toHaveProperty("boxShadow");
    expect(
      inputRule(defaultTheme as unknown as DesignSystemTheme),
    ).not.toHaveProperty("boxShadow");
  });
});
