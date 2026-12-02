// -----------------------------------------------------------------------------
// The one function that talks to the network: an HTTPS request with a JSON
// body, on the fetch of Node. The client takes it as a parameter: the tests
// replace it with an in-memory Pushcut (test/helpers/fakePushcut.js).
// -----------------------------------------------------------------------------

const MAX_BODY_BYTES = 1024 * 1024;

/**
 * @param {string} url absolute URL
 * @param {object} [options]
 * @param {string} [options.method]
 * @param {Record<string, string>} [options.headers]
 * @param {unknown} [options.json] body, sent as JSON
 * @param {number} [options.timeoutMs] bounds the whole request, body included
 * @returns {Promise<{ status: number, body: string }>}
 */
export async function httpRequest(
  url,
  { method = 'GET', headers = {}, json, timeoutMs = 10_000 } = {},
) {
  const response = await fetch(url, {
    method,
    headers: {
      accept: 'application/json',
      ...headers,
      ...(json === undefined ? {} : { 'content-type': 'application/json' }),
    },
    body: json === undefined ? undefined : JSON.stringify(json),
    redirect: 'error',
    signal: AbortSignal.timeout(timeoutMs),
  });
  const body = await response.text();
  return {
    status: response.status,
    body: body.length > MAX_BODY_BYTES ? body.slice(0, MAX_BODY_BYTES) : body,
  };
}
