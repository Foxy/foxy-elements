import '../../internal/InternalSandbox/index';
import '../Spinner/index';
import '../I18n/index';

import { CustomerCard } from './CustomerCard';

if (!customElements.get('foxy-customer-card'))
  customElements.define('foxy-customer-card', CustomerCard);

export { CustomerCard };
