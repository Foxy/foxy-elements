export const FONT_FAMILY =
  '-apple-system, BlinkMacSystemFont, "Roboto", "Segoe UI", Helvetica, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"';

const SHARED = {
  // Tailwind's fallbacks, which apply on a page without Lumo's style module.
  '--lumo-border-radius-s': '0.25em',
  '--lumo-border-radius': '0.5em',
  '--lumo-border-radius-l': '0.75em',
  '--lumo-font-family': FONT_FAMILY,
  '--lumo-size-m': '2.25rem',
  '--lumo-space-m': '1rem',
};

/**
 * The second layer: what each part reads before it falls back to a core
 * token, which is how a theme's colours reach every part. The elements write
 * these as nested `var()` fallbacks where they use them, so no style
 * rule defines them.
 */
const PARTS = {
  '--lumo-button-border': 'none',
  '--lumo-button-font-family': 'var(--lumo-font-family)',
  '--lumo-button-font-weight': '500',
  '--lumo-button-letter-spacing': 'normal',
  '--lumo-button-text-transform': 'none',
  '--lumo-button-size': 'var(--lumo-size-m)',
  '--lumo-button-disabled-background': 'var(--lumo-contrast-5pct)',
  '--lumo-button-disabled-opacity': '1',
  '--lumo-card-background': 'var(--lumo-base-color)',
  '--lumo-card-border': '1px solid var(--lumo-contrast-10pct)',
  '--lumo-card-border-radius': 'var(--lumo-border-radius-l)',
  '--lumo-card-box-shadow': 'none',
  '--lumo-card-padding': 'var(--lumo-space-l)',
  '--lumo-card-accent-bar': 'none',
  '--lumo-field-background': 'var(--lumo-base-color)',
  '--lumo-field-border-color': 'var(--lumo-contrast-20pct)',
  '--lumo-field-border-radius': 'var(--lumo-border-radius-s)',
  '--lumo-field-chevron-color': 'var(--lumo-tertiary-text-color)',
  '--lumo-text-field-size': 'var(--lumo-size-m)',
  '--lumo-option-border-color': 'var(--lumo-contrast-20pct)',
  '--lumo-option-selected-color': 'var(--lumo-primary-color)',
  '--lumo-option-selected-text-color': 'var(--lumo-primary-contrast-color)',
  '--lumo-panel-background': 'var(--lumo-contrast-5pct)',
  '--lumo-panel-header-background': 'transparent',
  '--lumo-panel-divider-color': 'var(--lumo-contrast-10pct)',
  '--lumo-description-text-color': 'var(--lumo-body-text-color)',
  '--lumo-price-text-color': 'var(--lumo-header-text-color)',
  '--lumo-list-price-text-color': 'var(--lumo-secondary-text-color)',
  '--lumo-backdrop-background': 'transparent',
  '--lumo-backdrop-padding': '0',
  '--lumo-backdrop-border-radius': 'var(--lumo-border-radius-l)',
};

/**
 * The Lumo variables a store or a page can set on the product elements,
 * with each theme's value: the core tokens, then the part tokens. `light`
 * is Lumo's default look, which the elements show unless they are told
 * otherwise. Part tokens are the same in both: they follow the core ones.
 */
export const themes = {
  light: {
    '--lumo-base-color': '#FFF',
    '--lumo-header-text-color': 'hsl(214, 35%, 15%)',
    '--lumo-body-text-color': 'hsla(214, 40%, 16%, 0.94)',
    '--lumo-secondary-text-color': 'hsla(214, 42%, 18%, 0.72)',
    '--lumo-tertiary-text-color': 'hsla(214, 45%, 20%, 0.5)',
    '--lumo-disabled-text-color': 'hsla(214, 50%, 22%, 0.26)',
    '--lumo-primary-color': 'hsl(214, 90%, 52%)',
    '--lumo-primary-color-50pct': 'hsla(214, 90%, 52%, 0.5)',
    '--lumo-primary-color-10pct': 'hsla(214, 90%, 52%, 0.1)',
    '--lumo-primary-contrast-color': '#FFF',
    '--lumo-primary-text-color': 'hsl(214, 90%, 52%)',
    '--lumo-contrast-5pct': 'hsla(214, 61%, 25%, 0.05)',
    '--lumo-contrast-10pct': 'hsla(214, 57%, 24%, 0.1)',
    '--lumo-contrast-20pct': 'hsla(214, 53%, 23%, 0.16)',
    '--lumo-error-text-color': 'hsl(3, 92%, 53%)',
    '--lumo-success-text-color': 'hsl(145, 100%, 32%)',
    ...SHARED,
    ...PARTS,
  },
  dark: {
    '--lumo-base-color': 'hsl(214, 35%, 21%)',
    '--lumo-header-text-color': 'hsl(214, 100%, 98%)',
    '--lumo-body-text-color': 'hsla(214, 96%, 96%, 0.9)',
    '--lumo-secondary-text-color': 'hsla(214, 87%, 92%, 0.7)',
    '--lumo-tertiary-text-color': 'hsla(214, 78%, 88%, 0.5)',
    '--lumo-disabled-text-color': 'hsla(214, 69%, 84%, 0.32)',
    '--lumo-primary-color': 'hsl(214, 86%, 55%)',
    '--lumo-primary-color-50pct': 'hsla(214, 86%, 55%, 0.5)',
    '--lumo-primary-color-10pct': 'hsla(214, 90%, 63%, 0.1)',
    '--lumo-primary-contrast-color': '#FFF',
    '--lumo-primary-text-color': 'hsl(214, 100%, 70%)',
    '--lumo-contrast-5pct': 'hsla(214, 65%, 85%, 0.06)',
    '--lumo-contrast-10pct': 'hsla(214, 60%, 80%, 0.14)',
    '--lumo-contrast-20pct': 'hsla(214, 64%, 82%, 0.23)',
    '--lumo-error-text-color': 'hsl(3, 100%, 67%)',
    '--lumo-success-text-color': 'hsl(145, 85%, 47%)',
    ...SHARED,
    ...PARTS,
  },
};

export type Theme = keyof typeof themes;
