// -----------------------------------------------------------------------------
// Dashboard widget "Pushcut" (manifest `widgets`, key `pushcut`): is the key
// accepted and how many iOS devices receive the notifications, one button per
// notification chosen in the settings (the push button of its device, so it
// works through the standard device command), and a "Run a shortcut" button
// opening a short form (Gladys 5.2+).
//
// Budget of the core: 8 components, 2 texts, 4 buttons. Here: 1 status (or 1
// caption), up to 3 notification buttons and the shortcut button.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { featureOf, notificationOf } from './devices.js';
import { pick } from './texts.js';

export const WIDGET_KEY = 'pushcut';
export const RUN_ACTION = 'run_shortcut';
export const MAX_NOTIFICATION_BUTTONS = 3;

export const ACCOUNT_STATES = {
  UNKNOWN: 'unknown',
  NO_KEY: 'no_key',
  OK: 'ok',
  KEY: 'key',
  UNREACHABLE: 'unreachable',
};

// Short texts of the widget: status labels and values (≤ 40), buttons (≤ 24),
// form labels (≤ 40), caption (≤ 80).
export const TEXT = {
  account: {
    en: 'Pushcut account',
    fr: 'Compte Pushcut',
    de: 'Pushcut-Konto',
    es: 'Cuenta Pushcut',
  },
  connected: { en: 'Connected', fr: 'Connecté', de: 'Verbunden', es: 'Conectado' },
  keyRefused: {
    en: 'Key refused',
    fr: 'Clé refusée',
    de: 'Schlüssel abgelehnt',
    es: 'Clave rechazada',
  },
  unreachable: { en: 'Unreachable', fr: 'Injoignable', de: 'Nicht erreichbar', es: 'Inaccesible' },
  noKey: {
    en: 'No API key',
    fr: "Pas de clé d'API",
    de: 'Kein API-Schlüssel',
    es: 'Sin clave de API',
  },
  unknown: { en: 'Checking…', fr: 'Vérification…', de: 'Wird geprüft…', es: 'Comprobando…' },
  devices: { en: 'iOS devices', fr: 'Appareils iOS', de: 'iOS-Geräte', es: 'Dispositivos iOS' },
  run: {
    en: 'Run a shortcut',
    fr: 'Lancer un raccourci',
    de: 'Kurzbefehl starten',
    es: 'Ejecutar un atajo',
  },
  kind: { en: 'What to run', fr: 'Quoi lancer', de: 'Was starten', es: 'Qué ejecutar' },
  shortcut: { en: 'Shortcut', fr: 'Raccourci', de: 'Kurzbefehl', es: 'Atajo' },
  homekit: { en: 'HomeKit scene', fr: 'Scène HomeKit', de: 'HomeKit-Szene', es: 'Escena HomeKit' },
  name: { en: 'Name', fr: 'Nom', de: 'Name', es: 'Nombre' },
  input: {
    en: 'Input (optional)',
    fr: 'Entrée (facultative)',
    de: 'Eingabe (optional)',
    es: 'Entrada (opcional)',
  },
  empty: {
    en: 'Choose notifications in the settings of this widget.',
    fr: 'Choisissez des notifications dans les réglages de ce widget.',
    de: 'Wähle Benachrichtigungen in den Einstellungen dieses Widgets.',
    es: 'Elija notificaciones en los ajustes de este widget.',
  },
};

function accountRow(account, language) {
  const value = (key) => pick(TEXT[key], language);
  const row = (key, color, icon) => ({
    label: value('account'),
    value: value(key),
    color,
    ...(icon ? { icon } : {}),
  });
  switch (account.state) {
    case ACCOUNT_STATES.OK:
      return row('connected', WIDGET_COLORS.SUCCESS, 'check-circle');
    case ACCOUNT_STATES.KEY:
      return row('keyRefused', WIDGET_COLORS.DANGER, 'alert-triangle');
    case ACCOUNT_STATES.UNREACHABLE:
      return row('unreachable', WIDGET_COLORS.DANGER, 'alert-triangle');
    case ACCOUNT_STATES.NO_KEY:
      return row('noKey', WIDGET_COLORS.WARNING);
    default:
      return row('unknown', WIDGET_COLORS.NEUTRAL);
  }
}

const shorten = (text, max) => {
  const characters = Array.from(text);
  return characters.length > max ? `${characters.slice(0, max - 1).join('')}…` : text;
};

/** The selected device external_ids of the setting, whatever its shape. */
export function selectedDevices(settings) {
  const raw = settings?.notifications;
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' && raw !== '' ? [raw] : [];
  return [...new Set(list.filter((value) => typeof value === 'string' && value !== ''))];
}

/**
 * The content of the widget.
 * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
 * @param {{ state: string, devices: number|null }} account
 * @param {string} language
 * @param {{ notifications?: string[], show_status?: boolean, show_shortcut_button?: boolean }} [settings]
 */
export function buildWidgetContent(gladys, account, language, settings = {}) {
  const showStatus = settings?.show_status !== false;
  const showRun = settings?.show_shortcut_button !== false;
  const components = [];

  if (showStatus) {
    const items = [accountRow(account, language)];
    if (account.state === ACCOUNT_STATES.OK && Number.isFinite(account.devices)) {
      items.push({
        label: pick(TEXT.devices, language),
        value: account.devices,
        color: account.devices > 0 ? WIDGET_COLORS.NEUTRAL : WIDGET_COLORS.WARNING,
      });
    }
    components.push({ type: 'status', items });
  }

  // Only the devices added in Gladys: the core drops a button whose feature
  // it does not know. The label is the name the user gave in Gladys.
  const buttons = [];
  for (const externalId of selectedDevices(settings)) {
    const device = (gladys.devices ?? []).find((entry) => entry.external_id === externalId);
    const notification = device ? notificationOf(gladys, externalId) : null;
    if (!notification) {
      continue;
    }
    buttons.push({
      type: 'button',
      label: shorten(device.name || notification, 24),
      icon: 'send',
      style: 'secondary',
      device_feature: featureOf(gladys, notification),
      value: 1,
    });
    if (buttons.length === MAX_NOTIFICATION_BUTTONS) {
      break;
    }
  }
  components.push(...buttons);

  if (showRun) {
    // The form texts go as multi-language objects, like the manifest fields.
    const label = (key) => TEXT[key];
    components.push({
      type: 'button',
      label: pick(TEXT.run, language),
      icon: 'play',
      style: 'secondary',
      action: {
        key: RUN_ACTION,
        fields: [
          {
            key: 'kind',
            type: 'select',
            label: label('kind'),
            required: true,
            default: 'shortcut',
            options: [
              { value: 'shortcut', label: label('shortcut') },
              { value: 'homekit', label: label('homekit') },
            ],
          },
          { key: 'name', type: 'string', label: label('name'), required: true },
          { key: 'input', type: 'string', label: label('input'), required: false },
        ],
      },
    });
  }

  if (components.length === 0) {
    components.push({ type: 'text', variant: 'caption', text: pick(TEXT.empty, language) });
  }
  return { ttl_seconds: 300, components };
}
