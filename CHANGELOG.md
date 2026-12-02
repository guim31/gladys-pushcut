# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.0.0] - 2026-12-02

### Added

- One device per notification defined in the Pushcut app, found in the
  Discovery tab, with a push button that sends it.
- Scene action "Send a Pushcut notification": a notification of the app, with
  its title, text, input, link, image, sound and target iOS devices optionally
  replaced.
- Scene action "Run a Pushcut shortcut": a Shortcut or a HomeKit scene on the
  Pushcut Automation Server, with an optional input, waiting for the result or
  only queuing the request.
- "Pushcut" dashboard widget: account state, up to three notification buttons
  and a "Run a shortcut" button opening a short form (Gladys 5.2.0 or later).
- "Check the key" action, and a connection status saying when the key is
  refused or Pushcut cannot be reached.
- Texts and documentation in English, French, German and Spanish.

[Unreleased]: https://github.com/guim31/gladys-pushcut/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/guim31/gladys-pushcut/releases/tag/v1.0.0
