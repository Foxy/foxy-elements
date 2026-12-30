import '../../public/I18n/index';

import { InternalSubscriptionAccessButton } from './InternalSubscriptionAccessButton';

customElements.define('foxy-internal-subscription-access-button', InternalSubscriptionAccessButton);

declare global {
  interface HTMLElementTagNameMap {
    'foxy-internal-subscription-access-button': InternalSubscriptionAccessButton;
  }
}

export { InternalSubscriptionAccessButton };
