// -----------------------------------------------------------------------------
// Client of the Pushcut Web API (https://www.pushcut.io/webapi, OpenAPI at
// https://api.pushcut.io/openapi.yaml). Every call carries the `API-Key`
// header; the key never travels in a URL nor reaches a log line.
//
//   GET  /v1/devices                       → [{ id }]          the iOS devices
//   GET  /v1/notifications                 → [{ id, title }]   the notifications defined in the app
//   POST /v1/notifications/{name}          → { id }            sends one, with optional overrides
//   POST /v1/execute                       → runs a Shortcut or a HomeKit scene on the Automation Server
//
// Errors are thrown as PushcutError with a `kind` the texts (src/texts.js)
// explain to the user.
// -----------------------------------------------------------------------------

import { httpRequest } from './http.js';

export const API_BASE = 'https://api.pushcut.io/v1';

export const ERROR_KINDS = {
  NO_KEY: 'no_key', // no key in the configuration
  KEY: 'key', // 401/403: the key is refused
  NOT_FOUND: 'not_found', // 404: no notification (or shortcut) of that name
  INVALID: 'invalid', // 400/422: Pushcut refused the request
  SERVER_OFFLINE: 'server_offline', // 502: the Automation Server is not running
  SERVER_TIMEOUT: 'server_timeout', // 504: it did not answer in time
  LIMIT: 'limit', // 429: too many requests
  SERVICE: 'service', // other 5xx, or an answer that is not JSON
  UNREACHABLE: 'unreachable', // network error or timeout
  INVALID_FIELD: 'invalid_field', // a field of the scene action is unusable (checked locally)
};

export class PushcutError extends Error {
  /**
   * @param {string} kind one of ERROR_KINDS
   * @param {string} message English, for the logs
   * @param {{ status?: number, detail?: string, cause?: unknown }} [extra]
   */
  constructor(kind, message, { status, detail, cause } = {}) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = 'PushcutError';
    this.kind = kind;
    this.status = status;
    this.detail = detail ?? '';
  }
}

// The error text of a Pushcut answer ({ "error": "..." }), bounded.
function detailOf(body) {
  try {
    const parsed = JSON.parse(body);
    if (typeof parsed?.error === 'string') {
      return parsed.error.slice(0, 120);
    }
  } catch {
    // not JSON
  }
  return '';
}

function kindOfStatus(status, path) {
  // 502 and 504 speak of the Automation Server on /execute only; elsewhere
  // they are a gateway of Pushcut.
  const execute = path === '/execute';
  if (status === 401 || status === 403) return ERROR_KINDS.KEY;
  if (status === 404) return ERROR_KINDS.NOT_FOUND;
  if (status === 400 || status === 422) return ERROR_KINDS.INVALID;
  if (status === 429) return ERROR_KINDS.LIMIT;
  if (status === 502 && execute) return ERROR_KINDS.SERVER_OFFLINE;
  if (status === 504 && execute) return ERROR_KINDS.SERVER_TIMEOUT;
  return ERROR_KINDS.SERVICE;
}

export class PushcutClient {
  /**
   * @param {object} options
   * @param {string} options.apiKey
   * @param {typeof httpRequest} [options.request]
   */
  constructor({ apiKey, request = httpRequest }) {
    if (!apiKey) {
      throw new PushcutError(ERROR_KINDS.NO_KEY, 'No Pushcut API key');
    }
    // A key pasted with a line break or a space cannot go in a header: refused
    // here, before fetch puts it in an error message.
    if (!/^[\x21-\x7e]+$/.test(apiKey)) {
      throw new PushcutError(ERROR_KINDS.KEY, 'The Pushcut API key holds invalid characters');
    }
    this.apiKey = apiKey;
    this.request = request;
  }

  async call(method, path, { json, timeoutMs = 10_000 } = {}) {
    let response;
    try {
      response = await this.request(`${API_BASE}${path}`, {
        method,
        headers: { 'API-Key': this.apiKey },
        json,
        timeoutMs,
      });
    } catch (err) {
      // Never err.message: a fetch error may quote the request headers.
      // AbortSignal.timeout rejects with a DOMException whose `code` is a number.
      const code = [err?.cause?.code, err?.code].find((value) => typeof value === 'string');
      const reason = code ?? err?.name ?? 'Error';
      const error = new PushcutError(ERROR_KINDS.UNREACHABLE, `Pushcut unreachable (${reason})`);
      error.timeout = err?.name === 'TimeoutError' || code === 'ETIMEDOUT';
      throw error;
    }
    const { status, body } = response;
    if (status < 200 || status >= 300) {
      const detail = detailOf(body);
      throw new PushcutError(
        kindOfStatus(status, path),
        `Pushcut answered HTTP ${status}${detail ? `: ${detail}` : ''}`,
        { status, detail },
      );
    }
    if (!body || body.trim() === '') {
      return null;
    }
    try {
      return JSON.parse(body);
    } catch {
      // /execute answers a plain text on some versions: a success all the same.
      return null;
    }
  }

  async list(path, options) {
    const data = await this.call('GET', path, options);
    if (!Array.isArray(data)) {
      throw new PushcutError(ERROR_KINDS.SERVICE, `Unexpected answer of GET ${path}`);
    }
    return data.filter((entry) => typeof entry?.id === 'string' && entry.id.trim() !== '');
  }

  /** @returns {Promise<Array<{ id: string }>>} the active iOS devices */
  devices(options) {
    return this.list('/devices', options);
  }

  /** @returns {Promise<Array<{ id: string, title?: string }>>} the notifications defined in the app */
  notifications(options) {
    return this.list('/notifications', options);
  }

  /**
   * Sends a notification defined in the app; `payload` overrides its texts.
   * @param {string} name the notification name (its `id` in GET /notifications)
   * @param {object} [payload] text, title, input, defaultAction, image, sound, devices
   */
  sendNotification(name, payload = {}, options) {
    return this.call('POST', `/notifications/${encodeURIComponent(name)}`, {
      ...options,
      json: payload,
    });
  }

  /**
   * Runs a Shortcut or a HomeKit scene on the Automation Server.
   * @param {{ shortcut?: string, homekit?: string, input?: string, timeout?: string, serverId?: string }} body
   */
  execute(body, options) {
    return this.call('POST', '/execute', { ...options, json: body });
  }
}
