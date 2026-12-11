import { ProductTile } from './ProductTile';

if (!customElements.get('foxy-product-tile'))
  customElements.define('foxy-product-tile', ProductTile);

export { ProductTile };
