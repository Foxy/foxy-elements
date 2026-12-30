import { ProductPage } from './ProductPage';

if (!customElements.get('foxy-product-page'))
  customElements.define('foxy-product-page', ProductPage);

export { ProductPage };
