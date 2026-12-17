import './index';

import { Summary } from '../../../storygen/Summary';
import { getMeta } from '../../../storygen/getMeta';
import { getStory } from '../../../storygen/getStory';

const summary: Summary = {
  href: 'https://demo.api/hapi/product_collections/1',
  parent: 'https://demo.api/hapi/product_collections',
  nucleon: true,
  localName: 'foxy-admin-product-collection-form',
  translatable: true,
  configurable: {
    sections: ['timestamps', 'header', 'general', 'organization', 'display'],
    buttons: ['delete', 'create', 'submit', 'undo', 'header:copy-id', 'header:copy-json'],
    inputs: [
      'general:name',
      'general:slug',
      'general:image',
      'organization:parent',
      'organization:item-category',
      'display:sort-order',
    ],
  },
};

export default getMeta(summary);

// The parent and item category pickers list these; the form cannot find them on its own.
const ext =
  'product-collections="https://demo.api/hapi/product_collections" item-categories="https://demo.api/hapi/item_categories?store_id=0"';

export const Playground = getStory({ ...summary, ext, code: true });
export const Empty = getStory({ ...summary, ext });
export const Error = getStory({ ...summary, ext });
export const Busy = getStory({ ...summary, ext });

Empty.args.href = '';
Error.args.href = 'https://demo.api/virtual/empty?status=404';
Busy.args.href = 'https://demo.api/virtual/stall';
