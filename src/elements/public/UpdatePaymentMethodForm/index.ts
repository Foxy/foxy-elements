import '../../internal/InternalResourcePickerControl/index';
import '../../internal/InternalForm/index';

import '../TemplateSetCard/index';
import '../NucleonElement/index';
import '../Spinner/index';

import './internal/InternalUpdatePaymentMethodFormCcTokenControl/index';

import { UpdatePaymentMethodForm } from './UpdatePaymentMethodForm';

if (!customElements.get('foxy-update-payment-method-form'))
  customElements.define('foxy-update-payment-method-form', UpdatePaymentMethodForm);

export { UpdatePaymentMethodForm };
