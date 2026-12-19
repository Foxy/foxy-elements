import { ProductLink } from './ProductLink';

if (!customElements.get('foxy-product-link'))
  customElements.define('foxy-product-link', ProductLink);

export { ProductLink };
