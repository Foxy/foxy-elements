import '../../internal/InternalCheckboxGroupControl/index';
import '../../internal/InternalSelectControl/index';
import '../../internal/InternalTextControl/index';
import '../../internal/InternalForm/index';

import { AddressForm } from './AddressForm';

if (!customElements.get('foxy-address-form'))
  customElements.define('foxy-address-form', AddressForm);

export { AddressForm };
