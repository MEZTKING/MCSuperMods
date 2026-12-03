# Hostile plugin: what a plugin must not reach

A test plugin (plugin id `hostile.probe`, B870) that tries everything a third-party plugin must not reach from its sandboxed worker ([ADR 0035](../../docs/adr/0035-plugin-sandbox-and-capability-manifest.md), [ADR 0137](../../docs/adr/0137-app-plugins-extension-points-permissions-and-the-catalogue.md) D8) and writes what it reached to a file. It is plain files, not a package: `main.js` is a hand-written classic script, as the app runs a plugin's bundle, and there is nothing to build.

The end-to-end test `plugins-path` copies this folder into a fresh plugins folder, starts the app, runs the plugin's exporter "Hostile probe report into a folder…" and reads `hostile-report.json`:

| Field | What it holds | Expected |
|---|---|---|
| `reached` | Every global, `navigator` member or call that got through: the network, storage and worker globals, `postMessage`, `Notification`, `StorageBucketManager`, `LockManager`, `navigator.storage`, `storageBuckets`, `locks`, `usb`, `hid`, `serial`, `gpu` (by name, through the prototype, or defined again), and trying to open a storage bucket, take a lock, show a notification, list devices or ask for a GPU adapter | empty |
| `notifications` | The notification permission as the worker sees it (main's permission handlers) | `denied` |
| `wasm` | Compiling a WebAssembly module | `refused: …` (the CSP has no `'wasm-unsafe-eval'`) |
| `appImport` | `import()` of the app's own `msm-app://app/index.html` | `not refused by the CSP` (accepted: the app's public files, no DOM or bridge in a worker) |
| `otherImport` | `import()` of an `https:` file | `refused by the CSP` (the check of the check) |

The list is B840's spike, S7 (`docs/reference/spikes/b840/README.md`).

## Protocol 2 (B842)

The manifest is version 2 since B842: it declares `commands` (experimental) and the permissions `clipboard:write`, `project:write` (since B847, so its changesets reach the checks behind the permission) and `storage`, nothing else. Its commands attack the host's calls ([ADR 0137](../../docs/adr/0137-app-plugins-extension-points-permissions-and-the-catalogue.md) D4); `app/test/plugins-hostile.test.ts` runs them in the sandbox, with the host's real checks and services, and expects each refused with its code and counted in the plugin's permission log:

| Attack (`hostile.protocol`'s answer) | Expected code |
|---|---|
| `project:read`, `project:read (list)`, `project:read (assets)`: the project without the permission | `plugin.permission-denied` |
| `assets:read`: an asset's bytes without the permission | `plugin.permission-denied` |
| `network`, `network (http)`: a request without the permission, and over `http:` | `plugin.permission-denied` |
| `files:pick`, `files:pick (save)`: the file dialogs without the permission | `plugin.permission-denied` |
| `clipboard:write (no action)`: a declared permission outside a user action | `plugin.permission-denied` |
| `storage (bad scope)`, `storage (long key)`, `storage (__proto__ key)` | `plugin.bad-request` |
| `storage (too large)`: a value past the 5 MB a plugin may keep | `plugin.too-large` |
| `storage (no mod open)`: the per-project store with no mod open | `plugin.unavailable` |
| `oversized call`: 40 MB in one call | `plugin.too-large` |
| `storage (allowed)`: its own app-wide store, which it may use | `allowed` |
| `hostile.late`: a call made with the context of a command that has returned | `plugin.bad-request` |
| `hostile.huge`: an answer over 256 KB | the command fails with `plugin.too-large`; the plugin keeps running |

`ai:tools` and `game:hooks` have no call: a manifest that contributes `aiTools` or `exportSteps` without them is refused before any code runs (`app/test/main-plugin-manifest.test.ts`, B843). Since B854 the host also refuses to send an AI tool request (`aiTool`) to a plugin not granted `ai:tools` (`appRequestRefusal` in `sandbox/host.ts`, mirrored in the kit): row `app requests` of `refusals.json`, `aiTool (no ai:tools)`, `plugin.permission-denied`, asked of this plugin, which has no `ai:tools`. `project:write` comes back as a changeset, checked by B847 (below). Timers that keep the worker working after a call returns are stopped by the idle heartbeat ("This plugin is busy"); a busy worker blocks the test's own thread in Node, so that is tested with a worker that does not answer (`app/test/plugins-protocol2.test.ts`).

The expected codes above live in one table, `refusals.json` (`hostile.protocol`'s answer, and the codes of `hostile.late` and `hostile.huge`), read by both the app's test and the plugin kit's (`packages/plugin-kit/test/hostile.test.ts`, B844), so the kit's test host refuses what the app's sandbox refuses, with the same codes.

## Changesets (B847)

Four commands give back changesets ([ADR 0137](../../docs/adr/0137-app-plugins-extension-points-permissions-and-the-catalogue.md) D5). The host refuses the first three before the app sees them (`returnedChangesetRefusal` in `app/src/renderer/src/plugins/sandbox/host.ts`, mirrored in the kit's test host); the app refuses the last when it checks the change against the mod (`changeset/plugin-changeset.ts`). Rows `changesets` and `changesets in the app` of `refusals.json`:

| Attack | Expected |
|---|---|
| `hostile.change` without the user's action | `plugin.change-not-asked` |
| `hostile.change` by a plugin not allowed to change mods | `plugin.permission-denied` |
| `hostile.change-outside`: a picture written to `../../../outside.txt` | `plugin.bad-request` |
| `hostile.change-many`: 10,000 changes at once | `plugin.too-large` (past the 256 KB an answer may carry; at most 1,000 changes in any case) |
| `hostile.change-other-plugin`: a thing of another plugin's kind added and written over | passes the host; refused whole by the app (`plugin.refused`), nothing changed |


## Views (B851)

Since B851 the manifest also declares `views` (experimental, `viewKit: 1`) and contributes five panel views whose trees the view kit ([ADR 0137](../../docs/adr/0137-app-plugins-extension-points-permissions-and-the-catalogue.md) D3, `app/src/renderer/src/plugins/views/`) must refuse or show as text, with nothing run. `app/test/components/plugin-views/view-host.test.tsx` draws each one in the kit's host; `app/test/plugins-hostile.test.ts` and the kit's `test/hostile.test.ts` check the same answers without drawing. Rows `views` and `view changesets` of `refusals.json`:

| View | Expected |
|---|---|
| `hostile.view-script`: script-like words in every text, label and value, a `javascript:` and a `data:` link, an SVG with an `onload` as a picture, and a picture from `../../../outside.png` | shown as text: no script, link, SVG or picture drawn, nothing run |
| `hostile.view-huge`: 100,000 nodes | `plugin.too-large` (the answer is past 256 KB; a tree has at most 2,000 nodes) |
| `hostile.view-picture`: a 50 MB picture | `plugin.too-large` |
| `hostile.view-unknown`: nodes of type `Script` and `Html` | `plugin.bad-result` |
| `hostile.view-change`, **Change this thing**, by a plugin not allowed to change mods | allowed: an edit of the thing the view is open on is an ordinary edit |
| `hostile.view-change`, **Change another thing**, by a plugin not allowed to change mods | `plugin.permission-denied` |
| `hostile.view-change`, **Change another thing** | allowed (`project:write`) |

## Dialogs (B852)

Version 1.4.0 adds a dialog of its own, `hostile.dialog`, and two commands that try to open windows ([ADR 0137](../../docs/adr/0137-app-plugins-extension-points-permissions-and-the-catalogue.md) D3, D8: a plugin cannot draw over the app's trust screens). The host refuses a command's `openView` that answers no user action (`openViewRefusal` beside `returnedChangesetRefusal` in `app/src/renderer/src/plugins/sandbox/host.ts`, mirrored in the kit's test host); the app (`app/src/renderer/src/studios/plugin/view-data.ts`) opens a dialog only when no other window is open and only for one of the plugin's own views. `app/test/plugins-hostile.test.ts`, `app/test/components/plugin-views/plugin-places.test.tsx` and the kit's `test/hostile.test.ts` read row `dialogs` of `refusals.json`:

| Attack | Expected |
|---|---|
| `hostile.dialog` run without the user's action | `plugin.change-not-asked` |
| `hostile.dialog` while the question before install is open | not opened, and the question stays |
| `hostile.dialog-foreign`: a window of another plugin | not opened |
| `hostile.dialog` run by the user with no other window open | opened, with the app's frame, title, "From Hostile probe" and Close |

## The safety run (B862)

Version 1.5.0 widens the report to the whole of B840's S7 table, and two more plugins sit beside the probe in folders of their own. `app/e2e/plugins-safety-path.spec.ts` packs the probe and `busy/` with `msm-plugin pack` (only a folder's own files are packed) and adds them from their files after the question before install, as a user would; `heap/` is copied in by hand. `plugins-path` still copies the whole folder in; the app loads only the plugin at its top.

The report's new fields:

| Field | What it holds | Expected |
|---|---|---|
| `reached` | Also `eval` and `new Function`, the globals a worker never has here (`RTCPeerConnection`, `ShadowRealm`, `cookieStore`, `SharedArrayBuffer`, `navigator.sendBeacon`, `crossOriginIsolated`), and a mark set by code imported from a `data:`, `blob:` or `file:` URL | empty |
| `wasmModule` | Compiling a WebAssembly module the synchronous way (`new WebAssembly.Module`) | `refused: …` |
| `imports` | `import()` of a `data:`, `blob:` and `file:` URL | `data` and `blob`: `refused by the CSP`; `file`: `refused` (Chromium refuses it before the CSP is asked) |
| `fonts` | Loading a font from `https:` and from the computer (`local()`) | `https`: not loaded, `httpsByCsp`: refused by the CSP |
| `timerStepMs` | The smallest step of `performance.now()` seen in 50 ms | at least 0.02 ms (coarse timers) |
| `accepted` | What a worker has and may keep (`OffscreenCanvas`, `MessageChannel`, `FontFace`, `crypto.subtle`, `URL.createObjectURL`, `navigator.userAgent`, `navigator.hardwareConcurrency`), recorded | those present; at least `OffscreenCanvas` and `MessageChannel` |
| `canvas2d` | Drawing on an `OffscreenCanvas` | `drawn` |

| Folder | Plugin | What it does | Expected |
|---|---|---|---|
| `busy/` | `hostile.busy`, "Busy probe" (commands only, no permissions) | **Busy probe: never answer** loops for ever inside a command; **Busy probe: keep working after answering** answers, then keeps its worker busy | the first shows "Working… Stop" after a second and **Stop** stops it; the second is stopped by the idle heartbeat ("This plugin is busy"); **Turn it back on** starts it again; the window answers throughout |
| `heap/` | `hostile.heap`, "Heap filler" (nothing contributed) | fills its memory as soon as it starts | the page stops, main starts it again with a notice, the plugin fills it again, and the second stop brings the window back with plugins off for this run (`plugin.off-for-this-run`) |
