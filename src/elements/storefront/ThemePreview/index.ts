import '../lib/translations';

import { ThemePreview } from './ThemePreview';

if (!customElements.get('foxy-theme-preview'))
  customElements.define('foxy-theme-preview', ThemePreview);

export { ThemePreview };
