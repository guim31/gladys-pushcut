// -----------------------------------------------------------------------------
// The Pushcut client: headers, paths, error kinds. The 401 body is the real
// answer of api.pushcut.io to a wrong key (fixture error-invalid-key).
// -----------------------------------------------------------------------------

import test from 'node:test';
import assert from 'node:assert/strict';
import { ERROR_KINDS, PushcutClient, PushcutError } from '../src/pushcut/client.js';
import { fixture } from './helpers/fakePushcut.js';

const answering = (status, body, calls = []) => {
  const request = async (url, options) => {
    calls.push({ url, ...options });
    return { status, body: typeof body === 'string' ? body : JSON.stringify(body) };
  };
  return { request, calls };
};

test('no key: the client cannot be built', () => {
  assert.throws(
    () => new PushcutClient({ apiKey: '' }),
    (err) => err instanceof PushcutError && err.kind === ERROR_KINDS.NO_KEY,
  );
});

test('the notification name is encoded in the path, the key goes in the header', async () => {
  const { request, calls } = answering(200, fixture('notification-sent').body);
  const client = new PushcutClient({ apiKey: 'k', request });
  await client.sendNotification('Arrivée / maison', { text: 'x' }, { timeoutMs: 1234 });
  assert.deepEqual(calls, [
    {
      url: 'https://api.pushcut.io/v1/notifications/Arriv%C3%A9e%20%2F%20maison',
      method: 'POST',
      headers: { 'API-Key': 'k' },
      json: { text: 'x' },
      timeoutMs: 1234,
    },
  ]);
});

test('each HTTP status has its error kind, with the words of Pushcut', async () => {
  const cases = [
    [fixture('error-invalid-key'), ERROR_KINDS.KEY],
    [{ status: 403, body: '' }, ERROR_KINDS.KEY],
    [fixture('error-notification-not-found'), ERROR_KINDS.NOT_FOUND],
    [{ status: 400, body: { error: 'Bad input' } }, ERROR_KINDS.INVALID],
    [{ status: 429, body: '' }, ERROR_KINDS.LIMIT],
    [fixture('error-server-offline'), ERROR_KINDS.SERVER_OFFLINE],
    [fixture('error-server-timeout'), ERROR_KINDS.SERVER_TIMEOUT],
    [{ status: 500, body: '<html>' }, ERROR_KINDS.SERVICE],
  ];
  const gateway = new PushcutClient({ apiKey: 'k', request: answering(502, '').request });
  await assert.rejects(gateway.notifications(), (err) => err.kind === ERROR_KINDS.SERVICE);
  for (const [{ status, body }, kind] of cases) {
    const client = new PushcutClient({ apiKey: 'k', request: answering(status, body).request });
    // 502 and 504 name the Automation Server on /execute only.
    const onExecute = [ERROR_KINDS.SERVER_OFFLINE, ERROR_KINDS.SERVER_TIMEOUT].includes(kind);
    await assert.rejects(
      onExecute ? client.execute({ shortcut: 'x' }) : client.devices(),
      (err) => {
        assert.equal(err.kind, kind, `HTTP ${status}`);
        assert.equal(err.status, status);
        return true;
      },
    );
  }
  const client = new PushcutClient({
    apiKey: 'k',
    request: answering(401, fixture('error-invalid-key').body).request,
  });
  await assert.rejects(client.devices(), /HTTP 401: Invalid API-Key provided\./);
});

test('a network error is "unreachable", an unexpected list a service error', async () => {
  const down = new PushcutClient({
    apiKey: 'k',
    request: async () => {
      throw Object.assign(new Error('getaddrinfo EAI_AGAIN api.pushcut.io'), { code: 'EAI_AGAIN' });
    },
  });
  await assert.rejects(down.notifications(), (err) => err.kind === ERROR_KINDS.UNREACHABLE);
  const odd = new PushcutClient({ apiKey: 'k', request: answering(200, { id: 'x' }).request });
  await assert.rejects(odd.notifications(), (err) => err.kind === ERROR_KINDS.SERVICE);
});

test('the lists keep the entries that have a name', async () => {
  const client = new PushcutClient({
    apiKey: 'k',
    request: answering(200, [{ id: 'A' }, { id: '' }, {}, null, { id: 'B', title: 'b' }]).request,
  });
  assert.deepEqual(await client.notifications(), [{ id: 'A' }, { id: 'B', title: 'b' }]);
});

test('an empty or plain-text success of /execute is a success', async () => {
  for (const body of ['', 'OK']) {
    const client = new PushcutClient({ apiKey: 'k', request: answering(200, body).request });
    assert.equal(await client.execute({ shortcut: 'x' }), null);
  }
});
