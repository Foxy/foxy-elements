import '../../public/Spinner/index';
import { InternalCard } from './InternalCard';

if (!customElements.get('foxy-internal-card'))
  customElements.define('foxy-internal-card', InternalCard);

export { InternalCard };
