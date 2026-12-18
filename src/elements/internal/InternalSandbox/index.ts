import { InternalSandbox } from './InternalSandbox';

if (!customElements.get('foxy-internal-sandbox'))
  customElements.define('foxy-internal-sandbox', InternalSandbox);

export { InternalSandbox };
