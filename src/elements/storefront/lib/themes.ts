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
 * The Lumo variables a store or a page can set on the product elements,
 * with each theme's value. `light` is Lumo's default look, which the
 * elements show unless they are told otherwise.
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
  },
};

export type Theme = keyof typeof themes;
