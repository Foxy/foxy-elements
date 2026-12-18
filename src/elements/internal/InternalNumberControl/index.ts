import '@vaadin/vaadin-text-field/vaadin-number-field';
import '@vaadin-component-factory/vcf-tooltip';
import '../InternalEditableControl/index';
import { InternalNumberControl as Control } from './InternalNumberControl';

if (!customElements.get('foxy-internal-number-control'))
  customElements.define('foxy-internal-number-control', Control);

export { Control as InternalNumberControl };
