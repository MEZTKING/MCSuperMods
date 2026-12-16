# Verify mc-26.4 (26.4)

Re-pinned by `tools/new-target` on 2026-12-10 from 26.4-snapshot-7 to 26.4. Only the vendored data, the generated change set and the drafts changed; `src/target.ts` still holds the facts of 26.4-snapshot-7.

Work through each list. Record every value read again in `CHANGES.md` with its date and source, mark it "(verify at implementation)" where it could not be read, and delete this file when nothing is left (ADR 0136 D11).

The generated change set (`src/changes/generated.json`, words in `CHANGES-draft.md`) runs from `mc-26.3` to `mc-26.4`: 143 changes, 29 of them needing a person. Confirm renames, and write sentences, hints and in-game checks, in the curated change file; never edit the generated one.

The vanilla files list beside it (`src/changes/generated.vanilla-files.json`, paths only) names 866 added, 28 removed, 4 moved and 333 changed files.

## 1. Derived facts, recomputed from the vendored data

Carry every "changed" row into `src/target.ts` by hand (a re-pin does not touch it); the target tests tie most of them to the vendored data.

| Fact | mc-26.4 today | From the new data | State |
|---|---|---|---|
| `id` | `"mc-26.4"` | `"mc-26.4"` | same |
| `mcVersion` | `"26.4-snapshot-7"` | `"26.4"` | **changed** |
| `channel` | `"snapshot"` | `"release"` | **changed** |
| `dataVersion` | `5127` | `5136` | **changed** |
| `packFormats.data` | `{"major":126,"minor":0}` | `{"major":129,"minor":0}` | **changed** |
| `packFormats.resource` | `{"major":102,"minor":0}` | `{"major":104,"minor":0}` | **changed** |
| `mcdocRef` | `"1a674539af7150444db0e2fa8fc46318f91ed86b"` | `"c70c29ddc4639f1dce3541b9553eea840dfc9f57"` | **changed** |
| `mcmetaRef` | `"26.4-snapshot-7"` | `"26.4"` | **changed** |
| `worldgen.featureSteps` | 11 items | 11 items | same |
| `worldgen.environmentAttributes` | 52 items | 52 items | same |
| `worldgen.dimensionHeight` | `{"minY":-2032,"maxY":2031,"step":16}` | `{"minY":-2032,"maxY":2031,"step":16}` | same |
| `worldgen.noiseSettingsDefaultBlock` | `false` | `false` | same |
| `worldgen.vanillaFeatureOrder` | 11 entries | 11 entries | same |
| `commands.vanillaNames` | 94 items | 94 items | same |
| `blocks.soundTypes` | 137 items | 138 items | **changed**: +`fire` |
| `entities.saddleTag` | `"minecraft:can_equip_saddle"` | `"minecraft:can_equip_saddle"` | same |
| `entities.villagerTypes` | 7 items | 7 items | same |
| `gameRules.vanillaNames` | 59 items | 59 items | same |
| `stats.vanillaCustomStats` | 78 items | 78 items | same |
| `scoreboard.statTypes` | 9 items | 9 items | same |

Derived from data but not recomputed here; their target tests derive them again: `blocks.fluidTags`, `dev.worldDataFolders`, `particles.withOptions`, `scoreboard.collisionRules`, `scoreboard.deathMessageVisibility`, `scoreboard.displaySlots`, `scoreboard.nameTagVisibility`, `scoreboard.numberFormats`, `scoreboard.renderTypes`, `scoreboard.teamColours`, `worldgen.biomeAttributes`.

## 2. Facts from upstream services (drafts)

Drafted values are also in `drafts/engine-mod.properties`; copy that file to `engine-mod/versions/26.4.properties` once each value is checked.

| Fact | Draft | Source |
|---|---|---|
| `fabric.loader` | `0.20.1` (verify at implementation) | https://meta.fabricmc.net/v2/versions/loader/26.4 |
| `fabric.api` | `0.169.3+26.4` (verify at implementation) | https://api.modrinth.com/v2/project/fabric-api/version?game_versions=%5B%2226.4%22%5D&loaders=%5B%22fabric%22%5D (`game_versions` names 26.4) |
| `fabric.loom` | `1.19.7` (verify at implementation) | https://maven.fabricmc.net/net/fabricmc/fabric-loom/maven-metadata.xml |
| `java` | `25` (verify at implementation) | Mojang's version JSON (`javaVersion.majorVersion`) |
| `fabric.minecraftDependency` | `~26.4` (verify at implementation) | the targets' rule (`~<line>` for a release, `>=<line>- <next>-` for a test version) |

- [ ] `fabric.apiModrinth`: the Modrinth version of that Fabric API build (version id, file name, URL, SHA-1, SHA-512 equal to the Fabric Maven `.sha512`, size).
- [ ] `fabric.gradle`: equal to `engine-mod/gradle/wrapper/gradle-wrapper.properties`.
- [ ] `geckolib`: whether Modrinth lists a GeckoLib build for this version (never for a test version); set the fact, or leave it out so `renderer: geckolib` mobs report `export.no-geckolib-target`.
- [ ] `neoforge`: set 2026-12-16 (B1403) on NeoForge's test build `26.4.0.34-beta` (`channel: 'beta'`), every value in `CHANGES.md` ("NeoForge (B1403, 2026-12-16)"). When NeoForge publishes its first stable 26.4 build, read its Maven metadata, the installer's SHA-256 and size against the `.sha256` beside it, ModDevGradle's newest version, Prism's, MultiMC's and PolyMC's metadata (MultiMC lagged 30 builds and PolyMC had no 26.4 build) and GeckoLib's NeoForge build on Modrinth again, and move the pin in `src/neoforge-facts.ts` with `channel: 'stable'` and `neoforge: 'stable'` in `src/target.ts` (ADR 0159 D1, the plan's D-f).
- [ ] Bedrock project facts: set 2026-12-16 (B1429) from `@minecraft/bedrock-schemas` 1.26.60, every value in `CHANGES.md` ("Bedrock project facts (B1429, 2026-12-16)"). When the paired Bedrock version moves, read the components again from the package's forms in the spike B1426's shape (BPQ3) and the behaviour pack's folders again (BPQ4); items' shapes once the item form names the paired version.

## 3. Hand-verified facts to read again (every row of mc-26.4's `CHANGES.md`)

Each row as it was last recorded: what it is about, when it was read and from where. Read each again on this version (javap over the Loom-cached jar, a server or client run, the dumps) and record the new date and source.


### Verified facts

- [ ] `mcVersion`: no date of its own (the section says 2026-11-05). Source: `piston-meta.mojang.com` version manifest; misode/mcmeta tag `26.4-snapshot-7-summary`, `version.json`
- [ ] Data pack format: no date of its own (the section says 2026-11-05). Source: mcmeta `version.json`; asserted by `test/mcmeta.test.ts`
- [ ] Resource pack format: no date of its own (the section says 2026-11-05). Source: mcmeta `version.json`; asserted by `test/mcmeta.test.ts`
- [ ] `dataVersion`: no date of its own (the section says 2026-11-05). Source: mcmeta `version.json` (`data_version`) **Data near it changed:** `data_version`.
- [ ] Structure template palette keys (decided by `dataVersion`, no field of its own): last read 2026-11-22. Source: spike B547 Y12; one-block templates written each way at every data version 4990 to 5127 and every 25th from 4100, placed on the 26.4-snapshot-7 dedicated server and read back with `execute if block`, 2026-11-22; CI `vanilla-templates.ts`
- [ ] Java: no date of its own (the section says 2026-11-05). Source: the snapshot's client manifest (`javaVersion.majorVersion`); asserted by `test/target.test.ts`
- [ ] vanilla-mcdoc ref: no date of its own (the section says 2026-11-05). Source: `vendor/vanilla-mcdoc/SOURCE.json`
- [ ] mcmeta ref: no date of its own (the section says 2026-11-05). Source: `vendor/mcmeta/SOURCE.json`
- [ ] Folders, `worldgen.featureSteps`, `worldgen.biomeAttributes`: no date of its own (the section says 2026-11-05). Source: Spyglass uri binder (no folder of ours has `until: '26.4'`; `block_sound_set` is added since 26.4); the schema-load and coverage tests over the vendored mcdoc **Data near it changed:** `block_sound_set`.
- [ ] `fabric`: no date of its own (the section says 2026-11-05). Source: meta.fabricmc.net, maven.fabricmc.net; Loom 1.19.3 builds the runtime against the snapshot (B151)
- [ ] `fabric.minecraftDependency`: no date of its own (the section says 2026-11-05). Source: B151: Fabric Loader reports the game as `26.4-alpha.7`; the range loads on the snapshot server, `~26.4` does not; it also admits the release (ADR 0037 Status)
- [ ] `geckolib`: no date of its own (the section says 2026-11-05). Source: Modrinth API; mobs still work on this target through the runtime's built-in renderer (ADR 0072): `renderer: auto` mobs export without GeckoLib (info `export.entity-vanilla-renderer`), only a mob set to `renderer: geckolib` reports `export.no-geckolib-target`, and the library offers every mob starter, flow and example
- [ ] `items.vanillaTools`: last read 2026-11-07. Source: misode/mcmeta `26.4-snapshot-7-summary` `item_components/data.min.json` (`attribute_modifiers` plus the player bases 1 and 4, `max_damage`, `tool` rules, `enchantable`); read 2026-11-07 (ADR 0050 D3)
- [ ] `items.dataPackComponents`: last read 2026-11-07. Source: derived from `vendor/vanilla-mcdoc` (components with an `id` attribute naming a data pack registry); a target test derives it again; 2026-11-07 (ADR 0050 D1)
- [ ] `javaProject`: no date of its own (the section says 2026-11-05). Source: B151: `SoundType` is gone (block sounds are the data-driven `block_sound_set` registry), entity renderers register through the client registry; the java-project export reports `export.no-java-project-target` **Data near it changed:** `block_sound_set`.
- [ ] Mob effects are code, not data (F1): last read 2026-11-13. Source: vendored vanilla-mcdoc and mcmeta `registries.json` of `26.4-snapshot-7`; read 2026-11-13 (ADR 0055) **Data near it changed:** `effect`.
- [ ] `MobEffect` API (F2), identical to 26.3: last read 2026-11-13. Source: `javap` over the `26.4-snapshot-7` client jar; read 2026-11-13 (ADR 0055 D8)
- [ ] Throwing and projectile classes (F7, F8), identical to 26.3: last read 2026-11-13. Source: `javap` over the `26.4-snapshot-7` client jar; read 2026-11-13 (ADR 0056 D3)
- [ ] Thrown item renderer (F9), identical to 26.3: last read 2026-11-13. Source: `javap` over the `26.4-snapshot-7` client jar; read 2026-11-13 (ADR 0056 D4)
- [ ] Fabric `ServerMobEffectEvents` on 26.4 (F3): no date of its own (the section says 2026-11-05). Source: Fabric API 0.165.4+26.4 (ADR 0055 D3)
- [ ] F4, F5, F6: no date of its own (the section says 2026-11-05). Source: ADR 0055, ADR 0056 **Data near it changed:** `effect`.
- [ ] Project sound events (R1, ADR 0057): last read 2026-11-13. Source: `javap` over the 26.4-snapshot-7 client jar (static initialiser bytecode); read 2026-11-13 **Data near it changed:** `sound`.
- [ ] Mob sound hooks (R5): last read 2026-11-13. Source: `javap` over the 26.4-snapshot-7 client jar; read 2026-11-13 (ADR 0057 D6) **Data near it changed:** `sound`.
- [ ] Block use packets (R9): last read 2026-11-13. Source: `javap` over the 26.4-snapshot-7 client jar (bytecode on 26.3, signatures on 26.4); read 2026-11-13 (ADR 0058 D3)
- [ ] Block shapes (R11): last read 2026-11-13. Source: `javap` over the 26.4-snapshot-7 client jar; read 2026-11-13 (ADR 0059 D3)
- [ ] No render-layer registration (R12): last read 2026-11-13. Source: `javap` over the 26.4-snapshot-7 client jar; read 2026-11-13 (ADR 0059 D4)
- [ ] Fuel and compost are components (V4): last read 2026-11-13. Source: vendored vanilla-mcdoc; `javap` over the Loom-cached 26.4 merged jar; read 2026-11-13 (ADR 0060)
- [ ] `items.compostProviders` (V4): last read 2026-11-13. Source: `data/minecraft/context_int_provider/compostable/*.json` from the `26.4-snapshot-7` merged jar, diffed against 26.3 (scratchpad only); read 2026-11-13 (ADR 0060 D4)
- [ ] No Fabric fuel, compost or trade helper (V5): last read 2026-11-13. Source: Fabric API 0.165.4+26.4; read 2026-11-13
- [ ] Trades are data (V6, `folders.data.villager_trade`, `trade_set`): last read 2026-11-13. Source: mcmeta `registries.json` and vendored vanilla-mcdoc for `26.4-snapshot-7`; asserted by `test/target.test.ts`; read 2026-11-13 (ADR 0060 D5) **Data near it changed:** `block_sound_set`.
- [ ] Potions and brewing (P1, P3): last read 2026-11-14. Source: mcmeta `registries.json`; `javap` and the recipe files in the Loom-cached merged jar (read in place, not stored); Fabric API 0.165.4+26.4 jars; read 2026-11-14 (ADR 0063)
- [ ] Data kinds sweep folders (K2, `folders.data`, ADR 0064 D5): last read 2026-11-14. Source: mcmeta `registries.json` (all seventeen present); vanilla-mcdoc `minecraft:resource` schemas; sampled files in the merged jar; asserted by `test/target.test.ts`; read 2026-11-14 (ADR 0064) **Data near it changed:** `cat_sound_variant`, `chicken_sound_variant`, `cow_sound_variant`, `pig_sound_variant`, `wolf_sound_variant`.
- [ ] Tag registries without a kind (K4): last read 2026-11-14. Source: mcmeta `registries.json`; read 2026-11-14 (ADR 0064 D3) **Data near it changed:** `block_sound_set`.
- [ ] Fabric events for Script API 1.1 (A5): last read 2026-11-14. Source: Fabric API 0.165.4+26.4 module jars (Gradle cache); read 2026-11-14 (ADR 0065)
- [ ] `blocks.setTypes`, `blocks.woodTypes` (ADR 0067 D2, D9): last read 2026-11-14. Source: `javap` over the Loom-cached 26.4-snapshot-7 merged jar (read in place, not stored); asserted by `all/test/targets.test.ts`; verified 2026-11-14
- [ ] Vanilla tags block families use (ADR 0067 D6, ADR 0068 D3, D4, D6): last read 2026-11-14. Source: vendored mcmeta `registries.json` (`tag/block`, `tag/item`), cross-checked against `data/minecraft/tags/` in the Loom-cached merged jar; asserted by `all/test/targets.test.ts`; verified 2026-11-14
- [ ] `entities.projectileItems`, `entities.saddleTag` (ADR 0070 D7, ADR 0071 D4): last read 2026-11-14. Source: `javap -c`/`-v` of `Items` static init and of the item classes over the Loom-cached 26.4-snapshot-7 merged jar (read in place, not stored); vendored mcmeta `registries.json` (`item`, `tag/entity_type`); asserted by `test/target.test.ts` and `all/test/targets.test.ts`; verified 2026-11-14 **Data near it changed:** `ice_ball`, `tag/entity_type`.
- [ ] `blocks.containerSounds`, `blocks.machineRecipeTypes` (ADR 0074 D7, ADR 0075 D7; plugin API 1.12.0): last read 2026-11-14. Source: vendored mcmeta `registries.json` (`sound_event`, `recipe_type`); `javap` over the Loom-cached 26.4-snapshot-7 merged jar (`RecipeType` constants; the four recipe classes extend `AbstractCookingRecipe`; `javap -c` shows `BarrelBlockEntity` playing `SoundEvents.BARREL_OPEN` and `BARREL_CLOSE`; read in place, not stored; the plan's fact table F11, F14); asserted by `test/target.test.ts` and `all/test/targets.test.ts`; verified 2026-11-14 **Data near it changed:** `sound_event`.
- [ ] `blocks.portal` (ADR 0077 D7; plugin API 1.13.0): last read 2026-11-14. Source: vendored mcmeta `registries.json` (`sound_event`, `particle_type`); `javap -c` over the Loom-cached 26.4-snapshot-7 merged jar (`SoundEvents` static init registers `block.portal.ambient`, `block.portal.travel`, `block.portal.trigger` as `PORTAL_AMBIENT`, `PORTAL_TRAVEL`, `PORTAL_TRIGGER`; `ParticleTypes` registers `portal` as `PORTAL`; read in place, not stored; the plan's fact table F5, F11, F16); asserted by `test/target.test.ts` and `all/test/targets.test.ts`; verified 2026-11-14 **Data near it changed:** `particle_type`, `sound_event`.
- [ ] `particles` (ADR 0080 D9; plugin API 1.14.0): last read 2026-11-14. Source: vendored vanilla-mcdoc `minecraft:particle` dispatcher (keys available in 26.4-snapshot-7, `since`/`until` honoured, `%none` and `%unknown` left out) and mcmeta `registries.json` (`particle_type`, 128 ids); `javap -p` of `ParticleTypes` over the Loom-cached 26.4-snapshot-7 merged jar (exactly these 22 fields are typed `ParticleType<…Option…>` rather than `SimpleParticleType`; read in place, output kept only in the session scratchpad); the jar's assets: 116 description files in `assets/minecraft/particles/`, 307 pictures in `assets/minecraft/textures/particle/`, `atlases/particles.json` one `minecraft:directory` source `particle` with prefix `""`; the plan's fact table F3, F4, F13; asserted by `test/target.test.ts` and `all/test/targets.test.ts`; verified 2026-11-14 **Data near it changed:** `effect`, `particle_type`.
- [ ] `dev` (ADR 0084 D10; plugin API 1.15.0): last read 2026-11-14. Source: game rules: vendored mcmeta `registries.json` `game_rule` and `commands.json` `gamerule` literals; folders: `javap -p -c -constants` over the Loom-cached `minecraft-merged-deobf-26.4-snapshot-7.jar`, `net.minecraft.resources.RegistryDataLoader` static initialiser (`WORLD_REGISTRIES` and `DIMENSION_REGISTRIES`) with the names from `net.minecraft.core.registries.Registries`, each in the vendored `registries.json`; 2026-11-14 **Data near it changed:** `block_sound_set`, `cat_sound_variant`, `chicken_sound_variant`, `command`, `cow_sound_variant`, `pig_sound_variant`, `sulfur_cube_archetype`, `wolf_sound_variant`, `worldgen/noise_settings`.
- [ ] `controls` (ADR 0088 D9; plugin API 1.16.0; `src/controls.ts`): last read 2026-11-14. Source: B406's dump `docs/reference/vanilla-keys/vanilla-keys-26.4.json` from `Options.keyMappings` and `InputConstants` in the running client (Fabric Loader reports 26.4-alpha.7 (26.4-snapshot-7)); compared entry by entry by `test/target.test.ts`; 2026-11-14
- [ ] `vehicles` (ADR 0090 D3, D4, D13; plugin API 1.16.0): last read 2026-11-14. Source: ADR 0090; B406 spike on this version: vanilla's move-vehicle check passes 0.5 to 5 blocks a tick, sometimes refuses 8 and 9.5, always refuses 11; 2026-11-14
- [ ] `worldgen.vanillaFeatureOrder` (ADR 0097 D1; plugin API 1.17.0): last read 2026-11-15. Source: mcmeta `data/worldgen/biome` and `data/tag/worldgen/biome`; the overworld part matches the reference pack's measured order index for index (`test/target.test.ts`), checked 2026-11-15
- [ ] `blocks.bedRules`, `dyeColours`, `stemTags`, `defaultTorchParticle` (ADR 0094 D2, D12; plugin API 1.17.0): last read 2026-11-15. Source: vendored `registries.json` (`environment_attribute`, `tag/block`, `particle_type`) and vanilla-mcdoc of this target; B440 for the stem tags; 2026-11-15 **Data near it changed:** `particle_type`.
- [ ] `blocks.modelTemplates` (ADR 0094 D10; plugin API 1.17.0; ADR 0103 additions B515): last read 2026-11-15. Source: listing of the Loom-cached 26.4-snapshot-7 client jar (`all/test/model-templates.test.ts`, skipped without the jar); 2026-11-15 **Data near it changed:** `model`.
- [ ] `commands` (ADR 0096 D1, D6; plugin API 1.17.0): last read 2026-11-15. Source: vendored `commands.json` (each parser and properties pair occurs on an argument node) and `registries.json` `command_argument_type`; 2026-11-15 **Data near it changed:** `brigadier:bool`, `brigadier:double`, `brigadier:integer`, `brigadier:string`, `command_argument_type`.
- [ ] `worldgen.dimensionHeight` (ADR 0100 D5; plugin API 1.18.0): last read 2026-11-15. Source: the vendored mcdoc `DimensionType`: `min_y` -2032 to 2031, `height` 16 to 4064, both `divisible_by` 16 (`test/target.test.ts`); 2026-11-15
- [ ] `worldgen.environmentAttributes` (ADR 0100 D5; plugin API 1.18.0): last read 2026-11-15. Source: vendored `registries.json` (`test/target.test.ts`); 2026-11-15 **Data near it changed:** `visual/has_sky_occluder`.
- [ ] `entities.tradeSounds` (ADR 0098 D1, D5; plugin API 1.18.0): last read 2026-11-15. Source: vendored `registries.json` `sound_event` (`all/test/targets.test.ts`); 2026-11-15 **Data near it changed:** `sound_event`.
- [ ] `entities.vanillaJobSites` (ADR 0098 D2, D5; plugin API 1.18.0): last read 2026-11-15. Source: vendored `registries.json` (`point_of_interest_type`, `block`, `tag/point_of_interest_type`), the Loom-cached 26.4-snapshot-7 client jar's block tags and `acquirable_job_site` (`all/test/targets.test.ts`, `all/test/villagers.test.ts`); 2026-11-15
- [ ] `entities.vanillaTradeSets` (ADR 0098 D1, D5 as amended; plugin API 1.18.0): last read 2026-11-15. Source: the Loom-cached 26.4-snapshot-7 client jar's `data/minecraft/trade_set`, `villager_trade`, `tags/villager_trade` (default data pack, no experiments; `all/test/villagers.test.ts`, skipped without the jar) and vendored `registries.json` `trade_set`; 2026-11-15
- [ ] `blocks.fluidModel`, `blocks.fluidTags` (ADR 0099 D4; plugin API 1.18.0): last read 2026-11-15. Source: vendored `registries.json` (`fluid`, `tag/fluid`) and the Loom-cached 26.4-snapshot-7 client jar's fluid tags (`all/test/targets.test.ts`, `all/test/villagers.test.ts`, `test/target.test.ts`); 2026-11-15 **Data near it changed:** `fluid`.
- [ ] Data folder names, data kinds sweep 2 (ADR 0106 D1; `DataFolderKey`, plugin API 1.19.0): last read 2026-11-22. Source: `@spyglassmc/java-edition` 0.3.70 uri binder (`lib/binder/index.js`): `resource('block_transformer', { since: '26.3' })`, `context_float_provider` and `context_int_provider` `since: '26.3'`, `decorated_pot_pattern` `since: '26.3'`, `sulfur_cube_archetype` `since: '26.2'`, `test_instance` and `test_environment` `since: '1.21.5'`, `wolf_sound_variant` `since: '1.21.5'`, none with an `until`; vendored `registries.json`; asserted by `test/target.test.ts`; 2026-11-22 **Data near it changed:** `sulfur_cube_archetype`, `wolf_sound_variant`.
- [ ] Resource pack folders of ADR 0106 D2 (not target facts: `ResourceFolderKey` is a closed key set, as for `equipment`): last read 2026-11-22. Source: `@spyglassmc/java-edition` 0.3.70 uri binder: `resource('post_effect', { pack: 'assets', since: '1.21.2' })`, `resource('waypoint_style', { pack: 'assets', since: '1.21.6' })`, `resource('shaders', { pack: 'assets', category: 'shader' })` and its `.fsh`, `.vsh` entries; vendored `registries.json` `post_effect`; 2026-11-22 **Data near it changed:** `effect`.
- [ ] Schema coverage of ADR 0106 (D1, D2): last read 2026-11-22. Source: `test/schema-coverage.test.ts` (in `packages/targets/all` since B756, for every target); 2026-11-22 **Data near it changed:** `sulfur_cube_archetype`.
- [ ] `blocks.soundModel`, `blocks.soundTypes` (ADR 0105 D1, D5 as amended; plugin API 1.19.0): last read 2026-11-22. Source: vendored `registries.json`; javap over the Loom-cached 26.4-snapshot-7 merged jar finds no `SoundType` class, 2026-11-22 (`all/test/block-facts.test.ts`); B503 X10: 138 entries in the running game, these and its own test entry **Data near it changed:** `block_sound_set`.
- [ ] `blocks.soundSetEvents` (ADR 0105 D1, D5; plugin API 1.19.0): last read 2026-11-22. Source: the data files `data/minecraft/block_sound_set/*.json` of the Loom-cached 26.4-snapshot-7 client jar (sound event ids and two numbers; absent volume and pitch are 1 as the vendored mcdoc says), 2026-11-22; `all/test/block-facts.test.ts` compares the fact with the jar when present, `test/target.test.ts` checks every event against the vendored `sound_event` registry **Data near it changed:** `block_sound_set`, `sound`, `sound_event`.
- [ ] `blocks.vanillaPairs` (ADR 0105 D4, D5 as amended; plugin API 1.19.0): last read 2026-11-22. Source: the server jar's `data/minecraft/block_transformer/{axe,shovel,hoe}.json` with their block tags expanded: strip, flatten, till directly, wax and age as the reverse of the axe's wax-off and scrape rules; equal to the game's `HoneycombItem.WAXABLES` and `WeatheringCopper.NEXT_BY_BLOCK` as read by calling them on the Loom-cached jar, 2026-11-22; `all/test/block-facts.test.ts` recomputes them from the client jar
- [ ] `blocks.plantSoils` (ADR 0103 D5 as amended; plugin API 1.19.0): last read 2026-11-22. Source: vendored `registries.json` `tag/block`; B503 X2 (2026-11-22) saw cane, cactus, bamboo and both dripleaves survive through these tags and cane's water check accept `supports_sugar_cane_adjacently`; what `cannot_support_kelp` and `support_override_cactus_flower` do in game was not observed (verify at implementation), and `cave_vines` names vanilla's cave vine blocks, not a soil
- [ ] `dev.worldDataFolders` and the context providers (B504 follow-up): last read 2026-11-22. Source: `RegistryDataLoader.RELOADABLE_REGISTRIES` (`loot_table`, `predicate`, `context_float_provider`, `context_int_provider`, `item_modifier`, `slot_source`, `advancement`, `recipe`) read by calling it on the Loom-cached jar, 2026-11-22; `WORLD_REGISTRIES` plus `DIMENSION_REGISTRIES` equal the listed folders
- [ ] `entities.villagerTypes` (ADR 0107 D6; plugin API 1.20.0): last read 2026-11-22. Source: vendored `registries.json` `villager_type`; B524 X19 (2026-11-22) registered a project type beside them on both versions and saw it in `BuiltInRegistries.VILLAGER_TYPE`; asserted by `all/test/targets.test.ts`
- [ ] `blocks.cauldrons` (ADR 0108 D6; plugin API 1.20.0): last read 2026-11-22. Source: vendored `registries.json` `block`, every id with `cauldron` in it; asserted by `all/test/targets.test.ts`, 2026-11-22
- [ ] `commands.argumentTypes`, the 32 of ADR 0111 D2 (plugin API 1.20.0): last read 2026-11-22. Source: B525 X30 (2026-11-22): the 32 registered on both versions, parsed on the server and the client, in the client tree before and after `/reload`, and a registry-checked argument over structures disconnecting every client; each parser is the vendored `command_argument_type` id that the vendored `commands.json` writes for the same argument class; `angle` has no node in the vanilla tree (registered type only), and `effect`, since vanilla's `/effect` takes `resource_or_tag` here (B525 still saw the client parse it); asserted by `all/test/targets.test.ts` **Data near it changed:** `command_argument_type`, `effect`, `resource_key`, `resource_or_tag_key`.
- [ ] `gameRules` (ADR 0111 D5, D8; plugin API 1.20.0): last read 2026-11-22. Source: the public static `GameRuleCategory` fields in declaration order (javap over the Loom-cached merged jar, field names only, 2026-11-22); B525 X31 registered boolean and integer rules with a range and a category, set them with `/gamerule <ns>:<path>` (the namespace is required) and found them saved in `game_rules.dat`; vendored `registries.json` `game_rule`
- [ ] `stats` (ADR 0111 D6, D8; plugin API 1.20.0): last read 2026-11-22. Source: B525 X32 (2026-11-22): a statistic of each formatter registered in `custom_stat`, counted per player, shown formatted, and counted by the scoreboard criterion `minecraft.custom:<ns>.<path>` (the colon form throws); `StatFormatter` fields by javap (names only); vendored `registries.json` `custom_stat`
- [ ] `worlds` (ADR 0113 D8; plugin API 1.22.0): last read 2026-11-23. Source: B547 Y1, Y4, Y6, Y7, Y8 on the dedicated server and a client GameTest (`docs/reference/spikes/b547/README.md`, `results/server-26.4.json`, `probe-26.4.json`, `client-26.4.json`); vendored `registries.json` `worldgen/structure_placement`, `worldgen/biome`, `worldgen/noise_settings`, `worldgen/placement_modifier_type`, `trigger_type`; asserted by `all/test/games.test.ts` and `test/target.test.ts`; 2026-11-23 **Data near it changed:** `fixed_placement`, `positions`, `worldgen/noise_settings`.
- [ ] `scoreboard` (ADR 0113 D8; plugin API 1.22.0): last read 2026-11-23. Source: B547 Y10 (`results/server-26.4.json` `forms`: the three criteria, `minecraft.mined:minecraft.stone`, `setdisplay sidebar`, `below_name`, `list`, `sidebar.team.red`, `rendertype hearts`, the three number formats, `color red`, `nametagVisibility hideForOtherTeams`, `collisionRule pushOwnTeam`, `deathMessageVisibility never`); the other values from the vendored `commands.json` (`team modify`, `scoreboard objectives modify` literals), `registries.json` `stat_type` and the vanilla-mcdoc `::java::util::text::TextColor` enum (the `minecraft:team_color` argument); asserted by `all/test/games.test.ts`; 2026-11-23
- [ ] `commands.forms` (ADR 0113 D8; plugin API 1.22.0): last read 2026-11-23. Source: B547 Y3, Y9 to Y12 (`results/server-26.4.json` `forms`: each accepted with the same feedback on both versions); the leading words walked down the vendored `commands.json` and every form, filled, passes `@msm/schemas/mcfunction` with no error (`all/test/games.test.ts`); 2026-11-23
- [ ] `commands.forms`, Rules and game kit lines (plugin API 1.26.0): last read 2026-11-23. Source: The first four Rules forms: B547 "Other findings" (`results/server-26.4.json`); the rest not run on a server by this change ((verify at implementation)), but the leading words walked down the vendored `commands.json` (through `tp`'s redirect; `difficulty` and `gamerule` by their literal children) and every form, filled, passes `@msm/schemas/mcfunction` with no error (`all/test/games.test.ts`); the games and rules goldens unchanged; 2026-11-23 **Data near it changed:** `command`, `effect`.
- [ ] Community game types (ADR 0132; plugin API 1.27.0): last read 2026-11-23. Source: B720 spike, 2026-11-23, on this version's dedicated server (`docs/reference/spikes/b720/README.md` K1 to K16, `results/server-26.4.json`, `server-26.4-K1-K7.json`); every form, filled, walked down the vendored `commands.json` and passed by `@msm/schemas/mcfunction` with no error and, for the 1.27.0 forms, no warning (but for the known checker gap on the inline item modifier of `item modify`: "Unknown key" warnings for `type` and `components`, a line the server ran); every data form passes the vendored mcdoc (`all/test/games.test.ts`). Not taken: `spreadplayers` and `schedule` (not run), the victim's `entity_killed_player` (the spike's `killing_entity` is not a field of the vendored mcdoc, whose condition is `entity`, and only players were killers), Hide and seek's block display and interaction forms (batch 2) (verify at implementation); 2026-11-23 **Data near it changed:** `effect`.
- [ ] Game kit facts not measured by B547 ((verify at implementation)): no date of its own (the section says 2026-11-05). Source: (verify at implementation) **Data near it changed:** `command`.
- [ ] `dyes` (ADR 0121 D5; plugin API 1.25.0): last read 2026-11-23. Source: B619 spike, 2026-11-23: this version's `DyeColor` has no colour accessor, so the values cannot be read from the game's code; banner layers of a white pattern measured on screen match 26.3's values within 5.2 of 255 on all sixteen dyes (3S6, `docs/reference/spikes/b619/results/3s5-3s6-looks-26.4.json`); asserted by `test/target.test.ts`
- [ ] `client` (ADR 0142 D11 as amended; plugin API 1.39.0, B1002): last read 2026-12-07. Source: B1000 spike, 2026-12-07, on this version's headless client and dedicated server (`docs/reference/spikes/b1000/README.md` "ClientFacts numbers"; `results/26.4/cs16-aim.jsonl`, `cs18-cs19-portal.jsonl`, `cs1cs6.jsonl`, `cs12-fog.jsonl`); the same on both targets. Vanilla's furnace and chest slot places measured by B1003 (furnace 8,84 and 8,142; three-row chest 8,85 and 8,143). Asserted by `packages/targets/all/test/client.test.ts` **Data near it changed:** `sound`.

### What changed from 26.3

- [ ] Wolf sound variant out again (ADR 0106 amendment, 2026-11-22): last read 2026-11-22. Source: `minecraft:wolf_sound_variant` is not offered: the vendored vanilla-mcdoc has no `step_sound`, which the game requires; the `folders.data` key stays (plugin API 1.9.0) **Data near it changed:** `sound`, `step_sound`, `wolf_sound_variant`.

### Hand-verified facts no row names

- [ ] `dataForms.dialog_choice_input` (H): find where it was read and add a row.
- [ ] `dataForms.dialog_choice_option` (H): find where it was read and add a row.
- [ ] `dataForms.dialog_command_button` (H): find where it was read and add a row.
- [ ] `dataForms.dialog_template_button` (H): find where it was read and add a row.
- [ ] `dataForms.player_has_advancement` (H): find where it was read and add a row.
- [ ] `dataForms.player_hurt_by_team` (H): find where it was read and add a row.
- [ ] `dataForms.player_in_box` (H): find where it was read and add a row.
- [ ] `dataForms.player_interacted_with_tagged` (H): find where it was read and add a row.
- [ ] `dataForms.player_killed_by_projectile` (H): find where it was read and add a row.
- [ ] `folders.resource` (D+H): find where it was read and add a row.
- [ ] `gameRules.defaults` (H): find where it was read and add a row.
- [ ] `items.armorMaterials` (H): find where it was read and add a row.
- [ ] `items.rangedPull` (H): find where it was read and add a row.
- [ ] `placeTemplate` (H): find where it was read and add a row.
- [ ] `redstone` (H): find where it was read and add a row.
- [ ] `worldgen.designer` (D+H): find where it was read and add a row.
- [ ] `worldgen.terrainPreview` (H): find where it was read and add a row.

## 4. Tests, goldens, GameTests and parity fixtures to rerun

- [ ] `pnpm --filter @msm/target-mc-26.4 test`: `building-facts.test.ts`, `changes.test.ts`, `conversion-facts.test.ts`, `conversion-tables.test.ts`, `mcfunction-release-gating.test.ts`, `mcmeta.test.ts`, `migrate.test.ts`, `removed-ids.test.ts`, `target.test.ts`. They still assert 26.4-snapshot-7's values where those were typed into them: update each with the fact.
- [ ] `pnpm --filter @msm/targets test` (the chain of `previous`, the client jar tests with the Loom-cached jar of this version).
- [ ] `node tools/diff-targets/index.ts --from packages/targets/mc-26.3 --to packages/targets/mc-26.4 --out packages/targets/mc-26.4/src/changes/generated.json --draft packages/targets/mc-26.4/CHANGES-draft.md --check`
- [ ] `UPDATE_GOLDENS=1` for the plugin and exporter goldens of this target, each difference read: `pnpm --filter "@msm/plugin-*" test`, `pnpm --filter @msm/exporters test` (its library test exports every mirror project on every target).
- [ ] The `examples/` mirror (`UPDATE_GOLDENS=1` in `@msm/plugin-library`) and `node tools/check-project/index.ts examples/... --target mc-26.4`.
- [ ] `cd engine-mod && ./gradlew build -Pmc=26.4` (the runtime's GameTests) and `./gradlew -p parity build`.
- [ ] `node tools/run-fabric-server/index.ts` with the runtime jar of 26.4: the server checks and the parity GameTests on the samples' content and ejected jars.
- [ ] `pnpm --filter @msm/terrain test` and its rates in `fixtures/worldgen-parity` and `fixtures/world-designer-parity`: the vanilla noise settings and block states changed.
- [ ] `pnpm --filter @msm/sim test` (Try it's world, redstone and mobs) and `fixtures/sim-parity`, `fixtures/redstone-parity`: the vanilla noise settings and block states changed.
- [ ] `fixtures/geo-parity`: measured on the real game again.
- [ ] `fixtures/redstone-parity`: measured on the real game again.
- [ ] `fixtures/sample-buildings`: its parity GameTests and in-game checks.
- [ ] `fixtures/sample-client`: its parity GameTests and in-game checks.
- [ ] `fixtures/sample-community-games`: its parity GameTests and in-game checks.
- [ ] `fixtures/sample-creatures`: its parity GameTests and in-game checks.
- [ ] `fixtures/sample-datapack`: its parity GameTests and in-game checks.
- [ ] `fixtures/sample-game-modes`: its parity GameTests and in-game checks.
- [ ] `fixtures/sample-machines`: its parity GameTests and in-game checks.
- [ ] `fixtures/sample-mob`: its parity GameTests and in-game checks.
- [ ] `fixtures/sample-mobs-and-commands`: its parity GameTests and in-game checks.
- [ ] `fixtures/sample-mod`: its parity GameTests and in-game checks.
- [ ] `fixtures/sample-particles`: its parity GameTests and in-game checks.
- [ ] `fixtures/sample-plants-and-storage`: its parity GameTests and in-game checks.
- [ ] `fixtures/sample-portals`: its parity GameTests and in-game checks.
- [ ] `fixtures/sample-resourcepack`: its parity GameTests and in-game checks.
- [ ] `fixtures/sample-rules`: its parity GameTests and in-game checks.
- [ ] `fixtures/sample-rules-paper`: its parity GameTests and in-game checks.
- [ ] `fixtures/sample-script`: its parity GameTests and in-game checks.
- [ ] `fixtures/sample-vanilla-blocks`: its parity GameTests and in-game checks.
- [ ] `fixtures/sample-vehicles`: its parity GameTests and in-game checks.
- [ ] `fixtures/sample-villagers-and-fluids`: its parity GameTests and in-game checks.
- [ ] `fixtures/sample-worldgen`: its parity GameTests and in-game checks.
- [ ] `fixtures/sim-parity`: measured on the real game again.
- [ ] `fixtures/structures-parity`: measured on the real game again.
- [ ] `fixtures/world-converter-parity`: measured on the real game again.
- [ ] `fixtures/world-designer-parity`: measured on the real game again.
- [ ] `fixtures/worldgen-parity`: measured on the real game again.
- [ ] `pnpm lint`, `pnpm typecheck`, `node tools/check-deps/index.ts`.

## 5. Manual work, by design (ADR 0136 D11)

- [ ] Behaviour that changed in the game's code and not in its data: read the release notes; every change that touches a kind gets a curated sentence and an in-game check.
- [ ] The runtime port: `engine-mod/src/mc/26.4/` seams, Mixins and Fabric API changes; its GameTests and the parity fixtures.
- [ ] The Java project generator (`javaProject`, `loadJavaProject`): whether the previous generator's Java compiles here.
- [ ] Try it's and the terrain preview's agreement with the real game (`worldgen.terrainPreview.approximate`).
- [ ] GeckoLib and Fabric Loader availability for this version.
- [ ] Every fact read with `javap` or measured on a server or client (section 3).
- [ ] The curated change file: confirm each rename candidate (and prove its shape), write the sentences, hints and in-game checks.
