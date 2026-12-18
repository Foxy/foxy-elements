import '@vaadin-component-factory/vcf-tooltip';
import '../../internal/InternalSandbox/index';
import '../../internal/InternalCard/index';
import '../I18n/index';

import { TransactionCard } from './TransactionCard';

if (!customElements.get('foxy-transaction-card'))
  customElements.define('foxy-transaction-card', TransactionCard);

export { TransactionCard };
