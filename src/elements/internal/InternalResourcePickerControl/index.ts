import '@vaadin-component-factory/vcf-tooltip';
import '../InternalButton/index';

import '../InternalAsyncListControl/index';
import '../InternalEditableControl/index';
import '../InternalForm/index';

import '../../public/CopyToClipboard/index';
import '../../public/NucleonElement/index';
import '../../public/FormDialog/index';
import '../../public/I18n/index';

import { InternalResourcePickerControlForm } from './InternalResourcePickerControlForm';
import { InternalResourcePickerControl } from './InternalResourcePickerControl';

customElements.define(
  'foxy-internal-resource-picker-control-form',
  InternalResourcePickerControlForm
);

customElements.define('foxy-internal-resource-picker-control', InternalResourcePickerControl);

export { InternalResourcePickerControl };
