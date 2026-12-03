# The plugin kit

`@msm/plugin-kit` is what you install to make a plugin: the `msm-plugin` command and `createTestHost`, which runs your plugin in a Vitest test the way the app runs it. It needs Node 24 or newer and is not on npm: use the tarball (see [Make a plugin](index.md#getting-the-api-and-the-kit)).

## The command

```text
msm-plugin build [project] [--entry src/index.ts] [--out dist]
msm-plugin check [folder] [--json] [--report <file>]
msm-plugin pack  [folder] [--out <folder>] [--json]
```

- **build** bundles `src/index.ts` (its default export is your plugin) into `dist/main.js` with every import inlined, exports `mcdoc/*.mcdoc` to the schema file the manifest names (with your project's own `@spyglassmc/mcdoc-cli`), and copies the manifest and, for version 2, its `data` and `locales` files. It empties `dist/` first.
- **check** checks a built plugin as the app does before it loads one and as the [catalogue](catalogue.md)'s review asks: the manifest, sizes and limits, ids and namespaces, each contribution against the capabilities and permissions it declares, a visible kind without a live view, labels that look like ids, and the experimental or deprecated members your sources import. Each finding is an error, a warning or a note, with a code such as `kit.no-live-view`, `kit.permission-undeclared`, `kit.permission-unused`, `kit.label-looks-like-id` or `kit.experimental-api`. `--json` prints the report; `--report` writes it to a file.
- **pack** runs the check, then writes `<id>-<version>.msmplugin` (a zip the app installs, the same bytes every time) and its `.sha256`. In a project made by `tools/new-plugin`, run it as `pnpm run pack`, never `pnpm pack`.

Exit codes: 0 done (warnings may stand), 1 an error, 2 the command was not understood.

## The test host

`createTestHost(plugin, options)` starts your plugin in the test's own thread and speaks the app's plugin protocol with it: the same messages, the same checks on every call your plugin makes, the same deadlines. It answers from a fake project (`testProject`), never the real disk, network or clipboard.

```ts
import { createTestHost, testProject } from '@msm/plugin-kit';
import { expect, it } from 'vitest';
import plugin from '../src/index.ts';
import manifest from '../msm-plugin.json' with { type: 'json' };

it('adds a welcome', async () => {
  const host = createTestHost(plugin, { manifest, project: testProject({ elements: [] }) });
  const result = await host.runCommand('sample.welcome.add');
  expect(result).toMatchObject({ changeset: { title: 'Add a welcome' } });
  expect(host.refused()).toBe(0);
});
```

It offers `runCommand`, `render` and `send` (a click or a change, with field values held as the app holds them), `view`, `runFix`, `runTool`, `useTryItTool`, `runExportStep`, `fire` (a hook), `saveDevState` and `restoreDevState`, and `request` for anything else. `calls` lists every call your plugin made with its outcome, `refused(code?)` counts the refused ones, and `storage` and `copied` show what it kept and copied.

It enforces what the app enforces:

- **Permissions.** What the manifest declares is granted unless `permissions` in the options says otherwise; a call without its permission is refused with `plugin.permission-denied`. `fetch` reaches only `https:` hosts you were granted, through the `network` function you give.
- **User actions.** File windows and the clipboard work only in a request that answers something the user did; requests are user actions unless you pass `{ action: false }`, and hooks never are.
- **The request in flight.** A call made with the context of a request that has returned is refused with `plugin.bad-request`.
- **Sizes and deadlines.** Too large is `plugin.too-large`; a missed deadline stops the plugin (`plugin.timeout`). Shorten them with `deadlines` to test that path.
- **Results.** A function that throws fails its request with `plugin.crashed`; an answer that is not JSON or bytes fails with `plugin.bad-result`.

The test host runs in Node and is not a security boundary; the app's sandbox is.
