import '@vaadin-component-factory/vcf-tooltip';
import '../InternalEditableControl/index';

import { InternalColorControl as Control } from './InternalColorControl';

customElements.define('foxy-internal-color-control', Control);

export { Control as InternalColorControl };
