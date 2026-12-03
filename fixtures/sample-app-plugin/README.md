# Sample app plugin: Welcome kit

`@msm/sample-app-plugin` is the sample of a plugin that changes the app itself (plugin id `sample.welcome`, [ADR 0137](../../docs/adr/0137-app-plugins-extension-points-permissions-and-the-catalogue.md)). It uses **all fifteen app points** and **each of the nine permissions once**, and it is the running example of the plugin docs. It is built, checked, packed and tested with [`@msm/plugin-kit`](../../packages/plugin-kit/README.md), as any plugin maker's plugin is; `fixtures/sample-plugin` is the smaller sample of the content points alone (manifest version 1).

Its content is one kind, `sample:welcome`: a bold title and lines every player reads in the chat when the world loads (a function of `tellraw` lines and an entry in the `minecraft:load` tag). Everything else is built around it.

## The fifteen points

| Point | Where | What it adds |
|---|---|---|
| `commands` | `src/points/commands.ts` | **Add a welcome** (palette, toolbar More), **Open the welcome board** (palette, Help), **Copy the welcome text** (a welcome's own menu), **Lines from a text file…**, **Get a welcome idea** |
| `shortcuts` | `data.json` | Ctrl+Alt+W (Cmd+Alt+W) opens the board |
| `homeRows` | `data.json` | A row on Home: Add a welcome, Welcome board, Welcome example |
| `settingsPages` | `src/points/settings-pages.ts` | Settings > Plugins > Welcome kit: the first word and the colour of a new welcome |
| `studioLayouts` | `src/points/studio.ts` | The welcome's Studio, from data: title, lines (a list), colour (a choice) and a note |
| `studioSections` | `src/points/studio.ts` | "In the welcome" on every item's Studio, kept in the plugin's own bag on the item (`where: 'meta'`) |
| `views` | `src/points/views.ts` | The welcome board (a dialog drawn from the view kit) and the chat view |
| `liveViews` | `src/points/live-views.ts` | A welcome is seen live as the chat (`mode: 'view'`) |
| `fixes` | `src/points/fixes.ts` | Things to fix: "This welcome has no title." with **Call it Welcome!** |
| `aiTools` | `src/points/ai-tools.ts` | `add_welcome` for the AI helper |
| `themes` | `data.json` | The look "Sunrise", light and dark |
| `tryItTools` | `src/points/try-it.ts` | **Welcome lantern** on Try it's strip: says Welcome! and hangs a lantern |
| `exportSteps` | `src/points/export-steps.ts` | Adds `welcome_everyone.mcfunction`, which runs every welcome |
| `hooks` | `src/points/hooks.ts` | Counts the saves; warns before an export when the mod has no welcome |
| `text` | `locales/de.json` | Its words in German |

`shortcuts`, `homeRows` and `themes` are Tier 1 data in `data.json` (the manifest's `data`), which the app reads before any of the plugin's code runs. `src/points/dev-state.ts` gives `devState` (plugin API 1.32.0): with **Load a plugin I am building…**, the ideas fetched so far survive each restart.

## The nine permissions

| Permission | Used by |
|---|---|
| `project:read` | the commands, the board, the AI tool and the export hook read the mod |
| `assets:read` | the board reads `textures/gui/welcome.png`'s bytes |
| `project:write` | every changeset: Add a welcome, the lines, the idea, the fix, the AI tool |
| `network` (`ideas.example.org`) | **Get a welcome idea** |
| `files:pick` | **Lines from a text file…** |
| `clipboard:write` | **Copy the welcome text** |
| `storage` | the save count, per mod |
| `ai:tools` | `add_welcome` |
| `game:hooks` | the export step and the `beforeExport` hook |

## Files

- `msm-plugin.json`: the manifest, version 2: `capabilities` (the content points and the fifteen app points), `experimental` (every app point, as ADR 0137 D13 asks), `permissions`, `viewKit`, `data` and `locales`.
- `data.json`, `locales/de.json`: the Tier 1 data and the German words.
- `src/index.ts`: the plugin (`definePlugin`); `src/welcome.ts`: the kind, its lowering, a template, an example and a validator; `src/points/`: one file per point.
- `mcdoc/welcome.mcdoc`: the kind's data type, exported to `dist/symbols.json`.
- `test/plugin.test.ts`: a test for each point in the kit's `createTestHost`.

## Build, check, pack, test

```sh
pnpm --filter @msm/sample-app-plugin build   # msm-plugin build: dist/
pnpm --filter @msm/sample-app-plugin check   # msm-plugin check: the app's and the catalogue's checks
pnpm --filter @msm/sample-app-plugin run pack    # msm-plugin pack: release/sample.welcome-1.0.0.msmplugin
pnpm --filter @msm/sample-app-plugin test
```

`tools/new-plugin/samples.test.ts` also runs the catalogue's review (`tools/community-repo/plugins`) on its package, as a pull request adding it to the community repository would be checked. The Windows job of CI builds it.

## Install it

Add `release/sample.welcome-1.0.0.msmplugin` with **Settings > Plugins > Add a plugin from a file…**, or load its built `dist/` folder with **Load a plugin I am building…** under More options (run `msm-plugin build` again after a change and the app starts it again). The question before install lists the nine permissions in plain words.
