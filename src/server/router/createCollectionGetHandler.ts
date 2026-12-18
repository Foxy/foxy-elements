import { HandleResult, HandlerContext, Router } from 'service-worker-router';
import { Dataset } from './types';

import get from 'lodash-es/get';

export function createCollectionGetHandler(router: Router, dataset: Dataset) {
  return async ({ params, url }: HandlerContext): Promise<Response> => {
    const limit = parseInt(url.searchParams.get('limit') ?? '20');
    const offset = parseInt(url.searchParams.get('offset') ?? '0');
    const filters = new URLSearchParams(url.searchParams);

    filters.delete('zoom');
    filters.delete('order');
    filters.delete('limit');
    filters.delete('offset');

    const filtersAsArray = Array.from(filters.entries());
    const allDocuments = dataset[params.collection] ?? [];
    const matchingDocuments = (
      await Promise.all(
        allDocuments.map(async doc => {
          const selfURL = new URL(`${url.origin}${url.pathname}/${doc.id}${url.hash}`);
          const zoom = url.searchParams.get('zoom');
          if (zoom) selfURL.searchParams.set('zoom', zoom);

          const result = router.handleRequest(new Request(selfURL.toString())) as HandleResult;
          return (await result.handlerPromise).json();
        })
      )
    ).filter(doc => {
      return filtersAsArray.every(([field, value]) => {
        // As in the API: `a=x|b=y` matches either, `*` is any text,
        // `field:not=value` matches every value but that one, and
        // `field:greaterthan=n` (also `greaterthanorequal`, `lessthan`, `lessthanorequal`)
        // compares numbers.
        const clauses = value
          .split('|')
          .map((part, i) =>
            i > 0 && part.includes('=') ? part.split(/=(.*)/s, 2) : [field, part]
          );

        return clauses.some(([clauseField, clauseValue]) => {
          const not = clauseField.endsWith(':not');
          const unnegated = not ? clauseField.slice(0, -4) : clauseField;
          const range = Object.keys(RANGES).find(name => unnegated.endsWith(`:${name}`));
          const path = (range ? unnegated.slice(0, -range.length - 1) : unnegated)
            .split(':')
            .map((v, i, a) => (i === a.length - 1 ? v : `_embedded['fx:${v}']`))
            .join('.');

          const actual = get(doc, path);
          const hit = range
            ? compares(actual, clauseValue, RANGES[range])
            : matches(actual, clauseValue);

          return hit !== not;
        });
      });
    });

    const first = new URL('', url);
    first.searchParams.set('offset', '0');

    const prev = new URL('', url);
    prev.searchParams.set('offset', Math.max(offset - limit, 0).toString());

    const next = new URL('', url);
    next.searchParams.set('offset', Math.min(matchingDocuments.length, offset + limit).toString());

    const last = new URL('', url);
    last.searchParams.set('offset', Math.max(matchingDocuments.length - limit, 0).toString());

    const rel = params.collection.endsWith('_attributes') ? 'attributes' : params.collection;
    const itemsToReturn = matchingDocuments.slice(offset, offset + limit);
    const responseBody = {
      _embedded: { [`fx:${rel}`]: itemsToReturn },
      _links: {
        first: { href: first.toString() },
        self: { href: url.toString() },
        prev: { href: prev.toString() },
        next: { href: next.toString() },
        last: { href: last.toString() },
      },
      total_items: matchingDocuments.length,
      returned_items: itemsToReturn.length,
      offset,
      limit,
    };

    return new Response(JSON.stringify(responseBody));
  };
}

const RANGES: Record<string, (a: number, b: number) => boolean> = {
  greaterthan: (a, b) => a > b,
  greaterthanorequal: (a, b) => a >= b,
  lessthan: (a, b) => a < b,
  lessthanorequal: (a, b) => a <= b,
};

function compares(actual: unknown, expected: string, compare: (a: number, b: number) => boolean) {
  if (actual === null || actual === undefined || actual === '') return false;
  const a = Number(actual);
  const b = Number(expected);
  return !Number.isNaN(a) && !Number.isNaN(b) && compare(a, b);
}

const encoder = new TextEncoder();

function compareBytes(a: string, b: string): number {
  const x = encoder.encode(a);
  const y = encoder.encode(b);
  if (x.length !== y.length) return x.length - y.length;
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

// Prints JSON the way the API's database does, since wildcard filters match against that text:
// keys by byte length then byte order, `": "` after a key and `", "` between members.
function printJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(printJson).join(', ')}]`;
  if (value && typeof value === 'object') {
    const members = Object.entries(value)
      .sort(([a], [b]) => compareBytes(a, b))
      .map(([key, v]) => `${JSON.stringify(key)}: ${printJson(v)}`);
    return `{${members.join(', ')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

function matches(actual: unknown, expected: string): boolean {
  if (!expected.includes('*')) return actual == expected;
  const escaped = expected.split('*').map(part => part.replace(/[.+?^${}()[\]\\]/g, '\\$&'));
  const isObject = actual !== null && typeof actual === 'object';
  const text = isObject ? printJson(actual) : String(actual ?? '');
  return new RegExp(`^${escaped.join('.*')}$`, isObject ? 's' : 'i').test(text);
}
