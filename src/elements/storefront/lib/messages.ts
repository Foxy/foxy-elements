import { I18n } from '../../public/I18n/index';

/**
 * The English text of every storefront element, in i18next's format. Each
 * element gets its own namespace with a copy of the keys it uses, as other
 * elements in this library do, so a page can change one element's wording
 * without the others'. They are bundled, so English needs no request.
 */
export const english = {
  add_to_cart: 'Add to cart',
  sold_out: 'Sold out',
  unavailable: 'Unavailable',
  price_range: '{{min}} – {{max}}',
  price_was: 'Was {{price}}',
  choose_options: 'Choose options',
  variant: 'Choose one',
  value_sold_out: '{{label}} (sold out)',
  quantity: 'Quantity',
  quantity_increase: 'Increase quantity',
  quantity_decrease: 'Decrease quantity',
  optional_hint: '(optional)',
  optional_hint_price: '(optional, +{{price}})',
  required_hint: '(required)',
  required_hint_price: '(required, +{{price}})',
  modifier_price: '+{{price}}',
  value_price: '{{label}} · {{price}}',
  choose: 'Choose…',
  choose_a: 'Choose a {{option}}',
  choose_an: 'Choose an {{option}}',
  choose_some: 'Choose {{option}}',
  choose_two: 'Choose {{first}} and {{second}}',
  only_left: 'Only {{count}} left',
  in_stock: 'In stock',
  up_to: 'Up to {{max}} characters',
  counter: '{{count}} / {{max}}',
  show_photo: 'Show photo {{number}}',
  details: 'Details',
  description_section: 'Description',
  more_values: '+{{count}}',
  more_values_label: 'and {{count}} more',
  brand: 'Brand',
  sku: 'SKU',
  gtin: 'GTIN',
  mpn: 'MPN',
  count: '{{count}} product',
  count_plural: '{{count}} products',
  showing: 'Showing {{shown}} of {{total}}',
  sort_by: 'Sort by',
  sort_name: 'Name',
  sort_price_ascending: 'Price, low to high',
  sort_price_descending: 'Price, high to low',
  sort_newest: 'Newest',
  required: 'Fill this in to add it to the cart.',
  too_long: 'Must be {{max}} characters or fewer.',
  load_more: 'Load more',
  collection_empty: 'No products here yet.',
  load_failed: "Products couldn't load. Try again later.",
};

export type MessageKey = keyof typeof english;

/** Adds the English text of `keys` to `ns`, unless the page already gave that namespace its own. */
export function registerMessages(ns: string, keys: MessageKey[]): void {
  if (I18n.i18next.hasResourceBundle('en', ns)) return;
  const bundle: Record<string, string> = {};
  for (const key of keys) bundle[key] = english[key];
  I18n.i18next.addResourceBundle('en', ns, bundle);
}

/** Every key, for the elements that show the whole purchase UI. */
export const ALL_KEYS = Object.keys(english) as MessageKey[];

/**
 * "Choose a size", "Choose an engraving", "Choose pickups": the key for an
 * option's lowercased name. The article follows English, like the messages
 * themselves; a plural takes none.
 */
export function chooseKey(option: string): MessageKey {
  if (/[^s]s$/.test(option)) return 'choose_some';
  return /^[aeiou]/.test(option) ? 'choose_an' : 'choose_a';
}
