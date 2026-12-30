import type { Resource } from '@foxy.io/sdk/core';
import type { Rels } from '@foxy.io/sdk/backend';
import type { Combination } from './catalog';

export type ProductDefinitionImage = Rels.ProductDefinitionImage;
export type ProductOptionValue = Rels.ProductOptionValue;
export type ProductOption = Rels.ProductOption;
export type ProductModifierValue = Rels.ProductModifierValue;
export type ProductModifier = Rels.ProductModifier;
export type ProductModifierRemoval = Rels.ProductModifierRemoval;
export type ProductDefinition = Rels.ProductDefinition;

/** A file picked for a product that isn't created yet. A save that creates the product uploads it. */
export interface QueuedImage {
  id: number;
  file: File;
  /** A local URL showing the file until it's uploaded. */
  preview: string;
}

/** A combination of option values a save makes a variant for. */
export interface PendingCombination {
  /** Each option's name and the value as declared. */
  values: Combination;
  /** The fields to give the variant, from the variant it grew from. `hidden` goes beside `definition`, the rest in it. */
  carry?: Pick<ProductDefinition, 'price' | 'weight' | 'name' | 'description' | 'images'> &
    Pick<Data, 'hidden'>;
  /** Whether it grew from a variant the save deletes, rather than being ticked. */
  remade?: boolean;
}

// The admin proxy adds `fx:create_upload_url` to a saved product. The API doesn't send it.
export type Product = Rels.Product & { links: { 'fx:create_upload_url'?: any } };

export type Data = Resource<Product>;
