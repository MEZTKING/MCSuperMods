# Changelog

All changes to `@msm/plugin-kit`. The package follows semver.

## 0.1.0 — 2026-12-03

The first version (ADR 0137 D11, brief B844), for `@msm/plugin-api` `^1.31.0`.

- `msm-plugin build`: one bundle ending in `defineMsmPlugin(plugin)`, the mcdoc schema export with the project's own `@spyglassmc/mcdoc-cli`, the manifest, and for manifest version 2 its data and locale files. The same steps, and for the sample plugin the same bytes, as the sample plugin's own `build.ts`.
- `msm-plugin check`: the manifest, limits, ids and namespaces, contributions against capabilities and permissions, kinds without a live view, labels that look like ids, experimental and deprecated members used; a report (`reportVersion` 1) as text or JSON, and exit codes 0, 1 and 2.
- `msm-plugin pack`: a deterministic `.msmplugin` and its `.sha256`.
- `createTestHost`: protocol 2 in process over a fake project (`testProject`), with the app's permission checks, user-action rule, sizes and deadlines; records every call and, on request, every message.
- The functions behind the command: `buildPlugin`, `checkPlugin`, `packPlugin`, `loadBundle`, `writeZip`, `main`.
