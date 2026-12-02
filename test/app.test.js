// -----------------------------------------------------------------------------
// The whole integration against the fake Gladys of the SDK and an in-memory
// Pushcut answering like the Web API.
// -----------------------------------------------------------------------------

import test from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import {
  ACTION_KEY,
  EXECUTE_TIMEOUT_MS,
  EXECUTE_WAIT_SECONDS,
  RECHECK_AFTER_MS,
  RETRY_AFTER_MS,
  SCENE_ACTIONS,
} from '../src/app.js';
import { ERROR_TEXT, FIELD_TEXT } from '../src/texts.js';
import { httpRequest } from '../src/pushcut/http.js';
import { registerHandlers } from '../src/app.js';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { ACCOUNT_STATES, RUN_ACTION, WIDGET_KEY } from '../src/widgets.js';
import { API_KEY, createFakePushcut } from './helpers/fakePushcut.js';
import { BASE_CONFIG, addDiscovered, createWorld } from './helpers/world.js';

const quiet = (t) => {
  t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'error', () => {});
};

test('connecting checks the key, reports it connected and lists the notifications', async (t) => {
  quiet(t);
  const world = await createWorld();
  assert.deepEqual(world.fake.connectionStatus, { connected: true });
  assert.equal(world.app.account.state, ACCOUNT_STATES.OK);
  assert.equal(world.app.account.devices, 2);
  assert.deepEqual(
    world.fake.discoveredDevices.map((device) => device.name),
    ['Pushcut Doorbell', 'Pushcut Washing machine', 'Pushcut Garage'],
  );
  for (const call of world.pushcut.calls) {
    assert.equal(call.headers['API-Key'], API_KEY);
    assert.ok(!call.url.includes(API_KEY), 'the key never travels in the URL');
  }
});

test('a wrong key is said on the connection status, in four languages', async (t) => {
  quiet(t);
  const world = await createWorld({ config: { ...BASE_CONFIG, api_key: 'wrong' } });
  assert.deepEqual(world.fake.connectionStatus, {
    connected: false,
    message: ERROR_TEXT.key,
  });
  assert.equal(world.app.account.state, ACCOUNT_STATES.KEY);
  assert.deepEqual(world.fake.discoveredDevices, []);

  await world.fake.configUpdated({ ...BASE_CONFIG, api_key: ` ${API_KEY} ` });
  assert.deepEqual(world.fake.connectionStatus, { connected: true });
  assert.equal(world.fake.discoveredDevices.length, 3);
});

test('without a key, nothing is called and the status asks for one', async (t) => {
  quiet(t);
  const world = await createWorld({ config: {} });
  assert.equal(world.pushcut.calls.length, 0);
  assert.deepEqual(world.fake.connectionStatus, { connected: false, message: ERROR_TEXT.no_key });
  const ack = await world.fake.action(ACTION_KEY, {});
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /clé d'API Pushcut/);
});

test('Pushcut unreachable: the status says so, then comes back', async (t) => {
  quiet(t);
  const pushcut = createFakePushcut();
  pushcut.down = 'ETIMEDOUT';
  const world = await createWorld({ pushcut });
  assert.deepEqual(world.fake.connectionStatus, {
    connected: false,
    message: ERROR_TEXT.unreachable,
  });
  pushcut.down = null;
  await world.fake.scanRequest();
  assert.deepEqual(world.fake.connectionStatus, { connected: true });
  assert.equal(world.fake.discoveredDevices.length, 3);
});

test('the push button of a notification device sends it', async (t) => {
  quiet(t);
  const world = await createWorld();
  const [doorbell] = await addDiscovered(world);
  const ack = await world.fake.setValue(doorbell, doorbell.features[0], 1);
  assert.equal(ack.success, true);
  assert.deepEqual(world.pushcut.sent, [{ name: 'Doorbell', payload: {} }]);
});

test('a button of a notification deleted in the app fails with the reason', async (t) => {
  quiet(t);
  const world = await createWorld();
  const [doorbell] = await addDiscovered(world);
  world.pushcut.notifications = [];
  const ack = await world.fake.setValue(doorbell, doorbell.features[0], 1);
  assert.equal(ack.success, false);
  assert.match(JSON.stringify(ack.error), /does not know this name/);
});

test('send_notification: the chosen notification, with the fields filled in', async (t) => {
  quiet(t);
  const world = await createWorld();
  const devices = await addDiscovered(world);
  const ack = await world.fake.sceneAction(SCENE_ACTIONS.SEND, {
    notification: devices[1].external_id,
    title: ' Laundry ',
    text: 'The washing machine is done',
    input: 'washer',
    url: 'https://example.com/laundry',
    image: 'https://example.com/laundry.jpg',
    sound: 'jobDone',
    devices: 'Example iPhone, Example iPad, Example iPhone',
  });
  assert.equal(ack.success, true);
  assert.deepEqual(world.pushcut.sent, [
    {
      name: 'Washing machine',
      payload: {
        title: 'Laundry',
        text: 'The washing machine is done',
        input: 'washer',
        image: 'https://example.com/laundry.jpg',
        defaultAction: { name: 'https://example.com/laundry', url: 'https://example.com/laundry' },
        sound: 'jobDone',
        devices: ['Example iPhone', 'Example iPad'],
      },
    },
  ]);
});

test('send_notification: empty fields keep the texts of the app', async (t) => {
  quiet(t);
  const world = await createWorld();
  const devices = await addDiscovered(world);
  const ack = await world.fake.sceneAction(SCENE_ACTIONS.SEND, {
    notification: devices[0].external_id,
    title: '',
    sound: 'not-a-sound',
  });
  assert.equal(ack.success, true);
  assert.deepEqual(world.pushcut.sent, [{ name: 'Doorbell', payload: {} }]);
});

test('send_notification: the failures are red, with their reason', async (t) => {
  quiet(t);
  const world = await createWorld();
  const devices = await addDiscovered(world);

  let ack = await world.fake.sceneAction(SCENE_ACTIONS.SEND, {});
  assert.equal(ack.success, false);
  assert.equal(
    ack.error.fr,
    FIELD_TEXT.notification.fr.replace(/^./, (c) => c.toUpperCase()),
  );

  ack = await world.fake.sceneAction(SCENE_ACTIONS.SEND, {
    notification: devices[0].external_id,
    url: 'javascript:alert(1)',
  });
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /http:\/\/ ou https:\/\//);

  world.pushcut.notifications = world.pushcut.notifications.slice(1);
  ack = await world.fake.sceneAction(SCENE_ACTIONS.SEND, {
    notification: devices[0].external_id,
  });
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /Notification « Doorbell » non envoyée : Pushcut ne connaît pas/);
  assert.match(ack.error.de, /Benachrichtigung „Doorbell“ nicht gesendet/);

  world.pushcut.overrides.set('POST /notifications/Garage', {
    status: 400,
    body: { error: 'Invalid sound.', detailCode: 'INVALID_REQUEST' },
  });
  ack = await world.fake.sceneAction(SCENE_ACTIONS.SEND, {
    notification: devices[2].external_id,
  });
  assert.equal(ack.success, false);
  assert.match(ack.error.en, /Pushcut refused the request \(Invalid sound\.\)/);
  assert.equal(world.pushcut.sent.length, 0);
});

test('send_notification: a notification not added in Gladys still works by its id', async (t) => {
  quiet(t);
  const world = await createWorld();
  const [, washer] = world.fake.discoveredDevices;
  const ack = await world.fake.sceneAction(SCENE_ACTIONS.SEND, {
    notification: washer.external_id,
  });
  assert.equal(ack.success, true);
  assert.equal(world.pushcut.sent[0].name, 'Washing machine');
});

test('a key revoked meanwhile turns the status red at the next call', async (t) => {
  quiet(t);
  const world = await createWorld();
  const devices = await addDiscovered(world);
  world.pushcut.overrides.set('POST /notifications/Doorbell', { status: 401, body: {} });
  const ack = await world.fake.sceneAction(SCENE_ACTIONS.SEND, {
    notification: devices[0].external_id,
  });
  assert.equal(ack.success, false);
  assert.deepEqual(world.fake.connectionStatus, { connected: false, message: ERROR_TEXT.key });
  assert.ok(world.fake.widgetRefreshes.includes(WIDGET_KEY));
});

test('run_shortcut: a shortcut waits for the Automation Server', async (t) => {
  quiet(t);
  const world = await createWorld();
  const ack = await world.fake.sceneAction(SCENE_ACTIONS.RUN, {
    kind: 'shortcut',
    name: ' Open the garage ',
    input: 'from Gladys',
    wait: true,
  });
  assert.equal(ack.success, true);
  assert.deepEqual(world.pushcut.executed, [
    { shortcut: 'Open the garage', input: 'from Gladys', timeout: String(EXECUTE_WAIT_SECONDS) },
  ]);
  const call = world.pushcut.calls.find((entry) => entry.path === '/execute');
  assert.equal(call.timeoutMs, EXECUTE_TIMEOUT_MS);
});

test('run_shortcut: a HomeKit scene without waiting, on a named server', async (t) => {
  quiet(t);
  const world = await createWorld();
  const ack = await world.fake.sceneAction(SCENE_ACTIONS.RUN, {
    kind: 'homekit',
    name: 'Good night',
    server: 'Example iPad',
    wait: false,
  });
  assert.equal(ack.success, true);
  assert.deepEqual(world.pushcut.executed, [
    { homekit: 'Good night', serverId: 'Example iPad', timeout: 'nowait' },
  ]);
});

test('run_shortcut: the failures are red, with their reason', async (t) => {
  quiet(t);
  const world = await createWorld();
  let ack = await world.fake.sceneAction(SCENE_ACTIONS.RUN, { kind: 'shortcut', name: ' ' });
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /^Saisissez le nom du raccourci/);

  world.pushcut.serverRunning = false;
  ack = await world.fake.sceneAction(SCENE_ACTIONS.RUN, { kind: 'shortcut', name: 'Lights' });
  assert.equal(ack.success, false);
  assert.equal(
    ack.error.fr,
    "« Lights » non exécuté : le serveur d'automatisation Pushcut ne tourne pas.",
  );

  world.pushcut.overrides.set('POST /execute', {
    status: 504,
    body: { error: 'Automation Server did not respond in time.' },
  });
  ack = await world.fake.sceneAction(SCENE_ACTIONS.RUN, { kind: 'shortcut', name: 'Long one' });
  assert.equal(ack.success, false);
  assert.match(ack.error.en, /did not answer in time \(the shortcut may still run\)/);
  assert.equal(world.app.account.state, ACCOUNT_STATES.OK, 'the account itself is fine');
});

test('the Check the key action lists the iOS devices and the notifications', async (t) => {
  quiet(t);
  const world = await createWorld();
  const ack = await world.fake.action(ACTION_KEY, {});
  assert.equal(ack.success, true);
  assert.equal(
    ack.data.message.en,
    'Key accepted. iOS devices: 2 (Example iPhone, Example iPad). Notifications: 3 (Doorbell, Washing machine, Garage).',
  );
  assert.match(ack.data.message.fr, /^Clé acceptée\. Appareils iOS : 2/);

  world.pushcut.down = 'ECONNREFUSED';
  const failed = await world.fake.action(ACTION_KEY, {});
  assert.equal(failed.success, false);
  assert.match(failed.error.fr, /^Vérification impossible : Pushcut est injoignable/);
});

test('the widget shows the account, the chosen notifications and the shortcut button', async (t) => {
  quiet(t);
  const world = await createWorld();
  const devices = await addDiscovered(world);
  await world.fake.deviceUpdated({ ...devices[1], name: 'Laundry' });
  const ack = await world.fake.widgetGet(WIDGET_KEY, {
    language: 'fr',
    settings: {
      notifications: [devices[1].external_id, 'ext:other:device', devices[0].external_id],
    },
  });
  assert.equal(ack.success, true);
  const content = ack.data.content;
  assert.deepEqual(validateWidgetContent(content), []);
  const [status, ...buttons] = content.components;
  assert.deepEqual(
    status.items.map((item) => [item.label, item.value]),
    [
      ['Compte Pushcut', 'Connecté'],
      ['Appareils iOS', 2],
    ],
  );
  assert.deepEqual(
    buttons.map((button) => [button.label, button.device_feature ?? button.action.key]),
    [
      ['Laundry', devices[1].features[0].external_id],
      ['Pushcut Doorbell', devices[0].features[0].external_id],
      ['Lancer un raccourci', RUN_ACTION],
    ],
  );
  // The device_feature buttons point at features that exist.
  const features = new Set(devices.flatMap((device) => device.features.map((f) => f.external_id)));
  for (const button of buttons.filter((entry) => entry.device_feature)) {
    assert.ok(features.has(button.device_feature));
    assert.equal(button.value, 1);
  }
});

test('the widget settings hide the status and the shortcut button', async (t) => {
  quiet(t);
  const world = await createWorld();
  const ack = await world.fake.widgetGet(WIDGET_KEY, {
    language: 'en',
    settings: { show_status: false, show_shortcut_button: false },
  });
  assert.deepEqual(ack.data.content.components, [
    {
      type: 'text',
      variant: 'caption',
      text: 'Choose notifications in the settings of this widget.',
    },
  ]);
});

test('the widget re-checks a key checked more than 10 minutes ago', async (t) => {
  quiet(t);
  const world = await createWorld();
  const checks = () => world.pushcut.calls.filter((call) => call.path === '/devices').length;
  const before = checks();
  await world.fake.widgetGet(WIDGET_KEY, { language: 'en', settings: {} });
  assert.equal(checks(), before, 'fresh: no new call');
  world.clock.time += RECHECK_AFTER_MS + 1;
  world.pushcut.down = 'ECONNRESET';
  const ack = await world.fake.widgetGet(WIDGET_KEY, { language: 'en', settings: {} });
  assert.equal(checks(), before + 1);
  assert.deepEqual(ack.data.content.components[0].items[0], {
    label: 'Pushcut account',
    value: 'Unreachable',
    color: 'danger',
    icon: 'alert-triangle',
  });
});

test('the widget button runs a shortcut with the values of its form', async (t) => {
  quiet(t);
  const world = await createWorld();
  const ack = await world.fake.widgetAction(
    WIDGET_KEY,
    RUN_ACTION,
    {},
    { settings: {}, values: { kind: 'shortcut', name: 'Coffee', input: 'large' } },
  );
  assert.equal(ack.success, true);
  assert.equal(ack.data.message.en, '"Coffee" run on the Automation Server.');
  assert.deepEqual(world.pushcut.executed, [
    { shortcut: 'Coffee', input: 'large', timeout: String(EXECUTE_WAIT_SECONDS) },
  ]);

  world.pushcut.serverRunning = false;
  const failed = await world.fake.widgetAction(
    WIDGET_KEY,
    RUN_ACTION,
    {},
    { settings: {}, values: { kind: 'shortcut', name: 'x'.repeat(300) } },
  );
  assert.equal(failed.success, false);
  for (const line of Object.values(failed.error)) {
    assert.ok(line.length <= 200, 'a toast holds 200 characters');
  }
});

test('adding, renaming or deleting a notification device refreshes the widget', async (t) => {
  quiet(t);
  const world = await createWorld();
  const [doorbell] = await addDiscovered(world);
  const before = world.fake.widgetRefreshes.length;
  await world.fake.deviceUpdated({ ...doorbell, name: 'Door' });
  await world.fake.deviceDeleted(doorbell);
  assert.equal(world.fake.widgetRefreshes.length, before + 2);
});

test('a normal cycle writes nothing at info level, an action one line', async (t) => {
  const previous = process.env.LOG_LEVEL;
  process.env.LOG_LEVEL = 'info';
  t.after(() => {
    if (previous === undefined) delete process.env.LOG_LEVEL;
    else process.env.LOG_LEVEL = previous;
  });
  const lines = [];
  t.mock.method(console, 'log', (...args) => lines.push(args.join(' ')));
  t.mock.method(console, 'error', (...args) => lines.push(args.join(' ')));
  const world = await createWorld();
  const devices = await addDiscovered(world);
  lines.splice(0);
  world.clock.time += RECHECK_AFTER_MS + 1;
  await world.fake.widgetGet(WIDGET_KEY, { language: 'en', settings: {} });
  await world.fake.scanRequest();
  assert.deepEqual(
    lines.filter((line) => /\[pushcut\]/.test(line)),
    [],
  );
  await world.fake.sceneAction(SCENE_ACTIONS.SEND, { notification: devices[0].external_id });
  const own = lines.filter((line) => /\[pushcut\]/.test(line));
  assert.equal(own.length, 1);
  assert.match(own[0], /Notification "Doorbell" sent \(scene\)/);
  assert.ok(
    lines.every((line) => !line.includes(API_KEY)),
    'never the key',
  );
});

test('while Pushcut is unreachable, the key is checked again every 10 minutes', async (t) => {
  quiet(t);
  const pushcut = createFakePushcut();
  pushcut.down = 'ECONNREFUSED';
  const world = await createWorld({ pushcut });
  assert.equal(world.app.account.state, ACCOUNT_STATES.UNREACHABLE);
  assert.deepEqual(
    world.timers.pending.map((timer) => timer.delay),
    [RETRY_AFTER_MS],
  );
  await world.timers.runAll();
  assert.equal(world.timers.pending.length, 1, 'still down: one more retry');
  pushcut.down = null;
  await world.timers.runAll();
  assert.deepEqual(world.fake.connectionStatus, { connected: true });
  assert.deepEqual(world.timers.pending, [], 'no timer once Pushcut answers');
});

test('a 429 or a 5xx at the key check is not "check the Internet access"', async (t) => {
  quiet(t);
  for (const status of [429, 500, 502]) {
    const pushcut = createFakePushcut();
    pushcut.overrides.set('GET /devices', { status, body: '' });
    const world = await createWorld({ pushcut });
    assert.notEqual(world.app.account.state, ACCOUNT_STATES.UNREACHABLE, `HTTP ${status}`);
    assert.notDeepEqual(world.fake.connectionStatus?.message, ERROR_TEXT.unreachable);
  }
});

test('a 502 on a notification is a Pushcut problem, not the Automation Server', async (t) => {
  quiet(t);
  const world = await createWorld();
  const devices = await addDiscovered(world);
  world.pushcut.overrides.set('POST /notifications/Doorbell', { status: 502, body: '' });
  const ack = await world.fake.sceneAction(SCENE_ACTIONS.SEND, {
    notification: devices[0].external_id,
  });
  assert.match(ack.error.en, /Pushcut has a problem/);
});

test('a client timeout on /execute does not turn the account red', async (t) => {
  quiet(t);
  const world = await createWorld();
  world.pushcut.overrides.set('POST /execute', () => {
    // What AbortSignal.timeout really rejects with (its `code` is the number 23).
    throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
  });
  const ack = await world.fake.sceneAction(SCENE_ACTIONS.RUN, { kind: 'shortcut', name: 'Slow' });
  assert.equal(ack.success, false);
  assert.equal(world.app.account.state, ACCOUNT_STATES.OK);
});

test('a key pasted on two lines is refused and never reaches a log line', async (t) => {
  const lines = [];
  const previous = process.env.LOG_LEVEL;
  process.env.LOG_LEVEL = 'debug';
  t.after(() => {
    if (previous === undefined) delete process.env.LOG_LEVEL;
    else process.env.LOG_LEVEL = previous;
  });
  t.mock.method(console, 'log', (...args) => lines.push(args.join(' ')));
  t.mock.method(console, 'error', (...args) => lines.push(args.join(' ')));
  // The real network function: the key must be stopped before fetch.
  const gladys = createFakeGladys({ config: { api_key: 'abcd\nSECRET-PART-1234' } });
  const app = registerHandlers(gladys, { request: httpRequest });
  await gladys.connect();
  await gladys.fake.scanRequest().catch(() => {});
  const ack = await gladys.fake.sceneAction(SCENE_ACTIONS.RUN, { kind: 'shortcut', name: 'x' });
  assert.equal(ack.success, false);
  assert.deepEqual(gladys.fake.connectionStatus, { connected: false, message: ERROR_TEXT.key });
  assert.ok(
    lines.every((line) => !line.includes('SECRET-PART')),
    lines.join('\n'),
  );
  app.stop();
});

test('the check report says "aucune" notification in French', async (t) => {
  quiet(t);
  const world = await createWorld();
  world.pushcut.notifications = [];
  const ack = await world.fake.action(ACTION_KEY, {});
  assert.match(ack.data.message.fr, /Notifications : aucune\./);
  assert.match(ack.data.message.es, /Notificaciones: ninguna\./);
});

test('a 429 at a re-check means Pushcut answers: green again, no timer left', async (t) => {
  quiet(t);
  const pushcut = createFakePushcut();
  pushcut.down = 'ECONNREFUSED';
  const world = await createWorld({ pushcut });
  pushcut.down = null;
  pushcut.overrides.set('GET /devices', { status: 429, body: '' });
  await world.timers.runAll();
  assert.equal(world.app.account.state, ACCOUNT_STATES.OK);
  assert.deepEqual(world.fake.connectionStatus, { connected: true });
  assert.deepEqual(world.timers.pending, []);
});
