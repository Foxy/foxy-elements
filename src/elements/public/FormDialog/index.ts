import '../I18n/index';
import '../../internal/InternalConfirmDialog/index';

import { FormDialog } from './FormDialog';

if (!customElements.get('foxy-form-dialog')) customElements.define('foxy-form-dialog', FormDialog);

export { FormDialog };
