import { ProductForm } from './ProductForm';

if (!customElements.get('foxy-product-form'))
  customElements.define('foxy-product-form', ProductForm);

export { ProductForm };
