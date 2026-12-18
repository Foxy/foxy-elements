import '../InternalEditableControl/index';

import { InternalSourceControl } from './InternalSourceControl';

if (!customElements.get('foxy-internal-source-control'))
  customElements.define('foxy-internal-source-control', InternalSourceControl);

export { InternalSourceControl };
