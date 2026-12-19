import { expect } from '@open-wc/testing';
import { SinonStub, stub } from 'sinon';
import { clearStorefrontCache, StorefrontAPI } from './StorefrontAPI';

const URL_A = 'https://example.com/s/products/shirt';

describe('StorefrontAPI', () => {
  let fetchStub: SinonStub;
  let target: EventTarget;

  beforeEach(() => {
    clearStorefrontCache();
    target = document.createElement('div');
    fetchStub = stub(window, 'fetch').callsFake(
      async () => new Response('{"ok":true}', { status: 200 })
    );
  });

  afterEach(() => {
    fetchStub.restore();
    clearStorefrontCache();
  });

  it('sends a request a host handles to the host only', async () => {
    target.addEventListener('fetch', evt => {
      (evt as InstanceType<typeof StorefrontAPI.FetchEvent>).respondWith(
        Promise.resolve(new Response('{"from":"host"}'))
      );
    });

    const response = await new StorefrontAPI(target).fetch(URL_A);

    expect(await response.json()).to.deep.equal({ from: 'host' });
    expect(fetchStub).to.not.have.been.called;
  });

  it('sends an unhandled request with window.fetch, omitting credentials', async () => {
    await new StorefrontAPI(target).fetch(URL_A);

    expect(fetchStub).to.have.been.calledOnce;
    const request = fetchStub.firstCall.args[0] as Request;
    expect(request.url).to.equal(URL_A);
    expect(request.credentials).to.equal('omit');
    expect(request.headers.get('Accept')).to.equal('application/json');
    expect(request.headers.get('FOXY-API-VERSION')).to.equal('1');
  });

  it('makes one request for two GETs of the same URL', async () => {
    const [first, second] = await Promise.all([
      new StorefrontAPI(target).fetch(URL_A),
      new StorefrontAPI(document.createElement('div')).fetch(URL_A),
    ]);

    expect(fetchStub).to.have.been.calledOnce;
    expect(await first.json()).to.deep.equal({ ok: true });
    expect(await second.json()).to.deep.equal({ ok: true });

    const later = await new StorefrontAPI(target).fetch(URL_A);
    expect(fetchStub).to.have.been.calledOnce;
    expect(await later.json()).to.deep.equal({ ok: true });
  });

  it('makes separate requests for different URLs', async () => {
    await new StorefrontAPI(target).fetch(URL_A);
    await new StorefrontAPI(target).fetch('https://example.com/s/products/hat');

    expect(fetchStub).to.have.been.calledTwice;
  });

  it('forgets a GET that answered with an error status', async () => {
    fetchStub.onFirstCall().resolves(new Response(null, { status: 500 }));

    const first = await new StorefrontAPI(target).fetch(URL_A);
    const second = await new StorefrontAPI(target).fetch(URL_A);

    expect(first.status).to.equal(500);
    expect(second.status).to.equal(200);
    expect(fetchStub).to.have.been.calledTwice;
  });

  it('forgets a GET that was rejected', async () => {
    fetchStub.onFirstCall().rejects(new TypeError('Failed to fetch'));

    let error: unknown;
    try {
      await new StorefrontAPI(target).fetch(URL_A);
    } catch (err) {
      error = err;
    }
    expect(error).to.be.instanceOf(TypeError);

    const second = await new StorefrontAPI(target).fetch(URL_A);
    expect(second.status).to.equal(200);
    expect(fetchStub).to.have.been.calledTwice;
  });

  it('refetches and replaces the shared answer for a no-cache GET', async () => {
    fetchStub.onFirstCall().resolves(new Response('{"n":1}'));
    fetchStub.onSecondCall().resolves(new Response('{"n":2}'));

    const first = await new StorefrontAPI(target).fetch(URL_A);
    const forced = await new StorefrontAPI(target).fetch(URL_A, {
      headers: { 'Cache-Control': 'no-cache' },
    });
    const shared = await new StorefrontAPI(target).fetch(URL_A);

    expect(await first.json()).to.deep.equal({ n: 1 });
    expect(await forced.json()).to.deep.equal({ n: 2 });
    expect(await shared.json()).to.deep.equal({ n: 2 });
    expect(fetchStub).to.have.been.calledTwice;
  });

  it('does not share a request that is not a GET', async () => {
    const api = new StorefrontAPI(target);
    await api.fetch(URL_A, { method: 'POST', body: '{}' });
    await api.fetch(URL_A, { method: 'POST', body: '{}' });

    expect(fetchStub).to.have.been.calledTwice;
  });
});
