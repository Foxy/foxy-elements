import '../../internal/InternalRadioGroupControl/index';
import '../../internal/InternalSourceControl/index';
import '../../internal/InternalForm/index';

import { AttributeForm } from './AttributeForm';

if (!customElements.get('foxy-attribute-form'))
  customElements.define('foxy-attribute-form', AttributeForm);

export { AttributeForm };
