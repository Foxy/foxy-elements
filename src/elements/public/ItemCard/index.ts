import '../../internal/InternalCard/index';

import '../NucleonElement/index';
import '../I18n/index';

import { ItemCard } from './ItemCard';

if (!customElements.get('foxy-item-card')) customElements.define('foxy-item-card', ItemCard);

export { ItemCard };
