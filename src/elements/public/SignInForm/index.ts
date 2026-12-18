import 'webcomponent-qr-code';
import '@vaadin/vaadin-text-field/vaadin-email-field';
import '@vaadin/vaadin-text-field/vaadin-password-field';
import '@vaadin/vaadin-text-field/vaadin-text-field';
import '@vaadin/vaadin-checkbox';
import '../../internal/InternalButton/index';
import '@vaadin/vaadin-lumo-styles/icons';
import '@polymer/iron-icon';
import '../../internal/InternalSandbox/index';
import '../Spinner/index';
import '../I18n/index';

import { SignInForm } from './SignInForm';

if (!customElements.get('foxy-sign-in-form'))
  customElements.define('foxy-sign-in-form', SignInForm);

export { SignInForm };
