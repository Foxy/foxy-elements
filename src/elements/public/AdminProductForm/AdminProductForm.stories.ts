import './index';

import { Summary } from '../../../storygen/Summary';
import { getMeta } from '../../../storygen/getMeta';
import { getStory } from '../../../storygen/getStory';

const summary: Summary = {
  href: 'https://demo.api/hapi/products/0',
  parent: 'https://demo.api/hapi/products',
  nucleon: true,
  localName: 'foxy-admin-product-form',
  translatable: true,
  configurable: {
    sections: [
      'timestamps',
      'header',
      'general',
      'option-values',
      'images',
      'properties',
      'modifiers',
      'storefront',
      'variants',
      'catalog',
      'tags',
      'inventory',
      'stock',
      'stock-rules',
    ],
    buttons: ['delete', 'create', 'submit', 'undo', 'header:copy-id', 'header:copy-json'],
    inputs: [
      'general:name',
      'general:sku',
      'general:price',
      'description',
      'general:collection',
      'general:hidden',
      'stock:stock-level',
    ],
  },
};

// The collection picker lists these, and prices are in this currency; the form cannot
// find either on its own.
const ext =
  'product-collections="https://demo.api/hapi/product_collections?store_id=0" currency-code="USD"';

export default getMeta(summary);

export const Playground = getStory({ ...summary, ext, code: true });
export const Empty = getStory({ ...summary, ext });
export const Error = getStory({ ...summary, ext });
export const Busy = getStory({ ...summary, ext });
export const Parent = getStory({ ...summary, ext, href: 'https://demo.api/hapi/products/1' });
export const Variant = getStory({ ...summary, ext, href: 'https://demo.api/hapi/products/2' });

Empty.args.href = '';
Error.args.href = 'https://demo.api/virtual/empty?status=404';
Busy.args.href = 'https://demo.api/virtual/stall';
