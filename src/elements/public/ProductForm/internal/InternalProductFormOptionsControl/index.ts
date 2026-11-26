import '@vaadin/vaadin-text-field/vaadin-text-field';
import '@vaadin/vaadin-checkbox';
import '@vaadin/vaadin-button';
import '../../../../internal/InternalControl/index';
import '../../../../internal/InternalSummaryControl/index';
import '../../../../internal/InternalTextControl/index';
import '../../../SwipeActions/index';
import '../../../../internal/InternalButton/index';
import '../InternalProductFormDialog/index';
import '../InternalProductFormImagesControl/index';

import { InternalProductFormOptionsControl } from './InternalProductFormOptionsControl';

customElements.define(
  'foxy-internal-product-form-options-control',
  InternalProductFormOptionsControl
);

export { InternalProductFormOptionsControl };
