import '../../../../internal/InternalControl/index';
import '../../../../internal/InternalButton/index';
import '../../../../internal/InternalSummaryControl/index';
import '../../../../internal/InternalTextControl/index';
import '../../../../internal/InternalSelectControl/index';
import '../../../../internal/InternalSwitchControl/index';
import '../../../SwipeActions/index';
import '../InternalProductFormDialog/index';

import { InternalProductFormModifiersControl } from './InternalProductFormModifiersControl';

customElements.define(
  'foxy-internal-product-form-modifiers-control',
  InternalProductFormModifiersControl
);

export { InternalProductFormModifiersControl };
