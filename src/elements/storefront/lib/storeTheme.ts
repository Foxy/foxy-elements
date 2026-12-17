export interface StoreTheme {
  tokens: Record<string, string>;
  customCss: string | null;
}

const MAX_TOKENS = 100;
const TOKEN_NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const TOKEN_NAME_MAX_LENGTH = 64;
const TOKEN_VALUE_MAX_LENGTH = 600;
const CUSTOM_CSS_MAX_LENGTH = 10000;

// The server applies the same limits before it serves a theme. They are checked again here so a
// body that didn't come from it can't change anything outside a declaration.
// A value must stay inside one declaration, so anything that ends it or opens a rule, comment or tag is refused.
const TOKEN_VALUE_FORBIDDEN = [
  /[;{}<>\\]/,
  /\/\*|\*\//,
  // eslint-disable-next-line no-control-regex
  /[\x00-\x1F\x7F\x85\u2028\u2029]/,
  /^(?:inherit|initial|unset|revert|revert-layer)$/i,
  /@import/i,
  /expression\s*\(/i,
  /javascript\s*:/i,
  /vbscript\s*:/i,
  /data\s*:\s*text\/html/i,
  /-moz-binding/i,
  /behavior\s*:/i,
];

const CUSTOM_CSS_FORBIDDEN = [
  /\\/,
  /<\//,
  /<script/i,
  /<!--|-->/,
  /@import/i,
  /expression\s*\(/i,
  /javascript\s*:/i,
  /vbscript\s*:/i,
  /data\s*:\s*text\/html/i,
  /-moz-binding/i,
  /behavior\s*:/i,
  // eslint-disable-next-line no-control-regex
  /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/,
];

/** Shared by every caller, so it is frozen. */
export const EMPTY_STORE_THEME: StoreTheme = Object.freeze({
  tokens: Object.freeze({}) as Record<string, string>,
  customCss: null,
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// A paren or quote left open would swallow the declarations and rules that follow the token in the stylesheet.
const isBalanced = (value: string): boolean => {
  let depth = 0;
  let quote: string | null = null;
  for (const char of value) {
    if (quote) {
      if (char === quote) quote = null;
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === '(') {
      depth++;
    } else if (char === ')' && --depth < 0) {
      return false;
    }
  }
  return depth === 0 && quote === null;
};

// A UTF-16 length over twice the limit is over it in code points too, so a huge string is never spread.
const withinLength = (value: string, max: number): boolean =>
  value.length <= max * 2 && [...value].length <= max;

const tokenValue = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || !withinLength(trimmed, TOKEN_VALUE_MAX_LENGTH)) return null;
  return TOKEN_VALUE_FORBIDDEN.some(pattern => pattern.test(trimmed)) || !isBalanced(trimmed)
    ? null
    : trimmed;
};

/**
 * Reads a theme as the public settings serve it. An invalid token or
 * `custom_css` is dropped and the rest is kept.
 */
export function parseStoreTheme(body: unknown): StoreTheme {
  let source = body;
  if (typeof source === 'string') {
    try {
      source = JSON.parse(source);
    } catch {
      return EMPTY_STORE_THEME;
    }
  }
  if (!isRecord(source)) return EMPTY_STORE_THEME;

  const tokens: Record<string, string> = {};
  if (isRecord(source.tokens)) {
    let count = 0;
    for (const [name, value] of Object.entries(source.tokens)) {
      if (count >= MAX_TOKENS) break;
      const clean = tokenValue(value);
      if (name.length > TOKEN_NAME_MAX_LENGTH || !TOKEN_NAME.test(name) || clean === null) continue;
      tokens[name] = clean;
      count++;
    }
  }

  const css = source.custom_css;
  const customCss =
    typeof css === 'string' &&
    css.length > 0 &&
    withinLength(css, CUSTOM_CSS_MAX_LENGTH) &&
    !CUSTOM_CSS_FORBIDDEN.some(pattern => pattern.test(css))
      ? css
      : null;

  return { tokens, customCss };
}

const HEX_ALPHA = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** `#C9A66B` at `alpha`, as `rgba(…)`; `null` for anything that isn't a 3 or 6 digit hex colour. */
export function withAlpha(color: string, alpha: number): string | null {
  const match = HEX_ALPHA.exec(color);
  if (!match) return null;
  const hex = match[1].length === 3 ? [...match[1]].map(digit => digit + digit).join('') : match[1];
  const [r, g, b] = [0, 2, 4].map(at => parseInt(hex.slice(at, at + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** The Lumo variables a primary colour sets: the colour, its focus ring and tint, and the accent text. */
export function primaryVariables(color: string): Record<string, string> {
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

/**
 * The border radius, at most half the tallest Lumo control: past that a control is already a pill,
 * and Lumo adds part of the radius to its buttons' and fields' side padding, so a pill written as
 * 999px would push their content out of the element.
 */
export function cappedRadius(value: string): string {
  return `min(${value}, calc(var(--lumo-size-l, 2.75rem) / 2))`;
}

// Not inside a collection: its tiles take the collection's theme through inheritance, and `:where`
// keeps the rule at zero specificity so an element's own attributes and the merchant's CSS win.
// Dialog windows and dropdown menus sit outside the element they open from: they get
// `store-theme` from it while open (see `shareStoreTheme`).
export const STORE_THEME_SELECTOR =
  ':where(:is(foxy-product-link, foxy-product-form, foxy-product-tile, foxy-product-page, foxy-product-collection, foxy-customer-portal, foxy-donation, foxy-items-form, foxy-theme-preview, foxy-dialog-window, vaadin-select-overlay)[store-theme]:not(foxy-product-collection *))';

/** The stylesheet for a theme; `''` when it has nothing to say. */
export function storeThemeCss(theme: StoreTheme): string {
  const variables: Record<string, string> = {};
  Object.entries(theme.tokens).forEach(([name, value]) => {
    variables[`--lumo-${name}`] = value;
  });

  const radius = variables['--lumo-border-radius'];
  if (radius) variables['--lumo-border-radius'] = cappedRadius(radius);

  // Derived only from a colour they can be computed from, and never over a token the store set.
  const primary = theme.tokens['primary-color'];
  if (primary && withAlpha(primary, 1)) {
    Object.entries(primaryVariables(primary)).forEach(([name, value]) => {
      if (!(name in variables)) variables[name] = value;
    });
  }

  const declarations = Object.entries(variables).map(([name, value]) => `  ${name}: ${value};`);
  const rule = declarations.length
    ? `${STORE_THEME_SELECTOR} {\n${declarations.join('\n')}\n}`
    : '';
  return [rule, theme.customCss].filter(Boolean).join('\n');
}

/**
 * The store's theme, as the text of one `<style>` at the end of the document's
 * head, so it comes after the elements' own stylesheet. Text only: the CSS is
 * never parsed as markup.
 */
export function applyStoreTheme(store: string, theme: StoreTheme): void {
  const target = document.head;
  const css = storeThemeCss(theme);
  let style = [...target.querySelectorAll<HTMLStyleElement>('style[data-foxy-store-theme]')].find(
    candidate => candidate.dataset.foxyStoreTheme === store
  );
  if (!css) {
    style?.remove();
    return;
  }
  if (!style) {
    style = document.createElement('style');
    style.dataset.foxyStoreTheme = store;
  }
  // Appending an attached node moves it, which keeps it last if another style arrived since.
  if (target.lastElementChild !== style) target.append(style);
  if (style.textContent !== css) style.textContent = css;
}
