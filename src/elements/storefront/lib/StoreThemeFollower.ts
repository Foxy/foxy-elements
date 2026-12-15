import { followStoreTheme } from './look';

/** The domain a `store` attribute names: a bare store name is a `.foxycart.com` store. */
export function storeHost(store: string): string {
  return store.includes('.') ? store : `${store}.foxycart.com`;
}

/**
 * Keeps one element following its store's theme: started when the element
 * has `store-theme` and a store, restarted when the store changes, and
 * stopped otherwise.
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
    this.__stop = followStoreTheme(this.__element, host);
  }

  stop(): void {
    this.__stop?.();
    this.__stop = null;
    this.__host = '';
  }
}
