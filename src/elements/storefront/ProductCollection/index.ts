import { ProductCollection } from './ProductCollection';

if (!customElements.get('foxy-product-collection')) {
  customElements.define('foxy-product-collection', ProductCollection);
}

export { ProductCollection };
