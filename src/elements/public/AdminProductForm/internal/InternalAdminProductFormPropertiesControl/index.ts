import '../../../../internal/InternalControl/index';
import '../../../../internal/InternalButton/index';
import '../../../../internal/InternalSummaryControl/index';
import '../../../../internal/InternalTextControl/index';
import '../../../../internal/InternalSelectControl/index';
import '../../../../internal/InternalEditableListControl/index';
import '../../../SwipeActions/index';
import '../InternalAdminProductFormDialog/index';

import { InternalAdminProductFormPropertiesControl } from './InternalAdminProductFormPropertiesControl';

customElements.define(
  'foxy-internal-admin-product-form-properties-control',
  InternalAdminProductFormPropertiesControl
);

export { InternalAdminProductFormPropertiesControl };
