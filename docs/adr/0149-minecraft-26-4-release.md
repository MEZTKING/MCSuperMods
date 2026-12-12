# ADR 0149: Minecraft 26.4, the release: the re-pin, the facts measured again, dispense behaviours, and where new mods start

Drafted by the orchestrator on 2026-12-10, after Plain everywhere closed at B1205 and 1.5.31 was cut, when no plan was open. The user's standing words are "keep going and publishing", "keep going and start the next batch after publishing" and "do all the recommended", with the golden rules of the root `CLAUDE.md` (vanilla parity; everything visible live). [ADR 0148](0148-plain-everywhere.md) question 3 ("when Minecraft 26.4 ships, the re-pin is the next batch") went ahead on its default, yes. The plan was `docs/PLAN-minecraft-26-4.md` (briefs B1209 to B1217; reserves B1218 to B1220), folded into "Close (B1217)" and deleted at the close.

**Status: Accepted with findings at close B1217 (2026-12-11).** Each decision as built, what moved on the release and what held, parity counts, budgets, findings F1 to F13 and the reserves not run are in "Close (B1217)" below; the plan is folded in there and deleted.

## Context

**Minecraft 26.4 is released.** Mojang's version manifest (`https://piston-meta.mojang.com/mc/game/version_manifest_v2.json`, read 2026-12-10) lists `26.4` as type `release`, released `2026-12-08T09:55:40+00:00`, after `26.4-rc-2` (2026-12-07), `26.4-rc-1` (2026-12-03) and `26.4-pre-1` to `-pre-3`; `latest.release` is `26.4`. `node tools/new-target/index.ts --check` on 2026-12-10 says: "mc-26.4 (26.4-snapshot-7): 26.4 (release, 2026-12-08) is newer. Re-pin: node tools/new-target/index.ts --repin mc-26.4 --version 26.4"; mc-26.3 has nothing newer on its line.

What upstream offers for 26.4 on 2026-12-10 (each read once by hand; the briefs read them again):

| What | For 26.4 | Source |
|---|---|---|
| Version facts | data version 5136, data pack 129.0, resource pack 104.0, protocol 778 (snapshot-7: 5127, 126.0, 102.0) | mcmeta tag `26.4-summary`, `version.json` |
| Fabric Loader | 0.20.1, stable | `meta.fabricmc.net/v2/versions/loader/26.4` |
| Fabric API | `0.169.3+26.4` (2026-12-09), `0.169.2+26.4` (2026-12-07) | Modrinth `fabric-api` versions with `game_versions` `26.4` |
| Loom | newest stable 1.19.7; 1.20.0 is at alpha.37 | `maven.fabricmc.net` metadata |
| GeckoLib for Fabric | none for 26.4 (newest Fabric builds name 26.2, 1.21.1 and 1.20.1; 26.3 has 5.5.7) | Modrinth `geckolib` |
| Paper | builds 1 to 58 of 26.4, all on the `ALPHA` channel; none `STABLE` or `BETA` | `fill.papermc.io/v3/projects/paper/versions/26.4/builds` |
| Chunker | not read (GitHub was not reachable from the planning session) | (verify at implementation) |

**What the release changes against the pinned snapshot-7** (mcmeta `26.4-summary` `registries/data.json` against `packages/targets/mc-26.4/vendor/mcmeta/registries.json`): three new registries (`command_suggestion_type` with 5 members; `dispense_behavior` with 27; `dispense_behavior_type` with 24), the item component `dispense_behavior`, the `block_sound_set` `fire`, the `block_transformer` `honeycomb` (waxing as data), `context_key_set` `command` split into `command_modifier` and `command_predicate`, the `command_argument_type` renames (`brigadier:*` to bare names, `brigadier:string` split into `word`, `quoted_string`, `greedy_string`, `resource_key` and `resource_or_tag_key` merged into `resource` and `resource_or_tag`, a new `pattern`), one sound event (`entity.frostbite.throw`), three block tags, one damage type tag, two languages and three GUI sprites. No block, item, entity type, biome, structure, mob effect, enchantment, particle type or game event is added or removed: Deep Freeze's content (ice caves, the Frostbite) was already in snapshot-7, so every block and mob MSM shows today is the release's.

**What is pinned to snapshot-7 today**, read at `b37485bf`:

- `packages/targets/mc-26.4/src/target.ts`: `channel: 'snapshot'`, `mcVersion` `26.4-snapshot-7`, `dataVersion` 5127, pack formats 126.0 and 102.0, `mcdocRef` `1a674539…`, `mcmetaRef` `26.4-snapshot-7`; no `geckolib`, no `loadJavaProject`, no `paper` (the three members 26.3 has and 26.4 lacks).
- `engine-mod/versions/26.4.properties`: `minecraft_version=26.4-snapshot-7`, `fabric_api_version=0.165.4+26.4`, `loom_version=1.19.3`, `minecraft_dependency=>=26.4- <26.5-`; the runtime's 26.4 seams in `engine-mod/src/mc/26.4/` (25 Java files) were written against the snapshot.
- Facts measured on the snapshot's game, each in its own module of `mc-26.4/src/`: `redstone.ts` (B900, B909), `redstone-sweep.ts` (B1076), `redstone-vibrations.ts` and the frame facts (B1184), `preview-facts/` (`BlockStateSweepParityTest`, `tools/measure-block-states`), `building-facts/` (`tools/measure-building-facts`), `conversion-facts/tables/` (`tools/measure-bedrock-blocks`), `designer.ts` (B920, B1030), `controls.ts` (B406's client dump `docs/reference/vanilla-keys/vanilla-keys-26.4.json`), `sound-sets.ts` (the snapshot's client jar), and `worldgen.terrainPreview` in `target.ts`. The parity fixtures `sim-parity`, `structures-parity`, `worldgen-parity`, `world-designer-parity`, `world-converter-parity`, `geo-parity` and `redstone-parity` hold 26.4 numbers from the snapshot.
- `@msm/targets`' `defaultTargetId` is the first `release` target in newest-first order (`packages/targets/all/src/index.ts` line 45), so setting `channel: 'release'` on mc-26.4 makes 26.4 the version new mods start on, by itself. `examples/` is written on that default (`packages/exporters/test/library.test.ts`, `DEFAULT_TARGET`), so the mirror moves with it.
- The words for a target without Paper say "This mod is made for a test version of Minecraft" (`app/src/renderer/src/session/plain-problems.ts`, `export.no-paper-target`), which is wrong for a release that Paper has not yet built; the version picker's hint (`components/wizard/StarterWizard.tsx` `TargetSelect`) speaks only of snapshots.
- B826's dry run on 26.4-pre-3 ([ADR 0136](0136-version-upgrades-noticed-moved-and-explained.md) "Close (B827)", `docs/reference/spikes/b826/README.md` section 10) listed seven steps the release re-pin needs; the tool's own follow-ups (ADR 0136 F7 to F16: Fabric API drafted as the newest build of the line rather than the pinned version's, one nested enum change reported seven times, the argument type renames invisible to the differ, `VERIFY.md`'s word flags and classes, `--check` silent on patch releases) are still open.
- `docs/COVERAGE-AUDIT.md` section 1 names two 26.4 gaps found by B826 that become bugs under the vanilla parity rule once 26.4 is a release target: dispense behaviours and command suggestion types.

## Decision

### D1. 26.4 is re-pinned to the release with the tool, as ADR 0136 planned

`tools/new-target` gets its open follow-ups first (B1209), so the release run is the system's clean first use: Fabric API drafted from the build whose own `game_versions` names the pinned version; a nested enum change reported once at the type that changed; B831's argument type renames read by the differ, so a rename across namespaces, a split or a merge is a rename with its reason and not eight manual removals; `VERIFY.md`'s "data near it changed" flags by whole words of a change's subject; `blocks.soundTypes` classed as derived; `@msm/terrain` and `@msm/sim` in its lists and `fixtures/sample-plugin` out of the parity list; `--check` suggesting `--repin` for a patch release. Then `--repin mc-26.4 --version 26.4` (B1210) and B826's steps 1 to 4 and 6: the identity facts, `channel: 'release'`, the range `~26.4`, `particles.withOptions`, `blocks.soundTypes`, `blocks.vanillaPairs` (waxing now also from the `honeycomb` block transformer), `commands.argumentTypes` mapped to the registered names, the curated set, the tests typed to the snapshot, the goldens, the examples mirror and `check-project --upgrade-report`. `@msm/sim`'s own predicate context name `minecraft:command` follows the game's two new names.

### D2. Every fact measured on the snapshot is measured again on the release

No 26.4 fact stays "measured on snapshot-7". Each measured module and parity fixture is run again on the release's game, by the tool or GameTest that made it: the block state sweep and `tools/measure-block-states`, the push sweep, `fixtures/redstone-parity` recorded twice, the B1184 probe's vibration and frame cases where a parity case or a decoded fact differs, `sim-parity`, `structures-parity` and `geo-parity` (B1214); `worldgen-parity` (Mojang changed all seven vanilla noise settings after snapshot-7), `world-designer-parity`, the designer facts from the release's client jar, `tools/measure-building-facts`, `tools/measure-bedrock-blocks`, the conversion facts' handover values and the 26.4 rows of `world-converter-parity`, and the client's key dump (the debug keys were renamed) (B1215). A fact that comes out the same keeps its value and gets the new date and source; one that differs is rewritten from the new evidence and its consumers' tests follow. The rule of B826 stands: the tool never edits `target.ts`; a person (the brief) carries each changed fact.

### D3. The runtime builds and passes on the release

`engine-mod/versions/26.4.properties` names `26.4`, the Fabric API build for the release read on Modrinth (`0.169.3+26.4` or newer, by its `game_versions`), the newest stable Loom that builds it (1.19.7 unless it fails; then the first that works, named), and `minecraft_dependency=~26.4`. The 26.4 seams compile against the release; the runtime's key-only command arguments use the merged `resource` and `resource_or_tag` types where the release registers them, checked by the client GameTest that once caught the 26.3 disconnect (B525); every GameTest, the parity mods and `tools/run-fabric-server`'s checks pass on 26.4 as on 26.3 (B1211). CI's matrix is unchanged (`mc: ["26.3", "26.4"]`).

### D4. Dispense behaviours are a kind, an item setting and a live view

The new data pack registry `dispense_behavior` becomes the generic kind `minecraft:dispense_behavior` with a Studio in plain words (what the dispenser does, with the type's own settings, its id under More options), its templates for the common types, and the item component `dispense_behavior` as **When a dispenser uses it** in the Item Studio for project items on 26.4 (through the existing vanilla component passthrough, `msm:components`). A target without the folder does not offer the kind: plugin API **1.49.0** adds an optional record of data folders that only some targets have (`Target.folders.dataSince?`, keyed by a new `VersionedDataFolderKey` with `dispense_behavior` its first member), `lowerJsonData` reads either record, and lowering on a target without the folder gives one plain problem ("Dispense behaviours are new in Minecraft 26.4: move your mod to 26.4 to use them"); the templates' `supports` hides them in Add. The target facts gain `items.dispenseBehaviours?` (the 24 types and their settings' names, the 27 vanilla behaviours and which vanilla items use them), measured from the release's data. Its **live view** is Try it's dispenser: a dispenser holding an item with a behaviour plays that behaviour when powered, first level for the types the preview can already do (drop an item, shoot a projectile, place a block, ignite, spawn TNT, fill and empty buckets and bottles, insert into a container), each named by a parity case of B1214; the other types are said once in plain words (B1212).

**Command suggestion types** are classified by the same brief from the release's vanilla-mcdoc: if a data format refers to the registry, the schema form already offers its five members in words and the coverage row says so; if nothing a data pack or resource pack can write refers to it, the row says "Code only: the game's own command suggestions; nothing a pack makes uses it" and the gap is closed by reason, not by a kind.

### D5. New mods start on 26.4, and each version says what it does not have yet

26.4 becomes the version new mods start on, as ADR 0136's vetoable default 6 says, by `defaultTargetId` as it is. 26.3 stays a release target (ADR 0136 default 4: the newest release, the release before it and the next version's test builds; there are no 26.5 test builds on 2026-12-10). Because 26.4 lacks three things 26.3 has, the version picker says so before the user chooses, in one line each, from the facts and never from a version literal: "Paper server plugins: not yet for this version" (no `paper`), "Export as a Java project: not yet for this version" (no `loadJavaProject`), "GeckoLib models: not yet for this version" (no `geckolib`); and the Paper and Java project messages (`export.no-paper-target`, and `export.no-java-project-target`, which has no plain words in the app today) say "Minecraft 26.4 does not have this yet: move your mod back to 26.3 with File, Move to another Minecraft version… to use it" in words made from the facts (a release without Paper is no longer called a test version). The upgrade notice ([ADR 0136](0136-version-upgrades-noticed-moved-and-explained.md) D6) then tells every 26.3 mod that 26.4 is ready, which is the system's first real notice (B1213, B1216).

### D6. What waits, and why

- **Paper on 26.4** waits for PaperMC's first `STABLE` 26.4 build: [ADR 0134](0134-paper-server-plugins.md) D1 pins the newest stable build, and an alpha build of a server that holds players' worlds is not one MSM should export for. Reserve **B1218** runs the day Fill lists one.
- **GeckoLib on 26.4** waits for a Fabric GeckoLib build for 26.4 on Modrinth; `renderer: auto` mobs already work there with the runtime's own renderer (ADR 0072). Reserve **B1219**.
- **The Java project (eject) on 26.4** needs a decision of its own: the 26.3 generator (`mc-26.3/src/java-project/`, about 48,000 lines) cannot be imported by another target, so either a shared generator with per-version seams or a copy; that is an architecture choice with a spike, reserve **B1220** (a spike and its ADR), on the user's word.

### D7. Budgets

First paint at most +24,000 bytes over the batch's base (5,601,147 bytes at B1205; ceiling 5,625,147; stop line 5,767,168), most of it the grown change set and vanilla files list that ADR 0136 F3 put in first paint (B1210 20,000, B1212 2,000, B1213 1,500, the rest 0; a brief over its share stops and reports, and the orchestrator may then take ADR 0136's follow-up "a lazy vanilla files list" as a brief); the renderer at most +40 KB, all lazy (base 22,271,869; stop line 22,858,956); `app.asar` at most +150 KB (base 34,089,628; stop line 34,603,008), most of it the re-pinned vendored data; the AI prompt stays at 110,300 characters by rewording, a raise only at the close and recorded in [ADR 0125](0125-ai-helper-clarity.md) D7; one new e2e spec file (88).

### Vetoable defaults

1. New mods start on 26.4; Paper plugins, Java projects and GeckoLib models need 26.3 until their reserves run (D5).
2. 26.3 stays a release target beside 26.4 (D5; ADR 0136 default 4).
3. Paper on 26.4 waits for PaperMC's first stable 26.4 build (D6).
4. A dispense behaviour's types that the preview cannot play are said in Try it, not drawn (D4).
5. The examples mirror and the community repository move to 26.4 with the default (D5).
6. A fact measured again that comes out the same keeps its value, with the release's date and source (D2).

## Consequences

- `mc-26.4` is a release target; `channel` `release`, `mcmetaRef` `26.4`, the range `~26.4`; every 26.4 fact names the release as its source. The support policy of [ADR 0037](0037-second-target-mc-26.4-and-target-upgrade.md) D1 is applied as ADR 0136 default 4 says.
- Every 26.3 project gets the upgrade notice; the report names 26.4 and the pack formats 129.0 and 104.0.
- 133 kinds with `minecraft:dispense_behavior`; the coverage audit's two 26.4 gaps are closed (one by a kind, one by a kind or a reason); `docs/LIVE-VIEW-AUDIT.md` gains the dispense behaviour row with its view.
- Plugin API 1.49.0 (additive, `@experimental`): the optional versioned data folders and `items.dispenseBehaviours?`.
- Three things stay 26.3-only and are said where the user chooses: Paper plugins, the Java project and GeckoLib models (reserves B1218 to B1220).
- The release cut after the close is 1.5.32.

## Close (B1217)

Closed by the orchestrator on 2026-12-11 at `a1262921`, docs only. Waves M0 to M4 ran on 2026-12-10 beside the waves of four other plans (Change anything in Minecraft, Bring in a pack or mod, Publish to Modrinth with Project history and Will it slow the game?, Export to Bedrock), which shared no owner file with this one but `plain-problems.ts`, the specs and the golden queries, held in turn as section 4 of the plan said. The reserves **B1218** (Paper on 26.4), **B1219** (GeckoLib on 26.4) and **B1220** (the Java project on 26.4) were not run (below, with their triggers). Everything below is unreleased: it goes into **1.5.32**, cut after this close.

### What shipped, by brief

| Brief | Wave | Commit | What |
|---|---|---|---|
| Planning | | `f416b1b2` | This ADR proposed, the plan, ROADMAP section, HANDOFF state line |
| B1209 | M0 | `78c0c876` | `tools/new-target` and `tools/diff-targets` ready for the release (ADR 0136 F7 to F11, F13, F16) |
| B1211 | M1 | `444e6551` | The runtime on the release: `engine-mod/versions/26.4.properties` (Minecraft 26.4, Fabric API `0.169.3+26.4`, Loom 1.19.7, `~26.4`), the seams the release broke, key-only command arguments on the merged `resource` and `resource_or_tag` types, the client GameTest `MsmCommandClientGameTest` |
| B1210 | M1 | `adf174f5` | `mc-26.4` re-pinned to the release by `--repin`: identity facts, `channel: 'release'`, the change set, `curated.ts`, tests, goldens, the `examples/` mirror and the sample fixtures on the new default |
| B1212 | M2 | `71cbe65e` | Dispense behaviours: plugin API 1.49.0, `mc-26.4/src/dispense.ts`, the kind with seven templates and an example, item validators, Try it's dispenser, the Studio, its live view and **When a dispenser uses it** |
| B1211b | M2 | `81fd89c4` | The runtime's server checks green on the release after B1210; `tools/check-deps` check 6 (each target's Fabric facts against `engine-mod/versions/`) |
| (merge) | M2 | `c8da19ea` | The 26.3 eject's component mirror names `dispense_behavior` as left out on purpose |
| B1213 | M2 | `51dbda95` | Where new mods start: the version picker's not-yet lines, plain words for Paper and the Java project on a release, **Update mods** in one batched call, B1210's 43 app tests and the specs on the new default |
| B1214 | M3 | `ed4061e0` | Try it and redstone facts on the release: the block state sweep (the `fire` sound type), the push sweep, redstone parity recorded twice with B1212's dispense types played on the game, structures, sim and geo parity |
| (fix) | M3 | `7a1d9e02` | Try it shows a Minecraft sound's caption while the clock is paused (B1214's finding on `tryit-path`) |
| B1215 | M3 | `de5f4e10` | World, building, conversion and key facts on the release |
| (fix) | M3 | `67c0db69` | The dispense live view's timing test takes the fastest of three edits |
| B1215b | M3 | `bfa084ca` | The vehicles' fire key moves from R to B on both targets (the release binds R to `key.repeatRecipeOrTrade`) |
| (plan) | | `eee92840` | The user's word on the reserves ("do all of them") |
| B1216 | M4 | `a1262921` | e2e `minecraft-26-4-path`, the guide on 26.4 and dispense behaviours, search words, CHANGELOG, AI words |
| B1217 | M5 | this commit | This close |

### Each decision as built

- **D1 The re-pin with the tool.** B1209 as written: Fabric API drafted from Modrinth's `game_versions` (Maven only when Modrinth cannot be read, marked in `drafts/`); a change reported once at the named type that changed (`once.test.ts`: one enum change reached from seven places gives one); `known-renames.ts` reads `sync-mcmeta`'s adapter tables, so the eight `command_argument_type` renames, the split and the merge are `member-renamed` with their reason in the draft, and the commands changed only by the key types' merge are one change, `commands:(argument types)`; `VERIFY.md` flags by whole terms of four letters or more with stop words; `blocks.soundTypes` classed as derived; `@msm/terrain` and `@msm/sim` listed when noise settings or block states change; the sample plugins out of the parity list; `--check` suggests `--repin` for a patch release. Its dry run went from 162 changes (44 manual) to 143 (29 manual) against 26.3, and from 55 (25 manual) to 34 (8 manual) since snapshot-7; the snapshot's own change set did not move (`diff-targets --check` "Up to date", 126 changes). B1210 then ran `--repin mc-26.4 --version 26.4` (10 s, exit 0): mcmeta `26.4-summary`, vanilla-mcdoc `c70c29dd` (its newest commit, carrying the release's dispense formats; it edits four older formats in place, ADR 0136 F10), 143 changes (29 manual, 3 auto, 111 none), 1,028 additions, vanilla files 866 added, 28 removed, 4 moved, 333 changed. `target.ts` by hand from `VERIFY.md`: the facts in "What moved" below. `curated.ts` words the eight argument type renames (`none`), `commands:(argument types)`, `context_key_set/command`, `Keybind`, `EquipmentPredicateSlot` and `current_down.radius`; `removed-ids.ts` leaves out a removal whose merged handling is `none` (no project holds an argument type id). `@msm/sim`'s predicate contexts are named `command_modifier` and `command_predicate`. The `examples/` mirror and the sample fixtures written for the default moved to 26.4 (2,707 files before and after, 229 project files, none left out by `supports`); the 26.3-only fixtures (`sim-parity`, `worldgen-parity`, `sample-buildings`, `structures-parity`, `live-views`) were not touched. `--check` now says nothing newer for mc-26.4 but a test version of the patch release (`26.4.1-rc-1`), which a release target is not re-pinned to.
- **D2 Every fact measured again.** B1214 and B1215 ran every measuring GameTest and tool on the release; what moved and what held are below. The rule held: a fact that came out the same kept its value with the release's date and source, and each 26.4 module's header names the release.
- **D3 The runtime on the release** as written, with Loom 1.19.7 (1.20.0 still alpha). The seams the release broke, each a 26.3 and 26.4 pair in `src/mc/<mc>/`: command argument types (the game's wrapped number, text and boolean types, the merged key types, `dialog`, `loot_table`, score holders), a command's parse check (the parse box), registry ops that record missing ids, dispensers as data (boats, buckets, throwables and spawn eggs set their `dispense_behavior` on the item), the client's screen and block entity renderer registries, a slot's drawn place; shared sources: `CommandBuilder`'s permission checks, both `getUpdateTag` overloads, the fluid's still and flowing pictures registered apart, a game rule's range read without Brigadier on 26.4, and one shipped empty tag `msm_runtime:no_repair` (F6). A joined client stays connected with the key-only arguments and `/msm_k` completes to `msm_keys` (`MsmCommandClientGameTest`). `tools/check-deps` now compares each target's `mcVersion` and Fabric facts with `engine-mod/versions/<line>.properties` (check 6, four tests). CI's matrix is unchanged.
- **D4 Dispense behaviours** as written, with plugin API **1.49.0** (`VersionedDataFolderKey`, `folders.dataSince?`, `items.dispenseBehaviours?`, all `@experimental`; 1.50.0 and 1.51.0 have since been taken by Bring in a pack or mod). `mc-26.4/src/dispense.ts` holds the component, the 24 types with the settings of the two that take any, the 27 vanilla behaviours with their types and items as patterns, the fallback and the dropper's, tied by `all/test/dispense.test.ts` to the vendored registries, the mcdoc, the item counts (1,686 items, 1,432 on `default`) and the release jar. The kind `minecraft:dispense_behavior` (133 kinds) lowers through `dataSince`; on 26.3 no file is written and `msm.datapack.not-in-this-version` says so in words. Seven templates under **Dispensers** (places the block, shoots it, drops it, fills a bucket, pours a bucket, spawns a mob, lights a fire), offered only where the target has the folder, and the example **Sprinkler dispenser** (319 examples). The item component goes through `msm:components` as a delayed component; three validators (a behaviour on a target without them, a behaviour no pack defines, a material's `repair_items` naming an item tag no pack defines, F6). **When a dispenser uses it** sits under the Item Studio's More options, not in its main area (a deviation from D4's wording: the setting is rare). The Studio says what the dispenser does step by step with the shooting and transforming settings and **Items that use it**. **Live view**: the Studio's view (what the dispenser does before nothing, water, lava, a chest, TNT, a mob and a block, each line saying whether Try it plays it) follows an edit in about 2 ms; Try it's dispenser and dropper play `drop_item`, `shoot_projectile` (arrows; other projectiles and a plain project item said), `place_block`, `ignite`, `spawn_tnt`, `fill_bucket`, `empty_bucket`, `fill_bottle` and `insert_into_container`, and say the other fifteen types once; B1214's cases on the game (table below) made three corrections to the preview. **Command suggestion types** are code only: no data or resource pack format refers to the registry (B1212, from the release's vanilla-mcdoc), so the coverage row says so and no kind is made.
- **D5 New mods start on 26.4** as written. The version picker (`StarterWizard.tsx` `TargetSelect`, `notYetLines` in `wizard-model.ts`) says under the select, from the facts, "Paper server plugins: not yet for this version", "Export as a Java project: not yet for this version" and "GeckoLib models: not yet for this version"; the snapshot badge and hint are unchanged for a test version. `session/version-words.ts` (loaded when an export runs) words `export.no-paper-target` and `export.no-java-project-target` on a release as "Minecraft 26.4 does not have Paper server plugins yet: move your mod back to Minecraft 26.3 with File, Move to another Minecraft version… to make one." (the version to move back to is the newest other release that has it) and keeps the test-version sentence for a snapshot. The upgrade notice tells a 26.3 mod about 26.4 with test versions off (ADR 0136 D6's first real notice), e2e `minecraft-26-4-path` (88 spec files) walks it to the end and back. **Update mods** makes one batched `checkMods` call by the pinned files' hashes (ADR 0136 F14).
- **D6 What waits**: the three reserves, not run (below).
- **D7 Budgets**, measured below.

### What moved on the release, and what held

| Fact | Snapshot-7 | Release | Brief |
|---|---|---|---|
| `mcVersion`, `channel` | `26.4-snapshot-7`, `snapshot` | `26.4`, `release` | B1210 |
| `dataVersion`; data and resource pack formats | 5127; 126.0, 102.0 | 5136; 129.0, 104.0 | B1210 |
| `mcdocRef`, `mcmetaRef` | `1a674539…`, `26.4-snapshot-7` | `c70c29dd…`, `26.4` | B1210 |
| `particles.withOptions` | 22 | 24 (javap over the release jar) | B1210 |
| `blocks.soundTypes`, `sound-sets.ts` | 137 | 138 with `fire` | B1210 |
| `commands.argumentTypes` | `brigadier:*` and the key types | the registered names (`minecraft:integer`, `double`, `bool`, `word`, `greedy_string`; the key-only four on `resource` and `resource_or_tag`) | B1210 |
| `fabric` (API, Loom, range) | `0.165.4+26.4`, 1.19.3, `>=26.4- <26.5-` | `0.169.3+26.4`, 1.19.7, `~26.4` (Loader 0.20.1 held) | B1210, B1211 |
| `items.dispenseBehaviours`, `folders.dataSince` | none | 24 types, 27 behaviours | B1212 |
| Preview facts (block state sweep) | fire and soul fire on `wool` | one sound type more, `fire`, used by both; no shape, light, flag, fluid, damage, speed or fuel changed | B1214 |
| `worldgen-parity`, carved cells | `caves_plains` 209,146, `nether_wastes` 495,211 over ten seeds | 203,541 and 480,025 (as 26.3 carves near a roof; the carvers' files did not change) | B1215 |
| `world-designer-parity` | | 234 values of 12 Nether designs rewritten (the same carving) | B1215 |
| `worldgen.terrainPreview` files | 1,640 | 1,643 (three new block tags) | B1210, B1215 |
| Conversion `save.dataVersion` | 5127 | 5136 | B1215 |
| `controls.ts` | | one new control, `key.repeatRecipeOrTrade` (R, inventory) | B1215 |
| `controls.runtimeKeys.fire` (both targets) | R | B (F5) | B1215b |
| `structures-parity` templates | data version 5127 | 5136; assembled and processed exactly as before | B1214 |
| `sample-buildings` 26.4 pieces | 5127, data pack 126 | 5136, 129 | B1215 |

**Held**, each with the release's date and source: `blocks.vanillaPairs` (the new `honeycomb` block transformer gives exactly the 60 wax pairs); the B900 facts (`redstone.ts`), the push sweep (`redstone-sweep.ts`; 1,361 of 1,361 blocks on 26.4, 1,336 on 26.3), the B1184 vibration facts (`redstone-vibrations.ts`) and the frame facts; `sim-parity` (163 scenarios unchanged); geo parity; the designer facts read again from the release jar by B920's script; the building facts and the Bedrock block tables (byte for byte; both tools now name the Minecraft version in their headers); the conversion's status key, biome storage and the route through 26.3; the sea thresholds and the Nether climate; every key name and code table but the new control; `terrainPreview.approximate` (`biome_layout` and `end`).

### Parity counts

| Check | Result on 26.4 (release) | Snapshot-7 |
|---|---|---|
| Required GameTests (`./gradlew build`) | 971 of 971 (26.3 971 of 971); JUnit 1,564 | 971 |
| Client GameTests | 17 on both versions | |
| Parity GameTests on the content jars (`tools/run-fabric-server`) | 395 in 57 server runs (sample mod 83, mob 10, creatures 12, machines 19, portals 13, particles 12, rules 9, vehicles 15, vanilla blocks 29, villagers 15, plants 22, mobs and commands 31, game modes 7 and 7 as the data pack, rules for Paper 1, community games 40 and 40 as data packs, script 15, client 15) | 395 in 57 |
| The library on a vanilla server | 710 data packs (467 with mod content) in 21 worlds; the game modes pack and 19 community games packs | 616 and 373 in 2 worlds (before the mirror followed the default) |
| Redstone parity (`fixtures/redstone-parity`) | 176 cases (168 vanilla, 4 project blocks, 4 dispense) recorded twice with no case differing; 170 of the 172 earlier cases kept snapshot-7's trace exactly (`tnt` and `things_tnt` differ only at random crater blocks) | 172 |
| The preview through the signal engine | 335 of 348 runs tick for tick (166 of 172 on 26.3, 169 of 176 on 26.4); the same 13 named | 331 of 344 |
| Block state sweep, push sweep, structures parity | green on both versions | |
| Worldgen parity (`worldgenParity`); the vanilla step | 29 dimensions as on snapshot-7 but the carved cells above; biomes 98.40 %, cells 99.15 %, height exact 98.63 % (all but the End); the engine over the fixture 99 of 99; the checkerboard's cells 90.33 % through the engine, 89.83 % in the vanilla step | |
| World designer parity | green after the Nether rewrite; the engine's design parity 148 passed, 2 skipped | |
| Sample buildings (`SampleBuildingsParityTest`) | 13 of 13; the region writer green | 13 of 13 |
| `world-converter-parity` | the 26.4 routes green and written into `measured.json` | |

**Dispense types on the game** (B1214, `fixtures/redstone-parity/builds/dispense.json`, the cases behind the live view): `drop_item` (`dispense_project_items` z 0, `dispense_dropper` z 4), `shoot_projectile` (`dispense_project_items` z 4; a plain project item is kept, so said), `place_block` (z 8, and z 12 passing over to `drop_item`), `ignite` (`dispense_fire_and_tnt` z 0, 4 and 8), `spawn_tnt` (z 12), `fill_bucket` (`dispense_buckets_and_bottles` z 0 and 4), `empty_bucket` (z 8 and 12), `fill_bottle` (z 16 and 20), `insert_into_container` (`dispense_project_items` z 16 and 20, `dispense_dropper` z 0 and 8). The dropper's behaviour read from its data file is confirmed.

### Budgets as measured

| Budget | Base (B1205) | This batch | Tip at the close (`a1262921`) | Limit | |
|---|---|---|---|---|---|
| First paint | 5,601,147 bytes | **+23,554** (B1210 +10,790, B1212 +11,309, B1213 +1,385, B1214 0, B1215 +43, B1216 +27) | 5,649,252 | ceiling 5,625,147; stop line 5,767,168 | The batch met its +24,000; B1212 over its share (F1). The tip holds +24,551 of the other plans' briefs |
| Renderer | 22,271,869 | +52,206 (B1210 +11,938, B1212 +34,261, B1213 +2,316, B1214 +776, B1216 +2,915), of which 23,554 is the first paint above and 28,652 lazy | 22,493,231 | +40 KB lazy; stop line 22,858,956 | The lazy part met; F2 |
| `app.asar` | 34,089,628 | B1210 +28,012 (share 120 KB) | 34,566,667 | +150 KB; stop line 36,700,160 since 2026-12-11 (was 34,603,008) | Met by B1210; the rest of the tip's growth is not separable from the other plans' main services (about 180 kB, the main session's raise of 2026-12-11) |
| AI prompt | 110,298 of 110,300 | 110,296 after B1215b and B1216 | 110,296 | no raise | Met; nothing in ADR 0125 D7 |
| Search golden first rate | 98.69 % (527 of 534), 98.56 % (549 of 557) | 533 of 540 (98.70 %), 555 of 563 (98.58 %) with six new queries | | not lower | Met |
| e2e | 87 spec files | 88 (`minecraft-26-4-path`, three runs in a row); the whole suite once | 88 | one new file | Met |

Measured at the close from an empty `app/out` and `app/dist` (`pnpm build`, `pnpm dist:dir`, `tools/check-size`): the tip above, and B1210's commit `adf174f5` (first paint 5,611,937, renderer 22,283,807, `app.asar` 34,117,640), which B1210 had not reported (F3). The others are the briefs' own numbers on their own bases.

Counts after the batch: **133 kinds** (`minecraft:dispense_behavior`; datapack 64), **334 templates** (data pack 81), 99 starters, **319 examples**; plugin API 1.49.0 from this batch (1.51.0 at the close, from Bring in a pack or mod); `docs/LIVE-VIEW-AUDIT.md` 133 kinds, 124 with a live view, 0 needing one, 9 exempt.

### Findings

- **F1 B1212 over its first-paint share.** +11,309 bytes against 2,000: the kind's templates, validators and search words sit in the eagerly loaded built-in plugins, and the target's dispense facts in the eager target data. B1210 came in 9,210 under its 20,000, so the batch ended 446 bytes under its +24,000. ADR 0148 F1's lesson again: a new generic kind with seven templates costs about 10 KB of first paint, and its share should say so.
- **F2 The renderer's share was counted twice.** The plan's +40 KB "all lazy" did not say whether eager growth counts; the renderer grew 52,206 bytes, 23,554 of it the first paint above. Plans should give the renderer share for lazy chunks only.
- **F3 B1210 reported no first paint or `app.asar`** (its exit criteria asked for both); measured at the close on its commit.
- **F4 The release's noise settings changed only their debug labels.** The Context and P6 expected all seven to change after snapshot-7 (B826 compared with pre-3); B1215's diff of the release's files found only `debug_functions` labels changed. The worldgen numbers that moved are the game's code carving near a roof (snapshot-7 carved 2.7 to 3.1 % more), not data.
- **F5 R was taken on 26.4.** The release binds R to `key.repeatRecipeOrTrade`, which the runtime's vehicle fire key also used; ADR 0088 D5 and D9 keep the runtime's defaults off vanilla's plain keys, so B1215b moved it to B on both targets (only F3+B uses B). A user-visible change in 1.5.32 and an in-game check.
- **F6 A missing repair tag stops a 26.4 world.** 26.4 resolves a repair tag when data packs load; the runtime ships the empty tag `msm_runtime:no_repair` for items without repairs, and B1212's validator names a material's `repair_items` tag that no pack defines.
- **F7 The debug keys were not renamed in the game.** B826 read vanilla-mcdoc's `Keybind` enum, which swaps `key.debug.fpsCharts` and `key.debug.improvedTransparency` for other names; the release's client keeps both (B1215). `curated.ts`'s `Keybind` row still words a rename.
- **F8 The sound set tag still waits.** `tools/coverage-check/reasons.json` keeps two `waits` lines (`data/tags/block_sound_set` and its registry) "on the re-pin of the target that has sound sets (ADR 0064 D4)"; the re-pin happened and no brief owned the tag kind, so on a release target it is now a vanilla parity gap.
- **F9 The samples' move broke a Try it test elsewhere.** `tryit-path`'s rule test failed once the samples moved to 26.4: a Minecraft sound's caption added while the clock is paused did not show until something redrew (fixed at `7a1d9e02`). Two more specs broke on the default's move and were fixed at their cause by B1216 (`convert-world-path` brings the `.mcworld` back to the Java version the converter writes itself; `settings-over-dialog-path` adds the jar after the not-set-up line).
- **F10 The dispense views miss a block's item.** The Studio's **Items that use it** and the live view do not list a project block whose item names the behaviour, and the dispenser's line in Try it names a project item by its id ("msm starter:ruby tiles") (B1216).
- **F11 Loads on a shared machine.** The library's vanilla server run lost one world to the server watchdog once (60 s of class loading), green when run again; `@msm/sim`'s trace-playing tests took 30 s timeouts and the dispense view's timing test the fastest of three edits (`67c0db69`); `world-converter-parity/measured.json` took only the 26.4 routes because the same run's 26.3 `bedrock` route read under one floor under load. Each is load, not a wrong result, but each should be watched on CI.
- **F12 Smaller leftovers:** `packages/terrain/test/parity.test.ts`'s 26.4 `nether_wastes` hold (0.847) is no longer needed (now 0.874, the default's); the docs site's sidebar still reads "Playing and testing" for the page B1216 retitled; Chunker 1.21.0 is still its newest release (its main branch has an unreleased Java 26.4 format at data version 5128), so a 26.4 world still converts through 26.3 (ADR 0146 WL17); B1210 did not say whether the release's new argument types `pattern` and `quoted_string` matter to any of MSM's 44 names.
- **F13 1.5.32 carries other plans' merged work.** The release cut after this close also holds the merged briefs of the four plans that ran beside this one (among them parts of Change anything in Minecraft that show in the app); `CHANGELOG.md`'s `[Unreleased]` describes only this batch, as each plan's own close writes its lines.

### Named follow-ups

In ROADMAP "Minecraft 26.4, the release": F7's `Keybind` row; F8's `minecraft:tag/block_sound_set` kind on 26.4 (through `dataSince` or a tag folder fact) with its two `reasons.json` lines removed; F10's views by the block's item and the dispenser's line by name; F12's parity hold, sidebar label and the two argument types; `node tools/community-repo` moving the community repository's examples to 26.4 (it pushes to another repository, so the main session runs it); the reserves below.

### Reserves not run, and their triggers

- **B1218 Paper on 26.4** waits for PaperMC's first `STABLE` 26.4 build on Fill (`fill.papermc.io/v3/projects/paper/versions/26.4/builds?channel=STABLE`); on 2026-12-10 every 26.4 build was `ALPHA`. Not read again at this close. The main session reads Fill once at each release cut. Approved by the user's word of 2026-12-10 ("do all of them").
- **B1219 GeckoLib on 26.4** waits for a Fabric GeckoLib build for 26.4 on Modrinth (none on 2026-12-10); `renderer: auto` mobs work on 26.4 meanwhile. Approved the same day; read at each release cut.
- **B1220 the Java project on 26.4**, a spike over `mc-26.3/src/java-project/` and an ADR (a shared generator with per-version seams or a per-target copy), then its own plan. Approved by the user's word of 2026-12-10 and not started in this batch: it is the main session's to start. **Run** in `PLAN-approved-reserves.md` under [ADR 0157](0157-java-project-on-every-target.md), closed at B1348 (2026-12-12; the amendment below).

### Vetoable defaults as built

All six were built as written, none vetoed: (1) new mods start on 26.4, and Paper plugins, Java projects and GeckoLib models need 26.3 until their reserves run (B1213); (2) 26.3 stays a release target beside 26.4 (ADR 0136 default 4, applied); (3) Paper on 26.4 waits for a stable build; (4) the fifteen dispense types the preview cannot play are said once in Try it and in the Studio's view; (5) the examples mirror moved to 26.4 with the default (B1210), the community repository after the cut (follow-up); (6) a fact that came out the same kept its value with the release's date and source (B1214, B1215).

### The user's questions

The plan's five questions were never put to the user and are asked with the checks (`docs/HANDOFF.md` "Waiting on the user" item 56): (1) new mods start on 26.4, with Paper plugins, Java projects and GeckoLib models on 26.3 until their reserves run; (2) 26.3 stays beside 26.4 as a release target; (3) Paper on 26.4 waits for PaperMC's first stable build; (4) dispense behaviours the preview cannot play are said in Try it, not drawn; (5) the examples and the community repository move to 26.4 with the default. One more vetoable default from B1215b: the vehicles' fire key is B on both versions.

### From the plan

The plan (`docs/PLAN-minecraft-26-4.md`, deleted at this close) held the facts P1 to P12, the rules, the waves and owners and the briefs; what lasts is here.

- **P1 to P12 as they ended.** P1: Mojang's manifest's `26.4` and mcmeta's `26.4-summary` held, and the re-pin used them. P2: `target.ts` now has `channel: 'release'`, the release's refs and data version; it still lacks `geckolib`, `loadJavaProject` and `paper`. P3: every measured module was measured again and names the release. P4: `26.4.properties` names the release (D3); the Java project and ejected parity steps of CI still run only on 26.3. P5: no upstream was read again at the close. P6: as listed, but the noise settings changed only in their labels (F4) and the debug keys were not renamed in the game (F7). P7: `examples/` and the default-written fixtures name `mc-26.4`. P8: the picker and both messages speak of a release (D5). P9: `folders.dataSince` added beside `folders.data` (D4). P10: the dispenser plays nine types (D4). P11: the sim's context names follow the game's. P12: the budgets above.
- **Rules that worked:** one owner a shared file across five plans running at once, `plain-problems.ts` passing from B1213 to B1212 at B1213's merge; the tool writes and a person carries (no `target.ts` line came from the tool); measured, not guessed, with each module rewritten only by its tool; at most two Gradle briefs at once.
- **Notes from implementation:** the user's word on the reserves (2026-12-10: "do all of them"): B1218, B1219 and B1220 approved, B1218 and B1219 still on their upstream events, B1220 to start with its spike and ADR. The planning read upstream once by hand (Mojang's manifest, mcmeta, Fabric meta, Modrinth, Fabric's Maven, PaperMC's Fill; Chunker's releases only by B1215, through `git ls-remote`). The release added no block, item, entity type or biome over snapshot-7, so D2's measurements mostly confirmed, as the planning expected; the movers were carving near a roof, the fire sound set and one control.

## Amendment (2026-12-12): B1220 planned, then run (closed at B1348)

Reserve **B1220** (the Java project on 26.4) is planned in `docs/PLAN-approved-reserves.md` (deleted at its close B1348) as the spike B1340, then B1220 (the generator moved into a version-free package with per-version seams, 26.3 byte for byte), B1342 (26.4's seams and `loadJavaProject`) and B1345 (the ejected builds and parity on 26.4 in CI), under the new [ADR 0157](0157-java-project-on-every-target.md) (Proposed). When B1342 merges, D5's line "Export as a Java project: not yet for this version" and the 26.4 wording of `export.no-java-project-target` go by themselves (both read the facts). B1218 (Paper) and B1219 (GeckoLib) still wait for upstream and are not in that plan. Proposed; accepted with findings at that plan's close (B1348).

**B1220 closed (B1348, 2026-12-12).** Run as planned: B1340 (`2ca3cac1`), B1220 (`e5e2aeff`), B1342 (`e28601aa`) and B1345 (`50324e7b`) under [ADR 0157](0157-java-project-on-every-target.md), accepted with findings at the same close. **Export as a Java project…** works on 26.4 from the generator 26.3 shares (`@msm/target-java-project`, 26.3's ejects byte for byte); D5's line "Export as a Java project: not yet for this version" and the 26.4 wording of `export.no-java-project-target` went by themselves; on 26.4 `auto` and `vanilla` mobs are drawn by the runtime's renderer copied into the project and `geckolib` mobs are refused by name until B1219; ejected parity on 26.4 270 of 270 locally, CI's eject steps on both versions. Vetoable default (1) now reads: new mods start on 26.4, and Paper plugins and GeckoLib models need 26.3 until B1218 and B1219 run. B1218 and B1219 still wait for upstream.

**B1219 planned (2026-12-12).** Modrinth lists a Fabric GeckoLib build for 26.4 since 2026-12-10 (`5.6-alpha-1`, an alpha); D6 names no channel for GeckoLib, so B1219 runs in `docs/PLAN-follow-ups-2.md` under [ADR 0157](0157-java-project-on-every-target.md)'s amendment "GeckoLib on 26.4 (B1219)" (Proposed), and stops if the build does not compile with the runtime or an ejected project. **B1218** still waits: on 2026-12-12 Fill listed 26.4 builds up to 64, all `ALPHA`, none `STABLE`.

## Status

**Accepted with findings at close B1217 (2026-12-11)**: briefs B1209 to B1216 with B1211b and B1215b; reserves B1218 to B1220 not run (B1218 and B1219 on their upstream events, B1220 on the user's word of 2026-12-10, to be started); findings F1 to F13 and each decision as built in "Close (B1217)" above. [ADR 0037](0037-second-target-mc-26.4-and-target-upgrade.md) D1's support policy and [ADR 0136](0136-version-upgrades-noticed-moved-and-explained.md)'s vetoable defaults 4 and 6 are applied. The plan `PLAN-minecraft-26-4.md` is deleted; its facts, rules and notes are above. Unreleased at the close: in **1.5.32**. Awaiting the user's checks and answers (`docs/HANDOFF.md` "Waiting on the user" item 56). Reserve B1220 run and closed at B1348 (2026-12-12; the amendment above, [ADR 0157](0157-java-project-on-every-target.md); its checks in item 63).

Earlier: **Proposed (2026-12-10).** The waves M0 to M5 went ahead on the user's standing word; the questions were vetoable defaults, asked at the close with the checks.

