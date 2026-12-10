# MCSuperMods Roadmap

This is the phased delivery plan for MCSuperMods (MSM). The orchestrator updates the checklists and the [Milestone Log](#milestone-log) at each milestone. Architecture and rationale live in [DESIGN.md](DESIGN.md); this file only says what ships and when.

## Principles

- **The end goal (user, 2026-11-22: "my end goal is to be able to make any mod as quickly and efficiently as possible while also maintaining a quality that is higher than usual"):** every plan is judged by three questions. *Any mod:* can it be made in MSM at all (vanilla parity, the coverage audit's gaps closed)? *Quickly:* how few steps from an idea to a mod that plays (search with answers from words, Make this, flows, the AI helper, one-click Play)? *Higher quality than usual:* is the result correct and good-looking by default (checks against the real game, exact art with its shape and colour checked, live views before anything is made, the project checker, no silent wrong output)? Briefs say which of the three they move; closes measure it (steps and time from an idea to playing, and what the checks caught).
- **Ship small.** Every phase ends in a tagged, installable release that a real user can do something useful with.
- **MVP is resource packs.** Phase 1 (v0.1) is a Resource Pack Studio only. Data packs, worldgen and the engine mod follow once the core, schema and export pipeline are proven on the simplest content layer.
- **Each phase is usable on its own.** No phase depends on a later one to deliver value; unfinished features stay behind a flag rather than shipping half-built.
- **N / N-1 version policy.** We support the current Minecraft Java release (26.3) and the previous one (26.2). Snapshots are best-effort. Version facts live only in `packages/targets` (see [Targets and Exporters](DESIGN.md#9-targets-and-exporters)).
- **Estimates are focused solo-dev weeks with AI assistance.** Double them for part-time work. They are planning aids, not commitments.
- **Everything visible live (user, 2026-11-22: "Everything should be visible live").** Every kind that makes something a player can see or hear has a live view in the app (the preview panel, its Studio or Try it) that follows edits by itself; a kind without one is a gap in `docs/LIVE-VIEW-AUDIT.md` with the batch that closes it, and every brief that adds a kind, Studio or flow names its live view ([ADR 0119](adr/0119-live-worldgen-preview.md) D1).
- **Risky things first.** Where a phase carries a known architectural risk, it starts with a time-boxed spike that can change the plan (see [Risks and Mitigations](DESIGN.md#17-risks-and-mitigations)).

## Phase Overview

| Phase | Name | Scope | Exit criteria | Est. |
|---|---|---|---|---|
| 0 | Foundations | Monorepo, `@msm/core` IR + project load/save + command stack, `@msm/schemas` loading vanilla-mcdoc for 26.3, `@msm/plugin-api`, Electron shell opens/saves a project, CI green | New empty project round-trips; schema loads; unit tests + Biome in CI | 2–3 wk |
| 1 | **MVP: Resource Pack Studio** (v0.1) | Textures import, block/item models + blockstates via schema forms, lang files, sounds, pack.mcmeta; deepslate 3D preview; vanilla `.zip` export; "Install to resourcepacks folder" | A user makes and installs a working texture + custom model pack without touching JSON | 4–6 wk |
| 2 | Data Pack Studio (v0.2) | Recipes, loot tables, advancements, tags, predicates, item modifiers, mcfunction editor with Spyglass diagnostics; data pack export; combined pack export | Misode-generator parity on those kinds; a datapack with functions loads in 26.3 without errors | 4–6 wk |
| 3 | Structures & Worldgen (v0.3) | `.nbt`/`.schem` import and export, structure templates as JSON with 3D preview, jigsaw pools with connections, structures and structure sets, configured and placed features, biomes, dimensions, world presets, noise settings and the other worldgen kinds as forms, worldgen tags, project validators, climate map, plugin-api 0.5.0 | Custom biome with a custom jigsaw structure generates in a 26.3 world (CI proxy: sample-worldgen chain walk, validators and e2e) | 5–7 wk |
| 4 | Engine Mod + Blocks/Items (v0.4) | `msm_runtime` mod, `msm/` definition loader, components/events v1, Block & Item Studios, Fabric content-jar exporter, Test in Minecraft (managed Prism instance) | A custom block with custom behaviour works in-game from one exported jar | 8–10 wk |
| 5 | Entities, Models, Animation (v0.5) | `msm:entity` + AI goal components, GeckoLib integration, Blockbench `.bbmodel` + animation import, spawn rules/eggs | A Blockbench-animated custom mob spawns, moves, attacks | 8–10 wk |
| 6 | Scripting & Eject (v0.6) | Rhino scripting (TypeScript transpiled to ES5), TS typings, Monaco script editor, export-as-Java-project with parity GameTests | Script-driven behaviour runs; ejected project builds with Gradle and matches runtime behaviour | 6–8 wk |
| 7 | 1.0 | Third-party plugin loading, templates/wizards, second target (26.4 or whatever is current), docs site (auto-update moved to Phase 2); add-ons pulled ahead of 1.0 at the user's request and shipped with the Phase 7 work done by then in v0.7.0 (2026-11-06): the AI helper, armour and custom tool materials, gear, weapons and consumables, the Creator | Two targets supported; external plugin works; release | 6–8 wk, plus 3–4 wk for the v0.7 add-ons |

Total: roughly 43–58 focused weeks.

## Phase 0 — Foundations

### Scope

Stand up the monorepo and the three foundation packages, prove that a project can be created, saved and reloaded losslessly, and get CI green from the first commit. Design references: [Core Project Model (IR)](DESIGN.md#4-core-project-model-ir), [Project File Format](DESIGN.md#5-project-file-format), [Schema System (mcdoc)](DESIGN.md#6-schema-system-mcdoc), [Repository Layout](DESIGN.md#15-repository-layout), [Tech Stack](DESIGN.md#14-tech-stack).

### Deliverables

- [x] Root tooling: `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `biome.json`, `tsconfig.base.json` with strict TypeScript and project references.
- [x] Dependency-direction check (`plugin-api` ← `schemas` ← `core` ← everything else) enforced in CI.
- [x] `@msm/plugin-api`: first cut of `Plugin`, `definePlugin`, `ElementKind`, `Target`, `Exporter`, `OutputFile` interfaces with `apiVersion` 0.x.
- [x] `@msm/core`: `Project` / `Namespace` / `Element` / `Asset` types, element kind registry, deterministic JSON serialiser (sorted keys, 2 spaces, trailing newline).
- [x] `@msm/core`: project load/save with `formatVersion` and an empty migrator chain; filesystem injected via an interface.
- [x] `@msm/core`: Immer-based command stack producing RFC 6902 patches, with undo/redo tests.
- [x] `@msm/schemas`: Spyglass adapter loading `vanilla-mcdoc` for 26.3 and exposing our own `SchemaNode` model.
- [x] `@msm/target-mc-26.3`: first target package with pack formats, mcdoc ref and mcmeta ref (verify at implementation).
- [x] `tools/sync-mcdoc` and `tools/sync-mcmeta` scripts.
- [x] `@msm/app`: Electron shell (electron-vite, React 19) that creates, opens and saves a project through `PlatformAdapter`.
- [x] CI: install, Biome, typecheck, Vitest on every push.
- [x] First ADRs in `docs/adr/` (Electron over Tauri, hybrid architecture, Rhino for scripting).

### Exit criteria

A new empty project round-trips byte-for-byte through save and load; the 26.3 vanilla schemas load in a test; unit tests and Biome pass in CI.

### Estimate

2–3 weeks.

### Depends on

Nothing. Approved DESIGN.md v1.

## Phase 1 — MVP: Resource Pack Studio (v0.1)

### Scope

The first public release. A beginner imports textures, edits block and item models through schema-driven forms, previews them in 3D, and exports a working resource pack straight into their Minecraft install. Design references: [Editors and UX](DESIGN.md#8-editors-and-ux), [Targets and Exporters](DESIGN.md#9-targets-and-exporters), [Interop (Blockbench, NBT, Minecraft Installation)](DESIGN.md#13-interop-blockbench-nbt-minecraft-installation).

### Deliverables

- [x] `@msm/plugin-resourcepack`: element kinds for block models, item models, blockstates, lang files, sounds and `pack.mcmeta`.
- [x] Schema-driven form generator in `@msm/app` covering string, enum, number, boolean, struct, list, union, reference and dispatcher nodes.
- [x] Raw JSON tab (Monaco + schema diagnostics) on every element, editing the same IR as the form.
- [x] Schema validation in `@msm/schemas` (`validateJson` over the version-gated `SchemaNode` model; Spyglass checker deferred to Phase 2, [ADR 0009](adr/0009-phase1-validation-gate.md)).
- [x] Problems panel fed by live schema validation; errors block export, never save.
- [x] DESIGN Q9 fix: save deletes only files it loaded and is never blocked ([ADR 0012](adr/0012-save-deletes-only-loaded-files.md)).
- [x] Texture import (PNG) into `assets/<namespace>/` with thumbnails cached in `.msm/`.
- [x] `@msm/interop` `minecraft-install/`: locate `.minecraft`, extract preview assets from the user's client jar into `~/.msm/cache/assets/<version>/` (never redistributed; [ADR 0011](adr/0011-client-jar-asset-extraction.md)).
- [x] 3D preview panel using deepslate for block and item models ([ADR 0010](adr/0010-preview-with-deepslate.md)).
- [x] `@msm/exporters` `vanilla-packs`: resource pack `.zip` and folder output, deterministic, with schema validation gate and `msm.export.json` manifest.
- [x] "Install to resourcepacks folder" action.
- [x] `@msm/plugin-api` 0.2.0 ([ADR 0013](adr/0013-phase1-toolchain-and-packaging.md)).
- [x] `@msm/targets` aggregator (`packages/targets/all/`), so tests use real targets without version literals ([ADR 0013](adr/0013-phase1-toolchain-and-packaging.md)).
- [x] `tools/new-plugin` scaffold; `@msm/plugin-resourcepack` follows its layout.
- [x] Golden-file tests for every lowering function under `packages/plugins/resourcepack/test/fixtures/mc-26.3/expected/`, plus a SHA-256 golden over the sample project's exported zip.
- [x] Playwright-for-Electron golden-path e2e: new project → block model → texture → export zip → reopen, through forms only; built and packaged smoke runs in CI.
- [x] Sample project `fixtures/sample-resourcepack` for the in-game check.
- [x] Size budgets tracked in CI (`tools/check-size`; installer budget in the release workflow).
- [x] Release workflow for Windows only: unsigned NSIS x64 installer via electron-builder, attached to a draft GitHub Release on `v*` tags (macOS not planned; Linux `dir` build for verification only; [ADR 0013](adr/0013-phase1-toolchain-and-packaging.md)).
- [ ] In-game verification by the user: install the sample pack in Minecraft Java 26.3 and confirm a held stick shows the ruby.
- [ ] First tagged release `v0.1.0`. The licence is settled (MIT, DESIGN [Open Question 10](DESIGN.md#18-open-questions)); it waits on the user's publishing steps in the README "Releasing" section.
- [ ] Signed Windows release (needs signing credentials from the user).

### Exit criteria

A user makes and installs a working texture plus custom model pack without touching JSON.

Status: code complete on 2026-11-04. The automated proxy passes (the golden-path e2e never opens the Raw JSON tab and the exported zip passes the schema gate); the in-game check and the first tagged release are pending with the user.

### Estimate

4–6 weeks.

### Depends on

Phase 0.

## Phase 2 — Data Pack Studio (v0.2)

### Scope

Bring every common data pack file into the editor with validation and autocomplete, plus a first-class mcfunction editor. Design references: [Schema System (mcdoc)](DESIGN.md#6-schema-system-mcdoc), [Editors and UX](DESIGN.md#8-editors-and-ux), [Targets and Exporters](DESIGN.md#9-targets-and-exporters).

### Deliverables

- [x] `@msm/plugin-datapack`: element kinds for recipes, loot tables, advancements, tags, predicates, item modifiers and functions ([ADR 0015](adr/0015-data-pack-element-model.md)).
- [x] Generic schema-form kinds: enchantment, damage type, dimension type, chat type, jukebox song, banner pattern, painting variant, trim material, trim pattern and dialog.
- [x] Loot tables and advancements: schema form plus templates (a bespoke Loot Table Studio is deferred to a later phase).
- [x] Recipe Studio: curated crafting-grid view over the recipe element.
- [x] Registry-backed autocomplete from mcmeta data held in `@msm/schemas`.
- [x] mcfunction editor in Monaco with Spyglass diagnostics and completion, offline in the main process ([ADR 0014](adr/0014-mcfunction-diagnostics-with-spyglass.md)).
- [x] Reference index in `@msm/core` with rename refactor across elements and function text ([ADR 0016](adr/0016-reference-index-and-rename.md)).
- [x] Command palette.
- [x] `vanilla-packs` exporter: data pack `.zip` and combined export (both zips into a folder the user picks).
- [x] "Install to world datapacks folder" action with a world picker.
- [x] Golden tests for every new kind.
- [x] Sample data pack (`fixtures/sample-datapack/`) with SHA-256 exporter goldens and a documented in-game check.
- [x] Data pack golden-path e2e (recipe grid, function editor, data export, reopen).
- [x] Spyglass mcdoc symbols for JSON and NBT inside commands, best effort ([ADR 0009](adr/0009-phase1-validation-gate.md) research note, narrowed by [ADR 0014](adr/0014-mcfunction-diagnostics-with-spyglass.md)); `validateJson` stays the JSON gate and adopting the Spyglass JSON checker is DESIGN [Open Question 13](DESIGN.md#18-open-questions).
- [x] Animated textures: extract and export `.png.mcmeta` animation metadata, and animate the preview ([ADR 0011](adr/0011-client-jar-asset-extraction.md)).
- [x] Application menu commands for export, install, asset import and settings.
- [x] Toolchain move to Node 24 and pnpm 12, moved into the first Phase 2 wave (DESIGN [Open Question 11](DESIGN.md#18-open-questions), resolved by [ADR 0017](adr/0017-phase2-toolchain.md)).
- [x] Auto-update with `electron-updater` and the GitHub provider ([ADR 0018](adr/0018-auto-update.md)): start-up check (setting "Check for updates automatically"), Help > Check for Updates, background download, "Restart to update" through the close guard; the release workflow uploads to a draft release. Active once the first release is published.
- [ ] In-game verification by the user: install `fixtures/sample-datapack` into a 26.3 world and run the checks in README "Try the data pack" (no `Failed to load` or `Couldn't parse` lines in `latest.log`).
- [ ] First tagged release (`v0.1.0` or later), waiting on the user's publishing steps in the README "Releasing" section; releases stay Windows only.
- [ ] Signed Windows release (needs signing credentials from the user).

### Exit criteria

Parity with the Misode generators for the listed kinds; a data pack containing functions loads in 26.3 without errors.

Status: code complete on 2026-11-04. The automated proxy passes (the data pack e2e writes a function, a load tag and a grid recipe, renames through the command palette, exports and installs into a fake world, and every function in the sample data pack has zero mcfunction problems); the in-game check and the first tagged release are pending with the user. Remaining work is listed under [Phase 2 follow-ups](#phase-2-follow-ups).

### Estimate

4–6 weeks.

### Depends on

Phase 1 (form generator, export pipeline, validation gate).

## Phase 3 — Structures & Worldgen (v0.3)

### Scope

Import, preview and export structures, then author the worldgen chain that places them: jigsaw pools, structures, structure sets, features, biomes, dimensions, world presets, noise settings and the other worldgen registries, with cross-element validators that catch what a single file cannot show. Design references: [Core Project Model (IR)](DESIGN.md#4-core-project-model-ir), [Plugin System](DESIGN.md#7-plugin-system), [Editors and UX](DESIGN.md#8-editors-and-ux), [Targets and Exporters](DESIGN.md#9-targets-and-exporters), [Interop (Blockbench, NBT, Minecraft Installation)](DESIGN.md#13-interop-blockbench-nbt-minecraft-installation); decisions in [ADR 0021](adr/0021-structure-templates-and-nbt.md) (structure templates as JSON, deepslate NBT codec), [ADR 0022](adr/0022-worldgen-element-model-and-validators.md) (worldgen kinds, plugin-api 0.5.0, validators, exit-criterion proxy) and [ADR 0023](adr/0023-structure-and-climate-previews.md) (structure and climate previews). Release version 0.3.0; the user pushes the tag.

### Deliverables

Wave 1 (contract, decisions, carry-overs):

- [x] B70: `@msm/plugin-api` 0.5.0 (`ProjectValidator`, `ElementKind.registry`, `Target.dataVersion`, `Target.worldgen.featureSteps`, data folders `structure`, `dimension`, `worldgen`); `mc-26.3` target facts; `msm:structure_template` schema extension; `@msm/plugin-structures` and `@msm/plugin-worldgen` scaffolds with `deepslate`; built-in ranges `^0.5.0`; the app's registry index reads `ElementKind.registry`.
- [x] B71: ADRs 0021–0023, DESIGN (sections 4, 6, 7, 8, 9, 13, 14, 15, 16, 18) and this Phase 3 plan.
- [x] B72: Phase 2 carry-overs: CI action majors, no "resourcepack files left out" row for data-only exports, per-pack export gating, the cooking recipe result field, the music disc notes path, problem navigation to the column and go to definition from the Monaco caret.

Wave 2 (the two engines and the tags):

- [x] B73: `@msm/plugin-structures`: deepslate NBT codec, Sponge `.schem` Version 2 and 3 read and Version 3 write, five kinds (structure template, template pool, structure, structure set, processor list), lowering to gzip `.nbt` with binary goldens, `.nbt` and `.schem` importers and exporters, `structures.*` validators, 9 templates.
- [x] B74: `@msm/plugin-worldgen`: fourteen kinds (biome, configured feature, placed feature, dimension, world preset; noise settings, density function, noise, carver, flat level generator preset, multi-noise parameter list, block state provider, material condition, material rule), `worldgen.*` validators (feature order, biome reachability, preset selectable, preset overworld, unused placed features), 21 templates (the plan said 17; the D9 list adds up to 21).
- [x] B75: worldgen tag kinds (`tag/worldgen/biome`, `structure`, `world_preset`) and 3 templates in `@msm/plugin-datapack`; `@msm/interop` `nbt/level-dat.ts`; world names in the world picker.

Wave 3 (content, host plumbing, previews):

- [x] B76: library starters `custom_biome`, `jigsaw_structure` and `worldgen_pack` ("Custom biome with a jigsaw structure"), 22 examples (3 tag examples came with the CI fix after B75), the `examples/` mirror, `fixtures/sample-worldgen/` with its in-game check, the SHA-256 golden and the chain walk.
- [x] B77: host plumbing: generic importer runner (`session.importFiles`, one undo step), project validators in the problem list, plugin exporters, File > Import Structure…, Export Structures (.nbt)… and Export Structures as Sponge Schematics (.schem)…, Worldgen and Structures groups in the sidebar, the per-area studio registry.
- [x] B78: previews: structure 3D mode and the 2D climate map ([ADR 0023](adr/0023-structure-and-climate-previews.md)).

Wave 4 (studios and guide):

- [x] B79: Structure Studio and Template Pool Studio with the Connections panel.
- [x] B80: Biome Studio (colour pickers, feature steps, spawners) and Placed Feature Studio; the form editor honours `typeArgument` dispatchers.
- [x] B81: user guide pages `docs/guide/structures.md` and `docs/guide/worldgen.md`, README "Try the worldgen sample" and known limitations, scoped CLAUDE.md files.

Wave 5 (end to end and close):

- [x] B82: e2e `worldgen-path.spec.ts` (starter, pool connections, `.nbt` import, export, feature-order error gating, undo, `.schem` export, reopen).
- [x] B83: close: ROADMAP ticks, Milestone Log, ADR statuses (0021–0023 accepted and implemented), version 0.3.0, `minimumReleaseAgeExclude` cleanup, user guide counts; full verification and the `main` fast-forward by the main session.
- [ ] User check: in-game on Windows with 26.3, the steps in `fixtures/sample-worldgen/README.md` (see [Exit criteria](#exit-criteria-3)).
- [ ] User decisions (defaults stand unless vetoed): deepslate's NBT module instead of `prismarine-nbt`; structure templates stored as JSON elements; the noise-sampled worldgen preview deferred to reserve brief B84 (DESIGN [Open Question 15](DESIGN.md#18-open-questions); the user asked for it on 2026-11-22, see [ADR 0119](adr/0119-live-worldgen-preview.md)); `minecraft:dimension_type` stays in the data pack plugin; the three registries new in 26.3 (`block_state_provider`, `material_condition`, `material_rule`) ship as schema-form kinds.

Reserve brief B84 (a noise-sampled biome and terrain map) is replaced: the user asked for it on 2026-11-22, and it was built as live world generation (B574–B592, [ADR 0119](adr/0119-live-worldgen-preview.md), closed at B591); see "Add-on after 1.0 — Live world generation" below.

### Phase 3 follow-ups

Known gaps of the v0.3 design; none blocks the Phase 3 exit criterion.

- [x] Noise-sampled biome and terrain preview: built as the live world map and the Try it ground "My world generation" (B574–B592, [ADR 0119](adr/0119-live-worldgen-preview.md) accepted with findings at B591; DESIGN [Open Question 15](DESIGN.md#18-open-questions) answered 2026-11-22).
- [ ] Editing structure blocks inside the app (v0.3 edits size, palette entries and jigsaws; blocks are edited in-game with a structure block and re-imported).
- [ ] Random palettes beyond the first (an imported template with several `palettes` keeps only the first).
- [x] Real ore starter: the Custom ore starter is a real `msm:block` ruby ore since Phase 4 (B98; [ADR 0020](adr/0020-templates-starters-examples.md)).
- [ ] Go to definition from the Biome Studio's "Used in" list and the other Studio id lists (today only form fields, the textarea editor and Monaco have it).
- [ ] Gallery entries for the worldgen starters: `custom_biome`, `jigsaw_structure` and `worldgen_pack` are in the New project dialog and under `examples/starters/`, but not in Help → Examples….
- [ ] Full-cube culling in the structure view: deepslate draws every face of neighbouring blocks, so large templates render slowly.
- [x] `#[id(tags="implicit")]` support in `@msm/schemas`, so the ore vein template can use a block tag rule instead of `block_match` (2026-11-14, worldgen accuracy audit; the Custom ore starter still uses `block_match`: COVERAGE-AUDIT W-D5).

### Phase 2 follow-ups

Carried over from Phase 2 (known gaps recorded in DEVLOG); none blocks the v0.2 exit criteria. Items are ticked when the brief that closes them lands; the Phase 3 plan places them as noted. Also placed: the GitHub Actions major bumps for the Node 20 runner deprecation (B72), the data-only export info row, the cooking recipe result field and the music disc notes path (B72; listed in the 2026-11-04 DEVLOG), and the form editor's `typeArgument` dispatchers (B80).

- [x] Go to definition from the caret inside the Monaco function editor (F12, Ctrl+Click). Done in B72.
- [x] Problem navigation to the column within a function line. Done in B72.
- [x] Per-layer export gating: an error in one pack no longer disables exporting the other. Done in B72.
- [ ] Check on Windows whether F2 inside Monaco also fires Monaco's own rename alongside the Rename Element menu command. Needs the user's Windows machine; stays open.
- [ ] HD textures in the deepslate preview: the atlas crops every texture to its first 16×16 tile. Stays open.
- [ ] Bespoke Loot Table Studio (v0.2 ships the schema form plus templates; [ADR 0015](adr/0015-data-pack-element-model.md)). Stays open.
- [x] World names from `level.dat` in the world picker ([ADR 0015](adr/0015-data-pack-element-model.md)). Done in B75 ([ADR 0021](adr/0021-structure-templates-and-nbt.md)).
- [x] Remove the pnpm `minimumReleaseAgeExclude` entries in `pnpm-workspace.yaml` once those versions are older than the release-age rule (one day). B83 removed `electron@45.2.2`; `electron-to-chromium@1.5.475` and `lucide-react@1.68.0` were removed on 2026-11-05; `pnpm install --frozen-lockfile` passes without them.

### Phase 2 add-on — Launcher support

Requested on 2026-11-04: preview-asset extraction and pack install for users who play through the CurseForge app or Prism Launcher (first-class, auto-detected), with MultiMC and PolyMC through a manually added folder; Windows first. Design in [Minecraft installation](DESIGN.md#13-interop-blockbench-nbt-minecraft-installation) and [ADR 0019](adr/0019-game-locations-launcher-instances.md). Does not block Phase 3.

- [x] B50: `@msm/interop` `launchers/`: Prism/MultiMC and CurseForge instance readers, discovery and client-jar search across launcher stores.
- [x] B51: shared IPC contract, preload and settings store (`launchers`, `installTarget`, `minecraft:listLocations`).
- [x] B52: renderer components: Settings "Game locations", toolbar install target and submenu, world picker location name.
- [x] B53: ADR 0019 and DESIGN Minecraft installation.
- [x] B54: main process: location resolver, installs into the selected instance, extraction from launcher stores.
- [x] B55: renderer wiring and session (`listLocations`, `setInstallTarget`, warnings, command palette entry).
- [x] B56: end-to-end test installing and extracting through fake Prism and CurseForge instances.
- [x] B57: README "Using Prism Launcher or the CurseForge app", scoped guides, ROADMAP ticks and ADR status.
- [ ] User check: confirm the CurseForge `Install/versions/` jar path, `baseModLoader: null` for vanilla instances and the Prism jar path on a real Windows machine, then run the in-game checks through the chosen instance.

### Phase 2 add-on — Templates and samples library

Requested on 2026-11-04, ahead of Phase 3: a template for every element kind, New Project starters and an examples gallery, all validated and exported per target in CI. Design in [Plugin System](DESIGN.md#7-plugin-system), [Editors and UX](DESIGN.md#8-editors-and-ux) and [ADR 0020](adr/0020-templates-starters-examples.md): `@msm/plugin-api` 0.4.0 adds `elementTemplates`, `projectStarters` and `examples`; templates move into the resource-pack and data-pack plugins (66 in total); a new built-in `@msm/plugin-library` carries 8 starters and 34 examples, mirrored under `examples/`. Does not block Phase 3.

- [x] B60: library contract and host plumbing: plugin-api 0.4.0 (`library.ts`), built-in ranges `^0.4.0`, `@msm/plugin-library` scaffold with the placeholder PNG generator, session `library`, `newProject({ starter })` and `addBundle`.
- [x] B61: ADR 0020 and the design record (DESIGN Plugin System, Editors and UX, Repository Layout, Testing Strategy; this section).
- [x] B62: resource pack templates (14) in `@msm/plugin-resourcepack`, validated per target.
- [x] B63: data pack templates (52) in `@msm/plugin-datapack`, validated per target, functions through the mcfunction checker.
- [x] B64: library content: 8 starters, 34 examples, the `examples/` mirror golden and the cross-plugin CI test in `@msm/exporters`.
- [x] B65: app UI: New project dialog, Examples gallery, grouped and filterable template picker, Notes callout, menu and palette entries.
- [x] B66: end-to-end test of the library path (Custom ore starter, export both packs, copy an example, open an example as a new project).
- [x] B67: user guide (`docs/guide/`), README "Templates and examples", scoped guides, ROADMAP ticks and ADR status.
- [ ] User decisions (defaults stand unless vetoed): Custom ore is an emerald-ore reskin ("Ruby Ore") until Phase 4; the music disc uses the vanilla `minecraft:records/cat` sound until the user imports their own `.ogg`; examples are mirrored on disk under `examples/`.
- [ ] User check: in-game on Windows with the current target, the Custom ore starter (emerald ore shows as ruby ore, "Ruby" item name, ruby block recipe, advancement toast) and the music disc (`/function <namespace>:give_disc`, the disc plays in a jukebox).

### Exit criteria

A custom biome containing a custom jigsaw structure generates in a 26.3 world.

CI cannot run the game, so an automated proxy proves the content first ([ADR 0022](adr/0022-worldgen-element-model-and-validators.md)):

1. Every new template, starter and example validates per target with zero errors and zero unknown ids, and its lowered files validate; the `examples/` mirror stays a golden.
2. `fixtures/sample-worldgen/` (the "Custom biome with a jigsaw structure" starter saved as a project) exports a data pack with zero problems and a pinned SHA-256; its structure `.nbt` files parse back with the same block counts; a chain walk over the zip resolves world preset → dimensions → dimension types and biomes → placed and configured features, and structure set → structure → biome tag → biomes, structure → start pool → pools and fallbacks → structure templates → jigsaw pools and targets, against the zip and the vendored vanilla registries.
3. Both plugins' validators report zero errors, and no unplaced structure, unreachable biome or unselectable preset, on the fixture; a copy with one placed feature moved to another step reports `worldgen.feature-order` (since 2026-11-13 a copy with two shared placed features in opposite order within one step, since a different step is legal and only the warning `worldgen.feature-step-differs`; ADR 0022).
4. The `worldgen-path` e2e spec drives the UI from the starter through import, export, a feature-order error that disables export, and undo.

The user then checks in-game on Windows (steps in `fixtures/sample-worldgen/README.md`): the data pack installed into an existing world and the world reopened, `/locate structure` finds the structure in a forest; a new world with the pack and the custom World Type shows the custom biome in F3 and `/locate biome` succeeds; `latest.log` has no `Failed to load`, `Couldn't parse` or "Feature order cycle" lines.

### Estimate

5–7 weeks.

### Depends on

Phase 2 (data pack export, tags, reference index) and the templates and samples library add-on (contribution points for templates, starters and examples).

## Phase 4 — Engine Mod + Blocks/Items (v0.4)

### Scope

Introduce the `msm_runtime` Fabric mod and the content jar, so projects can add new blocks and items with behaviour that vanilla packs cannot express. The phase opens with a one-week registry-freeze spike before any editor work. Design references: [Engine Mod (Runtime)](DESIGN.md#10-engine-mod-runtime), [Behaviour Model (Components and Events)](DESIGN.md#11-behaviour-model-components-and-events), [Targets and Exporters](DESIGN.md#9-targets-and-exporters), [Interop](DESIGN.md#13-interop-blockbench-nbt-minecraft-installation); decisions in [ADR 0024](adr/0024-runtime-registration-spike.md) (spike and toolchain), [ADR 0025](adr/0025-msm-definition-format-v1.md) (definition format v1, MSM mcdoc, the blocks and items plugin), [ADR 0026](adr/0026-fabric-content-jar.md) (content jar, runtime distribution, Test in Minecraft, headless check) and [ADR 0027](adr/0027-plugin-api-0.6.md) (plugin API 0.6.0). Release version 0.4.0.

Status: code complete on 2026-11-05 (briefs B90–B102); in-game check pending (`fixtures/sample-mod/README.md`, plus Test in Minecraft on Windows with Prism Launcher).

### Deliverables

- [x] **Week 1 — registry-freeze spike:** a throwaway `msm_runtime` that scans `msm/` in all mod containers at init, registers one block and one item from JSON, and runs one event. Result recorded as an ADR; if dynamic registration hits limits, re-plan around code generation (Tier 2). Done in B90: dynamic registration works ([ADR 0024](adr/0024-runtime-registration-spike.md)).
- [x] `engine-mod/`: Gradle 9.8.2 (Kotlin DSL), Java 25, Fabric Loom `net.fabricmc.fabric-loom` 1.19.3 (non-remapping), Fabric Loader 0.20.1 and Fabric API 0.165.2+26.3.
- [x] `msm_runtime` loader: init-time scan of `msm/**/*.json`, driver classes `MsmBlock` and `MsmItem`.
- [x] MSM mcdoc schemas for components and events v1 in `packages/schemas/mcdoc/msm/`, shared by app and runtime.
- [x] Components v1: light, hardness, drops via loot, `on_interact`, `on_step`, redstone, food, tool tier, durability, use actions.
- [x] Actions v1: `run_function`, `spawn_particle`, `set_block_state`, `give_item`, `play_sound`, `trigger_event`.
- [x] `@msm/plugin-blocks-items`: `msm:block` and `msm:item` kinds lowering to vanilla files plus `msm/` definitions.
- [x] Block Studio and Item Studio views (B97; "Has a block item" keeps the earlier item settings within a session, B102).
- [x] Real Custom ore starter on `msm:block` and `msm:item`, replacing the emerald-ore reskin in `@msm/plugin-library` ([ADR 0020](adr/0020-templates-starters-examples.md)); five Phase 4 examples and the `examples/blocks-items/` mirror (B98).
- [x] `@msm/exporters` `fabric-content-jar`: `assets/`, `data/`, `msm/`, `fabric.mod.json`, with `msm_runtime` nested by default and a "separate runtime" option (B95); app File > "Export Fabric Mod Jar…" and the runtime jar shipped as `runtime/msm_runtime.jar` (B96).
- [x] Managed Fabric test instance launched from the app ("Test in Minecraft"): `@msm/interop` `fabric/` (readiness, managed Prism instance `MCSuperMods Test (<mc>)`, `mods/` install tracked in `.msm-installed.json`, Fabric API download with SHA-512 cache, launcher lookup), File and Export menu entries, palette, `TestInMinecraftDialog` (B100, B102).
- [x] JUnit tests for definition parsing; Fabric GameTest for behaviour; kitchen-sink sample exported and loaded on a headless server in CI. JUnit (46) and GameTests (18) run in `./gradlew build` (B93); CI job `engine-mod` with `tools/run-fabric-server` and `fixtures/sample-mod/` (B99).
- [x] e2e `blocks-items-path` (eighth spec) and the guide page `docs/guide/blocks-and-items.md` (B101); atomic writes for every install into a game folder (B102).
- [x] B102: close: ROADMAP ticks, Milestone Log, ADRs 0024–0027 accepted, version 0.4.0 (app and `msm_runtime`, kept equal by a test), docs and scoped CLAUDE.md status lines.
- [ ] User check: in-game on Windows with 26.3, the steps in `fixtures/sample-mod/README.md`, and Test in Minecraft with Prism Launcher (see [Exit criteria](#exit-criteria-4)).

### Phase 4 follow-ups

Known gaps of the v0.4 design; none blocks the Phase 4 exit criterion.

- [ ] Move the Studio form parts shared by structures, worldgen and blocks-items (pickers, sections, the go-to host) into `studios/shared/`.
- [ ] 3D block preview in the Block Studio.
- [ ] Settings control for the launcher program (today `launcherPrograms` is set only through "Choose launcher program…" in the Test in Minecraft dialog).
- [ ] Real-launcher Windows check of Test in Minecraft (Prism picking up a just-created instance, `--launch` from the installed program).
- [ ] `msm_runtime` as its own release asset for modpack makers who use "Separate runtime and GeckoLib (for modpacks)" (the label since Phase 5).
- [ ] Prism and MultiMC program paths on macOS and Linux (Flatpak wrapper, Scoop on Windows) checked on real machines.

### Exit criteria

A custom block with custom behaviour works in-game from one exported jar.

CI cannot run the client, so an automated proxy proves the content first ([ADR 0026](adr/0026-fabric-content-jar.md) D6): the kitchen-sink `fixtures/sample-mod/` exports with zero problems and a pinned SHA-256, its `msm/` definitions validate against the MSM mcdoc, and a headless 26.3 Fabric dedicated server with Fabric API and the content jar (real runtime nested) logs the expected registrations with no runtime errors or warnings; the JUnit conformance tests and 18 GameTests pass in `./gradlew build`; the `blocks-items-path` e2e spec drives the Block and Item Studios through export gating and the jar export. The user then checks in-game on Windows (steps in `fixtures/sample-mod/README.md`).

### Estimate

8–10 weeks, including the one-week spike.

### Depends on

Phase 2 (mcfunction export, loot tables). Phase 3 is not required.

## Phase 5 — Entities, Models, Animation (v0.5)

### Scope

Custom mobs: entity definitions with AI goal components, Blockbench model and animation import, and GeckoLib rendering. Design references: [Behaviour Model (Components and Events)](DESIGN.md#11-behaviour-model-components-and-events), [Interop (Blockbench, NBT, Minecraft Installation)](DESIGN.md#13-interop-blockbench-nbt-minecraft-installation), [Engine Mod (Runtime)](DESIGN.md#10-engine-mod-runtime), [Editors and UX](DESIGN.md#8-editors-and-ux); decisions in [ADR 0028](adr/0028-entity-definition-format-v1.md) (entity definition format v1, the entities plugin, `MsmEntity`), [ADR 0029](adr/0029-model-animation-pipeline.md) (GeckoLib, Blockbench import, geo and animation kinds, preview) and [ADR 0030](adr/0030-plugin-api-0.7.md) (plugin API 0.7.0). Release version 0.5.0.

Status: code complete on 2026-11-05 (briefs B110–B122); in-game check pending (`fixtures/sample-mob/README.md`).

### Deliverables

- [x] Entity and GeckoLib spike (B110): registration through Fabric's `createMob`, natural spawns reaching 26.3's `natural_mob_spawns` attribute, GeckoLib 5.5.7 from the Modrinth Maven on the non-remapping Loom, GeckoLib's resource keys, the headless server with GeckoLib ([ADR 0028](adr/0028-entity-definition-format-v1.md) and [ADR 0029](adr/0029-model-animation-pipeline.md) Status).
- [x] `msm_runtime`: `MsmEntity` driver class and entity registration at init, spawn eggs, natural spawns, the GeckoLib bridge behind `isModLoaded` and the `client` entrypoint (B113).
- [x] Entity components: `msm:health`, `msm:movement`, `msm:attack`, `msm:ai_goals` (`wander`, `look_at_player`, `look_around`, `melee_attack`, `flee`, `follow`), `msm:on_hurt`, `msm:on_death`, `msm:on_interact`, action `play_animation`; MSM mcdoc and the shared conformance corpus (B112, B113).
- [x] `msm:animated_model` component isolating GeckoLib 5.5.7 (the 26.3 build; facts in the target, B111; runtime bridge, B113).
- [x] `@msm/interop` `blockbench/`: `.bbmodel` (4.x and 5.x layouts) to GeckoLib geo and animation JSON with a format version check, `.geo.json` and `.animation.json` pass-through, registered by the app as a host importer (B116, B118). Java block and item `.bbmodel` conversion moved to the follow-ups.
- [x] `@msm/plugin-entities`: `msm:entity` kind, spawn rules and spawn eggs, eight validators (ten codes), three templates (B115; `entities.melee-without-attack` at B122).
- [x] `@msm/plugin-models-anim`: `msm:geo_model` and `msm:animation` kinds, four validators (five codes), three templates (B114), with preview playback in the app's own WebGL renderer (B117).
- [x] Entity Studio view, File > "Import Blockbench Model…", sidebar groups, GeckoLib download in main (B118).
- [x] Content-jar exporter nests GeckoLib only when the project has entities, with "Separate runtime and GeckoLib (for modpacks)" (B111); plugin API 0.7.0 with `GeckolibFacts` (B111).
- [x] GameTest coverage for spawning, movement and attack: 38 GameTests (registration, attributes, eggs, each goal, each trigger, `play_animation`, natural spawns) and 78 JUnit tests in `./gradlew build`, also with `-PwithoutGeckolib` (B113).
- [x] Custom mob starter (the Ruby Golem) and five entity examples with the `examples/entities/` and `examples/starters/custom_mob/` mirrors (B119).
- [x] `fixtures/sample-mob/` with a SHA-256 golden and the CI headless server check with the runtime and GeckoLib nested (B120).
- [x] e2e `entities-path` (ninth spec) and the guide page `docs/guide/entities-and-models.md` (B121).
- [x] B122: close: ROADMAP ticks, Milestone Log, ADRs 0028–0030 accepted, version 0.5.0 (app and `msm_runtime`), docs and scoped CLAUDE.md status lines.
- [ ] User check: in-game on Windows with 26.3, the steps in `fixtures/sample-mob/README.md` (see [Exit criteria](#exit-criteria-5)).

### Phase 5 follow-ups

Known gaps of the v0.5 design; none blocks the Phase 5 exit criterion.

- [ ] Molang subset in the preview (`query.anim_time`, `query.life_time`, arithmetic, `math.sin`/`math.cos`), so Blockbench's common idle expressions play (reserve brief B124).
- [ ] `catmullrom` interpolation in the preview (plays as linear today).
- [ ] Client render check in CI (reserve brief B123): a Fabric client GameTest that spawns the sample mob and screenshots it. The route exists since the particles batch (B356, [ADR 0081](adr/0081-particle-studio-flows-and-tests.md) D6): Fabric's client GameTests run headless under Xvfb with Mesa EGL (`SDL_VIDEO_FORCE_EGL=1 LIBGL_ALWAYS_SOFTWARE=1 xvfb-run -a -s "-screen 0 1280x720x24" ./gradlew runClientGameTest`; GLX does not work), and CI runs `MsmParticleClientGameTest` on both versions with screenshots as an artefact. What remains is the mob test itself.
- [ ] GeckoLib items and armour (animated item models) if users ask. (Mobs without GeckoLib: done with the runtime's built-in vanilla renderer, [ADR 0072](adr/0072-vanilla-model-renderer.md).)
- [ ] Java block and item `.bbmodel` import into `minecraft:block_model` / `minecraft:item_model` elements (Blockbench exports these itself today).
- [ ] A 3D spawn egg and item preview in the Entity Studio.
- [ ] GeckoLib shipped inside the installer, for offline first exports, if users ask (MIT permits it).
- [ ] Toolbar Export menu entry for Blockbench import (menu and palette only today).

### Exit criteria

A Blockbench-animated custom mob spawns, moves and attacks.

CI cannot draw the client, so an automated proxy proves the content first: the GameTests in `./gradlew build` spawn every goal type's mob, walk it, make it attack a player and a listed mob type, flee and follow, fire each trigger and check natural spawns in the listed biomes; `fixtures/sample-mob/` exports with zero problems and a pinned SHA-256, and a headless 26.3 Fabric server with Fabric API and the jar (real runtime and GeckoLib 5.5.7 nested) logs `registered 1 entity type(s)` with no runtime or GeckoLib warning or error; the `entities-path` e2e spec imports a Blockbench model, drives the Entity Studio and the animated preview through export gating and the jar export. The user then checks in-game on Windows (steps in `fixtures/sample-mob/README.md`), which also covers rendering and animation.

### Estimate

8–10 weeks.

### Depends on

Phase 4.

## Phase 6 — Scripting & Eject (v0.6)

### Scope

Open the two power-user escape hatches: Tier 1 TypeScript scripts run by Rhino inside the runtime, and Tier 2 export as a standalone Fabric Java project. Design references: [Scripting and Escape Hatches](DESIGN.md#12-scripting-and-escape-hatches), [Targets and Exporters](DESIGN.md#9-targets-and-exporters), [Engine Mod (Runtime)](DESIGN.md#10-engine-mod-runtime); decisions in [ADR 0031](adr/0031-rhino-runtime-and-typescript-es5-scripts.md) (Rhino 1.9.2 nested, TypeScript to ES5 instead of esbuild, sandbox, lifecycle, validation gate, budgets), [ADR 0032](adr/0032-script-api-v1-and-typings.md) (script API v1, typings, `msm:script`, `run_script`), [ADR 0033](adr/0033-java-project-eject-v1.md) (`java-project` eject v1, parity GameTests) and [ADR 0034](adr/0034-plugin-api-0.8.md) (plugin API 0.8.0). Release version 0.6.0.

Status: code complete on 2026-11-05 (briefs B130–B141); in-game check pending (`fixtures/sample-script/README.md`, and the ejected projects' READMEs).

### Deliverables

- [x] Scripting spike (B130): Rhino 1.9.2 nested through Loom `include`, `ServiceLoader` from the nested jar, the sandbox and time budget, per-call cost (`server.tick` stays); eject and parity spike (B131): a hand-built ejected project with GeckoLib nested, `engine-mod/parity/`, `tools/run-fabric-server --gametest` on a production server (ADR 0031 and ADR 0033 Status).
- [x] `msm_runtime` `scripting/`: Rhino (ES6 language level, interpreted) embedded, script lifecycle (load, `/reload`, stop), error reporting and the `loaded S script(s); E error(s)` line (B133).
- [x] Runtime script API v1: `msm.log`, `msm.events.on` over nine events, `msm.actions.define` with the `run_script` action, `msm.schedule`, `World`, `Entity`, `Player`, `Pos`, relative `require`; `ScriptApiContractTest` and 22 script GameTests (B133); MSM mcdoc `run_script` and `msm:script` (B135).
- [x] Generated `.d.ts` typings from `script-api-v1.json` (golden), shipped with the app and written to `.msm/` (B132, B137a; `require` declared at B141).
- [x] `@msm/plugin-scripting`: `msm:script` kind, three validators, four templates (B134). Transpilation is TypeScript `transpileModule` to ES5 CommonJS in the main process, not esbuild to ES2015, because Rhino cannot parse classes, `for...of`, call spread or `async` and esbuild cannot lower them ([ADR 0031](adr/0031-rhino-runtime-and-typescript-es5-scripts.md)); the content-jar exporter writes the `.js` (B136, B137a).
- [x] Monaco script editor with typings and diagnostics: Script Studio, sidebar group "Scripts", `run_script` in the Events editor, live `typescript.*` problems, the export gate (B137a, B137b); the suggest controller registered, so completion lists show in every Monaco editor (B140).
- [x] `@msm/exporters` `java-project`: one-way, deterministic Gradle project with Java generated by the target (`Target.javaProject`, the 26.3 generator) and a README, no dependency on `msm_runtime`; scripts left out with a warning (B136); Export Java project dialog and File > "Export Java Project…" (B137a, B137b); plugin API 0.8.0 (B132).
- [x] CI check that the ejected kitchen-sink projects (`fixtures/sample-mod`, `fixtures/sample-mob`) build with Gradle (B139).
- [x] Behaviour-parity GameTests (11 sample-mod and 7 sample-mob tests) run against both the content jar (runtime nested) and the ejected build, four runs in CI (B139).
- [x] `fixtures/sample-script/` (one script per event, a handler, a `require`d module) with a SHA-256 golden and the CI headless server check (B139).
- [x] Scripted ore starter and three script examples, with the `examples/scripts/` and `examples/starters/scripted_ore/` mirrors (B138).
- [x] e2e `scripting-path` and `eject-path` (eleven specs), guide pages `docs/guide/scripting.md` and `eject.md`, README (B140).
- [x] B141: close: `require` typed, the version rule for script jars, ADRs 0031–0034 accepted (ADR 0003 partly superseded), version 0.6.0 (app and `msm_runtime`), docs and scoped CLAUDE.md status lines.
- [ ] User check: in-game on Windows with 26.3, the steps in `fixtures/sample-script/README.md`, and an ejected project built and run (see [Exit criteria](#exit-criteria-6)).

### Phase 6 follow-ups

Known gaps of the v0.6 design; none blocks the Phase 6 exit criterion.

- [ ] Scripts in the eject (reserve brief B142): copy the runtime's `scripting/` sources into the ejected project, nest Rhino and ship the transpiled `.js`; needs an ADR 0033 D1 amendment.
- [ ] Parity for more fixtures (reserve brief B143): more actions and components in the parity GameTests (scripts cannot have parity without the runtime).
- [ ] Persistent script data (reserve brief B144): moved to the add-on "Adding to vanilla content, triggers and saved data (planned)" (ADR 0062).
- [ ] Re-probe Rhino 2.0 when it is released (classes, `for...of`, `async`); keep a TypeScript 6.x copy for the transpiler if the repository moves to TypeScript 7.
- [ ] Client-side script events (rendering, keys, HUD); v1 runs on the server only.
- [ ] Typed `require`: the typings return `any` for a required module; a module-aware check across a project's scripts would type it.
- [ ] A Biome rule forbidding `typescript` imports in the renderer, to guard the bundle.
- [ ] `app.asar` is about 24 MB of its 25 MB budget: trim or raise the budget with an ADR before Phase 7 adds weight.

### Exit criteria

Script-driven behaviour runs in-game; the ejected project builds with Gradle and matches runtime behaviour.

CI cannot play the game, so an automated proxy proves the content first: 22 script GameTests in `./gradlew build` (sandbox, time budget, each of the nine events, cancelling, `require`, `schedule`, `run_script`, reload); `fixtures/sample-script/` exports with zero problems and a pinned SHA-256, and a headless 26.3 Fabric server with the jar (runtime nested) logs `loaded 11 script(s); 0 error(s)` and every script's own log line; CI exports `fixtures/sample-mod` and `fixtures/sample-mob` as Java projects and builds each with `./gradlew build`; the parity GameTests pass four times (each sample's content jar with the runtime, and its ejected jar with no runtime); the `scripting-path` and `eject-path` e2e specs drive the Script Studio (completion, problems, the ES5 script in the jar) and the Java project export. The user then checks in-game on Windows (steps in `fixtures/sample-script/README.md`).

### Estimate

6–8 weeks.

### Depends on

Phases 4 and 5.

## Phase 7 — 1.0

### Scope

Open the platform and harden it for release: third-party plugins, a second Minecraft target, templates, a documentation site and auto-update. Design references: [Plugin System](DESIGN.md#7-plugin-system), [Targets and Exporters](DESIGN.md#9-targets-and-exporters), [Open Questions](DESIGN.md#18-open-questions).

### Deliverables

Briefs B150–B162 (the working plan was closed at 1.0; history in DEVLOG). B150–B160 shipped in v0.7.0; B161 and B162 are in 1.0.0.

- [x] Third-party plugin loading from `~/.msm/plugins/` in a sandboxed context with a capability manifest: B150 (spike), B154 (renderer on `msm-app://`, worker host, Settings "Plugins"; [ADR 0035](adr/0035-plugin-sandbox-and-capability-manifest.md)). The end-to-end check through the UI (`plugins-path`) is B161.
- [x] `@msm/plugin-api` 1.0 with `apiVersion` compatibility checks: B152 ([ADR 0036](adr/0036-plugin-api-1.0-and-compatibility-policy.md)); 1.1.0 and 1.2.0 followed with the add-ons; the tarball ships with each release (B160).
- [x] `tools/new-plugin` scaffold and a sample external plugin: B157 (`--external`, `fixtures/sample-plugin/`).
- [x] Second target package (26.4 or whatever is current) with migration hooks and an "upgrade project target" command: B151 (spike), B152, B153 (`mc-26.4` pinned to `26.4-snapshot-7`, migration), B159 (per-version runtime builds, CI matrix), B160 (Upgrade project target, target choice, status bar, per-target runtime jars, release workflow; [ADR 0037](adr/0037-second-target-mc-26.4-and-target-upgrade.md), [ADR 0038](adr/0038-per-version-runtime-builds.md)). The release re-pin is reserve B163.
- [x] Templates and wizards (custom ore, custom sword, custom mob): B156 (starter parameters, the multi-step New project dialog, the Custom sword starter; [ADR 0040](adr/0040-wizards-as-parameterised-starters.md)), on top of the library of earlier phases.
- [x] Documentation site (user guide under `docs/guide/`): B152, B158 (VitePress, `docs.yml`; [ADR 0039](adr/0039-documentation-site.md)). Live once the repository owner sets Pages to "GitHub Actions"; the plugins and targets pages are B161.
- [x] Auto-update: delivered in Phase 2 with `electron-updater` and the GitHub provider ([ADR 0018](adr/0018-auto-update.md)); every six hours and with What's new since 0.6.1 (B145).
- [x] Contribution guidelines published (the licence was settled as MIT on 2026-11-04): B158 (`CONTRIBUTING.md`, pull request template).
- [x] e2e `plugins-path` and `targets-path`, guide pages `plugins.md` and `targets.md`, README and CI updates (B161); a Windows CI job for the sample plugin build and plugin exporters in the Export menu (after B161).
- [x] Release 1.0.0 close: versions, ROADMAP and DESIGN close, HANDOFF (B162). The 1.0.0 release build waits for the user's go-ahead.

### Follow-ups after 1.0

- 26.4 release re-pin (was reserve B163; since ADR 0136 done with `tools/new-target --repin mc-26.4 --version 26.4`, the seven steps in ADR 0136 "Close (B827)" from B826's dry run): when `piston-meta` lists 26.4 as a release, re-run `sync-mcmeta --version 26.4` and `sync-mcdoc` at the then-current `generated` ref; set `mcVersion: '26.4'`, `channel: 'release'`, `mcmetaRef: '26.4'`, `minecraftDependency` `~26.4`, Fabric API's `+26.4` release build, GeckoLib facts once a 26.4 build is on Modrinth (the mob starter then reappears through `supports`), `engine-mod/versions/26.4.properties`, the removed-id test and the goldens; `defaultTargetId` then becomes 26.4 by itself.
- npm publishing of `@msm/plugin-api` (was B164): with an `NPM_TOKEN` secret from the user, `publish-release.yml` adds `npm publish --provenance --access public` of the tarball.
- External schema-form editors (was B165): a `formModels` contribution (field order, labels, hidden paths, previews) so a plugin can shape the generic form without React.
- Vendored target data gzipped in the asar (ADR 0079 D4): only if `app.asar` comes within 1 MB of its 32 MB budget.
- [x] Dimensions a beginner can enter (user idea, 2026-11-06): the "Dimension" Creator flow with a key item or a travel function ([ADR 0051](adr/0051-dimension-creator-flow.md), 2026-11-07). Open: a real custom portal block (new runtime code, GameTests and parity tests).
- [x] Plugin exporters in File > More Exports (2026-11-07; the palette and options were done before). Open: the 26.3 mcdoc re-pin to the 26.4 ref for one shared tree; a plugin marketplace (an idea).

### Phase 7 add-on — AI helper (v0.7.0)

Pulled ahead of the remaining Phase 7 work by the user on 2026-11-05 ("add that first"); it was a post-1.0 idea. Design: [Editors and UX](DESIGN.md#8-editors-and-ux) "AI helper", [ADR 0041](adr/0041-ai-helper.md) (accepted); briefs B170–B175 (the working plan was closed with the release; history in DEVLOG). Shipped in v0.7.0.

- [x] `@msm/ai`: protocol, tool catalogue, agent loop over a `ModelClient` seam, budgets, scripted client, SDK adapter (B170; SDK 1.1.0).
- [x] Main: `safeStorage` key store, `AppSettings.ai`, the AI service and `msm:v1:ai:*` IPC, View > AI Helper (B171).
- [x] Renderer: tool executor, the pending changeset, `session.checkProject`, `session.applyChangeset` as one undo step (B172).
- [x] UI: the "AI helper" dock tab, chat and build modes, plan and checkpoint decisions, changeset review with Apply, run limits, usage and cost, Settings "AI helper", "Explain this problem", "Ask about this element" (B173).
- [x] Tests: scripted build scenario exporting with zero problems, e2e `ai-path` (B174); lowering conflicts in `checkProject` and Creator stamps from `add_starter` (B192).
- [x] Guide page `ai-helper.md`, CHANGELOG, release 0.7.0 (B175).

### Phase 7 add-on — Armour, custom tool materials and the Creator (v0.7.0)

User request of 2026-11-05: beginners should see in real time what they make, with almost no coding, including whole gear sets, and still be able to adjust anything by hand. Design: [ADR 0042](adr/0042-armour-and-custom-tool-materials.md) (format), [ADR 0043](adr/0043-creator-guided-flows.md) (Creator), [ADR 0045](adr/0045-undoable-asset-writes.md) (undoable asset writes), all accepted; briefs B180–B185 and B193 (the working plan was closed with the release). Shipped in v0.7.0.

- [x] `msm:armor` component, custom `ToolMaterial` tiers and attack overrides in the definition format, the `minecraft:equipment` kind, validators, target facts (B180).
- [x] Runtime support with GameTests on 26.3 and 26.4 (B181); eject generator, `fixtures/sample-mod` helmet and custom-tier pickaxe, parity tests (B182).
- [x] Library: placeholder silhouettes and armour layers, flows Gear set, Simple block, Food, Scripted behaviour; `creator` on Custom ore and Custom mob; the `set` parameter (B183).
- [x] Creator dialog with a live preview (items, blocks, recipes, armour, stats, elements), Create as one undo step, Edit in Creator with the kept-edits rule (B184).
- [x] Scenario test, e2e `creator-path`, guide `creator.md`, armour in `blocks-and-items.md` (B185).
- [x] Update in the Creator restores replaced texture bytes with the same Undo; `addBundle` merges shared language files and tags (B193); "Edit in Creator" with nothing changed plans no change (B175).
- Follow-up: blocks that *require* a custom tier (`min_tier` as a tag); a stored generator version in `meta.creator` if generator fixes make old sets look edited.

### Phase 7 add-on — Gear, weapons and consumables (planned v0.8.0, shipped in v0.7.0)

The user's follow-up of 2026-11-05 ("armour was only an example; add others that fit"). Chosen by value for beginners against cost after checking MSM and the 26.3 game: [ADR 0044](adr/0044-gear-weapons-and-consumables.md) (accepted); briefs B186–B191. The main session folded the planned 0.8.0 into the combined 0.7.0 release.

- [x] Format: `msm:components` (vanilla component passthrough validated by the target's mcdoc), `msm:consumable` with effects, `msm:ranged_weapon` (bow, crossbow), `msm:shield`, `msm:death_protection`, tool types `spear` and `mace`, armour slots `horse` and `wolf`, action `apply_effect`, the `image` parameter type (B186).
- [x] Runtime: the passthrough decoder, `MsmBowItem`, `MsmCrossbowItem`, `MsmMaceItem`, spears, horse and wolf armour, GameTests (B187); eject, sample mod, parity (B188).
- [x] Flows: Weapon, Consumable, Totem, Enchantment, Painting, Music disc item; Gear set pieces spear, mace, bow, crossbow, shield, horse and wolf armour, and `trim_material` (B189); Creator previews and the image field (B190); tests and guide (B191); painting variant tags (B192); release with 0.7.0 (B175).
- Deferred to post-1.0 with reasons in ADR 0044 D8: trident-style throwables and custom projectiles, custom status effects, armour trim patterns, banner patterns, gliders.

### Add-on after 1.0 — Modpacks (planned v1.1.0)

User request of 2026-11-06: "modpack support, so everything you make can be organised", meaning both collections of projects and real modpacks. Design: [ADR 0046](adr/0046-modpacks.md) (accepted), DESIGN [Targets and Exporters](DESIGN.md#9-targets-and-exporters) "Modpacks".

- [x] `msm.modpack.json` model in `@msm/core` (`parseModpack`, `serialiseModpack`); `FabricFacts.apiModrinth` (plugin API 1.3.0) verified for 26.3 and the 26.4 snapshot; `createMrpack` in `@msm/exporters`; Modrinth lookups and extra-mod installs in `@msm/interop`.
- [x] Main: remembered modpacks in settings, the modpack service (create, add existing, forget, read, write, add project, member snapshots, Modrinth lookup), `testInMinecraft.runModpack` with the download cache.
- [x] Renderer: scratch-session member builds (`session.createScratch`, `loadSnapshot`, `buildContentJar`), the Modpacks dialog (File → Modpacks…, palette), Export modpack (.mrpack)…, Test modpack in Minecraft.
- [x] e2e `modpacks-path` (palette, New modpack… in its own folder through `MSM_E2E_MODPACK_DIR`, Add open project written as `../project`, rename, a build through the member snapshot).
- [ ] The user imports an exported `.mrpack` into Prism and the Modrinth app (verify `hashes.sha1` and `fileSize` there) and tests a modpack in game.
- [x] **Update mods** re-pins every Modrinth mod for the modpack's Minecraft version (after a version change or for newer releases).
- Follow-ups: CurseForge export; server packs.

### Add-on after 1.0 — Custom status effects and throwables (prepared as v1.4.0, shipped in 1.5.1)

User request of 2026-11-13 ("add custom status effects and throwables"), taking up two items deferred by [ADR 0044](adr/0044-gear-weapons-and-consumables.md) D8. Design: [ADR 0055](adr/0055-custom-status-effects.md) (status effects) and [ADR 0056](adr/0056-throwables.md) (throwables), both accepted (2026-11-13); the working plan is deleted (history in the DEVLOG). Defaults the user may veto: the thrown item is drawn as its item picture; `return` is a boomerang without a return flight; no brewing; the names `msm:effect`, `msm:throwable`, `msm_runtime:thrown_item`; release as 1.4.0.

- [x] B200 Format: `Effect` definition and element, `Throwable` component, actions `damage` and `heal`, schema refs, corpus.
- [x] B201 Script API: `hasEffect`, `effectLevel`, `removeEffect`, `ActionEvent.other`.
- [x] B202 Plugin API 1.6.0 (`JavaProjectInput.effects`) and target notes.
- [x] B203 Runtime: `MsmMobEffect`, `MsmThrowableItem`, `MsmThrownItem`, renderer, actions, GameTests on 26.3 and 26.4.
- [x] B204 Plugin `blocks-items`: effect kind, lowering, validators, templates.
- [x] B205 App Studios: Effect Studio, Throwable section, Hurt and Heal actions.
- [x] B206 Exporters: effect routing in `java-project`, content jar check.
- [x] B207 Java eject (26.3 generator): `ModEffects`, effect classes, `ThrownItemEntity`, client entrypoint rule.
- [x] B208 Library: Status effect and Throwable flows, patterns, examples.
- [x] B209 AI helper: system prompt paragraph and "poison dart" scenario.
- [x] B210 Samples and parity: sample mod and script additions, parity GameTests, goldens.
- [x] B211 Creator group "Magic", previews, e2e and guide.
- [ ] The user checks in game: effect icon and tinted particles, the thrown item in flight, the hold-to-throw animation, a dispenser, picking a dropped knife up, the Creator results.
- Follow-ups kept in Post-1.0 Ideas: 3D thrown models, return flight, custom arrows, instant effects, brewing.

### Add-on after 1.0 — Runtime fixes and sounds

Takes up suspects S1, S4, S5, S6, S7 (and S10 in passing) and backlog item B1 of [`COVERAGE-AUDIT.md`](COVERAGE-AUDIT.md). Design: [ADR 0057](adr/0057-project-sound-events-and-mob-sounds.md) (project sound events and mob sounds), [ADR 0058](adr/0058-event-actors-entity-commands-and-cancel-resync.md) (event actors, entity-scoped commands, cancel resync) and [ADR 0059](adr/0059-block-shapes-and-see-through-blocks.md) (block shapes), all accepted (2026-11-14); the working plan is deleted (history in the DEVLOG). Part A (B212–B223) and Part B (B224–B228, block shapes) landed together. Defaults that need the user's veto: bare sound strings in vanilla data stay an error in the app; entity and thrown-item events keep their function source; fixed shapes and see-through only (no rotation, stairs, real slabs, doors, fences or crops); no Creator questions for sounds or shapes yet.

- [x] B212 Format A: entity `sounds`, doc comments on the five sound fields, corpus.
- [x] B213 Script API contract: `at` on the `World` calls, `Entity.runCommand` and `Entity.runFunction`, corrected doc strings.
- [x] B214 Plugin API 1.7.0 (`JavaProjectInput.soundEvents`) and target notes.
- [x] B215 Runtime: sound registration, mob sounds, step entity.
- [x] B216 Runtime: script commands and cancel resync.
- [x] B217 App: kind-aware sound ids and sound pickers.
- [x] B218 Exporters: collect sound event keys for `java-project`.
- [x] B219 Plugin `entities`: `sounds` through lowering, template.
- [x] B220 Java eject (26.3 generator): `ModSounds`, mob sounds, step and source rules.
- [x] B221 AI helper and library texts.
- [x] B222 Samples and parity, including `SampleScriptParityTest`.
- [x] B223 e2e, guide and changelog.
- [x] B224 Format B and plugin `blocks-items`: `msm:shape`, presets, validators, templates.
- [x] B225 Runtime shapes.
- [x] B226 App Block Studio: Shape section.
- [x] B227 Java eject shapes.
- [x] B228 Shapes: sample, parity, e2e, guide.
- [ ] The user checks in game: project sounds (Play sound action, drink, armour equip, thrown item, script), mob sounds, a mob bounced by a jump pad, cancelled placements showing no ghost block, cut-out and translucent textures on a see-through block on 26.3 and 26.4, outline and collision of a half block and a plant.

### Add-on after 1.0 — Adding to vanilla content, triggers and saved data

Takes up backlog items B3, B4 and B6 of [`COVERAGE-AUDIT.md`](COVERAGE-AUDIT.md) and the data half of B9 (trades). Design: [ADR 0060](adr/0060-adding-to-vanilla-content.md) (adding to vanilla content), [ADR 0061](adr/0061-more-triggers.md) (more triggers) and [ADR 0062](adr/0062-persistent-script-data.md) (persistent script data), all accepted 2026-11-14; the working plan is deleted and its history is in the DEVLOG. Parts B and C may ship one release after Part A. Defaults that need the user's veto: additions never override a world data pack; a new villager trade is a candidate, not a guarantee; Custom ore generates by default; 5-tick minimum trigger interval and 2,000 firings per server tick; script data limits of 16 KiB per entity and 1 MiB per world; the names `msm:biome_addition` and `msm:loot_addition`, "World addition" and "Extra drops".

- [x] B229 Plugin API 1.8.0 and target facts (trade folders, compost providers).
- [x] B230 Plugin `datapack`: trade kinds, tag registry, templates.
- [x] B231 Creator flow "Villager trade" (group `worlds`), example, sample data pack trade.
- [x] B232 Format: addition definitions, `BlockItem.components`, `fuel` and `compost`, ten trigger components, corpus.
- [x] B233 Script API contract: `DataStore`.
- [x] B234 Runtime: biome and loot additions, block item components.
- [x] B235 Runtime: triggers and the tick limiter.
- [x] B144 Runtime: persistent script data.
- [x] B236 Plugin `blocks-items`: addition kinds, `fuel` and `compost` lowering, validators, templates.
- [x] B237 Exporters: `java-project` routing for the addition folders.
- [x] B238 Java eject (26.3 generator): `ModWorldgen`, `ModLoot`, trigger overrides.
- [x] B239 App Studios: World addition, Extra drops, Triggers, Fuel and compost.
- [x] B240 Library and AI helper: ore generation, "Extra drop" flow, examples, prompt.
- [x] B241 Samples and parity, including the two-run script data check.
- [x] B242 e2e, guide and changelog.
- [ ] B243 (reserve, not started) real-generation check on the headless server: generate real chunks on a dedicated server and count the ore, instead of the GameTests' direct feature placement.
- [ ] The user checks in game: ore in a new world only, the extra drop, furnace and composter, the villager trade, each trigger in play, script data across quit, death and portal.
- Deferred and kept in the audit backlog: flammability, strip and oxidise pairs, values on vanilla items, removing vanilla features, new professions, custom compost chances, `on_crafted`, no-code conditions on stored data.
- Follow-ups: implicit tag ids in the schema validator (then the ore targets use the replaceable tags instead of `block_match` on stone and deepslate); `on_attack` against a player runs `run_function` as the victim (decide whether the attacking mob should be the actor); effect and thrown-item events could use the holder or thrower as the actor; the real chunk-generation check (B243, reserve).

### Add-on after 1.0 — Potions, data kinds and Script API 1.1

Takes up backlog items B10, B11 and B5 of [`COVERAGE-AUDIT.md`](COVERAGE-AUDIT.md). Design: [ADR 0063](adr/0063-potions-and-brewing.md) (potions and brewing), [ADR 0064](adr/0064-data-kinds-sweep.md) (data kinds sweep) and [ADR 0065](adr/0065-script-api-1-1.md) (Script API 1.1), all accepted 2026-11-14 with their findings; the working plan is deleted and its history is in the DEVLOG. [ADR 0066](adr/0066-vanilla-pack-safety.md) (vanilla pack safety, Proposed) grew out of finding P8 and is in progress. Defaults that need the user's veto: the kind name `msm:potion`, the `long_` and `strong_` ids, default reagents, the flow names "Potion", "Mob skin" and "Goat horn", the 5-tick `player.tick` minimum, 32 boss bars per namespace and the 128-block raycast limit.

- [x] B244 Format: potion definition and element, corpus.
- [x] B245 Plugin API 1.9.0 and target facts (potion, data folders).
- [x] B246 Script API contract and plugin `scripting`.
- [x] B247 Runtime: potions.
- [x] B248 Runtime: Script API 1.1.
- [x] B249 Plugin `blocks-items`: potion kind.
- [x] B250 Plugins `datapack` and `resourcepack`: kinds sweep.
- [x] B251 Exporters: `java-project` potion routing, `potion-needs-jar`.
- [x] B252 Java eject (26.3 generator): `ModPotions`.
- [x] B253 App: Potion Studio and potion ids.
- [x] B254 Library: flows and examples.
- [x] B255 Samples, parity and CI.
- [x] B256 AI helper texts.
- [x] B257 e2e, guide and changelog.
- [ ] The user checks in game: potion names, colours and creative tab entries; brewing in a real stand; splash, lingering and tipped arrow; the wolf skin in its biome and as a baby; the goat horn sound; titles, action bar and boss bar; XP, hunger and game mode changing without a relog; a killing blow firing `entity.damaged` once.
- Deferred (ADR 0063 D12, ADR 0064 D4, ADR 0065 D11): brewing items that are not potions, brewing stand fuel, a Recipe Studio brewing layout, `custom_effects` potions for vanilla packs; `sulfur_cube_archetype`, test environments and instances, the 26.4-only `block_sound_set`; `block.place`, changing the damage amount, `msm.commands.register`, a custom creative tab, dropped items and projectiles in `entitiesNear`, client-side scripting.
- Follow-ups: re-sync the vendored mcdoc and add `wolf_sound_variant` and `trial_spawner` back (ADR 0064 finding); a test for boss bar removal on server stop; move the vanilla pack safety rule into `@msm/exporters` with CI covering mod projects (done in 381cddf; ADR 0066 accepted 2026-11-14).

### Add-on after 1.0 — Block types, crops, saplings and trees

Takes up backlog items B2 and B12 of [`COVERAGE-AUDIT.md`](COVERAGE-AUDIT.md) (and closes limitation L5). Design: [ADR 0067](adr/0067-block-types-and-states.md) (block types and states), [ADR 0068](adr/0068-crops-saplings-trees-and-leaves.md) (crops, saplings, trees and leaves) and [ADR 0069](adr/0069-block-family-flows.md) (block family flows), all accepted 2026-11-14 with their findings; [ADR 0066](adr/0066-vanilla-pack-safety.md) (vanilla pack safety) accepted the same day. The working plan is deleted and its history is in the DEVLOG. Defaults that need the user's veto: the `type` field design, the stairs base `minecraft:stone`, the flow names "Wood set", "Stone set", "Crop" and "Tree", the Wood set's default members, untinted leaves by default, "Villagers plant it" on by default.

- [x] B258 Format: 17 block types, per-type fields, `item.id`, `msm:flammable`, `msm:strippable`, editor textures and models, crop and leaves loot presets.
- [x] B259 Plugin API 1.10.0 (`BlockFacts`) and target block facts.
- [x] B260 Runtime: block behaviour driver extracted from `MsmBlock`.
- [x] B261 Runtime: Codecs for types, `item.id` and the two components.
- [x] B262 Lowering: building block types.
- [x] B263 Runtime: slab, stairs, wall, fence, fence gate, pane; rotation types; flammability and stripping.
- [x] B264 Lowering: plants and the crop and leaves loot presets.
- [x] B265 Validators: 18 block type codes.
- [x] B266 Templates: 17 block type templates.
- [x] B267 Runtime: doors, trapdoors, buttons, pressure plates and weighted plates.
- [x] B268 App: Block Studio Type picker, Textures and Models sections.
- [x] B269 Exporters and registry views: `blockItemId`.
- [x] B270 Worldgen: "Tree for a sapling" and the Tree Studio.
- [x] B271 Runtime: crops, saplings, leaves and the client leaf tint.
- [x] B272 App: plant sections, 3D preview of generated models, Creator set row.
- [x] B273 Library: Wood set and Stone set flows (B273a: generated model ids in the registry view).
- [x] B274 Java eject: building and redstone types.
- [x] B275 Library: Crop and Tree flows, six examples.
- [x] B276 Java eject: crops, saplings and leaves.
- [x] B277 e2e: families path.
- [x] B278 Sample mod, 15 parity tests and CI.
- [x] B279 AI helper prompt, summaries and placeholder patterns.
- [x] B280 Guide page "Block types and plants", changelog, status lines.
- [x] B281 Close: ADRs, DESIGN, coverage audit, HANDOFF.
- [ ] The user checks in game (`fixtures/sample-mod/README.md`, "Block types and plants"): each maple member and its placement, stripping, doors and trapdoors by hand and by redstone, buttons and plates, fences, walls and gates connecting, slabs stacking, stairs shapes; the ruby berries growing, bone meal, harvest and replant by a villager; the maple sapling growing its tree; leaf decay and the leaf tint; a Creator Wood set, Stone set, Crop and Tree in a new world.
- Deferred (ADR 0067 D11, ADR 0068 D9): signs and hanging signs, boats and chest boats, own door, trapdoor, button and plate sounds, copper weathering and waxing, stems with attached fruit, berry bushes, double plants, cocoa and nether wart, flower pots, ladders, torches, lanterns, chains, waterlogging for plain and facing blocks, new trunk and foliage placer shapes, tint rules beyond the vanilla four and a constant.
- Follow-ups: the dock preview (`PreviewPanel.modelFieldSubject`) ignores typed blocks; no general "Item id" field outside crops; separate block and item names for crops; a field to turn off the leaves item tint and a `textures.item`; the AI helper's `create_texture` has no accent colour; replace the deprecated `makeMockServerPlayerInLevel` in the GameTests; the 26.4 flammability reflection (access widener if it breaks).

### Add-on after 1.0 — Mob expansion

Takes up backlog item B7 of [`COVERAGE-AUDIT.md`](COVERAGE-AUDIT.md) (and closes limitations L7, L8 and L9 for mobs). Design: [ADR 0070](adr/0070-mob-bodies-movement-and-ranged-attacks.md) (mob bases, movement modes, ranged attacks), [ADR 0071](adr/0071-tameable-breedable-rideable-mobs-variants-and-boss-bars.md) (taming, breeding, riding, variants, boss bars), [ADR 0072](adr/0072-vanilla-model-renderer.md) (the runtime's own renderer: GeckoLib optional, mobs on 26.4) and [ADR 0073](adr/0073-mob-flows-templates-and-presets.md) (flows, templates, preset models), all accepted 2026-11-14 with their findings (ADR 0070 keeps the fact table and the limits M1–M17). The working plan is deleted and its history is in the DEVLOG. Defaults that need the user's veto: the field name `base` and absent meaning `mob`, the component names, the skeleton-like ranged defaults, a wolf's taming chance and follow distances, babies at half size growing up in 20 minutes, a saddle needed by default, purple progress boss bars, `renderer: auto`, the flow names, a Boss only from its spawn egg, the preset shapes.

- [x] B282 Format: bases, movement modes, ranged attacks, taming, breeding, riding, variants, boss bars, renderer, four goals, two spawn rules (68 corpus cases).
- [x] B283 Plugin API 1.11.0 (`EntityFacts`: projectile items, saddle tag) on both targets.
- [x] B284 Runtime: `MobDriver`, feature modules and three mob bodies.
- [x] B285 Geo reader, baker and the cross-language vertex golden.
- [x] B286 Runtime: Codecs, bases, renderer rule, tempt, panic and leap goals, animal and water spawn rules.
- [x] B287 Entities plugin: saddle tag lowering and 13 mob validator codes.
- [x] B288 Exporters: GeckoLib nested only for mobs that need it; mobs export for 26.4.
- [x] B289 Library: preset models (quadruped, bird, fish, flyer, biped, cube creature) with state animations and skins.
- [x] B290 Runtime: fly, swim and amphibious movement.
- [x] B291 Runtime: ranged attacks.
- [x] B292 Runtime: taming and breeding.
- [x] B293 Runtime: riding.
- [x] B294 Runtime: variants and boss bars.
- [x] B295 Runtime client: the built-in vanilla renderer.
- [x] B296 Runtime: GeckoLib states, variants, saddle bone and baby scale.
- [x] B297 App: Entity Studio Kind of mob and sections, renderer picker, preview variant and baby.
- [x] B298 Entities plugin: seven mob templates.
- [x] B299 Library: Pet, Farm animal, Mount, Flying mob, Water mob and Boss flows, Custom mob archer and variants, six examples.
- [x] B300 Java eject part 1: bases, movement, ranged attacks, goals, variants, boss bars.
- [x] B301 Java eject part 2: taming, breeding, riding, GeckoLib states.
- [x] B302 Sample creatures fixture and goldens for both targets.
- [x] B303 e2e: mobs path.
- [x] B304 AI helper prompt and summaries.
- [x] B305 Sample READMEs and in-game checklists.
- [x] B306 Sample creatures parity tests (12) and CI on every version.
- [x] B307 Guide page "Mob behaviours", changelog, status lines.
- [x] B308 Close: ADRs, DESIGN, coverage audit, HANDOFF.
- [x] Tame-before-breed fix (vanilla wolf and cat rule; 5 GameTests).
- [ ] The user checks in game (`fixtures/sample-creatures/README.md` on 26.3 and 26.4, `fixtures/sample-mob/README.md` notes on 26.4 and the two renderers): taming, sitting and following; breeding and babies; riding, steering, jumping and flying mounts; saddles; the glider and archer shooting; fish swimming and drying out; variants; the boss bar; drawing, animations and wing and leg signs in both renderers; a Creator mob of each flow.
- Deferred (ADR 0070 D9, ADR 0071 D10): brain-driven mobs (allay, axolotl, frog, camel, sniffer, warden, piglin behaviours), phantom, ghast, vex and bat flight, held weapons and the crossbow pose, fish buckets, mount inventories and armour, item-on-a-stick steering, breeding between types, variants that change the model, boss phases and own boss music.
- Follow-ups: one GeckoLib-free `MobStates` helper shared by both renderers; head look in the built-in renderer; `NoAI` boss bar forwarding; `/ride` firing `on_mount` (an `addPassenger` hook); mount fall damage reduction; a `canMate` override in the bodies; a registrar load-time error for unknown projectiles; a cap on ridden `speed`; the preview's baby toggle re-fitting the camera; Creator previews passing variant and baby; flows offering project items; the Fabric jar name per target; an `MSM_E2E_*` stub-jar hook; `fixtures/geo-parity` as a Gradle test input; the unused `hasGeckolib` gate and `steps.facts.outputs.geckolib` in `ci.yml`.

### Add-on after 1.0 — Containers and machines

Takes up backlog item B8 of [`COVERAGE-AUDIT.md`](COVERAGE-AUDIT.md) (rows "Block entities", "Menus and screens" and custom recipe types). Design: [ADR 0074](adr/0074-containers-and-block-entities.md) (`msm:container`, block entities, vanilla menus, hoppers, comparators, keep contents), [ADR 0075](adr/0075-machines-and-machine-recipes.md) (`msm:machine`, one recipe type per machine, power, experience) and [ADR 0076](adr/0076-container-and-machine-flows-studio-and-script-api.md) (Inventory section, Creator flows, templates, examples, Script API 1.2, AI helper, tests), all accepted 2026-11-14 with their findings (ADR 0074 keeps the fact table F1–F22 and the limits C1–C18). The working plan is deleted and its history is in the DEVLOG. Defaults that need the user's veto: components rather than a block type, a 3-row chest by default, hoppers and comparators on, barrel sounds, keep contents only with 27 slots, block entity and recipe type ids equal to the block id, the holder's put-in and take-out rule, `power: fuel`, speed 1, 200 ticks, light 13, the furnace's hopper faces, experience paid on taking, recipe file names from the result, the section name "Inventory", the flow names "Storage crate" and "Machine", the eight template names, `World.getContainer`.

- [x] B309 GameTest and parity stubs.
- [x] B310 Format: `msm:container`, `msm:machine`, element `recipes`, state texture and model slots, `::msm::recipe::MachineRecipe` (corpus `container-`, `machine-`, `machine-recipe/`).
- [x] B311 Plugin API 1.12.0 (`BlockFacts.containerSounds`, `BlockFacts.machineRecipeTypes`) on both targets.
- [x] B312 Runtime: subclassable `MsmBlock`, `open` and `lit` properties, block entity hook.
- [x] B313 Exporters: machine recipes and keep-contents loot left out of vanilla packs; F22 confirmed on both targets.
- [x] B314 Runtime: containers (19 GameTests; Fabric item transfer verified).
- [x] B315 Blocks-items plugin: lowering, blockstates with `open` and `lit`, machine recipes, keep-contents loot, 11 validator codes.
- [x] B316 Runtime: machines and per-machine recipe types (27 GameTests, one manual-only).
- [x] B317 Runtime: Script API 1.2 (`World.getContainer`, `Container`), with the machine case (B317b).
- [x] B318 App: Block Studio Inventory section, state texture and model slots.
- [x] B319 Blocks-items templates (eight) and the warning `machine-recipes-without-machine`.
- [x] B320 Library: Storage crate and Machine flows, three examples.
- [x] B321 Java eject: containers, machines, recipe types.
- [x] B322 AI helper knowledge.
- [x] B323 Sample machines fixture and goldens for both targets.
- [x] B324 e2e: machines path.
- [x] B325 Sample machines parity tests (19) and CI on every version.
- [x] B326 Sample machines README and in-game checklist.
- [x] B327 Guide page "Containers and machines", changelog, status lines.
- [x] B328 Close: ADRs, DESIGN, coverage audit, HANDOFF.
- [ ] The user checks in game (`fixtures/sample-machines/README.md` on 26.3 and 26.4): each screen's title and layout, the open and lit pictures, sounds, the holder, keep contents in creative, the loot crate, each machine working with fuel, smelting and redstone, shift-click and fuel placement (limit C10), the recipe book button (C11), experience on taking, `/reload` with a machine working, a modpack with client and server jars; a Creator Storage crate and Machine.
- Deferred (ADR 0074 D10, ADR 0075 D12): screens and GUI textures of our own, drawn held items and lid animations (backlog B15), double chests, per-player storage, containers on family types, several inputs or outputs, byproducts, fluids, energy, machine recipes in the recipe book or recipe viewers, custom fuel rules, times above 32767 ticks.
- Follow-ups: the `machine-recipe` corpus listed as a test input in `engine-mod/build.gradle.kts`; `library.test.ts`'s `mcfunctionIds` copy knowing project structures (then the loot crate example can use a function); one runtime version in the Script API 1.1 and 1.2 docs (done: every unreleased member says "Since runtime 1.5.1"); the `Failed to write NBT String ... 70000 bytes` message when the GameTest server saves the player at shutdown (a script data test's oversized string); `app.asar` at 31.5 of 32 MB: done (ADR 0079, B329; 26.7 MB after compacting the vendored JSON).

### Add-on after 1.0 — Custom portal blocks

Takes up backlog item B13 of [`COVERAGE-AUDIT.md`](COVERAGE-AUDIT.md) (the portal half of the row "Dimension, dimension type"; dimension type editing stays out, ADR 0077 D10). Design: [ADR 0077](adr/0077-custom-portal-blocks.md) (the `portal` block type, the frame rule, lighting by an igniter or the `light_portal` action, the portal block, our own level index instead of POI types, travel, versions, lowering, validators, eject) and [ADR 0078](adr/0078-portal-flows-studio-and-tests.md) (Portal section, Portal flow and the Dimension flow's portal answer, templates, example, AI helper, tests, guide), both accepted 2026-11-14 with their findings (ADR 0077 keeps the fact table F1–F20 and the limits P1–P18). [ADR 0079](adr/0079-compact-vendored-target-data-in-the-asar.md) (compact vendored target data) ran in this batch as the reserve brief B329. The working plan is deleted and its history is in the DEVLOG. Defaults that need the user's veto: a block type rather than a component or kind, one element holding frame, igniter and destination, flint and steel with its use rule, `minecraft:overworld` as the way back, the scale from the dimension types unless set, linked exit portals with the Nether's search radius rule, vanilla's delay and cooldown, the overlay on, the vanilla portal looks and sounds, light 11, unbreakable, no item and no loot, the flint and steel sound when an item lights a frame (none for the action), corners not needed, the names `light_portal` and `on_travel`, the `#minecraft:portals` entry, our own index, the section name "Portal", the flow name "Portal" and its defaults, the Dimension flow's third answer, the three template names, the example, a new fixture.

- [x] B330 GameTest and parity stubs; dimension probe (F20: no level from a GameTest data pack dimension).
- [x] B331 Format: block type `portal`, `light_portal` action, texture slot `portal` (corpus `portal-`).
- [x] B332 Plugin API 1.13.0 (`BlockFacts.portal`) on both targets.
- [x] B333 Runtime: frame detector, level index (`msm_runtime:portals`), exit builder (12 GameTests, 7 JUnit).
- [x] B334 Runtime: portal block type, Codecs, lighting and looks (16 GameTests).
- [x] B335 Blocks-items plugin: lowering, ten validator codes, three templates, vanilla pack test (F17 resolved).
- [x] B336 Runtime: travel and linking (9 GameTests).
- [x] B336b Runtime: surface arrival never lands on lava (2 GameTests).
- [x] B337 App: Block Studio Portal section and "Light a portal".
- [x] B338 Library: Portal flow, the Dimension flow's portal answer, the Two-way sky portal example, two patterns.
- [x] B329 Reserve: vendored target data compacted in the asar (ADR 0079; 31.7 to 26.7 MB).
- [x] B339 Java eject: portals.
- [x] B340 AI helper knowledge.
- [x] B341 Sample portals fixture, goldens for both targets and README.
- [x] B342 e2e: portals path.
- [x] B343 Sample portals parity tests (13) and CI on every version.
- [x] B344 Guide page "Portals", changelog, status lines.
- [x] B345 Close: ADRs, DESIGN, coverage audit, HANDOFF.
- [ ] The user checks in game (`fixtures/sample-portals/README.md` on 26.3 and 26.4): lighting each portal, the overlay and wobble (none on `drift_portal`), the entry whoosh, the ambient sound and particles (the dust colour), the trip into `sky_realm` and the built exit, the trip back to the same portal, 8:1 in the Nether, surface arrival, the `on_travel` line, a ridden mount and thrown items through a portal, a modpack with client and server jars, the limits P2, P3 and P6; a Creator Portal and a Dimension flow with the portal answer.
- Deferred (ADR 0077 D10): floor portals, an overlay or entry sound of our own (backlog B15), particle colours other than dust (B14), lighting by fire from other sources, POI types, editing dimension types, chains of more than two dimensions, a script method for portals, mob spawning from portals.
- Follow-ups: an `on_travel` line on `ember_portal` so parity can check the event on the Nether trip; trips into a project dimension are checked only on dedicated servers (limit P8); surface arrival stands on water and never on lava (other fluids of other mods are not considered); a general third-party notices file (ADR 0079 findings).

### Add-on after 1.0 — Custom particles

Takes up backlog item B14 of [`COVERAGE-AUDIT.md`](COVERAGE-AUDIT.md) (rows "Particle definitions (`particles/*.json`)" and "Particle types", limits L3, L13 and L16). Design: [ADR 0080](adr/0080-custom-particle-types.md) (the kind `msm:particle` as option-less types, pictures, registration, the client particle and provider, options objects, `motion` and `force`, `msm:ambient_particles`, versions, plugin API 1.14.0, lowering, validators, vanilla pack safety, eject) and [ADR 0081](adr/0081-particle-studio-flows-and-tests.md) (Particle Studio, editing where particles are used, the Particle flow, templates, examples, tests including the headless client route, guide and AI helper), both accepted 2026-11-14 with their findings (ADR 0080 keeps the fact table F1–F23 and the limits K1–K16). The working plan is deleted and its history is in the DEVLOG. Defaults that need the user's veto: a new kind with option-less types and behaviour fixed per type; the field names and defaults (`lifetime` 20, `size` 0.2, `friction` 0.98, `gravity` 0, collision on, `animation` `age`, `frame_ticks` 2, `translucent` derived, `always_show` off); frames as separate PNGs; the `minecraft:particle` resource pack kind; registration before effects; options objects decoded at first use and checked at server start; the names `motion` and `force` and the `count` cap of 1000; the component name `msm:ambient_particles`, its defaults and `states`; project descriptions and pictures kept in vanilla resource packs; the Studio name "Particle Studio", its groups and labels; frame files `<id>_<n>.png` and 8 by 8 new pictures; the "Kind" choices of "Spawn particle"; the flow name "Particle", its card and defaults (Spark, `#ffd060`, Medium, 20 ticks, Floats up, glowing, fading, shown around a new block); the template names; the examples; a new fixture; client GameTest screenshots kept but not compared.

- [x] B346 GameTest and parity stubs; vanilla server probe (an unknown particle in a dimension type, timeline, biome or enchantment fails the whole pack).
- [x] B347 Format: `msm:particle`, `spawn_particle` options objects, `motion`, `force`, `msm:ambient_particles` (corpus `particle-`, `action-particle-`, `ambient-particles-`).
- [x] B348 Plugin API 1.14.0 (`TargetFacts.particles`) on both targets.
- [x] B349 Runtime: client particle, `ParticleLook` and the particle look golden (15 JUnit).
- [x] B350 Runtime: kind, Codecs, registration, client providers, `/particle` (11 GameTests).
- [x] B351 Plugins: kind, lowering, six validator codes, four templates, the `minecraft:particle` resource pack kind and its template, vanilla pack safety (`dimension_type` and `timeline` fatal).
- [x] B352 Runtime: options objects, `motion`, `force`, Script API 1.3, `msm:ambient_particles` (18 GameTests).
- [x] B353 App: Particle Studio, Ambient particles section, "Spawn particle" kinds.
- [x] B354 Library: Particle flow, three examples, four patterns.
- [x] B355 Java eject: particles.
- [x] B356 Client GameTest route: headless client through Mesa EGL, `MsmParticleClientGameTest` on both versions.
- [x] B357 e2e: particles path (and the save fix for held-back editor typing found through the portals-path flake).
- [x] B358 Sample particles fixture, goldens for both targets and README.
- [x] B359 Sample particles parity tests (12) and CI, client GameTests in CI.
- [x] B360 Guide page "Particles", changelog, status lines, AI helper.
- [x] B361 Close: ADRs, DESIGN, coverage audit, HANDOFF.
- [ ] The user checks in game (`fixtures/sample-particles/README.md` on 26.3 and 26.4): each particle's look, animation, colour and fade, glow in the dark, collision; the spark lamp's and ember vent's ambient particles; the spark wand burst and the dust wand ring; the petal charm and `force` from far away; the glimmer effect's bubbles; Particles: Minimal; a resource pack retexturing flame; a Creator Particle exported and loaded.
- Deferred (ADR 0080 D12): particle types with options of our own (per-spawn colour or size on a project type), trails, ribbons, 3D or item-shaped particles, particles attached to entities, client-side held-item or throwable trails (backlog B15), client-side particles from scripts, sounds or events fired by particles, light cast by particles, editing vanilla particle behaviour, particles in vanilla packs.
- Follow-ups: an app validator for `{Name, Properties}` block states and the full options check against `::java::util::particle::Particle`; Problems checking spawn particle options in mob events; the eject's effect `particle` and leaves `falling_particle` reusing `readParticleSpec`; B352's doc-comment wording for `spread`, `speed`, `motion` and the ambient fields in the `.mcdoc` files (with `build-msm-mcdoc`); exports and Test in Minecraft flushing held-back editor typing; a shared test helper for the sample goldens.

### Add-on after 1.0 — Rules, Very easy mode and one-click Play (1.5.1)

User request of 2026-11-14: "Make an easy to use, very easy to use mode ... anyone can build anything. Also make it easy to test, make an easier option to test whatever you build in game", clarified the same day as "something where coding isn't necessary". Design: [ADR 0082](adr/0082-rules-no-code-behaviour.md) (Rules: sentence cards, the kind `msm:rules`, compilation at lowering time through project expanders, the catalogue, Script API 1.4, plugin API 1.15.0), [ADR 0083](adr/0083-very-easy-mode.md) (a third mode with Home, My things and Things to fix) and [ADR 0084](adr/0084-one-click-play-and-reload.md) (Play, the test world, runtime dev mode, Reload, Restart), all accepted 2026-11-14 with their findings (ADR 0082 keeps the batch's fact table F1–F24 and limits R1–R22). Shipped in the 1.5.1 draft, together with Try it slice 1 ([ADR 0085](adr/0085-try-it-in-app-test-area.md), B385–B391 and B393–B395; its later slices and close are in "Try it, the in-app test area" below).

- [x] B362 Scaffold `@msm/plugin-rules`, lockfile, GameTest and parity stubs.
- [x] B363 Format: `rules.mcdoc` (43 triggers, 36 steps, 16 conditions, 9 values; 362 types).
- [x] B364 Plugin API 1.15.0: `projectExpanders` and `TargetFacts.dev` on both targets.
- [x] B365 Rules catalogue and compiler (116 goldens).
- [x] B366 Interop: dev session files, `options.txt`, change sorting, setup function.
- [x] B367 Core: project expanders (`expandProject`, origins, three `core.expansion-*` codes).
- [x] B368 Rules plugin: kind, expander, lowering, validator, six templates.
- [x] B369 Runtime dev mode, server side (5 GameTests, 6 JUnit).
- [x] B370 Script API 1.4: weather, day time, `explode`, `dropItem`, `breakBlock`, `Entity.remove` (6 GameTests).
- [x] B371 App session: the expanded project in every path; `rules.needs-jar`, `rules.not-in-eject`.
- [x] B372 Rule book Studio and ThingPicker.
- [x] B373 Main: Play and Reload service, IPC and bridge.
- [x] B374 Runtime client dev hooks and the client GameTest `MsmDevClientGameTest` (13 JUnit).
- [x] B375 Rules in the Block, Item, Mob and Effect Studios; "From rules" and "Turn into rules".
- [x] B376 Play controls, Restart needed dialog, Prism setup panel.
- [x] B377 Library: two rule examples; the library test expands every project.
- [x] B378 Very easy mode: Home, My things, Things to fix, name-only New, Share my mod.
- [x] B379 e2e `rules-path`, `very-easy-path`, `play-path` (stub launcher), `modes-path` with three modes; the Reload `pack.mcmeta` fix.
- [x] B380 Sample rules fixture, goldens for both targets and README.
- [x] B381 Sample rules parity tests (8) and CI on both versions, dev mode off on a dedicated server.
- [x] B382 AI helper: the Rules paragraph and the catalogue pin.
- [x] B383 Guide pages "Rules", "Very easy mode", "Playing and testing", changelog, status lines.
- [x] B384 Close: ADRs, DESIGN, HANDOFF, status lines; plan retired.
- [ ] The user checks on Windows (`fixtures/sample-rules/README.md` on 26.3 and 26.4): Play from MSM with Prism Launcher (first launch, the test world, the chests and hotbar), Reload of a data change, a script rule and an event change, the chat lines, Restart needed and Restart (the jar unlock), New test world, the resource reload on screen; the sample rules (chime block, lucky block with sneaking, rally horn, Sentinel, stone rubies, welcome, no rain in the day); a Very easy first run from a fresh install; limits R7 and F19–F21.
- Deferred (ADR 0082 R10, ADR 0084): triggers for crafting, picking up, eating, sleeping, advancements (keys and the HUD arrived with ADRs 0088 and 0089, 2026-11-15); Play through MultiMC, the official launcher or CurseForge; dev mode on servers; Reload of new things (the registry freeze).
- Follow-ups: "Copy as my own script" (ADR 0082 D7 d); the AI's `kind_schema` for `msm:rules` (`MAX_LIST` 40 against 43 triggers) and its `validateElementData` on expanded data; `elementId` on lowered files from core (Play derives it from the path) and exported-file schema problems mapped to elements; schema problems at the chips of the Rules section in subject Studios; a `before` check on book edits from the section; "Turn into rules" for `spawn_particle` with `motion` or `force` and `launch` with `add`; "What this becomes" recompiling only when shown; field-level Very easy lists (ids, offsets, ticks as seconds); "Change folder" remembered; the status bar's "Undo: Edit <ns>:rules" and a book's problems named by id; exporter test timeouts (`sample-mod`, `sample-portals` at 5 s); `sample-java.ts` `exportJavaProject` taking `expand`.

### Add-on after 1.0 — Vehicles and the client side

User requests of 2026-11-14: "would it be possible to make things like tanks", then "keep going, add the vehicles too", under the rule "anything that can be made in vanilla java should be possible through this app"; with coverage audit backlog B15 (client side for power users). Design: [ADR 0088](adr/0088-client-channel-and-key-binds.md) (the runtime's first networking channel, `msm:key_bind`, the security model of client input), [ADR 0089](adr/0089-hud-elements.md) (`msm:hud`: text, bars and icons from synced values), [ADR 0090](adr/0090-vehicles.md) (`msm:vehicle` on vanilla's `VehicleEntity`: ground, water, amphibious, air and hover modes, seats, fuel, health and repair, storage, paint, weapons with a fire key, a turret that follows the view, the runtime's own renderer) and [ADR 0091](adr/0091-vehicle-flows-studios-try-it-and-tests.md) (Studios, the Car, Tank, Plane and Boat flows, the Very easy tile "Make a vehicle", Try it, tests), all accepted with findings at close B432 (2026-11-15); ADR 0090 keeps the batch's fact table (V1–V24, R1–R3), the spike's answers S1–S12 and the limits V1–V17. Unreleased. Deferred to the next client batch with reasons in ADR 0088 D11: custom screens and block entity renderers (C3, C9), a portal overlay of our own (P2), particle trails (ADR 0080 D12), scripts and client code in the eject (B142), the server-side R10 triggers.

- [x] Wave 0: B406 spike (go for the driver-moved model on both versions; vanilla key dumps in `docs/reference/vanilla-keys/`), B407 renderer budget (route b: 18 MB), B408 scaffold and stubs.
- [x] Wave 1: B409 format (120 corpus cases), B410 plugin API 1.16.0 and target facts (`controls`, `vehicles`).
- [x] Wave 2: B411 channel and key binds, B412 vehicles core (physics golden of 10 cases), B413 controls plugin (16 codes, six templates), B414 `msm:vehicle` kind (15 codes, eight templates), B415 exporters.
- [x] Wave 3: B416 HUD (layout golden), B417 weapons and turret, B418 vehicle client, B419 Vehicle Studio, B420 Key bind and HUD Studios; B420a HUD and explode actions in the events editor.
- [x] Wave 4: B421 Script API 1.5 and the horn, B422 Creator flows and the Very easy tile, B423 library examples.
- [x] Wave 5: B424 Rules cards (and B424a pickers), B425 sample vehicles fixture.
- [x] Wave 6: B426 parity (15) and CI, B427 e2e `vehicles-path` and `controls-path`, B428 and B429 Try it (landed in this batch).
- [x] Wave 7: B430 AI helper, B431 guide, B432 close. Reserve B433 (server-moved vehicles) not needed.
- [ ] The user checks in game (`fixtures/sample-vehicles/README.md` on 26.3 and 26.4, singleplayer and a dedicated server with two players).
- Follow-ups (ADRs 0088–0091 findings): the release on focus loss and vanilla's flood limit for custom payloads, unmeasured; the HUD layer under toasts; the HUD validator re-run when a function changes; `fixtures/hud-layout` as a Gradle test input; a start-up check of vehicle event ids; `Entity.health`, `maxHealth` and `kill()` on vehicles; the instant horn on the presser's client and a horn parity check; the drop rule after an explosion or fire; a sim-parity scenario for vehicles; pictures on the vehicle flow cards; a vehicle recipe for "Surprise me"; `encodePng` compression; a unit test for the starter model across two vehicles; "Turn into rules" for `on_fire` and `on_tick`; `kindSchemaSummary` depth limit; doc comments (`VehicleWeapons`, `VehicleDriver`, `KeyBindStudio.tsx`, `muzzle.offset` in `vehicle.mcdoc`).

### Add-on after 1.0 — Vanilla parity 2 (done, awaiting the in-game checks)

The user's rule of 2026-11-14, "anything that can be made in vanilla java should be possible through this app", applied to the gaps the research report (`popular-mods.md` section 3: ranks 4, 5, 7, 11, 13, 15, 16) and the coverage audit (sections 1.3, 3 and 4.2) left after the vehicles plan. Design (ADRs 0094–0097 accepted with findings at close B468, 2026-11-15; ADRs 0098–0100 accepted with findings and ADR 0101 in full at close B485, 2026-11-21): [ADR 0094](adr/0094-remaining-vanilla-block-types-waterlogging-and-weathering.md) (twenty block types: bed, cake, berry bush, tall plant, ladder, torch, lantern, chain, sign, hanging sign, potted plant, candle, sea pickle, vine, carpet, layers, rod, stem, cocoa, scaffolding; crop soil; `msm:waterloggable`; weathering and waxing), [ADR 0095](adr/0095-item-inventories.md) (bags and bundles), [ADR 0096](adr/0096-commands-creative-tabs-and-script-and-rules-gaps.md) (`msm:command`, `msm:creative_tab`, the runtime's first two Mixins for `block.place` and explosions, Script API 1.6, Rules facing, placing, explosion, command and riding cards), [ADR 0097](adr/0097-vanilla-feature-order-as-a-target-fact.md) (vanilla's feature order as a target fact: W-D1 to W-D4; Fabric's `addFeature` skips same-step duplicates), [ADR 0098](adr/0098-traders-professions-mount-storage-and-shoulder-pets.md) (trader mobs, villager professions and job sites, mount storage, shoulder pets), [ADR 0099](adr/0099-custom-fluids.md) (fluids, behind a version seam), [ADR 0100](adr/0100-dimension-types-and-skies.md) (dimension type and sky editing) and [ADR 0101](adr/0101-vanilla-parity-2-flows-studios-try-it-and-tests.md) (Studios, flows, templates, Try it, tests). The working plan (briefs B440–B487; B434–B439 left free) was deleted at B485: the facts F1–F36 and limits Q1–Q31 are in [ADR 0101](adr/0101-vanilla-parity-2-flows-studios-try-it-and-tests.md), the spike answers S1–S14 in the findings of ADRs 0094–0096, 0098 and 0099, the history in the DEVLOG. The user has still to see the vetoable defaults listed in each ADR's Status.

Batch 1, Vanilla blocks and everyday parity:

- [x] Wave 0: B440 spike (go on signs with their own look, scaffolding and the Mixin route; S1–S10 answered), B441 scaffold and stubs, B442 worldgen feature order (W-D1 to W-D4).
- [x] Wave 1: B443 format (473 exported types, 192 corpus cases), B444 plugin API 1.17.0 and target facts (`bedRules`, `dyeColours`, `stemTags`, `modelTemplates`, `defaultTorchParticle`, `commands`).
- [x] Wave 2: B445 runtime plants and food types, B446 runtime furniture, lights, signs and stems, B447 and B448 lowering.
- [x] Wave 3: B449 waterlogging, weathering and waxing, B450 item inventories and bundles, B451 plugin components, B452 Block Studio, B453 Item Studio inventory.
- [x] Wave 4: B454 commands and creative tabs, B455 Mixins and Script API 1.6, B456 command and creative tab kinds.
- [x] Wave 5: B457 exporters and eject (and B457a), B458 Rules (and B458a pickers), B459 Creator flows, B460 Command and Creative tab Studios and Very easy picks, B461 templates and examples.
- [x] Wave 6: B462 `fixtures/sample-vanilla-blocks` (and B462a, B462b), B463 Try it.
- [x] Wave 7: B464 parity, CI and client GameTests (and B464a), B465 e2e.
- [x] Wave 8: B466 AI helper, B467 guide (and B467a), B468 close of batch 1.
- [ ] The user checks in game (`fixtures/sample-vanilla-blocks/README.md` on 26.3 and 26.4, singleplayer and a dedicated server).

Batch 2, Villagers, fluids and skies:

- [x] Wave 9: B469 spike (traders, professions, storage, shoulders: go; professions on 26.4 by reflection; shoulder pets perch, ADR 0098 amended), B470 spike (fluids: go; one 26.4 Mixin, ADR 0099 amended; reserves B486 and B487 not needed), B471 Dimension Type Studio and flow answer (merged 2026-11-15; the user has still to see ADRs 0098–0100's vetoable defaults).
- [x] Wave 10: B472 scaffold and stubs (version-only Mixins through `MsmMixinPlugin` and the `MixinVersions` seam), B473 format (509 exported types, 85 corpus files) and plugin API 1.18.0 facts (`tradeSounds`, `vanillaJobSites`, `vanillaTradeSets`, `fluidModel`, `fluidTags`).
- [x] Wave 11: B474 traders and professions (every mob body a `Merchant`), B475 fluids (the 26.4 `EntityFluidMixin` with three injections), B476 entities plugin (`msm:villager_profession`), B477 fluid kind (`msm:fluid`), B478 exporters (mod-only ids, eject warnings).
- [x] Wave 12: B479 mount storage and perching shoulder pets, B480 Trader, Storage and Shoulder sections, Profession and Fluid Studios and the Very easy tile "Make a trader", B481 Wandering merchant, Village job and Fluid flows, the Mount and Pet answers and three examples.
- [x] Wave 13: B482 `fixtures/sample-villagers-and-fluids` (parity 15 of 15 on both content jars), B483 e2e `trader-path` and `fluid-path` and Try it (merchant mock-up, fluids without flow, the sky).
- [x] Wave 14: B484 AI helper (the scenario "a merchant who sells copper") and guide (`villagers-and-traders.md`, `fluids.md`), B485 close. Reserves B486 and B487 were not needed.
- [ ] The user checks in game (`fixtures/sample-villagers-and-fluids/README.md` on 26.3 and 26.4, singleplayer and a dedicated server): the pedlar's trades and levels, the glassblower job and its apron on villagers and zombie villagers, a villager restocking at the bench, the pack mule's chest and the inventory key, the sugar glider perching (also while sleeping or gliding, and across a server stop), swimming, drowning and burning in brine and molten amber, buckets and dispensers, lakes of a project fluid, the Glow Moon's sky; the moon, nether-like and always-night dimension types.
- Follow-ups of vanilla parity 2 (both batches; ADRs 0094–0101 findings): Rules cannot read command arguments yet (a Rules value for them needs an ADR); `CommandEvent.name`'s Script API wording (an alias gives the command's own name); `is_riding`'s `mount` slot has no "a player" choice; `JavaProjectInput.commands` and `creativeTabs` are undeclared in the plugin API (user question); sim-parity scenarios for the twenty block types, weathering, `on_trade` and `on_entity_inside`; Try it's `knows item` misreads berry-style block items, the hanging sign's wall facing checked against the runtime, doors that age half by half, scaffolding above a broken one that does not fall, light levels said and not drawn; `textures/retexture.ts` calls a berry bush or pod "a crop"; a generated bundle model id clash check, `generated-model-clash` for `itemTextureFromData` ids and a `next`/`into` same-type check; the exporters' sample golden registry views do not list companions; a warning for a potted plant whose plant has `item: false`; a 24 by 26 placeholder for example sign pictures; the Elm wood set example's description (it makes signs now); an ejected candle's `on_interact` only on an empty hand and ejected command events logging under the mod id; the eject writes a bag only on close (parity reads the open menu); `templates-and-examples.md` lacks the Vehicles and Controls rows and its "Popular ideas" prose is stale; `launchers-path` flakiness in full e2e runs; a `needs_light` crop field for nether-wart-like crops (needs a decision); the Rule book's one-shot actions and other Studios' `applyChanges` buttons do not register a pending edit, so a Save right after them could race; a client GameTest of the perch position on a dedicated server; one menu helper for `VehicleStorage` and `MobStorage`; `acquirable_job_site` as an `EntityFacts` entry; villagers sleeping in and claiming project beds (no home POI yet; the `PoiTypes` seam could give one); `MsmRegistrar.checkEvents` public so fluid events get the block event checks; the mcdoc `light` comment of `msm:fluid` (lava-like defaults to 15); Very easy lists for the Profession and Fluid Studios; the library's picture helpers are not exported; dropping `compactPng` in `packages/exporters/test/sample-vehicles.golden.test.ts`; the loose script-name match in `packages/plugins/scripting/src/validators-commands.ts` `nothingToRun`; batch 2 in the eject (Q28); limits Q5 (pots of other materials), Q7 (weathering on more types), Q8 (waterlogged containers), Q10 (more plant types), Q21 (gossip, reputation, demand prices, workstation restocking), Q25 (fluid mixing, cauldrons, bottles, pipes, boats, buoyancy, waterlogging by a project fluid, fluid pictures from resource packs) and Q27 (gravity, sky textures and weather per dimension) for a later batch.

### Add-on after 1.0 — Try it, the in-app test area (done, awaiting the user's checks)

The user's request of 2026-11-14: "Test inside the app — a built-in test view in MCSuperMods where you can walk around, place your blocks, see mobs and particles, without launching Minecraft at all", then "make the preview import a custom flat world maybe / or a small world to test using the owned minecraft files", and the go-ahead for slice 4 on 2026-11-21. Design: [ADR 0085](adr/0085-try-it-in-app-test-area.md) (the view, `@msm/sim`, the fidelity levels, "What happened", the parity scenarios; accepted with findings at close B403, 2026-11-21, with the fact table T1–T16 and limits L1–L24) and [ADR 0087](adr/0087-try-it-worlds.md) (grounds and reading an area of the user's own save; findings at B403). The working plan (B385–B405) was deleted at B403; history in the DEVLOG. Slices 1 and 2 shipped in the 1.5.1 draft; slices 3 and 4, the grounds and the other batches' Try it lines (B428, B429, B463, B483) are in the 1.5.2 draft. Surprise me ([ADR 0086](adr/0086-surprise-me-random-mod.md)), made beside this plan, was accepted with findings at the same close.

- [x] Slice 1, look and place: B385 measurements (go with conditions: chunk 8, own culling, a GL reset), B386 scaffold, B387 world and blocks, B388 player, B389 renderer, B390 the view and entry points, B391 clock, growth and tools, B392 e2e and guide page.
- [x] Slice 2, mobs and particles: B393 entities, B394 particles and portal looks, B395 mobs in the view.
- [x] Slice 3, things happen: B396 triggers and actions, B397 parity fixture and 63 runtime scenarios (65 GameTests), B398 "What happened", sounds, chips and mock-up screens, B399 the sim side of the parity test (127 tests) and the rules e2e; no sim bug found.
- [x] Grounds: B404 the world reader and its IPC, B405 Flat world, Quick world and From my world.
- [x] Slice 4, scripts and logic Rules: B400 the script worker and Script API shim (no `unsafe-eval`), B401 logic rule steps in the log.
- [x] B402 guide, changelog, status lines and AI helper knowledge; B403 close.
- [ ] The user checks on Windows (1.5.2 draft): Try it opens with `F6` and from the toolbar in every mode; the strip and Play in Minecraft; placing, breaking and using a door, slab and stairs; Grow and Power; a mob spawned and hit; a rule from `fixtures/sample-rules` in "What happened"; `fixtures/sample-script` in the worker; a logic rule's steps; a Quick world and From my world with a real 26.x save; whether WebGL works with a blocked GPU (limit L14, T9).
- Follow-ups (ADR 0085 and 0087 findings; all taken by [ADR 0147](adr/0147-try-it-follow-ups.md), closed at B1178, but for a re-measure on a hardware GPU and Surprise me's items; per-element lowering closed as a no-go): the SwiftShader flags on Windows (T9, HANDOFF question 3); the geo renderer's `CULL_FACE` leak and opacity flags in the structure preview; per-element lowering (`elementId` on lowered files); Script API `key.*` and `vehicle.*` events in the worker; sim-parity scenarios for the twenty block types, weathering, `on_trade`, `on_entity_inside` and vehicles; redstone signals from plates and buttons and `msm:redstone` on Power; `while_held` and `while_worn`; `TriggerEngine` unsubscribing from `world.onChange`; mob chips above the mob; container sounds as captions; animated textures and pictures over 16 by 16; the 60-prop picker cap; the look reset after a Studio; a log line for opening a door; a batched mob shader; Try it's `knows item` for berry-style block items, the hanging sign's wall facing, doors ageing half by half, scaffolding not falling, light levels drawn; Turbo `inputs` for `@msm/sim#test`; the Nether, the End, custom dimensions and LZ4 chunks in From my world; `Data.spawn` on a real 26.x save; a re-measure on a hardware GPU; Surprise me's My things cards for sets without a block, item or mob, `applyChangeset` changing an element made earlier in the same change set, and recipes for the later batches' flows.

### Add-on after 1.0 — Minecraft-style art (done, awaiting the user's look)

The user's request of 2026-11-14 ("make the art much better ... rather than using your own art styles") and choice of 2026-11-21: option B of [ADR 0092](adr/0092-minecraft-style-art.md), an original vanilla-style generator; option A (recolouring the user's own textures) is not chosen. ADR 0092 is accepted with findings at the close (B502, 2026-11-22; the plan is deleted, its fact table A1–A16 and limits A1–A8 are in the ADR). Every picture MSM makes (Creator flows, Surprise me, starters, examples, the AI helper's textures, Try it's terrain without the client jar) is drawn by the same rules, and every picture field has **Draw…** beside **Make with AI**. Never Mojang pixels. Unreleased: the 1.5.2 draft (67cfedc) holds only B491–B493's library code; the rest goes into the next version.

- [x] Wave 0: B491 art module, recipe table and pixel rules (A's code removed, `artPng` with the placeholder fallback, `checkArtRules`, goldens, the contact sheet; hue shift 12).
- [x] Wave 1: B492 block recipes, B493 item recipes, B494 worn, mob, icon and particle pictures, B495 the Draw dialog and its buttons.
- [x] Wave 2: B496 Draw a skin in the Mob Studio, B497 switch the library to drawn art (349 PNGs changed once), B498 AI helper and AI pictures, B499 Try it drawn terrain.
- [x] Wave 3: B500 e2e `art-path`, B501 guide (`pictures.md`), changelog and status lines.
- [x] Wave 4: B502 close (the Creator's colour passed to Draw, the leftover "placeholder" wording in the guide and one library example).
- [ ] The user looks at the drawn pictures in game (a Creator Gear set, a Wood set, a mob, Surprise me) on 26.3 and 26.4, and at the vetoable defaults in ADR 0092's Status.
- Follow-ups (ADR 0092 findings): a Windows run of the art goldens (the CI's Windows job builds only the sample plugin); the effect icon's symbol per effect; Try it's Island frame rate on a quiet machine or a hardware GPU; a `frame` input on `create_texture` for particles; the trapdoor's see-through holes in game; the example "Worn armour look" drawing its layers with the 64 by 32 armour layer recipes; the fixtures whose goldens still draw with `placeholderPng` (limit A6); a painting recipe (A2), eyes and markings on vanilla mob variants (A3), 32 by 32 recipes (A7) and an animated portal surface (A8); ADR 0093 (AI pictures) still Proposed.

### Add-on after 1.0 — Vanilla parity 3 (done, awaiting the in-game checks)

The user's golden rule (2026-11-14: anything that can be made in vanilla Minecraft Java must be possible through MSM) applied to what the coverage audit and ADR 0101's limits still list after vanilla parity 2: limits Q5, Q7, Q8, Q10, Q21 and Q25, batch 2 in the Java eject (Q28), and the other open vanilla gaps that are not client-only rendering work. Q27 (gravity and sky textures per dimension) is dropped: vanilla has neither in data, and vanilla's own way (a function with `/attribute ... minecraft:gravity`) already works through MSM. Design: [ADR 0103](adr/0103-growing-plants-and-project-flower-pots.md) (growing and climbing plants, project flower pots), [ADR 0104](adr/0104-weathering-lightning-and-storage-2.md) (weathering on more types, lightning, waterlogged, double and per-player storage), [ADR 0105](adr/0105-block-sounds-set-types-and-vanilla-block-pairs.md) (own block sounds and set types, strip, flatten, till, age and burn pairs), [ADR 0106](adr/0106-data-kinds-sweep-2-and-data-only-flows.md) (the last data and resource pack kinds, four data-only flows), [ADR 0107](adr/0107-traders-2-villager-homes-and-villager-types.md) (reputation, demand, work sites, project beds as homes, villager types), [ADR 0108](adr/0108-fluids-2-mixing-cauldrons-and-bottles.md) (mixing, cauldrons, bottles), [ADR 0109](adr/0109-mobs-2-buckets-shoulders-flight-and-habits.md) (fish buckets, both shoulders, hovering and phasing, five habits), [ADR 0110](adr/0110-boats-for-project-woods.md) (boats), [ADR 0111](adr/0111-commands-rules-game-rules-and-stats-2.md) (command arguments in Rules, more argument types, the R10 triggers, dialogs, game rules, statistics, tab order, Script API 1.7) and [ADR 0112](adr/0112-vanilla-parity-3-flows-studios-eject-try-it-and-tests.md) (flows, Studios, the eject, Try it, tests). ADRs 0103–0106 are accepted with findings at the close of batch 1 (B523, 2026-11-22) and ADRs 0107–0112 at the close of batch 2 (B544, 2026-11-22). The working plan (briefs B503–B546) is deleted: its fact table H1–H16 and limits N1–N26 are in ADR 0112 with their outcome, the spike answers X1–X34 in the ADRs' findings, its rules for every brief in `HANDOFF.md`, its history in `DEVLOG.md`. Plugin API 1.19.0 and 1.20.0, Script API 1.7.

Batch 1, Plants, pots, sounds and storage (closed at B523, 2026-11-22; unreleased):

- [x] Wave 0: B503 spike (X1–X14), B504 data kinds sweep 2 and resource pack kinds, B505 scaffold and stubs.
- [x] Wave 1: B506 format, B507 plugin API 1.19.0 and target facts, B508 banner pattern, armour trim, glider and pot pattern flows.
- [x] Wave 2: B509 runtime growing plants, B510 runtime pots, weathering on more types and lightning, B511 and B512 lowering.
- [x] Wave 3: B513 runtime storage 2 (waterlogged, double, per-player, weathering containers), B514 runtime own sounds, set types and vanilla pairs, B515 plugin storage, sounds and pairs, B516 Block Studio 2.
- [x] Wave 4: B517 exporters and eject, B518 flows, templates and examples, B519 Try it.
- [x] Wave 5: B520 `fixtures/sample-plants-and-storage`, parity, CI and client GameTests, B521 e2e `plants-path` and `storage-2-path`.
- [x] Wave 6: B522 AI helper, guide and changelog, B523 close of batch 1.
- [ ] The user checks in game (`fixtures/sample-plants-and-storage/README.md` on 26.3 and 26.4, singleplayer and a dedicated server), and looks at the vetoable defaults in the Status sections of ADRs 0103–0106.
- Batch 1 follow-ups (ADRs 0103–0106 and 0112 findings): reserve B546 (`age` rules for vanilla blocks on 26.4 by a version-only Mixin; not run, kept for after batch 2's Mixins); the eject of `msm:vanilla_block_rules` (B527); `wolf_sound_variant` after a vanilla-mcdoc sync with `step_sound`; the cactus flower (not seen in the spike); a wide-leaf tilt parity case and a level-event check for waxing and scraping; e2e for Desert plants, dripleaf and multiface, storage on 26.4 and the Wood set's door sounds; a `pot_textures` field for a potted plant in a project pot; fluid events in dev overlays; two `art-worn` tests and the lightning GameTest on the flaky watch.

Batch 2, Villagers, mobs, fluids, commands and the eject (closed at B544, 2026-11-22; in the 1.5.3 test build but for eject 2c, B541 to B543 and the close):

- [x] Wave 7: B524 spike (villagers, mobs, boats: X15–X24, all go), B525 spike (fluids, commands, game rules, statistics, events: X25–X34, all go).
- [x] Wave 8: B526 scaffold and stubs, B527 format, plugin API 1.20.0 and facts.
- [x] Wave 9: B528 runtime villagers 2, B529 runtime fluids 2, B530 entities plugin, B531 blocks-items plugin fluids 2 and boats.
- [x] Wave 10: B532 runtime mobs 2, B533 runtime commands, game rules, statistics, events and Script API 1.7, B534 Rules, B535 scripting and tab kinds; then the `open_dialog` event action.
- [x] Wave 11: B536 runtime boats (X24 was a go), B537 the eject of professions, fluids, villager types, game rules, statistics, vanilla block rules, argument types and tab order, B538 Studios.
- [x] Wave 12: B539 flows, templates and examples, B540 Try it, B537b the eject of boats, the mob parts and bed homes; then eject 2c (traders and shoulder pets).
- [x] Wave 13: B541 `fixtures/sample-mobs-and-commands`, parity (also on the ejected jars), CI and client GameTests, with its fix-up after eject 2c; B542 e2e `villagers-2-path`, `mobs-2-path`, `commands-2-path`.
- [x] Wave 14: B543 AI helper, guide and changelog, B544 close of batch 2 (with the test pins and the `eject-path` check in a commit beside it). Reserve B545 (boats to the client batch) was not needed; reserve B546 (vanilla `age` rules on 26.4 by a Mixin) was not run and stays in reserve.
- [ ] The user checks in game (`fixtures/sample-mobs-and-commands/README.md` and the ejected `fixtures/sample-villagers-and-fluids` on 26.3 and 26.4, singleplayer and a dedicated server), and looks at the vetoable defaults in the Status sections of ADRs 0107–0112.
- Batch 2 follow-ups (ADRs 0107–0112 findings): **a bug to look into**, `runAfterDelay` called inside a `runAfterDelay` callback crashed the GameTest server once (B541; ADR 0112 findings have the evidence); the cauldron's contents drawn untinted (no block colour provider); a boolean game rule with `min` or `max` (the runtime and the eject refuse it, the app only warns); the eject's per-event warning naming the four new Mixin events; the Command Studio's hex colour label (typed without `#`); a day or night rule for work-site restocking; the habits and the dash in Try it; roosting and playing dead on GeckoLib renderers and in ejected mobs; a Studio editor for `bottle.effects`; dispensers on project cauldrons and bottles; fluid events in dev overlays; a shared helper for companion ids; "The command does nothing" while the command's rule book has errors, and the sentence words for a step after an If; the cave flitter parity test on the flaky watch; reserve B546.
- Left for the next client batch (not vanilla data or server work): custom screens and block entity renderers (C3, C9), more than three machine slots (C4), fog colours on 26.3, held weapons and the bow pose, variants that change the model, the portal overlay (P2), particle trails, client commands, scripts in the eject (B142). Left out as not in vanilla: pipes and tanks, other buoyancies, waterlogging by a project fluid, containers on slabs or doors, hopper access to mount storage and bags, cancelling vanilla commands. Left out as brain code (limit N15): the warden, the frog's tongue, the piglin's brain, sculk vibrations of our own.

### Add-on after 1.0 — Showcase with live clips (done, awaiting the user's look)

The user's request of 2026-11-22 ("you should show a showcase at the main page or new project on what is possible to make with a live clip of each, so new users may know where to start"). Design: [ADR 0118](adr/0118-showcase-with-live-clips.md), accepted with findings at the close (B572, 2026-11-22; the plan is deleted, its fact table W1–W18, limits U1–U13 and the answers Z1–Z13 are in the ADR). Ten cards headed **See what you can make** on Very easy's Home, in the New project dialog and in the Examples gallery's detail pane, each with a clip drawn live by Try it's renderer from a library example's lowered files, **Make this** (the matching Creator flow) and **See the example**. No video or picture is shipped; one clip moves at a time; reduced motion, the setting **Play showcase clips** and computers without WebGL get stills. App only: no plugin API, Script API, library or runtime change. Unreleased: the 1.5.3 test build holds B566–B568's code, which nothing the user sees uses; the cards come in the next build.

- [x] Wave 0: B565 measures in the real app (Z1–Z13; all three budgets go; reserve B573 not needed; evidence in `docs/reference/spikes/b565/`).
- [x] Wave 1: B566 clip format, player and example files (`app/src/renderer/src/showcase/`).
- [x] Wave 2: B567 the ten clips, B568 cards, gallery, stills and one live clip.
- [x] Wave 3: B569 Home, New project, Examples, Make this, the setting and the palette.
- [x] Wave 4: B570 e2e `showcase-path`, B571 guide (`showcase.md`).
- [x] Wave 5: B572 close.
- [ ] The user looks at the cards on Windows (Home in Very easy, New project, a hardware GPU and a PC with a blocked GPU) and at the vetoable defaults in ADR 0118's Status.
- Follow-ups (ADR 0118 findings): vanilla block states for clips (vanilla blocks draw as MSM's own pictures even with the game's pictures set up); the vehicle picker for the vehicle card's Make this in New project (it picks the Car flow); script state reset on a loop restart if live "What happened" lines become captions; more cards from the game modes plan (B557, B558), a stone set, a gear set and Surprise me itself (the three world cards came with live world generation's B588: 13 cards); a `showcases` plugin contribution only if a plugin asks.

### Add-on after 1.0 — Live world generation (done, awaiting the user's look and the in-game checks)

The user's request of 2026-11-22 ("Can we make custom world generations if not make it an option. Everything should be visible live"). Custom world generation existed as data; this add-on makes it visible live and an offer for beginners. Design: [ADR 0119](adr/0119-live-worldgen-preview.md), accepted with findings at close B591 (2026-11-22; the plan is deleted, its fact table WF1–WF22, limits WL1–WL18, spike answers WS1–WS18, measured times and parity rates are in the ADR). It ran before the game modes plan (add-on "Game modes and maps" below, closed at B562), whose void and sky island worlds now have a real map and ground to show.

- [x] Wave 0: B574 spike (deepslate against real worlds on both targets, speed in a worker, what it lacks, the jar paths: a go with ten fixes, evidence in `docs/reference/spikes/b574/`), B575 the live view audit (`docs/LIVE-VIEW-AUDIT.md`).
- [x] Wave 1: B576 scaffold and stubs (`@msm/terrain`), B577 jar reading (cache schema 4), IPC, the target fact `Target.worldgen.terrainPreview` (plugin API 1.21.0; the game modes plan takes 1.22.0) and the seed of a save.
- [x] Wave 2: B578 engine (registries, biomes, terrain, surface), B579 `fixtures/worldgen-parity` and measured expectations, B580 worker and client.
- [x] Wave 3: B581 engine (the missing types, corrections to deepslate, the flat generator, the parity tests and the vanilla CI step), B582 the map in the preview panel, B583 engine (features and biome additions); beside it the size brief of [ADR 0123](adr/0123-gzipped-vendored-target-data.md).
- [x] Wave 4: B584 Try it ground "My world generation", B585 value maps, Compare with vanilla, Scatter and structure markers, B586 flows (Islands, Tall mountains, One biome everywhere, Caves only, Empty sky with a start island), five examples, four templates and the tile Make a world.
- [x] Wave 5: B587 live maps in the Creator and the worldgen Studios, B588 three world cards in the Showcase (13 cards), B589 e2e `worldgen-live-path`, B590 AI helper, guide page `live-world.md` and changelog; B592 the vanilla biome lists from the runtime's dev mode (the overworld exact, the Nether 97.7 %).
- [x] Wave 6: B591 close.
- [x] Housekeeping (done 2026-12-06: pre-pass for F5 dropped, corrections all kept, parity unchanged): move the catalogue pin of deepslate from 0.27.2 to 0.27.3 after 2026-11-30 (published 2026-11-16; two-week rule). It fixes `interval_select` and adds the `dimension_origin` placement, and changes two files of `lib/worldgen` only; run the structures plugin's, `@msm/interop`'s and `@msm/terrain`'s tests (the parity test above all), then drop `@msm/terrain`'s pre-pass for F5 and check that its corrections to deepslate (`extensions/positional-random.ts`, `surface-depth.ts`, `aquifer.ts`, `corrections.ts`) still apply (B574, WS18; ADR 0119 findings).
- [ ] The user looks at the map, the ground and Make a world on Windows, and at the vetoable defaults in ADR 0119's Status.
- [ ] In-game: a world made by each of the five flows on 26.3 and 26.4 (Create New World > World Type); where players start under a cave roof and in the empty sky (play it in Creative until Skyblock); vanilla's biomes on the map after one Play.
- Reserves that did not run, kept as follow-ups (each on the user's or a later plan's word): **B593** carvers in the preview (0.66 to 0.81 % of overworld cells; code, not data), **B594** a bigger Try it area (48 by 32 by 48 stays), **B595** structures in the generated ground (Live views 4's B642 takes it over).
- Follow-ups (ADR 0119 findings): a notes line for a surface rule's biome check near biome borders (limit WL18) and for 26.4's border shift on sources that are not `multi_noise`; the Height map inside 2 s (tighter range bounds for the Perlin octaves; 3.4 to 3.9 s today); warming the terrain worker (the ground's first load after a launch reached 2.3 s once); `generatedNotes` saying "about right" when nothing grows without the jar; a place in deep water on Walk in it; the first-run card under the ground picker; Walk in it from a Scatter and at the end of the Dimension flow; a drawn still for the world cards and a Cloud Realm card once Skyblock's start island exists; a host context giving the Creator and the Studios the project session (third-party kinds are not drawn there) and an App-level link to Settings from their banners; finding the managed instance's game folder without a Play in this run (`playGameDir`); the End's mismatch, the Nether's last 2.3 %, ore against filler in a vein, temperature cooling with height, `concentric_rings` and `dimension_origin` markers; re-measuring 26.4's biome layout on the next 26.4 build; a project upgraded to 26.4 before the migration fix still carrying `default_block` (ADR 0037's amendment); mod mirror projects on a non-default target in the library test; a Studio for noise settings and world presets.
- Follow-up batches of the rule "Everything visible live": done in the add-on "Live views 2 to 4" below (ADRs [0120](adr/0120-live-views-data.md), [0121](adr/0121-live-views-looks-and-sounds.md) and [0122](adr/0122-live-views-assembled-structures.md); the plan deleted at B645): Live views 2: data (loot rolls, the advancement tree, tag members, predicates on a sample, enchantment table, dialogs); Live views 3: looks (paintings, banners, trims, pot patterns, mob variants, fonts, potions and effects, creative tabs, shaders, sounds); Live views 4: assembled structures (jigsaw assembly, structures in the generated ground).

### Add-on after 1.0 — Live views 2 to 4 (done: batches 2 and 3 on 2026-11-23, batch 4 closed at B645 on 2026-12-05; plan deleted)

The rest of the user's rule "Everything should be visible live" (2026-11-22, [ADR 0119](adr/0119-live-worldgen-preview.md) D1): the 67 kinds of [`LIVE-VIEW-AUDIT.md`](LIVE-VIEW-AUDIT.md) that still have no live view and are not world generation's, the Creator's flows that show nothing of what they make, and the AI helper's proposals. The working plan (B600–B648, B596–B599 free) was deleted at B645; one ADR per batch holds its batch's facts, spike answers and limits: [ADR 0120](adr/0120-live-views-data.md) (data; accepted with findings at B618, 2026-11-23, with batch 2's fact table, spike answers and limits), [ADR 0121](adr/0121-live-views-looks-and-sounds.md) (looks and sounds; accepted with findings at B633, 2026-11-23, with batch 3's), and [ADR 0122](adr/0122-live-views-assembled-structures.md) (assembled structures; accepted with findings at B645, 2026-12-05, with batch 4's). Recommended order: batch 2 ran beside the game modes plan's waves 0 and 1 and before its wave 2 (which uses batch 2's loot, predicate and function code); batches 3 and 4 after the game modes plan closes (it closed at B562, 2026-11-23), batch 3 started with its spike B619 and closed at B633; batch 4 started with its spike B634 and closed at B645. The audit counts 127 kinds: 118 with a live view, none waiting and 9 exempt; kinds added by later plans name their own live views.

- [x] Batch 2, data (34 kinds; fact table 2F1–2F15, spike answers 2S1–2S15 and limits 2L1–2L12 now in ADR 0120). Done 2026-11-23, closed at B618 (B602 done ahead by ADR 0123; reserve B647 not needed). Wave 0: B600 spike (loot odds, tags, commands, dialogs and advancements against the real game; sizes). Wave 1: B601 scaffold (the `live_view` route and the registry), B602 the gzip size reserve (ADR 0079 D4), B603 jar data and IPC. Wave 2: B604 sim tags and predicates, B605 sim loot and item modifiers, B606 sim functions, B607 `fixtures/live-views` and measured expectations, B608 the frame, the situation picker and item slots. Wave 3: B609 Roll it, B610 Try it on (predicates, item modifiers, enchantments), B611 the advancement tree, dialogs and sample lines, B612 everything in a tag, B613 functions in Try it and the editor. Wave 4: B614 block transformers and vanilla block rules in Try it, B615 the Creator's Live tab and the AI helper's See it. Wave 5: B616 e2e, B617 AI words, guide, changelog. Wave 6: B618 close.
  - Follow-ups (ADR 0120 findings): a `recipe` folder in the cache for `furnace_smelt`; the enchantability of vanilla armour, fishing rods and project items for the enchanting loot functions; project item icons in Roll it, Try it on and the advancement tree (`readProject`); the hurt sound's Play on a damage type (done 2026-11-23, with batch 3's follow-ups); the checked condition types exported from `@msm/sim` and an `all_of` part's own path; a settings opener in the Studio hosts for the set-up banners; See it's names and rename line in step with the review's cards (B688's note); the clicked face, sneaking and Minecraft's tags for block transformers in Try it, and a sim-parity scenario for a project item naming a project transformer; advancement columns and dialog layouts measured into `expectations.json` so they can claim "checked"; a full e2e run and a clean-worktree run.
- [x] Batch 3, looks and sounds (30 kinds; fact table 3F1–3F12, spike answers 3S1–3S12 and limits 3L1–3L12 now in ADR 0121). Done 2026-11-23, closed at B633 (reserve B646 not run; the size room came from ADR 0126 and the first-paint budget). Wave 0: B619 spike (the asset store, every vanilla sound decoded, bodies decoded from MSM's coded pictures, trims, banners, fonts, shaders and post effects, the day strip, sizes). Wave 1: B620 scaffold (`liveviews/looks/`, `audio/`, nine kinds moved from `existing/`), B621 jar textures, the asset store reader and `TargetFacts.dyes` (plugin API 1.25.0, cache schema 6). Wave 2: B622 the sound player and Play everywhere (25 places), B623 eighteen stand-in bodies and MSM's shapes, B624 fonts (unihex too), B625 particle sprites, waypoint styles, potions, tabs and effect frames, B626 the day strip. Wave 3: B627 mob variants, villagers, the sulfur cube and their voices, B628 paintings, banners, trims and pots, B629 shaders and post effects (e2e `live-views-shaders-path`), B630 songs, horn calls and My things' Particles and sounds. Wave 4: B631 e2e `live-views-looks-path`, B632 AI words, guide, changelog. Wave 5: B633 close.
  - Follow-ups (ADR 0121 findings): the damage type's hurt sound Play (done 2026-11-23); Play on the Rules sound chip once picked (done 2026-11-23); Try it's `soundFileOf` onto `audio/resolve.ts` (done 2026-11-23); an e2e case for a streamed sound; the Prism, MultiMC and CurseForge asset store paths on a real install; a target fact for vanilla mob effect colours; shields measured; the sulfur cube's Size 1 and `_small` model; villager hats and babies, pet collars, the cold chicken's tuft, the frog's tongue, the chick's wings; unihex widths beyond one glyph; a fonts case in `fixtures/live-views` so "checked" rests on a fixture; `/summon`'s `variant` NBT on 26.x and `msm_test:chiming`'s missing effect icon (found by B619); the guide's AI cost line and the `live-views.md` sidebar title; a full e2e run and a clean-worktree run.
- [x] Batch 4, assembled structures (3 kinds; fact table 4F1–4F8, spike answers 4S1–4S10 and limits 4L1–4L9 now in ADR 0122). Done 2026-12-05, closed at B645 (with B712, every member of a list element drawn; reserve B648 not run). B634 spike; B635 scaffold, B636 jar structure files; B637 assembly and B638 processors in `@msm/terrain`, B639 `fixtures/structures-parity`; B640 the assembly view, B641 the processor view and parity test, B642 structures in Try it and on generated land (takes over live worldgen's reserve B595); B643 e2e, B644 AI words, guide, changelog; B645 close.
  - Follow-ups (ADR 0122 findings): the step list draws only the newest 300 steps (`STEPS_DRAWN`); the start height on generated land sampled at the start chunk's corner, about right; list members' overwrite order not measured (a fixture with two members sharing a cell); the structures-parity fixture's `grid` piece holds only jigsaw blocks (the e2e adds a floor in a copy); a validator for a pool `size` of 0; the Jigsaw structure flow asks no questions and does not open on its Live tab; the three `KNOWN` processor differences (block state tests without `waterlogged`, `isFullBlock` for air and the sea lantern); vanilla village templates parsed on the page's thread; the structures worker chunk about 220 kB; `engine-mod/CLAUDE.md`'s `parity/` line and an exporters lowering test for `fixtures/structures-parity`; the rules and processors not measured (ADR 0122 "Not measured"); `dist:dir` after B642 and B643.
- Open follow-ups, the reserves that did not run (each only on the user's or a spike's word): **B646** bodies from the user's own game (batch 3; the runtime, in dev mode only, writes the mobs' part boxes to the managed instance's folder, read like a save, never shipped; the zombie nautilus is the one flat sheet), **B647** more of the game's commands for functions in Try it (batch 2; `packages/sim/src/commands/vanilla.ts`; not needed at 2S7's 89 %), **B648** terrain-matched pieces on generated land (batch 4; `packages/terrain/src/structures/projection.ts`; terrain matching per column and the five terrain adaptations, 4S4).
- [ ] The user looks at the vetoable defaults in the Status of ADRs 0120, 0121 and 0122 (all accepted with findings), at the data views, the looks and sounds and the structure views in the next test build (a template pool's Preview with Step, Walk in it, and My world generation with a jigsaw structure), and checks the sound timings and a music disc's length with a real Minecraft folder.

### Add-on after 1.0 — Game modes and maps (done 2026-11-23, awaiting the in-game checks)

The user's request of 2026-11-22: "eventually you should be able to make something like a custom skyblock etc and more with all these tools". The tools put together into whole experiences, each made the vanilla way: a Skyblock, a one-block world, sky islands, lucky blocks, adventure maps and minigames (arenas, teams, scores, timers). Design: [ADR 0113](adr/0113-game-kits-plugin-and-kinds.md) (the games plugin and its six kinds), [ADR 0114](adr/0114-void-and-island-worlds-and-the-start-structure.md) (void, flat and sky island worlds, the start structure), [ADR 0115](adr/0115-rules-3-for-games.md) (Rules for games and the function bridge), [ADR 0116](adr/0116-play-my-game-map-export-and-builds-from-the-game.md) (Play my game, maps, builds from the game, chests) and [ADR 0117](adr/0117-game-modes-flows-studios-try-it-and-tests.md) (flows, Studios, Very easy, Try it, tests), all accepted with findings at close B562 (2026-11-23); the plan is deleted, its fact table G1–G22, the spike's answers Y1–Y16 and limits M1–M16 with their outcome are in ADR 0117; the evidence in `docs/reference/spikes/b547/`. Plugin API 1.22.0; no Script API change.

- [x] Wave 0: B547 spike (void worlds, `dimension_origin`, first join, void Nether and End, one block, teams, areas, maps, Play my game, adventure mode; it also found exported structure templates placing as air on 26.x, fixed 2026-11-22), B548 scaffold and stubs (`@msm/plugin-games`).
- [x] Wave 1: B549 format (`games.mcdoc`, the vanilla overlay for `dimension_origin`), B550 plugin API 1.22.0 (`CreatorGroup` `games`, `TargetFacts.worlds`, `scoreboard`, `CommandFacts.forms`).
- [x] Wave 2: B551 world setup and the start (with B551b, the generated ids in the registry view and the checker), B552 one block, teams, objectives, timers and areas, B553 Rules 3 (14 steps, 4 conditions, 3 values, 4 triggers, the bridge), B554 Play my game.
- [x] Wave 3: B555 the six games Studios and Chests and containers in the Structure Studio, B556 Export as a Map… and builds from the test worlds.
- [x] Wave 4: B557 eight flows (Skyblock, One block, Sky islands, Lucky block, Adventure map, Arena game, Race, Goals), eight game examples, three drawn recipes and the tile Make a game, with its follow-up (the Creator's Games group and Map tab, the AI words, the Rules bridge known to the export's checker); B558 Try it's grounds Empty sky and One of my buildings and the games panel; then Try it running `team`, `spawnpoint` and `advancement`.
- [x] Wave 5: B559 `fixtures/sample-game-modes` with `SampleGameModesParityTest` (7 GameTests on the content jar and on the vanilla data pack, both versions) and CI; the fix it found (block-changing Rules steps on a break run a tick later); B560 e2e `games-path` and `maps-path`.
- [x] Wave 6: B561 AI helper topic, guide pages `game-modes.md` and `maps.md`, changelog; B562 close.
- Reserves that did not run: **B563** (the bridge by a runtime command; Y13 showed a data pack function can run a project command, so the bridge is hook tags plus one signal command) and **B564** (Play my game for data-only projects by a server-made world; Y15 showed the preset is found in the world being made, and the content jar carries a data-only project's data).
- [ ] The user's in-game check (`fixtures/sample-game-modes/README.md`, on 26.3 and 26.4): the Skyblock and the one block, the arena, teams and timer, the lucky block's hut, the vanilla data pack; Play my game and a map exported and opened (its `resources.zip`, a `.mrpack` in Prism and the Modrinth app, the author's inventory without Keep my player data).
- [ ] The user looks at the vetoable defaults in the Status sections of ADRs 0113–0117 (among them the experimental settings answer and commands on in Play my game).
- Follow-ups (the ADRs' findings): the Rules fallback forms and the plain-text commands into `TargetFacts.commands.forms` (done 2026-11-23, plugin API 1.26.0: 31 more forms, 80 in all); `endLikeSettings` measured; a "remove the old one" line in the Team and Objective Studios; advancement criteria on an area's tag triggering in Try it; the live function check masking project commands; the command palette's Export as a map; the guide's templates and examples page listing the Games templates and examples; a Cloud Realm Showcase card; B560's two quirks (a fix was under way at the close).
- [x] Follow-up: pickers for the seven games slot types in the Rule book Studio (loot table, structure, team, score, timer, area, magic block; Make a new one; 2026-11-23).
- [x] Follow-up: `can_break` and `can_place_on` in the Item Studio's **Adventure mode** section (Can break, Can place on; ThingPicker, block groups, the tooltip lines, late decoding in the runtime; 2026-11-23).

### Add-on after 1.0 — AI helper 2: clarity (done 2026-11-23, awaiting the user's check with a real key)

The user's request of 2026-11-22: "fix the ai helper so its not confusing and is absolutely perfect". The helper was read whole and walked in the built app as a new install in Very easy with a scripted model; the decisions are in [ADR 0125](adr/0125-ai-helper-clarity.md), accepted with findings at close B693 (2026-11-23; it amends ADR 0041 D6 to D8); the plan is deleted and its findings F1–F21 with their outcome, and the prompt budget's growth from 96,000 to 104,000, are in the ADR. What changed for a user: one line always says what is happening and whose turn it is; the newest answer is in view; no Chat or Build switch; what will be made is seen as pictures and names before it is added (B615's See it pane, then cards), with **Show me**, **Undo** and **Put back** afterwards; the key is set up in three steps in one place and checked at once; cost and failures in plain sentences; the helper's instructions pinned to the code by tests and aware of the view mode. No runtime work, no new dependency, no new IPC channel; the key stays in main.

- [x] Wave 0: B680 the run's engine (scripted waits and failures, error classes, limits that rise with an accepted plan, the one-hour cache for the fixed part, the price table), B681 the prompt in topic files with not a byte changed.
- [x] Wave 1: B682 the prompt made true (one prompt for both run sizes, the four contradictions fixed, how to speak in each mode, the map of the app), then B683 the prompt's truth test (every count, id, kind, flow, parameter, template, label and "not available" claim against the code); B684 the conversation's state and its words; B687 set-up and Settings in one place.
- [x] Wave 2 (B688 after the live views plan's B615): B685 the panel, B686 the plan, the cost line and the limits, B688 the review as things, B689 after adding, Explain in Very easy and Show me; then the primary buttons' colour fix.
- [x] Wave 3: B690 e2e `ai-clarity-path` (with the context block folded outside Advanced), B691 guide, changelog and the scoped guides.
- [x] Wave 4: B692 the user's own check list with a real key (`docs/guide/ai-helper-check.md`), B693 close (ADR 0125 accepted with findings, ADR 0041 amended, the audit's row for the helper's proposals, the guide's cost from the app's figure).
- [x] Later topics under ADR 0125 D7, each with its raise line: B617 (live views, 98,000), the B553 merge (99,000), B561 (games, 102,000), Try it's commands (103,000), B632 (looks and sounds, 104,000).
- [ ] Reserves, only on the user's word: B694 a self-check that runs six fixed asks with the user's key and writes a report (recommended: no test has ever run the real model), B695 the prompt's topics behind a read tool, B696 waiting changes kept over a restart.
- [ ] The user looks at the vetoable defaults in the Status of ADR 0125 and runs the check list on Windows.
- Follow-ups (ADR 0125's open items): See it's names in step with the cards and no ids in its rename line in Very easy; the Item Studio's ids after Show me in Very easy; the deprecated `setMode` and `conversation.plan` removed; the words files gathered into one; a line in the panel that a chat is not kept after closing; `CHARS_PER_TOKEN` measured; a trim pass of the prompt before its budget passes 108,000.

### Add-on after 1.0 — Search everything (done 2026-11-23, awaiting the user's look)

The user's request of 2026-11-22: "Make an elite search bar so that whatever a user types it brings up the closest context or accurate search for what the user wants and can make it." One bar that finds everything a user can make, open, change, learn or fix, from plain or misspelt words in British or American English and Minecraft slang, fully offline and with no AI by default, each result with one action and a live picture of what it will make before it is made. Design: [ADR 0124](adr/0124-search-everything.md), accepted with findings at close B673 (2026-11-23; D6 amended after B671, D13 at B651); the plan is deleted and its fact table SF1–SF26 (with a "Since" column), limits SL1–SL17 with their outcome, the spike's answers SQ1–SQ16, the measured budgets and bars and the vetoable defaults are in the ADR; the evidence in `docs/reference/spikes/b650/` and `docs/reference/search-golden-report.md`. Plugin API 1.23.0 (lazy `searchData`); a new package `@msm/search`; no runtime work, no Script API change, no new dependency; guide page `search.md`.

- [x] Wave 0: B650 spike (the corpus and index times on both targets, three typo methods, the stemmer, 82 draft queries against today's matchers, answers from words, preview cost, the jar's names, Ctrl/Cmd+K, the guide's packaging, sizes, behaviours, the sandbox).
- [x] Wave 1: B651 plugin API 1.23.0 (one lazy `searchData`: vocabulary, behaviours, entries, keywords, question hints; `validateSearchContributions`), B652 scaffold (`@msm/search`, the app's `search/` folder, one `search.ts` per built-in plugin, the query set, the skipped e2e specs).
- [x] Wave 2: B653 engine text, B654 the library's words, B655 the content plugins' and Rules' words and behaviours, B656 the jar's names and the guide over IPC, B657 the Creator's starting answers and make at once (shared with Surprise me).
- [x] Wave 3: B658 engine index and ranking, B659 answers and behaviours, B660 the app's sources, worker and client, B661 the guide reader, B662 settings lines (and Settings > Search) and command words.
- [x] Wave 4: B663 the panel, B664 actions, B665 the live preview pane, B666 the fixed query set (240 queries, every bar met in all eight configurations: 97.0 % first and 99.1 % in the top three on the sample mod) and tuning.
- [x] Wave 5: B667 the doors (Home, the empty editor area, the toolbar, Ctrl/Cmd+K, Edit > Search…, the palette ranked by the engine), B668 one matcher in the sidebar, Add element, Examples and the ThingPicker, B669 the AI helper's `search_library` and **Ask the AI helper**, B670 third-party plugins' search data through the sandbox; the follow-up "Ask the helper from search" (B669's `askAi` wired, the quiet line without a key, "From <name>" on third-party rows).
- [x] Wave 6: B671 e2e (`search-path`, `search-keyboard-path`, no network asserted), B672 the guide page `search.md`, the data pack section and changelog; the follow-up "Unavailable flows never hidden" (D6 amended). Wave 7: B673 close.
- Reserves that did not run: **B674** (a sound-alike key; SQ3: no gain), **B675** (a split index build; SQ1 met its budget), **B676** (no worker; SQ2: the worker costs about 1 ms).
- [ ] The user looks at the vetoable defaults in the Status of ADR 0124 and at the search in the next test build (the bar on Home, "a blue sword", "custom ore that drops xp", Show me how, a setting, Ctrl+K), runs Narrator or NVDA over the panel on Windows (SQ15) and tries Edit > Search… and Ctrl+K from the menu (SQ9).
- [ ] The user says whether the findable rule (every new thing a user can make or open is findable by search, ADR 0124 D15) joins the root `CLAUDE.md` golden rules; until then it is in `docs/HANDOFF.md` "Rules for every brief".
- [x] Follow-ups done after the close (2026-11-23): the seven `needs` queries (an exact id on whole ids only; the whole title with its stop words for `very easy mode` and `whats new`; "how … work" read as the question), `tnak` and `soin` (67 of 67 flow titles per target), the Scripted behaviour flow's sort and the closest-fit behaviour ("a wand that teleports you", "a wand that strikes lightning"), the name from the corrected words ("Blue Sword"), search words for ADR 0127's four (Set on fire as one rule, Never wears out, Starts with an enchantment, the Frost boots effect), the seven header comments; a guide page's subject as words. The fixed set: 245 queries, sample mod 241 (98.4 %) first and 243 (99.2 %) in the top three, empty mod 218 of 222 (98.2 %) and 220 (99.1 %), on both targets with and without the names file.
- Follow-ups still open (ADR 0124's open items): "how do rules work" (the Rules page below the Triggers section and the Templates page's level-4 "Rules": a heading-depth signal or the Rules plugin's `trigger` word); the pet fox's fish food (not reproduced, pinned by a test); "Type more words to see the rest" at a section cap; `session.externalPlugins` returning the plugin objects rather than the facades; third-party vocabulary words that are stop or intent words; `app.asar` measured with `dist:dir`, and search's own share of the renderer; a clean-worktree run.

### Add-on after 1.0 — Community repository (delivered)

The user's request of 2026-11-22 ("make another repo where we store all our public example mod or people created mods"; chosen: examples and submissions). [MCSuperMods-Community](https://github.com/MEZTKING/MCSuperMods-Community) holds every example of the `examples/` mirror as a project with a picture and README, and `mods/`, where people add their own mods by pull request. Its CI runs `tools/check-project` (the app's session: open, Upgrade project target, every validator, the resource pack, data pack and Fabric mod jar, on both targets; refuses Minecraft's own pictures and sounds and oversized files) on every changed folder, and `tools/community-repo/sync.ts --check` against MCSuperMods `main`. No ADR: tooling and a separate repository only, no app, plugin API or runtime change.

- [x] `tools/check-project/` and `tools/community-repo/` (tests, READMEs); the community repository's first commit with all 87 examples passing on both targets.
- [ ] After a change to the examples mirror, run `node tools/community-repo/sync.ts --repo <community checkout>` and commit there (its CI fails until then).

### Exit criteria

Two targets supported; an external plugin works; 1.0 released.

### Estimate

6–8 weeks.

### Depends on

Phases 0–6.

## Post-1.0 Ideas

Not committed; each needs an ADR before work starts.

- **NeoForge target**: the hybrid architecture allows a second loader via a target and a runtime port.
- **Bedrock export research**: feasibility of lowering a subset of kinds to Bedrock add-ons. Convert a world (ADR 0146, accepted with findings at B1150) brings Bedrock world conversion; Java packs and mods to Bedrock add-ons (`.mcpack`) is its reserve B1153 and needs its own ADR.
- **Collaboration**: shared projects beyond git, such as live co-editing.
- **Marketplace**: discovery and install for third-party plugins and templates.
- **Pre-26.1 vanilla export**: 1.21.x pack export via a target plugin, using existing mcdoc schemas.
- **More gear and content types** (deferred from [ADR 0044](adr/0044-gear-weapons-and-consumables.md) D8): armour trim patterns (per-layer textures), banner patterns, a glider flow. Trident-style throwables and custom status effects moved to the add-on "Custom status effects and throwables" (ADRs 0055, 0056); what stays here from them: 3D thrown models, return flight, custom arrows and GeckoLib projectiles, instant effects (brewing arrived with [ADR 0063](adr/0063-potions-and-brewing.md)).
- **Block families and state-dependent shapes** (deferred from [ADR 0059](adr/0059-block-shapes-and-see-through-blocks.md) D5, coverage audit B2): done in the add-on "Block types, crops, saplings and trees" (ADRs 0067–0069). What stays here: signs, boats, own set-type sounds, copper weathering, stems, berry bushes, double plants, ladders, torches, lanterns, waterlogging for plain and facing blocks.
- **Whole game modes and maps (user, 2026-11-22: "eventually you should be able to make something like a custom skyblock etc and more with all these tools")**: after vanilla parity 3, a batch that puts the tools together into whole experiences, each made the vanilla way (data packs and the runtime, no hidden Java beyond what vanilla cannot do): a Skyblock maker (a void world preset or flat preset of air, a starting island structure placed at spawn, island chests, the generators players build from lava and water, extra trades and recipes for what the void lacks), one-block, island or sky worlds, lucky-block style blocks, custom adventure maps (structures, Rules, dialogs, game rules, statistics, advancements as goals), minigame kits (arenas, teams, scoreboards, timers). Each as a Creator flow with Very easy picks and a Try it ground. Delivered as the add-on "Game modes and maps" above (B547–B562, ADRs 0113–0117 accepted with findings at B562, 2026-11-23). Ideas it leaves open, each needing its own ADR or a later plan's word: a block editor in the app, multiplayer in Try it, round or shaped areas, timers in tenths, custom game modes beyond vanilla's four, hosting a server.
- **Live world generation and "Everything visible live" (user, 2026-11-22: "Can we make custom world generations if not make it an option. Everything should be visible live")**: delivered as the add-on "Live world generation" above ([ADR 0119](adr/0119-live-worldgen-preview.md), closed B591). Ideas it leaves open, each needing its own ADR or a later plan's word: carved caves in the preview (reserve B593), a bigger Try it area (B594), a 3D terrain view in the preview panel, terrain painting, a Studio for noise settings and world presets, previews for third-party worldgen kinds through a plugin contribution. The rule itself stands under Principles.
- **Live views for everything else (from the user's rule of 2026-11-22, "Everything should be visible live")**: done as the add-on "Live views 2 to 4" (ADRs 0120–0122, all accepted with findings; the plan deleted at B645). Ideas it leaves open, each needing its own ADR: live views for third-party plugin kinds (the registry opened through the plugin API); an Advancement Studio that edits in the tree; other languages' text in previews; exact vanilla mob bodies for everyone (today only by reserve B646, from the user's own game); a full shader translation.
- **Search everything (user, 2026-11-22: "Make an elite search bar so that whatever a user types it brings up the closest context or accurate search for what the user wants and can make it")**: built as the add-on "Search everything" above ([ADR 0124](adr/0124-search-everything.md), accepted with findings at B673). Ideas it leaves open, each needing its own ADR or a later plan's word: find in files (the text inside functions, scripts and every value of the mod's files); other languages than English; search by voice; results from a plugin marketplace; a search that learns from what the user picks beyond the small local history; behaviours that make more than one rule or thing from one sentence without the AI helper.
- **AI assistant (user request, 2026-11-04)**: moved ahead of 1.0 on 2026-11-05 as the "AI helper" add-on of Phase 7 ([ADR 0041](adr/0041-ai-helper.md)). Later ideas for it: persisted conversations with their own retention rules, a base URL setting for proxies, server-side compaction for very long build runs, a stored generator version in Creator metadata.
- **World designer and better block pictures (user, 2026-12-06: "add a world designer option and how can we improve the texture models, so far its not great")**: planned as the add-ons "World designer" ([ADR 0139](adr/0139-world-designer.md), accepted with findings at B930; plan deleted) and "Block picture quality" ([ADR 0140](adr/0140-block-picture-taste-loop-and-quality-report.md) and [ADR 0141](adr/0141-blockloom-is-the-only-drawer.md), both accepted with findings at B949; plan deleted) below. Ideas they leave open: designing the Nether and the End (planned as World designer part 2, 2026-12-07), a two-way designer that keeps detail edits, My style for item pictures and for the flows, and the Blockloom wishlist (`docs/reference/blockloom-upstream.md`).

## Milestone Log

| Date | Milestone | Notes |
|---|---|---|
| 2026-11-04 | Phase 0 — Foundations complete | Monorepo, plugin-api 0.1.0, schemas, core, target mc-26.3, Electron shell, ADRs 0001–0008. 203 tests; headless smoke passes. Untagged: licence pending. |
| 2026-11-04 | Phase 1 code complete — pending in-game check and licence | plugin-api 0.2.0, `@msm/plugin-resourcepack` (six kinds), `validateJson`, `@msm/exporters` `vanilla-packs`, `@msm/interop` client-jar extraction, `@msm/targets`, Resource Pack Studio with forms, Monaco, deepslate preview, export and install; golden-path e2e and packaged smoke in CI; ADRs 0009–0013. Sizes: `app.asar` 10.2 MB, renderer 5.6 MB, Windows installer about 122 MB. Releases are Windows only. Untagged: licence pending. Manual in-game verification pending. |
| 2026-11-04 | Phase 2 code complete — pending in-game checks and first release | plugin-api 0.3.0, Node 24 and pnpm 12, `@msm/plugin-datapack` (14 kinds including eight tag kinds, plus ten schema-form kinds), `@msm/schemas/mcfunction` (offline Spyglass in main, with mcdoc symbols for JSON and NBT inside commands), reference index and one-step rename, data pack and combined export, install into a world, Recipe Studio, Tag editor, Function editor, command palette, animated texture preview, in-app auto-update; data pack golden-path e2e; ADRs 0014–0018. 1,037 tests (app 397, core 152, schemas 142, exporters 73, tools 60, datapack 57, plugin-api 44, mc-26.3 40, interop 32, resourcepack 28, targets aggregator 12). Sizes: `app.asar` 12.7 MB, renderer 5.7 MB, main `index.js` 266.2 kB (7.0 MB under `out/main`). Untagged: waiting on the user's first-release steps. Manual in-game checks (Phase 1 and Phase 2) pending. |
| 2026-11-04 | Phase 3 code complete — pending in-game check | v0.3.0. plugin-api 0.5.0 (`ProjectValidator`, `ElementKind.registry`, `Target.dataVersion`, `Target.worldgen`), `@msm/plugin-structures` (five kinds, deepslate NBT codec with our own SNBT printer, `.nbt` and Sponge `.schem` import and export) and `@msm/plugin-worldgen` (fourteen kinds), three worldgen tag kinds (52 kinds in all), ten project validators gating export, 99 templates, 11 starters and 56 examples, `fixtures/sample-worldgen/` with SHA-256 golden and chain walk, Structure, Template Pool, Biome and Placed Feature Studios, structure 3D preview and climate map, world names from `level.dat`, recent projects; e2e `worldgen-path` (seven specs); ADRs 0021–0023. Tests: 1,719 across 14 packages (app 626, core 154, exporters 170, schemas 152, datapack 131, worldgen 89, target 69, interop 65, tools 60, structures 56, plugin-api 51, resourcepack 48, library 36, targets 12); seven e2e specs in 26.9 s. Sizes: app.asar 13.2 MB (budget 25 MB), build output 7.2 MB, lazy worldgen preview chunk 158.8 kB. Untagged: the user pushes `v0.3.0`. Manual in-game checks (Phases 1–3) pending. |
| 2026-11-05 | Phase 4 code complete — pending in-game check | v0.4.0. plugin-api 0.6.0 (`OutputFile.merge`, exporter options, `Target.fabric`), MSM mcdoc v1 with a shared conformance corpus, `msm_runtime` v1 (Codecs, nine components, six actions; Loom 1.19.3, Loader 0.20.1, Fabric API 0.165.2+26.3; 46 JUnit tests and 18 GameTests in `./gradlew build`), `@msm/plugin-blocks-items` (`msm:block`, `msm:item`, `msm:mod`; 55 kinds in all), `fabric-content-jar` exporter with nested or separate runtime, Block and Item Studios, Export Fabric mod jar, Test in Minecraft (`@msm/interop` `fabric/`), real Custom ore starter, 106 templates, 11 starters and 61 examples, `fixtures/sample-mod/` with SHA-256 golden and the CI headless server check; e2e `blocks-items-path` (eight specs); ADRs 0024–0027. Tests: 15 packages, 1,978 passed (1 skipped) in the clean-worktree run, e2e 8/8 (38.1 s), 46 JUnit and 18 GameTests. Sizes: renderer 6.0 MB of 8.0 MB, app.asar 13.3 MB of 25 MB, main `index.js` 513.6 kB. Untagged: released through `release.yml` with the user's go-ahead. Manual in-game checks (Phases 1–4) pending. |
| 2026-11-05 | Phase 5 code complete — pending in-game check | v0.5.0. plugin-api 0.7.0 (`Target.geckolib: GeckolibFacts`), MSM mcdoc for entities, Bedrock geometry and animations with `play_animation`, `msm_runtime` 0.5 (`MsmEntity`, six goal types, spawn eggs, natural spawns, GeckoLib 5.5.7 bridge and client entrypoint; 78 JUnit tests and 38 GameTests in `./gradlew build`, also with `-PwithoutGeckolib`), `@msm/plugin-entities` (`msm:entity`) and `@msm/plugin-models-anim` (`msm:geo_model`, `msm:animation`; 58 kinds in all), Blockbench import in `@msm/interop` (4.x and 5.x) as a host importer, Entity Studio, own WebGL geo preview with playback, content jar nesting GeckoLib (downloaded once, SHA-512 checked), Custom mob starter, 112 templates, 12 starters and 66 examples, `fixtures/sample-mob/` with SHA-256 golden and the CI headless server check (runtime and GeckoLib nested); e2e `entities-path` (nine specs); ADRs 0028–0030. Tests: 17 packages, 2,245 passed (2 skipped) in the clean-worktree run, e2e 9/9 (46.3 s), 78 JUnit and 38 GameTests. Sizes: renderer 6.1 MB of 8.0 MB, app.asar 13.4 MB of 25 MB, main `index.js` 517.4 kB. Untagged: released through `release.yml` with the user's go-ahead. Manual in-game checks (Phases 1–5) pending. |
| 2026-11-05 | Phase 6 code complete — pending in-game check | v0.6.0. plugin-api 0.8.0 (`FabricFacts.gradle`, `Target.javaProject`, the `typescript` language), `msm_runtime` 0.6 (Rhino 1.9.2 nested, `scripting/` with script API v1: nine events, `msm.actions.define` and the `run_script` action, `msm.schedule`, relative `require`; sandbox and 2000 ms budget; 90 JUnit tests and 60 GameTests in `./gradlew build`, also with `-PwithoutGeckolib`), `@msm/plugin-scripting` (`msm:script`; 59 kinds in all) with the script API JSON and generated typings, TypeScript to ES5 transpilation and checking in main (ADR 0031 replaces esbuild), Script Studio with Monaco TypeScript, `java-project` eject with the 26.3 Java generator and the Export Java project dialog, Scripted ore starter, 116 templates, 13 starters and 69 examples, `fixtures/sample-script/` with SHA-256 golden and the CI headless server check, ejected `sample-mod` and `sample-mob` built in CI and the parity GameTests (11 + 7) passing on content and ejected jars; e2e `scripting-path` and `eject-path` (eleven specs); ADRs 0031–0034. Tests: 18 packages, 2,461 passed (5 skipped) in the clean-worktree run, e2e 11/11 (1.1 min), 90 JUnit and 60 GameTests, CI parity 4/4 runs. Sizes: renderer 12.9 MB of 16 MB, app.asar 23.9 MB of 25 MB, main 11.0 MB (`index.js` 616.3 kB, lazy `scripting-engine` 3.7 MB). Untagged: released through `release.yml` with the user's go-ahead. Manual in-game checks (Phases 1–6) pending. |
| 2026-11-06 | v0.7.0 — AI helper, the Creator, armour, gear, weapons and consumables, plus Phase 7 work so far | One combined release (the planned 0.8.0 folded in). plugin-api 1.2.0 (tarball attached to the release), `@msm/ai` with `@anthropic-ai/sdk` 1.1.0 (main only), AI helper (key in `safeStorage`, chat and build modes, changeset review, limits and cost), the Creator (twelve flows, live preview, kept-edits reopen, Update with undoable texture bytes), `msm:armor`, custom tool materials, `msm:consumable`, `msm:ranged_weapon`, `msm:shield`, `msm:death_protection`, `msm:components`, `apply_effect`, spears, maces, horse and wolf armour, starter wizards, third-party plugins in sandboxed workers under `msm-app://`, the second target `mc-26.4` (`26.4-snapshot-7`) with Upgrade project target and per-target runtime jars, the docs site; 61 kinds, 125 templates, 24 starters, 71 examples; ADRs 0035–0045 accepted. Tests: 21 turbo tasks, 3,902 passed (42 skipped); e2e 15 tests in 13 spec files (1.5 min; `ai-path` 8.6 and 6.4 s, `creator-path` 8.6 and 2.8 s); `./gradlew build` green for 26.3 and 26.4 (78 required GameTests); smoke, `stage-runtime --require` (two 0.7.0 runtime jars), `dist:dir`, `smoke:packaged` and the site build pass. Sizes: renderer 13.3 MB of 16 MB, app.asar 30.1 MB (31,595,724 bytes) of 32 MB, main 16.8 MB (`index.js` 767.6 kB), unpacked 307.3 MB. Untagged: released through `release.yml` with the user's go-ahead. Manual in-game checks (Phases 1–6 and 0.7.0) pending. |
| 2026-11-06 | Phase 7 — 1.0 code complete, release pending the user's go-ahead | v1.0.0 prepared (app and `mod_version` 1.0.0; plugin-api stays 1.2.0). Since 0.7.0: e2e `plugins-path` and `targets-path` (15 spec files, 19 tests), guide pages `plugins.md` and `targets.md`, the plugin-only data pack fix, the Windows CI job `windows-plugin` with the drive-letter fix for external plugin builds, plugin exporters under More exports. Exit criteria by CI proxy: two targets in `builtInTargets` with every per-target test green; runtime jars built and GameTested for both versions in the `engine-mod` matrix; server checks for both; the sample plugin loaded, used and refused in `plugins-path`; the docs site built on every push. 61 kinds, 125 templates, 24 starters, 71 examples (unchanged). Clean-worktree run (983388b and the What's New fix): 21 turbo tasks, 3,907 passed (42 skipped); e2e 15 spec files, 19 tests (1.7 min); smoke, `dist:dir`, `smoke:packaged` and check-size pass; the Gradle builds, server checks, parity runs and the Windows plugin build run in CI (no JDK in the session container). Sizes: renderer 13.3 MB of 16 MB, app.asar 30.1 MB of 32 MB, main 16.8 MB (`index.js` 767.6 kB), unpacked 303.6 MB. Not yet released: the user tests 0.7.0 or a 1.0.0 draft on Windows first. Manual in-game checks (Phases 1–6, 0.7.0) pending. |
| 2026-11-06 | v1.0.0 released; v1.1.0 prepared | 1.0.0 published after the user's Windows test (installer, blockmap, `latest.yml`, plugin API tarball). 1.1.0: modpacks (ADR 0046), Easy and Advanced mode, sidebar search and folding, New project with the AI helper, the live preview beside the form (items, blocks, armour with a parts list, recipes), texture painting (ADR 0047), bow and crossbow pull, external `supports`, plugin API 1.3.0. Release pending the user's Windows test. |
| 2026-11-07 | Pictures, screenshots and skins | ADR 0048: Picture to texture (paste, drop or choose; crop, scale, background, colours), player skins on the Custom mob (overlay layer, legacy layout, slim arms), screenshots for the AI helper; also New texture…, better placeholder art and an Easy-mode e2e. Prepared as v1.2.0 (app and `mod_version` 1.2.0); release pending the user's Windows test, after 1.1.0. |
| 2026-11-07 | v1.3.0 prepared | ADR 0049 (Music disc song files; plugin API 1.4.0 `audio` parameters), ADR 0050 (passthrough data pack warning, `ItemFacts.vanillaTools` in the Creator's Stats, optional `defense.body` for horse and wolf armour); app and `mod_version` 1.3.0. Release pending the user's Windows test, after 1.1.0 and 1.2.0. |
| 2026-11-13 | 1.4.0 prepared: custom status effects and throwables | ADRs 0055 (`msm:effect`, Effect Studio, `damage`/`heal` actions, script `hasEffect`/`effectLevel`/`removeEffect`/`ActionEvent.other`) and 0056 (`msm:throwable` item component, `msm_runtime:thrown_item`, dispensers), plugin API 1.6.0, the Creator groups Magic (Status effect) and Gear (Throwable), Java eject for both (`ModEffects`, `ThrownItemEntity`), AI helper knowledge, sample mod and script additions. Also in 1.4.0: Dimension flow, launch and real pushes, Wishlist, picture options, texture drag and drop, the feature-order fix (different steps are a warning), the Music disc `sound_id` fix and the eject `Actions.java` fix. 62 kinds, 129 templates (resourcepack 15, datapack 56, structures 9, worldgen 21, blocks-items 18, models-anim 3, entities 3, scripting 4), 27 starters, 73 examples. Tests (`turbo run test --force --continue`, 21 tasks): 20 tasks pass with 4,234 tests (45 skipped); `@msm/plugin-scripting` passed 44 of 48, the four failures coming from the plugin API 1.7.0 work in progress in the same worktree, not from 1.4.0; GameTests 97 runtime (78 plus 9 effect plus 10 throwable) and 28 sample-mod parity as reported by the runtime and parity briefs (CI is the check). Prepared, not built: the release build waits for the user's Windows test of the 1.1.0–1.3.0 drafts; in-game checks in `fixtures/sample-mod/README.md` (Effects and throwables). |
| 2026-11-14 | Runtime fixes and sounds | ADRs 0057 (project sound events registered from `sounds.json`, mob sounds, kind-aware sound ids), 0058 (step events carry the stepper, script commands as an entity or at a position, cancel resync) and 0059 (block shapes and see-through blocks: `msm:shape`, Block Studio Shape section, presets, Half block, Plant (cross) and Glass-like block templates, two warnings) accepted; plugin API 1.7.0 (`JavaProjectInput.soundEvents`) and 1.8.0 (villager trade folders, biome and loot additions, compost providers); also the Villager trade Creator flow and the `villager_trade` and `trade_set` kinds. 65 kinds, 136 templates (resourcepack 15, datapack 60, structures 9, worldgen 21, blocks-items 21, models-anim 3, entities 3, scripting 4), 28 starters, 76 examples. Tests (`turbo run test --force --concurrency=4`, 21 tasks, all successful): 4,417 passed (47 skipped); runtime 130 GameTests per variant (26.3, 26.3 without GeckoLib, 26.4) and 231 JUnit; parity: sample mod 44, sample mob 8, sample script 3 (five CI parity runs), as reported by the runtime and parity briefs (CI is the check). In-game checks in `fixtures/sample-mod/README.md`, `fixtures/sample-script/README.md` and `fixtures/sample-datapack/README.md`. |
| 2026-11-14 | Adding to vanilla content, triggers and saved data | ADRs 0060 (biome and loot additions, fuel and compost, ore that generates by default, villager trades), 0061 (ten more triggers, tick limiter; mob events run `run_function` as the mob when no player is involved) and 0062 (persistent script data, `Entity.data` and `msm.storage`) accepted; plugin API 1.8.0; kinds `msm:biome_addition` and `msm:loot_addition`, World addition and Extra drops Studios, Triggers in the Events editor, Java eject for all of it, guide page `adding-to-vanilla.md`. 67 kinds, 141 templates (resourcepack 15, datapack 60, structures 9, worldgen 21, blocks-items 26, models-anim 3, entities 3, scripting 4), 29 starters, 82 examples. Tests (`node_modules/.bin/turbo run test --force --concurrency=4`, 21 tasks, all successful): 4,655 passed (48 skipped); runtime 165 GameTests per variant (26.3, 26.3 without GeckoLib, 26.4) and 315 JUnit; parity: sample mod 59, sample mob 10, sample script 4; CI also runs a two-run restart of the sample script server and the vanilla data pack check (`tools/run-fabric-server/vanilla-datapack.ts`), as reported by the runtime and parity briefs (CI is the check). B243 (real chunk-generation check) stays in reserve. In-game checks in `fixtures/sample-mod/README.md`, `fixtures/sample-mob/README.md`, `fixtures/sample-script/README.md` and `fixtures/sample-datapack/README.md`. |
| 2026-11-14 | Potions, data kinds and Script API 1.1 | ADRs 0063 (`msm:potion` registered after effects and before blocks and items, brewing recipes as data, Potion Studio, Make a potion, Java eject `ModPotions`; vanilla packs leave potions out with `blocks-items.potion-needs-jar`, finding P8), 0064 (fifteen data kinds, eight tag kinds, `minecraft:atlas` and `minecraft:font`; `wolf_sound_variant` and `trial_spawner` dropped until the vendored mcdoc is re-synced) and 0065 (Script API 1.1: inventory, equipment, item components, XP, food, game mode, titles, boss bars, typed damage, raycast, cross-dimension teleport, six events; `entity.damaged` after armour and on killing blows) accepted; plugin API 1.9.0; Creator flows Potion, Mob skin and Goat horn; ADR 0066 (vanilla pack safety) proposed and in progress. 93 kinds, 151 templates (resourcepack 16, datapack 65, structures 9, worldgen 21, blocks-items 28, models-anim 3, entities 3, scripting 6), 32 starters, 112 examples (counted from the plugins' contributions). Runtime 193 GameTests per variant (the local 26.3 run reports "All 193 required tests passed"; the source has 192 `@GameTest` methods, the same offset of one as at earlier closes) and 334 JUnit; parity: sample mod 68 (44 plus 15 additions plus 9 potions), sample mob 10, sample script 15. Test totals of a clean-worktree run are for the main session; CI is the check. In-game checks in `fixtures/sample-mod/README.md`, `fixtures/sample-script/README.md` and `fixtures/sample-datapack/README.md`. |
| 2026-11-14 | Block types, crops, saplings and trees | ADRs 0067 (a `type` field on `msm:block` with 17 types: pillar, horizontal, directional, slab, stairs, wall, fence, fence gate, door, trapdoor, button, pressure plate, pane, crop, sapling, leaves; `msm:flammable` with a 26.4 reflection seam, `msm:strippable` through `UseBlockCallback`), 0068 (crops with stages and seeds under `item.id`, saplings growing project trees, leaves with decay and the runtime's first client block hook, the leaf tint; the Tree Studio) and 0069 (Creator flows Wood set, Stone set, Crop and Tree) accepted, and ADR 0066 (vanilla pack safety) accepted with CI loading every library project's vanilla data pack on both targets; plugin API 1.10.0 (`TargetFacts.blocks`); guide page `block-types-and-plants.md`. 93 kinds, 169 templates (resourcepack 16, datapack 65, structures 9, worldgen 22, blocks-items 45, models-anim 3, entities 3, scripting 6), 36 starters, 118 examples, 64 placeholder patterns. Runtime 239 GameTests per variant (238 `@GameTest` methods) and 414 JUnit; parity: sample mod 83 (44, additions 15, potions 9, block types 15), sample mob 10, sample script 15. Clean-worktree run (c015dcb): lint, typecheck, 21 of 21 test tasks (6,351 TypeScript tests), build, `dist:dir`, check-size (`app.asar` 31.6 of 32.0 MB) and e2e 41 of 41 green; runtime 361 GameTests per variant and 553 JUnit; parity sample machines 19 on the 26.3 content and ejected jars and the 26.4 content jar. In-game checks in `fixtures/sample-mod/README.md` ("Block types and plants"). |
| 2026-11-14 | Mob expansion | ADRs 0070 (a `base` field picking `PathfinderMob`, `TamableAnimal` or `Monster`; `fly`, `swim` and `amphibious` movement; `msm:ranged_attack` with the runtime's own ranged goal; tempt, panic and leap goals; animal and water spawn rules), 0071 (`msm:tameable`, `msm:breedable` with babies, `msm:rideable` with saddles, `msm:variants`, `msm:boss_bar`; tame before breed as wolves and cats), 0072 (the runtime's built-in vanilla renderer reading the project's geo and animation files, so mobs need no GeckoLib and work on 26.4; GeckoLib babies scaled by the runtime) and 0073 (preset models, six Creator flows Pet, Farm animal, Mount, Flying mob, Water mob and Boss, seven templates) accepted; plugin API 1.11.0 (`TargetFacts.entities`); Entity Studio Kind of mob and seven sections; guide page `mob-behaviours.md`; `fixtures/sample-creatures`. 94 kinds, 177 templates (resourcepack 16, datapack 66, structures 9, worldgen 22, blocks-items 45, models-anim 3, entities 10, scripting 6), 42 starters (30 Creator flows), 125 examples, 64 placeholder patterns. Runtime 309 GameTests per variant (26.3, 26.3 without GeckoLib, 26.4) and 488 JUnit; parity: sample mod 83, sample mob 10 (now also on 26.4), sample script 15, sample creatures 12 (26.3 content, 26.3 ejected, 26.4 content). `app.asar` 31.3 of 32 MB. Test totals of the clean-worktree run are the main session's. In-game checks in `fixtures/sample-creatures/README.md` and `fixtures/sample-mob/README.md`. |
| 2026-11-14 | Containers and machines | ADRs 0074 (`msm:container` on `block`, `pillar`, `horizontal` and `directional`: chest rows, hopper, dispenser and holder layouts through vanilla menus, keep contents with the shulker box menu, hoppers, comparators, `open` state and sounds, loot tables; one block entity type per block), 0075 (`msm:machine`: the furnace's three slots, `fuel`, `redstone` or `always` power, one recipe type and serialiser per machine under its block id, vanilla cooking types, `lit`, experience, a server-side furnace menu subclass; machine recipes left out of vanilla packs, F22 confirmed) and 0076 (Block Studio Inventory section, Creator flows Storage crate and Machine, eight templates, three examples, Script API 1.2 `World.getContainer`, AI helper knowledge) accepted; plugin API 1.12.0 (`BlockFacts.containerSounds`, `machineRecipeTypes`); Java eject of all of it; guide page `containers-and-machines.md`; `fixtures/sample-machines`. 94 kinds, 185 templates (resourcepack 16, datapack 66, structures 9, worldgen 22, blocks-items 53, models-anim 3, entities 10, scripting 6), 44 starters (32 Creator flows), 128 examples, 64 placeholder patterns. Runtime 361 GameTests per variant (26.3, 26.3 without GeckoLib, 26.4; one more manual-only) and 553 JUnit; parity: sample mod 83, sample mob 10, sample script 15, sample creatures 12, sample machines 19 (26.3 content, 26.3 ejected, 26.4 content). `app.asar` 31.5 of 32 MB. Test totals of the clean-worktree run are the main session's. In-game checks in `fixtures/sample-machines/README.md`. |
| 2026-11-14 | Custom portal blocks | ADRs 0077 (block type `portal`: a frame of a block or tag lit by an igniter or the `light_portal` action, `MsmPortalBlock` on vanilla's `Portal` interface with no client code, Mixin or seam, our own per-level index `msm_runtime:portals` instead of POI types, travel with scale, linked or built exits, surface arrival, cooldown and `on_travel`; Java eject) and 0078 (Block Studio Portal section, Creator flow Portal and the Dimension flow's portal answer, three templates, the Two-way sky portal example, AI helper knowledge, `fixtures/sample-portals`) accepted with findings (F20 false on every GameTest server, so trips into project dimensions are checked on dedicated servers only), and ADR 0079 (vendored target data compacted, B329) accepted; plugin API 1.13.0 (`BlockFacts.portal`); guide page `portals.md`. 94 kinds, 188 templates (resourcepack 16, datapack 66, structures 9, worldgen 22, blocks-items 56, models-anim 3, entities 10, scripting 6), 45 starters (33 Creator flows), 129 examples, 66 placeholder patterns. Runtime 400 GameTests per variant (26.3, 26.3 without GeckoLib, 26.4) and 610 JUnit; parity: sample mod 83, sample mob 10, sample script 15, sample creatures 12, sample machines 19, sample portals 13 (26.3 content, 26.3 ejected, 26.4 content). `app.asar` 26.9 of 32 MB. Test totals of the clean-worktree run are the main session's. In-game checks in `fixtures/sample-portals/README.md`. |
| 2026-11-14 | Custom particles | ADRs 0080 (kind `msm:particle`: option-less `FabricParticleTypes.simple` types registered after sound events, frames in the particle atlas, `MsmParticle` and `MsmParticleProvider` on Fabric's `ParticleProviderRegistry` with no Mixin or seam, curves in the pure `ParticleLook`; `spawn_particle` options objects for vanilla dust, block and item particles, `motion`, `force` and a `count` cap of 1000; block component `msm:ambient_particles`; `dimension_type` and `timeline` fatal in vanilla data packs; Java eject) and 0081 (Particle Studio, Ambient particles section, "Spawn particle" kinds, Creator flow Particle, four templates and a resource pack retexture template, three examples, four placeholder patterns, AI helper knowledge, the headless client GameTest route, `fixtures/sample-particles`) accepted with findings; plugin API 1.14.0 (`TargetFacts.particles`; the code is at 1.15.0 with the Rules batch); Script API 1.3 (`World.spawnParticle` options, "Since runtime 1.5.1"); guide page `particles.md`. 96 kinds, 193 templates (resourcepack 17, datapack 66, structures 9, worldgen 22, blocks-items 60, models-anim 3, entities 10, scripting 6), 46 starters (34 Creator flows), 132 examples, 70 placeholder patterns, counted from the plugins' contributions at e9ce3c9 without the in-progress Rules plugin (1 kind, 6 templates). Runtime GameTests per variant 400 before the batch and 429 after it (26.3, 26.3 without GeckoLib, 26.4); 440 in the sources at close with the Rules batch's Script API 1.4 (6) and dev mode (5) tests; JUnit 610 to 685 (691 at close with the Rules batch's `DevFilesTest`); client GameTests on both versions in CI; parity: sample mod 83, sample mob 10, sample script 15, sample creatures 12, sample machines 19, sample portals 13, sample particles 12 (11 on the 26.3 content, 26.3 ejected and 26.4 content jars, plus 1 script test on the content jars). `app.asar` 26.9 of 32 MB after B354. Test totals of the clean-worktree run are the main session's. In-game checks in `fixtures/sample-particles/README.md`. |
| 2026-11-14 | Rules, Very easy mode and one-click Play (1.5.1 draft) | ADRs 0082 (Rules: the kind `msm:rules` with sentence cards of 43 triggers, 16 conditions, 36 steps and 9 values, logic nested 3 deep, counters; compiled at lowering time by the project expander `msm.rules.expand` into one event per subject and trigger, plain rules as format actions and the rest as one generated TypeScript script per book; Rule book Studio, ThingPicker, the Rules section in four Studios, "From rules" and "Turn into rules"; six templates, two examples, AI helper knowledge; plain rules ejected, rules with logic listed), 0083 (Very easy: a third mode for new installs with Home, 13 tiles, My things, Things to fix in plain words for 125 codes, name-only New, Share my mod) and 0084 (Play, the managed Prism instance, the `msm-dev/` files, the runtime's dev mode on the integrated server and its client hooks on Fabric events, the flat test world with chests, Reload in place, reopen or Restart needed with reasons, Restart in one click) accepted with findings; plugin API 1.15.0 (`projectExpanders`, `TargetFacts.dev`), Script API 1.4 ("Since runtime 1.5.1", as all of 1.1 to 1.4). 97 kinds, 199 templates (resourcepack 17, datapack 66, structures 9, worldgen 22, blocks-items 60, models-anim 3, entities 10, scripting 6, rules 6), 46 starters (34 Creator flows), 134 examples, 70 placeholder patterns, counted from the plugins' contributions at 2c0a7f2. Runtime 440 GameTests per variant (26.3, 26.3 without GeckoLib, 26.4; the batch added 11: Script API 1.4 6, dev mode 5), 704 JUnit (691 plus `DevWorldSettingsTest` 5 and `DevClientFilesTest` 8, as reported; corpus cases are dynamic), client GameTests `MsmDevClientGameTest` on both versions; parity sample rules 8 (3 plain on the 26.3 content, 26.3 ejected and 26.4 content jars, 5 script on the content jars), with sample mod 83, sample mob 10, sample script 15, sample creatures 12, sample machines 19, sample portals 13, sample particles 12. e2e 27 spec files (26, plus `tryit-path` of Try it slice 1); B379's whole suite passed 48 tests in 6.4 minutes. `app.asar` 27.4 MB after B378 and 27.6 MB of 32 with Try it slice 1 (B390), renderer 15.0 of 16 MB. CI run 569 green on 0e14663 (all jobs, both engine-mod versions). Built as the 1.5.1 draft release with everything since 1.3.0 (the v1.5.0 tag on 47ad42c has no release: its build was cancelled for the Reload `pack.mcmeta` fix). In-game checks in `fixtures/sample-rules/README.md`. |
| 2026-11-15 | Vehicles and the client side | ADRs 0088 (the runtime's first networking channel `msm_runtime:key_v1` and `hud_v1`, `msm:key_bind` in vanilla's Controls screen, `InputGuard` at 20 packets a second with a burst of 40, runtime keys R, V, H and Left Alt), 0089 (`msm:hud`: text, bars and icons at ten anchors from script data, scores, the ridden vehicle, the player or actions; the vehicle dashboard; actions `show_hud`, `hide_hud`, `set_hud`), 0090 (`msm:vehicle` on `VehicleEntity`: five movement modes moved by the driver's client and checked by the server, fuel, health and repair, storage, paint, weapons through a shared `Projectiles`, a turret, the horn, the `explode` action, the runtime's own renderer) and 0091 (Vehicle, Key bind and HUD Studios, the Car, Tank, Plane and Boat flows, the Very easy tile "Make a vehicle", Try it vehicles, keys and HUD, tests) accepted with findings at close B432; plugin API 1.16.0 (`TargetFacts.controls`, `vehicles`); Script API 1.5 ("Since runtime 1.5.1"); guide pages `vehicles.md` and `keys-and-hud.md`; `fixtures/sample-vehicles`. The batch added 3 kinds, 14 templates (entities 8, controls 6), 4 starters (all Creator flows) and 4 examples. Counts from the merged runs, with vanilla parity 2 batch 1 merged beside it: runtime 663 GameTests per variant (26.3, 26.3 without GeckoLib, 26.4) as of B455 and about 1036 JUnit; client GameTests `MsmControlsClientGameTest` and `MsmVehicleClientGameTest` on both versions; parity sample vehicles 15 on both content jars (no ejected run); e2e 34 spec files, 59 of 59 tests passing in B427's full run (8.7 minutes); renderer 15.8 of 18 MB and `app.asar` 28.6 of 32 MB (B429). Contributions at 3d29dc4 (both batches): 102 kinds, 241 templates, 57 starters (45 Creator flows), 161 examples, 70 placeholder patterns. In-game checks in `fixtures/sample-vehicles/README.md`. |
| 2026-11-15 | Vanilla parity 2, batch 1: vanilla blocks and everyday parity | ADRs 0094 (twenty block types: bed, cake, berry bush, tall plant, ladder, torch, lantern, chain, sign, hanging sign, potted plant, candle, sea pickle, vine, carpet, layers, rod, stem, cocoa, scaffolding, 38 in all; companions `<path>_wall` and `<path>_attached`; signs with their own unregistered wood type and edit-screen pictures; `msm:waterloggable`; `msm:weathering` and `msm:waxable` through vanilla's own `changeOverTime`), 0095 (`msm:item_inventory` bags with the `BagGuard` against duplication, `msm:bundle`), 0096 (`msm:command`, `msm:creative_tab`, the runtime's first two Mixins `BlockItemPlaceMixin` and `ServerExplosionMixin`, Script API 1.6, Rules for placing, explosions, commands, riding and facing) and 0097 (vanilla's feature order as a target fact, `tools/sync-feature-order`, three worldgen warnings) accepted with findings at close B468, ADR 0101 for batch 1; plugin API 1.17.0; guide page `commands-and-tabs.md`; `fixtures/sample-vanilla-blocks`. The batch added 2 kinds (102 with vehicles' 3), 28 templates (blocks-items 25, scripting 3), 7 starters (all Creator flows) and 7 examples. Counts from the merged runs (B455 to B465; the close was not re-run): runtime 663 GameTests per variant (26.3, 26.3 without GeckoLib, 26.4); client GameTest `MsmVanillaBlocksClientGameTest` on both versions; parity sample vanilla blocks 29 on both content jars (21 plus 8 for scripts and rules) and 21 on the 26.3 ejected jar; sim 539 tests (B463); e2e 34 spec files, 55 passed in B465's full run (`launchers-path` failed once and passes alone); renderer 15.5–15.6 of 18 MB and `app.asar` 28.2 of 32 MB at B452 and B460 (28.6 and 15.8 after the vehicles' B429). Contributions at 78adc90 (both batches): 102 kinds, 241 templates, 57 starters (45 Creator flows), 161 examples, 70 placeholder patterns. In-game checks in `fixtures/sample-vanilla-blocks/README.md`. |
| 2026-11-21 | Vanilla parity 2, batch 2: villagers, fluids and skies | ADRs 0098 (`msm:trader` on any mob base through vanilla's merchant menu, every mob body a `Merchant`, levels, restock twice a day, `on_trade`; `msm:villager_profession` with a project job site, its POI type under the profession's id through the `PoiTypes` seam, `PoiHelper` on 26.3 and reflection on 26.4; `msm:storage` with storage bodies only for mobs that have it; `msm:shoulder_riding` as a perch, one per player), 0099 (`msm:fluid` with its liquid block and bucket, two fluids on 26.3 and one on 26.4 behind the `MsmFluid` seam, the 26.4 `EntityFluidMixin` with three injections added by `MsmMixinPlugin`, pictures read from the mod's own block model), 0100 (the Dimension Type Studio, the Dimension flow's "Give it its own sky and rules", five dimension type validators) and 0101 in full (the Trader, Storage and Shoulder sections with the trade editor, the Profession and Fluid Studios, the Wandering merchant, Village job and Fluid flows, the Mount and Pet answers, the tile "Make a trader", Try it's merchant mock-up, fluids and sky) accepted with findings at close B485; plugin API 1.18.0; guide pages `villagers-and-traders.md` and `fluids.md`; `fixtures/sample-villagers-and-fluids`. The batch added 2 kinds (104), 8 templates (249), 3 starters (60, 48 Creator flows) and 3 examples (164). Counts from the merged runs (B474 to B484; the close did not re-run them): runtime 705 GameTests per variant (26.3, 26.3 without GeckoLib, 26.4) and about 1093 JUnit; client GameTest `MsmFluidClientGameTest` on both versions; parity sample villagers 15 on both content jars (no eject); sim 552 tests; app 2404 tests; e2e 36 spec files (`trader-path`, `fluid-path` and `tryit-path` 8 passed); renderer 16.2 of 18 MB (B483), `app.asar` last measured 28.8 of 32 MB (B471). In-game checks in `fixtures/sample-villagers-and-fluids/README.md`. |
| 2026-11-21 | Try it, the in-app test area (and Surprise me) | ADRs 0085 (Try it: a 48 by 48 by 32 preview over `@msm/sim` from the lowered files; blocks, the player, mobs that wander, particles, portals, triggers and actions, "What happened", sounds and mock-up screens; scripts in a sandboxed `blob:` worker with a 2-second stop and no `unsafe-eval`, logic rule steps through instrumented generated scripts; the vehicles, keys, HUD, twenty block types, traders, fluids and sky lines of the other batches), 0087 (Grid, Flat world, Quick world and From my world, a read-only area of a 1.18+ Overworld save) and 0086 (Surprise me, Pick for me, Home's grouped tiles) accepted with findings at close B403; plan deleted, facts T1–T16 and limits L1–L24 in ADR 0085. `fixtures/sim-parity`: 63 scenarios, 65 GameTests, 127 sim tests on both targets, no sim bug found; sim 601 tests at the close; `tryit-path` 7 tests. Slices 1 and 2 in the 1.5.1 draft, the rest in the 1.5.2 draft; awaiting the user's checks on Windows. |
| 2026-11-22 | Minecraft-style art (ADR 0092 option B) | ADR 0092 accepted with findings at B502 (D6–D17; option A not chosen and its code removed): the generator in `@msm/plugin-library` `art/` with 80 recipes (32 blocks, 39 items, 4 worn layers, the effect icon, 4 particles), hue shift 12, `checkArtRules` and 92 goldens, box skins with five coats, even coats for vanilla variants; every flow, starter and example drawn (349 PNGs changed once, 13 pinned hashes); the Draw dialog on every picture field, Draw frames…, New texture from a drawn picture, Draw a skin; `create_texture` recipes and AI pictures on the same ramps (ADR 0093 D4 amended); Try it's drawn terrain; e2e `art-path` (37 spec files); guide page `pictures.md`. Tests at the close (B502's runs in its worktree): library 1919 (45 skipped), exporters 1643 (119 skipped), AI 100, app 2518 in 264 files. Sizes: `app.asar` 29.2 of 32 MB, renderer 16.3 of 18 MB. Unreleased (after the 1.5.2 draft); the user's look pending. |
| 2026-11-22 | Vanilla parity 3, batch 1 (plants, pots, sounds and storage) | ADRs 0103–0106 accepted with findings at B523, ADR 0112 for batch 1 (B503–B522): five block types (`growing_plant`, `column_plant`, `multiface`, `dripleaf`, `flower_pot`; 43 in all) with companions; weathering on 17 types and containers, lightning scraping project blocks with no Mixin; waterlogged containers and machines, double chests, per-player chests, ageing containers keeping contents; `block_sounds`, any vanilla sound type, own set types, `msm:flattenable`, `msm:tillable`, kind `msm:vanilla_block_rules`; seven data kinds and three resource pack kinds (115 kinds); plugin API 1.19.0; seven Creator flows; Try it's Lightning tool; `fixtures/sample-plants-and-storage` (parity 22 on both content jars, 20 on the 26.3 ejected jar); e2e `plants-path` and `storage-2-path` (39 spec files); guide page `sounds.md`. Totals at the close (B523, clean worktree at 4ede504): 12,754 tests in 24 packages (app 2560, library 2117, exporters 1801, blocks-items 1081, sim 655), 771 GameTests per variant, 1228 JUnit; `app.asar` 29.8 of 32 MB, renderer 16.7 of 18 MB. Unreleased; the in-game checks pending. |
| 2026-11-22 | Vanilla parity 3, batch 2 (villagers, mobs, fluids, commands and the eject) | ADRs 0107–0111 accepted with findings at B544 and ADR 0112 in full, with the plan's fact table H1–H16 and limits N1–N26 and their outcome (B524–B543, the `open_dialog` action, B537b, eject 2c; plan deleted): trader reputation, demand and work sites, project beds as villager homes, kind `msm:villager_type`; fluid mixing, cauldrons and bottles with no Mixin; fish buckets, both shoulders, `hover` and `phase` movement, six habit goals and the ridden dash; boats and chest boats as vanilla's own entity types and renderers; 44 command argument types, kinds `msm:game_rule` and `msm:stat`, hand-ordered tabs, the action `open_dialog`, six events through five read-only Mixins and Fabric's sleep events; Script API 1.7 ("Since runtime 1.5.3"), plugin API 1.20.0; Rules at 62 triggers, 47 steps, 21 conditions, 14 values; the Villager look, Game rule and Statistic Studios, the Bucket, Habits and Boat sections; flows Villager look and Game rule; the 26.3 eject of vanilla parity 2 batch 2 and of this batch (only key binds, HUD elements, vehicles and scripts stay out); guide page `boats.md`; `fixtures/sample-mobs-and-commands`. Counts from the merged runs (the close changed only docs and re-ran no suite): 118 kinds, 293 templates, 69 starters (57 Creator flows), 195 examples, 98 art recipes; runtime 842 GameTests per variant (26.3, 26.3 without GeckoLib, 26.4), 1350 JUnit at B527; client GameTest `MsmMobs2ClientGameTest` on both versions; parity sample mobs and commands 31 on the content jars of both versions and 26 on the 26.3 ejected jar, sample villagers 15 of 15 and sample plants and storage 22 of 22 on their ejected jars; app 2610 tests (B538), exporters 1921; e2e 43 spec files with the Showcase's; `app.asar` 30.5 of 32 MB and renderer 17.2 of 18 MB after the Showcase's B569. In the 1.5.3 test build (built from a4b807f) but for eject 2c and B541 to B543. In-game checks in `fixtures/sample-mobs-and-commands/README.md`. |
| 2026-11-22 | Showcase with live clips (ADR 0118) | ADR 0118 accepted with findings at B572 (B565–B572; reserve B573 not run; plan deleted, facts W1–W18, limits U1–U13 and answers Z1–Z13 in the ADR): ten cards headed **See what you can make** on Very easy's Home (both states, folding once the mod has things), in the New project dialog and in the Examples detail pane, with the palette entry and the setting **Play showcase clips**; clips drawn live by Try it's renderer from the examples' lowered files through a typed clip format and a tick-stepped, silent `ClipPlayer` (`app/src/renderer/src/showcase/`), one live canvas at a time, drawn and taken stills, reduced motion and no-WebGL fallbacks; Make this into the Creator flow and See the example. App only (no plugin API, Script API, library or runtime change). Measured under SwiftShader on both targets: first frame 1.06 s on the first mount and 0.15–0.56 s after, 42–55 fps, no context warning and memory within 20 MB over 50 mounts. Twelve test files in `app/test/components/showcase/`, e2e `showcase-path` (43 spec files; the full run 76 tests in 14.2 min); guide page `showcase.md`. Sizes after B569: `app.asar` 30.5 of 32 MB, renderer 17.2 of 18 MB. Moved from the plan: vanilla block states are not passed to clips, the vehicle card's Make this in New project picks the Car flow, a card whose flow is not offered falls back to See the example, script state survives a loop restart. Unreleased; the user's look pending. |
| 2026-11-22 | Live world generation (ADR 0119) | ADR 0119 accepted with findings at B591 (B574–B592; reserves B593–B595 not run; plan deleted, facts WF1–WF22, limits WL1–WL18 and the spike's answers WS1–WS18 in the ADR), ADR 0118 amended for three world cards (13) and ADR 0037 for the noise settings reshape in `mc-26.4`'s `migrateFrom`; the size reserve taken on the way ([ADR 0123](adr/0123-gzipped-vendored-target-data.md)). The rule "Everything visible live" with `docs/LIVE-VIEW-AUDIT.md` (118 kinds: 42 with a live view, 67 waiting for Live views 2 to 4, 9 exempt). New package `@msm/terrain` over deepslate 0.27.2 (not forked: a pre-pass, parser and rule fronts, its own surface pass and cell grid, the types deepslate lacks, features by the data's own placement modifiers, corrections to deepslate in our own code); the jar's worldgen data in the cache (schema 4; 1,571 and 1,640 files) and plugin API 1.21.0 (`worldgen.terrainPreview`); the preview kind `worldgen_map` on all 14 worldgen kinds and `msm:biome_addition` (Biomes, Height, Side cut, Climate, Value map, Scatter, Structures, Compare with vanilla, Seen in, Seed of one of my worlds); Try it's ground My world generation; the tile Make a world with five flows, five examples and four templates (74 starters, 62 Creator flows, 200 examples, 297 templates); the Creator's Map tab and the Studios' See it on the map and Walk in it; vanilla's biome lists from the runtime's dev mode after one Play; guide page `live-world.md`. Parity: the fixture `fixtures/worldgen-parity` on 26.3 biomes 100 %, cells 99.93 %, heights exact 99.94 %, top four blocks 94.7 %, on 26.4 97.7 % (approximate layout), 99.95 %, 99.95 %, 96.1 %; vanilla's settings biomes 100 % on 26.3, cells 99.2–99.8 %, heights 97.3–100 %; the overworld's biome layout from a Play exact, the Nether 97.7 %; the End about 52 % (labelled). Times in the app under SwiftShader: first coarse picture 11–81 ms after the debounce, side cut 0.83–0.88 s, **Height 3.4–3.9 s against 2 s**, ground warm 0.3–1.1 s to the surface and 0.6–1.6 s with features (2.3 s once on a first load), an edit to new land 0.25–0.8 s. Counts from the merged runs (the close changed only docs and re-ran no suite): terrain 142 tests, app 2,919 in 309 files, sim 688, library 2,211, exporters 1,995; runtime 845 GameTests per variant; e2e 44 spec files (`worldgen-live-path`; the full run 80 tests in 14.3 min); `app.asar` 26.2 of 32 MB and renderer 17.6 of 19 MB, the plan's code about 0.37 MB of its 0.45 MB. Mostly in the 1.5.4 test build, to be cut from 9c6ba94 once CI is green there (B589's e2e and B592's biome lists came after it). The user's look and the in-game checks pending. |
| 2026-11-23 | Live views 2: data (ADR 0120) | ADR 0120 accepted with findings at B618 (B600, B601, B603–B617; B602 done ahead by ADR 0123; reserve B647 not run; batch 2's facts 2F1–2F15, spike answers 2S1–2S15 and limits 2L1–2L12 moved into the ADR; batches 3 and 4 stay in the plan). One preview kind `live_view` and a registry of lazy views in `app/src/renderer/src/liveviews/` (34 data kinds, plus 18 of today's previews wrapped for the Creator and the AI review); `@msm/sim` gains `tags/`, `predicates/`, `loot/` (9 entry and 42 function types) and the function engine with the game's own commands (62 of 70 library lines run; 10,000 commands a tick; `run_function` events); views Roll it, The odds, With and without, Try it on, the enchantment card, the advancement tab, the dialog screen, sample lines, Everything in it, function line marks with Run in Try it, block rules with Try it here; the Creator's Live tab and the AI review's See it; 25 more jar folders at cache schema 5; `fixtures/live-views` with `LiveViewsDataParityTest` (11 GameTests, both versions) and `live-views-parity.test.ts` (worst 1.83 points against the game, tolerance 2 and 3 for explosions); e2e `live-views-data-path`; guide page `live-views.md`; the AI helper's topic file (prompt budget 98,000). Audit: 76 kinds with a live view, 33 waiting, 9 exempt. Sizes: renderer 18.0 of 19 MB (stop line 18.5), `app.asar` 26.7 of 32 MB. Unreleased; the user's look pending. |
| 2026-11-23 | Game modes and maps (ADRs 0113–0117) | ADRs 0113–0117 accepted with findings at B562 (B547–B561 with B551b and the follow-ups; reserves B563 and B564 not run; plan deleted, facts G1–G22, the spike's answers Y1–Y16 and limits M1–M16 in ADR 0117). `@msm/plugin-games` with six kinds lowered only to data pack files (`msm:world_setup`, `msm:one_block`, `msm:team`, `msm:objective`, `msm:timer`, `msm:area`; 124 kinds, 12 templates); plugin API 1.22.0; void, flat and sky island world types with the start structure at the first join (or while the world generates, under Advanced); Rules at 66 triggers, 62 steps, 25 conditions and 17 values with the function bridge (`msm_signal_<ns>` through optional hook tag entries); Play my game (`msm-game-<ns>`, the dev client answering the experimental settings screen, commands on); Export as a Map… (a world zip or `.mrpack`) and builds from the test worlds; six Studios with live views and Chests and containers; eight flows under Make a game, eight game examples, three drawn recipes (82 starters, 70 Creator flows, 215 examples, 101 recipes); Try it's grounds Empty sky and One of my buildings with the games panel and `team`, `spawnpoint`, `advancement` in the function engine; `fixtures/sample-game-modes` with 7 parity GameTests on the content jar and the vanilla data pack on both versions; e2e `games-path` and `maps-path`; guide pages `game-modes.md` and `maps.md`; the AI helper's games topic (prompt budget 103,000). Audit: 82 kinds with a live view, 33 waiting, 9 exempt. Sizes: renderer 18.5 of 21 MB, `app.asar` 27.0 of 32 MB (B555). Unreleased; the in-game checks pending. |
| 2026-11-23 | AI helper 2: clarity (ADR 0125) | ADR 0125 accepted with findings at B693 (B680–B692; the later topics B617, B561, B632, the B553 merge and Try it's commands; reserves B694–B696 not run; plan deleted, findings F1–F21 with their outcome in the ADR); ADR 0041 amended (D6 modes, D7 limits, D8 the panel). One system prompt in 26 topic files under `packages/ai/src/prompt/`, pinned to the code by `ai-prompt-truth` tests (and three siblings), its budget 104,000 characters (from 96,000 in five raises, each with its line); no Chat or Build switch, the run's size from where the user started; the state line, the plan in the conversation, the tray of things with See it and cards, Show me, Undo and Put back; the three-step key card with Save and check; failures as sentences with one button; the typical cost derived (about $0.29 for a first question on Opus 5.5 at the close); Ask the helper on Things to fix; words per view mode swept for ids; e2e `ai-clarity-path`; guide pages `ai-helper.md` (rewritten) and `ai-helper-check.md`. Unreleased; the user's check with a real key pending. |
| 2026-11-23 | Live views 3: looks and sounds (ADR 0121) | ADR 0121 accepted with findings at B633 (B619–B632; reserve B646 not run; batch 3's facts 3F1–3F12, spike answers 3S1–3S12 and limits 3L1–3L12 moved into the ADR; batch 4 stays in the plan). **Play** beside every place a sound is picked or defined (25 places in `SOUND_PICKERS`, one app-level player in `app/src/renderer/src/audio/`, long sounds streamed), Minecraft's own sounds and unifont read in place from the user's asset store (`asset-index.ts`, `msm:v1:minecraft:assetObject`, never cached); the looks registry `liveviews/looks/` (32 kinds): eighteen stand-in bodies from MSM's own measurements for the mob variants, villagers and the sulfur cube (the zombie nautilus a flat sheet), paintings, banners and shields, trims on the armour figure, pots, fonts (bitmap, space and reference checked), particle sprites, waypoint styles, potions, creative tabs, effect frames, the day strip, shaders and post effects (seven translation rules; post 9 of 9 compile; MSM's own test picture), songs with their length and comparator, horn calls with their range; the Creator's Live tab for seven more flows; My things' Particles and sounds; plugin API 1.25.0 `TargetFacts.dyes`; cache schema 6 (+1,408 and +1,559 files); e2e `live-views-looks-path` and `live-views-shaders-path`; guide `live-views.md` Looks and sounds; the AI helper's topic file (prompt budget 104,000). Audit: 112 kinds with a live view, 3 waiting, 9 exempt. Sizes: renderer 18.8 of 21 MB (stop 20.5), first paint 4.7 of 6 MB (stop 5.5), through ADR 0126 and its first-paint budget. Unreleased; the user's look and the real-folder sound checks pending. |
| 2026-11-23 | Search everything (ADR 0124) | ADR 0124 accepted with findings at B673 (B650–B672 and the follow-ups "Ask the helper from search" and "Unavailable flows never hidden"; reserves B674–B676 not run; plan deleted, facts SF1–SF26 with a "Since" column, limits SL1–SL17 with their outcome and the spike's answers SQ1–SQ16 in the ADR). One offline search over flows, starters, templates, examples, Showcase cards, kinds, the mod's things, vanilla ids, Rules lines, settings, commands, the guide and Things to fix: the package `@msm/search` (trigram typos, a dictionary-aware stemmer, British and American folding, intent words, BM25F, answers from words, one behaviour clause), plugin API 1.23.0 `searchData` in every built-in plugin, layers built in about 0.1 s in a worker with 95th-centile queries under 16 ms, the panel with chips, Best matches and sections, one action per result and a live picture first, the doors (Home, the empty editor area, the toolbar, Ctrl/Cmd+K, Edit > Search…, the palette ranked by the engine), one matcher in the four filter boxes, the guide read in the app, `search_library` for the AI helper and **Ask the AI helper**, third-party search data through the sandbox, Settings > Search. 241 hand-written queries: 97.0 % first and 99.1 % in the top three on the sample mod, every bar met on both targets; e2e `search-path` and `search-keyboard-path` with no network; guide page `search.md`. In 1.5.6 (search with its doors, the AI helper's library search, one matcher everywhere); awaiting the user's look and a screen reader check. |
| 2026-12-03 | App plugins (ADR 0137) | ADR 0137 accepted with findings at B863 (B840–B862, with B870 ahead of the plan and B867's size trims; reserves B864–B866, B868, B869 not run; plan deleted, findings F1–F17, the delivery list and the open follow-ups in the ADR). Plugin API 1.31.0 and 1.32.0: fifteen app points in three tiers (commands, shortcuts, Home rows, Settings pages, Studio layouts and sections, views from a 23-node kit drawn by the host, live views, fixes, AI tools, themes, Try it tools, export steps, hooks, text), all `@experimental`; manifest version 2 with nine permissions in plain words; protocol 2 with host calls checked in the host; changesets as one undo step; main's network broker; `.msmplugin` packages pinned in `plugins.lock.json`; safe mode after two bad starts and `--safe-mode`; Settings > Plugins and Looks, Get more, links, updates, Go back, recall; the signed catalogue in `tools/community-repo/plugins/` (not open until the user's key); `@msm/plugin-kit` 0.1.0, templates, dev mode and the inspector, `fixtures/sample-app-plugin`, `fixtures/hostile-plugin`; e2e `plugins-app-path`, `plugins-safety-path`, `plugins-catalogue-path`; renderer 18.0 of 21 MiB, first paint 5.43 of 6. Awaits the user's checks. |
| 2026-12-04 | Game and map Studio, batch 2 (ADR 0132) | Batch 2 accepted with findings at B749 part 4 (B740–B749 with B867b's first-paint trim; findings, limits GL15–GL26 as found and open follow-ups in the ADR). `msm:story` (127 kinds) with the Story Studio and Story tab; the command builder, the Structure Studio's Command blocks section and the Command blocks tab, command blocks in Try it; Lobby 2 and practice players 2; Sky battles, Survival games, UHC, TNT run, Parkour, Murder mystery, Hide and seek and Build battle (twelve types, all playing as a vanilla data pack); plugin API 1.33.0; `fixtures/sample-community-games` at twelve projects with 25 parity tests on both versions and forms; e2e `game-story-path`, `command-blocks-path`, `game-types-2-path`; guide page `command-blocks.md`. From Home to a playing Hide and seek in 3 clicks and 1.5 s; `app.asar` 27.9 MB of 32. |
| 2026-12-05 | Live views 4: assembled structures (ADR 0122) | ADR 0122 accepted with findings at B645 (B634–B644 and B712; reserve B648 not run, B646 and B647 kept as follow-ups; plan deleted, batch 4's facts 4F1–4F8, spike answers 4S1–4S10 and limits 4L1–4L9 in the ADR). `@msm/terrain` `structures/`: a seeded, stepwise jigsaw assembler (rules J1–J20 observed on the real server) and 11 processor types; the jar's 1,511 structure templates in the cache (schema 7); the template pool and jigsaw structure's assembly view with Step and the refusals in words, the processor list's before and after with a swipe line; **Walk in it** in Try it and buildings at the markers on My world generation; `fixtures/structures-parity` with `StructuresParityTest` on both versions and `structures-parity.test.ts`; e2e `live-views-structures-path`; the Jigsaw structure flow in the Creator (71 flows); guide `structures.md` and `live-views.md`, the AI helper's `structures.ts` (budget 109,725). The audit: 118 of 127 kinds with a live view, none waiting. Awaits the user's look in the next test build. |
| 2026-12-06 | Game and map Studio, batch 3 (ADR 0132) | Batch 3's amendment D10 to D12 accepted with findings at B894 (B880–B893; reserves B895–B899 not run, B895 ruled out by K47; findings, the spike's answers K35–K50, limits GL27–GL44 as found, GL9 struck and open follow-ups in the ADR). `msm:main_lobby` (128 kinds): several games in one mod behind one main lobby chosen by pads, a menu, a vote or in order, held games, the Main lobby Studio with **The lobby, played as you edit**, the hub's row of games, **Add it to this mod**, **Turn this into a game**; a round hands the world back (the border, game rules, display slots, spawn points, kept chunks, summoned entities) unless `keeps` says so; Capture the flag, King of the hill, Duels and Prison, and Skyblock and One block as games (eighteen types, eight more mechanics, 30 in all, an island each); the catalogue's Try it; plugin API 1.34.0; Try it runs the spike's 908 lines with practice players 3; `fixtures/sample-community-games` at nineteen projects with 40 parity tests on both versions and forms; e2e `game-types-3-path` and `main-lobby-path` (71 spec files); 36 golden queries (97.27 % first); guide `game-studio.md`, `game-modes.md`, `try-it.md`, `maps.md`. From a mod with one game to a second game playing behind a main lobby in 3 clicks, no key presses, 0.9 s (three runs from an open Spleef mod: the catalogue at 0.06 to 0.07 s, the name dialog at 0.49 to 0.52 s, both games and the main lobby made at 0.88 to 0.94 s, King of the hill's round players drawn at 0.91 to 0.96 s; the bar is 4 clicks); `app.asar` 28.3 MB of 32. Release 1.5.19. |
| 2026-12-06 | Game and map Studio, batch 4: redstone (ADRs 0138 and 0132) | ADR 0138 and ADR 0132's amendment D13 and D14 accepted with findings at B912 (B900–B911; reserves B913–B919 not run, B913 a named follow-up; the spike's answers R1–R24, limits RL1–RL13 as found and open follow-ups in ADR 0138). A signal engine in `@msm/sim` (`redstone/`, 34 part families, every number from `TargetFacts.redstone`, measured tick for tick on 26.3 and 26.4-snapshot-7 by the spike B900); redstone in Try it (the Redstone group, **Signal strength**, **Step one tick**, parts with the game's shapes); the Redstone showroom of 25 contraptions in seven groups (Help, Home's row **Learn**, the palette, search; **Put it in a building**, **Use this in my map**, **Open in Try it**); the Structure Studio's **Run its redstone** and **Redstone in this building**; **How it starts** for command block chains, the lobby's start button and **Redstone in your map**; batch 3's small follow-ups (B903); plugin API 1.35.0 and 1.36.0; `fixtures/redstone-parity` (114 cases a version green on the game, the preview 98 of 114) in CI; 108 sim-parity scenarios; e2e `redstone-path` and `redstone-showroom-path` (73 spec files); 25 golden queries (418, 97.7 % first); guide `redstone.md`. 5 clicks, no key presses, 2.7 to 2.9 s (three runs from an open mod with one building: Help, Redstone showroom…, Put it in a building on a card, Put it here, See it in Try it; the showroom at 0.94 to 1.25 s, the dialog at 1.48 to 2.26 s, put in at 2.13 to 2.37 s, Try it drawing the building at 2.70 to 2.85 s; the bar is 5 clicks); `app.asar` 28.6 MB of 32. Release 1.5.20. |
| 2026-12-06 | Paper server plugins (ADR 0134) | ADR 0134 accepted with findings at B792 (B780–B791; reserves B793–B799 not run; plan deleted, findings F1–F25, the spike's answers P1–P18, the rules and limits L1–L10 in the ADR; ADR 0113 and ADR 0133 amended; DESIGN section 21). Paper as a second host of a target: `Target.paper` (plugin API 1.37.0, mc-26.3 build 273, none for 26.4); `engine-paper/` (`msm_paper`, Paper's API only: the pack and commands at bootstrap, the five games extras: real-time ban, block protection, no death screen, chest menus, a world put back in place); `@msm/exporters/paper-plugin` (one jar per mod, Fabric-only things refused by name); Export as a Paper plugin with the card **What your server gets**, the hub's pill and the five settings under More options; Play with friends' local Paper server joined with no mods (`ServerKind` `paper`, bStats off); `tools/run-paper-server` with stand-in players and `.github/workflows/engine-paper.yml` (sample game modes 64 of 64; the 40 community checks replayed on Paper: 21 rounds green, 19 tick readings); e2e `paper-path` (74 spec files); guide page `paper.md`. `app.asar` 28.7 MB of 32, first paint 5.4 MB of 6. Released in 1.5.21. |
| 2026-12-06 | Block picture quality and Blockloom only (ADRs 0140 and 0141) | ADRs 0140 and 0141 accepted with findings at B949 (B940–B948, B960–B964 and B949a; reserves B950–B959 and B965–B969 not run; plan deleted, its facts, wave order, inventory I1 to I26 and notes in the ADRs; ADR 0092's drawing superseded, ADR 0135 amended). MSM's own drawer is removed (11,773 lines of TypeScript, first paint 5,730,974 to 5,658,304 bytes): Blockloom draws 16 of the 101 picture slots and the rest are placeholders of their own size with "Blockloom can't draw this yet." and the other routes; the Draw dialog draws eight variants with **I like this**, **More like these** and **Match my picture**, and the likes build **My style** (`<msmHome>/art/my-style.json`, Settings > Pictures, shareable as a file); `tools/art-quality` measures 550 cases in 8.7 s with six checks, 15 threshold groups and goldens; B945's fixes (leaves, bark, the grass side's fringe, the storage block); 21 wishlist entries U1 to U21 in `docs/reference/blockloom-upstream.md`; `create_texture` keeps its 101 ids (prompt 110,210 to 106,587 characters); e2e `picture-style-path` (eight variants in 30.8 ms in the built app); search 97.5 % first. Released in 1.5.22. |
| 2026-12-06 | World designer (ADR 0139) | ADR 0139 accepted with findings at B930 (B920–B929 and the reserve B936; reserves B931–B935 and B937–B939 not run; plan deleted, each decision's outcome, the spike's answers S1–S12, limits L1–L10, budgets, parity rates and findings in the ADR; D2 amended for no cell cache, D3 for the seven Minecraft ids a design of its own names). `msm:world_design` (129 kinds) lowered by its own `lower()` to a World Type in vanilla data only on both targets (fixed noise ids, MSM's own biome allocator, land kinds of my own for ores, structures and carvers, an own dimension type for another height with the overworld's sky, fog and clouds); plugin API 1.38.0 (`WorldgenFacts.designer?`); the World designer screen (a lazy chunk with its own map worker: the preset strip, plain controls with More options and Where it goes, the live map, Walk in it, Compare with vanilla); the five Make a world flows write designs with the same bytes for all 4,689 answers; **See the files**, **Make them my own files** and **Open in the World designer** (core `expandWorldDesign` and `collapseIntoWorldDesign`, one undo step each); Home's **Design my own world**, the Creator flow, the palette, search (eight golden queries, 97.6 % first) and Try it; `fixtures/world-designer-parity` (30 designs a target) with `WorldDesignerParityTest` in CI (every control's direction on both targets; biome cells at least 99.84 % on 26.3, 86.4 to 98.6 % on 26.4 reported; the levels leak fixed); e2e `world-designer-path` (76 spec files); guide `world-designer.md`; AI prompt 106,643 characters. Home path 2 clicks, the designer shown in 1.5 to 3.3 s, the coarse map while dragging at a median of 39 to 81 ms (budget 250 ms); a design of its own generates about 1.4 times as slowly as vanilla's land on average. First paint 5,658,196 bytes (5.4 MB of 6, stop line 5.5) and `app.asar` 29.2 MB of 32 after B954. Release 1.5.23. |
| 2026-12-07 | World designer part 2 (ADR 0139 Part 2) | ADR 0139 Part 2 accepted with findings at B1044 (B1030–B1043 with B1034b, B1046, B1047 and B1048; reserves B1045 and B1070–B1072 not run, B1070–B1072 renumbered from B1046–B1048; plan deleted, each decision's outcome, the spike's answers S13–S29, limits L11–L17 as found, budgets, parity rates and findings F11–F21 in the ADR). The Nether in a design (Minecraft's, Minecraft's with own biomes, or an MCSuperMods Nether with five controls and its biomes' own floors; an own dimension type only for a roof above 256) and An End of my own that keeps the dragon fight; the map, the preview panel and Try it on all three dimensions; carvers in `@msm/terrain` drawn about right on the Side cut and Try it's ground with a **Carved caves** switch (recalibrated on ten seeds: 0.88 to 1.08 times the game's share); wider mountain ranges; one map worker while a design is open; the Showcase card **Design your own world**; World Types the flows did not make opened at the nearest preset; plugin API 1.40.0; the example Crimson Isles (313 examples); `fixtures/world-designer-parity` at 47 designs (the Nether 100 % in cells, heights and top four on both targets; the End's outer islands a sketch, 42 to 58 % exact in height); e2e `world-designer-2-path` (79 spec files); 17 golden queries (97.8 % first over 451); AI prompt 110,296 of 110,300. First paint 5,720,189 bytes at B1048 (46,979 under the stop line). Awaiting the user's in-game checks. |
| 2026-12-08 | UI polish (ADR 0143) | ADR 0143 accepted with findings at B1063 (B1050–B1062 with B1062a and B1062b, and B1064–B1066; reserves B1067–B1069, B1074 and B1075 not run, B1073 the named follow-up; plan deleted, what shipped, the checks before and after and findings F1–F14 in the ADR). One visual system: the page column of whole cards and `CardGrid` (`components/ui/layout.ts`, `PageColumn`, `CardGrid`), a 12-pixel type scale held by a test, derived colour tokens and nine contrast pairs for every theme, button sizes 28, 32 and 40 px, visible focus, forced colours and reduced motion; Home in rows of whole cards with a hero stage that plays the Featured clips and a Learn row with pictures; distinct card pictures with blocks as cubes (`tools/card-sheet`); the Studio shell (**Hide preview**, **Show preview**, **Ask about this**, the form up to 880 px); one count of things to fix; Problems in plain words; Settings as a list of pages; three dialog widths; the Studios in plain names; search and Try it chrome; Size of everything with Bigger, Smaller and Normal size; `docs/reference/ui-polish/` with the audit and every brief's pictures and counts. Small targets 1,308 / 1,581 to 11 / 17, text under 12 px 1,971 / 2,465 to 0; e2e 79 spec files, 153 tests; first paint 5,698,145 bytes. Release 1.5.27. |
| 2026-12-08 | Redstone part 2 (ADR 0138 Part 2) | ADR 0138 Part 2 accepted with findings at B1088 (B1076–B1087 with B1092, and B1093–B1095 added by the main session; reserves B1089–B1091 not run; plan deleted, each decision's outcome, the spike's answers R25–R40 as found, limits RL14–RL17, parity counts, budgets and findings F1–F13 in the ADR; ADR 0132 D13 amended as built). Quasi-connectivity for pistons, droppers and dispensers; slime and honey structures against the push limit of 12; the push outcome of every block from the B1076 registry sweep (1286 blocks on 26.3, 1311 on 26.4) in place of a guess by name, checked by `PistonSweepParityTest` on both versions; parts dropping off, riding or stopping a moved block; item frames read by comparators (templates and a mod's own buildings); vanilla water and lava flowing; items, arrows, minecarts, bodies, TNT's fuse and lightning; sculk sensors; the torch's relight; measured priorities; a tick's commands one at a time; four new contraptions (Flying machine, Slime door, Twelve and no more, Powered from above: 29, 317 examples); plugin API 1.41.0 and 1.42.0. `fixtures/redstone-parity` 163 cases a version on the game, the preview 311 of 326 runs; the B900 traces 162 of 172; the B1076 engine cases 53 of 58, fluids 54 of 54; 110 sim-parity scenarios; e2e `redstone-2-path` (80 spec files); seven golden queries (97.8 % first over 462); AI prompt 110,295 of 110,300. First paint 5,674,364 bytes, renderer 21,622,882 bytes. Release 1.5.28. |
| 2026-12-09 | Rules on Paper (ADR 0144) | ADR 0144 accepted with findings at B1108 (B1096–B1107, B1109 and B1110 with B1105b and B1106b; reserve B1111 not run; plan deleted, each decision's outcome, the spike's answers PR1–PR16 as found, limits RP1–RP14, parity counts per column, budgets and findings F1–F18 in the ADR; ADR 0134 D4, D5 and L7 and ADR 0115 D5 amended). Fabric keeps its event and script routes byte for byte; one host-agnostic lowering writes a no-mod overlay (sidecar, run functions, a Paper script a book) that the Paper and vanilla data pack exporters apply; rules made of commands on the six games triggers and on a player joining, dying, respawning or every few seconds play from the data pack alone; `engine-paper` runs the rest in a script host on Rhino 1.9.2 over the Rules profile (23 events) and a project command's event (twelve actions); a rule that needs the mod is left out with a warning; hand-written scripts on Paper when they pass the Paper typings. Plugin API 1.43.0 (thirteen command forms); Script API 1.9; 130 kinds. `fixtures/sample-rules-paper` (58 rules, 41 scenarios): `fabric` 41 of 41 on both versions, `datapack` 13 of 13, `paper` 41 of 41 (44 of 44 rows); cost 0.44–0.57 ms a tick; `sample-game-modes` on Paper 64 of 64 and 60 of 60 as the data pack. e2e `rules-paper-path` (82 spec files with `ui-shots`); four golden queries (97.85 % first over 466); AI prompt 110,230 of 110,300. First paint 5,615,932 bytes and renderer 21,726,566 bytes after B1107. In 1.5.29. |
| 2026-12-09 | Copy a building (ADR 0145) | ADR 0145 accepted with findings at B1132 (B1112–B1131 with B1119b, B1121b, B1123b, B1129b and B1130b, and the world converter's B1147 for `.mcstructure`; reserves B1133, B1135 and B1136 not run, B1137 not needed; plan deleted, each decision's outcome, the spikes' answers CQ1–CQ18 as found, limits CL1–CL14, sizes, times, parity counts, findings F1–F24 and the named follow-ups in the ADR; DESIGN section 23). **Copy a building**: `.litematic`, Sponge v1–v3, legacy `.schematic` (through facts measured on each target's server), `.nbt` and `.mcstructure` files, a box of any dimension of the user's worlds or a server's world folder, 3D models voxelised in block colours from the user's jar, and photos read by the AI helper (or by hand) into a building plan, each through one review step into the kind `msm:building` of 32-cube pieces (131 kinds); the building view in block colours from a mesher of our own, the Building Studio, Walk in it and Try it; **Put it in my world** by data pack functions over ticks (Play's `run_function`, or the line to type) or straight into a closed save with a backup and **Take it back out**; **Export this building…** to `.schem`, `.litematic`, `.nbt` and `.mcstructure`. Plugin API 1.44.0 and 1.45.0; `@msm/buildings`; the jobs in an Electron `utilityProcess`. `fixtures/sample-buildings`: `SampleBuildingsParityTest` 13 of 13 on both versions, `vanilla-buildings.ts` on both, Paper 7 of 7; 918 GameTests a variant; e2e `copy-a-building-path` (84 spec files with `ui-shots` and Convert a world's); fourteen golden queries; AI prompt 110,268 of 110,300. First paint 5,621,230 bytes, renderer 21,909,911 bytes, `app.asar` 33,587,501 bytes. In 1.5.29. |
| 2026-12-09 | Convert a world (ADR 0146) | ADR 0146 accepted with findings at B1150 (B1138–B1149; reserves B1151–B1155 not run; plan deleted, each decision's outcome, the questions as answered, limits WL1–WL21, parity rates, sizes, times, findings F1–F28 and the named follow-ups in the ADR; DESIGN section 24). **Convert a world**: Java to Bedrock, Bedrock to Java and between Java versions through Hive Games' Chunker 1.21.0 (MIT, pinned by tag and SHA-256 in each target's facts, downloaded on first use, run with the user's Java) and the game's own `--forceUpgrade` forwards; a 26.4 world through 26.3 with its limits said first; `.mcworld` in and out; a backup first and a copy with its fixes; **What will not come along** before **Convert**; a report in plain words from MSM's own counts; `.mcstructure` in Copy a building through block tables measured on each target (`tools/measure-bedrock-blocks`). Plugin API 1.46.0 (`ConversionFacts`); `@msm/interop` `bedrock/` (our own little-endian NBT and read-only LevelDB) and `convert/`; the jobs in an Electron `utilityProcess`. `fixtures/world-converter-parity` (`world-converter-parity.yml`, green twice on GitHub): Bedrock and back 166 of 170 names, block entities 100 of 101, biomes 100 %, the player's 10 stacks, every state back 73.24 %, the reader 24,860 of 24,860 records; e2e `convert-world-path`; 13 golden queries. First paint 5,621,938 bytes. In 1.5.29. |
| 2026-12-09 | Try it follow-ups (ADR 0147) | ADR 0147 accepted with findings at B1178 (B1156–B1175 and B1177, with the wiring briefs B1165b and B1169b and the reserves B1179–B1181 used for the known parity gaps, drawing and frame rate, and the e2e's loose ends; B1176 not run, D18 a no-go at 30.7 ms median against 150 ms; reserves B1182 and B1183 not run; plan deleted, what shipped, the spikes' answers as they held, limits TL1–TL17, budgets, parity counts, frame rates, findings F1–F19 and the named follow-ups in the ADR's "Close (B1178)"; ADR 0085 D6 and limits and ADR 0087 D1 and D3–D5 amended). Plugin API 1.47.0 `PreviewFacts` from `BlockStateSweepParityTest` on both targets; real shapes, surfaces and movement; light and night; Minecraft's sounds; working screens and recipes; mobs with health, death and goals; held and worn items, the off hand, key and vehicle script events; portal travel; From my world in any dimension; animated pictures; trees; practice players and held items drawn; software drawing. `fixtures/sim-parity` 163 scenarios, 971 required GameTests a version, one known. First paint 5,622,072 bytes, renderer 22,206,048. Unreleased; awaiting the user's checks. |
| 2026-12-10 | Redstone follow-ups (ADR 0138 Part 3) | ADR 0138 Part 3 accepted with findings at B1188 (B1184, B1185, B1091, B1089, B1186 and B1187 with the main session's B1089b and B1186b; reserves B1189 and B1190 not run; plan deleted, what shipped, each decision's outcome, the probe's answers R41 to R57 as they held (R44 corrected), limits RL18–RL22, parity counts, budgets and findings F14–F27 in the ADR's "Close (B1188)"). Item frames hung, filled, turned and taken down by hand in Try it, falling at the game's check; vibrations in full from the engine's changes, the player, mobs and things, the calibrated table, a comparator reading a sensor, resonance; the builds' own events before tick 0 in the parity harness. Plugin API 1.48.0. `fixtures/redstone-parity` 172 cases a version, the preview 331 of 344 runs (13 named). First paint 5,625,148 bytes, renderer 22,239,557, `app.asar` 34,053,802. In 1.5.30; awaiting the user's checks. |
| 2026-12-10 | Version upgrades (ADR 0136) | ADR 0136 accepted with findings at B827 (wave E0 of "Plain everywhere"; B810–B826 and the reserve B831, B826 only its dry run on 26.4-pre-3; reserves B828–B830 not run; plan deleted, what shipped by brief with commits, each decision as built (D4, D5 and D10 amended: the dry run in the renderer with no exporter), B810's answers V1–V20 as they held, B826's numbers and the release re-pin's steps, limits, notes and findings F1–F17 in the ADR). In 1.5.12. The Game and map Studio plan folded into ADR 0132 and deleted in the same step. Open plans now: `PLAN-one-mode-rest.md` and `PLAN-plain-everywhere.md`. |

### One mode: the rest (ADR 0131, `docs/PLAN-one-mode-rest.md`, 2026-11-23)

- [ ] B700 measure app.asar
- [ ] B701 one toolbar row (and the launchers-path flake)
- [ ] B702 Settings over the open dialog
- [ ] B703 element list, asset list and status bar in plain words
- [x] B641 processor view, Studio link, parity test
- [x] B712 every member of a list pool element drawn
- [ ] B711 native menus and the guide
- [ ] B713 Showcase and gallery polish
- [ ] B714 the e2e flakes by root cause
- [ ] B705 split the blocks and items Studios
- [x] B642 structures in Try it
- [ ] B706 split the worldgen Studios
- [ ] B707 split Recipe, Tag, Names, Pack settings
- [ ] B710 Add dialog and Problems in plain words
- [ ] B704 the four search misses
- [x] B643 live views 4 e2e
- [ ] B708 Rule book, Script and Function sweep
- [ ] B709 schema form in plain words
- [ ] B716 export and other dialogs in plain words
- [ ] B715 split Structure and Template pool
- [x] B644 live views 4 words and guide
- [x] B645 close of live views 4
- The briefs not run (B704, B706 to B710 and B715) are taken by the batch "Plain everywhere" (ADR 0148, B1193 to B1199, B1202, B1203; planned 2026-12-10); this plan is folded into ADR 0131 at its close B1205.

### Other loaders and servers (proposed, user 2026-11-23: "slowly we can start adding support for other mod loaders that are needed that cant be done in fabric")

To be planned by the orchestrator with an ADR before any code; one target at a time, each behind the same `Target`/exporter seams as Minecraft versions (version facts stay in `packages/targets`, loader facts beside them).

- [x] **Paper (server plugins)** first (done 2026-12-06, ADR 0134 accepted with findings at B792; the section "Paper server plugins" below; Spigot and Folia not supported, Rules on Paper is reserve B793): community game modes (Lifesteal, Bed Wars-style, minigames, lobbies) run on Paper servers with no client mod; a Paper exporter for the games kinds, Rules and commands, and a small `msm_runtime` for Paper (Bukkit API) where a data pack is not enough (economy, disguises, per-player worlds). Spigot compatibility where free.
- [ ] **NeoForge** second: the large modpack ecosystem; a NeoForge content jar and a NeoForge port of `msm_runtime` (shared Java core with per-loader seams, Mojang names as now), GameTests and parity on both loaders.
- [ ] **Quilt**: check that Fabric jars load (they should); document, no separate exporter unless a gap is found.
- [ ] **Forge (legacy)**: only for older Minecraft versions if a target for them is ever added; not for 26.x.
- [ ] Per loader: what Fabric cannot do that it can (to be listed in the ADR from evidence), the Studios that change (export dialog, Play/Test in Minecraft, modpacks), and the coverage audit's new column.

### Game and map Studio (ADR 0132, 2026-11-23; its plan folded into the ADR and deleted at B827, 2026-12-10; batch 1 accepted with findings at close B739, 2026-12-03; batch 2 accepted with findings at close B749, 2026-12-04; batch 3 accepted with findings at close B894, 2026-12-06; batch 4 (redstone, ADR 0138) accepted with findings at close B912, 2026-12-06)

- [x] B720 Spike: community games on a data pack (wave A0; Opus, high)
- [x] B721 Scaffold and stubs (wave A1; Opus, medium)
- [x] B722 Format: `msm:game` and `msm:kit` (wave A1; Opus, medium)
- [x] B723 Plugin API 1.27.0 and the facts (wave A1; Opus, medium)
- [x] B724 The round engine and kits (wave A2; Opus, high)
- [x] B725 Mechanics: hearts, the tracker and the head start (wave A2; Opus, high)
- [x] B726 Mechanics: the floor, falling out, team bases, generators and shops (wave A2; Opus, high)
- [x] B727 Try it runs the commands games use (wave A2; Opus, medium)
- [x] B728 Practice players and round scripts (wave A3; Opus, high; after B727)
- [x] B729 Rules 4 for games (wave A2; Opus, medium)
- [x] B730 The hub's shell (wave A3; Opus, high)
- [x] B731 The catalogue (wave A3; Opus, medium)
- [x] B732 The Game Studio and the Kit Studio (wave A3; Opus, high)
- [x] B733 Four types: starters, examples, arenas and art (wave A3; Opus, high; art recipes by Sonnet from a designer brief)
- [x] B734 The Map tab and the Test and share tab (wave A4; Opus, medium)
- [x] B735 Wiring: the app, Home, More, the palette and search (wave A4; Opus, medium)
- [x] B736 Fixture, parity tests and CI (wave A4; Opus, high; after B733)
- [x] B737 e2e (wave A5; Opus, medium)
- [x] B738 AI helper topic, guide and changelog lines (wave A5; Opus for the prompt, Sonnet for the guide)
- [x] B739 Close of batch 1 (wave A6; main session)
- Batch 1's findings, the spike's answers K1 to K21, limits GL1 to GL14 and open follow-ups are in [ADR 0132](adr/0132-game-and-map-studio.md); the plan stays open for batch 2 onward. Measured at the close: from Home to a playing Lifesteal in 3 clicks and 1.5 s; `app.asar` 29.8 MB of 32. Open follow-ups (the same list is in ADR 0132 "Open follow-ups"): Lifesteal's kept-out message in whole minutes, `floorGeneratedIds` reading the floor before its expander, Watch a round starting a round, Try a game type over its example, the lead card's Make this, card pictures from `communityGameArtPng`, the last picture of a practice round, overlapping dots and names, PosField read twice, Map step 3 without a world setup, two search lines, the AI prompt's trim pass. Awaits the user's in-game and in-app checks (`docs/HANDOFF.md` "Waiting on the user", item 35).
- Batch 2 (2026-12-03 to 2026-12-04, closed at B749 part 4; briefs in the plan's section 6b; stories, the command builder and Command blocks tab, Lobby 2, eight more types):
  - [x] B740 Spike 2: batch 2's games on a data pack (K22 to K34, GL15 to GL26 in ADR 0132; Hide and seek now "Plays without mods", Build battle with a limit)
  - [x] B741 Format, facts and shared points, with `msm:story`'s format; plugin API 1.33.0 (wave B1; Opus, high)
  - [x] B744 Command blocks and batch 2's lines in Try it (wave B1; Opus, high; Gradle)
  - [x] B742 `msm:story`: lowering, the Story Studio and the Story tab (wave B2; Opus, high)
  - [x] B743 The command builder and the Command blocks tab (wave B2; Opus, high)
  - [x] B745 The Lobby tab 2 and practice players 2 (wave B2; Opus, high)
  - [x] B746 Types: Sky battles, Survival games, UHC (wave B2; Opus, high)
  - [x] B747 Types: TNT run, Parkour, Murder mystery (wave B3; Opus, high)
  - [x] B748 Types: Hide and seek, Build battle (wave B3; Opus, high)
  - [x] B749 Fixture, parity and CI; e2e; search, AI helper, guide and wiring (wave B4); close of batch 2 (wave B5)
  - Batch 2's findings, limits GL15 to GL26 as found and open follow-ups are in [ADR 0132](adr/0132-game-and-map-studio.md) "Findings at the close of batch 2". 127 kinds (`msm:story`), plugin API 1.33.0, twelve types listed, all "Plays without mods"; `SampleCommunityGamesParityTest` 25 tests, 48 runs green on both versions and forms. Measured at the close: from Home to a playing Hide and seek in 3 clicks and 1.5 s; `app.asar` 27.9 MB of 32, renderer 18.5 MB of 21, first paint 5.2 MB of 6. Open follow-ups (the ADR's list): Hide and seek's tick at K19's 1.0 ms bar (the catch check only for boxes with a record), TNT run's 5 ticks against the Studio's 6, Turn into a function losing a condition, the Murder mystery detective under `role_dies`, `map-steps.ts` without stories, the AI prompt's 17 characters of headroom, four search misses, B747's six small ones, the hub's other tabs held to the window's height. Awaits the user's in-game and in-app checks (`docs/HANDOFF.md` "Waiting on the user", item 38).
- Next (in this order unless the user says otherwise; Live views 4 closed at B645, 2026-12-05): the **Modpack Studio** (B750 to B752, done 2026-12-05), **Game Studio batch 3** (the last six types, several games behind one lobby; closed at B894, 2026-12-06), the **redstone** batch (batch 4: a signal engine in the sim, then the Redstone showroom; closed at B912, 2026-12-06), **Paper** (ADR 0134, below; closed at B792, 2026-12-06).
- [x] Modpack Studio (B750–B752; 2026-12-05: the view in `app/src/renderer/src/modpacks/`, Home's Your modpacks, member cards and What players get, Its own instance, e2e `modpack-studio-path`)
- Batch 3 (briefs written in full 2026-12-05 in the plan's section 6c; B880 to B894, reserve B895 to B899; the outline's B753 to B755 were used for other work): the last six types, several games behind one lobby (`msm:main_lobby`), a round that hands the world back:
  - [x] B880 Spike 3: the last types and several games on a data pack (wave C0; Opus, medium; Gradle)
  - [x] B881 Format, facts and shared points for batch 3 (wave C1; Opus, medium)
  - [x] B882 Try it learns batch 3's lines; practice players 3 (wave C1; Opus, medium; Gradle)
  - [x] B883 The round engine 3: hand the world back, held games, the series' hooks (wave C2; Opus, medium)
  - [x] B884 Types: Capture the flag and King of the hill (wave C2; Opus, medium; art by Sonnet)
  - [x] B887 Skyblock and One block as types; an island each (wave C2; Opus, medium)
  - [x] B888 Type: Prison (wave C2; Opus, medium; art by Sonnet)
  - [x] B885 Type: Duels (wave C3; Opus, medium; art by Sonnet)
  - [x] B886 `msm:main_lobby`: lowering, the expander and the checks (wave C3; Opus, medium)
  - [x] B890 Follow-ups on this ground (wave C3; Opus, medium)
  - [x] B889 The hub with several games and the Main lobby Studio (wave C4; Opus, medium)
  - [x] B891 Fixture, parity and CI (wave C4; Opus, medium; Gradle)
  - [x] B892 e2e (wave C5; Opus, medium)
  - [x] B893 Search, AI helper, guide and wiring (wave C5; Opus, medium; Sonnet for the guide)
  - [x] B894 Close of batch 3 (wave C6; main session)
  - Batch 3's findings, the spike's answers K35 to K50, limits GL27 to GL44 as found (GL9 struck) and open follow-ups are in [ADR 0132](adr/0132-game-and-map-studio.md) "Findings at the close of batch 3". 128 kinds (`msm:main_lobby`), 30 mechanics, plugin API 1.34.0, all eighteen types listed and "Plays without mods" by default; library 98 starters, 283 examples, 313 templates; `SampleCommunityGamesParityTest` 40 tests on nineteen projects, 160 runs green on both versions and forms; 71 e2e spec files. Measured at the close: from a mod with one game to a second game playing behind a main lobby in 3 clicks, no key presses, 0.9 s (three runs from an open Spleef mod: the catalogue at 0.06 to 0.07 s, the name dialog at 0.49 to 0.52 s, both games and the main lobby made at 0.88 to 0.94 s, King of the hill's round players drawn at 0.91 to 0.96 s; the bar is 4 clicks); `app.asar` 28.3 MB of 32. Open follow-ups (the ADR's list): `gamesGeneratedIds` and held games, a game whose next round starts at once never coming back to a main lobby, the main lobby owning the world start, an endless game's display slots at `stop`, Prison's mod question from **Make this**, a lazy `needsMod` for the catalogue, the main lobby's building in Try it, three search words, the AI prompt's 30 characters of headroom. Release 1.5.19 (E13). Awaits the user's in-game checks (`fixtures/sample-community-games/README.md`; `docs/HANDOFF.md` "Waiting on the user").
- Batch 4 (briefs written in full 2026-12-06 in the plan's section 6d; B900 to B912, reserve B913 to B919 not run, B913 a named follow-up; the outline's B756 and B757 were used for the test clean-up; [ADR 0138](adr/0138-redstone-signal-engine.md) and ADR 0132's amendment D13 and D14 accepted with findings at close B912, 2026-12-06): a signal engine in the sim measured against the game, redstone in Try it, the Redstone showroom, redstone in the building views and the Game and map Studio:
  - [x] B900 Spike: a signal engine measured on the real game (wave D0; Opus, medium; Gradle)
  - [x] B901 Facts and shared points; plugin API 1.35.0 (wave D1; Opus, medium)
  - [x] B902 The signal engine (wave D2; Opus, medium; Gradle)
  - [x] B903 Batch 3's small follow-ups (wave D2; Opus, medium)
  - [x] B904 Redstone in Try it (wave D3; Opus, medium)
  - [x] B905 The showroom's contraptions (wave D3; Opus, medium)
  - [x] B906 Redstone in the building views (wave D3; Opus, medium)
  - [x] B907 The Redstone showroom view (wave D4; Opus, medium)
  - [x] B908 Redstone in the Game and map Studio (wave D4; Opus, medium)
  - [x] B909 Fixture, parity and CI (wave D4; Opus, medium; Gradle)
  - [x] B910 e2e (wave D5; Opus, medium)
  - [x] B911 Search, AI helper, guide and wiring (wave D5; Opus, medium; Sonnet for the guide)
  - [x] B912 Close of batch 4 (wave D6; main session; a release)
  - Batch 4's findings, the spike's answers R1 to R24, limits RL1 to RL13 as found and open follow-ups are in [ADR 0138](adr/0138-redstone-signal-engine.md) "Findings at the close"; D13 and D14 as built in [ADR 0132](adr/0132-game-and-map-studio.md). No new kind (128); plugin API 1.36.0; library 98 starters, 308 examples (25 contraptions), 313 templates; `fixtures/redstone-parity` 114 cases a version green on the game, the preview 98 of 114; 108 sim-parity scenarios; 73 e2e spec files; 418 golden queries (97.7 % first). Measured at the close: 5 clicks, no key presses, 2.7 to 2.9 s (three runs from an open mod with one building: Help, Redstone showroom…, Put it in a building on a card, Put it here, See it in Try it; the showroom at 0.94 to 1.25 s, the dialog at 1.48 to 2.26 s, put in at 2.13 to 2.37 s, Try it drawing the building at 2.70 to 2.85 s; the bar is 5 clicks) (from an open mod to a showroom contraption working in one of its buildings in Try it; the bar is 5 clicks); `app.asar` 28.6 MB of 32; first paint 5.4 MB of 6. Open follow-ups (the ADR's list): **B913** quasi-connectivity and sticking, item frames as sim things, shapes for plain rails and thin vanilla blocks (they need `TargetFacts`), "one on one" and "skyblock game" (the right game second), e2e for the lobby button and Redstone in your map, a 3D textured detail view for the showroom, the `RunScene` export, `partProperties` copied in `redstone-model.ts`, the `command-blocks-model.ts` import cycle, the `/tp` yaw in Try it, first paint near the stop line, a sim unit test for the shelf's measured 1, 3 and 7. Release 1.5.20 (F14). Awaits the user's in-game and in-app checks (`fixtures/redstone-parity/README.md`; `docs/HANDOFF.md` "Waiting on the user", item 41).
- **Plan closed 2026-12-10 (B827, the batch Plain everywhere):** the Game and map Studio plan is folded into [ADR 0132](adr/0132-game-and-map-studio.md) "From the plan" (the approved mock-up in words, what each type is made of, batch 3's E1 to E13 and batch 4's F1 to F15 as vetoable defaults, the notes worth keeping) and deleted. Its open follow-ups stay in ADR 0132 and ADR 0138 and in the lists above.

### Instances for anything (ADR 0133, accepted with findings at close B772, 2026-12-03; plan deleted)

- [x] B760 Spike: launchers, instances and a local server (wave B0; Opus, high)
- [x] B761 Recipes and managed instances (wave B1; Opus, high)
- [x] B762 The local server in interop (wave B1; Opus, high; after B761's first commit)
- [x] B763 The main-process services and channels (wave B2; Opus, high)
- [x] B764 The offer card and the Settings list (wave B3; Opus, medium)
- [x] B765 Play and Test in Minecraft through recipes (wave B3; Opus, medium)
- [x] B766 Play without mods (wave B3; Opus, medium)
- [x] B767 A modpack's and a map's own instance (wave B4; Opus, medium; dialog lines after the running plan's B716)
- [x] B768 MultiMC and CurseForge (wave B4; Opus, medium)
- [x] B769 Play with friends (wave B4; Opus, medium)
- [x] B770 e2e (wave B5; Opus, medium)
- [x] B771 Guide, AI helper lines and changelog (wave B5; Sonnet for the guide, Opus for the prompt)
- [x] B772 Close (wave B5; main session)
- Reserves not run: B773 an official launcher profile, B774 a Java download, B775 Open to LAN from dev mode. Open follow-ups (the same list is in ADR 0133 "Open follow-ups"): a Make a CurseForge profile button, the "make an instance" search line, the server's quit question in `close-guard.ts`, a server for a game without mods, a non-Prism Play and Join route, Use one of mine instead on the modpack card, e2e for Open in my launcher, MultiMC without Prism and the CurseForge zip. Awaits the user's Windows check (`docs/HANDOFF.md` "Waiting on the user", item 34).

### Paper server plugins (ADR 0134, accepted with findings at close B792, 2026-12-06; plan deleted)

- [x] B780 Spike: Paper for game modes (wave C0; Opus, high)
- Plan refreshed 2026-12-06 against the code after Game and map Studio batches 1 to 4, ADR 0133 and ADR 0137; the user's two questions decided (user, 2026-12-06, by the standing instruction: PaperMC's download service from B789, and the User-Agent naming only the app, its version and its repository). Paper's newest STABLE build for 26.3 was 273 on that day; no build for 26.4.
- [x] B781 Scaffold: `engine-paper/`, `.github/workflows/engine-paper.yml`, staging (wave C1; Opus, medium)
- [x] B782 Plugin API 1.37.0 and the Paper facts (wave C1; Opus, medium; the reservation of 1.28.0 is released)
- [x] B787 part 1 `tools/run-paper-server` on the plain data pack (wave C1; Opus, high)
- [x] B785 Format: the five Paper settings (wave C1; Opus, medium)
- [x] B783 Paper runtime 1: the pack and the commands (wave C2; Opus, high)
- [x] B786 The exporter, `@msm/exporters/paper-plugin` (wave C2; Opus, high)
- [x] B788 part 1 The app's Paper runtime loader (wave C2; Opus, medium)
- [x] B787 part 2 The tool with an exported plugin, and the workflow's server steps (wave C2, after B783 and B786; Opus, medium)
- [x] B784 Paper runtime 2: the games extras (wave C3; Opus, high)
- [x] B788 part 2 Export as a Paper plugin in the app, the settings' controls (wave C3; Opus, medium)
- [x] B789 Play my game on a local Paper server (wave C3; Opus, medium)
- [x] B790 The games' parity on Paper: the 40 community checks (wave C4; Opus, high)
- [x] B791 e2e, guide, AI helper lines and changelog (wave C4)
- [x] B792 Close (wave C5; main session): ADR 0134 accepted with findings (F1 to F25), plan deleted, ADRs 0113 and 0133 amended, DESIGN section 21, the coverage audit's Paper notes; released in 1.5.21
- Reserves: B793 Rules on Paper (planned 2026-12-08 as ADR 0144, briefs B1096 to B1108; closed at B1108, 2026-12-09, the plan deleted), B794 a lobby across servers, B795 Paper facts for mc-26.4 once 26.4 is released, B796 the community checks B790 could not replay (none: not needed), B797 to B799 free; none run at the close.
- Follow-ups (ADR 0134 "Follow-ups"): `fresh_world`'s put-back spread over ticks; a cause field or three codes for `export.paper.fabric-only`; the buy and choose function ids and a command's `feedback` in the Paper files; `paperApiVersion` removed from `engine-paper/build.gradle.kts`; a Paper value for `ExportedVia`; `paper` as a group in `tools/new-target/verify.ts`; why `tools/run-paper-server` ignores SIGINT and SIGTERM in a multi-suite run; the first GitHub run of `engine-paper.yml` on the 1.5.21 release commit.

### Blockloom block pictures (ADR 0135, 2026-11-24)

- [x] B800 Blockloom draws block pictures (its recipes ported into the library's `art/blockloom/`), **Describe it** in the Draw dialog, Settings' **Block picture style** with Classic kept (user, 2026-11-24: "go ahead with the recommended, keep classic in settings")

### Version upgrades (ADR 0136, accepted with findings at close B827, 2026-12-10; plan folded into the ADR and deleted; user 2026-11-25: "also make a system to automatically upgrade a mods version for the next minecraft, it should tell you what has changed and what needs to change. etc")

The app notices a newer Minecraft for the open mod, tries the move on a copy, moves it on one click as one undo step, and reports what changed, what it changed, what the user must change (kept in Things to fix), what players need and what to check in the game; targets are made and re-pinned by tools that diff two versions. The plan's six questions went ahead on their defaults (vetoable defaults in ADR 0136 "Close (B827)"). Shipped in 1.5.12 (published 2026-12-03).

- [x] B810 Spike: what a version change really is, measured (wave V0; Opus, high; `0ef50409`, folded `93950b7a`)
- [x] B811 `tools/diff-targets` (wave V1; Opus, high; `df6808ef`)
- [x] B812 Plugin API: change sets and migration detail (wave V1; Opus, medium; plugin API 1.29.0; `892b06d5`)
- [x] B813 The shared migration engine, and 26.4 on it (wave V2; Opus, high; `08addde6`, `805ead0f`)
- [x] B814 `tools/new-target` and the checklist (wave V2; Opus, medium; `b3226320`)
- [x] B815 Core: chains, inverse and the report model (wave V2; Opus, medium; `0710e588`)
- [x] B816 The dry run and the kept copy in the app (wave V3; Opus, high; `d6446482`)
- [x] B817 The notice: status bar, Things to fix, Home (wave V3; Opus, medium; `4af00835`)
- [x] B818 The dialog as the report (wave V3; Opus, high; `91d73bb2`, `56b4d7bf`)
- [x] B819 Before and after live views (wave V4; Opus, high; `42ba64bf`, `0067423c`)
- [x] B820 Other versions and moving back (wave V4; Opus, medium; `382fdc49`, `183587c9`)
- [x] B821 Modpacks in the report (wave V4; Opus, medium; `43b4b8db`)
- [x] B822 Notes for ejected Java projects (wave V4; Opus, medium; `91d98f2d`)
- [x] B823 Changed vanilla files (wave V4; Opus, medium; plugin API 1.30.0; `d485086f`)
- [x] B824 `check-project --upgrade-report` and the community repository (wave V5; Sonnet; `344f90e1`)
- [x] B825 e2e, guide, search, AI helper lines and changelog (wave V5; `eb7414b5`)
- [x] B826 The 26.4 run of the tools: dry run now, the re-pin at the release (wave V5; Opus, high; takes over "26.4 release re-pin", was reserve B163): the dry run on 26.4-pre-3 done (`79674d41`, `49308004`, `50bbcfac`; `docs/reference/spikes/b826/`); the re-pin itself waits for the 26.4 release and stays open as the "26.4 release re-pin" line of Phase 7's follow-ups, with the steps in ADR 0136 "Close (B827)"
- [x] B827 Close (wave V6; run 2026-12-10 as wave E0 of "Plain everywhere"): ADR 0136 accepted with findings (F1 to F17), the plan deleted, its facts, limits, notes and the spike's answers as they held in the ADR's "Close (B827)"; DESIGN section 9
- [x] B831 The command report adapter and the checker's snapshot gating (reserve; `3d30cc44`, `55124e99`)
- Reserves not run: B828 migration-only records for a dropped target (waits for a target to be dropped), B829 Check all my mods on Home, B830 a quick fix for projects moved before a migration was corrected (both on the user's or the main session's word); B832 to B839 never used.
- [ ] Follow-ups (ADR 0136 "Close (B827)", findings F3 and F7 to F16): a lazy vanilla files list if first paint nears its stop line; `new-target` drafting Fabric API by the build's own Minecraft version, reporting a nested enum change once, reading B831's argument type renames, `VERIFY.md`'s word flags and classes, and `--check` suggesting `--repin` for a patch release; **Update mods** through the one batched Modrinth call; search phrases ("update my mod" before the app's updater); the release re-pin's steps 1 to 7.

**Closed 2026-12-10 (B827):** ADR 0136 accepted with findings; the plan deleted (what shipped by brief with commits, each decision as built, B810's answers V1 to V20 as they held, B826's dry run and what the release re-pin still needs, the plan's facts U1 to U14, limits and notes, findings F1 to F17 and the six questions as vetoable defaults in the ADR's "Close (B827)"; DESIGN section 9).

### App plugins (ADR 0137, accepted with findings at close B863, 2026-12-03; plan deleted; user 2026-11-25: "Make a plugin support system so anybody can add plugins to modify this application")

Plugins may change the app itself, not only add content: fifteen extension points in three tiers (data, code without a screen, code whose screen the app draws from a fixed kit), permissions in plain words before install, changes to a mod only as one undo step, the network only through main to named hosts, off switches and safe mode, hash pinning, a reviewed and signed catalogue in the community repository with updates on a click, and a developer kit (`@msm/plugin-kit`, templates, a test harness, hot reload, an inspector). The eight questions for the user went ahead on their defaults and are the vetoable defaults in ADR 0137's Status; every app point stays `@experimental` (F15).

- [x] B840 Spike: can the wall hold the new surface, measured (wave P0; Opus, high)
- [x] B841 Plugin API: the app surface (wave P1; Opus, high)
- [x] B842 Sandbox 2 in the renderer, with `fixtures/hostile-plugin` (wave P1; Opus, high)
- [x] B843 Main: packages, the lock file, the broker, safe mode (wave P1; Opus, high)
- [x] B844 `@msm/plugin-kit`: build, check, pack and the test harness (wave P2; Opus, medium)
- [x] B845 Settings > Plugins and the question before install (wave P2; Opus, high)
- [x] B846 Commands, menus, toolbar More and shortcuts (wave P2; Opus, medium)
- [x] B847 Changes by plugins: the review sheet, fixes and suggestions (wave P2; Opus, medium)
- [x] B848 Themes (wave P3; Opus, medium)
- [x] B849 Home rows, Settings pages and the plugin's own words (wave P3; Opus, medium)
- [x] B850 Studio layouts and sections from data (wave P3; Opus, high)
- [x] B851 The view kit (wave P4; Opus, high)
- [x] B852 Coded Studios, sections, panels and dialogs (wave P4; Opus, high)
- [x] B853 Live views for plugin kinds (wave P4; Opus, high)
- [x] B854 AI helper tools from plugins (wave P5; Opus, high)
- [x] B855 Hooks and export steps (wave P5; Opus, medium)
- [x] B856 Try it tools (wave P5; Opus, medium)
- [x] B857 The catalogue: format, CI and review tools (wave P6; Opus, high)
- [x] B858 Get more, links, updates and recall in the app (wave P6; Opus, high)
- [x] B859 Dev mode and the inspector (wave P7; Opus, high)
- [x] B860 Templates and `fixtures/sample-app-plugin` (wave P7; Opus, medium)
- [x] B861 Docs, guide, search words, AI helper lines and changelog (wave P7; Sonnet, Opus for the prompt lines)
- [x] B862 e2e and the safety run (wave P7; Opus, high)
- [x] B863 Close (wave P8; main session)
- Also run: B870 (hardening of today's workers, ahead of the plan) and B867 (the plan's dropped frame brief's number reused for the Monaco size trims). Reserves not run: B864 plugin workers in a process of their own, B865 the app's own words as a string list and language packs, B866 author signatures, B868 a size brief, B869 Get the plugin rows in search; B872 to B879 free. Open follow-ups (the same list is in ADR 0137 "Open follow-ups"): the user's catalogue key (HANDOFF item 36), the Windows shortcut "MCSuperMods (plugins off)", changesets with `where: 'meta'` and `remove-asset`, a reader of a plugin's package files for pictures, `renderLiveView` in coded views and a pause for the kit's `Canvas` node, a refusal code for dialogs, `checkAppEntries` for steps and hooks, kit mirrors of `FROM_FILES_RULE` and the AI tool checks, `CommandContext.elementId` as a `ResourceLocation`, translated command titles, the element list's menu, a rebinding screen, forget reaching per-project storage, the update count, dev-mode e2e, subfolder guide pages in the app, the stability page's wording, the catalogue's re-check per app release, `EditorContribution` deprecated. Awaits the user's checks (HANDOFF item 37).

### World designer (ADR 0139 accepted with findings at B930, 2026-12-06, plan deleted; user 2026-12-06: "add a world designer option"; chosen: sliders and a live map)

One screen of plain controls (land and sea, continents, mountains, biome mix, caves, ores, structures, height) over the live world map, redrawing as they are dragged; a new kind `msm:world_design` lowered to a real World Type in vanilla data only, on both targets. The five Make a world flows become its presets; **See the files** and **Make them my own files** hand over to the detailed Studios; a parity fixture checks designed worlds on the real game.

- [x] B920 Spike: what a world design can move, measured (wave W0; Opus, high; Gradle)
- [x] B921 Plugin API 1.38.0 and the designer facts (wave W1; Opus, medium)
- [x] B922 Format: the `msm:world_design` kind (wave W1; Opus, medium)
- [x] B923 The design's lowering (wave W2; Opus, high)
- [x] B926 The World designer screen (wave W2; Opus, high)
- [x] B924 Make a world writes designs; the recogniser (wave W3; Opus, high)
- [x] B925 See the files and Make them my own files (wave W3, part 2 after B924; Opus, medium)
- [x] B927 Where people find it: Home, palette, search, Try it (wave W3; Opus, medium)
- [x] B928 The parity fixture and its GameTest (wave W3; Opus, high; Gradle)
- [x] B929 e2e, guide, AI helper lines, search queries and changelog (wave W4; Opus and Sonnet)
- [x] B936 Designs without the cell cache; the tall type's clouds (reserve, run on B928's finding; Opus, medium)
- [x] B930 Close (wave W5; main session)
- [x] B937 The designer's map without the Minecraft folder (reserve, run on the main session's word after the close; Opus, medium)
- [x] B938 The stand-ins for Try it's My world generation and the preview panel too (`terrain/files.ts`), so Walk in it works on a design of its own without the Minecraft folder; ADR 0139's Close section brought up to date for B937 (Opus, medium)
- Reserves: B931 the Nether and the End in a design, B932 global structure spacing and vanilla ore changes (with a warning), B933 a Showcase card, B934 carvers on the map, B935 world types not made by the flows as designs; B939 free. B931, B933, B934 and B935 are planned as World designer part 2 (below).

**Closed 2026-12-06 (B930):** ADR 0139 accepted with findings, the plan deleted (its notes, each decision's outcome, the spike's answers, limits L1 to L10, budgets and parity rates in the ADR); D2 amended (designs carry no cell cache, B936) and D3 amended (a design of its own names seven Minecraft ids, so its map needs the Minecraft folder). In 1.5.23. Open follow-ups (ADR 0139 "Reserves and open follow-ups"): wider ranges for Tallest mountains (+1.3 % h95) and How jagged (+5.4 % roughness); one map worker while a design is open; `WORLD_DESIGN_PROBLEM_CODES` exported; Minecraft's land's sea thresholds as target facts; the shore aquifer and beach border shortfalls; the user's in-game checks (HANDOFF item 44).

### World designer part 2 (ADR 0139 "Part 2", accepted with findings at B1044, 2026-12-07, plan deleted; the reserves B931, B933, B934 and B935 on the user's standing word "do all the recommended")

The Nether and the End in a design (three Nether choices; the End as an End of my own that keeps the dragon fight, as the spike B1030 proved; its answers folded into ADR 0139 Part 2 and the plan on 2026-12-07), the map on all three dimensions, carvers drawn about right by the preview engine on the Side cut and Try it's ground, a Showcase card for a design (after first paint room is won), and world types the flows did not make opened at the nearest preset. Folded in: wider ranges for the two weak controls, one map worker while a design is open, the problem codes exported, Minecraft's land's sea thresholds as facts. Not in it: B932 (the user's own word). Start with the spike B1030 beside B1031 and B1038.

- [x] B1030 Spike: the Nether, the End and carvers, measured on the game (wave V0; Opus, high; Gradle)
- [x] B1031 First paint room: the clips' scripts out of the first paint (wave V0; Opus, medium)
- [x] B1038 World types not made by the flows, at the nearest preset (wave V0; Opus, high)
- [x] B1032 Plugin API 1.40.0 and the facts (wave V1; Opus, medium)
- [x] B1033 Format: the Nether, the End and wider ranges (wave V1; Opus, medium)
- [x] B1036 Carvers in `@msm/terrain` (wave V1; Opus, high)
- [x] B1040 A Showcase card for a design (wave V1, after B1031; Opus, medium)
- [x] B1034 The lowering: the Nether, the End, wider ranges, codes exported (wave V2; Opus, high)
- [x] B1034b The design lowering lazy: first paint room back (after B1034; Opus, medium)
- [x] B1037 Carvers on the map and in Try it (wave V2; Opus, high)
- [x] B1035 The designer: the Nether and the End, the map's dimension (wave V3; Opus, high)
- [x] B1041 Parity on the game: the Nether and the End, carved cells, the new ranges (wave V3; Opus, high; Gradle)
- [x] B1046 Carvers recalibrated on ten seeds, and the Nether carver with The roof (after B1041; Opus, high)
- [x] B1047 The MCSuperMods Nether's biome floors: soul sand, nylium, basalt and blackstone where each biome has them (after B1041; Opus, high; Gradle for the parity fixture)
- [x] B1048 Two defects from B1043's e2e: Try it's stand-in note on a design's own Nether, and the project's carver files on the designer's map (Opus, medium)
- [x] B1042 Library: a world example with its own Nether (wave V3; Opus, medium)
- [x] B1039 One map worker while a design is open (wave V4; Opus, medium)
- [x] B1043 e2e, guide, search, AI helper lines, audit and changelog lines (wave V5; Opus and Sonnet)
- [x] B1044 Close (wave V6; main session)
- Reserves: B1045 the cause of the own End's outer biome layout on 26.4 (user's word), B1070 Nether land kinds of my own (user's word), B1071 the shore aquifer and beach border shortfalls (main session's word), B1072 a map clip for the Showcase (user's word); B1049 free. B1070 to B1072 were first numbered B1046 to B1048, ids the main session gave to the briefs above. B932 stays ADR 0139's reserve, only on the user's own word.

**Closed 2026-12-07 (B1044):** ADR 0139 Part 2 accepted with findings, the plan deleted (each decision's outcome, limits as found, budgets, parity rates, findings F11 to F21, the plan's notes and the in-game checks' list in the ADR's "Close (B1044)"; the checks step by step in `fixtures/world-designer-parity/README.md`). As built beyond the plan: the MCSuperMods Nether's biome floors (B1047), the carvers recalibrated on ten seeds (B1046: long run 0.88 to 1.08), an absolute timing bound for the carved Side cut (150 ms). First paint 5,720,189 at B1048. Awaiting the user's in-game checks and the questions in HANDOFF "Waiting on the user" item 46. Open follow-ups: the End's outer islands drawn only as a sketch (42 to 58 % exact in height), floating islands carving short, the schema out of first paint, the facts follow-ups (ADR 0139 F19 to F21).

### Block picture quality (ADRs 0140 and 0141 accepted with findings at B949, 2026-12-06, plan deleted; user 2026-12-06: "how can we improve the texture models, so far its not great"; chosen: a pick-the-best loop and a quality report sheet)

The Draw dialog draws eight variants of a block picture, the user likes the ones they want, and MSM keeps the likes as **My style** (the user's own, shareable as a file) to lean later draws; **Match my picture** takes colours from the user's own picture. A tool measures every recipe of both engines into contact sheets with checks, goldens and thresholds; what only Blockloom can fix goes to `docs/reference/blockloom-upstream.md`.

**Blockloom only** ([ADR 0141](adr/0141-blockloom-is-the-only-drawer.md), user 2026-12-06: "Remove your style, only use Blockloom's"): MSM's own Classic drawer goes everywhere, folded into this batch (the inventory I1 to I26 is in ADR 0141 F8). Blockloom draws the block faces it has materials for; every other slot (items, skins, worn layers, patterns, particles, the effect icon, shaped blocks and plants) gets its placeholder, no Draw and a plain sentence until Blockloom supports it (wishlist U7 to U16). B941 and B943 dropped Classic while running.

- [x] B940 The checks (wave Q1; Opus, medium)
- [x] B942 The style model and Match my picture (wave Q1; Opus, high)
- [x] B941 The report tool, goldens and thresholds (wave Q2; Opus, high)
- [x] B943 The PNG notes (wave Q2; Opus, medium)
- [x] B946 My style in the app: storage and Settings (wave Q2; Opus, medium)
- [x] B944 The upstream list from the report (wave Q3; Sonnet, medium)
- [x] B945 What MSM can fix itself (wave Q3; Opus, medium)
- [x] B961 Blockloom only: the AI helper's create_texture and the prompt (wave Q3; Opus, medium)
- [x] B962 Blockloom only: Make with AI's reference, Try it, the Showcase and Home (wave Q3; Opus, medium)
- [x] B963 Blockloom only: Draw in the app (wave Q3; Opus, medium)
- [x] B960 Blockloom only: the library's Classic drawer removed, goldens and the examples mirror regenerated (wave Q4; Opus, high)
- [x] B947 The Draw dialog: eight variants, picks and Match my picture (wave Q5; Opus, high)
- [x] B964 Blockloom only: Settings' block picture style removed (wave Q5; Opus, medium)
- [x] B948 e2e, guide (with the Blockloom-only pages), search queries and changelog (wave Q6; Opus and Sonnet)
- [x] B949a The old drawer's last words in the guide, the AI pictures dialog and the Creator's help (wave Q6; Sonnet)
- [x] B949 Close, accepting ADRs 0140 and 0141 (wave Q7; main session)

**Closed 2026-12-06 (B949):** ADRs 0140 and 0141 accepted with findings, the plan deleted (its notes in the ADRs). Blockloom draws 16 of the 101 picture slots; the rest are placeholders with "Blockloom can't draw this yet.". In 1.5.22. Open follow-ups (ADR 0140 F12, ADR 0141 F6): the variants' spread re-measured with the picture checks, Draw again on the Block Studio rows, `art/quality/` out of the app's first paint, a `sideEffects` field or subpath in place of `MAIN_LIBRARY_SIDE_EFFECTS`, an opaque-share check and a recipe-to-recipe distance, search words for I like this, the ingot placeholder's gap in the outline check, a prompt pass over `effects.ts`, `decide.ts` and `villagers-fluids.ts`. Upstream: Blockloom's core 1.6.0 to 1.16.0 wait on the user pushing the tags `core-v1.6.0` and `core-v1.16.0`, then reserve B950 with B966 re-vendors and gives the slots Draw back.
- [x] B950 with B966 Blockloom core 1.17.0 vendored (the user's tag `core-v1.17.0`, bc16f7de, 2026-12-06): 100 of 101 picture slots drawn (the lucky block a placeholder), Draw back on items, plants, worn layers, masks, the effect icon and particles; art-quality 676 cases; wishlist U1 to U22 done, U23 to U28 new.
- [x] B954 First paint under the stop line again (the Blockloom core loaded lazily, `world-recognise` by its subpath; ADR 0135 amended)
- [x] B955 Draw on mob skins (Blockloom's `generateSkin`), shape drawings take the palette, tint and depth, Make with AI's tool colour check reads the head (B950's follow-ups; Opus, medium)
- Reserves: B951 the loop for item pictures (on hold: no item drawing), B952 My style in flows, Surprise me and the AI helper, B953 a sheet in the docs site; B956 to B959 free; B965 a clearer placeholder look (only on the user's word); B967 to B969 free.

### The client batch (ADR 0142, accepted with findings at close B1017, 2026-12-07; the plan folded into the ADR and deleted)

The client-only gaps every batch since 2026-11-22 left for "the next client batch" (coverage audit B15): screens of our own for containers and machines with backgrounds, slot layouts, labels and progress bars, and machines with up to four inputs and four outputs (limits C3, C4); block displays, items and animated models drawn on blocks (C9); a project fluid's own fog (N18); items in mobs' hands and the aiming pose; variants that change the model and size; particle emitters on mobs, held items and thrown items; a portal's own overlay and entry sound (P2); scripts, key binds, the HUD and this batch's features in the eject (B142). Client commands are not made (vanilla has none; ADR 0142 D13). Fabric mod jar only; each new kind and component has a live view (ADR 0142 D14). The spike B1000 is folded into ADR 0142 (2026-12-07: four version seams, one client Mixin for the fluid fog, the portal overlay without a Mixin, the emitter cap 250 a tick, the `ScriptServices` seam in B1013); wave C1 next.

- [x] B1000 Spike: what the client APIs allow, on both targets (wave C0; Opus, high; Gradle)
- [x] B1001 Format, Codecs and the runtime scaffold (wave C1; Opus, high; Gradle)
- [x] B1002 Plugin API 1.39.0 and the client facts (wave C1; Opus, medium)
- [x] B1013 The `ScriptServices` seam and scripts in the eject (wave C1; Opus, high; Gradle)
- [x] B1003 The screen menu and machines with more slots (wave C2; Opus, high; Gradle)
- [x] B1006 Held items, the aim pose and model variants in the runtime (wave C2; Opus, high; Gradle)
- [x] B1009 App scaffold, lowering and validators (wave C2; Opus, medium)
- [x] B1004 Screens drawn on the client (wave C3; Opus, high; Gradle)
- [x] B1005 Block displays (wave C3; Opus, high; Gradle)
- [x] B1010 The Screen Studio (wave C3; Opus, high)
- [x] B1011 The other live views (wave C3; Opus, high)
- [x] B1007 Emitters, fluid fog and the portal overlay (wave C4; Opus, medium; Gradle)
- [x] B1008 Script API 1.9, actions and Rules (wave C4; Opus, medium; Gradle)
- [x] B1012 Library: templates, flows and examples (wave C4; Opus, medium; art by Sonnet)
- [x] B1014 Client features in the eject (wave C5; Opus, high; Gradle)
- [x] B1015 Fixture, parity, client GameTests and CI (wave C5; Opus, high; Gradle)
- [x] B1016 e2e, guide, search, AI helper lines and changelog (wave C6; Opus and Sonnet)
- [x] B1017 Close (wave C7; main session)
- [ ] Follow-up (2026-12-07): `MsmHeldItemsGameTest`'s bow and crossbow tests fail every time when that class runs alone (filter `msm_runtime_gametest:msm_held_items_game_test_*`) but pass in the full run; find what an earlier test leaves behind.
- [ ] The user checks in game (`fixtures/sample-client/README.md`) and looks at ADR 0142's vetoable defaults and the plan's section 2 questions.
- [x] B1020 The GeckoLib aim pose and `aim` animation (wave C6 beside B1016; Opus, medium; Gradle): a controller in `registry/GeoControllers.java` so a GeckoLib mob drawing a bow or crossbow takes `client/mob/AimPose` or plays its `aim` clip, as the runtime's own renderer does since B1006; client GameTest on 26.3; the eject (B1014) carries it.
- [x] B1014b The rest of the client eject (Opus, high; Gradle): screens, machine `slots`, `screen` and the recipe shapes, container `screen`, `slotRole`, held items, the GeckoLib aim pose, a variant's `scale` and `geometry`, emitters (`msm:particles`, `msm:held_particles`, a throwable's `trail`), and the HUD and keys in `ModScriptServices`, through B1014's `runtime-copies.ts`; the ejected `fixtures/sample-client` builds and passes its parity on 26.3.
- Reserves: B1018 vehicles in the eject (only on the user's word), B1019 per-spawn options on project particle types.

### UI polish (ADR 0143, accepted with findings at B1063, 2026-12-08, plan deleted; user 2026-12-07: "improve all the ui", with five screenshots of 1.5.25)

One visual system for every screen: a page column snapped to whole cards, rows without sideways scrolling, a 12-pixel type floor and scale, WCAG 2.2 AA contrast with tokens derived from the theme colours, one card anatomy, a hero that plays the Featured clips, button sizes and badges, distinct card pictures (blocks as cubes), the Game and map Studio's picker on the same grid, Size of everything, visible focus and reduced motion; every brief measured by the same in-page checks and before and after screenshots. Started with an audit of every main screen (B1050), folded into the ADR as D16 to D27 on 2026-12-07: no ids in the default view, three dialog widths, Settings as pages, Studio columns at large windows, one count of things to fix, one control for one thing, empty states, long names, Tab order, Make tiles with pictures, Try it's picker and side panel, the search preview.

- [x] B1050 The audit: every main screen, screenshot and measured (wave U0; `8337b006`): 47 screen ids, `docs/reference/ui-polish/AUDIT.md`
- [x] B1051 Size of everything (wave U0; `c17f5cd7`)
- [x] The orchestrator folds the audit into ADR 0143 and the plan (2026-12-07): D4, D5, D8 and D14 amended, D16 to D27 added, every audit problem given a brief, three new briefs (B1064 to B1066), the U1 briefs written in full
- [x] B1052 The type scale, tokens, contrast (with muted on note), buttons, focus and the checks (wave U1; Opus, medium)
- [x] B1053 Card pictures: distinct, blocks as cubes, the contact sheet, a look for every Creator flow and Make tile (wave U1; Opus, medium)
- [x] B1054 The page column, the whole-card grid and the dialog widths (wave U1; Opus, medium; new files only)
- [x] B1055 Home: the column, rows, cards, badges and tiles (wave U2; Opus, medium)
- [x] B1056 The Game and map Studio (wave U2; Opus, medium)
- [x] B1057 New project, Examples, the Creator and Add element (wave U2; Opus, medium)
- [x] B1058 The Studio shell: header, sections, columns and the preview's frame (wave U2; Opus, medium)
- [x] B1066 The element list, the dock, Problems and one count of things to fix (wave U2; Opus, medium; new at the fold)
- [x] B1059 The hero's stage and the Learn row (wave U3, after B1055; Opus, medium)
- [x] B1060 The toolbar, the status bar, search and Try it's chrome (wave U3; Opus, medium)
- [x] B1061 The World designer, the Modpack Studio, the AI helper panel and the small dialogs (wave U3; Opus, medium)
- [x] B1064 The Studios: plain names, not ids, and small controls (wave U3; Opus, medium; new at the fold)
- [x] B1065 Settings as a list of pages (wave U3, after B1058; Opus, medium; new at the fold)
- [x] B1062 e2e sweep, guide, search words, README pictures, changelog lines (wave U4; Opus and Sonnet): B1062a the e2e sweep (153 of 153 tests, 79 spec files) and the last `ui-shots` run, B1062b the guide, the palette's Bigger, Smaller and Normal size, golden queries, card sentences and changelog lines
- [x] B1063 Close (wave U5; main session)
- [ ] B1073 The leftovers of AUDIT.md "After U3" (named follow-up): small targets (**Pick from pictures**, the Mob Studio's checkboxes and animation select, **Holds**, the compact sound **Play**, **Show what you can make**, the Game Studio's **Got it**, the world seed select), the appearance warning's id, My things' names without a `title`
- [ ] The user looks at ADR 0143's thirteen vetoable defaults and the plan's section 2 question
- Reserves not run: B1067 the light look tuned (not needed), B1068 density for small windows, B1069 a theme gallery in Looks (user's word); B1074 and B1075 free (B1070 to B1072 are World designer part 2's).

**Closed 2026-12-08 (B1063):** ADR 0143 accepted with findings, the plan deleted (what shipped brief by brief, the checks before and after, the exit criteria not met, findings F1 to F14 and the plan's notes in the ADR's "Close (B1063)"). Over every screen at 1,920 and 2,560 in both looks: text under 12 px 1,971 / 2,465 to 0, low contrast 19 to 0, sideways scrolls 16 to 0, cut cards 15 to 0, small targets 1,308 / 1,581 to 11 / 17, focus stops without a ring 29 to 0; ids in the default view 5 and untitled cut text 4 / 7 left (B1073), Try it's cross-hair over the scene by design, the Game tab's and the Mob Studio's Tab walks still at 150 stops. First paint 5,720,657 to 5,698,145 bytes; renderer 20.7 MB of 21. Released as 1.5.27. Awaiting the user's look and HANDOFF "Waiting on the user" item 45. Open follow-ups: the game types' sentences in three places, Bigger and Smaller from Automatic unchecked in the real app, `Modal` without a medium size, a sword look for Weapon, Set up Minecraft folder opening at Vanilla assets, "Loading the test area…" without a ground, What happened's ids (ADR 0143 F1 to F14).

**Next batches, in order:** redstone part 2 (reserve B913: quasi-connectivity and slime or honey sticking, then the flying machine; ADR 0138), Rules on Paper (reserve B793; ADR 0134), then the Try it follow-ups ("Add-on after 1.0 — Try it, the in-app test area" above and ADR 0085's findings).

**User's answer of 2026-12-08** ("do all the recommended"): ADR 0143's thirteen vetoable defaults stand as written, and Size of everything defaults to Automatic.

### Redstone part 2 (ADR 0138 "Part 2", proposed 2026-12-08, accepted with findings at close B1088 the same day; the plan `PLAN-redstone-2.md` deleted; reserve B913)

Quasi-connectivity, slime and honey sticking counted against the push limit, what a piston does to every block measured over each target's registry, parts dropping off a moved block, item frames read by comparators, and, where the spike finds them the same at every place, flowing water and lava, simple things and vibrations; four new showroom contraptions (Flying machine, Slime door, Twelve and no more, Powered from above); plugin API 1.41.0; the 16 named mismatches of `fixtures/redstone-parity` closed or renamed with a sharper cause. New renderer code lazy (first paint 5,698,145 of 5,767,168 bytes; renderer 20.7 of 20.8 MB).

- [x] B1076 Spike: what the game does, measured (wave R0; Opus, high; Gradle)
- [x] B1077 Room in the first paint and the renderer (wave R0; Opus, medium)
- [x] B1078 Plugin API 1.41.0, part 1: the sticking and quasi-connectivity facts B900 measured (wave R0; Opus, medium)
- [x] B1079 The engine: quasi-connectivity, sticking with the push limit, parts dropping off a moved block (wave R1; Opus, high)
- [x] The orchestrator folds B1076's answers into ADR 0138 Part 2 and the plan (before R2)
- [x] B1080 Item frames in the engine (wave R2; Opus, medium)
- [x] B1081 Four new showroom contraptions (wave R2; Opus, medium)
- [x] B1083 Plugin API 1.42.0: the sweep and the spike's numbers (wave R2; Opus, medium)
- [x] B1092 The engine after the spike (wave R3, first; Opus, high)
- [x] B1082 Water and lava flowing in the area (wave R3, after B1092; Opus, high; D12 a go)
- [x] B1084 Things and vibrations (wave R3, after B1092; Opus, high)
- [x] B1085 The live views: Try it, Run its redstone, Redstone in this building, the showroom (wave R4; Opus, medium)
- [x] B1086 Parity on the game: the fixture grows, the push sweep GameTest, the counts (wave R4; Opus, high; Gradle)
- [x] B1093 Land is not a change: still water stays still (added after B1082 and B1084)
- [x] B1094 Try it's redstone wiring after B1085 (frames and things drawn, a ground's and a turned template's frames, the Lightning tool's bolt, the edge lines, the torch's coverage)
- [x] B1087 e2e, guide, search, AI helper lines, changelog lines (wave R5; Opus and Sonnet)
- [x] B1095 Frames in a mod's buildings, and a tick's commands one at a time (added after B1087)
- [x] B1088 Close (wave R6; main session)
- Reserves not run: B1089 vibrations in full, B1090 a bigger area for flying machines, B1091 item frames hung by hand in Try it (all on the user's word). The user's word of 2026-12-08 ("do all the recommended") queues B1091 and B1089 as the "Redstone follow-ups" batch after the Try it follow-ups (section below; both ran and closed at B1188, 2026-12-10); the four new contraptions stay as they are.
- [ ] Follow-ups (ADR 0138 "Close (B1088)", findings F1 to F13): 26.4's rail on honey riding the move before it drops (an engine fix); `buttons.releaseAfterArrowGone` deprecated; a note block's instrument from the block under it; flying machine cases c and e; the blocks that hold water and the hole search as facts, water meeting lava; stop-word phrase ranking for "and gate"; the showroom detail on `RunScene`; a frame's own rotation on a mirrored template; a sweep generator in `tools/` before a third target; the harness flushing commands one at a time.

**Closed 2026-12-08 (B1088):** ADR 0138 Part 2 accepted with findings, the plan deleted (each decision's outcome, the spike's answers as found, the limits, parity counts, budgets, findings F1 to F13 and the plan's notes in the ADR's "Close (B1088)"). Quasi-connectivity for pistons, droppers and dispensers; slime and honey structures counted against the push limit; what a piston does to every block from a measured sweep, checked on the game by a push sweep GameTest on both versions; parts dropping off a moved block by a measured table; item frames read by comparators; vanilla water and lava flowing; items, arrows, minecarts, bodies, lit TNT's fuse and lightning bolts; sculk sensors; the torch's relight and the measured priorities; a tick's commands one at a time; four new contraptions (29, 317 examples); plugin API 1.41.0 and 1.42.0. `fixtures/redstone-parity` at 163 cases a version on the game, the preview 311 of 326 runs (15 named); the B900 traces 162 of 172; the B1076 engine cases 53 of 58, fluids 54 of 54; 110 sim-parity scenarios; e2e `redstone-2-path` (80 spec files). First paint 5,674,364 bytes (925 under the batch's ceiling); renderer 21,622,882 bytes. Released as 1.5.28. Awaiting the user's in-game checks and questions (HANDOFF "Waiting on the user" item 47).

**Next batches, in order:** Rules on Paper (reserve B793; ADR 0134), then the Try it follow-ups ("Add-on after 1.0 — Try it, the in-app test area" above and ADR 0085's findings).

### Rules on Paper (ADR 0144, proposed 2026-12-08, accepted with findings at close B1108, 2026-12-09; the plan `PLAN-rules-on-paper.md` deleted; reserve B793 of ADR 0134)

Rules act on a Paper server: the Paper runtime runs the Rules' generated scripts on Rhino over Paper's API and a project command's event; rules made only of commands on the six games triggers (and, by B1110, a player joining, dying, respawning or every few seconds) play from the data pack alone on Paper, in vanilla packs and in Maps, through a no-mod overlay the Paper and data pack exporters apply; **Fabric keeps today's event and script routes, unchanged** (the user, 2026-12-08: "for now use paper for whatever fabric cant do"); a rule that cannot run on a server is left out with a warning (`export.paper.rule-needs-mod`) and named on **What your server gets**, and the old warning for rules that did not run is removed (B1107). 32 of 69 triggers, 63 of 70 steps, 26 of 27 conditions and 14 of 17 values run on Paper; hand-written scripts run there when they use only what the Paper host has (B1109). Plugin API 1.43.0 (thirteen command forms); Script API stays 1.9; no new kind. ADR 0144 amended from the spike B1096 on 2026-12-09 (A1 to A12).

- [x] B1096 Spike: rules on a real Paper server, measured (wave P0; high; Gradle and Paper; merged 2026-12-08, `docs/reference/spikes/b1096/`)
- [x] B1097 The routes in the catalogue, `ruleRoutes` by host and the Rules profile (wave P0; medium; merged 2026-12-08)
- [x] B1098 Plugin API 1.43.0: thirteen command forms of the function route (wave P0; medium; merged 2026-12-08)
- [x] The fold (2026-12-09, orchestrator): ADR 0144 amended from the spike and the user's answers (A1 to A12): Fabric keeps today's routes; the function route and the Paper script host serve Paper and data-pack outputs through one lowering and a no-mod overlay; a rule that cannot run on a server is left out with a warning; B1109 and B1110 written as briefs; first paint at the fold 5,679,801 bytes, so B1099 wins it back first
- [x] B1099 First paint back, the overlay, the sidecar and the function route's text in the compiler (wave P1; high)
- [x] B1100 The Paper script host (wave P1; high; Gradle)
- [x] B1102 The exporter: the overlay, rule scripts, Rhino, the sidecar, the new codes (wave P1; high)
- [x] B1101 The Paper runtime: commands' events, signals into scripts, reload (wave P2; high; Gradle)
- [x] B1103 The app's staging and session (wave P2; medium)
- [x] B1104 The live views and the words (wave P2; medium)
- [x] B1110 Four player triggers on the function route (wave P2; high)
- [x] B1105 The fixture `fixtures/sample-rules-paper` and Fabric parity (wave P3; high; Gradle)
- [x] B1109 Hand-written scripts on Paper (wave P3; high)
- [x] B1106 Parity on Paper and the workflow (wave P4; high; Gradle and Paper)
- [x] B1107 e2e `rules-paper-path`, guide, search, AI helper lines, changelog (wave P4; medium)
- [x] B1105b Every rule of a shared hook tag is reached (one signal a signal function; a fault on every host found by B1105)
- [x] B1106b The eaten item on Paper, the whole Rules profile and the overlay's safety net; with `84037d63`, `event-eat` back in the `paper` column and the death flake fixed at its cause
- [x] B1108 Close (wave P5; main session)
- User's answers of 2026-12-08 for this batch (recorded here; ADR 0144 itself is amended at its fold): B1109 and B1110 are in the batch; a rule that cannot run on a server does **not** stop the export: the rule is left out with a warning and **What your server gets** names it with its "needs MSM's Fabric mod." sentence (vetoable default 4 of ADR 0144 vetoed). Folded into ADR 0144 A5, A8 and A9 on 2026-12-09.
- Reserve: B1111 free, not run.
- [ ] Follow-ups (ADR 0144 "Close (B1108)", findings F1 to F18): the Paper host's profile for hand-written scripts (`msm.log`, `msm.version`, `msm.getWorld`); an additive command `id` in the Paper index so `command_used` hears a command whose label differs from its path; a command's `feedback` in the index; chest menu actions into the script host; a command that runs a script handler; a rule about a project block named once on Paper; the rules' objective paths reserved; 26.4 login packets for the stand-ins; a template made only of commands on a player trigger.

**Closed 2026-12-09 (B1108):** ADR 0144 accepted with findings, the plan deleted (each decision's outcome, the spike's answers as found, the limits, parity counts per column, budgets, findings F1 to F18 and the plan's facts and notes in the ADR's "Close (B1108)"); ADR 0134 D4, D5 and L7 and ADR 0115 D5 amended. Fabric's routes unchanged; on Paper the function route, the script host on Rhino and a command's event; in a vanilla data pack and a Map the function route, the four player triggers among it; hand-written scripts on Paper when they pass the Paper typings. `fixtures/sample-rules-paper`: `fabric` 41 of 41 on both versions, `datapack` 13 of 13 (Fabric GameTest and Paper), `paper` 41 of 41 (44 of 44 rows); the host's cost 0.44 to 0.57 ms a tick; `sample-game-modes` 64 of 64 on Paper with its arena rules acting. Plugin API 1.43.0; e2e `rules-paper-path`; AI prompt 110,230 of 110,300. In 1.5.29; awaiting the user's checks (HANDOFF "Waiting on the user" item 51).

**Next batches, in order:** Copy a building (ADR 0145, B1112 to B1132; closed at B1132, below), Convert a world (ADR 0146, B1138 to B1150; closed at B1150, below), the Try it follow-ups (ADR 0147, B1156 to B1181; closed at B1178, below), then the Redstone follow-ups (ADR 0138 Part 3, B1184 to B1188 with B1089 and B1091; closed at B1188, below). No batch is queued after them: the next comes from the user's word or the open plans. Spikes of a later batch may run beside an earlier batch's waves where workers and Gradle slots are free.

### Copy a building (ADR 0145, accepted with findings at B1132, 2026-12-09; planned 2026-12-08, the plan deleted at the close; user 2026-12-08: "make an application which is able to look at any building/structure and replicate it and is able to bring it straight to our minecraft world./ other schematics")

Inside MSM: **Copy a building** takes a building from a schematic file (`.litematic`, Sponge `.schem` v1 to v3, legacy `.schematic` through a legacy table measured on the game, vanilla `.nbt`), a box of one of the user's worlds (a server world folder the user points at included), a 3D model (glTF, OBJ, STL, `.bbmodel`) voxelised with block colours from the user's own jar, or photos read by the AI helper with the user's key into a building plan the user fixes by hand; the result is a new kind `msm:building` (131 kinds) made of structure template pieces of at most 32 a side (48 before the fold), with a live assembled view, Walk in it and Try it; **Put it in my world** places it through a data pack function in the game, or straight into a closed save of the target's version with a backup and **Take it back out**; **Export this building…** writes `.schem`, `.litematic` and `.nbt`. Plugin API 1.44.0 (`BuildingFacts`). User's answers of 2026-12-08 ("do all the recommended"): inside MSM; photos and worlds both in scope, server world folders included; straight into the save as ADR 0145 D11 guards it.

- [x] B1112 Spike: formats, saves and `place template` on the game (wave K0; high; Gradle)
- [x] B1113 Spike: the app side (wave K0; high)
- [x] B1114 Spike: the photo route's plans (wave K0; medium)
- [x] The orchestrator folds the spikes into ADR 0145 and the plan (before K1)
- [x] B1115 Facts and plugin API 1.44.0 (wave K1; medium; Gradle)
- [x] B1116 The formats (wave K1; medium)
- [x] B1117 World box, heights and the region writer (wave K1; high)
- [x] B1118 `@msm/buildings`: the model, pieces, replacements, colours (wave K1; medium)
- [x] B1119 The voxeliser (wave K2; medium)
- [x] B1120 The building plan and its generator (wave K2; high)
- [x] B1121 The kind `msm:building` (wave K2; medium)
- [x] B1122 Play's `run_function` and the player's place (wave K2; medium; Gradle)
- [x] B1123 The main service, the worker and IPC (wave K3; high)
- [x] B1124 The AI helper's plan tool (wave K3; medium)
- [x] B1125 The dialog, From a file, From a 3D model, the review step, the entry points (wave K4a; medium)
- [x] B1126 From one of my worlds (wave K4b; medium)
- [x] B1127 From photos and the plan editor (wave K4b; medium)
- [x] B1128 The Building Studio and its live views (wave K4b; medium)
- [x] B1129 Put it in my world (wave K4b; high)
- [x] B1130 `fixtures/sample-buildings` and parity on the game (wave K5; high; Gradle)
- [x] B1131 e2e, guide, search, changelog, the user's check list (wave K5; medium)
- [x] B1132 Close (wave K6; main session)
- Reserves: B1133 Axiom `.bp`, B1134 Bedrock `.mcstructure` (or the converter's B1147), B1135 a selection wand in the game, B1136 a compact block layout for large templates, B1137 free.
- [x] B1123b The copy-building jobs in an Electron `utilityProcess` (the amendment at B1123's merge: a worker thread's heap cap aborts the app)
- [x] B1129b Play's `run_function` in main (`play:runFunction`), the player's place in Play's status, **Where I am standing now**
- [x] B1130b The lowering after B1130's findings: the checked box forceloaded, a marker that waits, chunks forceloaded before kept, relight beside on Take it back out
- Reserves at the close: B1133 (Axiom `.bp`), B1135 (a selection wand) and B1136 (a compact block layout) not run, on the user's word; B1134 done by the world converter's B1147 (with B1131's `.mcstructure` export); B1137 not needed (the user raised `app.asar`'s budget).
- [ ] Follow-ups (ADR 0145 "Close (B1132)", findings F3, F4, F7 and F15 to F24 and the named follow-ups): the plan's panes joined to the roof; 1.12 chest items; Bukkit-style folders on a real server; a given-up marker wait's leftover forceload; the readers' problem messages as plain sentences; the project's own blocks as the dialog's context; large picked files read by path in the jobs process; chosen world folders kept across restarts; an edited piece within 300 ms; **Clear the space first**; a lock check on macOS; a textured whole-building view; glass and leaves see-through.
- **Folded on 2026-12-09** (ADR 0145 "Amendment after the spikes", A1 to A16; the plan's briefs rewritten; every brief on Fable). Two briefs added: - [x] **B1121b** render-time lowering off the critical path (wave K1; medium) and - [x] **B1119b** the building mesher (wave K2; high). Efforts changed: B1116, B1121 and B1125 high. Pieces are 32 cubed (not 48), at most 1,000 a copy; a whole building is drawn in block colours; reserve B1137 is now a trim of `app.asar`, run only if the user declines a larger budget (the plan's question 4). Wave K1 next: B1115, B1116, B1117, B1118, B1121b.

**Closed 2026-12-09 (B1132):** ADR 0145 accepted with findings, the plan deleted (each decision's outcome, the spikes' answers as found, limits CL1 to CL14, sizes, times, parity counts, findings F1 to F24, the named follow-ups and the plan's rules, waves and reserves in the ADR's "Close (B1132)"); DESIGN section 23. **Copy a building** takes a file (`.litematic`, Sponge `.schem` v1 to v3, legacy `.schematic`, `.nbt`, `.mcstructure`), a box of the user's worlds or a server's world folder, a 3D model or photos read into a building plan into the kind `msm:building` of 32-cube pieces (131 kinds), seen live in block colours, walkable and editable; **Put it in my world** by data pack functions in the game (Play's `run_function`, or the line to type) or straight into a closed save with a backup and **Take it back out**; **Export this building…** to `.schem`, `.litematic`, `.nbt` and `.mcstructure`. Plugin API 1.44.0 and 1.45.0; `@msm/buildings`; the jobs in an Electron `utilityProcess`. `fixtures/sample-buildings`: `SampleBuildingsParityTest` 13 of 13 on 26.3 and 26.4, the region writer against the game (`vanilla-buildings.ts`) on both, Paper 7 of 7; 918 GameTests a variant; e2e `copy-a-building-path`. First paint 5,621,230 bytes, renderer 21,909,911 bytes, `app.asar` 33,587,501 bytes at the close; AI prompt 110,268 of 110,300. In 1.5.29 (B1130b after it); awaiting the user's checks (HANDOFF "Waiting on the user" item 48).

### Convert a world (ADR 0146, accepted with findings at B1150, 2026-12-09; planned 2026-12-09, the plan deleted at the close; user 2026-12-08: "also make a world convertor from java to bedrock, bedrock to java, and more")

User's answers of 2026-12-09 ("do all the recommended"): Chunker, downloaded on first use, rather than a converter of MSM's own (ADR 0146 D2 stands); the check on a real Bedrock device covers Bedrock on Windows and a phone, through a `.mcworld` file.

Inside MSM: **Convert a world** turns whole worlds Java to Bedrock and Bedrock to Java through Hive Games' Chunker (MIT, a command-line jar pinned by tag and SHA-256 in each target's facts, downloaded on first use, run with the user's Java), Java worlds forward through Minecraft's own upgrade (the target's server with `--forceUpgrade`) and backwards through Chunker, `.mcworld` in and out, and `.mcstructure` in Copy a building through block tables measured on each target. The source is backed up and never written; every run writes a plain-words report of what converted, became another block or was dropped. Bedrock facts live in `packages/targets`, paired with each Java target (plugin API 1.46.0, `ConversionFacts`); MSM reads Bedrock worlds (read-only LevelDB) for the report. `fixtures/world-converter-parity` converts worlds each way and back and pins the rates. Amulet (licence not confirmed) and GeyserMC's mappings (one Java version, one direction) are not used.

- [x] B1138 Spike: Chunker on MSM's targets (wave V0; high)
- [x] B1139 Spike: reading Bedrock in MSM (wave V0; high)
- [x] The orchestrator folds the spikes into ADR 0146 and the plan (before V1)
- [x] B1140 Facts and plugin API 1.46.0 (wave V1; medium)
- [x] B1141 `@msm/interop` `bedrock/`: the reader and `.mcworld` (wave V1; high)
- [x] B1142 The runner: Chunker and the game's upgrade (wave V1; high)
- [x] B1143 The measured block tables for `.mcstructure` (wave V2; medium)
- [x] B1144 The counter and the report (wave V2; medium)
- [x] B1145 The main service and IPC (wave V2; high)
- [x] B1146 The dialog and the report view (wave V3; medium)
- [x] B1147 `.mcstructure` in Copy a building (wave V3; medium)
- [x] B1148 `fixtures/world-converter-parity` and CI (wave V4; high; Gradle)
- [x] B1149 e2e, guide, search, changelog, the user's check list (wave V4; medium)
- [x] B1150 Close (wave V5; main session)
- Reserves: B1151 entities Chunker leaves out, B1152 a script a person runs on a Bedrock Dedicated Server they downloaded themselves, B1153 Java packs and mods to Bedrock add-ons, B1154 Java worlds older than 1.8.8, B1155 a box out of a Bedrock world in Copy a building. None run at the close; each on the user's word.
- [ ] Follow-ups (ADR 0146 "Close (B1150)", the open findings and the named follow-ups): the release page's digest read once against the pin (the user's); an About > Licences page with Chunker's notice; the service loaded lazily (about 100 KB of `app.asar`); a map of a Bedrock result; a names table and Bedrock's finalized state in the targets' facts; the block-entity states, the kinds' field types and the `+` key in the plugin API; one fact shape for the reader and the runner; the nearest-colour rule for project blocks without a look; stand-in rows passing a property the stand-in lacks; `noise_biomes` and the 26.4 prune; the game's own server jar for the upgrade; the size at which a 2 GB heap fails (a `workflow_dispatch` job); a Windows run of the runner; a 26.4 source's biomes rewritten to 26.3's cells; a carried map's scale set back in a Java result; one run to Bedrock in Bedrock's words; `-p` for part of a world.
- **Folded on 2026-12-09** (ADR 0146 "Amendment after the spikes (B1138 and B1139)", A1 to A12, the answers WQ1 to WQ16, limits WL11 to WL21; the plan's briefs B1140 to B1150 rewritten; every brief on Fable). Chunker 1.21.0 is pinned (Java 26.3 and Bedrock 1.26.60, no 26.4 format): a 26.4 world is converted through 26.3 with its limits said first, not refused. Chunker carries blocks, biomes, block entities, the local player's inventory, maps' pictures, paintings and item frames; mobs and every other entity are lost in any run through it, a Java world going back a version included, and the dialog says so before a run. **B1140 takes plugin API 1.46.0** (not 1.45.0, which Copy a building's B1121 takes) and waits for B1121. The Bedrock reader is MSM's own (little-endian NBT and a read-only LevelDB reader); `.mcstructure`'s reader and writer live in `@msm/interop`; B1143 needs Gradle's slot for the server. `app.asar` share 500 KB (was 400), first paint under 5,620,000 bytes. No Bedrock Dedicated Server in CI (reserve B1152 is a script a person runs).

**Closed 2026-12-09 (B1150):** ADR 0146 accepted with findings, the plan deleted (each decision's outcome, the questions as answered, limits WL1 to WL21, parity rates, sizes, times, findings F1 to F28, the named follow-ups and the plan's rules, waves and reserves in the ADR's "Close (B1150)"); DESIGN section 24. **Convert a world** (File, the palette, Home's tile, Play's menu) turns a Java or Bedrock world or a `.mcworld` into a new world for Bedrock 1.26.60, Java 26.3, Java 26.4 (through 26.3 and the 26.4 game's upgrade) or an older Java version, through the pinned Chunker 1.21.0 (downloaded on first use, SHA-256 checked) and the game's own `--forceUpgrade` forwards, from a backed-up copy, with **What will not come along** before the run and `MSM conversion report.txt` after it; `.mcstructure` in Copy a building through tables measured on each target. Plugin API 1.46.0; `@msm/interop` `bedrock/` and `convert/`; `tools/measure-bedrock-blocks`; the jobs in an Electron `utilityProcess`. `fixtures/world-converter-parity` green twice on GitHub (`world-converter-parity.yml`, the converter on Java 17): Bedrock and back 166 of 170 names, block entities 100 of 101, every finished chunk, biomes 100 %, the player's 10 stacks, map pictures and a comparator's 15 on every route, MSM's LevelDB reader 24,860 of 24,860 records against the converter's library, every state back 73.24 %. e2e `convert-world-path`; 13 golden queries. First paint 5,621,938 bytes at the close (A10's 5,620,000 not met, F3). In 1.5.29; awaiting the user's checks (HANDOFF "Waiting on the user" item 49).

### Try it follow-ups (queued 2026-12-09 on the user's word "do all the recommended"; closed 2026-12-09 at B1178)

Design: [ADR 0147](adr/0147-try-it-follow-ups.md) (accepted with findings at B1178; folded after the spikes: A1 to A20); the plan `PLAN-try-it-follow-ups.md` (briefs B1156 to B1178, reserves B1179 to B1183) is deleted, its notes in the ADR's "Close (B1178)".

- [x] T0 spikes B1156 (on the game) and B1157 (in the app)
- [x] Fold: ADR 0147 amended after the spikes (A1 to A20), the plan's briefs rewritten, first paint ceiling 5,622,230 bytes
- [x] T1 B1158 facts and plugin API 1.47.0, B1159 software drawing, B1160 scaffold (merged 2026-12-09)
- [x] T2 B1161 shapes, B1162 light engine, B1163 light drawn, B1164 sounds, B1165 screens (merged 2026-12-09)
- [x] T3 B1166 held and worn, B1167 mob life, B1168 goals, B1169 portals, B1170 From my world 2 (merged and wired 2026-12-09, with the main session's wiring briefs B1165b and B1169b)
- [x] T4 B1171 pictures, B1172 trees, B1173 drawn, B1174 fixes, B1175 scenarios (163, 11 still known)
- [x] T5 B1177 e2e and guide (B1176 not run: D18 a no-go, 30.7 ms median against 150 ms); with reserves B1179 (ten of the eleven known parity gaps), B1180 (drawing and frame rate) and B1181 (the e2e's loose ends)
- [x] B1178 close
- Reserves: B1179, B1180 and B1181 were used for other work than the plan named (the plan's Bedrock worlds in From my world, a bigger area and Play here are named follow-ups without an id); B1182 (Minecraft's mobs in the picker) and B1183 (the story's person to talk to) not run, on the user's word.
- [ ] Follow-ups (ADR 0147 "Close (B1178)", open findings F1 to F19 and the named follow-ups): the stem soil tag as a target fact (the one `known` scenario); the double chest's half order checked in the game; the chips over the worn row; From my world's corner in scaled travel; `on_trade` and vehicles' events scenarios; `on_travel` events, the travel sound and portals linking; a bigger area (64 by 64 by 48); Bedrock worlds in From my world; Play here; deepslate's private fields in `realBlockFlags`; ADR 0142 CL14 partly superseded; the cooking, stack size and sound set facts into `packages/targets`; a shared base for the two targets' preview facts; the expander cache if edits must be faster; a re-measure on a hardware GPU; Surprise me's items.

**Closed 2026-12-09 (B1178):** ADR 0147 accepted with findings, the plan deleted. Try it walks the user's blocks on Minecraft's measured shapes and surfaces (sprinting, sneaking at edges, swimming), in light and night, with Minecraft's sounds; screens work (crafting by the project's and vanilla's recipes, furnaces, machines, bags); mobs have health, the hurt window, the cooldown and death with drops listed, and follow their goals about right; held and worn items fire with the off hand and four worn slots; `key.*` and `vehicle.*` reach scripts; portals light and take the player to a window of the destination and **Back**; From my world reads any dimension with block entities, frames, the project's mobs, LZ4 and **Where I last stood**; pictures animate at their size; saplings grow into trees; practice players, held and displayed items and chips over mobs are drawn; **Draw without the graphics card**. Plugin API 1.47.0 (`PreviewFacts`), `BlockStateSweepParityTest`, `tools/measure-block-states`. `fixtures/sim-parity` 110 to 163 scenarios (required GameTests 918 to 971 a version; one still known). e2e `tryit-2-path`; 27 golden queries. First paint 5,622,072 bytes (ceiling 5,622,230). Unreleased; awaiting the user's checks (HANDOFF "Waiting on the user" item 52).

### Redstone follow-ups (queued 2026-12-08 on the user's word "do all the recommended"; planned 2026-12-09; closed 2026-12-10 at B1188)

Design: [ADR 0138](adr/0138-redstone-signal-engine.md) "Part 3: the Redstone follow-ups" (accepted with findings at B1188; D19 to D25, the probe's answers R41 to R57, limits RL18 to RL22); the plan `PLAN-redstone-follow-ups.md` (briefs B1184 to B1188 with B1089 and B1091, reserves B1189 and B1190) is deleted, its notes in the ADR's "Close (B1188)". Item frames hung, filled, turned and taken down by hand in Try it, coming down at the game's check after their block goes; sculk sensors hearing game events from the player, mobs and things, every frequency, a comparator reading a sensor, the calibrated sensor's full table, resonance; the builds' own events heard in the parity fixture (R56: the stand-in sends nothing); plugin API 1.48.0. First paint ceiling 5,626,072 bytes (stop line 5,767,168); renderer at most +40 KB, all lazy (stop line 22,858,956).

- [x] B1184 The probe on the game: R41 to R57 on both versions (wave F0; high; Gradle; 2026-12-09, `docs/reference/spikes/b1184/`)
- [x] The orchestrator folds the probe's answers into ADR 0138 Part 3 and the plan (before F1; 2026-12-09: "Amendment after the probe (B1184)", D22 replaced by the builds' own events, RL21 and RL22, first paint ceiling 5,626,072)
- [x] B1185 Facts, plugin API 1.48.0 and the engine's seams (wave F1; medium; `ba2c76d6`)
- [x] B1091 Item frames hung and turned by hand in Try it (wave F2; medium; reserve of ADR 0138 Part 2; `837592c4`)
- [x] B1089 Vibrations in full: game events from the player, mobs and things, every frequency, a comparator reading a sensor (wave F2; high; reserve of ADR 0138 Part 2; `f03574f9`, wired into Try it by the main session's B1089b, `a7bcda9d`)
- [x] B1186 Parity on the game: frames by hand and vibrations in `fixtures/redstone-parity`, the builds' own events before tick 0 (wave F3; high; Gradle; `65551439`, with the engine fixes B1186b, `09e7390a`): 172 cases a version, the preview 331 of 344 runs, 13 named
- [x] B1187 e2e `redstone-3-path`, guide, search, changelog, AI words (wave F4; medium; `4c701f4b`)
- [x] B1188 Close (wave F5; 2026-12-10)
- Reserves not run: B1189 (Part 2's F1 and F3: 26.4's rail on honey, a note block's instrument), B1190 (sculk shriekers, catalysts and the warden; on the user's word). B1090 (a bigger or moving area for flying machines) still waits on the user's word.
- [ ] Follow-ups (ADR 0138 "Close (B1188)", findings F14 to F27 and the named follow-ups): parity cases for a push breaking a tall plant's lower half, a bed's foot and a door's upper half alone, then `withUpperHalves` widened; a vault noticing a player (`piston_movers` still named); `determinism.test.ts` over the fixture's cases, not only the spike's; the composter read at every level (only 4 and 8 now); cauldron, bottle and fish bucket fluid events and `fluid_pickup` measured; container events beyond the chest measured; water flowing into a cobweb washing it away (`flow.ts`); frames from templates, grounds and From my world marked glow; an `item replace block` step's `block_change` on a jukebox or chiseled bookshelf; `worldgen-live-path`'s coarse map redraw over 250 ms locally under load (green in CI); the AI prompt at its 110,300 ceiling (the next words trim or raise); about 2 KB of renderer for each plan's changelog text.
- The four new contraptions stay as they are (the user's answer of 2026-12-08).

**Closed 2026-12-10 (B1188):** ADR 0138 Part 3 accepted with findings, the plan deleted (what shipped, each decision's outcome, the probe's answers as they held with R44 corrected, limits RL18 to RL22, parity counts, budgets, findings F14 to F27 and the plan's notes in the ADR's "Close (B1188)"; DESIGN section 20). In Try it an **Item Frame** and a **Glow Item Frame** hang where the game lets them (a rule over the measured shapes with a flip list, 0 exceptions on both targets), are filled, turned, emptied and taken down by hand as a creative player does, and come down at the game's periodic check after their block goes; sculk sensors hear the 61 measured game events from the engine's changes, the player, mobs and things (nothing while sneaking or for a teleport), with the measured strength, delay, choice, wool, the calibrated table, a comparator reading a sensor and amethyst resonance; **Signal strength** shows a sensor's last frequency. Plugin API 1.48.0. `fixtures/redstone-parity` 163 to 172 cases a version on the game (recorded twice, checked twice); the preview 331 of 344 runs, 13 named (was 311 of 326, 15); spike traces 164 of 172. e2e `redstone-3-path` (86 spec files); ten golden queries (97.92 % first); AI prompt 110,300 of 110,300. First paint 5,625,148 bytes (ceiling 5,626,072); renderer 22,239,557; `app.asar` 34,053,802. In 1.5.30; awaiting the user's checks (HANDOFF "Waiting on the user" item 53).

### Plain everywhere (ADR 0148 proposed, `docs/PLAN-plain-everywhere.md`, planned 2026-12-10 on the user's standing words "keep going and publishing" and "do all the recommended")

Design: [ADR 0148](adr/0148-plain-everywhere.md) (Proposed: D1 to D9, seven vetoable defaults). It finishes one mode (the briefs of `PLAN-one-mode-rest.md` that never ran: B704, B706 to B710 and B715), takes ADR 0143's named follow-up B1073, makes the coverage audit checked by a tool, brings back `wolf_sound_variant`, draws a project cauldron in its fluid's colour (limit N17), and closes the two plans whose work is done, so no plan is open after its close. First paint ceiling 5,629,148 bytes (base 5,625,148; stop line 5,767,168); renderer at most +40 KB, all lazy; `app.asar` at most +80 KB; the AI prompt stays at 110,300 characters.

- [x] E0 B827 Version upgrades closed (ADR 0136 accepted with findings) and the Game and map Studio plan folded into ADR 0132 (main session; docs only; 2026-12-10)
- [ ] E1 B1192 coverage check and the audit made true, B1193 worldgen Studios split, B1194 Recipe, Tag, Names and Pack settings split, B1195 the schema form in words, B1196 a cauldron in its fluid's colour (Gradle)
- [ ] E2 B1197 Structure and Template pool split, B1198 Add asks for a name, B1199 Rule book, Script and Function frames, B1200 small targets and ids (B1073), B1201 `wolf_sound_variant` back (Gradle for one server check)
- [ ] E3 B1202 search's four misses, B1203 leftovers (the block rules view by name, messages, Set up Minecraft folder, the loading line)
- [ ] E4 B1204 e2e `plain-everywhere-path`, guide, search words, changelog, AI words
- [ ] E5 B1205 close (ADR 0148 accepted with findings; this plan and `PLAN-one-mode-rest.md` folded and deleted)
- Reserves: B1206 (What happened in plain words, ADR 0143 F8), B1207 (the game type sentences in one place, ADR 0143 F1), B1208 (plugins' settings pages in Settings' list, ADR 0143 F10); on the user's or the main session's word.
- Questions for the user (plan section 2, defaults in brackets): Add asks only for a name (yes); Every setting keeps the schema's keys (yes); when Minecraft 26.4 ships, the re-pin is the next batch after the running wave (yes); mods save by themselves (no: keep Save).
