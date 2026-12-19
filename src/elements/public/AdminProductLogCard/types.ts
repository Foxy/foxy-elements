import type { Resource } from '@foxy.io/sdk/core';
import type { Rels } from '@foxy.io/sdk/backend';

/** A field's value before and after the change. */
export type ProductLogChange = NonNullable<Rels.ProductLog['props']['changes']>[string];

export type Data = Resource<Rels.ProductLog>;
