import type { HandleResult } from 'service-worker-router';

import { createRouter } from './index';
import { expect } from '@open-wc/testing';
import { isAccessDenied } from '../utils/is-access-denied';

function send(url: string, init?: RequestInit): Promise<Response> {
  const result = createRouter().handleRequest(new Request(url, init)) as HandleResult;
  return result.handlerPromise;
}

describe('server', () => {
  it('answers /virtual/denied with a scope denial', async () => {
    const response = await send('https://demo.api/virtual/denied?type=write&rel=coupon');

    expect(response.status).to.equal(401);
    expect(await isAccessDenied(response)).to.be.true;
  });

  it('serves reads through /read-only from the path after the prefix', async () => {
    const response = await send('https://demo.api/read-only/hapi/customers/0');
    const body = await response.json();

    expect(response.status).to.equal(200);
    expect(body).to.have.property('email');
  });

  it('denies every write through /read-only', async () => {
    for (const method of ['POST', 'PATCH', 'PUT', 'DELETE']) {
      const response = await send('https://demo.api/read-only/hapi/customers/0', {
        method,
        body: method === 'DELETE' ? undefined : '{}',
      });

      expect(response.status, method).to.equal(401);
      expect(await isAccessDenied(response), method).to.be.true;
    }
  });

  describe('products', () => {
    const url = 'https://demo.api/hapi/products';
    const json = (method: string, body: unknown) => ({ method, body: JSON.stringify(body) });
    const options = (color: string[], extra: string[] = []) => [
      { name: 'color', values: color.map(value => ({ value })) },
      { name: 'size', values: ['S', 'M', 'L', '2XL'].map(value => ({ value })) },
      ...extra.map(name => ({ name, values: [{ value: 'x' }] })),
    ];

    it('makes a variant from the query and body', async () => {
      const response = await send(
        `${url}?inherit_from_id=1&product_type=variant`,
        json('POST', { sku: 'TSHIRT-NAT-M', option_values: { color: 'Natural', size: 'M' } })
      );
      const body = await response.json();

      expect(body.product_type).to.equal('variant');
      expect(body.inherit_from_id).to.equal(1);
    });

    it('patches a product with the changes it is sent', async () => {
      const router = createRouter();
      const run = (u: string, init?: RequestInit) =>
        (router.handleRequest(new Request(u, init)) as HandleResult).handlerPromise;

      const patched = await run(`${url}/1`, json('PATCH', { sku: 'X' }));
      expect(patched.status).to.equal(200);
      expect((await (await run(`${url}/1`)).json()).sku).to.equal('X');
    });

    it('deletes the variants that use a removed option value', async () => {
      const router = createRouter();
      const run = (u: string, init?: RequestInit) =>
        (router.handleRequest(new Request(u, init)) as HandleResult).handlerPromise;

      const patched = await run(
        `${url}/1`,
        json('PATCH', { definition: { options: options(['Blue', 'Natural']) } })
      );
      expect(patched.status).to.equal(200);

      expect((await (await run(`${url}/3`)).json()).deleted_at).to.be.a('string');
      expect((await (await run(`${url}/2`)).json()).deleted_at).to.be.null;
    });

    it('refuses to add an option while variants exist', async () => {
      const response = await send(
        `${url}/1`,
        json('PATCH', { definition: { options: options(['Blue', 'Red', 'Natural'], ['finish']) } })
      );

      expect(response.status).to.equal(400);
      expect((await response.json())._embedded['fx:errors']).to.have.length(1);
    });
  });
});
