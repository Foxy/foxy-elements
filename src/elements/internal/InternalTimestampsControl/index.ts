import '../../public/I18n/index';
import '../InternalControl/index';

import { InternalTimestampsControl } from './InternalTimestampsControl';

if (!customElements.get('foxy-internal-timestamps-control'))
  customElements.define('foxy-internal-timestamps-control', InternalTimestampsControl);

export { InternalTimestampsControl };
