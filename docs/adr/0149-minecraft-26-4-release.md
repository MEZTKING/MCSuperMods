# ADR 0149: Minecraft 26.4, the release: the re-pin, the facts measured again, dispense behaviours, and where new mods start

Drafted by the orchestrator on 2026-12-10, after Plain everywhere closed at B1205 and 1.5.31 was cut, when no plan was open. The user's standing words are "keep going and publishing", "keep going and start the next batch after publishing" and "do all the recommended", with the golden rules of the root `CLAUDE.md` (vanilla parity; everything visible live). [ADR 0148](0148-plain-everywhere.md) question 3 ("when Minecraft 26.4 ships, the re-pin is the next batch") went ahead on its default, yes. The plan is [`docs/PLAN-minecraft-26-4.md`](../PLAN-minecraft-26-4.md) (briefs B1209 to B1217; reserves B1218 to B1220).

**Status: Proposed (2026-12-10).**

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

## Status

Proposed (2026-12-10). The waves M0 to M5 go ahead on the user's standing word; the questions are vetoable defaults, asked at the close with the checks (HANDOFF "Waiting on the user" item 56).
