import '../../internal/InternalAsyncListControl/index';
import '../../internal/InternalResourcePickerControl/index';
import '../../internal/InternalSummaryControl/index';
import '../../internal/InternalSelectControl/index';
import '../../internal/InternalSwitchControl/index';
import '../../internal/InternalNumberControl/index';
import '../../internal/InternalTextControl/index';
import '../../internal/InternalTextAreaControl/index';
import '../../internal/InternalForm/index';

import './internal/InternalAdminProductFormImagesControl/index';
import './internal/InternalAdminProductFormOptionsControl/index';
import './internal/InternalAdminProductFormModifiersControl/index';
import './internal/InternalAdminProductFormPropertiesControl/index';
import './internal/InternalAdminProductFormCurrenciesControl/index';
import './internal/InternalAdminProductFormCombinationsControl/index';
import './internal/InternalAdminProductFormCartLinkControl/index';
import './internal/InternalAdminProductFormStorefrontControl/index';
import './internal/InternalAdminProductFormDialog/index';

import '../AdminProductLogCard/index';
import '../AdminProductStockRuleCard/index';
import '../AdminProductStockRuleForm/index';
import '../CopyToClipboard/index';
import '../FormDialog/index';
import '../AdminProductTagCard/index';
import '../TransactionCard/index';
import '../AdminProductCollectionCard/index';
import '../ItemCategoryCard/index';
import '../AdminProductCard/index';
import '../AdminProductTagForm/index';

import { AdminProductForm } from './AdminProductForm';

customElements.define('foxy-admin-product-form', AdminProductForm);

export { AdminProductForm };
