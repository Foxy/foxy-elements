import { expect } from '@open-wc/testing';
import {
  applyStoreTheme,
  EMPTY_STORE_THEME,
  parseStoreTheme,
  STORE_THEME_SELECTOR,
  storeThemeCss,
} from './storeTheme';

const styles = (store: string) =>
  [...document.head.querySelectorAll('style[data-foxy-store-theme]')].filter(
    style => (style as HTMLElement).dataset.foxyStoreTheme === store
  );

describe('parseStoreTheme', () => {
  const valid = {
    tokens: { 'base-color': '#121212', 'button-border': '3px solid #FFF4D6' },
    custom_css: 'foxy-product-tile { gap: 0.75rem }',
  };

  it('keeps valid tokens and CSS', () => {
    expect(parseStoreTheme(valid)).to.deep.equal({
      tokens: valid.tokens,
      customCss: valid.custom_css,
    });
  });

  it('returns the empty theme for a body of the wrong shape', () => {
    [null, undefined, 'not json', [], 42, { tokens: [] }, { tokens: 'x' }].forEach(body => {
      expect(parseStoreTheme(body)).to.deep.equal(EMPTY_STORE_THEME);
    });
  });

  it('drops invalid names and values and keeps the rest', () => {
    const result = parseStoreTheme({
      tokens: {
        '--lumo-base-color': '#121212',
        'Base-Color': '#121212',
        ['a'.repeat(65)]: '#121212',
        'escape-rule': 'red; } body { display: none',
        'escape-style': 'red</style>',
        'keyword': 'inherit',
        'script-url': 'url(javascript:alert(1))',
        'empty': '',
        'too-long': 'x'.repeat(601),
        'not-text': 5,
        'accent-color': '#C9A66B80',
      },
    });
    expect(result.tokens).to.deep.equal({ 'accent-color': '#C9A66B80' });
  });

  it('keeps only the first 100 valid tokens of 120', () => {
    const tokens: Record<string, string> = {};
    for (let i = 0; i < 120; i++) tokens[`token-${i}`] = '#fff';
    const names = Object.keys(parseStoreTheme({ tokens }).tokens);
    expect(names).to.have.length(100);
    expect(names[0]).to.equal('token-0');
    expect(names[99]).to.equal('token-99');
  });

  it('drops custom_css over 10,000 characters and keeps tokens', () => {
    const result = parseStoreTheme({ ...valid, custom_css: 'a'.repeat(10001) });
    expect(result).to.deep.equal({ tokens: valid.tokens, customCss: null });
  });

  it('drops custom_css with a forbidden pattern and keeps tokens', () => {
    const result = parseStoreTheme({ ...valid, custom_css: '<script>alert(1)</script>' });
    expect(result).to.deep.equal({ tokens: valid.tokens, customCss: null });
  });

  it('turns an empty or non-string custom_css into null', () => {
    expect(parseStoreTheme({ custom_css: '' }).customCss).to.equal(null);
    expect(parseStoreTheme({ custom_css: 5 }).customCss).to.equal(null);
  });

  it('trims token values', () => {
    expect(parseStoreTheme({ tokens: { 'base-color': ' #fff ' } }).tokens).to.deep.equal({
      'base-color': '#fff',
    });
  });

  it('keeps balanced values', () => {
    [
      'calc(100% - (2 * 4px))',
      '"Inter", sans-serif',
      `'it"s'`,
      'url("https://cdn.example.com/a.png")',
      'url("a(b")',
    ].forEach(value => {
      expect(parseStoreTheme({ tokens: { x: value } }).tokens).to.deep.equal({ x: value });
    });
  });

  it('drops unbalanced values', () => {
    ['calc(', 'a)', '(a))(', "'abc", '"x', `"a'`].forEach(value => {
      expect(parseStoreTheme({ tokens: { x: value } }).tokens).to.deep.equal({});
    });
  });

  it('drops values that leave their declaration', () => {
    [
      'a;b',
      'a{',
      'a}',
      'a<b',
      'a>b',
      'a\\b',
      'a/*b',
      'a*/b',
      'a\tb',
      'a\nb',
      'a\u0085b',
      'a\u2028b',
      'a\u2029b',
      '@import x',
      'EXPRESSION(1)',
      'javascript:x',
      'vbscript:x',
      'data:text/html,x',
      '-moz-binding:x',
      'behavior: x',
      'initial',
      'unset',
      'revert',
      'revert-layer',
      'INHERIT',
    ].forEach(value => {
      expect(parseStoreTheme({ tokens: { x: value, ok: '#fff' } }).tokens).to.deep.equal({
        ok: '#fff',
      });
    });
  });

  it('drops names that are not lowercase words', () => {
    const tokens = JSON.parse('{"a_b":"#fff","__proto__":"#fff","ok":"#fff"}');
    expect(parseStoreTheme({ tokens }).tokens).to.deep.equal({ ok: '#fff' });
  });

  it('shares a frozen empty theme', () => {
    expect(Object.isFrozen(EMPTY_STORE_THEME)).to.equal(true);
    expect(Object.isFrozen(EMPTY_STORE_THEME.tokens)).to.equal(true);
  });
});

describe('storeThemeCss', () => {
  it('is empty for an empty theme', () => {
    expect(storeThemeCss(EMPTY_STORE_THEME)).to.equal('');
  });

  it('sets each token as a Lumo variable and derives the primary colour variables', () => {
    const css = storeThemeCss({ tokens: { 'primary-color': '#FF7A2E' }, customCss: null });
    expect(css.startsWith(STORE_THEME_SELECTOR)).to.equal(true);
    expect(css).to.contain('--lumo-primary-color: #FF7A2E;');
    expect(css).to.contain('--lumo-primary-color-10pct: rgba(255, 122, 46, 0.1);');
    expect(css).to.contain('--lumo-primary-color-50pct: rgba(255, 122, 46, 0.5);');
    expect(css).to.contain('--lumo-primary-text-color: #FF7A2E;');
  });

  it('leaves out a derived variable the theme sets itself', () => {
    const css = storeThemeCss({
      tokens: { 'primary-color': '#FF7A2E', 'primary-text-color': '#111' },
      customCss: null,
    });
    expect(css).to.contain('--lumo-primary-text-color: #111;');
    expect(css).to.not.contain('--lumo-primary-text-color: #FF7A2E;');
  });

  it('derives nothing from a primary colour that is not a hex colour', () => {
    const css = storeThemeCss({ tokens: { 'primary-color': 'tomato' }, customCss: null });
    expect(css).to.not.contain('10pct');
  });

  it('caps the border radius at half the tallest control, past which it rounds no further', () => {
    const css = storeThemeCss({ tokens: { 'border-radius': '999px' }, customCss: null });
    expect(css).to.contain(
      '--lumo-border-radius: min(999px, calc(var(--lumo-size-l, 2.75rem) / 2));'
    );
  });

  it('appends the merchant CSS after the token rule', () => {
    const css = storeThemeCss({ tokens: { 'base-color': '#fff' }, customCss: 'a { b: c }' });
    expect(css.endsWith('a { b: c }')).to.equal(true);
  });
});

describe('applyStoreTheme', () => {
  const store = 'theme-test.example.com';
  const mounted: HTMLElement[] = [];
  const mount = (html: string) => {
    const host = document.createElement('div');
    host.innerHTML = html;
    document.body.append(host);
    mounted.push(host);
    return host;
  };

  afterEach(() => {
    applyStoreTheme(store, EMPTY_STORE_THEME);
    mounted.splice(0).forEach(host => host.remove());
  });

  it('themes an element with store-theme and not one without', () => {
    applyStoreTheme(store, { tokens: { 'base-color': '#121212' }, customCss: null });
    const host = mount(
      '<foxy-donation store-theme></foxy-donation><foxy-donation></foxy-donation>'
    );
    const [themed, plain] = [...host.children];
    expect(getComputedStyle(themed).getPropertyValue('--lumo-base-color').trim()).to.equal(
      '#121212'
    );
    expect(getComputedStyle(plain).getPropertyValue('--lumo-base-color').trim()).to.equal('');
  });

  it('themes a dialog window with store-theme and not one without', () => {
    const host = mount(
      '<foxy-dialog-window store-theme></foxy-dialog-window><foxy-dialog-window></foxy-dialog-window>'
    );
    const [themed, plain] = [...host.children];
    expect(themed.matches(STORE_THEME_SELECTOR)).to.equal(true);
    expect(plain.matches(STORE_THEME_SELECTOR)).to.equal(false);
  });

  it('themes a dropdown menu with store-theme and not one without', () => {
    const host = mount(
      '<vaadin-select-overlay store-theme></vaadin-select-overlay><vaadin-select-overlay></vaadin-select-overlay>'
    );
    const [themed, plain] = [...host.children];
    expect(themed.matches(STORE_THEME_SELECTOR)).to.equal(true);
    expect(plain.matches(STORE_THEME_SELECTOR)).to.equal(false);
  });

  it('themes a theme preview with store-theme', () => {
    const host = mount('<foxy-theme-preview store-theme></foxy-theme-preview>');
    expect(host.firstElementChild!.matches(STORE_THEME_SELECTOR)).to.equal(true);
  });

  it('does not match a tile inside a collection', () => {
    const host = mount(
      '<foxy-product-collection store-theme><foxy-product-tile store-theme></foxy-product-tile></foxy-product-collection>'
    );
    const tile = host.querySelector('foxy-product-tile')!;
    expect(tile.matches(STORE_THEME_SELECTOR)).to.equal(false);
    expect(host.firstElementChild!.matches(STORE_THEME_SELECTOR)).to.equal(true);
  });

  it('leaves one style after two applies for a store', () => {
    const theme = { tokens: { 'base-color': '#121212' }, customCss: null };
    applyStoreTheme(store, theme);
    applyStoreTheme(store, theme);
    expect(styles(store)).to.have.length(1);
  });

  it('rewrites the text when the theme changes', () => {
    applyStoreTheme(store, { tokens: { 'base-color': '#121212' }, customCss: null });
    applyStoreTheme(store, { tokens: { 'base-color': '#ffffff' }, customCss: null });
    expect(styles(store)).to.have.length(1);
    expect(styles(store)[0].textContent).to.contain('#ffffff');
  });

  it('keeps the style last in the head', () => {
    applyStoreTheme(store, { tokens: { 'base-color': '#121212' }, customCss: null });
    expect(document.head.lastElementChild).to.equal(styles(store)[0]);
  });

  it('removes the style for an empty theme', () => {
    applyStoreTheme(store, { tokens: { 'base-color': '#121212' }, customCss: null });
    applyStoreTheme(store, EMPTY_STORE_THEME);
    expect(styles(store)).to.have.length(0);
  });

  it('writes the CSS as text, never as markup', () => {
    applyStoreTheme(store, { tokens: {}, customCss: 'a::after { content: "<b>x</b>" }' });
    expect(styles(store)[0].children).to.have.length(0);
  });
});
