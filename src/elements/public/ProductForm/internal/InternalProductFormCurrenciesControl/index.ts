import '../../../../internal/InternalControl/index';
import '../../../../internal/InternalSummaryControl/index';
import '../../../../internal/InternalTextControl/index';
import '../../../../internal/InternalButton/index';
import '../InternalProductFormDialog/index';

import { InternalProductFormCurrenciesControl } from './InternalProductFormCurrenciesControl';

customElements.define(
  'foxy-internal-product-form-currencies-control',
  InternalProductFormCurrenciesControl
);

export { InternalProductFormCurrenciesControl };
