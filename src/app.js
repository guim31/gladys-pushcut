// -----------------------------------------------------------------------------
// The integration: wires the Gladys SDK to the Pushcut client.
//
// - Discovery: one device per notification defined in the Pushcut app
//   (src/devices.js), whose push button sends it.
// - Scene action `send_notification`: one of those notifications, with its
//   texts, link, image, sound and target devices optionally overridden.
// - Scene action `run_shortcut`: a Shortcut or a HomeKit scene on the Pushcut
//   Automation Server, with an optional text input.
// - Action `test_connection`: checks the key, lists the iOS devices and the
//   notifications.
// - Widget `pushcut`: account state, notification buttons, "Run a shortcut".
//
// The key is checked when the integration connects or the configuration
// changes, when the widget is shown (at most every 10 minutes), and every call
// to Pushcut updates what is known of the account. One timer only, while
// Pushcut cannot be reached: a check every 10 minutes until it answers.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './config.js';
import { buildDevice, notificationOf } from './devices.js';
import { ERROR_KINDS, PushcutClient, PushcutError } from './pushcut/client.js';
import { httpRequest } from './pushcut/http.js';
import { ActionFailure, REPORT_TEXT, each, errorText, errorTexts, nameList } from './texts.js';
import { ACCOUNT_STATES, RUN_ACTION, WIDGET_KEY, buildWidgetContent } from './widgets.js';

export { ActionFailure };

const logger = createLogger({ name: 'pushcut' });

export const ACTION_KEY = 'test_connection';
export const SCENE_ACTIONS = {
  SEND: 'send_notification',
  RUN: 'run_shortcut',
};

// Pushcut waits for the Automation Server this long (seconds, its `timeout`),
// the HTTP request a bit longer: both under the 30 s of the scene action.
export const EXECUTE_WAIT_SECONDS = 20;
export const EXECUTE_TIMEOUT_MS = 25_000;
export const REQUEST_TIMEOUT_MS = 10_000;
// The widget re-checks the key when the last check is older than this.
export const RECHECK_AFTER_MS = 10 * 60 * 1000;
// A widget pull waits that long for the check (15 s of the core in all).
export const WIDGET_CHECK_TIMEOUT_MS = 5_000;
// While Pushcut is unreachable, the key is checked again this often.
export const RETRY_AFTER_MS = 10 * 60 * 1000;

const SOUNDS = [
  'none',
  'vibrateOnly',
  'system',
  'subtle',
  'question',
  'jobDone',
  'problem',
  'loud',
  'lasers',
];

const fieldError = (field) =>
  Object.assign(new PushcutError(ERROR_KINDS.INVALID_FIELD, `Invalid field "${field}"`), { field });

const text = (value) => (typeof value === 'string' ? value.trim() : '');

const isTrue = (value) => value === true || value === 'true';

/** The Pushcut body of a `send_notification` scene action (only the fields filled in). */
export function notificationPayload(fields = {}) {
  const payload = {};
  for (const key of ['title', 'text', 'input', 'image']) {
    if (text(fields[key])) {
      payload[key] = text(fields[key]);
    }
  }
  const url = text(fields.url);
  if (url) {
    if (!/^https?:\/\/\S+$/i.test(url)) {
      throw fieldError('url');
    }
    // A tap on the notification opens the link.
    payload.defaultAction = { name: url.slice(0, 100), url };
  }
  if (SOUNDS.includes(fields.sound)) {
    payload.sound = fields.sound;
  }
  const devices = text(fields.devices)
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);
  if (devices.length > 0) {
    payload.devices = [...new Set(devices)];
  }
  return payload;
}

/** The Pushcut body of a `run_shortcut` action (scene or widget). */
export function executePayload(fields = {}) {
  const name = text(fields.name);
  if (!name) {
    throw fieldError('name');
  }
  const body = fields.kind === 'homekit' ? { homekit: name } : { shortcut: name };
  if (text(fields.input)) {
    body.input = text(fields.input);
  }
  if (text(fields.server)) {
    body.serverId = text(fields.server);
  }
  // Waiting tells a real run from a request queued for a server that is off.
  body.timeout =
    fields.wait === undefined || isTrue(fields.wait) ? String(EXECUTE_WAIT_SECONDS) : 'nowait';
  return body;
}

/**
 * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
 * @param {object} [options] replaced by the tests
 * @param {typeof httpRequest} [options.request]
 * @param {() => number} [options.now] milliseconds
 */
export function registerHandlers(gladys, options = {}) {
  const {
    request = httpRequest,
    now = () => Date.now(),
    setTimer = setTimeout,
    clearTimer = clearTimeout,
  } = options;

  let config = normalizeConfig({});
  let client = null;
  let clientError = null; // why there is no client: no key, or a key that cannot be sent
  let retryTimer = null; // re-checks the key while the account is not OK
  let generation = 0; // bumped at each configuration: stale results are ignored
  let checking = null;
  let lastStatus = null; // the last connection status published
  let loggedState = null; // the last account state written at info level
  const account = { state: ACCOUNT_STATES.UNKNOWN, devices: null, checkedAt: 0 };

  // --- Gladys side effects, never fatal --------------------------------------

  function refreshWidget() {
    try {
      gladys.requestWidgetRefresh(WIDGET_KEY);
    } catch (err) {
      logger.debug(`Widget refresh not requested: ${err.message}`);
    }
  }

  async function publishStatus() {
    const connected = account.state === ACCOUNT_STATES.OK;
    let message;
    if (account.state === ACCOUNT_STATES.NO_KEY) {
      message = errorTexts({ kind: ERROR_KINDS.NO_KEY });
    } else if (account.state === ACCOUNT_STATES.KEY) {
      message = errorTexts({ kind: ERROR_KINDS.KEY });
    } else if (account.state === ACCOUNT_STATES.UNREACHABLE) {
      message = errorTexts({ kind: ERROR_KINDS.UNREACHABLE });
    } else if (!connected) {
      return;
    }
    const key = JSON.stringify([connected, message ?? null]);
    if (key === lastStatus || !gladys.connected) {
      return;
    }
    try {
      await gladys.setConnectionStatus(connected, message);
      lastStatus = key;
    } catch (err) {
      logger.warn(`Cannot publish the connection status: ${err.message}`);
    }
  }

  /** What a call to Pushcut says of the account; publishes the changes. */
  async function setAccount(state, { devices, checked = false } = {}) {
    if (checked) {
      account.checkedAt = now();
    }
    if (devices !== undefined) {
      account.devices = devices;
    }
    const changed = account.state !== state;
    account.state = state;
    if (state !== loggedState) {
      const first = loggedState === null;
      loggedState = state;
      if (state === ACCOUNT_STATES.OK) {
        logger.info(first ? 'Connected to Pushcut' : 'Pushcut is reachable again');
      } else if (state === ACCOUNT_STATES.KEY) {
        logger.warn('Pushcut refuses the API key');
      } else if (state === ACCOUNT_STATES.UNREACHABLE) {
        logger.warn('Pushcut cannot be reached');
      } else if (state === ACCOUNT_STATES.NO_KEY) {
        logger.info('No Pushcut API key in the configuration yet');
      }
    }
    await publishStatus();
    scheduleRetry();
    if (changed) {
      refreshWidget();
    }
  }

  /**
   * While Pushcut is unreachable, the key is checked again every 10 minutes:
   * one failed send must not leave the status red until the next one.
   */
  function scheduleRetry() {
    if (account.state !== ACCOUNT_STATES.UNREACHABLE) {
      if (retryTimer) {
        clearTimer(retryTimer);
        retryTimer = null;
      }
      return;
    }
    if (retryTimer) {
      return;
    }
    retryTimer = setTimer(() => {
      retryTimer = null;
      check().catch((err) => logger.debug(`Key re-check failed: ${err.message}`));
    }, RETRY_AFTER_MS);
    retryTimer?.unref?.();
  }

  /** Updates the account after a call: success, or an error about the key or the network. */
  async function afterCall(current, error) {
    if (current !== generation) {
      return;
    }
    if (!error) {
      await setAccount(ACCOUNT_STATES.OK);
    } else if (error.kind === ERROR_KINDS.KEY) {
      await setAccount(ACCOUNT_STATES.KEY);
    } else if (error.kind === ERROR_KINDS.UNREACHABLE && !error.timeout) {
      // A request that timed out says Pushcut was slow, not that it is gone.
      await setAccount(ACCOUNT_STATES.UNREACHABLE);
    }
  }

  function requireClient() {
    if (!client) {
      throw clientError ?? new PushcutError(ERROR_KINDS.NO_KEY, 'No Pushcut API key');
    }
    return client;
  }

  /** Runs one call to Pushcut and records what it says of the account. */
  async function callPushcut(operation) {
    const current = generation;
    const target = requireClient();
    try {
      const result = await operation(target);
      await afterCall(current, null);
      return result;
    } catch (err) {
      await afterCall(current, err);
      throw err;
    }
  }

  // --- Key check ---------------------------------------------------------------

  async function runCheck() {
    const current = generation;
    if (!client) {
      account.checkedAt = now();
      await setAccount(
        clientError?.kind === ERROR_KINDS.KEY ? ACCOUNT_STATES.KEY : ACCOUNT_STATES.NO_KEY,
        { devices: null },
      );
      return;
    }
    try {
      const devices = await client.devices({ timeoutMs: REQUEST_TIMEOUT_MS });
      if (current === generation) {
        await setAccount(ACCOUNT_STATES.OK, { devices: devices.length, checked: true });
      }
    } catch (err) {
      logger.debug(`Key check failed: ${err.message}`);
      if (current !== generation) {
        return;
      }
      account.checkedAt = now();
      if (err.kind === ERROR_KINDS.KEY) {
        await setAccount(ACCOUNT_STATES.KEY, { devices: null });
      } else if (err.kind === ERROR_KINDS.UNREACHABLE) {
        await setAccount(ACCOUNT_STATES.UNREACHABLE);
      } else if (
        account.state === ACCOUNT_STATES.UNKNOWN ||
        account.state === ACCOUNT_STATES.UNREACHABLE
      ) {
        // Pushcut answered (429, 5xx): reachable, the key is not refused.
        await setAccount(ACCOUNT_STATES.OK, { devices: null });
      }
    }
  }

  /** One check at a time. */
  function check() {
    if (!checking) {
      checking = runCheck().finally(() => {
        checking = null;
      });
    }
    return checking;
  }

  async function publishDevices() {
    const notifications = await callPushcut((target) =>
      target.notifications({ timeoutMs: REQUEST_TIMEOUT_MS }),
    );
    const devices = notifications.map((entry) => buildDevice(gladys, entry, config.language));
    await gladys.publishDiscoveredDevices(devices);
    logger.debug(`${devices.length} Pushcut notification(s) published in Discovery`);
    return devices.length;
  }

  async function applyConfig(raw) {
    config = normalizeConfig(raw);
    generation += 1;
    account.state = ACCOUNT_STATES.UNKNOWN;
    account.devices = null;
    loggedState = null; // a saved configuration says again where the account stands
    try {
      client = new PushcutClient({ apiKey: config.api_key, request });
      clientError = null;
    } catch (err) {
      client = null;
      clientError = err;
    }
    await checking; // a check of the previous key ends first (its result is ignored)
    await check();
    if (account.state === ACCOUNT_STATES.OK) {
      await publishDevices().catch((err) =>
        logger.warn(`Cannot list the Pushcut notifications: ${err.message}`),
      );
    }
    refreshWidget();
  }

  // --- Operations ----------------------------------------------------------------

  async function sendNotification(name, payload, origin) {
    try {
      await callPushcut((target) =>
        target.sendNotification(name, payload, { timeoutMs: REQUEST_TIMEOUT_MS }),
      );
    } catch (err) {
      logger.warn(`Notification "${name}" not sent (${origin}): ${err.message}`);
      throw new ActionFailure(
        each(REPORT_TEXT, (report, lang) => report.sendFailed(name, errorText(err, lang))),
      );
    }
    logger.info(`Notification "${name}" sent (${origin})`);
    return each(REPORT_TEXT, (report) => report.sent(name));
  }

  async function runShortcut(fields, origin) {
    let body;
    try {
      body = executePayload(fields);
    } catch (err) {
      throw new ActionFailure(
        each(REPORT_TEXT, (_, lang) => errorText(err, lang).replace(/^./, (c) => c.toUpperCase())),
      );
    }
    const name = body.shortcut ?? body.homekit;
    try {
      await callPushcut((target) =>
        target.execute(body, {
          timeoutMs: body.timeout === 'nowait' ? REQUEST_TIMEOUT_MS : EXECUTE_TIMEOUT_MS,
        }),
      );
    } catch (err) {
      logger.warn(`"${name}" not run (${origin}): ${err.message}`);
      throw new ActionFailure(
        each(REPORT_TEXT, (report, lang) => report.runFailed(name, errorText(err, lang))),
      );
    }
    logger.info(`"${name}" run on the Automation Server (${origin})`);
    return each(REPORT_TEXT, (report) =>
      body.timeout === 'nowait' ? report.queued(name) : report.ran(name),
    );
  }

  async function testConnection() {
    try {
      const [devices, notifications] = await callPushcut((target) =>
        Promise.all([
          target.devices({ timeoutMs: REQUEST_TIMEOUT_MS }),
          target.notifications({ timeoutMs: REQUEST_TIMEOUT_MS }),
        ]),
      );
      account.devices = devices.length;
      account.checkedAt = now();
      refreshWidget();
      return each(REPORT_TEXT, (report, lang) =>
        report.checked(
          nameList(
            devices.map((entry) => entry.id),
            lang,
          ),
          nameList(
            notifications.map((entry) => entry.id),
            lang,
            'noneNotifications',
          ),
        ),
      );
    } catch (err) {
      throw new ActionFailure(
        each(REPORT_TEXT, (report, lang) => report.checkFailed(errorText(err, lang))),
      );
    }
  }

  // --- Handlers ----------------------------------------------------------------

  gladys.onScanRequest(async () => {
    try {
      await publishDevices();
    } catch (err) {
      logger.warn(`Cannot list the Pushcut notifications: ${err.message}`);
      throw new Error(`Pushcut: ${errorText(err, 'en')}`, { cause: err });
    }
  });

  gladys.onSetValue(async (device) => {
    const name = notificationOf(gladys, device.external_id);
    if (!name) {
      throw new Error(`Unknown Pushcut device ${device.external_id}`);
    }
    try {
      await sendNotification(name, {}, 'button');
    } catch (err) {
      // The core logs a plain text: the English one.
      throw new Error(err instanceof ActionFailure ? err.message.en : err.message, { cause: err });
    }
  });

  gladys.onSceneAction(SCENE_ACTIONS.SEND, async (fields) => {
    const name = notificationOf(gladys, fields?.notification);
    let payload;
    try {
      if (!name) {
        throw fieldError('notification');
      }
      payload = notificationPayload(fields);
    } catch (err) {
      throw new ActionFailure(
        each(REPORT_TEXT, (_, lang) => errorText(err, lang).replace(/^./, (c) => c.toUpperCase())),
      );
    }
    await sendNotification(name, payload, 'scene');
  });

  gladys.onSceneAction(SCENE_ACTIONS.RUN, async (fields) => {
    await runShortcut(fields ?? {}, 'scene');
  });

  gladys.onAction(ACTION_KEY, () => testConnection());

  gladys.onWidgetGet(WIDGET_KEY, async ({ language, settings }) => {
    if (now() - account.checkedAt > RECHECK_AFTER_MS) {
      let timer;
      await Promise.race([
        check(),
        new Promise((resolve) => {
          timer = setTimeout(resolve, WIDGET_CHECK_TIMEOUT_MS);
          timer.unref?.();
        }),
      ]);
      clearTimeout(timer);
    }
    return buildWidgetContent(gladys, account, language, settings);
  });

  gladys.onWidgetAction(WIDGET_KEY, async (actionKey, params, { values } = {}) => {
    if (actionKey !== RUN_ACTION) {
      throw new Error(`Unknown widget action "${actionKey}"`);
    }
    // A toast holds 200 characters.
    const fit = (report) =>
      each(report, (line) => (line.length > 200 ? `${line.slice(0, 199)}…` : line));
    try {
      return fit(await runShortcut({ ...(values ?? {}), wait: true }, 'widget'));
    } catch (err) {
      if (err instanceof ActionFailure) {
        throw new ActionFailure(fit(err.message));
      }
      throw err;
    }
  });

  // A notification button added, renamed or deleted: the widget shows them.
  gladys.onDeviceCreated(() => refreshWidget());
  gladys.onDeviceUpdated(() => refreshWidget());
  gladys.onDeviceDeleted(() => refreshWidget());

  gladys.onConfigUpdated((raw) => applyConfig(raw));

  gladys.on('connected', () => {
    lastStatus = null; // a new connection: publish the status again
    return applyConfig(gladys.config).catch((err) =>
      logger.error('Cannot apply the configuration', err),
    );
  });

  return {
    account,
    check,
    stop() {
      if (retryTimer) {
        clearTimer(retryTimer);
        retryTimer = null;
      }
    },
    get config() {
      return config;
    },
  };
}
