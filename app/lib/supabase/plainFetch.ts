/**
 * A `fetch` that needs no JS timer to deliver its answer.
 *
 * React Native's `fetch` hands every answer over through `setTimeout(0)`.
 * On Android the JS timers only run while the app is on screen or a headless
 * task is counted as running, and that count can be wrong for minutes after
 * the app is left: the request reaches the server, the answer comes back,
 * and nothing is told. The Android widget lives exactly there (measured: a
 * widget that answered to nothing for 8 minutes while the server answered
 * every request in under half a second).
 *
 * This one resolves straight from the request's own `load` event. It is only
 * used while widget work is under way (see `holdPlainFetch`), and only for
 * the JSON APIs (`/rest/v1`, `/auth/v1`): everything else, and the app with
 * no widget work going on, keeps the platform's `fetch`.
 *
 * No import from the app: the widget's gate loads this before any styled
 * module may be touched (see app/index.js).
 */

let holds = 0;

/**
 * Widget work is starting: until the returned function is called, the
 * Supabase client's JSON requests do not depend on JS timers.
 */
export function holdPlainFetch(): () => void {
  holds += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holds = Math.max(0, holds - 1);
  };
}

const JSON_API = /\/(?:rest|auth)\/v1\//;

function abortError(): Error {
  const error = new Error('Aborted');
  error.name = 'AbortError';
  return error;
}

function parseHeaders(raw: string): Headers {
  const headers = new Headers();
  for (const line of raw.split(/\r?\n/)) {
    const at = line.indexOf(':');
    if (at <= 0) continue;
    try {
      headers.append(line.slice(0, at).trim(), line.slice(at + 1).trim());
    } catch {
      // A header the platform's Headers refuses is one nobody here reads.
    }
  }
  return headers;
}

function plainFetch(url: string, init: RequestInit | undefined): Promise<Response> {
  return new Promise<Response>((resolve, reject) => {
    const signal = init?.signal ?? undefined;
    if (signal?.aborted) {
      reject(abortError());
      return;
    }
    const method = (init?.method ?? 'GET').toUpperCase();
    const xhr = new XMLHttpRequest();
    const onAbort = () => xhr.abort();
    const done = () => signal?.removeEventListener('abort', onAbort);
    xhr.onload = () => {
      done();
      try {
        const status = xhr.status;
        const empty = method === 'HEAD' || status === 204 || status === 205 || status === 304;
        const responseInit = {
          status,
          statusText: xhr.statusText,
          headers: parseHeaders(xhr.getAllResponseHeaders() ?? ''),
          // Not in the standard's ResponseInit; React Native's Response reads it.
          url: xhr.responseURL,
        } as ResponseInit;
        resolve(new Response(empty ? null : (xhr.responseText ?? ''), responseInit));
      } catch {
        reject(new TypeError('Network request failed'));
      }
    };
    xhr.onerror = () => {
      done();
      reject(new TypeError('Network request failed'));
    };
    xhr.ontimeout = () => {
      done();
      reject(new TypeError('Network request timed out'));
    };
    xhr.onabort = () => {
      done();
      reject(abortError());
    };
    try {
      xhr.open(method, url, true);
      xhr.responseType = 'text';
      new Headers(init?.headers ?? undefined).forEach((value, name) => {
        xhr.setRequestHeader(name, value);
      });
      signal?.addEventListener('abort', onAbort);
      xhr.send((init?.body ?? null) as Parameters<XMLHttpRequest['send']>[0]);
    } catch {
      done();
      reject(new TypeError('Network request failed'));
    }
  });
}

/**
 * The Supabase client's `fetch`: the platform's own, except for a JSON
 * request made while widget work is under way.
 */
export function widgetAwareFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (holds > 0 && typeof XMLHttpRequest === 'function') {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : null;
    if (url && JSON_API.test(url)) return plainFetch(url, init);
  }
  return fetch(input, init);
}
