import { I18n } from '../../public/I18n/I18n';

// A storefront release carries its translations in a folder beside its scripts. A page
// that answers translation requests itself (`I18n.onResourceFetch`) still takes precedence.
I18n.translationsBase ??= new URL('./translations/', import.meta.url).toString();
