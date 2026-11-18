# Foxy Elements

Embeddable Foxy checkout web components for collecting ACH and card payment details, plus a payment method selector UI, a customer portal and a side cart trigger.

## What's Exported

Package exports:

- `@foxy.io/elements/foxy-ach-field`
- `@foxy.io/elements/foxy-customer-portal`
- `@foxy.io/elements/foxy-payment-card-field`
- `@foxy.io/elements/foxy-payment-method-selector`
- `@foxy.io/elements/foxy-side-cart-trigger`

Custom elements registered by these modules:

- `foxy-ach-field`
- `foxy-customer-portal`
- `foxy-payment-card-field`
- `foxy-payment-method-selector`
- `foxy-side-cart-trigger`

The package also exports related TypeScript types and event constants from each entrypoint.

## CDN Usage

First, load the SDK initializer script from our CDN. Replace `your-store-domain` in the `src` with your store's domain at Foxy:

```html
<script
  type="module"
  src="https://cdn-js.foxy.io/sdk@2/checkout/loader.js?store=your-store-domain"
></script>
```

Then load one or more elements directly from a CDN build and then use them in markup. Our elements will automatically pick up the relevant SDK configuration from the loader script above:

```html
<script
  type="module"
  src="https://cdn-js.foxy.io/elements@2/foxy-ach-field.js"
></script>
<foxy-ach-field type="routing-number"></foxy-ach-field>
```

## npm Usage

Install Elements and SDK:

```bash
npm install @foxy.io/sdk@2 @foxy.io/elements@2
```

Initialize the API client from our SDK like so:

```js
import { client } from "@foxy.io/sdk/checkout";
client.setStoreDomain("your-store-domain");
```

Then import the elements you need:

```ts
import "@foxy.io/elements/foxy-ach-field";
```

And use them your app:

```html
<foxy-payment-method-selector></foxy-payment-method-selector>
```

## Attributes and Properties

All custom element configuration in this package is available through HTML
attributes and through corresponding JavaScript properties.

- Dashed HTML attributes map to camelCase properties.
- Native HTMLElement properties such as `lang` keep their native names.
- Boolean flags such as `disabled` use boolean properties and reflected
  attributes.

Example:

```ts
const cardField = document.querySelector("foxy-payment-card-field");
cardField.translationCardNumberLabel = "Card number";
cardField.themeSizeControl = "3.5rem";

const selector = document.querySelector("foxy-payment-method-selector");
selector.optionIndex = 1;
selector.themeColorPrimary = "#111827";
```

## Theming

Themed elements read the same set of theme properties. Each property can be set in three ways:

- A JavaScript property: `el.themeBorderRadiusButton = "999rem"`.
- An HTML attribute: `theme-border-radius-button="999rem"`.
- A CSS variable on the element or on `:root`: `--border-radius-button: 999rem`.

Setting the property sets the attribute, so the first two are the same thing.

A value is resolved in this order. The first one that is set wins:

1. The attribute or property.
2. The CSS variable on the element.
3. The CSS variable on `:root`.
4. The default of the Foxy design system.

```html
<style>
  :root {
    --color-primary: #7c3aed;
  }
</style>

<foxy-payment-method-selector
  theme-border-radius-button="999rem"
></foxy-payment-method-selector>
```

### Value formats

- Lengths are CSS lengths. Prefer `rem`, so the element follows the user's font size.
- `themeFont*` values are full CSS `font` shorthands, for example `500 1rem/1 Inter, sans-serif`.
- `themeShadow*` values are CSS `box-shadow` values, for example `0 0.25rem 0.5rem rgb(0 0 0 / 0.15)`.
- Colors and backgrounds are any CSS color or background value.

### Which elements take which properties

- `foxy-payment-method-selector` and `foxy-customer-portal` take every property in the tables below.
- `foxy-payment-card-field` and `foxy-ach-field` take a subset. Their input is rendered in a hosted iframe, so only the properties that reach the iframe change it. Other properties are accepted but have no effect.
  - `foxy-payment-card-field`: `themeBackgroundField`, `themeColorSecondary`, `themeFontBody`, `themeColorBody`, `themeColorError`, `themeSizeControl`, `themeSizeBorderWidth`.
  - `foxy-ach-field`: the same, without `themeBackgroundField`.
- `foxy-side-cart-trigger` does not take theme properties.

### Theme properties

The last column is the design system token that the property sets.

#### Colors

| Property                       | Attribute                          | CSS variable                   | Sets token                  |
| ------------------------------ | ---------------------------------- | ------------------------------ | --------------------------- |
| `themeColorBody`               | `theme-color-body`                 | `--color-body`                 | `color.body`                |
| `themeColorPrimary`            | `theme-color-primary`              | `--color-primary`              | `color.primary`             |
| `themeColorPrimaryText`        | `theme-color-primary-text`         | `--color-primary-text`         | `color.primaryText`         |
| `themeColorOnPrimary`          | `theme-color-on-primary`           | `--color-on-primary`           | `color.onPrimary`           |
| `themeColorOnButtonOutline`    | `theme-color-on-button-outline`    | `--color-on-button-outline`    | `color.onButtonOutline`     |
| `themeColorSecondary`          | `theme-color-secondary`            | `--color-secondary`            | `color.secondary`           |
| `themeColorFaint`              | `theme-color-faint`                | `--color-faint`                | `color.faint`               |
| `themeColorError`              | `theme-color-error`                | `--color-error`                | `color.error`               |
| `themeSurfaceColorBody`        | `theme-surface-color-body`         | `--surface-color-body`         | surface `color.body`        |
| `themeSurfaceColorSecondary`   | `theme-surface-color-secondary`    | `--surface-color-secondary`    | surface `color.secondary`   |
| `themeSurfaceColorFaint`       | `theme-surface-color-faint`        | `--surface-color-faint`        | surface `color.faint`       |
| `themeSurfaceColorPrimaryText` | `theme-surface-color-primary-text` | `--surface-color-primary-text` | surface `color.primaryText` |
| `themeSurfaceColorError`       | `theme-surface-color-error`        | `--surface-color-error`        | surface `color.error`       |
| `themeFieldColorBody`          | `theme-field-color-body`           | `--field-color-body`           | field `color.body`          |
| `themeFieldColorSecondary`     | `theme-field-color-secondary`      | `--field-color-secondary`      | field `color.secondary`     |
| `themeFieldColorFaint`         | `theme-field-color-faint`          | `--field-color-faint`          | field `color.faint`         |
| `themeFieldColorPrimaryText`   | `theme-field-color-primary-text`   | `--field-color-primary-text`   | field `color.primaryText`   |
| `themeFieldColorError`         | `theme-field-color-error`          | `--field-color-error`          | field `color.error`         |

The `themeSurfaceColor*` properties set the same text colors for text on surface, popup and field backgrounds. Unset, they equal the matching `themeColor*` value.

The `themeFieldColor*` properties set the text colors inside field boxes: the typed value, the placeholder and the in-box error. Unset, they equal the matching `themeSurfaceColor*` value.

Two more fallbacks: unset `themeColorPrimaryText` equals `themeColorPrimary`, and unset `themeBackgroundErrorSolid` equals `themeColorError`. Unset `themeColorOnButtonOutline` equals the `color.body` of the set the button sits in (page, surface or field).

#### Backgrounds

| Property                             | Attribute                                | CSS variable                         | Sets token                       |
| ------------------------------------ | ---------------------------------------- | ------------------------------------ | -------------------------------- |
| `themeBackgroundSurface`             | `theme-background-surface`               | `--background-surface`               | `background.surface`             |
| `themeBackgroundField`               | `theme-background-field`                 | `--background-field`                 | `background.field`               |
| `themeBackgroundButtonPrimary`       | `theme-background-button-primary`        | `--background-button-primary`        | `background.buttonPrimary`       |
| `themeBackgroundButtonOutline`       | `theme-background-button-outline`        | `--background-button-outline`        | `background.buttonOutline`       |
| `themeBackgroundButtonOutlineHover`  | `theme-background-button-outline-hover`  | `--background-button-outline-hover`  | `background.buttonOutlineHover`  |
| `themeBackgroundButtonOutlineActive` | `theme-background-button-outline-active` | `--background-button-outline-active` | `background.buttonOutlineActive` |
| `themeBackgroundDisabledField`       | `theme-background-disabled-field`        | `--background-disabled-field`        | `background.disabledField`       |
| `themeBackgroundPage`                | `theme-background-page`                  | `--background-page`                  | `background.page`                |
| `themeBackgroundError`               | `theme-background-error`                 | `--background-error`                 | `background.error`               |
| `themeBackgroundErrorSolid`          | `theme-background-error-solid`           | `--background-error-solid`           | `background.errorSolid`          |
| `themeBackgroundPopup`               | `theme-background-popup`                 | `--background-popup`                 | `background.popup`               |

#### Borders and outlines

| Property                        | Attribute                           | CSS variable                    | Sets token                  |
| ------------------------------- | ----------------------------------- | ------------------------------- | --------------------------- |
| `themeBorderDefault`            | `theme-border-default`              | `--border-default`              | `border.default`            |
| `themeBorderField`              | `theme-border-field`                | `--border-field`                | `border.field`              |
| `themeBorderFieldHover`         | `theme-border-field-hover`          | `--border-field-hover`          | `border.fieldHover`         |
| `themeBorderFieldFocus`         | `theme-border-field-focus`          | `--border-field-focus`          | `border.fieldFocus`         |
| `themeBorderFieldInvalid`       | `theme-border-field-invalid`        | `--border-field-invalid`        | `border.fieldInvalid`       |
| `themeBorderButtonOutline`      | `theme-border-button-outline`       | `--border-button-outline`       | `border.buttonOutline`      |
| `themeBorderButtonOutlineHover` | `theme-border-button-outline-hover` | `--border-button-outline-hover` | `border.buttonOutlineHover` |
| `themeOutlinePrimary`           | `theme-outline-primary`             | `--outline-primary`             | `outline.primary`           |

#### Radius

| Property                   | Attribute                     | CSS variable              | Sets token             |
| -------------------------- | ----------------------------- | ------------------------- | ---------------------- |
| `themeBorderRadiusSm`      | `theme-border-radius-sm`      | `--border-radius-sm`      | `borderRadius.sm`      |
| `themeBorderRadiusXs`      | `theme-border-radius-xs`      | `--border-radius-xs`      | `borderRadius.xs`      |
| `themeBorderRadiusMd`      | `theme-border-radius-md`      | `--border-radius-md`      | `borderRadius.md`      |
| `themeBorderRadiusPill`    | `theme-border-radius-pill`    | `--border-radius-pill`    | `borderRadius.pill`    |
| `themeBorderRadiusControl` | `theme-border-radius-control` | `--border-radius-control` | `borderRadius.control` |
| `themeBorderRadiusButton`  | `theme-border-radius-button`  | `--border-radius-button`  | `borderRadius.button`  |

#### Shadow

| Property             | Attribute              | CSS variable       | Sets token       |
| -------------------- | ---------------------- | ------------------ | ---------------- |
| `themeShadowSurface` | `theme-shadow-surface` | `--shadow-surface` | `shadow.surface` |
| `themeShadowPopup`   | `theme-shadow-popup`   | `--shadow-popup`   | `shadow.popup`   |
| `themeShadowField`   | `theme-shadow-field`   | `--shadow-field`   | `shadow.field`   |
| `themeShadowButton`  | `theme-shadow-button`  | `--shadow-button`  | `shadow.button`  |

#### Typography

| Property                       | Attribute                          | CSS variable                   | Sets token                 |
| ------------------------------ | ---------------------------------- | ------------------------------ | -------------------------- |
| `themeFontBody`                | `theme-font-body`                  | `--font-body`                  | `font.body`                |
| `themeTextTransformButton`     | `theme-text-transform-button`      | `--text-transform-button`      | `textTransform.button`     |
| `themeLetterSpacingButton`     | `theme-letter-spacing-button`      | `--letter-spacing-button`      | `letterSpacing.button`     |
| `themeTextTransformFieldLabel` | `theme-text-transform-field-label` | `--text-transform-field-label` | `textTransform.fieldLabel` |
| `themeLetterSpacingFieldLabel` | `theme-letter-spacing-field-label` | `--letter-spacing-field-label` | `letterSpacing.fieldLabel` |
| `themeFontLabel`               | `theme-font-label`                 | `--font-label`                 | `font.label`               |
| `themeFontCaption`             | `theme-font-caption`               | `--font-caption`               | `font.caption`             |
| `themeFontH3`                  | `theme-font-h3`                    | `--font-h3`                    | `font.h3`                  |
| `themeFontButtonSm`            | `theme-font-button-sm`             | `--font-button-sm`             | `font.buttonSm`            |
| `themeFontButtonMd`            | `theme-font-button-md`             | `--font-button-md`             | `font.buttonMd`            |
| `themeFontButtonLg`            | `theme-font-button-lg`             | `--font-button-lg`             | `font.buttonLg`            |

#### Spacing and size

| Property                     | Attribute                        | CSS variable                 | Sets token               |
| ---------------------------- | -------------------------------- | ---------------------------- | ------------------------ |
| `themeSpace2xs`              | `theme-space-2xs`                | `--space-2xs`                | `space.2xs`              |
| `themeSpaceXs`               | `theme-space-xs`                 | `--space-xs`                 | `space.xs`               |
| `themeSpaceSm`               | `theme-space-sm`                 | `--space-sm`                 | `space.sm`               |
| `themeSpaceMd`               | `theme-space-md`                 | `--space-md`                 | `space.md`               |
| `themeSpaceLg`               | `theme-space-lg`                 | `--space-lg`                 | `space.lg`               |
| `themeSpaceXl`               | `theme-space-xl`                 | `--space-xl`                 | `space.xl`               |
| `themeSpace2xl`              | `theme-space-2xl`                | `--space-2xl`                | `space.2xl`              |
| `themeSizeControlSm`         | `theme-size-control-sm`          | `--size-control-sm`          | `size.controlSm`         |
| `themeSizeControl`           | `theme-size-control`             | `--size-control`             | `size.control`           |
| `themeSizeControlLg`         | `theme-size-control-lg`          | `--size-control-lg`          | `size.controlLg`         |
| `themeSizeBorderWidth`       | `theme-size-border-width`        | `--size-border-width`        | `size.borderWidth`       |
| `themeSizeFieldBorderWidth`  | `theme-size-field-border-width`  | `--size-field-border-width`  | `size.fieldBorderWidth`  |
| `themeSizeButtonBorderWidth` | `theme-size-button-border-width` | `--size-button-border-width` | `size.buttonBorderWidth` |

Unset `themeSizeFieldBorderWidth` equals `themeSizeBorderWidth`. Unset `themeSizeButtonBorderWidth` equals the field border width. Unset `themeBorderButtonOutline` equals `border.field`, and unset `themeBorderButtonOutlineHover` equals `border.fieldHover`.

### Per-element docs

Each element lists its own theme properties and the CSS parts it exposes:

- [`foxy-payment-method-selector`](src/elements/foxy-payment-method-selector/docs.mdx)
- [`foxy-customer-portal`](src/elements/foxy-customer-portal/docs.mdx)
- [`foxy-payment-card-field`](src/elements/foxy-payment-card-field/docs.mdx)
- [`foxy-ach-field`](src/elements/foxy-ach-field/docs.mdx)
- [`foxy-side-cart-trigger`](src/elements/foxy-side-cart-trigger/docs.mdx)

## SDK and Duplicate Modules

Some elements in this repo may use our SDK to interact with our API. If you also need to use our SDK in your code, please make sure you're not loading or bundling it twice to avoid errors:

- When working with the CDN build of Elements, always load the SDK from `https://cdn-js.foxy.io/sdk@2/**`. Do not use 3rd-party CDNs and do not use fixed versions.
- When working with the npm build of Elements, verify that the SDK version range in your `package.json` is compatible with the one used in the Elements package. You can use `npm find-dupes` to check if the SDK is included more than once.
- Avoid mixing CDN and npm builds. We recommend CDN builds for lightweight integrations or low-code website builders and npm builds for everything else.
- If you absolutely need to mix CDN and npm builds (for example, to use a custom React app on our hosted pages), externalize SDK and Elements on build and replace them with CDN module imports.

## Development

Use Node 22 for local development.

1. Install dependencies:

   ```bash
   npm install
   ```

2. Set required environment variables in `.env`:

   ```bash
   VITE_STRIPE_DEMO_PUBLISHABLE_KEY=pk_test_123...
   VITE_FOXYCART_DOMAIN=foxycart.com
   VITE_EMBED_ORIGIN=https://embed.foxy.io
   ```

   Copy `.env.example` to get started. Every `.env*` file except `.env.example` is gitignored, so local credentials cannot be committed by accident.

   These are a precondition for the test suites, not just for local development: without `VITE_EMBED_ORIGIN` the card field module throws `VITE_EMBED_ORIGIN is required.` at import time, and both vitest projects fail before running a single test.

   Optional Klarna Storybook setup:

   ```bash
   KLARNA_USERNAME=your-klarna-username
   KLARNA_PASSWORD=your-klarna-password
   KLARNA_API_URL=https://api.playground.klarna.com
   KLARNA_MERCHANT_URL_AUTHORIZATION=https://example.com/checkout/klarna/authorization
   ```

   If Klarna returns `HTTP 403 INVALID_OPERATION` during session creation, the most common cause is an endpoint or region mismatch for the MID. Start with `https://api.playground.klarna.com` unless Klarna gave you a different regional playground host for that account.

   Run `npm run init:klarna` to open a sandbox Klarna session and write a Vite-safe encoded copy of the session response to `.env.local` as `VITE_KLARNA_INIT_RESPONSE`.

   Storybook and Vitest read that generated value. There is no bundled fallback: `getKlarnaInitPaymentOptionFromEnv` in `src/lib/klarna-init-response.ts` returns `null` when the variable is absent or stale, so Klarna renders no payment option until you refresh the session. Restart Storybook afterwards, because Vite reads env files at startup.

   Optional Square Web Payments examples setup:

   ```bash
   VITE_SQUARE_APP_ID=sandbox-sq0idb-...
   VITE_SQUARE_LOCATION_ID=...
   VITE_SQUARE_ENVIRONMENT=sandbox
   ```

   These are client-safe credentials — Square embeds them in the page. Find them in the [Square Developer Dashboard](https://developer.squareup.com/apps) under **Credentials** (app ID) and **Locations** (location ID). Use `sandbox` for the environment unless you have a production Square account. See `examples/default/square_up/README.md` for the full per-country method availability table.

3. Start local Storybook development:

   ```bash
   npm run localdev:storybook
   ```

4. Start local examples:

```bash
npm run localdev:examples
```

Open `http://localhost:5173/examples/[path/to/example]`.

5. Build outputs:

   ```bash
   npm run build:npm   # npm package build
   npm run build:cdn   # CDN-optimized build
   npm run build:storybook
   ```

6. (Optional) Extract i18n messages:

   ```bash
   npm run extract
   ```

## Testing

Two vitest projects are configured in `vitest.config.ts`, and both run in real Chromium via Playwright:

```bash
npx vitest run --project=unit        # src/**/*.test.ts
npx vitest run --project=storybook   # every story, headless
```

Omit `--project` to run both. If Playwright reports a missing browser, install it with `npx playwright install chromium`.

The environment variables from step 2 above are a precondition for the suites, not just for the dev server. `foxy-payment-card-field` reads `VITE_EMBED_ORIGIN` at module scope, so without it the module throws `VITE_EMBED_ORIGIN is required.` as soon as vitest imports it, and both projects fail before running a single test. A red suite on a fresh checkout usually means the env file, not the branch.

Gateway credentials are **not** required. Stories and unit tests supply their own checkout state rather than opening real sessions, so both projects pass with no sandbox credentials configured. `npm run init:klarna` and friends matter only when you are checking that a gateway renders correctly in Storybook or in the standalone examples.

If a run fails with `[vitest] Vite unexpectedly reloaded a test` followed by `Failed to fetch dynamically imported module`, the dependency cache predates a file you just added: Vite re-optimizes mid-run and reloads the browser. Re-running passes, which makes it look like a flaky suite. To stop it recurring, add whatever the run lists under `dependencies optimized: …` to `optimizeDeps.include` in `vitest.config.ts`.
