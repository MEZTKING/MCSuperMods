# new-plugin

Scaffolds a built-in plugin package, or (with `--external`) a standalone third-party plugin project built, checked, packed and tested with [`@msm/plugin-kit`](../../packages/plugin-kit/README.md), with `--with` app points (ADR 0137).

## Built-in plugins

It creates `packages/plugins/<name>/` as `@msm/plugin-<name>` with the layout from `packages/plugins/CLAUDE.md`: `src/index.ts` (`definePlugin({ id: 'msm.<name>', apiVersion: '^1.0.0', contributes: {} })`), `src/kinds/`, `src/lowering/`, `test/plugin.test.ts`, `package.json`, `tsconfig.json` and `vitest.config.ts`. It validates the name against `/^[a-z][a-z0-9-]*$/`, refuses to overwrite an existing folder, adds the package to the root `tsconfig.json` references (sorted by path) and prints the next steps.

```sh
node tools/new-plugin/index.ts <name> [--root <repo-root>]
```

`--root` defaults to this repository; tests pass a temporary directory. Afterwards run `pnpm install` so the new workspace package is linked and recorded in the lockfile.

The generated package depends on `@msm/plugin-api` and `@msm/schemas`, with `@msm/targets` as a devDependency for golden tests. Shipped `src/` may not import `@msm/targets`, `@msm/target-*` or `@msm/core` (Biome override in the root `biome.json`).

## External plugins (`--external`)

```sh
node tools/new-plugin/index.ts <name> --external <dir> [--with <points>|all]
```

Writes a standalone plugin project into `<dir>`, which must not exist (ADR 0035, ADR 0036, ADR 0137). `<name>` follows the same pattern and must not be `minecraft` or `msm`; it becomes the plugin id and the namespace of every id the plugin contributes. `--external` and `--root` cannot be combined, and `--with` needs `--external`. The project works as `fixtures/sample-plugin` and `fixtures/sample-app-plugin` do: `msm-plugin build`, `check` and `pack` from the kit, and `createTestHost` in its tests.

Every project holds:

| File | Contents |
|---|---|
| `package.json` | `msm-plugin-<name>`, `private: false`, `type: module`; scripts `build` (`msm-plugin build`), `check` (`msm-plugin check`), `pack` (`msm-plugin pack --out release`; run it as `pnpm run pack`), `test` (`vitest run`), `typecheck` (`tsc --noEmit`); devDependencies `@msm/plugin-api` (the plugin's range), `@msm/plugin-kit`, `@spyglassmc/mcdoc-cli` (pinned exactly), `typescript`, `vitest` at the versions of the repository catalog (a test compares them) |
| `pnpm-workspace.yaml` | `allowBuilds: esbuild: false`, so `pnpm add` does not stop on the install script of esbuild (the kit's bundler; its platform package already holds the binary) |
| `tsconfig.json` | strict, `moduleResolution: bundler`, `lib: ["ES2022"]`, `types: []` (no DOM and no Node types: the plugin runs in a sandboxed worker), `resolveJsonModule` for the tests |
| `msm-plugin.json` | the manifest: id `<name>`, version `0.1.0`, `main` `main.js`, `schemas` `["symbols.json"]` |
| `src/index.ts` | `definePlugin`, with `searchData` (and, with app points, `devState`) as commented examples |
| `src/example.ts` | one kind `<name>:example` (folder `<name>_example`, schema `::<name>::<name>::Example`, `{ text }` lowered to one key in `assets/<ns>/lang/en_us.json` with `merge: 'object'`) and one template `<name>-example` |
| `mcdoc/<name>.mcdoc` | the `Example` struct, exported by `msm-plugin build` to `dist/symbols.json` |
| `test/plugin.test.ts` | the manifest read with `validateManifest`, the plugin started in `createTestHost`, the lowering, and one test per app point |
| `README.md`, `.gitignore` | set-up (the tarballs), build, check, pack, test, and loading `dist/` with **Load a plugin I am building…** |

Without `--with` it is a content plugin: manifest version 1, `apiVersion` `^1.0.0`, capabilities `elementKinds` and `elementTemplates`. `msm-plugin check` passes with one warning, `kit.no-live-view`, which version 1 cannot answer.

### App points (`--with`)

`--with` takes point names separated by commas, or `all`. The project then has manifest version 2, `apiVersion` `^1.31.0`, every app point in `capabilities` and `experimental`, and for each point one commented example and one test:

| Point | Example | Test |
|---|---|---|
| `commands` | `src/points/commands.ts`: **Reset the text**, in the palette and in the menu of each example; returns a changeset | the changeset, and its refusal without `project:write` |
| `shortcuts` | `data.json`: `Mod+Alt+<first letter>` runs **Reset the text** (adds `commands`) | the key names one of its own commands |
| `homeRows` | `data.json`: a row with a card that opens the example project `<name>-hello` (adds `examples`) | each card opens its own example |
| `settingsPages` | `src/points/settings-pages.ts`: one field, `greeting` | the page as the host describes it |
| `studioLayouts` | `src/points/studio-layouts.ts`: the Studio of `<name>:example` | the layout's kind |
| `studioSections` | `src/points/studio-sections.ts`: a toggle on items, kept in the plugin's own bag (`where: 'meta'`) | the section's kind and place |
| `views` | `src/points/views.ts`: a panel that counts clicks (`viewKit: 1`) | render, click, render again |
| `liveViews` | `src/points/live-views.ts`: `fromFiles` for `<name>:example` (in every app plugin: "everything visible live") | the entry |
| `fixes` | `src/points/fixes.ts`: writes the text of an example without one (adds a validator, code `<name>.empty-text`) | the fix's changeset |
| `aiTools` | `src/points/ai-tools.ts`: `greeting_for` returns data for the helper | the data, and the refusal without `ai:tools` |
| `themes` | `data.json`: a look, `<Name> dusk`, light and dark | every colour token |
| `tryItTools` | `src/points/try-it.ts`: says Hello! and puts a torch on the block aimed at | the actions |
| `exportSteps` | `src/points/export-steps.ts`: adds `en_gb.json` beside each of its own `en_us.json` | the added file |
| `hooks` | `src/points/hooks.ts`: counts the changed examples (`elementChanged`) | the count after a fired hook |
| `text` | `locales/de.json`: its words in German | the file |

Permissions are only those the examples need: `project:write` for `commands` and `fixes` (they return changesets), `ai:tools` for `aiTools`, `game:hooks` for `exportSteps`; none for the others. `--with all` asks for those three.

`new-plugin.test.ts` scaffolds every point alone, all together and none, builds each with the kit, checks it (no errors; no warnings with app points) and runs every scaffold's own tests in one Vitest run; it also packs the plugin with every point. `samples.test.ts` builds, checks and packs both samples, and runs the catalogue's review (`tools/community-repo/plugins`) on the sample app plugin's package.

Until `@msm/plugin-api` and `@msm/plugin-kit` are on npm, point the dependencies at their release tarballs (`pnpm --filter @msm/plugin-api pack:tarball` and `pnpm --filter @msm/plugin-kit pack:tarball` write them to each package's `dist/`):

```sh
cd <dir>
pnpm add -D ../msm-plugin-api-<version>.tgz ../msm-plugin-kit-<version>.tgz
pnpm build && pnpm check && pnpm test
```
