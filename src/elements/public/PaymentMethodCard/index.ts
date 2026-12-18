import '@polymer/iron-icon';
import '@polymer/iron-icons';
import '../../internal/InternalButton/index';
import '../../internal/InternalConfirmDialog/index';
import '../../internal/InternalSandbox/index';
import '../UpdatePaymentMethodForm/index';
import '../FormDialog/index';
import '../Spinner/index';
import '../I18n/index';

import { PaymentMethodCard } from './PaymentMethodCard';

if (!customElements.get('foxy-payment-method-card'))
  customElements.define('foxy-payment-method-card', PaymentMethodCard);

export { PaymentMethodCard };
