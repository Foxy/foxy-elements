import { CSSResultArray, PropertyDeclarations, TemplateResult, html } from 'lit-element';

import { API } from '@foxy.io/sdk/customer';
import { CustomerApi } from '../CustomerApi/CustomerApi';
import { ThemeableMixin } from '../../../mixins/themeable';
import { TranslatableMixin } from '../../../mixins/translatable';
import { TransactionsTable } from '../TransactionsTable/TransactionsTable';
import { NucleonElement } from '../NucleonElement/NucleonElement';
import { UpdateEvent } from '../NucleonElement/UpdateEvent';
import { ifDefined } from 'lit-html/directives/if-defined';
import { backdropStyles } from '../../../utils/lumo-part-styles';
import { applyStoreTheme } from '../../storefront/lib/storeTheme';
import { parseStoreTheme } from '../../storefront/lib/storeTheme';

export class CustomerPortal extends TranslatableMixin(
  ThemeableMixin(CustomerApi),
  'customer-portal'
) {
  static readonly PasswordResetEvent = class extends CustomEvent<{
    result: 'skipped' | 'completed';
  }> {};

  static get styles(): CSSResultArray {
    return [super.styles, backdropStyles];
  }

  static get properties(): PropertyDeclarations {
    return {
      ...super.properties,
      transactionsTableColumns: { attribute: false },
      skipPasswordReset: { type: Boolean, attribute: 'skip-password-reset' },
      embedUrl: { attribute: 'embed-url' },
      group: { type: String },
      storeTheme: { type: Boolean, attribute: 'store-theme', noAccessor: true },
    };
  }

  /** Same as `.columns` property on `foxy-transactions-table`. Sets columns of that table. */
  transactionsTableColumns: TransactionsTable['columns'] = [
    TransactionsTable.priceColumn,
    TransactionsTable.summaryColumn,
    TransactionsTable.statusColumn,
    TransactionsTable.idColumn,
    TransactionsTable.dateColumn,
    TransactionsTable.receiptColumn,
  ];

  #temporaryPassword: string | null = null;

  /** When set to true, portal won't display Password Reset screen if customer logs in with a temporary password. */
  skipPasswordReset = false;

  /**
   * URL of the Payment Card Embed for updating payment method.
   * When set, the payment method will be editable. Otherwise, the customers
   * will only be able to view and delete it.
   *
   * ```html
   * <foxy-customer-portal
   *  embed-url="https://embed.foxy.io/v1.html?template_set_id=123"
   *  base="https://demo.foxycart.com/s/customer/"
   * >
   * </foxy-customer-portal>
   * ```
   */
  embedUrl: string | null = null;

  /** Rumour group. Elements in different groups will not share updates. Empty by default. */
  group = '';

  /**
   * When set, the portal applies the theme its store saved to the page, the
   * same theme the storefront elements apply with this attribute. It comes
   * with the portal's settings, so it costs no extra request.
   */
  get storeTheme(): boolean {
    return this.hasAttribute('store-theme');
  }

  set storeTheme(value: boolean) {
    this.toggleAttribute('store-theme', !!value);
  }

  attributeChangedCallback(name: string, oldValue: string | null, value: string | null): void {
    super.attributeChangedCallback(name, oldValue, value);
    if (name === 'store-theme' && value !== null) {
      // Added after the settings loaded: the views have them already.
      const view = this.renderRoot?.firstElementChild;
      if (view instanceof NucleonElement) this.__applyTheme(view.data);
    }
  }

  render(): TemplateResult {
    let settingsHref: URL | undefined;

    try {
      settingsHref = new URL('./customer_portal_settings', this.base);
    } catch {
      settingsHref = undefined;
    }

    return this.api.storage.getItem(API.SESSION)
      ? !this.skipPasswordReset && this.api.usesTemporaryPassword && this.#temporaryPassword
        ? html`
            <foxy-internal-customer-portal-password-reset-view
              password-old=${ifDefined(this.#temporaryPassword ?? void 0)}
              infer="password-reset"
              href=${this.base}
              @update=${this.__handlePasswordResetUpdate}
              @skip=${this.__handlePasswordResetSkip}
            >
            </foxy-internal-customer-portal-password-reset-view>
          `
        : html`
            <foxy-internal-customer-portal-logged-in-view
              embed-url=${ifDefined(this.embedUrl ?? void 0)}
              customer=${this.base}
              class="h-full"
              infer=""
              href=${ifDefined(settingsHref?.toString())}
              @update=${this.__handleSettingsUpdate}
              .transactionsTableColumns=${this.transactionsTableColumns}
            >
            </foxy-internal-customer-portal-logged-in-view>
          `
      : html`
          <foxy-internal-customer-portal-logged-out-view
            class="h-full"
            infer=""
            href=${ifDefined(settingsHref?.toString())}
            @update=${this.__handleSettingsUpdate}
            @password=${(evt: CustomEvent<string | null>) => {
              this.#temporaryPassword = evt.detail;
            }}
          >
          </foxy-internal-customer-portal-logged-out-view>
        `;
  }

  updated(changedProperties: Map<keyof this, unknown>): void {
    super.updated(changedProperties);
    const isLoggedIn = this.api.storage.getItem(API.SESSION) !== null;
    if (isLoggedIn && (this.skipPasswordReset || !this.api.usesTemporaryPassword)) {
      this.#temporaryPassword = null;
    }
  }

  private __handleSettingsUpdate(evt: Event) {
    if (evt.target instanceof NucleonElement) this.__applyTheme(evt.target.data);
  }

  private __applyTheme(settings: unknown) {
    // Settings that arrive after the portal left the page are not for it to apply.
    if (!this.storeTheme || !this.isConnected || !settings || typeof settings !== 'object') return;
    try {
      const host = new URL(this.base).host;
      applyStoreTheme(host, parseStoreTheme((settings as { theme?: unknown }).theme));
    } catch {
      // A base that isn't a URL names no store.
    }
  }

  private __handlePasswordResetUpdate(evt: UpdateEvent) {
    if (evt.detail?.result === UpdateEvent.UpdateResult.ResourceUpdated) {
      this.api.usesTemporaryPassword = false;
      this.#temporaryPassword = null;
      this.requestUpdate();
      this.dispatchEvent(
        new CustomerPortal.PasswordResetEvent('passwordreset', {
          detail: { result: 'completed' },
        })
      );
    }
  }

  private __handlePasswordResetSkip() {
    this.#temporaryPassword = null;
    this.requestUpdate();
    this.dispatchEvent(
      new CustomerPortal.PasswordResetEvent('passwordreset', {
        detail: { result: 'skipped' },
      })
    );
  }
}
