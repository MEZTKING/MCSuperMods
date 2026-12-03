# Sample plugin: Greetings

`@msm/sample-plugin` is the sample external MCSuperMods plugin (plugin id `sample.greetings`). It is built exactly as a third-party plugin is: its source imports nothing but `@msm/plugin-api`, `msm-plugin build` (from `@msm/plugin-kit`) bundles it into one classic script, and the app runs that script in a sandboxed worker ([ADR 0035](../../docs/adr/0035-plugin-sandbox-and-capability-manifest.md)). The end-to-end test `plugins-path` installs it, and the plugins guide walks through it.

## What it shows

| Contribution | Id | What it does |
|---|---|---|
| Element kind | `sample:greeting` (folder `greeting`, schema `::sample::greeting::Greeting`) | Data `{ message: string, colour?: string }`. Lowers to `data/<ns>/function/greet_<path>.mcfunction` holding `tellraw @a {"text": "<message>", "color": "<colour>"}` (no `color` when the colour is empty) and to an entry in the `minecraft:load` function tag (`data/minecraft/tags/function/load.json`, declared `merge: 'tag'` so several greetings share the file). Folder names come from the target. |
| Template | `sample-greeting` | "Greeting" in the "Greetings" group of Add element: a gold "Hello from <name>!". |
| Example | `sample-greeting-example` | "Welcome greeting" in the Examples gallery: `<ns>:welcome` in aqua. |
| Validator | `sample.empty-message` | A warning on `/message` for a greeting whose message is empty or only spaces. |
| Exporter | `sample-greeting-list` | "Greeting list into a folder…" under More exports (and the palette): asks for the option "Sort by function id" (on by default), then writes `greetings.txt` with one line per greeting function, `<function id>: <command>`; nothing when the project has no greetings. |
| Search data | `searchData` (plugin API 1.23.0, `src/search.ts`) | One vocabulary group (the idea `greeting`: "welcome message", "howdy", "motd"), one extra door "Welcome message" that opens the example, and keywords on the template. The app asks the worker for it once, checks it with `validateSearchContributions` and the third-party limits, and leaves it out whole if a line fails (Settings, Plugins then says so). Its results end with "From Greetings.". It needs no capability in the manifest. |

The kind has no custom editor (external plugins cannot add editors in 1.0): the app draws the schema-driven form from `dist/symbols.json`, which the build exports from `mcdoc/greeting.mcdoc`.

## Files

- `msm-plugin.json`: the manifest (ADR 0035 D2). `main` and `schemas` are relative to the installed folder, which is the contents of `dist/`; `capabilities` names the four contribution points the plugin uses.
- `src/index.ts`: the plugin (`definePlugin`).
- `src/search.ts`: its search data (plain data: the words, one extra door and the template's keywords).
- `mcdoc/greeting.mcdoc`: the data type of the kind. The module folder is the plugin's namespace (`sample`, the id up to the first dot) and the file name is the next path segment.
- `package.json`: `build`, `check` and `pack` run the kit's `msm-plugin` command (`build` since B860; the plugin's own `build.ts` before it); `test` runs Vitest.
- `test/plugin.test.ts`: lowers a greeting against a hand-written `TargetFacts` stub and checks the function text, the tag file, the template, the example, the validator and the manifest.

## Build and test

```sh
pnpm --filter @msm/sample-plugin build   # msm-plugin build: dist/main.js, dist/symbols.json, dist/msm-plugin.json
pnpm --filter @msm/sample-plugin check   # msm-plugin check: what the app and the catalogue check
pnpm --filter @msm/sample-plugin run pack    # msm-plugin pack: release/sample.greetings-1.0.0.msmplugin and its .sha256
pnpm --filter @msm/sample-plugin test
```

`dist/main.js` is an IIFE with `@msm/plugin-api` inlined: no `import` or `require`, and no Node, DOM or network APIs. Its last statement hands the plugin to the worker bootstrap with `defineMsmPlugin(plugin)`.

## Install it

1. Build it (above).
2. Copy the contents of `dist/` into `~/.msm/plugins/greetings/` (or `$MSM_HOME/plugins/greetings/` when `MSM_HOME` is set), so that the folder holds `msm-plugin.json`, `main.js` and `symbols.json`.
3. Restart MCSuperMods. Settings, Plugins lists "Greetings" with its state; Add element offers "Greeting" under "Greetings".

Plugins are code from third parties: install only plugins you trust.

## How it was made

The project started as `node tools/new-plugin/index.ts greetings --external <dir>` (see [`tools/new-plugin`](../../tools/new-plugin/README.md)), then:

- the files were moved into the workspace: `package.json` became `@msm/sample-plugin` with `@msm/plugin-api` and `@msm/plugin-kit` as `workspace:*`, and `tsconfig.json` extends the repository's base configuration;
- the plugin id became `sample.greetings`, so the namespace is `sample` and the kind `sample:greeting`;
- the example kind was replaced by the greeting kind, and the example and validator were added (with `examples` and `validators` in the manifest's `capabilities`).

It stays on manifest version 1, so it uses no app point. The sample of every app point and permission is [`fixtures/sample-app-plugin`](../sample-app-plugin/README.md).
