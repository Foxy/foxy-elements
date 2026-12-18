import '@polymer/iron-icon';
import '@polymer/iron-icons';
import '@polymer/iron-icons/editor-icons';
import '../../internal/InternalSandbox/index';
import '../PaymentMethodCard/index';
import '../UpdatePaymentMethodForm/index';
import '../SubscriptionForm/index';
import '../FormDialog/index';
import '../TransactionsTable/index';
import '../CollectionPages/index';
import '../CollectionPage/index';
import '../AttributeCard/index';
import '../AttributeForm/index';
import '../CustomerForm/index';
import '../AddressCard/index';
import '../AddressForm/index';
import '../Spinner/index';
import '../Table/index';
import '../I18n/index';

import { Customer } from './Customer';

if (!customElements.get('foxy-customer')) customElements.define('foxy-customer', Customer);

export { Customer };
