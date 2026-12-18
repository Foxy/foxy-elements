import '../InternalSandbox/index';
import '../../public/I18n/index';

import { InternalControl } from './InternalControl';

if (!customElements.get('foxy-internal-control'))
  customElements.define('foxy-internal-control', InternalControl);

export { InternalControl };
