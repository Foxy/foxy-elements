import type { Resource } from '@foxy.io/sdk/core';
import type { Rels } from '@foxy.io/sdk/backend';

/**
 * The URL of the item `id` beside the collection at `href`, which can be `/{name}` or
 * `/stores/{id}/{name}`, such as `/products/4` for the store's products.
 */
export function itemHref(href: string, name: string, id: number): string {
  const url = new URL(href);
  url.search = '';
  const base = url.pathname.replace(new RegExp(`(/stores/[^/]+)?/${name}/?$`), '');
  url.pathname = `${base}/${name}/${id}`;
  return url.toString();
}

/** `href` with its items in path order, so that each collection follows its parent. */
export function orderedByPath(href: string): string {
  try {
    const url = new URL(href);
    url.searchParams.set('order', 'path asc');
    return url.toString();
  } catch {
    return href;
  }
}

/** `href` with `params` set on its query. */
export function withParams(href: string, params: Record<string, string>): string {
  const url = new URL(href);
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  return url.toString();
}

/** The host the store's cart runs on: its own domain, or its subdomain of `defaultDomain`. */
export function cartHost(
  store: Resource<Rels.Store> | null,
  defaultDomain: string | null
): string | undefined {
  if (!store) return;
  const host = store.use_remote_domain
    ? store.store_domain
    : defaultDomain && `${store.store_domain}.${defaultDomain}`;
  return host || undefined;
}
