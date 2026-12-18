import '../InternalButton/index';

import '../../public/I18n/index';
import '../InternalControl/index';

import { InternalUndoControl } from './InternalUndoControl';

if (!customElements.get('foxy-internal-undo-control'))
  customElements.define('foxy-internal-undo-control', InternalUndoControl);

export { InternalUndoControl };
