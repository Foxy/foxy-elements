import '@polymer/iron-icons';
import '@polymer/iron-icon';
import '../Spinner/index';
import '../I18n/index';

import { TransactionsTable } from './TransactionsTable';

if (!customElements.get('foxy-transactions-table'))
  customElements.define('foxy-transactions-table', TransactionsTable);

export { TransactionsTable };
