import '../InternalControl/index';
import { InternalEditableControl } from './InternalEditableControl';

if (!customElements.get('foxy-internal-editable-control'))
  customElements.define('foxy-internal-editable-control', InternalEditableControl);

export { InternalEditableControl };
