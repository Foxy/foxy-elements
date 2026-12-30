import type { HandleResult, Router } from 'service-worker-router';

import { createRouter } from '../hapi/index';
import { expect } from '@open-wc/testing';

const base = 'https://demo.api/hapi/products';

function run(router: Router, url: string, init?: RequestInit): Promise<Response> {
  return (router.handleRequest(new Request(url, init)) as HandleResult).handlerPromise;
}

async function create(router: Router, body: unknown): Promise<void> {
  const url = `${base}?inherit_from_id=1&product_type=variant`;
  await run(router, url, { method: 'POST', body: JSON.stringify(body) });
}

async function count(router: Router, query: string): Promise<number> {
  const response = await run(router, `${base}?limit=1&product_type=variant&${query}`);
  return (await response.json()).total_items;
}

describe('createCollectionGetHandler', () => {
  it("matches an option_values pattern against the API's JSON print", async () => {
    const router = createRouter();
    await create(router, { sku: 'PRINT-1', option_values: { size: 'M', colour: 'Black' } });

    const q = (pattern: string) => `sku=PRINT-1&option_values=${encodeURIComponent(pattern)}`;

    expect(await count(router, q('*"size": "M"*"colour": "Black"*'))).to.equal(1);
    expect(await count(router, q('*"colour": "Black"*"size": "M"*'))).to.equal(0);
    expect(await count(router, q('*"size": "XM"*'))).to.equal(0);
  });

  it('filters by stock_level ranges', async () => {
    const router = createRouter();
    const levels = [0, 3, 12, null];
    for (const [i, stock_level] of levels.entries()) {
      await create(router, { sku: `RANGE-${i}`, stock_level });
    }

    const q = (query: string) => `sku=RANGE-*&${query}`;

    expect(await count(router, q('stock_level:lessthanorequal=0'))).to.equal(1);
    expect(
      await count(router, q('stock_level:greaterthan=0&stock_level:lessthanorequal=5'))
    ).to.equal(1);
    expect(await count(router, q('stock_level:greaterthan=5'))).to.equal(1);
  });
});
