import './index';

import { Summary } from '../../../storygen/Summary';
import { getMeta } from '../../../storygen/getMeta';
import { getStory } from '../../../storygen/getStory';

const summary: Summary = {
  href: 'https://demo.api/hapi/product_stock_rules/0',
  parent: 'https://demo.api/hapi/product_stock_rules?source_product_id=2',
  nucleon: true,
  localName: 'foxy-admin-product-stock-rule-form',
  translatable: true,
  configurable: {
    sections: ['timestamps', 'header', 'general'],
    buttons: ['delete', 'create', 'submit', 'undo', 'header:copy-id', 'header:copy-json'],
    inputs: ['general:target', 'general:multiplier'],
  },
};

export default getMeta(summary);

// The target picker lists these, priced in this currency; the form cannot find either on its own.
const ext = 'products="https://demo.api/hapi/products" currency-code="USD"';

export const Playground = getStory({ ...summary, ext, code: true });
export const Empty = getStory({ ...summary, ext });
export const Error = getStory({ ...summary, ext });
export const Busy = getStory({ ...summary, ext });

Empty.args.href = '';
Error.args.href = 'https://demo.api/virtual/empty?status=404';
Busy.args.href = 'https://demo.api/virtual/stall';
