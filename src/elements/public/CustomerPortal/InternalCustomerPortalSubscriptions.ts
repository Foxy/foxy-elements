import { ConfigurableMixin, Renderer } from '../../../mixins/configurable';
import { Graph, Rels } from '@foxy.io/sdk/customer';
import {
  CSSResultArray,
  LitElement,
  PropertyDeclarations,
  TemplateResult,
  html,
} from 'lit-element';

import { FormDialog } from '../FormDialog/FormDialog';
import { FormRendererContext } from '../FormDialog/types';
import { ItemRenderer } from '../CollectionPage/types';
import { PageRenderer } from '../CollectionPages/types';
import { BooleanSelector, Resource } from '@foxy.io/sdk/core';
import { SubscriptionForm } from '../SubscriptionForm/SubscriptionForm';
import { ThemeableMixin } from '../../../mixins/themeable';
import { TranslatableMixin } from '../../../mixins/translatable';
import { classMap } from '../../../utils/class-map';
import { ifDefined } from 'lit-html/directives/if-defined';
import { InferrableMixin } from '../../../mixins/inferrable';
import { cardStyles } from '../../../utils/lumo-part-styles';
import { hasSubscriptionAccessLink } from '../../../utils/open-subscription-link';

/**
 * Matches the layout and type of `foxy-internal-customer-portal-link`, which sets these inside its
 * own shadow root. Utility classes on the button would have no effect where it's rendered.
 */
const ACTION_BUTTON_STYLE = [
  'display: block',
  'font-size: var(--lumo-font-size-m, 1rem)',
  'line-height: var(--lumo-line-height-m, 1.625)',
  'letter-spacing: 0.025em',
].join('; ');

const Base = TranslatableMixin(ConfigurableMixin(ThemeableMixin(InferrableMixin(LitElement))));

export class InternalCustomerPortalSubscriptions extends Base {
  static get styles(): CSSResultArray {
    return [super.styles, cardStyles];
  }

  static get properties(): PropertyDeclarations {
    return {
      ...super.properties,
      settings: { attribute: false },
      customer: { attribute: false },
      group: { type: String },
    };
  }

  settings: Resource<Rels.CustomerPortalSettings> | null = null;

  customer: Resource<Graph> | null = null;

  group = '';

  private readonly __renderFormHeaderActionsUpdate: Renderer<SubscriptionForm> = (html, host) => {
    const hasEnded = !!host.data?.end_date && new Date(host.data.end_date).getTime() <= Date.now();
    let billingLink = '';

    if (!hasEnded && host.in({ idle: 'snapshot' })) {
      const link = host.data._links['fx:sub_token_url'].href;
      const updateBillingURL = new URL(link);

      updateBillingURL.searchParams.set('cart', 'checkout');
      updateBillingURL.searchParams.set('sub_restart', 'auto');
      billingLink = updateBillingURL.toString();
    }

    return html`
      ${host.renderTemplateOrSlot('header:actions:update:before')}
      ${hasSubscriptionAccessLink(host.data, 'fx:sub_access_url')
        ? html`
            <foxy-internal-subscription-access-button
              data-testid="header:actions:update"
              style=${ACTION_BUTTON_STYLE}
              search="cart=checkout&sub_restart=auto"
              lang=${host.lang}
              href=${host.data?._links.self.href ?? ''}
              rel="fx:sub_access_url"
              ns="${host.ns} update-billing-button"
              ?disabled=${hasEnded || !host.in('idle')}
            >
            </foxy-internal-subscription-access-button>
          `
        : html`
            <foxy-internal-customer-portal-link
              data-testid="header:actions:update"
              href=${billingLink}
              ?disabled=${hasEnded || !host.in('idle')}
            >
              <foxy-i18n lang=${host.lang} key="update_billing" ns=${host.ns}></foxy-i18n>
            </foxy-internal-customer-portal-link>
          `}
      ${host.renderTemplateOrSlot('header:actions:update:after')}
    `;
  };

  private readonly __renderFormHeaderActionsEnd: Renderer<SubscriptionForm> = (html, host) => {
    const hasEndDate = !!host.data?.end_date && host.data.end_date !== '0000-00-00';
    let cancelLink = '';

    if (!hasEndDate && host.in({ idle: 'snapshot' })) {
      const cancelURL = new URL(host.data._links['fx:sub_token_url'].href);

      cancelURL.searchParams.set('sub_cancel', 'true');
      cancelLink = cancelURL.toString();
    }

    return html`
      ${host.renderTemplateOrSlot('header:actions:end:before')}
      ${hasSubscriptionAccessLink(host.data, 'fx:sub_access_url')
        ? html`
            <foxy-internal-subscription-access-button
              data-testid="header:actions:end"
              style=${ACTION_BUTTON_STYLE}
              search="sub_cancel=true"
              lang=${host.lang}
              href=${host.data?._links.self.href ?? ''}
              rel="fx:sub_access_url"
              ns="${host.ns} end-subscription-button"
              ?disabled=${hasEndDate || !host.in('idle')}
            >
            </foxy-internal-subscription-access-button>
          `
        : html`
            <foxy-internal-customer-portal-link
              data-testid="header:actions:end"
              href=${cancelLink}
              ?disabled=${hasEndDate || !host.in('idle')}
            >
              <foxy-i18n lang=${host.lang} key="end_subscription" ns=${host.ns}></foxy-i18n>
            </foxy-internal-customer-portal-link>
          `}
      ${host.renderTemplateOrSlot('header:actions:end:after')}
    `;
  };

  private readonly __renderFormHeaderActions: Renderer<SubscriptionForm> = (html, host) => {
    const isUpdateActionHidden = host.hiddenSelector.matches('header:actions:update');
    const isEndActionHidden = host.hiddenSelector.matches('header:actions:end');

    return html`
      <style>
        main {
          display: flex;
          gap: var(--lumo-space-m);
          color: var(--lumo-secondary-color);
        }
      </style>

      ${host.renderTemplateOrSlot('header:actions:before')}

      <div data-testid="header:actions">
        ${isUpdateActionHidden ? '' : this.__renderFormHeaderActionsUpdate(html, host)}
        ${isEndActionHidden ? '' : this.__renderFormHeaderActionsEnd(html, host)}
      </div>

      ${host.renderTemplateOrSlot('header:actions:after')}
    `;
  };

  private readonly __renderFormItemsActionsUpdate: Renderer<SubscriptionForm> = (html, host) => {
    const itemsLink = host.data?._links['fx:sub_modification_url']?.href ?? '';
    const hasEnded = !!host.data?.end_date && new Date(host.data.end_date).getTime() <= Date.now();

    return html`
      ${host.renderTemplateOrSlot('items:actions:update:before')}
      ${hasSubscriptionAccessLink(host.data, 'fx:sub_access_modification_url')
        ? html`
            <foxy-internal-subscription-access-button
              data-testid="items:actions:update"
              style=${ACTION_BUTTON_STYLE}
              lang=${host.lang}
              href=${host.data?._links.self.href ?? ''}
              rel="fx:sub_access_modification_url"
              ns="${host.ns} update-items-button"
              ?disabled=${hasEnded || !host.in('idle')}
            >
            </foxy-internal-subscription-access-button>
          `
        : html`
            <foxy-internal-customer-portal-link
              data-testid="items:actions:update"
              class="text-primary"
              href=${itemsLink}
              ?disabled=${hasEnded || !host.in('idle')}
            >
              <foxy-i18n lang=${host.lang} key="update_items" ns=${host.ns}></foxy-i18n>
            </foxy-internal-customer-portal-link>
          `}
      ${host.renderTemplateOrSlot('items:actions:update:after')}
    `;
  };

  private readonly __renderForm = (ctx: FormRendererContext) => {
    const templates = { ...ctx.dialog.templates };
    const originalHeaderAfterRenderer = templates['header:after'];
    const originalItemsActionsAfterRenderer = templates['items:actions:after'];

    templates['header:after'] = (html, host) => {
      const actionsHidden = host.hiddenSelector.matches('header:actions', true);
      return html`
        ${actionsHidden ? '' : this.__renderFormHeaderActions(html, host)}
        ${originalHeaderAfterRenderer?.(html, host)}
      `;
    };

    templates['items:actions:after'] = (html, host) => {
      const hasUpdateLink = !!host.data?._links['fx:sub_modification_url'];
      const isUpdateHidden = host.hiddenSelector.matches('items:actions:update', true);
      const isUpdateRendered = hasUpdateLink && !isUpdateHidden;

      return html`
        ${isUpdateRendered ? this.__renderFormItemsActionsUpdate(html, host) : ''}
        ${originalItemsActionsAfterRenderer?.(html, host)}
      `;
    };

    return html`
      <foxy-subscription-form
        disabledcontrols=${ctx.dialog.disabledControls.toString()}
        readonlycontrols=${ctx.dialog.readonlyControls.toString()}
        hiddencontrols=${new BooleanSelector(
          `attributes timestamps start-date past-due-amount customer ${ctx.dialog.hiddenSelector}`
        )}
        settings=${JSON.stringify(this.settings)}
        parent=${ctx.dialog.parent}
        group=${ctx.dialog.group}
        lang=${ctx.dialog.lang}
        href=${ctx.dialog.href}
        ns="${ctx.dialog.ns} ${customElements.get('foxy-subscription-form')?.defaultNS ?? ''}"
        id="form"
        .templates=${templates}
        @update=${ctx.handleUpdate}
        @fetch=${ctx.handleFetch}
      >
      </foxy-subscription-form>
    `;
  };

  private readonly __renderPageItem: ItemRenderer = ({ html, ...ctx }) => {
    return html`
      <button
        class=${classMap({
          'block w-full p-m lumo-card': true,
          'focus-outline-none focus-border-primary': true,
          'hover-border-contrast-30': ctx.data !== null,
        })}
        ?disabled=${ctx.data === null}
        @click=${(evt: Event) => {
          const url = new URL(ctx.href);
          url.searchParams.set('zoom', 'transaction_template:items');
          this.__subscriptionDialog.href = url.toString();
          this.__subscriptionDialog.show(evt.currentTarget as HTMLButtonElement);
        }}
      >
        <foxy-subscription-card
          hiddencontrols="email"
          settings=${JSON.stringify(this.settings)}
          parent=${ctx.parent}
          group=${ctx.group}
          lang=${ctx.lang}
          href=${ctx.href}
          ns="${ctx.ns} ${customElements.get('foxy-subscription-card')?.defaultNS ?? ''}"
          .templates=${ctx.templates}
        >
        </foxy-subscription-card>
      </button>
    `;
  };

  private readonly __renderPage: PageRenderer<any> = ({ html, ...ctx }) => {
    return html`
      <foxy-collection-page
        ns=${ctx.ns}
        href=${ctx.href}
        lang=${ctx.lang}
        group=${ctx.group}
        class="space-y-m"
        .item=${this.__renderPageItem}
        .templates=${ctx.templates}
      >
      </foxy-collection-page>
    `;
  };

  private readonly __renderHeader = () => {
    return html`
      ${this.renderTemplateOrSlot('header:before')}

      <foxy-i18n
        class="block text-l font-medium"
        lang=${this.lang}
        key="subscription_plural"
        ns=${this.ns}
      >
      </foxy-i18n>

      ${this.renderTemplateOrSlot('header:after')}
    `;
  };

  private readonly __renderList = () => {
    const disabledSelector = this.disabledSelector.zoom('list');
    const readonlySelector = this.readonlySelector.zoom('list');
    const hiddenSelector = this.hiddenSelector.zoom('list');
    const extendedHiddenControlsArray = [hiddenSelector.zoom('form').toString(), 'end-date'];

    return html`
      ${this.renderTemplateOrSlot('list:before')}

      <foxy-form-dialog
        readonlycontrols=${readonlySelector.zoom('form').toString()}
        disabledcontrols=${disabledSelector.zoom('form').toString()}
        hiddencontrols=${extendedHiddenControlsArray.join(' ').trim()}
        header="update"
        parent=${ifDefined(this.customer?._links['fx:subscriptions'].href)}
        group=${this.group}
        lang=${this.lang}
        ns=${this.ns}
        id="subscription-dialog"
        alert
        .form=${this.__renderForm}
        .templates=${this.getNestedTemplates('list:form')}
      >
      </foxy-form-dialog>

      <foxy-collection-pages
        class="block space-y-m"
        first=${this.__activeSubscriptionsLink}
        group=${this.group}
        lang=${this.lang}
        ns=${this.ns}
        manual
        .page=${this.__renderPage}
        .templates=${this.getNestedTemplates('list:card')}
      >
      </foxy-collection-pages>

      ${this.renderTemplateOrSlot('list:after')}
    `;
  };

  render(): TemplateResult {
    return html`
      <div class="space-y-s" data-testid="subscriptions">
        ${this.hiddenSelector.matches('header', true) ? '' : this.__renderHeader()}
        ${this.hiddenSelector.matches('list', true) ? '' : this.__renderList()}
      </div>
    `;
  }

  private get __subscriptionDialog() {
    return this.renderRoot.querySelector('#subscription-dialog') as FormDialog;
  }

  private get __activeSubscriptionsLink() {
    try {
      const url = new URL(this.customer!._links['fx:subscriptions'].href);
      url.searchParams.set('zoom', 'transaction_template:items');
      return url.toString();
    } catch {
      return '';
    }
  }
}
