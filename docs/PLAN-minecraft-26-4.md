# Minecraft 26.4, the release: plan and briefs

Orchestrator, 2026-12-10, at commit `b37485bf` (release 1.5.31, after Plain everywhere closed at B1205). Design: [ADR 0149](adr/0149-minecraft-26-4-release.md) (Proposed: D1 to D7, six vetoable defaults). Sources: ADR 0136 "Close (B827)" (B826's dry run and the seven steps the release re-pin needs; findings F7 to F16), `docs/reference/spikes/b826/README.md` sections 3 to 10, ADR 0148 question 3 (on its default: the re-pin is the next batch), `docs/COVERAGE-AUDIT.md` section 1.3's 26.4 gaps, `packages/targets/CLAUDE.md` ("Do re-pin a target"), and the upstream reads in ADR 0149's Context. Brief ids **B1209 to B1217**; reserves **B1218 to B1220**. Work goes ahead on the user's standing words; no question blocks a wave.

What this batch brings:

| Source | What | Carried by |
|---|---|---|
| Minecraft 26.4 released 2026-12-08 (Mojang's manifest) | `mc-26.4` re-pinned to the release by the tool: identity facts, `channel: 'release'`, the change set, the curated half, the tests, goldens and examples | B1209, B1210 |
| ADR 0136 F7 to F11, F13, F16 | `new-target` and `diff-targets` ready for the release run | B1209 |
| ADR 0136 F12; B826 step 5 | The runtime on the release: properties, seams, key-only command arguments, GameTests, server checks | B1211 |
| D2: facts measured on snapshot-7 | Every measured 26.4 fact and parity fixture run again on the release | B1214, B1215 |
| Coverage audit's 26.4 gaps; B826 step 7 | Dispense behaviours (kind, item setting, Studio, live view); command suggestion types classified | B1212 |
| ADR 0136 default 6; D5 | New mods start on 26.4; the version picker and messages say what 26.4 does not have yet; tests and specs that assumed 26.3 as the default | B1213 |
| ADR 0136 F14, F15 | **Update mods** through the one batched Modrinth call; search phrases for updating a mod | B1213, B1216 |

**Not in scope:** Paper on 26.4 (no stable PaperMC build; reserve B1218), GeckoLib on 26.4 (no build; reserve B1219), the 26.4 Java project (an architecture choice; reserve B1220), NeoForge, the reserves and follow-ups of closed batches (ADR 0148 F1 to F15 among them), any 26.5 test version.

## 1. What was checked, and what is true in the code

Checked at `b37485bf` and upstream on 2026-12-10:

- **P1** Mojang's manifest lists `26.4` as a release of 2026-12-08T09:55:40Z; `node tools/new-target/index.ts --check` prints "mc-26.4 (26.4-snapshot-7): 26.4 (release, 2026-12-08) is newer. Re-pin: node tools/new-target/index.ts --repin mc-26.4 --version 26.4" and nothing newer for mc-26.3. mcmeta's `26.4-summary` tag exists: data version 5136, data pack 129.0, resource pack 104.0.
- **P2** `packages/targets/mc-26.4/src/target.ts` line 140 `channel: 'snapshot'`, line 150 `mcdocRef: '1a674539…'`, line 151 `mcmetaRef: '26.4-snapshot-7'`, line 212 `dataVersion: 5127`; against mc-26.3 it lacks `geckolib`, `loadJavaProject` and `paper` and has `changes`, `migrateFrom` and `previous`. `src/index.ts` sets the lazy hooks `loadBuildingFacts`, `loadConversionFacts` (both outside a browser bundle) and `loadPreviewFacts`.
- **P3** Measured 26.4 modules, each with its source in its header: `redstone.ts` (B900 spike, B909), `redstone-sweep.ts` (B1076), `redstone-vibrations.ts` (B1184), `preview-facts/` (`measured.generated.ts`, `measured.jsonl`, `base.generated.ts`, written only by `tools/measure-block-states`), `building-facts/measured.generated.ts` (`tools/measure-building-facts`), `conversion-facts/tables/measured.generated.ts` (`tools/measure-bedrock-blocks`), `designer.ts` (B920 S12 facts, B1030), `controls.ts` (the dump `docs/reference/vanilla-keys/vanilla-keys-26.4.json`), `sound-sets.ts` (the snapshot's client jar, 137 sets; the release has 138 with `fire`).
- **P4** `engine-mod/versions/26.4.properties`: `minecraft_version=26.4-snapshot-7`, `loader_version=0.20.1`, `fabric_api_version=0.165.4+26.4`, `loom_version=1.19.3`, blank GeckoLib, `minecraft_dependency=>=26.4- <26.5-`. `engine-mod/src/mc/26.4/` holds 25 Java files (client registrations, the fluid fog, screens, the entity fluid Mixin, registry seams, three gametest seam checks). Key-only command arguments live in `engine-mod/src/main/java/dev/mcsupermods/runtime/commands/CommandArguments.java`. CI: `.github/workflows/ci.yml` line 102 `mc: ["26.3", "26.4"]`; the Java project and ejected parity steps run only on 26.3 (lines 701 to 780).
- **P5** Upstream on 2026-12-10: Fabric Loader 0.20.1 stable for `26.4`; Fabric API `0.169.3+26.4` (2026-12-09); Loom 1.19.7 newest stable, 1.20.0 at alpha.37; no Fabric GeckoLib build names 26.4; Paper 26.4 builds 1 to 58, all `ALPHA`. Chunker's releases were not reachable (verify at implementation).
- **P6** The release against snapshot-7 (mcmeta registries): new registries `command_suggestion_type` (`ask_server`, `available_sounds`, `literal`, `post_effects`, `summonable_entities`), `dispense_behavior` (27 vanilla behaviours from `armor_stand` to `wither_skeleton_skull`, with `default` and `default_projectile`), `dispense_behavior_type` (24 types: `brush_armadillo`, `charge_respawn_anchor`, `convert_to_mud`, `drop_item`, `empty_bucket`, `equip`, `equip_chest`, `equip_sulfur_cube`, `fill_bottle`, `fill_bucket`, `grow_plant`, `ignite`, `insert_into_container`, `place_armor_stand`, `place_block`, `place_boat`, `place_minecart`, `shear`, `shoot_projectile`, `spawn_golem_from_carved_pumpkin`, `spawn_mob`, `spawn_tnt`, `spawn_wither_from_wither_skeleton_skull`, `transform_block`); `data_component_type` adds `dispense_behavior`; `block_sound_set` adds `fire`; `block_transformer` adds `honeycomb`; `context_key_set` `command` becomes `command_modifier` and `command_predicate`; `command_argument_type` loses the 8 B826 names and gains `bool`, `double`, `float`, `integer`, `long`, `word`, `quoted_string`, `greedy_string` and `pattern`; one sound event (`entity.frostbite.throw`), block tags `triggers_ambient_ice_block_sounds`, `triggers_ambient_ice_crystal_sounds`, `wall_side_shape_override`, damage type tag `cannot_hurt_perching_ender_dragon`. No block, item, entity type or biome changes.
- **P7** `packages/targets/all/src/index.ts` line 45: `defaultTargetId` is the first release target (newest first); `packages/exporters/test/library.test.ts` writes `examples/` on that default (`DEFAULT_TARGET`, line 163), and every `examples/*/msm.project.json` names `mc-26.3` today. 30 files under `app/e2e/` and 79 under `app/test/` name `mc-26.3` or the default.
- **P8** `app/src/renderer/src/components/wizard/StarterWizard.tsx` `TargetSelect` (line 45): a `snapshot` badge and a hint for snapshot targets only. `app/src/renderer/src/session/plain-problems.ts` line 964 words `export.no-paper-target` as "This mod is made for a test version of Minecraft…"; `export.no-java-project-target` (`packages/exporters/src/java-project/index.ts` line 422) has no plain words in the renderer. The Java project menu item reads "Export as a Java project"; the move is "Move to another Minecraft version" (`UPGRADE_TARGET_TITLE`).
- **P9** Generic data kinds are listed in `packages/plugins/datapack/src/kinds/generic.ts` (`GENERIC_DATA_REGISTRIES`, `LIVE_VIEW_REGISTRIES`); each is a `DataFolderKey`, and `Target.folders.data` is a full `Record<DataFolderKey, string>` (`packages/plugin-api/src/target.ts` lines 485 and 3794), so a folder only 26.4 has cannot be added as a `DataFolderKey` without inventing a 26.3 folder. Templates and examples have `supports(target)` (`library.ts` lines 102, 522, 563); kinds do not.
- **P10** Try it's dispenser (`packages/sim/src/redstone/parts/dropper.ts`) drops a random filled slot's item, says an arrow's flight, and says every other dispenser behaviour (line 54).
- **P11** `@msm/sim` names the predicate context `minecraft:command` in `src/local-source.ts` line 1581 and `src/commands/vanilla.ts` line 4584.
- **P12** Budgets at B1205's close: first paint 5,601,147 bytes; renderer 22,271,869; `app.asar` 34,089,628; AI prompt 110,298 of 110,300; e2e 87 spec files; plugin API 1.48.0.

## 2. Decisions and questions for the user

The decisions are ADR 0149 D1 to D7. Asked at the close with the checks (none blocks a wave):

1. New mods start on 26.4; Paper plugins, Java projects and GeckoLib models need 26.3 until their reserves run. Right?
2. 26.3 stays beside 26.4 as a release target. Right?
3. Paper on 26.4 waits for PaperMC's first stable 26.4 build (reserve B1218 runs the day it appears). Right?
4. Dispense behaviours the preview cannot play are said in Try it, not drawn. Enough?
5. The examples and the community repository move to 26.4 with the default. Right?

## 3. Rules for every brief below

These add to `docs/HANDOFF.md` "Rules" and "Rules for every brief", which all apply (worktrees in the scratchpad, commits as the user with no credit or trailer lines and ` [skip ci]`, never `git config`, never `git stash`, owner files complete, no loosened tests).

- **Read first:** root `CLAUDE.md`; ADR 0149 in full; ADR 0136 "Close (B827)" (B826's section and findings F7 to F16); `docs/reference/spikes/b826/README.md`; `packages/targets/CLAUDE.md`; the scoped `CLAUDE.md` of the area; the last DEVLOG entry; section 7.
- **Who runs what:** every brief at the effort its heading names; a stuck brief is rerun at high effort.
- **Files only the orchestrator edits:** root `CLAUDE.md`, `docs/HANDOFF.md`, `docs/ROADMAP.md`, `docs/DESIGN.md`, `docs/COVERAGE-AUDIT.md`, `docs/LIVE-VIEW-AUDIT.md`, `docs/adr/`, the scoped `CLAUDE.md` files (`packages/targets/CLAUDE.md` included), this plan. Lines for them go in the report's "Notes for the plan".
- **Files with one owner at a time across all plans** (HANDOFF): `App.tsx`, `Toolbar.tsx`, `app/e2e/fixtures.ts` and every existing spec, `app/test/search/golden-queries.json`, `packages/ai/src/prompt/` with its pinned hashes, `docs/guide/`, `app/src/main/ipc.ts`. B1213 takes the specs and `fixtures.ts` in M2, B1216 takes all of them in M4; no other brief.
- **Version facts:** only in `packages/targets` and `engine-mod/versions/` (`node tools/check-deps/index.ts`). Every fact a brief writes names its source and date in the module's header or `mc-26.4/CHANGES.md`; a value not read from the release says "(verify at implementation)" and is listed in the report.
- **The tool writes, a person carries (B826, D1):** `tools/new-target` changes only `vendor/`, the generated change set, `CHANGES-draft.md`, `drafts/` and `VERIFY.md`; `target.ts`, `curated.ts` and `engine-mod/versions/` are edited by the brief that owns them, from the tool's report. `src/changes/generated*.json` are never edited by hand.
- **Measured, not guessed (D2):** a measured module is rewritten only by its tool or from its GameTest's output, and its decoder test compares it with that output; a fact that comes out the same keeps its value and gets the release's date and source.
- **Clean room:** the GameTests and measuring tools call the game's public methods and observe; signatures may be read with `javap` (no `-c` on Mojang classes); no Mojang method body is read, decompiled or transcribed; no Mojang file is committed (counts, ids, hashes and paths only).
- **Live view (ADR 0119 D1):** B1212 names its live view and how fast it follows an edit; B1214 names the parity case behind each first-level dispense type.
- **Plain words:** British English, no ids in the default view, versions named from the facts (`mcVersion`), never typed as literals outside `packages/targets`; every new user-facing sentence listed in the report for B1216.
- **Budgets (ADR 0149 D7):**
  - **First paint:** each brief that touches the app or the targets measures before and after on its own base from an empty `app/out` (`pnpm --filter @msm/app build`, then `node tools/check-size/index.ts`). Shares: B1210 20,000 bytes (the grown change set and vanilla files list, the facts), B1212 2,000, B1213 1,500, every other brief 0. **Ceiling 5,601,147 + 24,000 = 5,625,147 bytes**; stop line 5,767,168. A brief over its share stops and reports.
  - **Renderer (lazy only):** at most +40 KB in all: B1212 28 KB (the Studio, the item section and the live view's code in their own chunks), B1213 6 KB, B1216 1 KB, 5 KB spare. Base 22,271,869 bytes; stop line 22,858,956.
  - **`app.asar`:** at most +150 KB (base 34,089,628; stop line 34,603,008): B1210 120 KB (the re-pinned vendored data, compacted), the rest 30 KB. B1216 builds `dist:dir` once and reports it.
  - **The AI prompt:** new lines fit 110,300 characters by rewording; a raise is the close's to record.
- **Gradle:** B1211, B1214 and B1215 only; at most two at once across all plans (M1 and M2: B1211 alone; M3: B1214 and B1215).
- **Tests:** one case an `it`; a named not-matched case that starts to match fails until it leaves the list; no golden rewritten without the report naming why it moved.

## 4. Waves and the owner of each shared file

| Wave | Briefs (effort) | After | Notes |
|---|---|---|---|
| M0 | **B1209** `new-target` and `diff-targets` ready for the release (medium) | | One executor; tools only, and the snapshot's change set rewritten by the tool if the differ's output changes. |
| M1 | **B1210** the re-pin (high) · **B1211** the runtime on the release (high; Gradle) | M0 merged (B1210); B1211 at once | B1211 does its properties, seams, compile and GameTests first; its `run-fabric-server` and parity runs wait until B1210 has merged (it rebases). |
| M2 | **B1212** dispense behaviours (high) · **B1213** where new mods start (medium) | B1210 merged | B1211 may still run. B1213 merges first; B1212 rebases onto it before its last app test run and reports, unfixed, any failure the default's move causes before that. |
| M3 | **B1214** Try it and redstone facts on the release (high; Gradle) · **B1215** world, building, conversion and key facts on the release (high; Gradle) | B1211 merged; B1214 also after B1212 | Two Gradle briefs. |
| M4 | **B1216** e2e, guide, search, changelog, AI words (medium) | M3 merged | One executor. |
| M5 | **B1217** close (main session) | M4 | ADR 0149 accepted with findings; this plan folded in and deleted; then the 1.5.32 cut. |
| Reserve | **B1218**, **B1219**, **B1220** (section 6) | | B1218 and B1219 on the upstream event; B1220 on the user's word. |

| Shared file or folder | Owner |
|---|---|
| `tools/new-target/`, `tools/diff-targets/` (sources and tests) | B1209 (M0); then read-only (B1210 runs them) |
| `packages/targets/mc-26.4/src/changes/generated.json`, `generated.additions.json`, `generated.vanilla-files.json`, `mc-26.4/test/changes.test.ts` | B1209 (M0, only through the tool), then B1210 (M1) |
| `packages/targets/mc-26.4/` `vendor/`, `src/target.ts`, `src/changes/curated.ts`, `src/changes/index.ts`, `src/removed-ids.ts`, `src/migrate.ts`, `src/sound-sets.ts`, `src/vendored.ts`, `src/index.ts`, `CHANGES.md`, `CHANGES-draft.md`, `VERIFY.md`, `drafts/`, `test/` (but the measured modules' tests below), `package.json`; `packages/targets/all/test/` (but the files named for B1214 and B1215); `tools/sync-mcmeta/` (the command report adapter for the release's parsers); `packages/sim/src/local-source.ts` and `src/commands/vanilla.ts` (the predicate context name only); the `mc-26.4` goldens of `packages/plugins/*/test/` and `packages/exporters/test/fixtures/mc-26.4/`; `examples/` | B1210 (M1) |
| `engine-mod/versions/26.4.properties`, `engine-mod/src/mc/26.4/`, `engine-mod/src/main/java/dev/mcsupermods/runtime/commands/CommandArguments.java` and any main source the release breaks (named in the report), `engine-mod/src/gametest/` and `src/test/` comments that name the snapshot, `engine-mod/parity/build.gradle.kts`, `tools/run-fabric-server/`, `.github/workflows/ci.yml` (only if a step needs the release named) | B1211 (M1 to M2) |
| `packages/plugin-api/src/target.ts`, `src/index.ts` (exports), `src/version.ts`, `package.json` (version), `CHANGELOG.md`, `test/`; `packages/targets/mc-26.4/src/target.ts` and a new sibling `src/dispense.ts`, `mc-26.3/src/target.ts` (only if the new optional members need it); `packages/targets/all/test/dispense*.test.ts` (new) | B1212 (M2) |
| `packages/plugins/datapack/src/kinds/generic.ts`, `src/lowering/json-data.ts`, `src/lowering/paths.ts`, `src/templates/registries.ts` (or a new `templates/dispense.ts`), `src/validators.ts`, `src/search.ts`, their tests; `packages/plugins/blocks-items/` (the item's **When a dispenser uses it** words, validator and template, if any); `packages/sim/src/redstone/parts/dropper.ts`, `packages/sim/src/redstone/dispense.ts` (new), `packages/sim/test/redstone/dispense*.test.ts` (new); `app/src/renderer/src/studios/dispense/` (new), `studios/studio-registry.ts`, `studios/blocks-items/ItemStudio.tsx` (one section), `liveviews/registry.ts` (one entry), `app/test/components/studios/dispense*.test.tsx` (new) | B1212 (M2) |
| `app/src/renderer/src/session/plain-problems.ts` | B1213 (M2) until it merges, then B1212 (its one problem's words) |
| `app/src/renderer/src/components/wizard/StarterWizard.tsx`, `components/export-paper-model.ts`, the Java project export's message, `app/src/renderer/src/modpacks/` (**Update mods**), `app/src/main/` modpack update code (named in the report; not `ipc.ts` unless the channel exists), every `app/test/` file that pins the default target, `app/e2e/fixtures.ts` and the existing specs that assume 26.3 as the default | B1213 (M2) |
| `engine-mod/parity/src/main/java/dev/mcsupermods/parity/BlockStateSweepParityTest.java`, `PistonSweepParityTest.java`, `RedstoneParityTest.java`, `StructuresParityTest.java`; `tools/measure-block-states/`; `packages/targets/mc-26.4/src/preview-facts/`, `src/redstone.ts`, `src/redstone-sweep.ts`, `src/redstone-vibrations.ts`; `packages/targets/all/test/redstone*.test.ts`, `preview*.test.ts`; `fixtures/redstone-parity/`, `fixtures/sim-parity/`, `fixtures/structures-parity/`, `fixtures/geo-parity/`; `packages/sim/test/redstone/` (harness, not-matched, parity tests); `docs/reference/spikes/b1214/` (new) | B1214 (M3) |
| `engine-mod/parity/src/main/java/dev/mcsupermods/parity/WorldgenParityTest.java`, `WorldDesignerParityTest.java`, `CarvedCells.java`, `SampleBuildingsParityTest.java`; `tools/measure-building-facts/`, `tools/measure-bedrock-blocks/`; `packages/targets/mc-26.4/src/target.ts` (`worldgen.terrainPreview` and the conversion facts' handover values only), `src/designer.ts`, `src/controls.ts`, `src/building-facts/`, `src/conversion-facts/`; `packages/targets/all/test/terrain-preview.test.ts`, `designer*.test.ts`, `building*.test.ts`, `conversion*.test.ts`, `controls*.test.ts`; `fixtures/worldgen-parity/`, `fixtures/world-designer-parity/`, `fixtures/world-converter-parity/`, `fixtures/sample-buildings/` (26.4 rows); `docs/reference/vanilla-keys/vanilla-keys-26.4.json` and its README; `docs/reference/spikes/b1215/` (new) | B1215 (M3) |
| `app/e2e/minecraft-26-4-path.spec.ts` (new), `app/e2e/fixtures.ts` and every spec, `app/test/search/golden-queries.json`, `app/src/renderer/src/commands/built-in-commands.ts`, `docs/guide/` (`targets.md`, `try-it.md`, `live-world.md`, `world-designer.md`, `redstone.md`, `convert-a-world-check.md`, `adding-to-vanilla.md` or a new page with its sidebar entry in `docs/site/.vitepress/config.ts`), `CHANGELOG.md` `[Unreleased]`, `packages/ai/src/prompt/` and its pinned hashes | B1216 (M4) |

## 5. The briefs

### B1209 `new-target` and `diff-targets` ready for the release (wave M0; medium)

- **Purpose:** ADR 0149 D1's first half: the tool's open findings fixed before its first real run.
- **Read first:** section 3; ADR 0136 F7 to F11, F13 and F16; `docs/reference/spikes/b826/README.md` sections 2, 3, 5 and 9; `tools/new-target/` (`fabric-meta.ts` `newestFabricApi`, `verify.ts`, `make.ts`, `upstream.ts`, `test/`); `tools/diff-targets/` (`diff.ts`, `commands.ts`, its tests and `real-targets.test.ts`); B831's tables in `tools/sync-mcmeta/commands.ts` (`LEGACY_PARSER_OF`, `LEGACY_STRING_TYPE_OF`).
- **Owner files:** the B1209 rows of section 4.
- **Work:**
  - F7: the Fabric API draft is the newest build whose own Minecraft versions (Modrinth's `game_versions` for the `fabric-api` project, one GET with a generic client name) include the pinned version; Maven's newest `+<line>` only when Modrinth cannot be read, marked "(verify at implementation)" in `drafts/`.
  - F8: a change to a named type is reported once, at the type that changed; types that only reach it are left out (a test with a fixture tree: one enum change reached from seven types gives one change).
  - F9: the differ reads B831's tables, so a `command_argument_type` member renamed across namespaces, split or merged is a `renamed` change with its reason and handling `none`, not a manual removal; the key types' merge in command arguments is one change, not thirteen.
  - F11: `VERIFY.md` flags a row only by whole words of four letters or more of a change's subject, not `type`, `tag`, `version`, `stable` or `worldgen`; `blocks.soundTypes` is classed as derived; `@msm/terrain` and `@msm/sim` are listed when noise settings or block states change; `fixtures/sample-plugin` is not a parity fixture.
  - F16: `--check` suggests `--repin` for a patch release on a target's line.
  - F13's half that is the tool's: the `context_key_set` split is reported with both new names as its candidates.
  - Rerun `diff-targets` on the snapshot-7 data; if its output changes (it will for F8 and F9), the generated files are rewritten by the tool and `changes.test.ts`'s counts follow, with the before and after counts in the report.
- **Exit criteria:** `pnpm --filter @msm/tools test`, `pnpm --filter "@msm/target-*" test`, `pnpm typecheck`, `pnpm lint` and `node tools/check-deps/index.ts` green; `node tools/new-target/index.ts --repin mc-26.4 --version 26.4 --dry-run --out <scratch>` runs (exit 0) and its report (counts by area and handling, the drafts, `VERIFY.md`'s flagged rows) is in the brief's report; nothing in `mc-26.4/vendor/` or `target.ts` changed.
- **Out of scope:** the re-pin itself (B1210); the app.

### B1210 The re-pin (wave M1; high)

- **Purpose:** ADR 0149 D1: `mc-26.4` describes the release; B826's steps 1 to 4 and 6.
- **Read first:** section 3; B1209's report; `docs/reference/spikes/b826/README.md` sections 1 to 8 and 10; `packages/targets/CLAUDE.md` "Do re-pin a target"; `mc-26.4/src/target.ts`, `changes/curated.ts`, `CHANGES.md`; `packages/targets/all/test/targets.test.ts` (the `argumentTypes` and `keyOnly` checks); `tools/sync-mcmeta/commands.ts`.
- **Owner files:** the B1210 rows of section 4.
- **Work:**
  - `node tools/new-target/index.ts --check`, then `--repin mc-26.4 --version 26.4` (no `--dry-run`). If vanilla-mcdoc has no commit that carries the release's formats yet, the tool's newest commit is used and the report says which formats lag (ADR 0148 D5's corrections table is the route for a missing field, with the game's files as evidence).
  - `target.ts` by hand from `VERIFY.md` section 1 and the tool's report: `mcVersion` `26.4`, `channel: 'release'`, `dataVersion` 5136, pack formats 129.0 and 104.0 (as the release's `version.json` gives them), both refs, `particles.withOptions` (B826: 22 to 24), `blocks.soundTypes` (to 138 with `fire`), `blocks.vanillaPairs.wax` read again with the `honeycomb` block transformer (say whether the pairs change), `commands.argumentTypes` mapped to the registered names (B826 section 3, and say whether `pattern` or `quoted_string` matter to any of MSM's 44 names), the `fabric` facts (`minecraftDependency` `~26.4`, the Fabric API build B1209's draft names, read again on Modrinth), the header comment. `sound-sets.ts` gains `fire` from the release's data. `src/index.ts`'s and `vendored.ts`'s comments name the release.
  - `curated.ts` (B826 step 3): the argument type changes as `none` with their reason where B1209 has not already made them renames; `context_key_set/command` with a sentence and hint (a loot table of type `command`); the text component change as one `Keybind` entry; sentences for `current_down.radius` and `EquipmentPredicateSlot`; whatever new manual change the release adds over pre-3, each with a sentence or `none` and its reason.
  - Tests typed to the snapshot (B826 step 4): `mcmeta`, `target`, `changes`, `migrate`, `validate-loot`, `games.test.ts`'s `minecraft:command` loot table, `java-upgrade-notes.test.ts`'s planted id, `packages/targets/all`'s version, ref, `withOptions`, `argumentTypes` (through the adapter's inverse) and `keyOnly` checks. `@msm/sim`'s context name follows the game's (P11), with the sim's tests.
  - Goldens (`UPDATE_GOLDENS=1`) where 26.4's pack formats appear; the `examples/` mirror, which moves to 26.4 with the default (P7): the report lists every example the 26.4 default leaves out by `supports` (expected none) and the mirror's file count before and after.
  - `node tools/check-project/index.ts <examples and fixtures> --target mc-26.4 --upgrade-report --json`: the report names `26.4`, 129.0 and 104.0; the counts against B826 section 7.
  - `CHANGES.md`: every hand-verified fact `VERIFY.md` section 3 lists that this brief can read from data (registries, schemas, the command tree), with the release's date and source; the rows that need the game are left for B1211, B1214 and B1215 and listed in the report by owner.
- **Exit criteria:** `pnpm --filter "@msm/target-*" test`, `pnpm --filter @msm/targets test`, the plugin, exporter, schemas, core and sim tests, `pnpm typecheck`, `pnpm lint`, `node tools/check-deps/index.ts`, `node tools/coverage-check/index.ts` (its new folders listed in the report: expected `dispense_behavior`) and `diff-targets --check` green; `node tools/new-target/index.ts --check` says nothing newer for mc-26.4; first paint and `app.asar` measured (shares 20,000 bytes and 120 KB); the app's test suite run once and every failure that comes from the default's move listed for B1213, not fixed.
- **Out of scope:** the runtime (B1211); measured modules (B1214, B1215); the dispense kind (B1212); app source and tests (B1213).

### B1211 The runtime on the release (wave M1 to M2; high; Gradle)

- **Purpose:** ADR 0149 D3; B826 step 5's runtime half.
- **Read first:** section 3; `engine-mod/CLAUDE.md`; `engine-mod/versions/26.4.properties` and `26.3.properties`; `engine-mod/src/mc/26.4/`; `CommandArguments.java`; B826 section 3 and ADR 0136 F12; B525's notes on the structure argument (ADR 0111 "Argument types" and X30, `docs/reference/spikes/b525/`); `tools/run-fabric-server/README` or its `index.ts`; `.github/workflows/ci.yml` engine-mod job.
- **Owner files:** the B1211 row of section 4.
- **Work:**
  - `26.4.properties`: `minecraft_version=26.4`; Fabric API the build for 26.4 by Modrinth's `game_versions` (P5's or newer; recorded with date and source); Loom 1.19.7 unless the build fails, then the first version that builds, named with why; `minecraft_dependency=~26.4`; comments as of the release. The values agree with what B1210 writes in `target.ts` (`fabric`), which `check-deps` or the targets' test compares (say which).
  - `./gradlew build -Pmc=26.4` and `-Pmc=26.3` (26.3 unchanged, as the control). Every 26.4 seam that the release breaks is fixed behind its seam; each named in the report with the change in one line.
  - Key-only command arguments on 26.4: register them as the release registers vanilla's own (`resource` over the registry where B826 section 3 says the key types merged), and prove with the client GameTest that a joined client is not disconnected (B525's failure) and that `/` completion lists the project's command.
  - Every GameTest on 26.4, the headless client GameTests, the parity mod's build, and, after B1210 has merged (rebase), `tools/run-fabric-server`'s checks (the library's vanilla data packs and templates on a 26.4 server, the sample fixtures' parity on the 26.4 content jar) with the counts against the snapshot's; any comment or test text that names the snapshot updated.
- **Exit criteria:** both Gradle variants and `./gradlew -p parity build -Pmc=26.4` green; GameTests and client GameTests green on 26.4 with their counts (971 required GameTests a version today); `run-fabric-server`'s checks green on 26.4 with counts; `node tools/check-deps/index.ts` green; build outputs deleted; a "Try it" line in the report.
- **Out of scope:** measured facts (B1214, B1215); Paper (reserve B1218); GeckoLib (B1219); the Java project (B1220).

### B1212 Dispense behaviours (wave M2; high)

- **Purpose:** ADR 0149 D4: the vanilla parity gap of 26.4's new registries.
- **Read first:** section 3; ADR 0149 D4; the release's vendored vanilla-mcdoc for `dispense_behavior`, `dispense_behavior_type`, the item component and `command_suggestion_type` (after B1210, in `mc-26.4/vendor/vanilla-mcdoc/`); `generic.ts`, `json-data.ts`, `paths.ts`, `templates/registries.ts`; how `block_transformer` got its live view (ADR 0120, `liveviews/registry.ts`); `packages/sim/src/redstone/parts/dropper.ts`, `facts.ts`; `packages/plugin-api/CLAUDE.md` and how 1.48.0 was added (`CHANGELOG.md`); ADR 0130 and ADR 0148 D1 (a Studio's `common` list and More options); `studios/blocks-items/ItemStudio.tsx`.
- **Owner files:** the B1212 rows of section 4.
- **Work:**
  - Plugin API **1.49.0** (the next free minor if taken; say so), additive, `@experimental`: `VersionedDataFolderKey` (`'dispense_behavior'`), `Target.folders.dataSince?: Readonly<Partial<Record<VersionedDataFolderKey, string>>>`, and `items.dispenseBehaviours?` (`DispenseBehaviourFacts`: the types with their settings' names, the vanilla behaviours, the component's name, and which vanilla items use which behaviour where the data says). JSDoc on every member; `API_VERSION`, package version, CHANGELOG, the API's tests. 26.4's values in `mc-26.4/src/dispense.ts` from the release's data, tied to the vendored registries by a test in `packages/targets/all/test/`.
  - The kind `minecraft:dispense_behavior` (133 kinds): lowered by `lowerJsonData` through `dataSince`; on a target without the folder, one problem with plain words (ADR 0149 D4's sentence) and no file. Templates for the common types (at least: place a block, shoot a projectile, drop the item, fill a bucket, spawn a mob), each with `supports` on the fact; search words for each.
  - The Studio: what the dispenser does (the type in words), the type's settings in words, the id and the raw JSON under More options; the item's **When a dispenser uses it** in the Item Studio for project items on 26.4 (the component through `msm:components`; the validator says when the named behaviour does not exist).
  - The live view: the Studio's preview and Try it's dispenser play a behaviour: `packages/sim/src/redstone/dispense.ts` reads the element and the facts; first level for `drop_item`, `shoot_projectile`, `place_block`, `ignite`, `spawn_tnt`, `fill_bucket`, `empty_bucket`, `fill_bottle` and `insert_into_container` where the engine can already do the act (name each that falls short), the rest said once. The view follows an edit within one frame of the Studio's change (say the measured time).
  - `command_suggestion_type`: classified by D4's rule from the vendored mcdoc; the report gives the row for `docs/COVERAGE-AUDIT.md`.
- **Exit criteria:** the plugin API, targets, datapack, blocks-items, sim and app tests, `pnpm typecheck`, `pnpm lint`, `node tools/check-deps/index.ts` and `node tools/coverage-check/index.ts` (no unexplained folder) green; a project with a dispense behaviour and an item using it lowers on 26.4 and is refused in words on 26.3; the vanilla data pack check of `tools/run-fabric-server` (a vanilla server, no Gradle build; verify at implementation) loads the new templates on 26.4; `tryit-path` and `redstone-path` green under `xvfb-run -a`; renderer at most +28 KB lazy, first paint at most +2,000 bytes (measured); the not-yet-played types and the live view's line for `docs/LIVE-VIEW-AUDIT.md` in the report.
- **Out of scope:** parity cases on the game (B1214 records them); e2e and the guide (B1216); Paper.

### B1213 Where new mods start, and what each version has (wave M2; medium)

- **Purpose:** ADR 0149 D5; ADR 0136 F14.
- **Read first:** section 3; ADR 0149 D5; `StarterWizard.tsx` `TargetSelect`; `plain-problems.ts` (the export entries); `export-paper-model.ts`; the Java project export path (`grep -rn "no-java-project-target" packages app/src`); the upgrade notice (`components/StatusBar.tsx` line 59 and ADR 0136 D6); `app/src/renderer/src/modpacks/` and ADR 0136 D9 (`checkModrinthUpdates`); B1210's list of failing app tests.
- **Owner files:** the B1213 rows of section 4.
- **Work:**
  - `TargetSelect`: under the select, one line for each of Paper server plugins, Export as a Java project and GeckoLib models the chosen version does not have (from `paper`, `loadJavaProject`, `geckolib` on the facts), "not yet for this version"; the snapshot badge and hint unchanged for a snapshot.
  - Words: `export.no-paper-target` and `export.no-java-project-target` say, for a release, that this Minecraft does not have it yet and how to move the mod back (the version name from the facts, the menu path "File, Move to another Minecraft version…"), and keep the test-version sentence for a snapshot.
  - **Update mods** in the Modpacks view uses the one batched `checkMods` call (ADR 0136 F14): one request for the pack, not two a mod.
  - Every `app/test/` file and existing e2e spec that assumed 26.3 as the default: a spec that needs Paper, the Java project or GeckoLib picks 26.3 by name; one that only made a mod follows the default; each listed in the report.
- **Exit criteria:** `pnpm --filter @msm/app test`, `pnpm typecheck`, `pnpm lint` green; `targets-path`, `upgrade-path`, `eject-path`, `paper-path`, `rules-paper-path`, `modpacks-path` and `modpack-studio-path` green under `xvfb-run -a`, and every other spec it changed; a new mod starts on 26.4 and shows the three lines; first paint at most +1,500 bytes, renderer at most +6 KB (measured).
- **Out of scope:** the new e2e spec and the guide (B1216); Paper or the Java project on 26.4 (reserves).

### B1214 Try it and redstone facts on the release (wave M3; high; Gradle)

- **Purpose:** ADR 0149 D2 for the preview's facts and the redstone engine's, and B1212's dispense types on the game.
- **Read first:** section 3; `fixtures/redstone-parity/README.md`; `docs/reference/spikes/b1076/README.md`, `b1184/README.md` (the method; their scratch code is read, never imported); `tools/measure-block-states/`; `BlockStateSweepParityTest.java`, `PistonSweepParityTest.java`, `RedstoneParityTest.java`, `StructuresParityTest.java`; the 26.4 measured modules' headers and decoder tests; `fixtures/sim-parity/`, `structures-parity/`, `geo-parity/` READMEs; B1212's report.
- **Owner files:** the B1214 row of section 4.
- **Work:**
  - The block state sweep on the release and `node tools/measure-block-states/index.ts`: `preview-facts/` rewritten by the tool (and 26.3's unchanged); the decoder tests green; the release's differences from the snapshot counted (expected few: no block changed, P6).
  - The push sweep (`pistonSweepParity`) on 26.4; `redstone-sweep.ts` re-encoded from its output if it differs.
  - `fixtures/redstone-parity` recorded twice on 26.4 with no difference between the runs; the preview's count reported against 331 of 344 runs (B1186); a case that differs from the snapshot's recording sends its fact back to measurement: the B900 facts in `redstone.ts` and the B1184 facts in `redstone-vibrations.ts` and the frame facts are read again by the probes' method where a case or a decoded fact differs, and only there; the rest keep their values with the release's date and source.
  - New cases for B1212: a dispenser with a project item whose behaviour is each first-level type, recorded on 26.4; the preview matches each or the type goes back to "said" with its cause.
  - `fixtures/sim-parity`, `structures-parity` and `geo-parity` measured again on 26.4; their READMEs' numbers updated; a number that moves is explained.
  - `docs/reference/spikes/b1214/README.md`: what was run, what moved, the counts; JSON per target only where a tool needs it.
- **Exit criteria:** `./gradlew -p parity blockStateSweepParity`, `pistonSweepParity`, `redstoneParity` and `structuresParity` with `-Pmc=26.4` green, and the same tasks on 26.3 unchanged; `pnpm --filter @msm/sim test`, `pnpm --filter @msm/targets test` green; every 26.4 module's header names the release; first paint +0 (measured); build outputs deleted.
- **Out of scope:** engine changes beyond a fact's value (a mismatch the engine causes goes to the orchestrator as a finding, or is named).

### B1215 World, building, conversion and key facts on the release (wave M3; high; Gradle)

- **Purpose:** ADR 0149 D2 for world generation, the World designer, Copy a building, Convert a world and the controls.
- **Read first:** section 3; `fixtures/worldgen-parity/README.md`, `world-designer-parity/README.md`, `world-converter-parity/README.md`, `sample-buildings/README.md`; `docs/reference/spikes/b920/README.md` (how S12 was read from the client jar); ADR 0146 A9 (handover facts) and its limits; `tools/measure-building-facts/`, `tools/measure-bedrock-blocks/`; `docs/reference/vanilla-keys/README.md` (how B406 dumped the keys); `mc-26.4/src/designer.ts`, `controls.ts`, `building-facts/`, `conversion-facts/`; `target.ts` `worldgen.terrainPreview`.
- **Owner files:** the B1215 row of section 4.
- **Work:**
  - `worldgen-parity` on 26.4 (all seven vanilla noise settings changed after snapshot-7, B826 section 4): biomes, cells and heights; `@msm/terrain`'s numbers for 26.4 in the README; `terrainPreview.approximate` kept or narrowed by what the numbers say.
  - The designer facts (`designer.ts`) read again from the release's client jar by B920's method; `world-designer-parity` on 26.4.
  - `tools/measure-building-facts` and `tools/measure-bedrock-blocks` on the release's server; their generated modules rewritten by the tools; `SampleBuildingsParityTest` on 26.4.
  - Conversion: the handover facts (data versions, chunk status key, biome storage) read again; Chunker's newest release and whether it names 26.4 (verify at implementation; the route through 26.3 and the game's upgrade stays unless Chunker writes 26.4 itself, which is then a finding, not a change); `world-converter-parity`'s 26.4 rows run again with the release's server.
  - The key dump on the release's client (the debug keys renamed, B826 section 2) by B406's method; `controls.ts` and its test follow.
- **Exit criteria:** `./gradlew -p parity worldgenParity`, `worldDesignerParity` and `sampleBuildingsParity` with `-Pmc=26.4` green with their rates; the measuring tools' and the targets' tests green; `world-converter-parity`'s workflow steps for 26.4 run locally once or named with why not; first paint +0 (measured); every 26.4 module's header names the release; build outputs deleted.
- **Out of scope:** `@msm/terrain` engine changes (a rate that falls is a finding); Paper.

### B1216 e2e, guide, search, changelog, AI words (wave M4; medium)

- **Owner files:** the B1216 row of section 4.
- **Read first:** section 3; ADR 0149; every brief's notes (section 7); `app/e2e/plain-everywhere-path.spec.ts`, `upgrade-path.spec.ts` and `targets-path.spec.ts` (the patterns); `docs/guide/targets.md`.
- **Work:** e2e `minecraft-26-4-path` (a new mod starts on 26.4 and shows the three "not yet" lines; a 26.3 mod gets the notice and moves, the report naming 26.4, data pack 129 and resource pack 104; a dispense behaviour added by name, set to place a block, and played in Try it by a powered dispenser; the same mod moved back to 26.3 refusing the behaviour in words); every spec green after the default's move; the guide: `targets.md` (26.4 the release, what waits, moving), a section on dispense behaviours (in `adding-to-vanilla.md`, or a page of its own with its sidebar entry), and every guide mention of the snapshot; search words ("dispense behaviour", "dispenser places block", "what a dispenser does", "minecraft 26.4", "update my mod" ahead of the app's updater, ADR 0136 F15) with golden queries; CHANGELOG `[Unreleased]`; the AI prompt's lines on versions and dispense behaviours with the pinned hashes, inside the budget.
- **Exit criteria:** section 3's; `minecraft-26-4-path` green three runs in a row under `xvfb-run -a` (88 spec files) and the whole suite green once; the golden queries' first-hit rate not lower; first paint at most +0 beyond the shares; `app.asar` reported from `dist:dir`.

### B1217 Close (wave M5; main session)

ADR 0149 accepted with findings (each decision's outcome by brief, the facts that moved on the release and those that held, budgets measured from an empty `app/out` and `dist:dir`, parity counts, findings); ADR 0037 D1's support policy and ADR 0136's defaults 4 and 6 marked as applied; DESIGN §9 updated; ROADMAP ticks, the Phase 7 follow-up "26.4 release re-pin" ticked, a Milestone Log row; HANDOFF state, item 0 and "Waiting on the user" item 56 with section 2's questions and the checks (a new mod on 26.4 in the real game through Play; a 26.3 mod moved; a dispenser using a project item's behaviour in game; Try it's blocks and redstone on 26.4; a world converted to 26.4); `docs/COVERAGE-AUDIT.md` (the 26.4 gaps closed, L9 rewritten), `docs/LIVE-VIEW-AUDIT.md` (133 kinds); root `CLAUDE.md` and `packages/targets/CLAUDE.md`; this plan's notes moved into the ADR and the plan deleted; then the 1.5.32 cut (CI green on the tip, then publish), with `node tools/community-repo` moving the community repository's examples to 26.4.

## 6. Reserves

- **B1218** Paper on 26.4 (Gradle): when `fill.papermc.io/v3/projects/paper/versions/26.4/builds?channel=STABLE` lists a build: `Target.paper` for 26.4, `engine-paper/versions/26.4.properties`, the MockBukkit line, `engine-paper`'s build and Paper parity (`sample-game-modes`, the community checks, `sample-rules-paper`) on 26.4. At each release cut the main session reads Fill once.
- **B1219** GeckoLib on 26.4: when Modrinth lists a Fabric GeckoLib build for 26.4: the `geckolib` facts, `26.4.properties`, the `renderer: geckolib` starters through `supports`, CI's GeckoLib variant on 26.4.
- **B1220** The Java project on 26.4: a spike over `mc-26.3/src/java-project/` (what is version-specific against the runtime's `src/mc/<mc>/` seams) and an ADR choosing a shared generator with per-version seams or a per-target copy; then its own plan. On the user's word.

## 7. Notes from implementation

- **The user's word on the reserves (2026-12-10: "do all of them").** B1218 (Paper on 26.4), B1219 (GeckoLib on 26.4) and B1220 (the Java project on 26.4) are approved. B1218 and B1219 still start only when upstream has a stable Paper build and a Fabric GeckoLib build for 26.4 (checked at each wave); B1220 starts with its spike and ADR now.

- **Planning (orchestrator, 2026-12-10).** Upstream read once by hand for the Context (Mojang's manifest, mcmeta `26.4-summary`, Fabric meta, Modrinth, Fabric's Maven, PaperMC's Fill); Chunker's GitHub releases could not be reached from the planning session. The release adds no block, item, entity type or biome over snapshot-7, so D2's measurements should mostly confirm; the noise settings (B826) and the debug keys are the known movers. The tool goes first (B1209) so the release run is clean; the runtime (B1211) starts beside the re-pin because its compile and GameTests need only the properties, and joins B1210's data for the server checks. The default's move lands with B1210's `channel: 'release'`; its app fallout is one owner's (B1213), merged before B1212 finishes.
- Briefs add their notes here through the orchestrator.
