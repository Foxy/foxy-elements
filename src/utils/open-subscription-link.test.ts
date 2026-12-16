import { expect, fixture, html } from '@open-wc/testing';
import { FetchEvent } from '../elements/public/NucleonElement/FetchEvent';
import { getSubscriptionAccessURL, hasSubscriptionAccessLink } from './open-subscription-link';

const subscription = 'https://demo.api/hapi/subscriptions/0';
const accessURL = 'https://example.com/cart?sub_access=xyz';
const modificationURL = 'https://example.com/cart?sub_access=xyz&redirect=modify';

const defaultBody = JSON.stringify({
  _links: {
    'self': { href: subscription },
    'fx:sub_access_url': { href: accessURL },
    'fx:sub_access_modification_url': { href: modificationURL },
  },
});

async function setup(respond?: (request: Request) => Promise<Response>) {
  const requests: Request[] = [];
  const target = await fixture<HTMLDivElement>(html`
    <div
      @fetch=${(evt: FetchEvent) => {
        requests.push(evt.request);
        evt.respondWith(
          respond ? respond(evt.request) : Promise.resolve(new Response(defaultBody))
        );
      }}
    ></div>
  `);

  return { target, requests };
}

describe('utils', () => {
  describe('open-subscription-link', () => {
    describe('hasSubscriptionAccessLink', () => {
      it('returns true when the resource has the link', () => {
        const resource = { _links: { 'fx:sub_access_url': { href: accessURL } } };
        expect(hasSubscriptionAccessLink(resource, 'fx:sub_access_url')).to.be.true;
      });

      it('returns false when the resource has no such link', () => {
        const resource = { _links: { 'fx:sub_access_url': { href: accessURL } } };
        expect(hasSubscriptionAccessLink(resource, 'fx:sub_access_modification_url')).to.be.false;
        expect(hasSubscriptionAccessLink({ _links: {} }, 'fx:sub_access_url')).to.be.false;
      });

      it('returns false for an empty href, a resource without links or no resource', () => {
        const resource = { _links: { 'fx:sub_access_url': { href: '' } } };
        expect(hasSubscriptionAccessLink(resource, 'fx:sub_access_url')).to.be.false;
        expect(hasSubscriptionAccessLink({}, 'fx:sub_access_url')).to.be.false;
        expect(hasSubscriptionAccessLink(null, 'fx:sub_access_url')).to.be.false;
      });
    });

    describe('getSubscriptionAccessURL', () => {
      it('returns the fresh link with query parameters applied', async () => {
        const { target, requests } = await setup();
        const url = await getSubscriptionAccessURL(
          target,
          subscription,
          'fx:sub_access_url',
          'cart=checkout&sub_restart=auto'
        );

        expect(url).to.equal(`${accessURL}&cart=checkout&sub_restart=auto`);
        expect(requests).to.have.length(1);
        expect(requests[0].url).to.equal(subscription);
        expect(requests[0].method).to.equal('GET');
        expect(requests[0].headers.get('cache-control')).to.equal('no-cache');
        expect(requests[0].headers.has('foxy-sub-access')).to.be.false;
      });

      it('returns the modification link for fx:sub_access_modification_url', async () => {
        const { target } = await setup();
        const rel = 'fx:sub_access_modification_url';
        expect(await getSubscriptionAccessURL(target, subscription, rel)).to.equal(modificationURL);
      });

      it('returns null when the response has no such link', async () => {
        const body = JSON.stringify({ _links: { self: { href: subscription } } });
        const { target } = await setup(() => Promise.resolve(new Response(body)));
        expect(await getSubscriptionAccessURL(target, subscription, 'fx:sub_access_url')).to.be
          .null;
      });

      it('returns null when the request fails', async () => {
        const { target } = await setup(() => Promise.resolve(new Response(null, { status: 500 })));
        expect(await getSubscriptionAccessURL(target, subscription, 'fx:sub_access_url')).to.be
          .null;
      });

      it('returns null when the request rejects', async () => {
        const { target } = await setup(() => Promise.reject(new Error('Network error')));
        expect(await getSubscriptionAccessURL(target, subscription, 'fx:sub_access_url')).to.be
          .null;
      });

      it('returns null when the request takes longer than the timeout', async () => {
        const { target } = await setup(() => new Promise<Response>(() => void 0));
        const url = await getSubscriptionAccessURL(
          target,
          subscription,
          'fx:sub_access_url',
          '',
          50
        );
        expect(url).to.be.null;
      });

      it('returns null for a link that is not http(s)', async () => {
        const body = JSON.stringify({
          _links: { 'fx:sub_access_url': { href: 'javascript:alert(1)' } },
        });

        const { target } = await setup(() => Promise.resolve(new Response(body)));
        expect(await getSubscriptionAccessURL(target, subscription, 'fx:sub_access_url')).to.be
          .null;
      });

      it('returns null without making a request when the subscription href is empty', async () => {
        const { target, requests } = await setup();
        expect(await getSubscriptionAccessURL(target, '', 'fx:sub_access_url')).to.be.null;
        expect(requests).to.be.empty;
      });
    });
  });
});
