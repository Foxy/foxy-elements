import type { OpenSubscriptionLinkOptions } from './open-subscription-link';

import { expect, fixture, html } from '@open-wc/testing';
import { stub } from 'sinon';
import { FetchEvent } from '../elements/public/NucleonElement/FetchEvent';

import {
  getSubscriptionAccessURL,
  handleSubscriptionLinkClick,
  subscriptionLinkNavigation,
} from './open-subscription-link';

const subscription = 'https://demo.api/hapi/subscriptions/0';
const fallback = 'https://example.com/cart?sub_token=abc&cart=checkout';
const accessURL = 'https://example.com/cart?sub_access=xyz';
const modificationURL = 'https://example.com/cart?sub_access=xyz&redirect=modify';

type Setup = {
  respond?: (request: Request) => Promise<Response>;
  options?: Partial<OpenSubscriptionLinkOptions>;
};

async function setup({ respond, options }: Setup = {}) {
  const requests: Request[] = [];
  const results: (Promise<void> | null)[] = [];
  const defaultPrevented: boolean[] = [];

  const wrapper = await fixture<HTMLDivElement>(html`
    <div
      @fetch=${(evt: FetchEvent) => {
        requests.push(evt.request);
        evt.respondWith(
          respond
            ? respond(evt.request)
            : Promise.resolve(
                new Response(
                  JSON.stringify({
                    _links: {
                      'self': { href: subscription },
                      'fx:sub_access_url': { href: accessURL },
                      'fx:sub_access_modification_url': { href: modificationURL },
                    },
                  })
                )
              )
        );
      }}
    >
      <a
        href=${fallback}
        @click=${(evt: MouseEvent) => {
          results.push(
            handleSubscriptionLinkClick(evt, {
              subscription,
              fallback,
              rel: 'fx:sub_access_url',
              ...options,
            })
          );
        }}
      >
        Link
      </a>
    </div>
  `);

  // Records what the browser would do and then stops it, so that tests never navigate.
  const guard = (evt: Event) => {
    defaultPrevented.push(evt.defaultPrevented);
    evt.preventDefault();
  };

  window.addEventListener('click', guard);
  const anchor = wrapper.querySelector('a') as HTMLAnchorElement;
  const click = (init: MouseEventInit = {}) => {
    const evt = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ...init });
    anchor.dispatchEvent(evt);
  };

  const cleanup = () => window.removeEventListener('click', guard);
  return { anchor, click, cleanup, requests, results, defaultPrevented };
}

describe('utils', () => {
  describe('open-subscription-link', () => {
    describe('getSubscriptionAccessURL', () => {
      it('returns the fresh link with query parameters applied', async () => {
        const { anchor, cleanup, requests } = await setup();
        const url = await getSubscriptionAccessURL(
          anchor,
          subscription,
          'fx:sub_access_url',
          'cart=checkout&sub_restart=auto'
        );

        cleanup();
        expect(url).to.equal(`${accessURL}&cart=checkout&sub_restart=auto`);
        expect(requests).to.have.length(1);
        expect(requests[0].url).to.equal(subscription);
        expect(requests[0].method).to.equal('GET');
        expect(requests[0].headers.get('cache-control')).to.equal('no-cache');
        expect(requests[0].headers.has('foxy-sub-access')).to.be.false;
      });

      it('returns the modification link for fx:sub_access_modification_url', async () => {
        const { anchor, cleanup } = await setup();
        const rel = 'fx:sub_access_modification_url';
        const url = await getSubscriptionAccessURL(anchor, subscription, rel);

        cleanup();
        expect(url).to.equal(modificationURL);
      });

      it('returns null when the response has no such link', async () => {
        const body = JSON.stringify({ _links: { self: { href: subscription } } });
        const { anchor, cleanup } = await setup({
          respond: () => Promise.resolve(new Response(body)),
        });

        const url = await getSubscriptionAccessURL(anchor, subscription, 'fx:sub_access_url');
        cleanup();
        expect(url).to.be.null;
      });

      it('returns null when the request fails', async () => {
        const { anchor, cleanup } = await setup({
          respond: () => Promise.resolve(new Response(null, { status: 500 })),
        });

        const url = await getSubscriptionAccessURL(anchor, subscription, 'fx:sub_access_url');
        cleanup();
        expect(url).to.be.null;
      });

      it('returns null when the request rejects', async () => {
        const { anchor, cleanup } = await setup({
          respond: () => Promise.reject(new Error('Network error')),
        });

        const url = await getSubscriptionAccessURL(anchor, subscription, 'fx:sub_access_url');
        cleanup();
        expect(url).to.be.null;
      });

      it('returns null for a link that is not http(s)', async () => {
        const body = JSON.stringify({
          _links: { 'fx:sub_access_url': { href: 'javascript:alert(1)' } },
        });

        const { anchor, cleanup } = await setup({
          respond: () => Promise.resolve(new Response(body)),
        });

        const url = await getSubscriptionAccessURL(anchor, subscription, 'fx:sub_access_url');
        cleanup();
        expect(url).to.be.null;
      });

      it('returns null without making a request when the subscription href is empty', async () => {
        const { anchor, cleanup, requests } = await setup();
        const url = await getSubscriptionAccessURL(anchor, '', 'fx:sub_access_url');
        cleanup();
        expect(url).to.be.null;
        expect(requests).to.be.empty;
      });
    });

    describe('handleSubscriptionLinkClick', () => {
      it('opens the fresh link in the same tab on a plain click', async () => {
        const assign = stub(subscriptionLinkNavigation, 'assign');
        const { anchor, click, cleanup, results, defaultPrevented } = await setup({
          options: { search: 'sub_cancel=true' },
        });

        click();
        expect(defaultPrevented).to.deep.equal([true]);
        expect(anchor).to.have.attribute('aria-busy', 'true');

        await results[0];
        cleanup();
        assign.restore();

        expect(anchor).to.not.have.attribute('aria-busy');
        expect(assign.callCount).to.equal(1);
        expect(assign.firstCall.args[0]).to.equal(`${accessURL}&sub_cancel=true`);
      });

      it('opens the fallback URL when the request fails', async () => {
        const assign = stub(subscriptionLinkNavigation, 'assign');
        const { click, cleanup, results } = await setup({
          respond: () => Promise.reject(new Error('Network error')),
        });

        click();
        await results[0];
        cleanup();
        assign.restore();

        expect(assign.callCount).to.equal(1);
        expect(assign.firstCall.args[0]).to.equal(fallback);
      });

      it('opens the fallback URL when the fresh response has no direct-open link', async () => {
        const assign = stub(subscriptionLinkNavigation, 'assign');
        const body = JSON.stringify({ _links: { self: { href: subscription } } });
        const { click, cleanup, results } = await setup({
          respond: () => Promise.resolve(new Response(body)),
        });

        click();
        await results[0];
        cleanup();
        assign.restore();

        expect(assign.callCount).to.equal(1);
        expect(assign.firstCall.args[0]).to.equal(fallback);
      });

      it('opens the fallback URL when the request takes longer than the timeout', async () => {
        const assign = stub(subscriptionLinkNavigation, 'assign');
        const { click, cleanup, results } = await setup({
          respond: () => new Promise(() => void 0),
          options: { timeout: 10 },
        });

        click();
        await results[0];
        cleanup();
        assign.restore();

        expect(assign.callCount).to.equal(1);
        expect(assign.firstCall.args[0]).to.equal(fallback);
      });

      it('leaves modified and non-primary clicks to the browser', async () => {
        const assign = stub(subscriptionLinkNavigation, 'assign');
        const { click, cleanup, results, requests, defaultPrevented } = await setup();

        click({ ctrlKey: true });
        click({ metaKey: true });
        click({ shiftKey: true });
        click({ altKey: true });
        click({ button: 1 });
        cleanup();
        assign.restore();

        expect(results).to.deep.equal([null, null, null, null, null]);
        expect(defaultPrevented).to.deep.equal([false, false, false, false, false]);
        expect(requests).to.be.empty;
        expect(assign.called).to.be.false;
      });

      it('ignores repeated clicks while the link is being fetched', async () => {
        const assign = stub(subscriptionLinkNavigation, 'assign');
        const { click, cleanup, results, requests, defaultPrevented } = await setup();

        click();
        click();
        await results[0];
        cleanup();
        assign.restore();

        expect(results[1]).to.be.null;
        expect(defaultPrevented).to.deep.equal([true, true]);
        expect(requests).to.have.length(1);
        expect(assign.callCount).to.equal(1);
      });

      it('opens a new tab synchronously, detaches its opener and then points it at the fresh link', async () => {
        const newWindow = { opener: window, location: { href: '' } } as unknown as Window;
        const open = stub(subscriptionLinkNavigation, 'open').returns(newWindow);
        const assign = stub(subscriptionLinkNavigation, 'assign');
        const { click, cleanup, results } = await setup({
          options: { newTab: true, search: 'cart=checkout' },
        });

        click();
        expect(open.callCount).to.equal(1);
        expect(newWindow.opener).to.be.null;
        expect(newWindow.location.href).to.equal('');

        await results[0];
        cleanup();
        open.restore();
        assign.restore();

        expect(newWindow.location.href).to.equal(`${accessURL}&cart=checkout`);
        expect(assign.called).to.be.false;
      });

      it('points the new tab at the fallback URL when the request fails', async () => {
        const newWindow = { opener: window, location: { href: '' } } as unknown as Window;
        const open = stub(subscriptionLinkNavigation, 'open').returns(newWindow);
        const { click, cleanup, results } = await setup({
          respond: () => Promise.resolve(new Response(null, { status: 500 })),
          options: { newTab: true },
        });

        click();
        await results[0];
        cleanup();
        open.restore();

        expect(newWindow.location.href).to.equal(fallback);
      });

      it('leaves the click to the browser when a new tab cannot be opened', async () => {
        const open = stub(subscriptionLinkNavigation, 'open').returns(null);
        const { click, cleanup, results, requests, defaultPrevented } = await setup({
          options: { newTab: true },
        });

        click();
        cleanup();
        open.restore();

        expect(results).to.deep.equal([null]);
        expect(defaultPrevented).to.deep.equal([false]);
        expect(requests).to.be.empty;
      });
    });
  });
});
