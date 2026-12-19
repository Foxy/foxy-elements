import type { Rels as BackendRels } from '@foxy.io/sdk/backend';
import type { Resource } from '@foxy.io/sdk/core';
import type { Rels } from '@foxy.io/sdk/products';

/** Amounts arrive as numbers or decimal strings, depending on how they were saved. */
export type Amount = number | string;

export type PriceMap = Record<string, Amount>;

export type ProductImage = BackendRels.ProductDefinitionImage;

export type OptionValue = BackendRels.ProductOptionValue;

export type ProductModifier = BackendRels.ProductModifier;

type SdkProduct = Resource<Rels.Product>;

/**
 * One product from the public catalog (`/s/products`). A parent listed or
 * fetched with `zoom=variants` carries its variants.
 */
export type CatalogProduct = Omit<SdkProduct, '_links' | '_embedded'> & {
  // The SDK's graph types can't mark a link optional, and `add_to_cart` and `collection` are.
  _links?: Partial<SdkProduct['_links']>;
  _embedded?: { variants?: CatalogProduct[] };
};

type SdkProducts = Resource<Rels.Products>;

/** A page of `/s/products`, as read from the network: any part of it may be missing. */
export type CatalogList = Partial<Pick<SdkProducts, 'total_items'>> & {
  _links?: Partial<SdkProducts['_links']>;
  _embedded?: { 'fx:products'?: CatalogProduct[] };
};

export interface CatalogPage {
  products: CatalogProduct[];
  total: number;
  /** The path of the next page, as the catalog gave it. */
  next: string | null;
}
