import '../InternalButton/index';
import '../../public/I18n/index';

import { InternalConfirmDialog } from './InternalConfirmDialog';

if (!customElements.get('foxy-internal-confirm-dialog'))
  customElements.define('foxy-internal-confirm-dialog', InternalConfirmDialog);

export { InternalConfirmDialog };
