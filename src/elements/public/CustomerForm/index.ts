import 'vanilla-hcaptcha';

import '../../internal/InternalRadioGroupControl/index';
import '../../internal/InternalPasswordControl/index';
import '../../internal/InternalTextControl/index';
import '../../internal/InternalForm/index';

import './internal/InternalCustomerFormLegalNoticeControl/index';

import { CustomerForm } from './CustomerForm';

if (!customElements.get('foxy-customer-form'))
  customElements.define('foxy-customer-form', CustomerForm);

export { CustomerForm };
