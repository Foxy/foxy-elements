import '../InternalButton/index';

import '../../public/I18n/index';
import '../InternalControl/index';

import { InternalSubmitControl } from './InternalSubmitControl';

if (!customElements.get('foxy-internal-submit-control'))
  customElements.define('foxy-internal-submit-control', InternalSubmitControl);

export { InternalSubmitControl as InternalSubmitControl };
