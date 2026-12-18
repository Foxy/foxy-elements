import { SwipeActions } from './SwipeActions';

if (!customElements.get('foxy-swipe-actions'))
  customElements.define('foxy-swipe-actions', SwipeActions);

export { SwipeActions };
