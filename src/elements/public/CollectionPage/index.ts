import '../Spinner/index';

import { CollectionPage } from './CollectionPage';

if (!customElements.get('foxy-collection-page'))
  customElements.define('foxy-collection-page', CollectionPage);

export { CollectionPage };
