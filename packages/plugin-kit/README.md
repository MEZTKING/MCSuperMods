# @msm/plugin-kit

What you install to make an MCSuperMods plugin: the `msm-plugin` command, which builds, checks and packs a plugin, and `createTestHost`, which runs your plugin in a Vitest test the way the app runs it.

Neither package is on npm yet: download `msm-plugin-kit-<version>.tgz` and `msm-plugin-api-<version>.tgz` from an MCSuperMods release and install the files:

```sh
npm install --save-dev ./msm-plugin-kit-<version>.tgz ./msm-plugin-api-<version>.tgz vitest
```

The kit needs Node 24 or newer. It depends on `@msm/plugin-api` and on esbuild, which bundles your plugin.

## The command

```text
msm-plugin build [project] [--entry src/index.ts] [--out dist]
msm-plugin check [folder] [--json] [--report <file>]
msm-plugin pack  [folder] [--out <folder>] [--json]
```

- **build** bundles `src/index.ts` (its default export is your plugin) into one script, `dist/main.js`, with every import inlined. When `msm-plugin.json` names a schema file, it exports `mcdoc/*.mcdoc` with your project's own `@spyglassmc/mcdoc-cli` (add it to your `devDependencies`). It copies the manifest and, for manifest version 2, its `data` and `locales` files.
- **check** checks a built plugin as the app checks it before it loads one, and as the catalogue's review asks: the manifest, file sizes and limits, ids and namespaces, each contribution against the capabilities and permissions the manifest declares, a kind of your own that names no live view, labels that look like ids (`my_mod:thing` where a person reads a name), and the experimental or deprecated API members your sources import. Each finding is an error, a warning or a note; `--json` prints the report, `--report` writes it to a file.
- **pack** runs the check, then writes `<id>-<version>.msmplugin` (a zip the app installs, the same bytes every time) and `<id>-<version>.msmplugin.sha256` beside it.

`check` and `pack` take the built folder, or your project folder when its `dist/` holds `msm-plugin.json` (then `src/` is scanned for the API members you import).

Exit codes: 0 done (warnings may stand), 1 the check found an error or a step failed, 2 the command was not understood.

## Testing a plugin

`createTestHost(plugin, options)` starts your plugin in the test's own thread and speaks the app's plugin protocol (protocol 2) with it: the same messages, the same checks on every call the plugin makes, the same deadlines. It answers from a fake project, never the real disk, network or clipboard.

```ts
import { createTestHost, testProject } from '@msm/plugin-kit';
import { expect, it } from 'vitest';
import plugin from '../src/index.ts';
import manifest from '../msm-plugin.json' with { type: 'json' };

it('counts the items', async () => {
  const host = createTestHost(plugin, {
    manifest,
    project: testProject({ elements: [{ id: 'demo:ruby', kind: 'msm:item', data: {} }] }),
  });
  expect(await host.runCommand('my.count')).toBe(1);
  expect(host.refused()).toBe(0);
});
```

`plugin` is your plugin object, or `{ code }` with the text of a built `main.js`.

What the host offers:

- `runCommand(id, options)`, `render(viewId, options)`, `send(event, options)` (a click or a change; changes are held as the app holds field values), `view(instance)`, `runFix(code, problem)`, `runTool(name, input)`, `useTryItTool(id, hit)`, `runExportStep(id, input)`, `fire(hook)`, `saveDevState()` and `restoreDevState(value)` (dev mode's state handover, plugin API 1.32.0), and `request(method, args)` for anything else.
- `calls`: every call your plugin made, with the outcome (`allowed`, or the code it was refused with); `refused(code?)` counts them. `storage`, `copied` and, with `record: true`, `exchange` (every message both ways).
- `ready` (your plugin's description), `state` and `terminate()`.

What it enforces, as the app does:

- **Permissions.** What the manifest declares is granted unless `permissions` says otherwise; a call without its permission is refused with `plugin.permission-denied`. `runTool` needs `ai:tools`: without it the request is refused the same way and never reaches your plugin. `fetch` reaches only `https:` hosts you were granted, and only through the `network` function you give (by default the internet cannot be reached).
- **User actions.** File dialogs and the clipboard work only in a request that answers something the user did: requests are user actions unless you pass `{ action: false }`; hooks never are.
- **The request in flight.** A call made with the context of a request that has returned is refused with `plugin.bad-request`.
- **Sizes.** A call or an answer past the app's message limits fails with `plugin.too-large`.
- **Deadlines.** Each method has the app's deadline, paused while the host answers one of your calls. A plugin that misses one stops (`plugin.timeout`) and answers nothing more (`plugin.unavailable`). Shorten them with `deadlines` to test that path.
- **Results.** A function that throws fails its request with `plugin.crashed` and your plugin keeps running; an answer that is not JSON or bytes fails with `plugin.bad-result`.

The host runs in Node and is not a security boundary; the app's sandbox is.

## Licence

MIT
