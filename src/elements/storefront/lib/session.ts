import { foxy2Global } from './catalog';

export type Foxy2Event = 'ready' | 'cart-submit';

const watchers = new Set<(event: Foxy2Event) => void>();
let watching = false;

/**
 * Calls `callback` whenever the 2.0 cart session may have changed what the
 * element shows (its currency comes from the session's template set): once
 * the cart has loaded (`ready`) and after each add to it (`cart-submit`). 2.0
 * fills `FC.json` after `foxycart.js` loads, which may be after the element,
 * so this waits for `FC.client` for up to 15 seconds, and again for the next
 * element after that. Returns an unsubscribe.
 */
export function watchFoxy2Session(callback: (event: Foxy2Event) => void): () => void {
  watchers.add(callback);
  if (!watching) {
    watching = true;
    let tries = 0;
    const attach = (): void => {
      const on = foxy2Global()?.client?.on;
      if (typeof on === 'function') {
        const notify = (event: Foxy2Event) => (): void =>
          watchers.forEach(watcher => watcher(event));
        on.call(foxy2Global()!.client, 'ready.done', notify('ready'));
        on.call(foxy2Global()!.client, 'cart-submit.done', notify('cart-submit'));
        if (foxy2Global()?.json?.locale_info) notify('ready')();
      } else if (++tries < 60) {
        setTimeout(attach, 250);
      } else {
        watching = false;
      }
    };
    attach();
  }
  return () => watchers.delete(callback);
}

/** Forgets the 2.0 session and everyone watching it. For tests. */
export function forgetFoxy2Session(): void {
  watchers.clear();
  watching = false;
}

/**
 * Runs `callback` once the element's children have been parsed. A script
 * that runs while the page is still parsing (not a module, not deferred)
 * connects the element before its children exist, and those children are
 * the merchant's fallback.
 */
export function whenParsed(callback: () => void): void {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', callback, { once: true });
  } else {
    callback();
  }
}
