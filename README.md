# Pushcut for Gladys Assistant

An external integration for [Gladys Assistant](https://gladysassistant.com)
that sends your [Pushcut](https://www.pushcut.io/) notifications and runs your
iOS shortcuts from Gladys, through the official
[Pushcut Web API](https://www.pushcut.io/webapi).

> **Developed without the hardware: feedback welcome.** The integration was
> written from the Pushcut OpenAPI description without a Pushcut account: only
> the refusal of a wrong API key was checked against the real `api.pushcut.io`.
> Please report what works and what does not in the
> [issues](https://github.com/guim31/gladys-pushcut/issues) or on the
> [Gladys forum](https://community.gladysassistant.com).

## Features

- **One device per notification** defined in the Pushcut app (Discovery tab),
  with a push button that sends it.
- **Scene action** _Send a Pushcut notification_: a notification of the app,
  with its title, text, input, link opened on tap, image, sound and target iOS
  devices optionally replaced.
- **Scene action** _Run a Pushcut shortcut_: a Shortcut or a HomeKit scene on
  the Pushcut Automation Server, with an optional input; waits for the result
  (20 s at most) or only queues the request.
- **Dashboard widget** _Pushcut_: account state, up to three notification
  buttons and a _Run a shortcut_ button opening a short form.
- **Check the key** action in the Configuration screen; the connection status
  says when the key is refused or Pushcut cannot be reached.
- English, French, German and Spanish.

## Requirements

- Gladys Assistant **5.2.0** or later, with Internet access (cloud service).
- The Pushcut app on an iPhone or iPad, and an API key (Account screen).
- For shortcuts: the Pushcut Automation Server running on an iOS device
  (paid Pushcut plan). The Web API follows the plans and limits of the
  Pushcut account.

## Installation

In Gladys: **Integrations → Install from GitHub**, then enter
`https://github.com/guim31/gladys-pushcut`. Paste the API key in the
configuration, then add the notifications from the **Discovery** tab.

User documentation: [English](docs/en.md), [français](docs/fr.md),
[Deutsch](docs/de.md), [español](docs/es.md).

## Limits

- No list of the shortcuts in the Pushcut API: their names are typed by hand.
- A notification is known by its name: renaming it in the app makes a new
  device in Gladys.
- Online actions (Pushcut calling Gladys back) are not supported.

## Development

```bash
npm ci
npm run format:check && npm run lint && npm test
npx -y github:GladysAssistant/integration-store --skip-image-check .
```

The tests run against the fake Gladys of the SDK and an in-memory Pushcut
(`test/helpers/fakePushcut.js`) built from the OpenAPI description; the 401
body is the real answer of the service to a wrong key. See `CLAUDE.md` for the
architecture and the rules of the repository.

## Credits

- [Pushcut](https://www.pushcut.io/) and its public
  [OpenAPI description](https://api.pushcut.io/openapi.yaml).
- Started from the official
  [Gladys integration template](https://github.com/GladysAssistant/integration-template-js).

The cover shows the official Pushcut app icon (from the App Store listing of
the app and `pushcut.io`). Not affiliated with Pushcut. Pushcut and its logo are trademarks of their
owner, used here only to name the service this integration talks to.

## License

[Apache-2.0](LICENSE)
