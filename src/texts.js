// -----------------------------------------------------------------------------
// Texts the integration sends to Gladys outside the widget (src/widgets.js):
// connection status, the report of the "Check the key" action, the errors of
// the scene actions and of the buttons. Four languages, the four of the Gladys
// interface; German says "du", Spanish "usted". test/i18n.test.js checks them.
// -----------------------------------------------------------------------------

import { ERROR_KINDS } from './pushcut/client.js';

export const LANGUAGE_FALLBACK = 'en';

export const pick = (text, language) => text?.[language] ?? text?.[LANGUAGE_FALLBACK];

/** Applies `render` to each language of a table. */
export const each = (table, render) =>
  Object.fromEntries(Object.entries(table).map(([lang, value]) => [lang, render(value, lang)]));

/**
 * A failed user action: Gladys shows in red what a handler throws, in green
 * what it returns. The message is the multi-language object.
 */
export class ActionFailure extends Error {
  constructor(text) {
    super(text.en);
    this.message = text;
  }
}

// One short explanation per error kind (src/pushcut/client.js).
export const ERROR_TEXT = {
  [ERROR_KINDS.NO_KEY]: {
    en: 'enter your Pushcut API key in the configuration',
    fr: "saisissez votre clé d'API Pushcut dans la configuration",
    de: 'gib deinen Pushcut-API-Schlüssel in der Konfiguration ein',
    es: 'introduzca su clave de API de Pushcut en la configuración',
  },
  [ERROR_KINDS.KEY]: {
    en: 'Pushcut refuses the API key: copy it again from the Account screen of the app',
    fr: "Pushcut refuse la clé d'API : recopiez-la depuis l'écran Compte de l'appli",
    de: 'Pushcut lehnt den API-Schlüssel ab: Kopiere ihn erneut aus dem Konto-Bildschirm der App',
    es: 'Pushcut rechaza la clave de API: cópiela de nuevo desde la pantalla Cuenta de la aplicación',
  },
  [ERROR_KINDS.NOT_FOUND]: {
    en: 'Pushcut does not know this name: renamed or deleted in the app?',
    fr: "Pushcut ne connaît pas ce nom : renommé ou supprimé dans l'appli ?",
    de: 'Pushcut kennt diesen Namen nicht: in der App umbenannt oder gelöscht?',
    es: 'Pushcut no conoce este nombre: ¿renombrado o eliminado en la aplicación?',
  },
  [ERROR_KINDS.INVALID]: {
    en: 'Pushcut refused the request',
    fr: 'Pushcut a refusé la demande',
    de: 'Pushcut hat die Anfrage abgelehnt',
    es: 'Pushcut ha rechazado la solicitud',
  },
  [ERROR_KINDS.SERVER_OFFLINE]: {
    en: 'the Pushcut Automation Server is not running',
    fr: "le serveur d'automatisation Pushcut ne tourne pas",
    de: 'der Pushcut-Automation-Server läuft nicht',
    es: 'el servidor de automatización de Pushcut no está en marcha',
  },
  [ERROR_KINDS.SERVER_TIMEOUT]: {
    en: 'the Automation Server did not answer in time (the shortcut may still run)',
    fr: "le serveur d'automatisation n'a pas répondu à temps (le raccourci tourne peut-être encore)",
    de: 'der Automation-Server hat nicht rechtzeitig geantwortet (der Kurzbefehl läuft vielleicht noch)',
    es: 'el servidor de automatización no respondió a tiempo (el atajo quizá siga en curso)',
  },
  [ERROR_KINDS.LIMIT]: {
    en: 'too many requests: Pushcut asks to wait',
    fr: "trop de demandes : Pushcut demande d'attendre",
    de: 'zu viele Anfragen: Pushcut bittet zu warten',
    es: 'demasiadas solicitudes: Pushcut pide esperar',
  },
  [ERROR_KINDS.SERVICE]: {
    en: 'Pushcut has a problem, try again later',
    fr: 'Pushcut rencontre un problème, réessayez plus tard',
    de: 'Pushcut hat ein Problem, versuche es später erneut',
    es: 'Pushcut tiene un problema, inténtelo más tarde',
  },
  [ERROR_KINDS.UNREACHABLE]: {
    en: 'Pushcut cannot be reached: check the Internet access of Gladys',
    fr: "Pushcut est injoignable : vérifiez l'accès à Internet de Gladys",
    de: 'Pushcut ist nicht erreichbar: Prüfe den Internetzugang von Gladys',
    es: 'no se puede contactar con Pushcut: compruebe el acceso a Internet de Gladys',
  },
};

// The fields of a scene action the integration checks itself.
export const FIELD_TEXT = {
  notification: {
    en: 'choose a notification (add the Pushcut notifications in Discovery first)',
    fr: "choisissez une notification (ajoutez d'abord les notifications Pushcut dans Découverte)",
    de: 'wähle eine Benachrichtigung (füge die Pushcut-Benachrichtigungen zuerst unter Entdecken hinzu)',
    es: 'elija una notificación (añada antes las notificaciones de Pushcut en la pestaña Descubrir)',
  },
  name: {
    en: 'enter the name of the shortcut or of the HomeKit scene',
    fr: 'saisissez le nom du raccourci ou de la scène HomeKit',
    de: 'gib den Namen des Kurzbefehls oder der HomeKit-Szene ein',
    es: 'introduzca el nombre del atajo o de la escena HomeKit',
  },
  url: {
    en: 'the link must start with http:// or https://',
    fr: 'le lien doit commencer par http:// ou https://',
    de: 'der Link muss mit http:// oder https:// beginnen',
    es: 'el enlace debe empezar por http:// o https://',
  },
};

/**
 * The explanation of an error, in one language. Pushcut's own words (English)
 * follow a refused request.
 */
export function errorText(error, language) {
  if (error?.kind === ERROR_KINDS.INVALID_FIELD) {
    return pick(FIELD_TEXT[error.field], language);
  }
  const text = pick(ERROR_TEXT[error?.kind] ?? ERROR_TEXT[ERROR_KINDS.SERVICE], language);
  return error?.kind === ERROR_KINDS.INVALID && error.detail ? `${text} (${error.detail})` : text;
}

/** The explanation of an error in the four languages. */
export const errorTexts = (error) =>
  each(ERROR_TEXT[ERROR_KINDS.SERVICE], (_, lang) => errorText(error, lang));

// The reports of the actions, the buttons and the scene actions.
export const REPORT_TEXT = {
  en: {
    checked: (devices, notifications) =>
      `Key accepted. iOS devices: ${devices}. Notifications: ${notifications}.`,
    noneDevices: 'none',
    noneNotifications: 'none',
    sendFailed: (name, error) => `Notification "${name}" not sent: ${error}.`,
    runFailed: (name, error) => `"${name}" not run: ${error}.`,
    checkFailed: (error) => `Check failed: ${error}.`,
    sent: (name) => `Notification "${name}" sent.`,
    ran: (name) => `"${name}" run on the Automation Server.`,
    queued: (name) => `"${name}" sent to the Automation Server.`,
  },
  fr: {
    checked: (devices, notifications) =>
      `Clé acceptée. Appareils iOS : ${devices}. Notifications : ${notifications}.`,
    noneDevices: 'aucun',
    noneNotifications: 'aucune',
    sendFailed: (name, error) => `Notification « ${name} » non envoyée : ${error}.`,
    runFailed: (name, error) => `« ${name} » non exécuté : ${error}.`,
    checkFailed: (error) => `Vérification impossible : ${error}.`,
    sent: (name) => `Notification « ${name} » envoyée.`,
    ran: (name) => `« ${name} » exécuté sur le serveur d'automatisation.`,
    queued: (name) => `« ${name} » transmis au serveur d'automatisation.`,
  },
  de: {
    checked: (devices, notifications) =>
      `Schlüssel akzeptiert. iOS-Geräte: ${devices}. Benachrichtigungen: ${notifications}.`,
    noneDevices: 'keine',
    noneNotifications: 'keine',
    sendFailed: (name, error) => `Benachrichtigung „${name}“ nicht gesendet: ${error}.`,
    runFailed: (name, error) => `„${name}“ nicht ausgeführt: ${error}.`,
    checkFailed: (error) => `Prüfung fehlgeschlagen: ${error}.`,
    sent: (name) => `Benachrichtigung „${name}“ gesendet.`,
    ran: (name) => `„${name}“ auf dem Automation-Server ausgeführt.`,
    queued: (name) => `„${name}“ an den Automation-Server übergeben.`,
  },
  es: {
    checked: (devices, notifications) =>
      `Clave aceptada. Dispositivos iOS: ${devices}. Notificaciones: ${notifications}.`,
    noneDevices: 'ninguno',
    noneNotifications: 'ninguna',
    sendFailed: (name, error) => `Notificación «${name}» no enviada: ${error}.`,
    runFailed: (name, error) => `«${name}» no ejecutado: ${error}.`,
    checkFailed: (error) => `Comprobación imposible: ${error}.`,
    sent: (name) => `Notificación «${name}» enviada.`,
    ran: (name) => `«${name}» ejecutado en el servidor de automatización.`,
    queued: (name) => `«${name}» transmitido al servidor de automatización.`,
  },
};

/** A list of names for a report: the first three, then the count of the others. */
export function nameList(names, language, empty = 'noneDevices') {
  if (names.length === 0) {
    return REPORT_TEXT[language][empty];
  }
  const shown = names
    .slice(0, 3)
    .map((name) => (name.length > 30 ? `${name.slice(0, 29)}…` : name));
  const more = names.length - shown.length;
  return `${names.length} (${shown.join(', ')}${more > 0 ? ', …' : ''})`;
}

// The name of the button feature of a notification device (≤ 40 characters).
export const FEATURE_NAME = {
  en: 'Send',
  fr: 'Envoyer',
  de: 'Senden',
  es: 'Enviar',
};
