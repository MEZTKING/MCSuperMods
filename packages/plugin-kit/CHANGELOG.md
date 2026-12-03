# Changelog

All changes to `@msm/plugin-kit`. The package follows semver.

## Unreleased

- `createTestHost` speaks dev mode's state handover (plugin API 1.32.0, B860): `saveDevState()` and `restoreDevState(value)` send the `devState` request (`save`, then `restore` in the new worker) with the app's one-second deadline, and the plugin's description says whether it has `contributes.devState` (`devState`).
- `msm-plugin check` no longer notes `kit.capability-unused` for `text` when a version 2 manifest lists `locales`: the locale files are the point (B860).
- `createTestHost` gates a returned changeset as the app's host does (ADR 0137 D5, B847): a command's or a fix's changeset without the user's action is refused with `plugin.change-not-asked`, any changeset without `project:write` with `plugin.permission-denied`, more than 1,000 changes with `plugin.too-large`, and an unknown change or a file outside the mod with `plugin.bad-request` (`returnedChangesetRefusal` and `CHANGESET_MAX_CHANGES` in `rules.ts`, pinned by the contract test).
- `createTestHost` runs an AI tool (`runTool`, the `aiTool` request) only for a plugin granted `ai:tools`, as the app's host does (B854); otherwise `plugin.permission-denied`, counted (`APP_REQUEST_PERMISSIONS` and `appRequestRefusal` in `rules.ts`, pinned by the contract test). The test host does not check the tool's input against its schema; the AI helper does that before the app sends the request.

## 0.1.0 — 2026-12-03

The first version (ADR 0137 D11, brief B844), for `@msm/plugin-api` `^1.31.0`.

- `msm-plugin build`: one bundle ending in `defineMsmPlugin(plugin)`, the mcdoc schema export with the project's own `@spyglassmc/mcdoc-cli`, the manifest, and for manifest version 2 its data and locale files. The same steps, and for the sample plugin the same bytes, as the sample plugin's own `build.ts`.
- `msm-plugin check`: the manifest, limits, ids and namespaces, contributions against capabilities and permissions, kinds without a live view, labels that look like ids, experimental and deprecated members used; a report (`reportVersion` 1) as text or JSON, and exit codes 0, 1 and 2.
- `msm-plugin pack`: a deterministic `.msmplugin` and its `.sha256`.
- `createTestHost`: protocol 2 in process over a fake project (`testProject`), with the app's permission checks, user-action rule, sizes and deadlines; records every call and, on request, every message.
- The functions behind the command: `buildPlugin`, `checkPlugin`, `packPlugin`, `loadBundle`, `writeZip`, `main`.
