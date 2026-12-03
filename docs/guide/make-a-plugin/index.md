# Make a plugin

A plugin is a small program that adds to MCSuperMods. These pages are for people who write plugins; people who use them read [Plugins](../plugins.md).

A plugin can add **content** (kinds of things to make, templates, starters, examples, checks, importers and exporters; plugin API 1.0) and, since plugin API 1.31.0, it can change **the app itself** through fifteen points. Everything here is written around one running example, the sample app plugin **Welcome kit** ([The sample app plugin](sample.md)), which uses every point and every permission once.

## How a plugin runs

Your plugin's code is bundled into one script, `main.js`, and runs in a sandboxed worker of its own inside MCSuperMods. It has no Node, no DOM, no network, no storage and no files of its own; everything it reaches goes through the `PluginContext` the app hands it, and only what its [permissions](permissions.md) allow. Its screens are not HTML: it returns a tree of parts from a fixed kit, which the app draws ([Views](views.md)). It changes a mod only by returning a [changeset](changesets.md), which the app applies as one undo step. WebAssembly, `eval` and code from outside the package cannot run.

Each point is in the cheapest of three tiers that can do its job:

| Tier | What it is | Points |
|---|---|---|
| 1, data | JSON the app reads and checks; none of your code runs | [shortcuts](shortcuts.md), [Home rows](home-rows.md), [themes](themes.md), [text](text.md), [Settings pages](settings-pages.md), [Studio layouts](studio-layouts.md), [Studio sections](studio-sections.md) from data, [live views](live-views.md) `fromFiles` |
| 2, code without a screen | functions the app calls with a deadline | [commands](commands.md), [fixes](fixes.md), [AI tools](ai-tools.md), [Try it tools](try-it-tools.md), [export steps](export-steps.md), [hooks](hooks.md) |
| 3, code with a screen | a view tree the app draws | [views](views.md) (Studios, sections, panels, dialogs), [live views](live-views.md) `view` and `canvas` |

## The manifest

`msm-plugin.json` describes the plugin before any of its code runs. Manifest version 1 (content only) keeps working unchanged; app points need version 2:

| Field | Meaning |
|---|---|
| `manifestVersion` | `2`. |
| `id`, `name`, `version`, `apiVersion`, `main`, `schemas` | As in version 1: the id's part before the first `.` is the namespace of everything the plugin adds, and may not be `minecraft` or `msm`; `apiVersion` is a range such as `^1.32.0`; `main` is `main.js` (at most 4 MB). |
| `capabilities` | Every content point and app point it uses. A point it contributes without listing it is refused. |
| `permissions` | What it may reach ([Permissions](permissions.md)); none when absent. |
| `experimental` | Every experimental point it uses ([Stability](stability.md)); today that is every app point. |
| `viewKit` | `1` when it has views. |
| `data` | A JSON file of Tier 1 points (`shortcuts`, `homeRows`, `themes`), read before any code runs. |
| `locales` | Its `locales/<language>.json` files ([Text](text.md)). |
| `description`, `author`, `licence`, `homepage` | Shown in the question before adding and in the catalogue. |

## Getting the API and the kit

Neither `@msm/plugin-api` nor `@msm/plugin-kit` is on npm. Every MCSuperMods release attaches the plugin API as `msm-plugin-api-<version>.tgz`, and the kit as `msm-plugin-kit-<version>.tgz` from the release that first carries it; until then, build the kit's tarball from a clone of the repository with `pnpm --filter @msm/plugin-kit pack:tarball`. Add both to your project:

```sh
pnpm add -D ../msm-plugin-api-<version>.tgz ../msm-plugin-kit-<version>.tgz
```

## The pages

- Start: [Start a plugin](new-plugin.md) (`tools/new-plugin --external --with`), [The plugin kit](kit.md) (build, check, pack and the test host), [Dev mode and the inspector](dev-mode.md), [The sample app plugin](sample.md).
- The rules: [Permissions](permissions.md), [Changesets](changesets.md), [Stability and deprecations](stability.md), [The catalogue](catalogue.md).
- The fifteen points: [Commands](commands.md), [Shortcuts](shortcuts.md), [Home rows](home-rows.md), [Settings pages](settings-pages.md), [Studio layouts](studio-layouts.md), [Studio sections](studio-sections.md), [Views](views.md), [Live views](live-views.md), [Fixes](fixes.md), [AI tools](ai-tools.md), [Themes](themes.md), [Try it tools](try-it-tools.md), [Export steps](export-steps.md), [Hooks](hooks.md), [Text](text.md).

Whatever your plugin adds is shown with its name, in plain words: the app puts ids, versions and codes under More options. Write labels people read ("Add a welcome"), not ids (`sample:welcome`); `msm-plugin check` warns about labels that look like ids.
