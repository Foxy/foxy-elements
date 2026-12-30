import type { PropertyDeclarations, TemplateResult } from 'lit-element';
import type { NucleonElement } from '../NucleonElement/NucleonElement';
import type { HALJSONResource } from '../NucleonElement/types';
import type { Resource } from '@foxy.io/sdk/core';
import type { Badge } from '../../internal/InternalForm/types';
import type { Data } from './types';
import type { Rels } from '@foxy.io/sdk/backend';
import type { ScopeRule } from '../../../utils/user-scope';

import { BooleanSelector, getResourceId } from '@foxy.io/sdk/core';
import { TranslatableMixin } from '../../../mixins/translatable';
import { ResponsiveMixin } from '../../../mixins/responsive';
import { InternalForm } from '../../internal/InternalForm/InternalForm';
import { ifDefined } from 'lit-html/directives/if-defined';
import { filterZoom, parseUserScope } from '../../../utils/user-scope';
import { html, svg } from 'lit-element';

import uainfer from 'uainfer/src/uainfer.js';

const NS = 'transaction';
const Base = ResponsiveMixin(TranslatableMixin(InternalForm, NS));

/**
 * Transaction summary page (`fx:transaction`).
 *
 * @element foxy-transaction
 * @since 1.17.0
 */
export class Transaction extends Base<Data> {
  static get properties(): PropertyDeclarations {
    return {
      ...super.properties,
      hostedPaymentGatewaysHelper: { attribute: 'hosted-payment-gateways-helper' },
      paymentGatewaysHelper: { attribute: 'payment-gateways-helper' },
      getSubscriptionPageHref: { attribute: false },
      getCustomerPageHref: { attribute: false },
      getProductPageHref: { attribute: false },
      localeCodes: { attribute: 'locale-codes' },
    };
  }

  /** URL of the `fx:hosted_payment_gateways` property helper resource. */
  hostedPaymentGatewaysHelper: string | null = null;

  /** URL of the `fx:payment_gateways` property helper resource. */
  paymentGatewaysHelper: string | null = null;

  /** Link to the `fx:locale_codes` property helper for currency formatting. */
  localeCodes: string | null = null;

  getSubscriptionPageHref: ((href: string) => string) | null = null;

  getCustomerPageHref: ((href: string) => string) | null = null;

  /** Returns the URL of a product's page for its `self` link, for the link from an item to its product. */
  getProductPageHref: ((href: string) => string) | null = null;

  private readonly __webhooksBulkActions = [
    {
      name: 'refeed',
      onClick: async (selection: Resource<Rels.Webhook>[]) => {
        if (!this.data) return;

        const url = this.data._links['fx:send_webhooks'].href;
        const api = new Transaction.API(this);
        const response = await api.fetch(url, {
          method: 'POST',
          body: JSON.stringify({
            refeed_hooks: selection.map(hook => getResourceId(hook._links['self'].href)),
            event: 'refeed',
          }),
        });

        selection.forEach(hook => {
          Transaction.Rumour('').share({
            related: [
              ...selection.map(hook => hook._links['fx:logs'].href),
              ...selection.map(hook => hook._links['fx:statuses'].href),
            ],
            source: hook._links.self.href,
            data: hook,
          });
        });

        if (!response.ok) throw new Error(await response.text());
      },
    },
  ];

  // Not `scopeCollection`: a read-only transaction would lock the customer and webhook blocks too.
  get scopeRules(): ScopeRule[] {
    return [
      { path: 'customer', collection: 'customers' },
      { path: 'items', collection: 'transactions', readonlyIfNoWrite: true },
      { path: 'custom-fields', collection: 'transactions', readonlyIfNoWrite: true },
      { path: 'attributes', collection: 'transactions', readonlyIfNoWrite: true },
      { path: 'actions:capture', collection: 'transactions', need: 'write' },
      { path: 'actions:void', collection: 'transactions', need: 'write' },
      { path: 'actions:refund', collection: 'transactions', need: 'write' },
      { path: 'actions:archive', collection: 'transactions', need: 'write' },
      { path: 'actions:folder', collection: 'transactions', need: 'write' },
      { path: 'actions:send-emails', collection: 'transactions', need: 'resend' },
      { path: 'actions:subscription', collection: 'subscriptions' },
      // The webhooks list and the folders come from links on the store.
      { path: 'webhooks', collection: 'stores' },
      { path: 'actions:folder', collection: 'stores' },
      { path: 'webhooks', collection: 'webhooks' },
      { path: 'webhooks:refeed', collection: 'webhooks', need: 'resend' },
      { path: 'datafeed:process-webhook', collection: 'webhooks', need: 'resend' },
    ];
  }

  get readonlySelector(): BooleanSelector {
    const alwaysMatch = [
      'billing-addresses',
      'datafeed:data-is-fed',
      'webhooks:dialog:url',
      super.readonlySelector,
    ];

    // The API offers these links only on stores that allow transaction editing. A verified
    // transaction gets neither void nor refund, only capture, which charges the current total.
    const links = this.data?._links;
    const isEditable = Boolean(links?.['fx:void'] ?? links?.['fx:refund'] ?? links?.['fx:capture']);
    if (!isEditable) alwaysMatch.push('items', 'attributes', 'custom-fields');
    return new BooleanSelector(alwaysMatch.join(' ').trim());
  }

  get hiddenSelector(): BooleanSelector {
    const alwaysMatch = [
      'billing-addresses:dialog:delete',
      'billing-addresses:dialog:timestamps',
      'webhooks:dialog:header:copy-json',
      'webhooks:dialog:header:copy-id',
      'webhooks:dialog:timestamps',
      'webhooks:dialog:name',
      'webhooks:dialog:query',
      'webhooks:dialog:encryption-key',
      'webhooks:dialog:delete',
      super.hiddenSelector,
    ];

    const type = this.data?.type;

    if (!this.data?._links['fx:subscription']) alwaysMatch.unshift('subscription');
    if (type === 'subscription_modification') alwaysMatch.unshift('actions');

    if (type === 'updateinfo') {
      alwaysMatch.unshift('not=customer,subscription,payments,custom-fields,attributes');
    }

    if (type === 'subscription_cancellation') {
      alwaysMatch.unshift('not=customer,subscription,custom-fields,attributes');
    }

    if (!this.__storeLoader?.data?.use_webhook) alwaysMatch.unshift('datafeed');
    if (!this.__emailTemplateSubject && !this.__isTemplateSetUnknownForScope) {
      alwaysMatch.unshift('actions:send-emails');
    }

    return new BooleanSelector(alwaysMatch.join(' ').trim());
  }

  get headerSubtitleOptions(): Record<string, unknown> {
    const source = this.data?.source;
    const type = this.data?.type;

    let context = '';

    if (type === 'updateinfo') {
      if (!source || source?.startsWith('cit_')) {
        context = 'customer_changed_payment_method';
      } else if (source === 'mit_uoe') {
        context = 'admin_changed_payment_method_with_uoe';
      } else if (source === 'mit_api') {
        context = 'integration_changed_payment_method';
      } else {
        context = 'admin_changed_payment_method';
      }
    } else if (type === 'subscription_modification') {
      if (!source || source?.startsWith('cit_')) {
        context = 'customer_changed_subscription';
      } else if (source === 'mit_uoe') {
        context = 'admin_changed_subscription_with_uoe';
      } else if (source === 'mit_api') {
        context = 'integration_changed_subscription';
      } else {
        context = 'admin_changed_subscription';
      }
    } else if (type === 'subscription_renewal') {
      if (source === 'mit_recurring') {
        context = 'subscription_renewal_attempt';
      } else if (source === 'mit_recurring_reattempt_automated') {
        context = 'subscription_renewal_automated_reattempt';
      } else if (source === 'mit_recurring_reattempt_manual') {
        context = 'subscription_renewal_manual_reattempt';
      }
    } else if (type === 'subscription_cancellation') {
      if (source === 'cit_recurring_cancellation') {
        context = 'customer_canceled_subscription';
      } else if (source === 'mit_recurring_cancellation') {
        context = 'admin_canceled_subscription';
      }
    } else {
      if (this.data?._links['fx:subscription']) {
        if (source?.startsWith('cit_')) {
          context = 'customer_subscribed';
        } else if (source === 'mit_uoe') {
          context = 'admin_subscribed_with_uoe';
        } else if (source === 'mit_api') {
          context = 'integration_subscribed';
        }
      } else {
        if (source?.startsWith('cit_')) {
          context = 'customer_placed_order';
        } else if (source === 'mit_uoe') {
          context = 'admin_placed_order_with_uoe';
        } else if (source === 'mit_api') {
          context = 'integration_placed_order';
        }
      }
    }

    return {
      transaction_date: this.data?.transaction_date,
      ip_country: this.data?.ip_country,
      context,
    };
  }

  get headerSubtitleBadges(): Badge[] {
    const badges = super.headerSubtitleBadges;
    const folder = this.data?._embedded?.['fx:folder'];

    if (folder?.name) {
      const folderColor = folder.color ?? '';
      const colors: Record<string, string> = {
        'red': 'bg-folder-red text-white',
        'red_pale': 'bg-folder-red-pale text-black',
        'green': 'bg-folder-green text-white',
        'green_pale': 'bg-folder-green-pale text-black',
        'blue': 'bg-folder-blue text-white',
        'blue_pale': 'bg-folder-blue-pale text-black',
        'orange': 'bg-folder-orange text-white',
        'orange_pale': 'bg-folder-orange-pale text-black',
        'violet': 'bg-folder-violet text-white',
        'violet_pale': 'bg-folder-violet-pale text-black',
        '': 'bg-contrast-5 text-body',
      };

      badges.push({
        class: colors[folderColor in colors ? folderColor : ''],
        icon: svg`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" style="width: 1em; height: 1em;"><path d="M3.75 3A1.75 1.75 0 0 0 2 4.75v3.26a3.235 3.235 0 0 1 1.75-.51h12.5c.644 0 1.245.188 1.75.51V6.75A1.75 1.75 0 0 0 16.25 5h-4.836a.25.25 0 0 1-.177-.073L9.823 3.513A1.75 1.75 0 0 0 8.586 3H3.75ZM3.75 9A1.75 1.75 0 0 0 2 10.75v4.5c0 .966.784 1.75 1.75 1.75h12.5A1.75 1.75 0 0 0 18 15.25v-4.5A1.75 1.75 0 0 0 16.25 9H3.75Z" /></svg>`,
        text: folder.name,
      });
    }

    if (this.data?.hide_transaction) badges.push({ key: 'archived' });
    if (this.data?.is_test) badges.push({ key: 'test' });

    return badges;
  }

  get headerCopyIdValue(): string {
    return this.data?.display_id?.toString() ?? '';
  }

  renderHeaderActions(): TemplateResult {
    const store = this.__storeLoader?.data;
    const foldersHref = store?._links['fx:transaction_folders'].href;

    return html`
      <foxy-internal-transaction-actions-control
        currency-display=${store?.use_international_currency_symbol ? 'code' : 'symbol'}
        folders=${ifDefined(foldersHref)}
        infer="actions"
      >
      </foxy-internal-transaction-actions-control>
    `;
  }

  renderBody(): TemplateResult {
    const alertStatuses = ['problem', 'pending_fraud_review', 'rejected', 'declined'];
    const hidden = this.hiddenSelector;

    // Each link is built on its own. The webhooks link needs the store, which loads
    // separately, and must not hold back the items and shipments lists.
    const withParam = (href: string | undefined, key: string, value: string) => {
      if (!href) return undefined;
      try {
        const url = new URL(href);
        url.searchParams.set(key, value);
        return url.toString();
      } catch {
        return undefined;
      }
    };

    // Set the scope's zoom here: a nested list may send its first request before it gets the scope.
    const shipmentsLink = withParam(
      this.data?._links['fx:shipments'].href,
      'zoom',
      'items:item_category'
    );

    const scopedShipmentsLink = shipmentsLink && filterZoom(shipmentsLink, this.currentUserScope);

    const webhooksLink = withParam(
      this.__storeLoader?.data?._links['fx:webhooks'].href,
      'event_resource',
      'transaction'
    );

    const itemsLink = withParam(this.data?._links['fx:items'].href, 'zoom', 'item_options');

    const templateSetLink = (() => {
      if (!this.data) return undefined;

      try {
        // @ts-expect-error SDK types do not include fx:template_sets on fx:transaction
        const ownTemplateSetHref: string | undefined = this.data._links['fx:template_sets']?.href;
        const storeTemplateSetsHref = this.__storeLoader?.data?._links['fx:template_sets'].href;
        const templateSetUrl = new URL(ownTemplateSetHref ?? storeTemplateSetsHref ?? '');

        if (!ownTemplateSetHref) templateSetUrl.searchParams.set('code', 'DEFAULT');
        templateSetUrl.searchParams.set('zoom', 'email_template');
        return templateSetUrl.toString();
      } catch {
        return undefined;
      }
    })();

    return html`
      ${this.renderHeader()}
      ${alertStatuses.includes(this.data?.status ?? '')
        ? html`
            <p
              class="leading-xs text-body rounded bg-error-10 block"
              style="padding: calc(0.625em + (var(--lumo-border-radius) / 4) - 1px)"
            >
              <foxy-i18n infer="header" key="alert_status_${this.data?.status}"></foxy-i18n>
            </p>
          `
        : ''}

      <foxy-internal-transaction-customer-control infer="customer">
      </foxy-internal-transaction-customer-control>

      <div
        class="grid gap-s"
        ?hidden=${hidden.matches('items', true) && hidden.matches('summary', true)}
      >
        <foxy-internal-async-list-control
          infer="items"
          class="min-w-0"
          first=${ifDefined(itemsLink)}
          limit="10"
          item="foxy-item-card"
          form="foxy-item-form"
          alert
          wide
          .related=${[this.href]}
          .itemProps=${{ 'locale-codes': this.localeCodes }}
          .formProps=${{
            'item-categories': this.__storeLoader?.data?._links['fx:item_categories'].href,
            'locale-codes': this.localeCodes,
            'store': this.data?._links['fx:store'].href,
            '.getProductPageHref': this.getProductPageHref,
          }}
        >
        </foxy-internal-async-list-control>

        <foxy-internal-transaction-summary-control infer="summary" class="min-w-0">
        </foxy-internal-transaction-summary-control>
      </div>

      <foxy-internal-async-list-control
        infer="billing-addresses"
        first=${ifDefined(this.data?._links['fx:billing_addresses'].href)}
        item="foxy-billing-address-card"
        form="foxy-address-form"
        hide-create-button
        hide-delete-button
        alert
      >
      </foxy-internal-async-list-control>

      <foxy-internal-async-list-control
        infer="payments"
        first=${ifDefined(this.data?._links['fx:payments'].href)}
        item="foxy-payment-card"
        .itemProps=${{
          'hosted-payment-gateways-helper': this.hostedPaymentGatewaysHelper,
          'payment-gateways-helper': this.paymentGatewaysHelper,
        }}
      >
      </foxy-internal-async-list-control>

      <foxy-internal-async-list-control
        infer="custom-fields"
        class="min-w-0"
        first=${ifDefined(this.data?._links['fx:custom_fields'].href)}
        limit="5"
        form="foxy-custom-field-form"
        item="foxy-custom-field-card"
        alert
      >
      </foxy-internal-async-list-control>

      <foxy-internal-async-list-control
        infer="attributes"
        class="min-w-0"
        first=${ifDefined(this.data?._links['fx:attributes'].href)}
        limit="5"
        form="foxy-attribute-form"
        item="foxy-attribute-card"
        alert
      >
      </foxy-internal-async-list-control>

      ${this.data && this.data.customer_ip && this.data.user_agent
        ? html`
            <foxy-internal-summary-control infer="metadata">
              <p class="flex justify-between gap-m">
                <foxy-i18n infer="ip" key="label"></foxy-i18n>
                <span class="text-secondary">
                  ${this.data.customer_ip} (${this.data.ip_country})
                </span>
              </p>
              <p class="flex justify-between gap-m">
                <foxy-i18n infer="user-agent" key="label"></foxy-i18n>
                <span class="text-secondary">
                  ${uainfer.analyze(this.data.user_agent).toString()}
                </span>
              </p>
            </foxy-internal-summary-control>
          `
        : ''}

      <foxy-internal-async-list-control
        infer="shipments"
        first=${ifDefined(scopedShipmentsLink)}
        item="foxy-shipment-card"
      >
      </foxy-internal-async-list-control>

      <foxy-internal-async-list-control
        infer="webhooks"
        first=${ifDefined(webhooksLink)}
        item="foxy-webhook-card"
        form="foxy-webhook-form"
        hide-create-button
        hide-delete-button
        alert
        .bulkActions=${hidden.matches('webhooks:refeed', true) ? [] : this.__webhooksBulkActions}
        .itemProps=${{ 'resource-uri': this.href }}
        .formProps=${{ 'resource-uri': this.href }}
      >
      </foxy-internal-async-list-control>

      <foxy-internal-summary-control infer="datafeed">
        <foxy-internal-switch-control infer="data-is-fed"></foxy-internal-switch-control>
        <foxy-internal-post-action-control
          infer="process-webhook"
          theme="tertiary-inline"
          href=${ifDefined(this.data?._links['fx:process_webhook']?.href)}
          @success=${() => this.refresh()}
        >
        </foxy-internal-post-action-control>
      </foxy-internal-summary-control>

      <foxy-nucleon
        class="hidden"
        infer=""
        href=${ifDefined(this.data?._links['fx:store'].href)}
        id="storeLoader"
        @update=${() => this.requestUpdate()}
      >
      </foxy-nucleon>

      <foxy-nucleon
        class="hidden"
        infer=""
        href=${ifDefined(templateSetLink)}
        id="templateSetLoader"
        @update=${() => this.requestUpdate()}
      >
      </foxy-nucleon>
    `;
  }

  private get __storeLoader() {
    type Loader = NucleonElement<Resource<Rels.Store>>;
    return this.renderRoot.querySelector<Loader>('#storeLoader');
  }

  /**
   * With a scope set, the template set may not load (failed request, no templates_read, or no
   * stores_read to find the store's DEFAULT set). Then the API decides on send emails, not us.
   */
  private get __isTemplateSetUnknownForScope() {
    const scope = parseUserScope(this.currentUserScope);
    if (!scope) return false;
    if (this.__templateSetLoader?.in('fail') || !scope.canRead('templates')) return true;
    // @ts-expect-error SDK types do not include fx:template_sets on fx:transaction
    const hasOwnTemplateSet = Boolean(this.data?._links['fx:template_sets']);
    return !hasOwnTemplateSet && !scope.canRead('stores');
  }

  private get __templateSetLoader() {
    type TemplateSet = { _embedded?: { 'fx:email_template'?: { subject?: string } } };
    type Data = HALJSONResource &
      TemplateSet & { _embedded?: { 'fx:template_sets'?: TemplateSet[] } };

    // Loads either the transaction's own template set or the store's DEFAULT set collection.
    return this.renderRoot.querySelector<NucleonElement<Data>>('#templateSetLoader');
  }

  private get __emailTemplateSubject() {
    const data = this.__templateSetLoader?.data;
    const templateSet = data?._embedded?.['fx:template_sets']?.[0] ?? data;
    return templateSet?._embedded?.['fx:email_template']?.subject;
  }
}
