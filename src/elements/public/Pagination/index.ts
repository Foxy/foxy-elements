import '../../internal/InternalButton/index';

import '../../internal/InternalSummaryControl/index';
import '../../internal/InternalNumberControl/index';
import '../../internal/InternalSelectControl/index';

import '../I18n/index';

import { Pagination } from './Pagination';

if (!customElements.get('foxy-pagination')) customElements.define('foxy-pagination', Pagination);

export { Pagination };
