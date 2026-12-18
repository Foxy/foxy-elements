import '../../public/I18n/index';
import '../InternalConfirmDialog/index';
import '../InternalControl/index';

import { InternalDeleteControl } from './InternalDeleteControl';

if (!customElements.get('foxy-internal-delete-control'))
  customElements.define('foxy-internal-delete-control', InternalDeleteControl);

export { InternalDeleteControl };
