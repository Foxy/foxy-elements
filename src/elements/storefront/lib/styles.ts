import { CSSResult, unsafeCSS } from 'lit-element';
import { themes } from './themes';

const BOLD: Record<string, string> = themes.bold;

// Each look value reads the element's own variable first (set by an attribute
// or the page's CSS), then the store's saved look, then the theme's, then the
// default look's value.
const tier = (name: string): string =>
  `var(--foxy-product-${name}, var(--foxy-store-${name}, var(--foxy-theme-${name}, ${
    BOLD[`--foxy-theme-${name}`]
  })))`;
/** A variable with the default look's value behind it. */
const v = (name: string): string =>
  `var(--foxy-product-${name}, ${BOLD[`--foxy-product-${name}`]})`;

const font = tier('font');
const nameColor = tier('text-color');
const button = tier('button-color');
const onButton = tier('button-text-color');
const buttonRadius = tier('button-radius');
const radius = v('radius');
const fieldRadius = v('field-radius');
const accent = v('accent-color');
const onAccent = v('on-accent-color');
const body = v('body-color');
const muted = v('muted-color');
const prose = v('description-color');
const border = v('border-color');
const fieldBorder = v('field-border-color');
const divider = v('divider-color');
const surface = v('surface-color');
const panel = v('panel-color');
const header = v('header-color');
const onDisabled = 'var(--foxy-product-disabled-text-color, #4B5563)';
const notice = v('notice-color');
const success = v('success-color');
// A card: the form, a tile, and each panel of the page.
const card = `border: ${v('card-border')}; border-radius: ${v('card-radius')}; box-shadow: ${v(
  'card-shadow'
)}; background: ${v('card-bar')} top / 100% 4px no-repeat, ${surface};`;
const cardPadding = (size: string): string => `var(--foxy-product-card-padding, ${size})`;
// A faint edge in the text's colour, which contrasts with the card's in every
// theme, so a colour close to the card's still shows.
const swatchEdge = 'color-mix(in srgb, currentColor 35%, transparent)';

/** The tallest a page's main photo gets: most of the window, so the add button stays in the first screen. */
export const PHOTO_MAX_HEIGHT = 'var(--foxy-product-photo-max-height, min(70vh, 640px))';

// A theme is chosen by the element's `theme` attribute, or by the store's
// saved theme when the element has none; any other value of the attribute,
// such as `bold`, is the default look. Variables the page sets on the element
// win over these, since rules outside a shadow root win over `:host` ones.
const themed = (name: string): string =>
  `:host([theme="${name}"]), :host([data-foxy-store-theme="${name}"]:not([theme]))`;

const THEMES = Object.entries(themes)
  .filter(([name]) => name !== 'bold')
  .map(
    ([name, variables]) =>
      `${themed(name)} { ${Object.entries(variables as Record<string, string>)
        .map(([variable, value]) => `${variable}: ${value};`)
        .join(' ')} }`
  )
  .join('\n');

/** What every element shares: themes, type, buttons, prices and stock notes. */
export const baseStyles: CSSResult = unsafeCSS(`
${THEMES}
${themed('dark')} { color-scheme: dark; }
:host { font-family: ${font}; color: ${body}; line-height: 1.4; }
:host([font="inherit"]), :host([data-foxy-store-font="inherit"]:not([font])) { font-family: inherit; }
:host([hidden]) { display: none !important; }
h1, h2, h3, h4, h5, h6, p, dl, dd, fieldset, legend { margin: 0; padding: 0; }
button, input, select { font-family: inherit; }
[hidden]:not([hidden="until-found"]) { display: none !important; }
.foxy-product-sr { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

:is(a, button).foxy-product-button {
  display: inline-flex; align-items: center; justify-content: center; gap: 0.35em; box-sizing: border-box;
  min-height: 48px; margin: 0; padding: 0 24px; border: ${v(
    'button-border'
  )}; border-radius: ${buttonRadius};
  background: ${button}; color: ${onButton}; font-family: ${v('button-font')}; font-size: 15px;
  font-weight: ${v('button-weight')}; line-height: 1.2; letter-spacing: ${v('button-tracking')};
  text-transform: ${v(
    'button-transform'
  )}; text-align: center; text-decoration: none; cursor: pointer;
  transition: opacity 0.15s;
}
:is(a, button).foxy-product-button:is([href], :enabled):hover { opacity: 0.88; }
:is(a, button).foxy-product-button:focus-visible { outline: 2px solid ${accent}; outline-offset: 2px; }
:is(a, button).foxy-product-button.foxy-product-button-secondary {
  border: 1px solid ${border}; background: ${surface}; color: ${nameColor};
}
:is(a, button).foxy-product-button:is([aria-disabled="true"], :disabled) {
  background: var(--foxy-product-disabled-color, ${button}); color: var(--foxy-product-disabled-text-color, ${onButton});
  opacity: var(--foxy-product-disabled-opacity, 0.45); cursor: not-allowed;
}
.foxy-product-button s { color: inherit; }
/* Without room for the label and the price on one line, the price wraps to a
   line of its own that has no height, and is cut off. The label wraps only
   when it doesn't fit by itself. */
.foxy-product-button .foxy-product-button-text {
  display: flex; flex-wrap: wrap; justify-content: center; align-items: flex-start; column-gap: 0.35em; min-width: 0; overflow: hidden;
  pointer-events: none;
}
.foxy-product-button .foxy-product-button-price { height: 0; }

.foxy-product-price { color: var(--foxy-product-price-color, ${nameColor}); }
.foxy-product-list-price {
  margin-inline-start: 8px; color: var(--foxy-product-list-price-color, ${muted}); font-size: var(--foxy-product-list-price-size, 0.82em);
}
:is(.foxy-product-button, .foxy-product-text-link) .foxy-product-price { color: inherit; }
.foxy-product-brand { color: ${muted}; font-size: 13px; }
.foxy-product-name { color: ${nameColor}; font-weight: 500; }
.foxy-product-note { color: ${success}; font-size: 13px; }
.foxy-product-note[data-tone="notice"] { color: ${notice}; }
.foxy-product-summary { display: flex; flex-direction: column; gap: 4px; }
`);

/** What a shopper chooses with: options, modifiers and quantity. */
export const controlStyles: CSSResult = unsafeCSS(`
.foxy-product-controls { display: flex; flex-direction: column; gap: 18px; margin: 0; }
.foxy-product-choices { display: flex; flex-direction: column; gap: inherit; }
.foxy-product-field { display: flex; flex-direction: column; gap: 6px; }
.foxy-product-field-label { font-size: 14px; font-weight: 600; }
.foxy-product-hint { color: ${muted}; font-weight: 400; }
.foxy-product-hint[data-tone="notice"] { color: ${notice}; }
.foxy-product-input {
  box-sizing: border-box; width: 100%; height: 44px; margin: 0; padding: 0 12px; border: 1px solid ${fieldBorder}; border-radius: ${fieldRadius};
  background: ${surface}; color: ${body}; font-size: 15px;
}
select.foxy-product-input {
  appearance: none; padding-inline-end: 36px; text-overflow: ellipsis; cursor: pointer;
  background-image: ${v(
    'chevron'
  )}; background-repeat: no-repeat; background-position: right 14px center;
}
.foxy-product-add { width: 100%; }
.foxy-product-input[aria-invalid="true"] { border-color: ${notice}; }
.foxy-product-input:focus-visible { outline: 2px solid ${accent}; outline-offset: 1px; }
.foxy-product-counter { color: ${muted}; font-size: 12px; text-align: right; }
.foxy-product-error { color: ${notice}; font-size: 13px; }
.foxy-product-option { display: flex; flex-direction: column; min-width: 0; margin: 0; padding: 0; border: 0; }
.foxy-product-option legend { margin-bottom: 10px; font-size: 14px; font-weight: 600; }
.foxy-product-values { display: flex; flex-wrap: wrap; gap: 8px; }
.foxy-product-values[data-swatches] { gap: 12px; }
.foxy-product-radio {
  position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; border: 0; overflow: hidden; clip-path: inset(50%); opacity: 0;
}
.foxy-product-pill {
  display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box;
  min-width: 52px; height: 44px; padding: 0 14px; border: 1px solid ${border}; border-radius: ${buttonRadius};
  background: ${surface}; color: ${nameColor}; font-size: 15px; cursor: pointer;
}
.foxy-product-radio:checked + .foxy-product-pill { border-color: ${accent}; background: var(--foxy-product-selected-color, ${accent}); box-shadow: inset 0 0 0 1px ${accent}; color: ${onAccent}; }
.foxy-product-radio:disabled + .foxy-product-pill { border-style: dashed; border-color: ${fieldBorder}; background: ${header}; color: ${muted}; cursor: not-allowed; }
.foxy-product-radio:focus-visible + :is(.foxy-product-pill, .foxy-product-swatch, .foxy-product-row) { outline: 2px solid ${accent}; outline-offset: 2px; }
.foxy-product-swatch { display: flex; flex-direction: column; align-items: center; gap: 6px; color: ${prose}; font-size: 12px; cursor: pointer; }
.foxy-product-swatch-ring { display: block; box-sizing: border-box; width: 48px; height: 48px; padding: 4px; border: 2px solid ${border}; border-radius: 50%; background: ${surface}; }
.foxy-product-swatch-dot { display: block; width: 100%; height: 100%; overflow: hidden; border-radius: 50%; box-shadow: inset 0 0 0 1px ${swatchEdge}; }
.foxy-product-swatch-dot img { display: block; width: 100%; height: 100%; object-fit: cover; }
.foxy-product-radio:checked + .foxy-product-swatch .foxy-product-swatch-ring { border-color: ${accent}; }
.foxy-product-radio:disabled + .foxy-product-swatch { cursor: not-allowed; }
.foxy-product-radio:disabled + .foxy-product-swatch .foxy-product-swatch-ring { opacity: 0.4; }
.foxy-product-stepper { display: flex; align-items: stretch; align-self: flex-start; overflow: hidden; border: 1px solid ${border}; border-radius: ${fieldRadius}; }
.foxy-product-stepper button {
  width: 44px; height: 44px; margin: 0; padding: 0; border: 0; border-radius: 0; background: ${panel}; color: ${onDisabled};
  font-size: 18px; line-height: 1; cursor: pointer;
}
.foxy-product-stepper button:disabled { opacity: 0.45; cursor: not-allowed; }
.foxy-product-stepper input { box-sizing: border-box; width: 52px; margin: 0; padding: 0; border: 0; border-radius: 0; background: ${surface}; color: ${body}; font-size: 15px; text-align: center; }

.foxy-product-rows { display: flex; flex-direction: column; overflow: hidden; border: 1px solid ${border}; border-radius: ${fieldRadius}; }
.foxy-product-row {
  display: flex; align-items: center; gap: 12px; box-sizing: border-box; min-height: 52px; padding: 8px 14px;
  background: ${surface}; color: ${nameColor}; font-size: 15px; cursor: pointer;
}
.foxy-product-row + .foxy-product-radio + .foxy-product-row { border-top: 1px solid ${divider}; }
.foxy-product-row::before {
  content: ""; flex: none; box-sizing: border-box; width: 18px; height: 18px;
  border: 2px solid ${border}; border-radius: 50%;
}
.foxy-product-radio:checked + .foxy-product-row { background: ${panel}; font-weight: 600; }
.foxy-product-radio:checked + .foxy-product-row::before { border: 6px solid ${accent}; }
.foxy-product-radio:focus-visible + .foxy-product-row { outline-offset: -2px; }
.foxy-product-radio:disabled + .foxy-product-row { color: ${muted}; cursor: not-allowed; }
.foxy-product-row-media { flex: none; width: 40px; height: 40px; overflow: hidden; border-radius: 6px; box-shadow: inset 0 0 0 1px ${swatchEdge}; }
.foxy-product-row-media img { display: block; width: 100%; height: 100%; object-fit: cover; }
.foxy-product-row-label { flex: 1; min-width: 0; }
.foxy-product-row-price { flex: none; color: ${nameColor}; font-weight: 600; font-variant-numeric: tabular-nums; }
`);

export const linkStyles: CSSResult = unsafeCSS(`
:host { display: inline-block; }
a.foxy-product-text-link {
  padding: ${v('text-link-padding')}; border-radius: ${fieldRadius};
  background: ${v(
    'text-link-background'
  )}; color: ${accent}; font-size: 15px; text-decoration: underline;
}
a.foxy-product-text-link[aria-disabled="true"] { text-decoration: none; cursor: not-allowed; }
`);

export const tileStyles: CSSResult = unsafeCSS(`
:host { display: block; height: 100%; max-width: var(--foxy-product-tile-width, 280px); }
.foxy-product-tile { display: flex; flex-direction: column; box-sizing: border-box; height: 100%; overflow: hidden; ${card} }
.foxy-product-tile-media {
  display: block; aspect-ratio: var(--foxy-product-tile-aspect, 4 / 5); overflow: hidden;
  background: ${panel};
}
.foxy-product-tile-media:empty {
  background: ${panel} url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='48' height='48' viewBox='0 0 24 24' fill='none' stroke='%239CA3AF' stroke-width='1.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='3' y='4' width='18' height='16' rx='2'/%3E%3Ccircle cx='8.5' cy='9.5' r='1.5'/%3E%3Cpath d='M21 15l-5-5-9 10'/%3E%3C/svg%3E") center no-repeat;
}
.foxy-product-tile-media img { display: block; width: 100%; height: 100%; object-fit: cover; }
.foxy-product-tile-body { display: flex; flex-direction: column; flex-grow: 1; gap: 6px; padding: ${cardPadding(
  '16px'
)}; }
.foxy-product-brand { margin-top: -4px; font-size: 13px; }
.foxy-product-tile-swatches { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 2px 0 0; padding: 0; list-style: none; }
.foxy-product-tile-swatch {
  display: block; width: 14px; height: 14px; border-radius: 50%; box-shadow: inset 0 0 0 1px ${swatchEdge}, 0 0 0 1px ${surface};
}
.foxy-product-tile-more { color: ${muted}; font-size: 12px; line-height: 14px; }
.foxy-product-name { font-size: 16px; line-height: 1.35; }
.foxy-product-name a { color: inherit; text-decoration: none; }
.foxy-product-name a:hover { text-decoration: underline; }
.foxy-product-tile-price { font-size: var(--foxy-product-price-size, 16px); }
.foxy-product-note { font-size: 12px; }
.foxy-product-tile-action { display: flex; margin-top: auto; padding-top: 10px; }
.foxy-product-tile-action a.foxy-product-button { flex: 1; min-height: 44px; padding: 0 12px; font-size: 14px; }
`);

/** The elements that aren't one card stand on a backdrop when the theme has one. */
const backdrop = `:host {
  display: block; box-sizing: border-box; padding: ${v('backdrop-padding')}; border-radius: ${v(
  'card-radius'
)};
  background: ${v('backdrop-color')};
}`;

export const collectionStyles: CSSResult = unsafeCSS(`
${backdrop}
:host { --foxy-product-tile-aspect: 1 / 1; }
foxy-product-tile { max-width: none; }
.foxy-product-toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 24px; }
.foxy-product-toolbar:empty { display: none; }
.foxy-product-count { color: ${muted}; font-size: 14px; }
.foxy-product-sort { display: flex; align-items: center; gap: 10px; margin-inline-start: auto; color: ${prose}; font-size: 14px; }
.foxy-product-grid {
  display: grid; gap: var(--foxy-product-grid-gap, 24px); margin: 0; padding: 0; list-style: none;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--foxy-product-tile-width, 220px)), 1fr));
}
.foxy-product-status:empty { display: none; }
.foxy-product-status { color: ${prose}; font-size: 14px; }
.foxy-product-more { display: flex; flex-direction: column; align-items: center; gap: 8px; margin-top: 24px; }
.foxy-product-more:empty { display: none; }
.foxy-product-more button.foxy-product-button { min-height: 44px; padding: 0 28px; font-size: 14px; }
.foxy-product-showing { color: ${muted}; font-size: 12px; }
`);

export const formStyles: CSSResult = unsafeCSS(`
:host { display: block; }
.foxy-product-form {
  display: flex; flex-direction: column; gap: 18px; box-sizing: border-box; max-width: var(--foxy-product-form-width, 420px);
  padding: ${cardPadding('24px')}; ${card}
}
.foxy-product-name { font-size: 22px; line-height: 1.25; }
.foxy-product-summary .foxy-product-price { font-size: var(--foxy-product-price-size, 20px); }
`);

const prosePanel = (selector: string, headingSize: string, headingHeight: string): string => `
${selector} :is(h2, h3, h4, h5, h6) { color: ${nameColor}; font-size: ${headingSize}; font-weight: 500; line-height: ${headingHeight}; }
${selector} :is(ul, ol) { margin: 0; padding-left: 20px; }
${selector} table { border-collapse: collapse; font-size: 14px; }
${selector} :is(th, td) { padding: 8px 16px; text-align: left; }
${selector} thead tr { background: ${header}; }
${selector} tbody tr { border-top: 1px solid ${divider}; }
${selector} a { color: inherit; }
`;

export const pageStyles: CSSResult = unsafeCSS(`
${backdrop}
/* Its columns follow its own width, not the window's: it sits in pages of any width. */
:host { container-type: inline-size; }
.foxy-product-choices { padding: 20px; border-radius: ${radius}; background: ${panel}; }
.foxy-product-page { display: flex; flex-direction: column; gap: 24px; }
.foxy-product-main {
  display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; gap: 32px; box-sizing: border-box;
  padding: ${cardPadding('32px')}; ${card}
}
@container (min-width: 720px) {
  .foxy-product-main { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 40px; }
  /* What is bought stays in view while a tall gallery scrolls. */
  .foxy-product-info { position: sticky; top: var(--foxy-product-sticky-top, 16px); }
}
@container (min-width: 960px) {
  .foxy-product-main { grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); }
}
.foxy-product-gallery { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.foxy-product-gallery[hidden] + .foxy-product-info { grid-column: 1 / -1; max-width: 560px; }
/* The element gives the frame the main photo's shape and width; a photo of
   another shape is fitted inside it. */
.foxy-product-hero { width: 100%; max-height: ${PHOTO_MAX_HEIGHT}; margin-inline: auto; overflow: hidden; border-radius: ${radius}; }
.foxy-product-hero img {
  display: block; width: 100%; height: 100%; max-height: ${PHOTO_MAX_HEIGHT}; object-fit: var(--foxy-product-photo-fit, contain);
}
.foxy-product-thumbs { display: grid; grid-template-columns: repeat(auto-fill, minmax(64px, 1fr)); gap: 10px; }
.foxy-product-thumbs button { aspect-ratio: 1 / 1; margin: 0; padding: 0; overflow: hidden; border: 2px solid ${divider}; border-radius: ${radius}; background: ${panel}; cursor: pointer; }
.foxy-product-thumbs button[aria-current="true"] { border-color: ${accent}; }
.foxy-product-thumbs button:focus-visible { outline: 2px solid ${accent}; outline-offset: 2px; }
.foxy-product-thumbs img { display: block; width: 100%; height: 100%; object-fit: cover; }
.foxy-product-info { display: flex; flex-direction: column; gap: 20px; min-width: 0; }
.foxy-product-summary { gap: 6px; }
.foxy-product-brand { color: ${accent}; font-size: 16px; font-weight: 500; }
.foxy-product-name { font-size: clamp(28px, 4.2cqi, 40px); line-height: 1.15; }
.foxy-product-price-row { display: flex; flex-wrap: wrap; align-items: baseline; gap: 12px; margin-top: 10px; }
.foxy-product-lead { margin-top: 10px; color: ${prose}; font-size: 15px; line-height: 1.6; }
.foxy-product-chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 10px; padding: 0; list-style: none; }
.foxy-product-chip {
  display: inline-block; padding: 3px 10px; border: 1px solid ${border}; border-radius: 999px; background: ${panel};
  color: ${prose}; font-size: 12px; line-height: 1.4; text-decoration: none;
}
a.foxy-product-chip:hover { border-color: ${accent}; color: ${nameColor}; }
a.foxy-product-chip:focus-visible { outline: 2px solid ${accent}; outline-offset: 2px; }
.foxy-product-summary .foxy-product-price { font-size: var(--foxy-product-price-size, 26px); }
.foxy-product-note { font-size: 14px; }
.foxy-product-controls { gap: 20px; }
button.foxy-product-button { min-height: 52px; font-size: 16px; letter-spacing: 0.02em; }
.foxy-product-below { display: flex; flex-wrap: wrap; gap: 24px; }
.foxy-product-description {
  display: flex; flex: 2 1 520px; flex-direction: column; gap: 14px; box-sizing: border-box; min-width: 0; padding: ${cardPadding(
    '32px'
  )};
  ${card} color: ${prose}; font-size: 15px; line-height: 1.6; overflow-x: auto;
}
${prosePanel('.foxy-product-description', '22px', '1.25')}
.foxy-product-details { display: flex; flex: 1 1 300px; flex-direction: column; gap: 14px; box-sizing: border-box; min-width: 0; padding: ${cardPadding(
  '32px'
)}; ${card} }
.foxy-product-details h2 { color: ${nameColor}; font-size: 22px; font-weight: 500; }
/* Each label takes the width it needs, up to two fifths, so its value sits
   close by; every other row is tinted to lead the eye across. */
.foxy-product-detail-list { display: grid; grid-template-columns: fit-content(40%) minmax(0, 1fr); font-size: 14px; line-height: 1.45; }
.foxy-product-detail-list > div {
  display: grid; grid-column: 1 / -1; grid-template-columns: subgrid; gap: 20px; padding: 8px 12px; border-radius: ${fieldRadius};
}
.foxy-product-detail-list > div:nth-child(odd) { background: ${panel}; }
.foxy-product-detail-list dt { color: ${prose}; }
.foxy-product-detail-list dd { color: ${body}; overflow-wrap: anywhere; }

.foxy-product-sections {
  flex: 1 1 100%; box-sizing: border-box; min-width: 0; padding: ${cardPadding(
    '8px 32px 32px'
  )}; ${card}
  color: ${prose}; font-size: 15px; line-height: 1.6;
}
.foxy-product-panel { display: flex; flex-direction: column; gap: 14px; overflow-x: auto; }
${prosePanel('.foxy-product-panel', '18px', '1.3')}
.foxy-product-tablist { display: flex; gap: 4px; margin-bottom: 24px; overflow-x: auto; border-bottom: 1px solid ${divider}; }
.foxy-product-tab {
  flex: none; margin: 0 0 -1px; padding: 16px 14px 14px; border: 0; border-bottom: 2px solid transparent; border-radius: 0; background: none;
  color: ${muted}; font-size: 15px; font-weight: 500; cursor: pointer;
}
.foxy-product-tab[aria-selected="true"] { border-bottom-color: ${accent}; color: ${nameColor}; }
.foxy-product-tab:hover { color: ${nameColor}; }
.foxy-product-tab:focus-visible { outline: 2px solid ${accent}; outline-offset: -2px; }
.foxy-product-panel:focus-visible { outline: 2px solid ${accent}; outline-offset: 4px; }
.foxy-product-sections[data-layout="accordion"] { padding-top: 0; padding-bottom: 0; }
.foxy-product-section + .foxy-product-section { border-top: 1px solid ${divider}; }
.foxy-product-section summary {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 18px 0; list-style: none; cursor: pointer;
}
.foxy-product-section summary::-webkit-details-marker { display: none; }
.foxy-product-section summary::after {
  content: ""; flex: none; width: 12px; height: 8px; background: ${v(
    'chevron'
  )} center / contain no-repeat; transition: transform 0.15s;
}
.foxy-product-section[open] summary::after { transform: rotate(180deg); }
.foxy-product-section summary:focus-visible { outline: 2px solid ${accent}; outline-offset: 2px; }
.foxy-product-section-title { color: ${nameColor}; font-size: 17px; font-weight: 500; }
.foxy-product-section .foxy-product-panel { padding-bottom: 20px; }
`);
