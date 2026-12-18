import '@polymer/iron-icons';
import '@polymer/iron-icon';
import '../../internal/InternalSandbox/index';
import '../Spinner/index';

import { AttributeCard } from './AttributeCard';

if (!customElements.get('foxy-attribute-card'))
  customElements.define('foxy-attribute-card', AttributeCard);

export { AttributeCard };
