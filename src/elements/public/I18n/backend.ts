import { API } from '@foxy.io/sdk/core';
import { BackendModule } from 'i18next';
import { FetchEvent } from '../NucleonElement/FetchEvent';

/** Where an unanswered read loads its file from, as `${base}${namespace}/${language}.json`. */
export const fallback: { base: string | null } = { base: null };

export const backend: BackendModule = {
  type: 'backend',

  init: () => void 0,

  read: (language, namespace, callback) => {
    const resolve = async (response: Response) => {
      const error = response.ok ? null : new Error(await response.text());
      const body = response.ok ? await response.json() : false;
      callback(error, body);
    };

    const reject = (error: unknown) => {
      const callbackError = error instanceof Error ? error : new Error(String(error));
      callback(callbackError, false);
    };

    const event = new FetchEvent('fetch', {
      cancelable: true,
      composed: true,
      bubbles: true,
      request: new API.WHATWGRequest(`foxy://i18n/${namespace}/${language}`),
      resolve,
      reject,
    });

    dispatchEvent(event);
    // The SDK's request class is a polyfill in browsers, and the native `fetch` reads one as
    // the URL "[object Object]". Pass the URL itself: with no fallback base, `foxy://` has no
    // network to go to, so an unhandled read fails here without a stray request.
    if (event.defaultPrevented) return;
    const url = fallback.base
      ? new URL(`${namespace}/${language}.json`, fallback.base).toString()
      : event.request.url;

    fetch(url).then(resolve).catch(reject);
  },

  create: () => {
    throw new Error('foxy-i18n does not support resource creation');
  },
};
