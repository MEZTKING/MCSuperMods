# Target mc-1.21.11 — changes and facts

Minecraft Java 1.21.11, an older target (`support: 'older'`, ADR 0158), pinned to `1.21.11`. Made by `tools/new-target --older --from mc-26.3 --version 1.21.11 --mcdoc-ref c70c29ddc4639f1dce3541b9553eea840dfc9f57` on 2026-12-16 and read again for 1.21.11 the same day (B1375). An older line is final: nothing here moves with a later re-pin of a current target (ADR 0158, Consequences).

How each fact was read:

- **Vendored data**: this target's `vendor/` files (mcmeta `1.21.11-summary`, vanilla-mcdoc `c70c29dd` gated at 1.21.11), each asserted by `test/target.test.ts` or `packages/targets/all/test/`.
- **The jar's entry names**: the Loom-cached 1.21.11 client jar (`~/.gradle/caches/fabric-loom/1.21.11/minecraft-client.jar`), entry names only, never a file kept or copied.
- **Calling the game**: a small Java harness on the Loom-cached Mojang-mapped 1.21.11 merged jar with its libraries, run on JDK 21 after `SharedConstants.tryDetectVersion()` and `Bootstrap.bootStrap()`, reading the values of public fields and the results of public methods (never a method body; the clean room). The harness and its output stayed in the session scratchpad.
- **javap**: `javap` of the same merged jar for field and class names and types only.

## Verified facts (2026-12-16)

| Fact | Value | Source |
|---|---|---|
| `id`, `mcVersion`, `channel` | `mc-1.21.11`, `1.21.11`, `release` | vendored `mcmeta/version.json` |
| `support` | `older` | ADR 0158 A1 |
| `dataVersion` | 4671 | vendored `mcmeta/version.json` (`data_version`); `test/mcmeta.test.ts` |
| `java` | 21 | Mojang's version JSON (`javaVersion.majorVersion`); the B1370 spike's README |
| `packFormats.data` | 94.1 | vendored `mcmeta/version.json` |
| `packFormats.resource` | 75.0 | vendored `mcmeta/version.json` |
| `mcdocRef` | `c70c29ddc4639f1dce3541b9553eea840dfc9f57` (mc-26.4's commit; the same `symbols.json` bytes) | ADR 0158 A3 (the B1370 spike scored it best on 1.21.11's own data); `test/target.test.ts` |
| `mcmetaRef` | `1.21.11` | misode/mcmeta tag `1.21.11-summary`; vendored `SOURCE.json` |
| `folders.resource` | as mc-26.3's | every folder present in the client jar's `assets/minecraft/` |
| `folders.data` | as mc-26.3's, all 46 keys | ADR 0158 A4: `folders.data` keeps naming every key on every target |
| `folders.dataSince` | none of the fifteen versioned keys | vendored `registries.json` and `files.json`: none of the fifteen folders (the three `material_*` and `block_state_provider` are code registries on 1.21.11, with no data folder); `all/test/data-since.test.ts` |
| `folders.dataRenamed` | `worldgen/feature` to `worldgen/configured_feature`, `worldgen/carver` to `worldgen/configured_carver`, `tags/worldgen/feature` to `tags/worldgen/configured_feature`, `tags/worldgen/carver` to `tags/worldgen/configured_carver` | vendored `files.json` (224 configured features and 4 carvers under the old names, none under the new); vanilla-mcdoc's binder at `c70c29dd` (`worldgen/configured_feature` and `configured_carver` until 26.3); `test/target.test.ts`, `all/test/data-since.test.ts` |
| `worldgen.featureSteps` | the 11 steps, as 26.3 | vanilla-mcdoc `DecorationStep` at 1.21.11's gate |
| `worldgen.environmentAttributes` | 45 ids (26.3 less `creature_world_gen_spawn_probability`, `natural_mob_spawns`, `straw_bed_rule`, `ambient_light_color`, `block_light_tint`, `night_vision_color`) | vendored `registries.json` `environment_attribute` |
| `worldgen.dimensionHeight` | -2032 to 2031, step 16 | vanilla-mcdoc `DimensionType` at 1.21.11's gate |
| `worldgen.noiseSettingsDefaultBlock` | `true` | vanilla-mcdoc at 1.21.11's gate |
| `worldgen.vanillaFeatureOrder` | 11 steps, 205 features | vendored `worldgen/feature-order.json` from mcmeta `1.21.11-summary` |
| `worldgen.terrainPreview` | 20 folders, 1,251 files (204 of them block tags); approximate: `end` | the client jar's entry names; `all/test/terrain-preview.test.ts`; the End from the B1370 spike's OQ9 (10 of 11 vanilla cases pass, density bit for bit, every preset's End without ground) |
| `items.vanillaTools` | as 26.3 | mcmeta `1.21.11-summary` `item_components`: every tool component equal to 26.3's |
| `items.dataPackComponents` | 20 (26.3 less `block_transformer`, the four sound variants and `provides_pottery_pattern`) | derived from vanilla-mcdoc at 1.21.11's gate; `test/target.test.ts` derives it again |
| `items.armorMaterials` | the 9 of 26.3 | javap of `ArmorMaterials` (field names) |
| `items.rangedPull` | as 26.3 | the client jars' `assets/minecraft/items/bow.json` and `crossbow.json`, 1.21.11's byte for byte 26.3's (read in place in the scratchpad, not kept) |
| `entities.projectileItems` | the 14 of 26.3 | vendored `registries.json` `item` (each id present); the item classes not read again (verify at implementation) |
| `entities.saddleTag` | `minecraft:can_equip_saddle` | vendored `registries.json` `tag/entity_type` |
| `entities.villagerTypes` | 7 | vendored `registries.json` `villager_type` |
| `entities.tradeSounds` | as 26.3 | vendored `registries.json` `sound_event` |
| `entities.vanillaJobSites` | 21 points of interest; `home` the 16 beds (no straw bed) | vendored `registries.json` `point_of_interest_type`; the jar's `tags/block/beds`, `cauldrons`, `lightning_rods` |
| `blocks.setTypes` | the 10 of 26.3 | javap of `BlockSetType` (field names) |
| `blocks.woodTypes` | 12 (26.3 less `poplar`) | javap of `WoodType` (field names) |
| `blocks.vanillaPairs` | strip 23 (26.3 less the two poplar pairs), flatten 6, till 5, wax 60, age 45 | calling `AxeItem.STRIPPABLES`, `ShovelItem.FLATTENABLES`, `HoeItem.TILLABLES`, `HoneycombItem.WAXABLES` and `WeatheringCopper.NEXT_BY_BLOCK` (1.21.11 has no block transformers); `test/target.test.ts` |
| `blocks.soundModel`, `blocks.soundTypes` | `sound_type`; 123 names (26.3 less `cinnabar`, `poplar_leaves`, `potent_sulfur`, `red_shrub`, `shelf_mushroom`, `straw_bed`, `sulfur`, `sulfur_spike`) | javap of `SoundType` (static fields of its own type) |
| `blocks.bedRules` | `bed` only | vendored `registries.json` `environment_attribute` (no `straw_bed_rule`) |
| `blocks.dyeColours` | the 16 of 26.3 | vanilla-mcdoc `DyeColor` at 1.21.11's gate |
| `blocks.defaultTorchParticle` | `minecraft:flame` | vendored `registries.json` `particle_type` |
| `blocks.modelTemplates` | 71 (26.3 less the 14 sign templates and the two bed templates) | the client jar's entry names: 1.21.11 draws signs and beds as block entities, with no block model templates; `all/test/model-templates.test.ts` |
| `blocks.containerSounds`, `machineRecipeTypes`, `portal`, `cauldrons`, `fluidModel`, `fluidTags` | as 26.3 | vendored `registries.json` (`sound_event`, `recipe_type`, `particle_type`, `block`, `fluid`, `tag/fluid`) |
| `particles.withOptions` | 20 (26.3 less the four geyser particles, with `bubble_column_up` and `current_down`) | the `minecraft:particle` dispatcher's keys at 1.21.11's gate |
| `dev.gameRules` | the 4 of 26.3 | vendored `registries.json` `game_rule` and `commands.json` |
| `dev.worldDataFolders` | 39 folders (with `worldgen/configured_carver` and `configured_feature`; no sound variants, trades, world clocks, pot patterns or `material_*`) | calling `RegistryDataLoader.WORLDGEN_REGISTRIES` and `DIMENSION_REGISTRIES` |
| `commands.vanillaNames` | 90 (26.3 less `compute`, `posteffect`, `swing`, `unpublish`) | vendored `commands.json` |
| `commands.argumentTypes` | the 44 of 26.3, with `team_colour` as `minecraft:color` (26.x's `minecraft:team_color`) | vendored `commands.json`: each parser and properties pair occurs on an argument node; `all/test/targets.test.ts` |
| `commands.forms`, `commands.fragments` | the 154 forms and 9 fragments of 26.3; the lodestone fragment's inline item modifier keyed by `function` (26.x's `type`) | each form's words walked down the vendored command tree and every form, filled with 1.21.11-shaped samples, passed by `@msm/schemas/mcfunction` at 1.21.11 with no error (`all/test/games.test.ts`). Not run on a 1.21.11 server (verify at implementation). |
| `gameRules` | categories as 26.3; 59 names; 13 for games | javap of `GameRuleCategory` (field names); vendored `registries.json` `game_rule` |
| `stats` | 77 custom statistics (26.3 less `sleep_in_straw_bed`) | vendored `registries.json` `custom_stat` |
| `worlds` | `concentric_rings` and `random_spread` (no `dimension_origin`, so a start island is refused, `games.world-setup.no-origin-placement`); the rest as 26.3 | vendored `registries.json` (`worldgen/structure_placement`, `worldgen/biome`, `worldgen/noise_settings`, `worldgen/placement_modifier_type`, `trigger_type`); not run on a 1.21.11 server (verify at implementation) |
| `scoreboard` | as 26.3 | vendored `commands.json` (`team modify`, `scoreboard objectives modify`), `registries.json` `stat_type` and vanilla-mcdoc `TextColor` at 1.21.11's gate; `all/test/games.test.ts` |
| `dataForms` | The thirteen forms of 26.x in 1.21.11's shapes: conditions keyed by `condition`, an advancement criterion's entity test a list of conditions (`entity`, `player`), entity predicates by field (`type`, `type_specific` with `type: minecraft:player`, `nbt`, `location`), `team` in a damage source's `source_entity`, the player head's `functions` keyed by `function`; the projectile tag in the current formats' spelling `#minecraft:is_projectile`, which `convertLowered` gives the game as `minecraft:is_projectile`; the four dialog parts as 26.x's | measured 2026-12-16 (B1398) on a vanilla 1.21.11 dedicated server (server jar SHA-1 `64bb6d763bed0a9f1d632ec347938594144943ed`, the version manifest's; JDK 21) with two stand-in players acting through the game's own protocol (`docs/reference/spikes/b1398/`): every filled form loaded with no error and fired when it should and not otherwise (a knife and an arrow kill, a player kill, a hurt by a seeker's hit and arrow and not by a player off the team, milk with and without the data, the guard, a talk with and without the guard and the tag, a box with and without the guard and outside it, a player's own head, both dialogs shown); 26.x's shapes on the same server: the predicates and advancements do not load, `minecraft:team` is ignored (any hurt fires) and the head's `modifier` is ignored (a head with no owner). The 19 sample community games' data packs exported for 1.21.11 load there with no error |
| `dyes` | the 16 values of 26.3 | calling `DyeColor.getTextureDiffuseColor()` |
| `vehicles` | as 26.3 | ADR 0090; B406 measured the move-vehicle check on 26.3 only. A runtime fact: read again with the runtime on 1.21.11 (verify at implementation; B1393) |
| `fabric` | Loader `0.20.1`, Fabric API `0.141.7+1.21.11`, Loom `1.19.3`, `minecraftDependency` `~1.21.11`, Gradle `9.8.2`; `apiModrinth` version `aBAd8A8F` (`fabric-api-0.141.7+1.21.11.jar`, 2,426,111 bytes, its SHA-1 and SHA-512) | read 2026-12-16 (B1382): meta.fabricmc.net (Loader 0.20.1 the newest stable; Loom 1.19.3 as `engine-mod/versions/1.21.11.properties` pins it, B1374), the Modrinth API (`P7dR8mSH`, the newest version for `1.21.11`, published 2026-12-04) and the Fabric Maven's `.sha512` (equal); the Gradle wrapper's `9.8.2` (`engine-mod/gradle/wrapper/gradle-wrapper.properties`); equal to `engine-mod/versions/1.21.11.properties` (`tools/check-deps` check 6, with `java` against `java_release`) |
| Structure template palette keys (by `dataVersion`) | as MSM writes them | B547 Y12 placed templates written at data versions every 25th from 4100, which brackets 4671, on a 26.3 server; not on a 1.21.11 server (verify at implementation; B1394's server check) |

## Left out, with their features

Each is absent from `src/target.ts`, so the feature says it is not on this older version (ADR 0158 D9). Put one back only once measured on 1.21.11, with its date and source here.

| Fact or hook | Feature | Why | Waits for |
|---|---|---|---|
| `geckolib` | GeckoLib models | none for 1.21.11 in the runtime (A7) | reserve B1397 |
| `paper` | Paper server plugins | measured on 26.3 only | reserve B1387 |
| `loadJavaProject` | Export as a Java project | | reserve B1388 |
| `loadBedrockAddonFacts` | Export for Bedrock (and `bedrock-schemas/`, deleted with it) | | reserve B1389 |
| `loadPreviewFacts`, `redstone` | Try it's measured blocks and redstone | | reserve B1390 |
| `loadBuildingFacts` | Put a building in my world | | reserve B1391 |
| `worldgen.designer` | The World designer | | reserve B1392 |
| `items.dispenseBehaviours` | Dispense behaviours | 1.21.11 has no `dispense_behavior` folder | |
| `loadConversionFacts` | Convert a world from this target | its facts are per version (block tables measured on 26.x), not version-free; Convert a world still writes 1.21.11 worlds from a current target (`JAVA_1_21_11`) | no reserve named |
| `client` | Client facts (ADR 0142 D11) | measured in a 26.3 client | no reserve named |
| `placeTemplate` | How `place template` behaves (ADR 0145 A3) | measured on a 26.3 server | no reserve named |
| `gameRules.defaults` | Each game rule's value on a new world | measured on a 26.3 server | no reserve named |
| `controls` | Key names, default bindings and code tables (ADR 0088 D9) | B406's dump was taken in a running 26.3 client, whose keyboard codes are SDL scancodes; 1.21.11 keys by GLFW codes. Key binds are checked without key names meanwhile | a dump in a 1.21.11 client with the runtime (B1380) |
| `worldgen.biomeAttributes` | Biome colours and spawns as environment attributes | 1.21.11 has the colour attributes but no `gameplay/natural_mob_spawns`, which `BiomeAttributeFacts.naturalMobSpawns` requires (a shape the plugin API decides; reported) | the orchestrator |
| `items.compostProviders` | Compost chances as context providers | 1.21.11 has no `context_int_provider` registry (compost is code) | |
| `blocks.stemTags`, `blocks.plantSoils` | Stem and plant soils as block tags | 1.21.11 has none of those tags (a soil is the block's code) | B1394 |
| `entities.vanillaTradeSets` | Trade sets | 1.21.11 has no `trade_set` registry (trades are code; traders left out, A7) | |

## NeoForge (B1417, 2026-12-16)

`neoforge` (the channel, in `src/target.ts`) and the facts `loadNeoForgeFacts` loads from `src/neoforge-facts.ts` (ADR 0159 D1, D5; plugin API 1.55.0). Every value read 2026-12-16 by B1417, after the spike B1400 (NQ1 and NQ13, `docs/reference/spikes/b1400/README.md`) read the same build. NeoForge numbers its 1.21.11 builds `21.11.<build>`; its first stable 1.21.11 build (`21.11.42`) came on 2026-03-28. Mirrored by `engine-mod/versions/1.21.11.properties` (`neoforge_version`, `moddev_version`, `neoforge_minecraft_dependency`; `tools/check-deps` check 6).

| Fact | Value | Source |
|---|---|---|
| `neoforge.version`, `neoforge.channel` | `21.11.48`, `stable` (no `-beta`) | `maven.neoforged.net/releases/net/neoforged/neoforge/maven-metadata.xml` (lastUpdated 2026-12-15; the newest `21.11.*`), the build's POM `Last-Modified` 2026-10-15; read 2026-12-16 (B1417) |
| `neoforge.maven` | `https://maven.neoforged.net/releases`, `net.neoforged:neoforge` | the same metadata; read 2026-12-16 (B1417) |
| `neoforge.buildTool` | `net.neoforged.moddev` `2.0.150` (published 2026-12-08); it set up and built this version on engine-mod's Gradle 9.8.2 wrapper with a Java 21 toolchain | `net.neoforged.moddev.gradle.plugin/maven-metadata.xml` on maven.neoforged.net (latest and release `2.0.150`); `./gradlew -p neoforge build -Pmc=1.21.11`; 2026-12-16 (B1417) |
| `neoforge.modsToml` | `minecraft` `[1.21.11,1.22)`, `neoforge` `[21.11.48,)`, `loaderVersion` `[1,)` | the sample mod's NeoForge content jar on a 1.21.11 NeoForge server through `tools/run-neoforge-server`; 2026-12-16 (B1417) |
| `neoforge.installer` | `…/neoforge/21.11.48/neoforge-21.11.48-installer.jar`, SHA-256 `1f14a4bac4aa885a497550fa5a8374451b7014cec27e1bb69ab16742fb689db0`, 4,236,966 bytes | the `.sha256` published beside it and the file's `Content-Length`, equal to the spike's download; 2026-12-16 (B1417) |
| `neoforge.launchers` (checked 2026-12-16) | Prism `net.neoforged` offers `21.11.48`; MultiMC `net.neoforged` offers it; PolyMC `net.neoforged.neoforge` offers it (its newest `21.11.*`) | `meta.prismlauncher.org/v1/net.neoforged/21.11.48.json`, `meta.multimc.org/v1/net.neoforged/21.11.48.json`, `meta.polymc.org/v1/net.neoforged.neoforge/index.json`; 2026-12-16 (B1417) |
| `neoforge.launchers.official` | the installer's `--install-client <folder>`, which needs `launcher_profiles.json` there | the installer form the spike ran on 26.4 (B1400 NQ10); not run for this version (verify at implementation) |
| `neoforge.fml` | FancyModLoader `10.0.36` | the build's POM (`net.neoforged.fancymodloader:loader`); 2026-12-16 (B1417) |
| no `neoforge.geckolib` | GeckoLib is left out on 1.21.11 on both loaders | ADR 0158 A7 (reserve B1397); GeckoLib's NeoForge 1.21.11 builds exist on Modrinth (newest `5.4.6`, 2026-11-23, read 2026-12-16) for that reserve |

## Schema corrections at this target (ADR 0158 A3)

In `@msm/schemas` `vanilla-corrections.ts`, each a test on this target and both 26.x targets (`packages/schemas/test/vanilla-corrections.test.ts`):

- `category` on the twelve `crafting_decorated_pot` and `crafting_special_*` recipe types, a field correction until 26.3: one vanilla recipe of each type carries it on 1.21.11.
- The seventeen feature types of `minecraft:feature_config` that take no config, a dispatcher-member correction until 26.3: sixteen vanilla configured features use one, and javap shows each class is a `Feature<NoneFeatureConfiguration>`.

## Vendored data

- `vendor/vanilla-mcdoc/symbols.json`: Spyglass symbol export at `c70c29dd`, byte for byte mc-26.4's; the app's main build writes it once for both (`app/vendored-assets.ts`).
- `vendor/mcmeta/`: `version.json`, `versions.json`, `registries.json`, `commands.json`, `blocks.json`, `files.json`, from mcmeta `1.21.11-summary` (`SOURCE.json`).
- `vendor/worldgen/feature-order.json`: from mcmeta `1.21.11-summary`.

## What changes from here to mc-26.3

An older target has no `previous` (ADR 0158 A1): the change set runs from it to mc-26.3 and is mc-26.3's vendored data, generated by the tool and wired by B1381 (`packages/targets/mc-26.3/vendor/changes/`; in words in `packages/targets/mc-26.3/CHANGES-draft.md`).
