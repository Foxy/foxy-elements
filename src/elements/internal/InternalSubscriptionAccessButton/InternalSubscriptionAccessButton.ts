import type { CSSResultArray, PropertyDeclarations, TemplateResult } from 'lit-element';
import type { SubscriptionAccessRel } from '../../../utils/open-subscription-link';

import { LitElement, css, html } from 'lit-element';
import { TranslatableMixin } from '../../../mixins/translatable';
import { InferrableMixin } from '../../../mixins/inferrable';
import { ThemeableMixin } from '../../../mixins/themeable';
import { classMap } from '../../../utils/class-map';

import {
  getSubscriptionAccessURL,
  subscriptionLinkNavigation,
} from '../../../utils/open-subscription-link';

const Base = ThemeableMixin(TranslatableMixin(InferrableMixin(LitElement)));

/**
 * Button that opens a subscription in the cart without the email step. On click, it fetches
 * the subscription again and opens the fresh direct-open link (`rel`), because these links expire
 * shortly after the response that carried them. While it waits, the caption changes to
 * `label_busy`. If the link can't be opened, the caption changes to `label_fail` (request failed,
 * timed out or the response had no such link) or `label_blocked` (the browser blocked the new tab)
 * and the next click tries again. Only the caption changes between states, so the button keeps
 * its height.
 *
 * Render this button only when the loaded subscription has the `rel` link: its presence means
 * the API returns that link for this subscription. When it doesn't, render a regular link instead.
 *
 * Translation keys: `label`, `label_busy`, `label_fail`, `label_blocked`.
 *
 * @element foxy-internal-subscription-access-button
 * @since 1.64.0
 */
export class InternalSubscriptionAccessButton extends Base {
  static get properties(): PropertyDeclarations {
    return {
      ...super.properties,
      disabled: { type: Boolean, reflect: true },
      target: {},
      search: {},
      href: {},
      rel: {},
      timeout: { type: Number },
      __state: { attribute: false },
    };
  }

  static get styles(): CSSResultArray {
    return [
      ...super.styles,
      css`
        :host {
          display: inline-block;
        }

        button {
          appearance: none;
          background: none;
          border: none;
          margin: 0;
          padding: 0;
          font: inherit;
          letter-spacing: inherit;
          line-height: inherit;
          text-align: inherit;
          white-space: nowrap;
        }
      `,
    ];
  }

  /** Disables the button. */
  disabled = false;

  /** Set to `_blank` to open the link in a new tab. Otherwise, navigates the current tab. */
  target: string | null = null;

  /** Query parameters to apply to the fresh link, e.g. `cart=checkout&sub_restart=auto`. */
  search: string | null = null;

  /** `_links.self.href` of the subscription. */
  href: string | null = null;

  /** Link relation to open. */
  rel: SubscriptionAccessRel = 'fx:sub_access_url';

  /** How long to wait for the API, in milliseconds, before showing the error. */
  timeout = 10000;

  private __state: 'idle' | 'busy' | 'fail' | 'blocked' = 'idle';

  render(): TemplateResult {
    const state = this.__state;
    const isBusy = state === 'busy';
    const isError = state === 'fail' || state === 'blocked';
    const isActive = !this.disabled && !isBusy;
    const key = state === 'idle' ? 'label' : `label_${state}`;

    return html`
      <button
        class=${classMap({
          'font-medium rounded-s transition-colors': true,
          'focus-outline-none focus-ring-2': true,
          'text-primary focus-ring-primary-50': !isError && isActive,
          'text-error focus-ring-error-50': isError && isActive,
          'text-secondary cursor-default': isBusy,
          'text-disabled cursor-default': this.disabled,
          'cursor-pointer hover-underline': isActive,
        })}
        aria-busy=${isBusy ? 'true' : 'false'}
        aria-disabled=${isActive ? 'false' : 'true'}
        ?disabled=${this.disabled}
        @click=${this.__open}
      >
        <foxy-i18n aria-live="polite" infer="" key=${key}></foxy-i18n>
      </button>
    `;
  }

  /** Starts opening the link, unless it's already being opened. Resolves once it's done. */
  async open(): Promise<void> {
    if (this.disabled || this.__state === 'busy') return;

    let newWindow: Window | null = null;

    if (this.target === '_blank') {
      // Opened right away, inside the click, so that popup blockers allow it.
      newWindow = subscriptionLinkNavigation.open();
      if (!newWindow) {
        this.__state = 'blocked';
        return;
      }

      newWindow.opener = null;
    }

    this.__state = 'busy';

    const url = await getSubscriptionAccessURL(
      this,
      this.href ?? '',
      this.rel,
      this.search ?? '',
      this.timeout
    );

    if (!url) {
      newWindow?.close();
      this.__state = 'fail';
      return;
    }

    if (newWindow) {
      newWindow.location.href = url;
      this.__state = 'idle';
    } else {
      // The page is about to unload, so stay busy.
      subscriptionLinkNavigation.assign(url);
    }
  }

  private __open() {
    void this.open();
  }
}
