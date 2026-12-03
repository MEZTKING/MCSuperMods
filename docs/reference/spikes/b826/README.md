# B826: the 26.4 run of the tools, dry run on 26.4-pre-3

The before-release half of brief B826 (`docs/PLAN-version-upgrades.md`): `tools/new-target --repin mc-26.4 --version 26.4-pre-3 --dry-run`, run on 2026-12-03, and what a re-pin to that version would change. Minecraft 26.4 is not released (Mojang's manifest on 2026-12-03: newest release 26.3, newest test version `26.4-pre-3` of 2026-12-01, after `26.4-pre-2`, `26.4-pre-1` and `26.4-snapshot-8` to `-10`), so nothing in `packages/targets/mc-26.4` was re-pinned: that waits for the release and the plan's question 6. Only paths, counts, ids and hashes are kept here; no Mojang file, no vendored file and no part of the dry run's folder (deleted after the run).

## How it was run

- Before the run, the B823 gap in `tools/new-target` was closed (commit "B826: new-target writes the vanilla files list ..."): a run now writes `src/changes/generated.vanilla-files.json` with `diffVanillaFiles` from both targets' file indexes, a re-pin copies it back (`REPIN_OUTPUTS`), and a re-pin of a target that has the list stops, writing nothing, when the new version's file index could not be read. Tests in `tools/new-target/test/new-target.test.ts` with a fixture tree reader (`fixtureReadTree`, planted added, removed and changed files).
- `node tools/new-target/index.ts --check`: "mc-26.4 (26.4-snapshot-7): 26.4-pre-3 (test version, 2026-12-01) is newer. Re-pin: ... --repin mc-26.4 --version 26.4-pre-3"; mc-26.3 nothing newer. Exit 1, as designed.
- `node tools/new-target/index.ts --repin mc-26.4 --version 26.4-pre-3 --dry-run --out <scratch>`: exit 0 in 13 s. Reads: mcmeta's `26.4-pre-3-summary` (four summary files), the `26.4-pre-3-assets` and `-data` trees (blobless, no contents), vanilla-mcdoc at its newest commit `c4404ccc39596aa6e99a1fe1dc9e56cc3a669865` (exported by `mcdoc-cli`), the feature order files, Mojang's manifest and version JSON, Fabric's meta service and Maven. The folder was 8.1 MB; the download well under the brief's 200 MB.
- To see what the data would do to the code, the dry run's `vendor/` and three generated files were laid over a throwaway export of the branch (`git archive` into the scratch folder, `pnpm i --offline`), outside the repository, and the target tests, the plugin, exporter, schema and core tests and `check-project --upgrade-report` were run there. `target.ts` stayed as it is (a re-pin never edits it), so every number below is what the data alone changes.
- Modrinth was read once by hand for the Fabric API and GeckoLib rows (the tool lists them for a person; it does not fetch Modrinth). Client name `MCSuperMods-new-target (+https://github.com/MEZTKING/MCSuperMods)` throughout.

## 1. The fact diff (`VERIFY.md` section 1)

Six derived facts change; all thirteen others the tool derives are the same.

| Fact | 26.4-snapshot-7 (today) | 26.4-pre-3 (from the data) |
|---|---|---|
| `mcVersion` | `26.4-snapshot-7` | `26.4-pre-3` |
| `dataVersion` | 5127 | 5133 |
| `packFormats.data` | 126.0 | 128.2 |
| `packFormats.resource` | 102.0 | 104.0 |
| `mcdocRef` | `1a674539…` | `c4404ccc…` |
| `mcmetaRef` | `26.4-snapshot-7` | `26.4-pre-3` |

Same: `id`, `channel` (`snapshot`, which is right for a pre-release), `worldgen.featureSteps` (11), `environmentAttributes` (52), `dimensionHeight`, `noiseSettingsDefaultBlock` (false), `vanillaFeatureOrder` (11 steps, identical), `commands.vanillaNames` (94), `entities.saddleTag`, `villagerTypes` (7), `gameRules.vanillaNames` (59), `stats.vanillaCustomStats` (78), `scoreboard.statTypes` (9).

Facts the tool does not derive but the target tests do, which the new data moves (found by the probe's failing tests, section 6):

- `particles.withOptions`: 22 to 24 (`bubble_column_up` takes `pop_chance`, `current_down` a required `radius`; the particle type registry is unchanged).
- `blocks.soundTypes`: 137 to 138 (`block_sound_set` gains `fire`). `VERIFY.md` classes it `H`, so it is not in its "derived but not recomputed" list.
- `commands.argumentTypes`: nine of its 44 parsers are no longer registered (section 3).
- The vendored registry count: 192 to 195 (new `command_suggestion_type`, `dispense_behavior`, `dispense_behavior_type`; none removed).

## 2. The change set

`mc-26.3` to `mc-26.4`, the generated half (`src/changes/generated.json`, sha256 `decdeb44…`):

| | snapshot-7 (in the repository) | pre-3 (dry run) |
|---|---|---|
| Changes | 124 | 162 |
| By area | ids 18, formats 93, commands 5, block states 1, packs 7 | ids 27, formats 109, commands 18, block states 1, packs 7 |
| By handling | 96 none, 25 manual, 3 auto | 115 none, 44 manual, 3 auto |
| Additions (`generated.additions.json`) | 945 | 1,028 |

No change of the snapshot-7 set disappears; five `packs` entries change their `to` (versions and formats); 38 are new:

- **ids, 9, all manual:** the 8 removed `command_argument_type` members (`brigadier:bool`, `:double`, `:float`, `:integer`, `:long`, `:string`, `resource_key`, `resource_or_tag_key`) and `context_key_set/command` (candidate: `command_modifier` or `command_predicate`, ambiguous, name 0.75). The argument types are renames the differ cannot see (another namespace, or a merge or split): `brigadier:<n>` to `<n>` for five, `brigadier:string` split into `word`, `quoted_string`, `greedy_string`, `resource_key` into `resource`, `resource_or_tag_key` into `resource_or_tag` (B831's tables). No project holds one of these ids (MSM's command kind names its own argument types and maps them through the fact), so the curated file can set all eight to `none` with that reason; `context_key_set/command` is a real change for a loot table of `type: "minecraft:command"` (section 6).
- **formats, 16:** new `dispense_behavior` component and resource kinds, `tooltip_display.split_lines`, `item_based_steering` on pigs and striders, `bubble_column_up.pop_chance` (all `none`); `EquipmentPredicateSlot` gains `saddle`, `current_down.radius` is added as required (manual); and **seven manual `type-changed` entries that are one change**: `Keybind`'s enum swaps `key.debug.fpsCharts` and `key.debug.improvedTransparency` for `key.debug.fps` and `key.debug.environmentAttributeOptions`, and the differ reports that again for every type that holds a text component (`TextObject`, `Text`, `TranslationArg`, `SignLines`, `custom_name`, `item_name`, `lore`), whose printed shapes before and after are identical.
- **commands, 13, `none`:** `advancement grant|revoke ... <advancement>` (8), `recipe give|take` (2), `place structure`, `place jigsaw`, `locate structure`: `resource_key` to `resource` and `resource_or_tag_key` to `resource_or_tag`, Mojang's merge of the key types (B831). The command text a player types is the same.

The difference from the old pin (`drafts/since-26.4-snapshot-7.md`, refs mode): 53 changes (25 manual, 3 auto, 25 none). It holds four format changes the 26.3 step does not show, because the newer vanilla-mcdoc changed them in place without a version gate, so the gated comparison sees the new shape on both sides: the loot table `type` became an id of `context_key_set` (was an enum), `noise_threshold` `min_threshold`/`max_threshold` float to double, `tool.damage_per_block` int to `int(1..)`, and `LootTableListRef`.

## 3. `commands.argumentTypes` on pre-3

35 of the 44 parsers are still registered ids. The other nine need mapping through the adapter's tables (`LEGACY_PARSER_OF`, `LEGACY_STRING_TYPE_OF` in `tools/sync-mcmeta/commands.ts`) or a new fact value:

| MSM name | Fact today | Registered on pre-3 as |
|---|---|---|
| `integer` | `brigadier:integer` | `integer` |
| `number` | `brigadier:double` | `double` |
| `boolean` | `brigadier:bool` | `bool` |
| `word` | `brigadier:string` `{type: word}` | `word` |
| `text` | `brigadier:string` `{type: greedy}` | `greedy_string` |
| `structure` (keyOnly) | `resource_key` over `worldgen/structure` | `resource` |
| `structure_or_tag` (keyOnly) | `resource_or_tag_key` | `resource_or_tag` |
| `advancement` (keyOnly) | `resource_key` over `advancement` | `resource` |
| `recipe` (keyOnly) | `resource_key` over `recipe` | `resource` |

`packages/targets/all/test/targets.test.ts` checks each pair against both the vendored tree (converted back to `brigadier:*` by the adapter, but carrying the merged `minecraft:resource` for the key types) and the registry (new names): the first must be checked through the adapter's inverse, and the `keyOnly` test's `/^minecraft:resource(_or_tag)?_key$/` no longer holds. What the runtime does is (verify at implementation): B525 saw a `ResourceArgument` over the structure registry disconnect every client on 26.3, and on 26.4 vanilla's own `/place structure` now uses the merged `resource`, so the runtime's key-only registration and its client GameTest must be read again on the release; the Java project generator's command code likewise.

## 4. The vanilla files list

`src/changes/generated.vanilla-files.json` (sha256 `c66eee98…`, 74 KB): 26.3 to pre-3 names **866 added, 28 removed, 4 moved, 333 changed** (snapshot-7: 823, 26, 5, 319). The file index has 25,954 paths (snapshot-7: 25,913). Between the two pins: 42 added (27 `dispense_behavior` files, 6 textures, 4 tags, 2 languages, a shader, a block sound set, a block transformer), 1 removed (a core shader), 200 changed (144 language files, 24 sounds, 9 shaders, **all 7 vanilla noise settings**, 4 textures, 3 feature pack `pack.mcmeta`, 2 resource pack files, 2 tags, a block model, `sounds.json`, the `straw_bed` sound set, the `axe` block transformer). The noise settings mean `fixtures/worldgen-parity` and `@msm/terrain`'s 26.4 numbers must be measured again.

## 5. Upstream drafts

| Fact | Draft | Checked by hand on 2026-12-03 |
|---|---|---|
| Fabric Loader | 0.20.1 | Fabric meta lists 0.20.1 (stable) for `26.4-pre-3`; same as today. |
| Fabric API | `0.168.1+26.4` | Modrinth: `0.168.1+26.4` is the build for `26.4-pre-3` (2026-12-01). Right, but by luck: the tool takes the newest `+26.4` build, which is right only for the newest test version (pre-2's is `0.168.0`, pre-1's `0.167.1`, snapshot-7's newest `0.166.0`, while the repository pins `0.165.4`). |
| Loom | 1.19.7 | Newest stable on Fabric's Maven (1.20.0 is at alpha.35); whether 1.19.7 builds the runtime on pre-3 is (verify at implementation). |
| Java | 25 | Mojang's version JSON. |
| `fabric.mod.json` range | `>=26.4- <26.5-` | Same as today; a release re-pin should draft `~26.4` (the rule does that for a release version). |
| GeckoLib | blank | Modrinth: no Fabric GeckoLib build for any 26.4 test version (newest builds name 26.2, 1.21.11 and older; 26.3 has 5.5.7). |

## 6. What the new data breaks (the probe)

`@msm/target-mc-26.4` (`vitest`, 168 tests): 13 fail, every one expected of a re-pin that has not edited `target.ts` and the tests: the vendored ref, version, data version and pack format assertions (`mcmeta.test.ts`, `target.test.ts`, `changes.test.ts`), `particles.withOptions`, `blocks.soundTypes`, the registry count (192 to 195), the vanilla files counts (B810 V8's 823), and two that are news:

- `migrate.test.ts` "reports every removed id once": `REMOVED_IDS` gains the nine ids of section 2, and three of them are not found by the test's element builder (it writes `minecraft:<id>` or the bare id, which cannot spell `brigadier:bool`). Curating the eight as `none` (section 2) settles it.
- `validate-loot.test.ts`: the loot table `type` is now an id of `context_key_set`, so an unknown type gives a different problem (no `schema.invalid-enum`).

`@msm/targets` (`packages/targets/all`, 88 tests): 5 fail: the version and ref checks, `particles.withOptions`, the `commands.argumentTypes` registry check (section 3), and `games.test.ts` "writes data forms the vendored mcdoc accepts": its loot table of `type: "minecraft:command"` now warns `schema.unknown-id`, since the `command` context set is gone (`command_modifier`, `command_predicate`). No shipped code writes that loot type; `@msm/sim` uses `minecraft:command` as its own predicate context name (`src/local-source.ts`, `src/commands/vanilla.ts`), which is not a file but should follow the game's names on the release.

`@msm/schemas`, `@msm/core`, `@msm/plugin-api` and the plugins and exporters (results in section 6a) ran on the overlaid data with `target.ts` unchanged.

### 6a. Plugins and exporters on the overlaid data

All pass but one: `@msm/schemas` 2,128, `@msm/core` 231, `@msm/plugin-api` 112, the plugins (controls 64, datapack 369, entities 252, models-anim 52, resourcepack 105, games 400, blocks-items 1,152, structures 79, rules 584, worldgen 196, scripting 220, library 2,466 with 45 skipped), so no golden moves while `target.ts` is unchanged (the pack formats in the goldens come from it). `@msm/exporters`: 2,344 pass, 200 skipped, 1 fails: `java-upgrade-notes.test.ts` plants a removed id taken from the change set, which is now `brigadier:bool`, and the Java project notes then name `minecraft:brigadier:bool` ("Minecraft 26.4-snapshot-7 no longer has brigadier:bool."), a sentence no user should see. Curating the eight argument types as `none` (section 2) takes them out of the notes and of the removed-id view.

## 7. The report a 26.3 project gets for pre-3

`node tools/check-project/index.ts <168 folders> --target mc-26.4 --upgrade-report --json` over `examples/` and `fixtures/`, on the probe and, for comparison, on the branch (snapshot-7):

- 167 moves (the 26.4 worldgen-parity fixture is on 26.4 already). For every one, the number of things that need the user, change by themselves, are done and are to do is **the same** on pre-3 as on snapshot-7. All 146 examples need nothing. The two projects that need something are the same as before: `fixtures/sim-parity/project` (a fluid that behaves like nothing) and `fixtures/worldgen-parity/mc-26.3` (5: `interpolated`); four fixtures carry files that are not part of a project (`expectations.json`, `lowered/`, `tools/`), as before.
- Only the counts of Minecraft's own news grow: additions 945 to 1,028, "does not touch your mod" 116 to 154 (commands 5 to 18, formats 92 to 108, ids 18 to 27). None of the 44 manual changes reaches a project: the seven text component changes match no element.
- The "What your players need" rows still say `26.4-snapshot-7`, resource pack 102 and data pack 126, because they come from `target.ts`, which a re-pin leaves to a person. The report a user would see after the real re-pin says `26.4-pre-3` (or the release), 104.0 and 128.2, and the Fabric API row moves with `fabric.api`.

## 8. `VERIFY.md`

119 checkboxes: 3 in section 2 (Fabric API on Modrinth, the Gradle wrapper, GeckoLib), 78 in section 3 (73 dated rows of `mc-26.4/CHANGES.md`, last read between 2026-11-07 and 2026-11-23, 15 more with only their section's date of 2026-11-05; the one "What changed from 26.3" row; four hand facts no row names: `folders.resource`, `items.armorMaterials`, `items.rangedPull`, `worldgen.terrainPreview`), 31 in section 4 (the target, targets and diff-targets checks, goldens, examples, both Gradle builds, `run-fabric-server`, 24 fixtures) and 7 in section 5 (ADR 0136 D11's manual work). Ten values are marked "(verify at implementation)". Fourteen rows are flagged "data near it changed"; the useful ones are `dataVersion`, `particles`, `commands` and `commands.argumentTypes`; others are matched only by short words (`tag`, `type`, `version`, `worldgen`, `stable`).

The rows that need the real game with a screen (the user's checks once re-pinned): the client GameTests (the 32 command argument types in the client's tree, key-only ones especially), the in-game checks of every sample fixture, `fixtures/sim-parity`, `structures-parity`, `worldgen-parity` and `geo-parity` measured again, the curated `default_block` in-game check, and the F-rows read with `javap` over the new client jar (mob effects, throwables, the thrown item renderer).

## 9. Findings for ADR 0136

**Right, unaided:**

- The six identity facts, and that nothing else the tool derives moved; `channel` stays `snapshot` for a pre-release.
- The new registries (`dispense_behavior`, `dispense_behavior_type`, `command_suggestion_type`) and pack versions the brief foresaw (data 128.x, resource 104.0).
- The command report: 1,277 arguments converted from the nested format, 7 type renames, and the converted tree loads in the function checker (the `mcfunction*` tests pass on it).
- The vanilla files list, once written (the fix above), and its file index from the blobless trees.
- `--check` names the right command.
- The Fabric Loader, Java and range drafts.

**Drafted wrongly or noisily:**

- Fabric API: the newest `+<line>` build, not the build for the pinned version; right today only because pre-3 is the newest. A draft should read the build's own Minecraft version (Modrinth's `game_versions`, or the jar's `fabric.mod.json` from Maven).
- One nested enum change is reported as seven manual changes (every type holding a text component). The differ should report a change once at the type that changed and not again at types that only reach it.
- The 8 `command_argument_type` renames are `member-removed` (manual) with no candidate: renames across namespaces, splits and merges are invisible to the candidate finder. B831's tables know them; the differ could read them, or the curated file sets them.
- The 13 commands entries for the key types' merge are `none` but listed; with the merge known they could be left out or folded into one entry.
- `VERIFY.md`'s "data near it changed" flags rows by any word of a change's subject longer than two letters, so `tag`, `type`, `version`, `worldgen` and `stable` flag rows that have nothing to do with the change; `blocks.soundTypes` is classed hand-verified though a test derives it; `fixtures/sample-plugin` is listed as a parity fixture (it is an external plugin sample); `@msm/terrain` and `@msm/sim` are not listed though seven noise settings changed.
- Without the fix, a re-pin would have left `generated.vanilla-files.json` at snapshot-7 and `diff-targets --check` failing.

**Could not know:**

- In-place mcdoc edits without a version gate (section 2's four) are invisible to the gated 26.3 step; only the refs diff from the old pin shows them, and whether they are game changes or mcdoc corrections needs a person.
- What the runtime and the Java generator do with the merged key argument types (section 3), the Loom version that builds, GeckoLib (none), and behaviour (debug keys renamed, `item_based_steering`, the new dispenser data) that only the game shows.
- Whether `0.168.1+26.4` and Loader 0.20.1 run the runtime: only the Gradle builds and GameTests say.

## 10. What the real re-pin at the release needs

1. Run `--check`, then `--repin mc-26.4 --version 26.4` (the release); the release changes `channel` to `release` and the range to `~26.4` (the tool drafts both; `channel` must be set in `target.ts` by hand on a re-pin).
2. In `target.ts`: the six identity facts, `particles.withOptions`, `blocks.soundTypes`, and `commands.argumentTypes` mapped to the new registry names (section 3), with the `all` test reading the tree through the adapter's inverse and the `keyOnly` test rewritten.
3. In `curated.ts`: the eight argument type removals as `none` (no project holds them), `context_key_set/command` with a sentence and hint (loot tables of type `command`), the text component changes folded into one `Keybind` entry or set to `none`, `current_down.radius` and `EquipmentPredicateSlot` sentences.
4. Tests typed to snapshot-7: `mcmeta`, `target`, `changes` (V8's counts), `migrate` (the nine new removed ids), `validate-loot` (the new problem code), `games.test.ts`'s `minecraft:command` loot table, `@msm/exporters`' `java-upgrade-notes.test.ts` (its planted id).
5. `drafts/engine-mod.properties` to `engine-mod/versions/26.4.properties` after reading Fabric API's build on Modrinth for the release; the runtime's key-only command arguments, both Gradle variants, the GameTests, `run-fabric-server`, and the parity fixtures (worldgen-parity for the seven noise settings).
6. Goldens (`UPDATE_GOLDENS=1`) where the pack formats appear, the `examples/` mirror, and `check-project --upgrade-report` again, whose report should then name the release and the new pack formats.
7. Coverage: `dispense_behavior` is a new data pack kind and item component (vanilla parity), for `docs/COVERAGE-AUDIT.md`.
