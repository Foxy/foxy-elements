import '@vaadin-component-factory/vcf-tooltip';
import '@polymer/iron-icons';
import '@polymer/iron-icon';
import '../../internal/InternalSandbox/index';
import '../Spinner/index';
import '../I18n/index';

import { SubscriptionCard } from './SubscriptionCard';

if (!customElements.get('foxy-subscription-card'))
  customElements.define('foxy-subscription-card', SubscriptionCard);

export { SubscriptionCard };
