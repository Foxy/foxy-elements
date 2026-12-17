import './index';

import { Summary } from '../../../storygen/Summary';
import { getMeta } from '../../../storygen/getMeta';
import { getStory } from '../../../storygen/getStory';

const summary: Summary = {
  href: 'https://demo.api/hapi/product_logs/0',
  parent: 'https://demo.api/hapi/product_logs?product_id=0',
  nucleon: true,
  localName: 'foxy-admin-product-log-card',
  translatable: true,
};

/** A story for one entry in the demo log. */
const entry = (id: number) => {
  const story = getStory(summary);
  story.args.href = `https://demo.api/hapi/product_logs/${id}`;
  return story;
};

export default getMeta(summary);

export const Playground = getStory({ ...summary, code: true });
export const Empty = getStory(summary);
export const Error = getStory(summary);
export const AccessDenied = getStory(summary);
export const Busy = getStory(summary);

Empty.args.href = '';
Error.args.href = 'https://demo.api/virtual/empty?status=404';
AccessDenied.args.href = 'https://demo.api/virtual/denied';
Busy.args.href = 'https://demo.api/virtual/stall';

// Each kind of entry the card can show.
export const Created = entry(0);
export const Edited = entry(1);
export const EditedBySystem = entry(2);
export const EditedManyFields = entry(7);
export const Deleted = entry(8);
export const DeletedByFoxy = entry(12);
export const StockChangedManually = entry(3);
export const StockTakenByOrder = entry(4);
export const StockOversold = entry(10);
export const UnknownTypeAndSource = entry(9);
