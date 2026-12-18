import '@polymer/iron-icon';
import '@polymer/iron-icons';
import '@polymer/iron-icons/social-icons';
import '@polymer/iron-icons/maps-icons';
import '../../internal/InternalSandbox/index';
import '../Spinner/index';
import '../I18n/index';

import { AddressCard } from './AddressCard';

if (!customElements.get('foxy-address-card'))
  customElements.define('foxy-address-card', AddressCard);

export { AddressCard };
