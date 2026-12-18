import '../../../../internal/InternalControl/index';
import '../../../PaymentCardEmbed/index';
import '../../../I18n/index';

import '../../../../internal/InternalButton/index';

import { InternalUpdatePaymentMethodFormCcTokenControl } from './InternalUpdatePaymentMethodFormCcTokenControl';

if (!customElements.get('foxy-internal-update-payment-method-form-cc-token-control'))
  customElements.define(
    'foxy-internal-update-payment-method-form-cc-token-control',
    InternalUpdatePaymentMethodFormCcTokenControl
  );

export { InternalUpdatePaymentMethodFormCcTokenControl };
