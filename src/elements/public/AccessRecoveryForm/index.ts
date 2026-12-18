import '@vaadin/vaadin-text-field/vaadin-email-field';
import '../../internal/InternalButton/index';
import '@vaadin/vaadin-lumo-styles/icons';
import '@polymer/iron-icon';
import '../../internal/InternalSandbox/index';
import '../Spinner/index';
import '../I18n/index';

import { AccessRecoveryForm } from './AccessRecoveryForm';

if (!customElements.get('foxy-access-recovery-form'))
  customElements.define('foxy-access-recovery-form', AccessRecoveryForm);

export { AccessRecoveryForm };
