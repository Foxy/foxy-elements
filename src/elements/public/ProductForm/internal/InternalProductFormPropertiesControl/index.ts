import '../../../../internal/InternalControl/index';
import '../../../../internal/InternalButton/index';
import '../../../../internal/InternalSummaryControl/index';
import '../../../../internal/InternalTextControl/index';
import '../../../../internal/InternalSelectControl/index';
import '../../../../internal/InternalEditableListControl/index';
import '../../../SwipeActions/index';
import '../InternalProductFormDialog/index';

import { InternalProductFormPropertiesControl } from './InternalProductFormPropertiesControl';

customElements.define(
  'foxy-internal-product-form-properties-control',
  InternalProductFormPropertiesControl
);

export { InternalProductFormPropertiesControl };
