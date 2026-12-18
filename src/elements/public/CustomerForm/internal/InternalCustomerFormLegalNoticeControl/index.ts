import '../../../../internal/InternalControl/index';
import '../../../I18n/index';

import { InternalCustomerFormLegalNoticeControl as Control } from './InternalCustomerFormLegalNoticeControl';

if (!customElements.get('foxy-internal-customer-form-legal-notice-control'))
  customElements.define('foxy-internal-customer-form-legal-notice-control', Control);

export { Control as InternalCustomerFormLegalNoticeControl };
