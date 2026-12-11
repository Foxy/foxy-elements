const chevron = (color: string): string =>
  `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' fill='none' stroke='%23${color}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M1 1.5l5 5 5-5'/%3E%3C/svg%3E")`;

/**
 * The themes, as the CSS variables each one sets. `bold` is the default
 * look: the value every variable has when no theme, store setting or page
 * CSS sets it, for the variables that have one such value. The stylesheet
 * is built from this, so the two can't differ.
 *
 * A `--foxy-theme-*` variable gives way to the store's saved setting and to
 * the element's attribute of the same name; a `--foxy-product-*` variable
 * is the value itself, and is also what a page's own CSS sets.
 */
export const themes = {
  bold: {
    '--foxy-theme-font': 'inherit',
    '--foxy-theme-text-color': '#111827',
    '--foxy-theme-button-color': '#111827',
    '--foxy-theme-button-text-color': '#FFFFFF',
    '--foxy-theme-button-radius': '8px',
    '--foxy-product-button-border': '0',
    '--foxy-product-button-font': 'inherit',
    '--foxy-product-button-weight': '600',
    '--foxy-product-button-tracking': '0',
    '--foxy-product-button-transform': 'none',
    '--foxy-product-radius': '8px',
    '--foxy-product-field-radius': '8px',
    '--foxy-product-accent-color': '#111827',
    '--foxy-product-on-accent-color': '#FFFFFF',
    '--foxy-product-body-color': '#1F2937',
    '--foxy-product-muted-color': '#6B7280',
    '--foxy-product-description-color': '#4B5563',
    '--foxy-product-border-color': '#D1D5DB',
    '--foxy-product-field-border-color': '#D1D5DB',
    '--foxy-product-divider-color': '#E5E7EB',
    '--foxy-product-surface-color': '#FFFFFF',
    '--foxy-product-panel-color': '#F3F4F6',
    '--foxy-product-header-color': '#F9FAFB',
    '--foxy-product-notice-color': '#B91C1C',
    '--foxy-product-success-color': '#15803D',
    '--foxy-product-card-border': '1px solid #E5E7EB',
    '--foxy-product-card-radius': '12px',
    '--foxy-product-card-shadow': 'none',
    '--foxy-product-card-bar': 'none',
    '--foxy-product-backdrop-color': 'transparent',
    '--foxy-product-backdrop-padding': '0',
    '--foxy-product-text-link-background': 'none',
    '--foxy-product-text-link-padding': '0',
    '--foxy-product-chevron': chevron('6B7280'),
  },
  // Square, type and space only: for a site that brings its own styling.
  // currentColor, not inherit: on a custom property, inherit takes the
  // parent's value of that property, so var() would fall through.
  plain: {
    '--foxy-theme-text-color': 'currentColor',
    '--foxy-theme-button-color': 'transparent',
    '--foxy-theme-button-text-color': 'currentColor',
    '--foxy-theme-button-radius': '0px',
    '--foxy-product-button-border': '1px solid currentColor',
    '--foxy-product-radius': '0px',
    '--foxy-product-field-radius': '0px',
    '--foxy-product-accent-color': 'currentColor',
    '--foxy-product-on-accent-color': 'currentColor',
    '--foxy-product-selected-color': 'transparent',
    '--foxy-product-body-color': 'currentColor',
    '--foxy-product-muted-color': 'currentColor',
    '--foxy-product-description-color': 'currentColor',
    '--foxy-product-border-color': 'currentColor',
    '--foxy-product-field-border-color': 'currentColor',
    '--foxy-product-divider-color': 'rgba(127, 127, 127, 0.35)',
    '--foxy-product-surface-color': 'transparent',
    '--foxy-product-panel-color': 'rgba(127, 127, 127, 0.14)',
    '--foxy-product-header-color': 'transparent',
    '--foxy-product-card-border': '0',
    '--foxy-product-card-radius': '0px',
    '--foxy-product-card-padding': '0px',
  },
  // Foxy's purple, under the unicorn's rainbow.
  foxy: {
    '--foxy-theme-text-color': '#2B1B3D',
    '--foxy-theme-button-color': '#5B2A86',
    '--foxy-theme-button-radius': '10px',
    '--foxy-product-accent-color': '#5B2A86',
    '--foxy-product-panel-color': '#F6F1FA',
    '--foxy-product-card-border': '1px solid #E9DDF3',
    '--foxy-product-card-radius': '14px',
    '--foxy-product-card-bar':
      'linear-gradient(90deg, #F2798F, #F6A45C, #F4D35E, #7BC67B, #5AA9E6, #9B6DD6)',
    '--foxy-product-card-shadow': '0 6px 24px rgba(91, 42, 134, 0.10)',
  },
  bookshop: {
    '--foxy-theme-font': 'Georgia, "Times New Roman", serif',
    '--foxy-theme-text-color': '#1B2A49',
    '--foxy-theme-button-color': '#1B365D',
    '--foxy-theme-button-radius': '0px',
    '--foxy-product-button-weight': '700',
    '--foxy-product-button-tracking': '0.06em',
    '--foxy-product-button-transform': 'uppercase',
    '--foxy-product-button-font': 'system-ui, sans-serif',
    '--foxy-product-radius': '0px',
    '--foxy-product-field-radius': '0px',
    '--foxy-product-accent-color': '#1B365D',
    '--foxy-product-card-radius': '0px',
    '--foxy-product-card-shadow': '0 2px 8px rgba(0, 0, 0, 0.12)',
  },
  soft: {
    '--foxy-theme-font': 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    '--foxy-theme-text-color': '#1F2937',
    '--foxy-theme-button-color': '#2563EB',
    '--foxy-theme-button-radius': '12px',
    '--foxy-product-radius': '14px',
    '--foxy-product-field-radius': '10px',
    '--foxy-product-accent-color': '#2563EB',
    '--foxy-product-card-border': '0',
    '--foxy-product-card-radius': '18px',
    '--foxy-product-card-shadow': '0 1px 3px rgba(0, 0, 0, 0.08), 0 8px 24px rgba(0, 0, 0, 0.06)',
  },
  market: {
    '--foxy-theme-font': 'Georgia, "Times New Roman", serif',
    '--foxy-theme-text-color': '#3B2F2F',
    '--foxy-theme-button-color': '#B45309',
    '--foxy-theme-button-radius': '999px',
    '--foxy-product-accent-color': '#92400E',
    '--foxy-product-surface-color': '#FFFDF9',
    '--foxy-product-panel-color': '#FAF5EE',
    '--foxy-product-border-color': '#E7DCCB',
    '--foxy-product-field-border-color': '#D9CBB5',
    '--foxy-product-divider-color': '#EDE3D3',
    '--foxy-product-card-border': '1px solid #E7DCCB',
  },
  // Dark on any page: every element brings its own dark background, and
  // the button an edge that shows on a white one.
  dark: {
    '--foxy-theme-text-color': '#F9FAFB',
    '--foxy-theme-button-color': '#F9FAFB',
    '--foxy-theme-button-text-color': '#111827',
    '--foxy-product-button-border': '1px solid #9CA3AF',
    '--foxy-product-backdrop-color': '#030712',
    '--foxy-product-backdrop-padding': '24px',
    '--foxy-product-text-link-background': '#111827',
    '--foxy-product-text-link-padding': '4px 10px',
    '--foxy-product-accent-color': '#F9FAFB',
    '--foxy-product-on-accent-color': '#111827',
    '--foxy-product-body-color': '#E5E7EB',
    '--foxy-product-muted-color': '#9CA3AF',
    '--foxy-product-description-color': '#D1D5DB',
    '--foxy-product-border-color': '#4B5563',
    '--foxy-product-field-border-color': '#4B5563',
    '--foxy-product-divider-color': '#374151',
    '--foxy-product-surface-color': '#111827',
    '--foxy-product-panel-color': '#1F2937',
    '--foxy-product-header-color': '#1F2937',
    '--foxy-product-disabled-color': '#374151',
    '--foxy-product-disabled-text-color': '#D1D5DB',
    '--foxy-product-disabled-opacity': '1',
    '--foxy-product-notice-color': '#FCA5A5',
    '--foxy-product-success-color': '#86EFAC',
    '--foxy-product-card-border': '1px solid #374151',
    '--foxy-product-chevron': chevron('D1D5DB'),
  },
} as const;

// Every theme sets only `--foxy-theme-*` and `--foxy-product-*` variables.
const check: Record<string, Record<`--foxy-${'theme' | 'product'}-${string}`, string>> = themes;
void check;

export type Theme = Exclude<keyof typeof themes, 'bold'>;
