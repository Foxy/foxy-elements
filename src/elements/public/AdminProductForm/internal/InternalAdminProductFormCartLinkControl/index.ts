import '@vaadin/vaadin-text-field/vaadin-text-field';
import '@vaadin/vaadin-combo-box';
import '../../../CopyToClipboard/index';
import '../../../../internal/InternalControl/index';

import { InternalAdminProductFormCartLinkControl } from './InternalAdminProductFormCartLinkControl';

customElements.define(
  'foxy-internal-admin-product-form-cart-link-control',
  InternalAdminProductFormCartLinkControl
);

export { InternalAdminProductFormCartLinkControl };
