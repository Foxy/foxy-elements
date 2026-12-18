import '../../internal/InternalButton/index';
import '../CollectionPage/index';
import '../I18n/index';

import { CollectionPages } from './CollectionPages';

if (!customElements.get('foxy-collection-pages'))
  customElements.define('foxy-collection-pages', CollectionPages);

export { CollectionPages };
