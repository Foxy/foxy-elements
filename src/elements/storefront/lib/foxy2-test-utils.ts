import { expect } from '@open-wc/testing';
import type { Foxy2Global } from './catalog';

/**
 * Listens the way 2.0's `foxycart.js` does: jQuery's
 * `$('body').on(type, selector, handler)`, which walks from `event.target`
 * up through `parentNode` to `body`, running the handler for each ancestor
 * matching the selector. It prevents the default, as 2.0 does when it takes
 * over an add. Returns the elements it matched.
 */
export function listenLikeFoxy2(store: string): {
  clicked: HTMLAnchorElement[];
  submitted: HTMLFormElement[];
  stop(): void;
} {
  const clicked: HTMLAnchorElement[] = [];
  const submitted: HTMLFormElement[] = [];

  const delegate =
    <T extends Element>(selector: string, into: T[]) =>
    (event: Event) => {
      for (
        let node = event.target as Node | null;
        node && node !== document.body;
        node = node.parentNode
      ) {
        if (node instanceof Element && node.matches(selector)) {
          into.push(node as T);
          event.preventDefault();
        }
      }
    };

  const onClick = delegate<HTMLAnchorElement>(`a[href*="${store}/cart"]`, clicked);
  const onSubmit = delegate<HTMLFormElement>(`form[action*="${store}/cart"]`, submitted);
  document.body.addEventListener('click', onClick);
  document.body.addEventListener('submit', onSubmit);

  return {
    clicked,
    submitted,
    stop() {
      document.body.removeEventListener('click', onClick);
      document.body.removeEventListener('submit', onSubmit);
    },
  };
}

/** Waits for pending fetches and renders. */
export async function settle(ms = 20): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, ms));
}

/** Sets `window.FC` as 2.0's `foxycart.js` leaves it. Remove it with `clearFoxy2`. */
export function setFoxy2(value: Foxy2Global): void {
  (window as unknown as { FC?: Foxy2Global }).FC = value;
}

export function clearFoxy2(): void {
  delete (window as unknown as { FC?: unknown }).FC;
}

export interface RecordedSubmit {
  action: string;
  method: string;
  /** `name=value` for each field, in order. */
  fields: string[];
  /** Whether the form was a direct child of `body` when it was submitted. */
  inBody: boolean;
  /** Whether every field was a hidden input. */
  allHidden: boolean;
  form: HTMLFormElement;
}

/**
 * Records every form submitted to the page, then stops the page from
 * following it. Listens on `document` in the capture phase, so it sees a
 * submit before any other handler. A form inside a shadow root does not
 * reach it: `submit` doesn't cross shadow boundaries.
 */
export function recordSubmits(): { submits: RecordedSubmit[]; stop(): void } {
  const submits: RecordedSubmit[] = [];
  const onSubmit = (event: Event) => {
    const form = event.target as HTMLFormElement;
    submits.push({
      action: form.action,
      method: form.method,
      fields: Array.from(new FormData(form), ([name, value]) => `${name}=${value}`),
      inBody: form.parentElement === document.body,
      allHidden: Array.from(form.elements).every(
        field => (field as HTMLInputElement).type === 'hidden'
      ),
      form,
    });
    event.preventDefault();
  };
  document.addEventListener('submit', onSubmit, true);
  return { submits, stop: () => document.removeEventListener('submit', onSubmit, true) };
}

interface Updatable {
  updateComplete: Promise<unknown>;
}

/**
 * Puts `markup` in the page and returns the first element matching
 * `selector`, once it has rendered. The wrapper is removed by `unmount`.
 */
export async function mountHtml<T extends HTMLElement & Updatable>(
  markup: string,
  selector: string
): Promise<T> {
  const wrapper = document.createElement('div');
  wrapper.dataset.testMount = '';
  wrapper.innerHTML = markup;
  document.body.append(wrapper);
  const element = wrapper.querySelector<T>(selector)!;
  await element.updateComplete;
  return element;
}

/** The URL `window.fetch` was called with: storefront elements pass a `Request`. */
export function requestUrl(input: RequestInfo | URL): string {
  return input instanceof Request ? input.url : String(input);
}

export function unmount(): void {
  document.body.innerHTML = '';
}

/** Chooses `value` in a drop-down, as a shopper does. */
export async function choose(
  host: Updatable,
  select: HTMLSelectElement,
  value: string
): Promise<void> {
  select.value = value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
  await host.updateComplete;
}

/** Types `text` into a field, as a shopper does. */
export async function typeInto(
  host: Updatable,
  input: HTMLInputElement,
  text: string
): Promise<void> {
  input.value = text;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await host.updateComplete;
}

/** Commits `text` to a field that listens for `change`, as a shopper does by leaving it. */
export async function commit(
  host: Updatable,
  input: HTMLInputElement,
  text: string
): Promise<void> {
  input.value = text;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await host.updateComplete;
}

/** Waits until `condition` holds, polling every frame. */
export async function until(condition: () => boolean, timeout = 2000): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > timeout) throw new Error(`Timed out waiting for ${condition}`);
    await new Promise(resolve => setTimeout(resolve, 10));
  }
}

/** What a CSS colour (or a `var()` of one) computes to on the page, as `rgb(…)`. */
export function computedColor(value: string): string {
  const probe = document.createElement('i');
  probe.style.color = value;
  document.body.append(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  return color;
}

/** One part token: what to set it to, the part it restyles, and the computed style that must follow. */
export interface TokenCase {
  token: string;
  value: string;
  /** A selector in the root being searched. */
  selector: string;
  /** A property of the computed style, such as `borderTopLeftRadius`. */
  property: string;
  /** What the property computes to; a pattern when the value is a longer string. */
  expected: string | RegExp;
  pseudo?: string;
}

/**
 * Sets each case's token on `on` (the element itself, or a wrapper to check
 * that it is inherited), and checks the part's computed style changes to what
 * the case expects. The token is removed again, so cases do not affect each other.
 */
export function expectTokens(on: HTMLElement, root: ParentNode, cases: TokenCase[]): void {
  for (const { token, value, selector, property, expected, pseudo } of cases) {
    const target = root.querySelector(selector);
    expect(target, `${token}: ${selector}`).to.exist;
    const read = () =>
      (getComputedStyle(target!, pseudo) as unknown as Record<string, string>)[property];
    const before = read();
    on.style.setProperty(token, value);
    const after = read();
    on.style.removeProperty(token);
    expect(after, `${token} changes ${selector}`).to.not.equal(before);
    if (expected instanceof RegExp) expect(after, token).to.match(expected);
    else expect(after, token).to.equal(expected);
  }
}
