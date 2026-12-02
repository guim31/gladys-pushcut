// -----------------------------------------------------------------------------
// One Gladys device per notification defined in the Pushcut app, with one
// push button that sends it. The device is what makes the notification
// choosable in the scene action and the widget (`source: "devices"`, the only
// dynamic list Gladys offers), and its button works on any dashboard.
//
// The platform id is the notification name: the Pushcut API has no other
// identifier (GET /notifications returns `id` = the name). A notification
// renamed in the app is a new device in Gladys.
// -----------------------------------------------------------------------------

import { FEATURE_NAME, pick } from './texts.js';

export const DEVICE_TYPE = 'notification';
export const FEATURE_KEY = 'send';
export const PARAM_NOTIFICATION = 'NOTIFICATION';

/**
 * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
 * @param {{ id: string, title?: string }} notification an entry of GET /notifications
 * @param {string} language language of the feature name
 */
export function buildDevice(gladys, notification, language) {
  const ids = gladys.externalIds(DEVICE_TYPE, notification.id);
  const title = typeof notification.title === 'string' ? notification.title.trim() : '';
  return {
    name: `Pushcut ${notification.id}`.slice(0, 255),
    external_id: ids.device,
    should_poll: false,
    params: [
      { name: PARAM_NOTIFICATION, value: notification.id },
      ...(title ? [{ name: 'TITLE', value: title.slice(0, 255) }] : []),
    ],
    features: [
      {
        name: pick(FEATURE_NAME, language),
        external_id: ids.feature(FEATURE_KEY),
        category: 'button',
        type: 'push',
        read_only: false,
        has_feedback: false,
        min: 0,
        max: 1,
      },
    ],
  };
}

/**
 * The notification name behind a device external_id: the NOTIFICATION param of
 * the device added in Gladys, or the external_id itself decoded.
 * @returns {string|null}
 */
export function notificationOf(gladys, externalId) {
  if (typeof externalId !== 'string' || externalId === '') {
    return null;
  }
  const device = (gladys.devices ?? []).find((entry) => entry.external_id === externalId);
  const param = device?.params?.find((entry) => entry.name === PARAM_NOTIFICATION)?.value;
  if (typeof param === 'string' && param !== '') {
    return param;
  }
  const prefix = gladys.externalIds(DEVICE_TYPE, '').device;
  return externalId.startsWith(prefix) && externalId.length > prefix.length
    ? externalId.slice(prefix.length)
    : null;
}

/** The feature external_id of the button of a device. */
export const featureOf = (gladys, notificationName) =>
  gladys.externalIds(DEVICE_TYPE, notificationName).feature(FEATURE_KEY);
