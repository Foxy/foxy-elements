import '@vaadin-component-factory/vcf-tooltip';
import '@polymer/iron-icons';
import '@polymer/iron-icon';

import '../I18n/index';

import { CopyToClipboard } from './CopyToClipboard';

if (!customElements.get('foxy-copy-to-clipboard'))
  customElements.define('foxy-copy-to-clipboard', CopyToClipboard);

export { CopyToClipboard };
