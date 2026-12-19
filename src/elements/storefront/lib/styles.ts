import { css, CSSResult, unsafeCSS } from 'lit-element';
import { FONT_FAMILY, themes } from './themes';

/** The tallest a page's main photo gets: most of the window, so the add button stays in the first screen. */
export const PHOTO_MAX_HEIGHT = 'min(70vh, 640px)';

const light = themes.light;

/** A core token, with its light value last so the rule also works on a page with no Lumo styles. */
const core = (name: keyof typeof light): string => `var(${name}, ${light[name]})`;

/** A part token and what it falls back to, which is a core token or a fixed value. */
const part = (name: keyof typeof light, fallback: string): string => `var(${name}, ${fallback})`;

const chevron = part('--lumo-field-chevron-color', core('--lumo-tertiary-text-color'));
const optionBorder = part('--lumo-option-border-color', core('--lumo-contrast-20pct'));
const optionSelected = part('--lumo-option-selected-color', core('--lumo-primary-color'));
const panelBackground = part('--lumo-panel-background', core('--lumo-contrast-5pct'));
const panelDivider = part('--lumo-panel-divider-color', core('--lumo-contrast-10pct'));

// The class names below are whole literals, so the Tailwind build finds them.

const BUTTON_LAYOUT =
  'foxy-product-button inline-flex items-center justify-center gap-xs box-border px-m rounded font-button tracking-button min-h-button text-m text-center no-underline cursor-pointer';

/** The primary button: a link or a `<button>`. */
export const BUTTON = `${BUTTON_LAYOUT} bg-primary text-primary-contrast`;

/** The quieter button, for "Load more". */
export const BUTTON_SECONDARY = `${BUTTON_LAYOUT} foxy-product-button-secondary bg-contrast-5 text-primary`;

/** A text control: a field, or a drop-down once it has `appearance: none` and a chevron. */
export const INPUT =
  'foxy-product-input box-border h-field px-m rounded-field border border-field bg-field text-body text-m focus-outline-none focus-border-primary focus-ring-2 focus-ring-primary-50';

/** A card: the form, a tile, and each panel of the page. */
export const CARD = 'foxy-product-card box-border rounded-card shadow-card bg-card';

export const NOTE_TONES = {
  notice: 'text-error',
  success: 'text-success',
};

const darkVariables = Object.entries(themes.dark)
  .filter(([name, value]) => themes.light[name as keyof typeof themes.light] !== value)
  .map(([name, value]) => `${name}: ${value};`)
  .join(' ');

/**
 * What every element shares. A theme is chosen by the element's `theme`
 * attribute; light is Lumo's own look, so it needs no rule. Variables the page sets on the
 * element win over these, since rules outside a shadow root win over `:host` ones.
 */
export const baseStyles: CSSResult = unsafeCSS(`
:host {
  font: normal var(--lumo-font-size-m, 1rem) / var(--lumo-line-height-m, 1.625) var(--lumo-font-family, ${FONT_FAMILY});
  color: var(--lumo-body-text-color);
}
:host([theme~='dark']) { ${darkVariables} color-scheme: dark; }
:host([font='inherit']) { font-family: inherit; }
:host([hidden]) { display: none !important; }
/* A panel found by the browser's find is shown with its tab, so it must not be display: none. A browser without until-found hides it with content-visibility, or else with display: none. */
[hidden='until-found'] { display: block !important; content-visibility: hidden; }
@supports not (content-visibility: hidden) { [hidden='until-found'] { display: none !important; } }
select, input { font-family: inherit; }

/* A card's border is a shorthand, and its accent bar is drawn over the colour Tailwind sets. */
.foxy-product-card {
  border: ${part('--lumo-card-border', `1px solid ${core('--lumo-contrast-10pct')}`)};
  background-image: var(--lumo-card-accent-bar, none); background-position: top; background-size: 100% 4px; background-repeat: no-repeat;
}

.foxy-product-button { border: ${part(
  '--lumo-button-border',
  'none'
)}; text-transform: var(--lumo-button-text-transform, none); }
.foxy-product-button:is([href], :enabled) { transition: opacity 0.15s; }
.foxy-product-button:is([href], :enabled):hover { opacity: 0.88; }
.foxy-product-button:focus-visible { outline: none; box-shadow: 0 0 0 2px var(--lumo-primary-color-50pct, hsla(214, 90%, 52%, 0.5)); }
.foxy-product-button:is([aria-disabled='true'], :disabled) {
  background: ${part(
    '--lumo-button-disabled-background',
    core('--lumo-contrast-5pct')
  )}; color: var(--lumo-disabled-text-color, hsla(214, 50%, 22%, 0.26)); opacity: var(--lumo-button-disabled-opacity, 1); cursor: not-allowed;
}
.foxy-product-button s { color: inherit; }

.foxy-product-input[aria-invalid='true'] { border-color: var(--lumo-error-text-color, hsl(3, 92%, 53%)); }
select.foxy-product-input {
  appearance: none; padding-inline-end: 2.25rem; text-overflow: ellipsis; cursor: pointer;
  background-image: linear-gradient(45deg, transparent 50%, ${chevron} 50%), linear-gradient(135deg, ${chevron} 50%, transparent 50%);
  background-position: calc(100% - 1.15rem) 50%, calc(100% - 0.85rem) 50%; background-size: 0.3rem 0.3rem; background-repeat: no-repeat;
}
`);

/** What a shopper chooses with: options, modifiers and quantity. */
// Plain text, not css``: it reads the tokens above, and the npm build runs each
// css`` template through PostCSS as text, which a ${} would break.
export const controlStyles: CSSResult = unsafeCSS(`
  /* Unset, a selected option is tinted; a merchant's selected colour fills it. */
  .foxy-product-radio:checked + .foxy-product-pill {
    border-color: ${optionSelected};
    background: var(--lumo-option-selected-color, ${core('--lumo-primary-color-10pct')});
    color: var(--lumo-option-selected-text-color, ${core('--lumo-primary-text-color')});
    font-weight: 500;
  }
  .foxy-product-pill {
    min-width: 3.25rem;
  }
  .foxy-product-radio:disabled + .foxy-product-pill {
    border-style: dashed;
    color: var(--lumo-disabled-text-color);
    cursor: not-allowed;
  }
  .foxy-product-radio:focus-visible
    + :is(.foxy-product-pill, .foxy-product-swatch, .foxy-product-row) {
    outline: none;
    box-shadow: 0 0 0 2px var(--lumo-primary-color-50pct);
  }
  .foxy-product-swatch-dot {
    box-shadow: inset 0 0 0 1px var(--lumo-contrast-20pct);
  }
  .foxy-product-radio:checked + .foxy-product-swatch .foxy-product-swatch-ring {
    border-color: ${optionSelected};
  }
  .foxy-product-radio:disabled + .foxy-product-swatch {
    cursor: not-allowed;
  }
  .foxy-product-radio:disabled + .foxy-product-swatch .foxy-product-swatch-ring {
    opacity: 0.4;
  }
  .foxy-product-stepper input {
    outline: none;
  }
  .foxy-product-stepper input:focus-visible {
    box-shadow: inset 0 0 0 2px var(--lumo-primary-color-50pct);
  }
  .foxy-product-stepper button:focus-visible {
    outline: none;
    box-shadow: inset 0 0 0 2px var(--lumo-primary-color-50pct);
  }

  .foxy-product-row {
    min-height: 3.25rem;
  }
  .foxy-product-row + .foxy-product-radio + .foxy-product-row {
    border-top: 1px solid var(--lumo-contrast-10pct);
  }
  .foxy-product-row::before {
    content: '';
    flex: none;
    box-sizing: border-box;
    width: 1.125rem;
    height: 1.125rem;
    border: 2px solid ${optionBorder};
    border-radius: 50%;
  }
  .foxy-product-radio:checked + .foxy-product-row {
    background: var(--lumo-contrast-5pct);
    font-weight: 500;
  }
  .foxy-product-radio:checked + .foxy-product-row::before {
    border: 0.375rem solid ${optionSelected};
  }
  .foxy-product-radio:focus-visible + .foxy-product-row {
    box-shadow: inset 0 0 0 2px var(--lumo-primary-color-50pct);
  }
  .foxy-product-radio:disabled + .foxy-product-row {
    color: var(--lumo-disabled-text-color);
    cursor: not-allowed;
  }
  .foxy-product-row-media {
    box-shadow: inset 0 0 0 1px var(--lumo-contrast-20pct);
  }
`);

export const linkStyles: CSSResult = css`
  :host {
    display: inline-block;
  }
  a.foxy-product-text-link[aria-disabled='true'] {
    text-decoration: none;
    cursor: not-allowed;
  }
  a.foxy-product-text-link:focus-visible {
    outline: none;
    box-shadow: 0 0 0 2px var(--lumo-primary-color-50pct);
  }
`;

export const tileStyles: CSSResult = css`
  :host {
    display: block;
    height: 100%;
    max-width: var(--_tile-width, 17.5rem);
  }
  .foxy-product-tile-media {
    aspect-ratio: var(--_image-ratio, 4 / 5);
  }
  .foxy-product-tile-no-photo {
    background: var(--lumo-contrast-5pct)
      url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='48' height='48' viewBox='0 0 24 24' fill='none' stroke='%239CA3AF' stroke-width='1.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='3' y='4' width='18' height='16' rx='2'/%3E%3Ccircle cx='8.5' cy='9.5' r='1.5'/%3E%3Cpath d='M21 15l-5-5-9 10'/%3E%3C/svg%3E")
      center no-repeat;
  }
  .foxy-product-tile-swatch {
    display: block;
    width: 0.875rem;
    height: 0.875rem;
    border-radius: 50%;
    box-shadow: inset 0 0 0 1px var(--lumo-contrast-20pct), 0 0 0 1px var(--lumo-base-color, #fff);
  }
  .foxy-product-tile-more {
    line-height: 0.875rem;
  }
  .foxy-product-name a:focus-visible {
    outline: none;
    box-shadow: 0 0 0 2px var(--lumo-primary-color-50pct);
  }
`;

export const collectionStyles: CSSResult = css`
  /* A tile fills its cell, and is square unless the page's image-ratio attribute says otherwise. */
  :host {
    --_image-ratio: 1 / 1;
  }
  foxy-product-tile {
    max-width: none;
  }
  .foxy-product-toolbar:empty,
  .foxy-product-status:empty,
  .foxy-product-more:empty {
    display: none;
  }
  /* A tile width, when the page sets one, takes the columns from the breakpoints. */
  :host([tile-width]) .foxy-product-grid {
    grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--_tile-width)), 1fr));
  }
  :host([tile-gap]) .foxy-product-grid {
    gap: var(--_tile-gap);
  }
`;

/** The merchant's description and sections are markdown: no classes to put utilities on. */
const prosePanel = (selector: string, headingSize: string): string => `
${selector} :is(h2, h3, h4, h5, h6) { color: var(--lumo-header-text-color); font-size: ${headingSize}; font-weight: 500; line-height: 1.3; }
${selector} :is(ul, ol) { margin: 0; padding-left: 1.25rem; list-style: revert; }
${selector} table { border-collapse: collapse; font-size: var(--lumo-font-size-s, 0.875rem); }
${selector} :is(th, td) { padding: 0.5rem 1rem; text-align: left; }
${selector} thead tr { background: ${panelBackground}; }
${selector} tbody tr { border-top: 1px solid ${panelDivider}; }
${selector} a { color: var(--lumo-primary-text-color); }
`;

export const pageStyles: CSSResult = unsafeCSS(`
:host([lg]) .foxy-product-main { grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); }
.foxy-product-gallery[hidden] + .foxy-product-info { grid-column: 1 / -1; max-width: 35rem; }
/* The element gives the frame the main photo's shape and width; a photo of
   another shape is fitted inside it. */
.foxy-product-hero img { max-height: ${PHOTO_MAX_HEIGHT}; }
.foxy-product-thumbs { display: grid; grid-template-columns: repeat(auto-fill, minmax(4rem, 1fr)); gap: var(--lumo-space-s, 0.5rem); }
.foxy-product-thumbs button { aspect-ratio: 1 / 1; }
.foxy-product-thumbs button[aria-current='true'] { border-color: var(--lumo-primary-color); }
.foxy-product-thumbs button:focus-visible { outline: none; box-shadow: 0 0 0 2px var(--lumo-primary-color-50pct); }
.foxy-product-chip { border-radius: 999px; }
a.foxy-product-chip:hover { border-color: var(--lumo-primary-color); color: var(--lumo-header-text-color); }
a.foxy-product-chip:focus-visible { outline: none; box-shadow: 0 0 0 2px var(--lumo-primary-color-50pct); }
.foxy-product-description { flex: 2 1 32rem; }
.foxy-product-details { flex: 1 1 18.75rem; }
${prosePanel('.foxy-product-description', 'var(--lumo-font-size-xl, 1.375rem)')}
/* Each label takes the width it needs, up to two fifths, so its value sits
   close by; every other row is tinted to lead the eye across. */
.foxy-product-detail-list { display: grid; grid-template-columns: fit-content(40%) minmax(0, 1fr); font-size: var(--lumo-font-size-s, 0.875rem); line-height: 1.45; }
.foxy-product-detail-list > div {
  display: grid; grid-column: 1 / -1; grid-template-columns: subgrid; gap: var(--lumo-space-m, 1rem); padding: 0.5rem 0.75rem; border-radius: var(--lumo-border-radius-s, 0.25em);
}
.foxy-product-detail-list > div:nth-child(odd) { background: ${panelBackground}; }
.foxy-product-sections[data-layout='accordion'] { padding-top: 0; padding-bottom: 0; }
${prosePanel('.foxy-product-panel', 'var(--lumo-font-size-l, 1.125rem)')}
/* The divider is a shadow inside the list, not its border: a tab's underline then covers it
   without reaching below the list, which would give the list something to scroll. */
.foxy-product-tablist { box-shadow: inset 0 -1px 0 ${panelDivider}; }
.foxy-product-tab[aria-selected='true'] { border-bottom-color: var(--lumo-primary-color); color: var(--lumo-header-text-color); }
.foxy-product-tab:focus-visible { outline: none; box-shadow: inset 0 0 0 2px var(--lumo-primary-color-50pct); }
.foxy-product-panel:focus-visible { outline: none; box-shadow: 0 0 0 2px var(--lumo-primary-color-50pct); }
.foxy-product-section + .foxy-product-section { border-top: 1px solid ${panelDivider}; }
.foxy-product-section summary::after {
  content: ''; flex: none; width: 0.75rem; height: 0.75rem; background-color: ${chevron}; transition: transform 0.15s;
  -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M1 1.5l5 5 5-5'/%3E%3C/svg%3E") center / contain no-repeat;
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M1 1.5l5 5 5-5'/%3E%3C/svg%3E") center / contain no-repeat;
}
.foxy-product-section[open] summary::after { transform: rotate(180deg); }
.foxy-product-section summary:focus-visible { outline: none; box-shadow: 0 0 0 2px var(--lumo-primary-color-50pct); }
.foxy-product-section .foxy-product-panel { padding-bottom: var(--lumo-space-m, 1rem); }
`);

/** Page and collection stand on a backdrop, which is transparent until a theme sets one. */
export const backdropStyles: CSSResult = unsafeCSS(`
:host {
  display: block; box-sizing: border-box; padding: var(--lumo-backdrop-padding, 0);
  border-radius: ${part(
    '--lumo-backdrop-border-radius',
    core('--lumo-border-radius-l')
  )}; background: var(--lumo-backdrop-background, transparent);
}
`);
