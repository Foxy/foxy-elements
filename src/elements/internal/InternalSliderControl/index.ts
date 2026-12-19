import '@vaadin-component-factory/vcf-tooltip';
import '../InternalEditableControl/index';

import { InternalSliderControl as Control } from './InternalSliderControl';

customElements.define('foxy-internal-slider-control', Control);

export { Control as InternalSliderControl };
