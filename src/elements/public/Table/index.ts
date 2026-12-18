import '../../internal/InternalSandbox/index';
import '../Spinner/index';

import { Table } from './Table';

if (!customElements.get('foxy-table')) customElements.define('foxy-table', Table);

export { Table };
