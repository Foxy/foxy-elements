import type { NucleonElement } from '../../../NucleonElement/NucleonElement';
import type { Data } from '../../types';

import { InternalAdminSubscriptionFormLinkControl as Control } from './InternalAdminSubscriptionFormLinkControl';
import { expect, fixture, html, waitUntil } from '@open-wc/testing';
import { getTestData } from '../../../../../testgen/getTestData';
import { stub } from 'sinon';
import { FetchEvent } from '../../../NucleonElement/FetchEvent';
import { subscriptionLinkNavigation } from '../../../../../utils/open-subscription-link';
import { InternalSubscriptionAccessButton } from '../../../../internal/InternalSubscriptionAccessButton/InternalSubscriptionAccessButton';

import '../../../NucleonElement/index';
import './index';

describe('AdminSubscriptionForm', () => {
  describe('InternalAdminSubscriptionFormLinkControl', () => {
    const OriginalResizeObserver = window.ResizeObserver;

    // @ts-expect-error disabling ResizeObserver because it errors in test env
    before(() => (window.ResizeObserver = undefined));
    after(() => (window.ResizeObserver = OriginalResizeObserver));

    it('imports and defines foxy-copy-to-clipboard', () => {
      expect(customElements.get('foxy-copy-to-clipboard')).to.exist;
    });

    it('imports and defines foxy-internal-control', () => {
      expect(customElements.get('foxy-internal-control')).to.exist;
    });

    it('imports and defines vcf-tooltip', () => {
      expect(customElements.get('vcf-tooltip')).to.exist;
    });

    it('imports and defines foxy-i18n', () => {
      expect(customElements.get('foxy-i18n')).to.exist;
    });

    it('defines itself as foxy-internal-admin-subscription-form-link-control', () => {
      expect(customElements.get('foxy-internal-admin-subscription-form-link-control')).to.equal(
        Control
      );
    });

    it('has a reactive property "search" that defaults to null', () => {
      expect(new Control()).to.have.property('search', null);
      expect(Control).to.have.deep.nested.property('properties.search', {});
    });

    it('extends InternalControl', () => {
      expect(new Control()).to.be.instanceOf(customElements.get('foxy-internal-control'));
    });

    it('renders a translatable label', async () => {
      const control = await fixture<Control>(html`
        <foxy-internal-admin-subscription-form-link-control>
        </foxy-internal-admin-subscription-form-link-control>
      `);

      const label = control.renderRoot.querySelector('foxy-i18n[infer=""][key="label"]');
      expect(label).to.exist;
    });

    it('renders a translatable helper text', async () => {
      const control = await fixture<Control>(html`
        <foxy-internal-admin-subscription-form-link-control>
        </foxy-internal-admin-subscription-form-link-control>
      `);

      const helperText = control.renderRoot.querySelector('foxy-i18n[infer=""][key="helper_text"]');
      expect(helperText).to.exist;
    });

    it('renders copy to clipboard button with link url', async () => {
      const data = await getTestData<Data>('./hapi/subscriptions/0?zoom=transaction_template');
      data._links['fx:sub_token_url'].href = 'https://example.com/sub_token_url';

      const nucleon = await fixture<NucleonElement<Data>>(html`
        <foxy-nucleon .data=${data}>
          <foxy-internal-admin-subscription-form-link-control search="cart=checkout" infer="">
          </foxy-internal-admin-subscription-form-link-control>
        </foxy-nucleon>
      `);

      const control = nucleon.firstElementChild as Control;
      control.inferProperties();
      await control.requestUpdate();

      const button = control.renderRoot.querySelector('foxy-copy-to-clipboard') as HTMLElement;
      expect(button).to.exist;
      expect(button).to.have.attribute('text', 'https://example.com/sub_token_url?cart=checkout');
    });

    describe('open action', () => {
      const accessURL = 'https://example.com/sub_access_url';

      const setup = async (
        withAccessLink: boolean,
        respond: (request: Request) => Promise<Response> = () =>
          Promise.resolve(new Response(null, { status: 500 }))
      ) => {
        const data = await getTestData<Data>('./hapi/subscriptions/0?zoom=transaction_template');
        data._links['fx:sub_token_url'].href = 'https://example.com/sub_token_url';

        if (withAccessLink) {
          // @ts-expect-error SDK doesn't have types for this link yet
          data._links['fx:sub_access_url'] = { href: `${accessURL}?expired=true` };
        }

        const requests: Request[] = [];
        const wrapper = await fixture<HTMLDivElement>(html`
          <div
            @fetch=${(evt: FetchEvent) => {
              requests.push(evt.request);
              evt.respondWith(respond(evt.request));
            }}
          >
            <foxy-nucleon .data=${data}>
              <foxy-internal-admin-subscription-form-link-control search="cart=checkout" infer="">
              </foxy-internal-admin-subscription-form-link-control>
            </foxy-nucleon>
          </div>
        `);

        const nucleon = wrapper.firstElementChild as NucleonElement<Data>;
        const control = nucleon.firstElementChild as Control;
        control.inferProperties();
        await control.requestUpdate();

        const button = control.renderRoot.querySelector(
          'foxy-internal-subscription-access-button[data-testid="open"]'
        ) as InternalSubscriptionAccessButton | null;

        const copy = control.renderRoot.querySelector('foxy-copy-to-clipboard') as HTMLElement;
        return { button, copy, data, requests };
      };

      it('renders an "Open" button when the subscription has fx:sub_access_url', async () => {
        const { button, data } = await setup(true);
        expect(button).to.be.instanceOf(InternalSubscriptionAccessButton);
        expect(button).to.have.attribute('infer', 'open');
        expect(button).to.have.attribute('target', '_blank');
        expect(button).to.have.attribute('search', 'cart=checkout');
        expect(button).to.have.attribute('href', data._links.self.href);
        expect(button).to.have.attribute('rel', 'fx:sub_access_url');
      });

      it('renders no "Open" button when the subscription has no fx:sub_access_url', async () => {
        const { button, copy } = await setup(false);
        expect(button).to.be.null;
        expect(copy).to.exist;
      });

      it('opens a fresh fx:sub_access_url in a new tab on click while Copy URL keeps the sub_token_url-based link', async () => {
        const newWindow = { opener: window, location: { href: '' }, close: stub() };
        const open = stub(subscriptionLinkNavigation, 'open').returns(
          newWindow as unknown as Window
        );

        const body = JSON.stringify({ _links: { 'fx:sub_access_url': { href: accessURL } } });

        try {
          const { button, copy, data, requests } = await setup(true, () =>
            Promise.resolve(new Response(body))
          );

          await button!.updateComplete;
          button!.renderRoot.querySelector('button')!.click();
          expect(open.callCount).to.equal(1);
          expect(newWindow.opener).to.be.null;

          await waitUntil(() => newWindow.location.href !== '', undefined, { timeout: 5000 });
          expect(newWindow.location.href).to.equal(`${accessURL}?cart=checkout`);
          expect(requests[0].url).to.equal(data._links.self.href);
          expect(copy).to.have.attribute('text', 'https://example.com/sub_token_url?cart=checkout');
        } finally {
          open.restore();
        }
      });
    });
  });
});
