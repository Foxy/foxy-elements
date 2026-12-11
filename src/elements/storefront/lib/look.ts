import { getJson, stripScheme } from './catalog';
import type { Theme } from './themes';

/**
 * The look a store saved for its product elements, as the public catalog
 * serves it. `null` means the store didn't set it.
 */
export interface StoreLook {
  /** Stock at or below this reads "Only N left"; 0 means nothing does. */
  lowStockThreshold: number;
  textColor: string | null;
  buttonColor: string | null;
  buttonTextColor: string | null;
  /** CSS pixels. */
  buttonRadius: number | null;
  buttonText: string | null;
  /** `inherit` is the page's own font. */
  font: 'inherit' | keyof typeof FONT_STACKS | null;
  customCss: string | null;
  /** The look of an element that has no `theme` attribute. */
  theme: Theme | null;
  /** Where a product's own page is, with `{sku}` in it. */
  productUrl: string | null;
  /** Whether the elements report to the page's Google Analytics. */
  analytics: boolean;
}

export const DEFAULT_LOOK: StoreLook = {
  lowStockThreshold: 5,
  textColor: null,
  buttonColor: null,
  buttonTextColor: null,
  buttonRadius: null,
  buttonText: null,
  font: null,
  customCss: null,
  theme: null,
  productUrl: null,
  analytics: false,
};

const FONT_STACKS = {
  system: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
};

const HEX_COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
// A path on the page's own site or a whole address, naming the product.
const PRODUCT_URL = /^(?:\/(?!\/)|https?:\/\/)[^\s<>"'\\\p{Cc}]*\{sku\}[^\s<>"'\\\p{Cc}]*$/u;

/** Where a store's look is served: beside its public catalog. */
export function lookUrl(store: string): string {
  return `https://${store}/s/products/store/settings`;
}

/**
 * Reads the endpoint's body, keeping only values of the shape the contract
 * allows. The body is untrusted: anything else becomes "not set".
 */
export function parseLook(body: unknown): StoreLook {
  const data = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const color = (value: unknown) =>
    typeof value === 'string' && HEX_COLOR.test(value) ? value : null;
  const threshold = data.low_stock_threshold;
  const radius = data.button_radius;
  const text = typeof data.button_text === 'string' ? data.button_text.trim() : '';
  const css = data.custom_css;
  const url = data.product_url;

  return {
    lowStockThreshold:
      Number.isInteger(threshold) && (threshold as number) >= 0
        ? (threshold as number)
        : DEFAULT_LOOK.lowStockThreshold,
    textColor: color(data.text_color),
    buttonColor: color(data.button_color),
    buttonTextColor: color(data.button_text_color),
    buttonRadius:
      Number.isInteger(radius) && (radius as number) >= 0 && (radius as number) <= 999
        ? (radius as number)
        : null,
    buttonText: text && text.length <= 40 && !/[<>\p{Cc}]/u.test(text) ? text : null,
    font:
      data.font === 'inherit' ||
      (typeof data.font === 'string' &&
        Object.prototype.hasOwnProperty.call(FONT_STACKS, data.font))
        ? (data.font as StoreLook['font'])
        : null,
    customCss: typeof css === 'string' && css.trim() && css.length <= 10000 ? css : null,
    theme: data.theme === 'dark' || data.theme === 'light' ? data.theme : null,
    productUrl: typeof url === 'string' && url.length <= 500 && PRODUCT_URL.test(url) ? url : null,
    analytics: data.analytics === true,
  };
}

const lookCache = new Map<string, Promise<StoreLook>>();

/**
 * The store's look, fetched once per store per page and shared by every
 * element. Never rejects: a store that can't be read gets the defaults.
 */
export function fetchLook(store: string): Promise<StoreLook> {
  let request = lookCache.get(store);
  if (!request) {
    request = getJson<unknown>(lookUrl(store)).then(parseLook, (error: unknown) => {
      console.warn(error);
      return DEFAULT_LOOK;
    });
    lookCache.set(store, request);
  }
  return request;
}

/** Forgets every fetched look. For tests and stories. */
export function clearLookCache(): void {
  lookCache.clear();
}

/** The event a page dispatches on `window` to set a store's settings itself. */
export const SETTINGS_EVENT = 'foxy-product-settings';

const lookWatchers = new Set<(store: string, look: StoreLook) => void>();

/**
 * Calls `callback` when the page replaces a store's settings with a
 * `foxy-product-settings` event. Returns an unsubscribe.
 */
export function watchLook(callback: (store: string, look: StoreLook) => void): () => void {
  lookWatchers.add(callback);
  return () => lookWatchers.delete(callback);
}

// Listened for from the start, so settings given before any element is on
// the page spare that store's request too.
window.addEventListener(SETTINGS_EVENT, event => {
  const detail = (event as CustomEvent<{ store?: unknown; settings?: unknown } | null>).detail;
  if (typeof detail?.store !== 'string' || !detail.store.trim()) return;
  const store = stripScheme(detail.store.trim());
  const look = parseLook(detail.settings);
  lookCache.set(store, Promise.resolve(look));
  lookWatchers.forEach(watcher => watcher(store, look));
});

const HEX_ALPHA = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** `#C9A66B` at `alpha`, as `rgba(…)`; `null` for anything that isn't a 3 or 6 digit hex colour. */
function withAlpha(color: string, alpha: number): string | null {
  const match = HEX_ALPHA.exec(color);
  if (!match) return null;
  const hex = match[1].length === 3 ? [...match[1]].map(digit => digit + digit).join('') : match[1];
  const [r, g, b] = [0, 2, 4].map(at => parseInt(hex.slice(at, at + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** The Lumo variables a primary colour sets: the colour, its focus ring and tint, and the accent text. */
function primaryVariables(color: string): Record<string, string> {
  const ring = withAlpha(color, 0.5);
  const tint = withAlpha(color, 0.1);
  return {
    '--lumo-primary-color': color,
    ...(ring && tint
      ? { '--lumo-primary-color-50pct': ring, '--lumo-primary-color-10pct': tint }
      : {}),
    '--lumo-primary-text-color': color,
  };
}

/** The Lumo variables a store's look sets; a value the store didn't set sets none. */
function lookVariables(look: StoreLook | undefined): Record<string, string> {
  const variables: Record<string, string> = {};
  if (!look) return variables;
  if (look.textColor) {
    variables['--lumo-header-text-color'] = look.textColor;
    variables['--lumo-body-text-color'] = look.textColor;
  }
  if (look.buttonColor) Object.assign(variables, primaryVariables(look.buttonColor));
  if (look.buttonTextColor) variables['--lumo-primary-contrast-color'] = look.buttonTextColor;
  if (look.buttonRadius !== null) variables['--lumo-border-radius'] = `${look.buttonRadius}px`;
  if (look.font && look.font !== 'inherit')
    variables['--lumo-font-family'] = FONT_STACKS[look.font];
  return variables;
}

/** The look attributes that set Lumo variables, and the attributes that don't (see `LOOK_ATTRIBUTES`). */
function attributeVariables(element: HTMLElement): Record<string, string> {
  const variables: Record<string, string> = {};
  const read = (attribute: string) => element.getAttribute(attribute)?.trim() ?? '';
  const pixels = (value: string) => (/^\d+(\.\d+)?$/.test(value) ? `${value}px` : value);

  const font = read('font');
  if (font && font !== 'inherit') {
    variables['--lumo-font-family'] = Object.prototype.hasOwnProperty.call(FONT_STACKS, font)
      ? FONT_STACKS[font as keyof typeof FONT_STACKS]
      : font;
  }
  const text = read('text-color');
  if (text) {
    variables['--lumo-header-text-color'] = text;
    variables['--lumo-body-text-color'] = text;
  }
  const button = read('button-color');
  if (button) Object.assign(variables, primaryVariables(button));
  const onButton = read('button-text-color');
  if (onButton) variables['--lumo-primary-contrast-color'] = onButton;
  const radius = read('button-radius');
  if (radius) variables['--lumo-border-radius'] = pixels(radius);
  const accent = read('accent-color');
  if (accent) variables['--lumo-primary-text-color'] = accent;
  const width = read('tile-width');
  if (width) variables['--_tile-width'] = pixels(width);
  const gap = read('tile-gap');
  if (gap) variables['--_tile-gap'] = pixels(gap);
  const ratio = read('image-ratio');
  if (ratio) variables['--_image-ratio'] = ratio;
  return variables;
}

const looks = new WeakMap<HTMLElement, StoreLook>();
const managed = new WeakMap<HTMLElement, Set<string>>();

/** Writes the store's look, then the element's look attributes over it, as inline variables. */
function writeVariables(element: HTMLElement): void {
  const variables = { ...lookVariables(looks.get(element)), ...attributeVariables(element) };
  const before = managed.get(element) ?? new Set<string>();
  before.forEach(name => {
    if (!(name in variables)) element.style.removeProperty(name);
  });
  Object.entries(variables).forEach(([name, value]) => element.style.setProperty(name, value));
  managed.set(element, new Set(Object.keys(variables)));
}

/**
 * Puts the store's look on the element as Lumo variables: its text colour,
 * button colour (and the tints and accent text derived from a hex one),
 * button text colour, button radius and font. A look attribute on the
 * element wins over the store's value. A dark theme and the page's own font
 * are attributes on the element, for the stylesheet to use when the element
 * names no `theme` or `font` itself.
 */
export function applyLook(element: HTMLElement, store: string, look: StoreLook): void {
  looks.set(element, look);
  // The page's font is a rule in the stylesheet: `inherit` in a variable
  // would mean the variable's own inherited value.
  if (look.font === 'inherit') element.dataset.foxyStoreFont = 'inherit';
  else delete element.dataset.foxyStoreFont;
  if (look.theme === 'dark') element.dataset.foxyStoreTheme = 'dark';
  else delete element.dataset.foxyStoreTheme;
  writeVariables(element);
  applyCustomCss(store, look.customCss);
}

/**
 * The merchant's CSS, once per store in the document's head, as the text of a
 * `<style>` at the end of it, so it comes after the elements' own stylesheet.
 * It isn't scoped: it applies to the page like the merchant's other CSS.
 */
export function applyCustomCss(store: string, css: string | null): void {
  const target = document.head;
  let style = [...target.querySelectorAll<HTMLStyleElement>('style[data-foxy-store-css]')].find(
    candidate => candidate.dataset.foxyStoreCss === store
  );
  if (!css) {
    style?.remove();
    return;
  }
  if (!style) {
    style = document.createElement('style');
    style.dataset.foxyStoreCss = store;
    target.append(style);
  }
  if (style.textContent !== css) style.textContent = css;
}

/** Attributes that set the look for one element. */
export const LOOK_ATTRIBUTES: string[] = [
  'font',
  'text-color',
  'button-color',
  'button-text-color',
  'button-radius',
  'accent-color',
  'tile-width',
  'tile-gap',
  'image-ratio',
];

/** Copies the look attributes onto the element as inline variables, over the store's look. */
export function syncLookAttributes(element: HTMLElement): void {
  writeVariables(element);
}

/** A product's own page: `pattern` with `{sku}` filled in. `null` without a pattern. */
export function productPageHref(pattern: string, product: { sku: string }): string | null {
  const trimmed = pattern.trim();
  return trimmed ? trimmed.split('{sku}').join(encodeURIComponent(product.sku)) : null;
}
