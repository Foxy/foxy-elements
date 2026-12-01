import './index';

import { Summary } from '../../../storygen/Summary';
import { getMeta } from '../../../storygen/getMeta';
import { getStory } from '../../../storygen/getStory';

const summary: Summary = {
  href: 'https://demo.api/hapi/product_collections/1',
  parent: 'https://demo.api/hapi/product_collections',
  nucleon: true,
  localName: 'foxy-product-collection-form',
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

export const Playground = getStory({ ...summary, code: true });
export const Empty = getStory(summary);
export const Error = getStory(summary);
export const Busy = getStory(summary);

Empty.args.href = '';
Error.args.href = 'https://demo.api/virtual/empty?status=404';
Busy.args.href = 'https://demo.api/virtual/stall';
