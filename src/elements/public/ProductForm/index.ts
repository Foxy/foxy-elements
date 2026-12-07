import '../../internal/InternalAsyncListControl/index';
import '../../internal/InternalResourcePickerControl/index';
import '../../internal/InternalSummaryControl/index';
import '../../internal/InternalSelectControl/index';
import '../../internal/InternalSwitchControl/index';
import '../../internal/InternalNumberControl/index';
import '../../internal/InternalTextControl/index';
import '../../internal/InternalTextAreaControl/index';
import '../../internal/InternalForm/index';

import './internal/InternalProductFormDescriptionPreviewControl/index';
import './internal/InternalProductFormImagesControl/index';
import './internal/InternalProductFormOptionsControl/index';
import './internal/InternalProductFormModifiersControl/index';
import './internal/InternalProductFormPropertiesControl/index';
import './internal/InternalProductFormCurrenciesControl/index';
import './internal/InternalProductFormCombinationsControl/index';
import './internal/InternalProductFormCartLinkControl/index';
import './internal/InternalProductFormStorefrontControl/index';
import './internal/InternalProductFormDialog/index';

import '../ProductLogCard/index';
import '../ProductStockRuleCard/index';
import '../ProductStockRuleForm/index';
import '../CopyToClipboard/index';
import '../FormDialog/index';
import '../ProductTagCard/index';
import '../TransactionCard/index';
import '../ProductCollectionCard/index';
import '../ItemCategoryCard/index';
import '../ProductCard/index';
import '../ProductTagForm/index';
import '../I18n/index';

import { ProductForm } from './ProductForm';

customElements.define('foxy-product-form', ProductForm);

export { ProductForm };
