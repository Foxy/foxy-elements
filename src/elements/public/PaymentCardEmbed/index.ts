import '@vaadin/vaadin-lumo-styles';
import '../Spinner/index';
import '../I18n/index';

import { PaymentCardEmbed } from './PaymentCardEmbed';

if (!customElements.get('foxy-payment-card-embed'))
  customElements.define('foxy-payment-card-embed', PaymentCardEmbed);

export { PaymentCardEmbed };
