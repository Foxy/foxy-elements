import '../../internal/InternalResourcePickerControl/index';
import '../../internal/InternalSummaryControl/index';
import '../../internal/InternalNumberControl/index';
import '../../internal/InternalTextControl/index';
import '../../internal/InternalForm/index';

import '../AdminProductCollectionCard/index';
import '../ItemCategoryCard/index';
import '../I18n/index';

import { AdminProductCollectionForm } from './AdminProductCollectionForm';

customElements.define('foxy-admin-product-collection-form', AdminProductCollectionForm);

export { AdminProductCollectionForm };
