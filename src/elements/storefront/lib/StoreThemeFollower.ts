import { storeHost } from './catalog';
import { followStoreTheme, lookUrl } from './look';

/**
 * Keeps an element that takes a store's name (`foxy-donation`, the items
 * form) following its store's theme: started when the element has
 * `store-theme` and a store, restarted when the store changes, and stopped
 * otherwise.
 */
export class StoreThemeFollower {
  private __host = '';

  private __stop: (() => void) | null = null;

  constructor(private readonly __element: HTMLElement) {}

  /** Follows `store`'s theme when `enabled` and the element is on the page. */
  update(store: string | null | undefined, enabled: boolean): void {
    const host =
      enabled && store?.trim() && this.__element.isConnected ? storeHost(store.trim()) : '';
    if (host === this.__host) return;
    this.stop();
    if (!host) return;
    this.__host = host;
    let url: string;
    try {
      url = lookUrl(`https://${host}`);
    } catch {
      return; // A store that can't be a host has no theme to follow.
    }
    this.__stop = followStoreTheme(this.__element, url);
  }

  stop(): void {
    this.__stop?.();
    this.__stop = null;
    this.__host = '';
  }
}
