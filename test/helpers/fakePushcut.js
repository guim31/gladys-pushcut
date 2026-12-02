// -----------------------------------------------------------------------------
// An in-memory Pushcut answering like the Web API (test/fixtures/pushcut/):
// a drop-in replacement of src/pushcut/http.js. The 401 body is the real
// answer of api.pushcut.io to a wrong key; the other answers follow the
// OpenAPI description (https://api.pushcut.io/openapi.yaml), no real account
// being available.
// -----------------------------------------------------------------------------

import { readFileSync } from 'node:fs';

export const API_KEY = 'EXAMPLE-api-key-0000';

export const fixture = (name) =>
  JSON.parse(readFileSync(new URL(`../fixtures/pushcut/${name}.json`, import.meta.url), 'utf8'));

const answer = ({ status, body }) => ({
  status,
  body: typeof body === 'string' ? body : JSON.stringify(body),
});

export function createFakePushcut({ apiKey = API_KEY } = {}) {
  const fake = {
    /** Every request received: { method, path, headers, json, timeoutMs }. */
    calls: [],
    /** The notifications accepted: { name, payload }. */
    sent: [],
    /** The /execute bodies accepted. */
    executed: [],
    /** The notifications defined in the app. */
    notifications: fixture('notifications').body,
    /** Is the Automation Server running? */
    serverRunning: true,
    /** A network error code (ECONNREFUSED, ETIMEDOUT…) to throw, or null. */
    down: null,
    /** Replaces the answer of one "METHOD /path": a function of the call, or a fixed answer. */
    overrides: new Map(),

    async request(url, { method = 'GET', headers = {}, json, timeoutMs } = {}) {
      const target = new URL(url);
      const path = decodeURIComponent(target.pathname.replace(/^\/v1/, ''));
      const call = { method, url, path, headers, json, timeoutMs };
      fake.calls.push(call);
      if (fake.down) {
        const error = new Error(`connect ${fake.down}`);
        error.code = fake.down;
        throw error;
      }
      const override = fake.overrides.get(`${method} ${path}`);
      if (override) {
        return answer(typeof override === 'function' ? override(call) : override);
      }
      if (headers['API-Key'] !== apiKey) {
        return answer(fixture('error-invalid-key'));
      }
      if (method === 'GET' && path === '/devices') {
        return answer(fixture('devices'));
      }
      if (method === 'GET' && path === '/notifications') {
        return answer({ status: 200, body: fake.notifications });
      }
      if (method === 'POST' && path.startsWith('/notifications/')) {
        const name = path.slice('/notifications/'.length);
        if (!fake.notifications.some((entry) => entry.id === name)) {
          return answer(fixture('error-notification-not-found'));
        }
        fake.sent.push({ name, payload: json });
        return answer(fixture('notification-sent'));
      }
      if (method === 'POST' && path === '/execute') {
        if (json?.timeout === 'nowait') {
          fake.executed.push(json);
          return answer(fixture('execute-queued'));
        }
        if (!fake.serverRunning) {
          return answer(fixture('error-server-offline'));
        }
        fake.executed.push(json);
        return answer(fixture('execute-success'));
      }
      return answer({ status: 404, body: { error: 'Not found' } });
    },
  };
  fake.request = fake.request.bind(fake);
  return fake;
}
