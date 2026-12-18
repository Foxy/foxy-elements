import '../InternalButton/index';

import '../InternalTimestampsControl/index';
import '../InternalSubmitControl/index';
import '../InternalDeleteControl/index';
import '../InternalUndoControl/index';

import '../../public/CopyToClipboard/index';
import '../../public/Spinner/index';
import '../../public/I18n/index';

import { InternalForm } from './InternalForm';

if (!customElements.get('foxy-internal-form'))
  customElements.define('foxy-internal-form', InternalForm);

export { InternalForm };
