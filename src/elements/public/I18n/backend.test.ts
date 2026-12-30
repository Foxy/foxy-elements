import { expect } from '@open-wc/testing';
import { stub } from 'sinon';
import { backend, fallback } from './backend';

describe('I18n backend', () => {
  it('fetches the resource URL itself when no one answers the fetch event', async () => {
    const fetchStub = stub(window, 'fetch').rejects(new TypeError('Failed to fetch'));

    try {
      const error = await new Promise(resolve => {
        backend.read('en', 'test-ns', (err: unknown) => resolve(err));
      });

      expect(fetchStub.callCount).to.equal(1);
      expect(fetchStub.firstCall.args[0]).to.equal('foxy://i18n/test-ns/en');
      expect(error).to.be.instanceOf(Error);
    } finally {
      fetchStub.restore();
    }
  });

  it('loads the file from the fallback base when one is set and no one answers', async () => {
    const fetchStub = stub(window, 'fetch').resolves(new Response('{"sign_in":"Sign in"}'));
    fallback.base = 'https://cdn.example.com/elements@2/translations/';

    try {
      const body = await new Promise(resolve => {
        backend.read('en', 'customer-portal', (_: unknown, data: unknown) => resolve(data));
      });

      expect(fetchStub.firstCall.args[0]).to.equal(
        'https://cdn.example.com/elements@2/translations/customer-portal/en.json'
      );
      expect(body).to.deep.equal({ sign_in: 'Sign in' });
    } finally {
      fallback.base = null;
      fetchStub.restore();
    }
  });

  it('leaves the read to a fetch handler even with a fallback base', async () => {
    const fetchStub = stub(window, 'fetch');
    const handle = (evt: Event) => {
      (evt as any).respondWith(Promise.resolve(new Response('{"sign_in":"Entrar"}')));
    };

    fallback.base = 'https://cdn.example.com/elements@2/translations/';
    addEventListener('fetch', handle);

    try {
      const body = await new Promise(resolve => {
        backend.read('es', 'customer-portal', (_: unknown, data: unknown) => resolve(data));
      });

      expect(fetchStub.callCount).to.equal(0);
      expect(body).to.deep.equal({ sign_in: 'Entrar' });
    } finally {
      removeEventListener('fetch', handle);
      fallback.base = null;
      fetchStub.restore();
    }
  });
});
