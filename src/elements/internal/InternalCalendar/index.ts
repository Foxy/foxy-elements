import '../InternalButton/index';
import '@polymer/iron-icons';
import '@polymer/iron-icon';

import { InternalCalendar } from './InternalCalendar';

if (!customElements.get('foxy-internal-calendar'))
  customElements.define('foxy-internal-calendar', InternalCalendar);

export { InternalCalendar };
