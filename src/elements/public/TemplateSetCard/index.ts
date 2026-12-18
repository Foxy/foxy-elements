import '../../internal/InternalSandbox/index';

import '../Spinner/index';

import { TemplateSetCard } from './TemplateSetCard';

if (!customElements.get('foxy-template-set-card'))
  customElements.define('foxy-template-set-card', TemplateSetCard);

export { TemplateSetCard };
