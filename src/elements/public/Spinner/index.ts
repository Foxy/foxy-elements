import '@polymer/iron-icon';
import '@polymer/iron-icons';
import '../I18n/index';

import { Spinner } from './Spinner';

if (!customElements.get('foxy-spinner')) customElements.define('foxy-spinner', Spinner);

export { Spinner };
