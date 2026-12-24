import type { FetchEvent } from '../../public/NucleonElement/FetchEvent';
import type { I18n } from '../../public/I18n/I18n';

import './index';

import { InternalSubscriptionAccessButton as Button } from './InternalSubscriptionAccessButton';
import { expect, fixture, html, waitUntil } from '@open-wc/testing';
import { subscriptionLinkNavigation } from '../../../utils/open-subscription-link';
import { stub } from 'sinon';

const subscription = 'https://demo.api/hapi/subscriptions/0';
const accessURL = 'https://example.com/cart?sub_access=xyz';
const body = JSON.stringify({ _links: { 'fx:sub_access_url': { href: accessURL } } });

type Respond = (request: Request) => Promise<Response>;

async function setup(respond: Respond = () => Promise.resolve(new Response(body)), attrs = {}) {
  const requests: Request[] = [];
  const wrapper = await fixture<HTMLDivElement>(html`
    <div
      @fetch=${(evt: FetchEvent) => {
        requests.push(evt.request);
        evt.respondWith(respond(evt.request));
      }}
    >
      <foxy-internal-subscription-access-button href=${subscription} search="cart=checkout">
      </foxy-internal-subscription-access-button>
    </div>
  `);

  const element = wrapper.firstElementChild as Button;
  Object.assign(element, attrs);
  await element.updateComplete;

  const getButton = () => element.renderRoot.querySelector('button') as HTMLButtonElement;
  const getKey = () => element.renderRoot.querySelector('foxy-i18n')?.getAttribute('key');
  const click = () => getButton().click();

  return { element, requests, getButton, getKey, click };
}

function createWindow() {
  const close = stub();
  const win = { opener: window as Window | null, location: { href: '' }, close };
  return win as unknown as Window & { close: typeof close };
}

describe('InternalSubscriptionAccessButton', () => {
  it('imports and defines itself as foxy-internal-subscription-access-button', () => {
    expect(customElements.get('foxy-internal-subscription-access-button')).to.equal(Button);
  });

  it('has reactive properties with defaults', () => {
    expect(Button).to.have.deep.nested.property('properties.disabled', {
      type: Boolean,
      reflect: true,
    });

    expect(Button).to.have.nested.property('properties.target');
    expect(Button).to.have.nested.property('properties.search');
    expect(Button).to.have.nested.property('properties.href');
    expect(Button).to.have.nested.property('properties.rel');
    expect(Button).to.have.deep.nested.property('properties.timeout', { type: Number });

    const element = new Button();
    expect(element).to.have.property('disabled', false);
    expect(element).to.have.property('target', null);
    expect(element).to.have.property('search', null);
    expect(element).to.have.property('href', null);
    expect(element).to.have.property('rel', 'fx:sub_access_url');
    expect(element).to.have.property('timeout', 10000);
  });

  it('renders a button with the "label" caption', async () => {
    const { getButton, getKey } = await setup();
    expect(getButton()).to.exist;
    expect(getButton()).to.have.attribute('aria-busy', 'false');
    expect(getButton()).to.have.attribute('aria-disabled', 'false');
    expect(getKey()).to.equal('label');
  });

  it('fetches the subscription again and opens the fresh link in the same tab', async () => {
    const assign = stub(subscriptionLinkNavigation, 'assign');

    try {
      const { element, requests, getButton, getKey, click } = await setup();
      click();
      await element.updateComplete;

      expect(getKey()).to.equal('label_busy');
      expect(getButton()).to.have.attribute('aria-busy', 'true');
      expect(getButton()).to.have.attribute('aria-disabled', 'true');

      await waitUntil(() => assign.called, undefined, { timeout: 5000 });
      expect(assign.firstCall.args[0]).to.equal(`${accessURL}&cart=checkout`);
      expect(requests).to.have.length(1);
      expect(requests[0].url).to.equal(subscription);
      expect(requests[0].headers.get('cache-control')).to.equal('no-cache');

      // The page is about to unload.
      await element.updateComplete;
      expect(getKey()).to.equal('label_busy');
    } finally {
      assign.restore();
    }
  });

  it('opens a new tab inside the click, detaches its opener and then points it at the fresh link', async () => {
    const win = createWindow();
    const open = stub(subscriptionLinkNavigation, 'open').returns(win);

    try {
      const { element, getKey, click } = await setup(undefined, { target: '_blank' });
      click();

      expect(open.callCount).to.equal(1);
      expect(win.opener).to.be.null;

      await waitUntil(() => win.location.href !== '', undefined, { timeout: 5000 });
      expect(win.location.href).to.equal(`${accessURL}&cart=checkout`);
      expect(win.close).to.not.have.been.called;

      await element.updateComplete;
      expect(getKey()).to.equal('label');
    } finally {
      open.restore();
    }
  });

  it('shows "label_fail", closes the new tab and opens nothing when the request fails', async () => {
    const win = createWindow();
    const open = stub(subscriptionLinkNavigation, 'open').returns(win);
    const assign = stub(subscriptionLinkNavigation, 'assign');

    try {
      const { element, getButton, getKey, click } = await setup(
        () => Promise.resolve(new Response(null, { status: 500 })),
        { target: '_blank' }
      );

      click();
      await waitUntil(() => getKey() === 'label_fail', undefined, { timeout: 5000 });
      await element.updateComplete;

      expect(win.close).to.have.been.calledOnce;
      expect(win.location.href).to.equal('');
      expect(assign).to.not.have.been.called;
      expect(getButton()).to.have.class('text-error');
      expect(getButton()).to.have.attribute('aria-busy', 'false');
      expect(getButton()).to.have.attribute('aria-disabled', 'false');
    } finally {
      open.restore();
      assign.restore();
    }
  });

  it('shows "label_fail" when the response has no such link', async () => {
    const assign = stub(subscriptionLinkNavigation, 'assign');
    const empty = JSON.stringify({ _links: {} });

    try {
      const { getKey, click } = await setup(() => Promise.resolve(new Response(empty)));
      click();
      await waitUntil(() => getKey() === 'label_fail', undefined, { timeout: 5000 });
      expect(assign).to.not.have.been.called;
    } finally {
      assign.restore();
    }
  });

  it('shows "label_fail" when the request takes longer than the timeout', async () => {
    const assign = stub(subscriptionLinkNavigation, 'assign');

    try {
      const { getKey, click } = await setup(() => new Promise<Response>(() => void 0), {
        timeout: 50,
      });

      click();
      await waitUntil(() => getKey() === 'label_fail', undefined, { timeout: 5000 });
      expect(assign).to.not.have.been.called;
    } finally {
      assign.restore();
    }
  });

  it('shows "label_blocked" without making a request when the browser blocks the new tab', async () => {
    const open = stub(subscriptionLinkNavigation, 'open').returns(null);

    try {
      const { element, requests, getButton, getKey, click } = await setup(undefined, {
        target: '_blank',
      });

      click();
      await element.updateComplete;

      expect(getKey()).to.equal('label_blocked');
      expect(getButton()).to.have.class('text-error');
      expect(requests).to.be.empty;
    } finally {
      open.restore();
    }
  });

  it('tries again on the next click after an error', async () => {
    const assign = stub(subscriptionLinkNavigation, 'assign');
    let fail = true;

    try {
      const { requests, getKey, click } = await setup(() =>
        Promise.resolve(fail ? new Response(null, { status: 500 }) : new Response(body))
      );

      click();
      await waitUntil(() => getKey() === 'label_fail', undefined, { timeout: 5000 });

      fail = false;
      click();
      await waitUntil(() => assign.called, undefined, { timeout: 5000 });
      expect(requests).to.have.length(2);
      expect(assign.firstCall.args[0]).to.equal(`${accessURL}&cart=checkout`);
    } finally {
      assign.restore();
    }
  });

  it('ignores clicks while the link is being fetched', async () => {
    const assign = stub(subscriptionLinkNavigation, 'assign');
    let resolve: (response: Response) => void = () => void 0;

    try {
      const { element, requests, click } = await setup(
        () => new Promise<Response>(r => (resolve = r))
      );

      click();
      click();
      await element.updateComplete;
      click();

      expect(requests).to.have.length(1);
      resolve(new Response(body));
      await waitUntil(() => assign.called, undefined, { timeout: 5000 });
      expect(assign.callCount).to.equal(1);
    } finally {
      assign.restore();
    }
  });

  it('does nothing when disabled', async () => {
    const { element, requests, getButton } = await setup(undefined, { disabled: true });
    await element.open();

    expect(getButton()).to.have.attribute('disabled');
    expect(getButton()).to.have.attribute('aria-disabled', 'true');
    expect(requests).to.be.empty;
  });

  it('keeps its height in every state, even in a narrow container', async () => {
    const I18nElement = customElements.get('foxy-i18n') as unknown as typeof I18n;
    I18nElement.i18next.addResourceBundle('en', 'shared', {
      label: 'Update billing',
      label_busy: 'Opening…',
      label_fail: "Couldn't open. Retry",
      label_blocked: 'Pop-up blocked. Retry',
    });

    const assign = stub(subscriptionLinkNavigation, 'assign');
    let resolve: (response: Response) => void = () => void 0;

    try {
      const { element, getButton, getKey, click } = await setup(
        () => new Promise<Response>(r => (resolve = r)),
        { lang: 'en' }
      );

      element.style.maxWidth = '1px';
      await element.updateComplete;
      const caption = () => {
        const i18n = element.renderRoot.querySelector('foxy-i18n') as I18n | null;
        return i18n?.renderRoot.textContent?.trim();
      };
      await waitUntil(() => caption() === 'Update billing', undefined, { timeout: 5000 });
      const height = getButton().getBoundingClientRect().height;

      click();
      await waitUntil(() => caption() === 'Opening…', undefined, { timeout: 5000 });
      expect(getButton().getBoundingClientRect().height).to.equal(height);

      resolve(new Response(null, { status: 500 }));
      await waitUntil(() => getKey() === 'label_fail', undefined, { timeout: 5000 });
      await waitUntil(() => caption() === "Couldn't open. Retry", undefined, { timeout: 5000 });
      expect(getButton().getBoundingClientRect().height).to.equal(height);
    } finally {
      assign.restore();
    }
  });
});
