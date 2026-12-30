import '@vaadin/vaadin-text-field/vaadin-text-field';
import '@vaadin/vaadin-checkbox';
import '@vaadin/vaadin-button';
import '../../../../internal/InternalControl/index';
import '../../../../internal/InternalSummaryControl/index';
import '../../../../internal/InternalTextControl/index';
import '../../../SwipeActions/index';
import '../../../../internal/InternalButton/index';
import '../InternalAdminProductFormDialog/index';
import '../InternalAdminProductFormImagesControl/index';

import { InternalAdminProductFormOptionsControl } from './InternalAdminProductFormOptionsControl';

customElements.define(
  'foxy-internal-admin-product-form-options-control',
  InternalAdminProductFormOptionsControl
);

export { InternalAdminProductFormOptionsControl };
