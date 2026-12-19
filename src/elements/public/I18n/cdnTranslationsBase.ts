import { fallback } from './fallback';

// Imports only `fallback`, not `I18n`, so that the CDN build can run it before any element or
// `I18n` itself. A base the page set first stays, and a page's `I18n.onResourceFetch` handler
// still answers before it.
fallback.base ??= new URL('./translations/', import.meta.url).toString();
