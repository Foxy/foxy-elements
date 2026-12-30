import { API as CoreAPI } from '@foxy.io/sdk/core';
import { FetchEvent } from '../../public/NucleonElement/FetchEvent';

const sharedAnswers = new Map<string, Promise<Response>>();

/** Forgets every shared answer. For tests and stories. */
export function clearStorefrontCache(): void {
  sharedAnswers.clear();
}

/** The SDK may hand over its polyfilled `Request`, which `window.fetch` can't take. */
async function toNativeRequest(request: Request): Promise<Request> {
  const headers = new Headers();
  request.headers.forEach((value, name) => headers.set(name, value));
  headers.set('Accept', 'application/json');

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const body = hasBody ? await request.text() : undefined;
  return new Request(request.url, { method: request.method, headers, body, credentials: 'omit' });
}

async function sendWithWindowFetch(request: Request): Promise<Response> {
  const bare = await toNativeRequest(request);

  if (bare.method !== 'GET') return window.fetch(bare);

  const key = bare.url;
  const skipsSharedAnswer = bare.headers.get('Cache-Control')?.includes('no-cache');
  let shared = skipsSharedAnswer ? undefined : sharedAnswers.get(key);

  if (!shared) {
    const sent: Promise<Response> = window.fetch(bare).then(
      response => {
        if (!response.ok && sharedAnswers.get(key) === sent) sharedAnswers.delete(key);
        return response;
      },
      (error: unknown) => {
        if (sharedAnswers.get(key) === sent) sharedAnswers.delete(key);
        throw error;
      }
    );
    shared = sent;
    sharedAnswers.set(key, shared);
  }

  // Callers get clones so that the stored body is never consumed.
  return shared.then(response => response.clone());
}

/**
 * Catalog API client for storefront elements. Dispatches the `fetch` event on
 * the target before each request, like the Nucleon one. When no host handles
 * the event, it sends the request with `window.fetch` itself, without
 * credentials, and shares GET answers per URL.
 */
export class StorefrontAPI extends CoreAPI<any> {
  /** Instances of this event are dispatched on an element before each request. */
  static readonly FetchEvent = FetchEvent;

  /** @param target `EventTarget` to dispatch `fetch` events on (e.g. element or window). */
  constructor(target: EventTarget) {
    super({
      base: new URL(document.baseURI),
      fetch: (...args: Parameters<Window['fetch']>): Promise<Response> =>
        new Promise<Response>((resolve, reject) => {
          const request =
            typeof args[0] === 'string' ? new StorefrontAPI.WHATWGRequest(...args) : args[0];

          request.headers.set('FOXY-API-VERSION', '1');

          const event = new FetchEvent('fetch', {
            cancelable: true,
            composed: true,
            bubbles: true,
            request,
            resolve,
            reject,
          });

          target.dispatchEvent(event);
          if (!event.defaultPrevented) sendWithWindowFetch(request).then(resolve, reject);
        }),
    });
  }
}
