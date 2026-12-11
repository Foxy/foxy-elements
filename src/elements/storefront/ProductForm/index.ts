import { ProductForm } from './ProductForm';

// This library's admin product editor is also `foxy-product-form`: the two can't share a page.
if (!customElements.get('foxy-product-form'))
  customElements.define('foxy-product-form', ProductForm);

export { ProductForm };
