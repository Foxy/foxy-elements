import '../InternalEditableControl/index';
import '../../public/I18n/index';

import { InternalSummaryControl } from './InternalSummaryControl';

if (!customElements.get('foxy-internal-summary-control'))
  customElements.define('foxy-internal-summary-control', InternalSummaryControl);

export { InternalSummaryControl };
