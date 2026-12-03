# Start a plugin

MCSuperMods' repository has a generator that writes a complete plugin project. From a clone of the repository:

```sh
node tools/new-plugin/index.ts <name> --external <dir> [--with <points>|all]
```

- `<name>` is lower case (letters, digits and `-`), becomes the plugin id and the namespace of everything it adds, and cannot be `minecraft` or `msm`.
- `<dir>` must not exist yet.
- `--with` takes point names separated by commas (`--with commands,views,themes`), or `all`.

Without `--with` you get a content plugin (manifest version 1): one kind `<name>:example` whose `text` lowers to a language file entry, one template, its mcdoc data definition and a first test. With `--with` the manifest is version 2, `apiVersion` is `^1.31.0`, every chosen point is listed in `capabilities` and `experimental`, and each point gets one commented example and one test:

| Point | Example |
|---|---|
| `commands` | `src/points/commands.ts`: **Reset the text**, in the palette and the menu of each example; returns a changeset |
| `shortcuts` | `data.json`: `Mod+Alt+<first letter>` runs **Reset the text** (adds `commands`) |
| `homeRows` | `data.json`: a row with a card that opens the example project `<name>-hello` (adds `examples`) |
| `settingsPages` | `src/points/settings-pages.ts`: one field, `greeting` |
| `studioLayouts` | `src/points/studio-layouts.ts`: the Studio of `<name>:example` |
| `studioSections` | `src/points/studio-sections.ts`: a toggle on items, in the plugin's own bag |
| `views` | `src/points/views.ts`: a panel that counts clicks |
| `liveViews` | `src/points/live-views.ts`: `fromFiles` for `<name>:example` (every app plugin gets it) |
| `fixes` | `src/points/fixes.ts`: writes the text of an example without one (adds a check) |
| `aiTools` | `src/points/ai-tools.ts`: `greeting_for` returns data for the helper |
| `themes` | `data.json`: a look, `<Name> dusk`, light and dark |
| `tryItTools` | `src/points/try-it.ts`: says Hello! and puts a torch on the block aimed at |
| `exportSteps` | `src/points/export-steps.ts`: adds `en_gb.json` beside each of its own `en_us.json` |
| `hooks` | `src/points/hooks.ts`: counts the changed examples |
| `text` | `locales/de.json`: its words in German |

The permissions are only those the examples need: `project:write` for `commands` and `fixes`, `ai:tools` for `aiTools` and `game:hooks` for `exportSteps`.

The project has the scripts `build` (`msm-plugin build`), `check` (`msm-plugin check`), `pack` (`msm-plugin pack --out release`), `test` (Vitest) and `typecheck`. Run the pack script as **`pnpm run pack`**: `pnpm pack` is pnpm's own command and packs an npm tarball instead.

```sh
cd <dir>
pnpm add -D ../msm-plugin-api-<version>.tgz ../msm-plugin-kit-<version>.tgz
pnpm build && pnpm check && pnpm test
pnpm run pack
```

`tsconfig.json` is strict with no DOM and no Node types, because the plugin runs in a sandboxed worker; the plugin may import only `@msm/plugin-api`, which the build inlines. Then load `dist/` with [dev mode](dev-mode.md), or add `release/<name>-0.1.0.msmplugin` with **Add a plugin from a file…**.
