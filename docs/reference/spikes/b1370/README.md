# B1370: Minecraft 1.21.11, data and runtime, the spike

The spike for [ADR 0158](../../../adr/0158-older-minecraft-versions.md) (brief B1370 of the older versions plan, wave W0; the plan folded into the ADR at its close, B1385), run on 2026-12-15 in a scratch worktree of `main` at `160eee6d`. It answers OQ1 to OQ17 with evidence before any 1.21.11 code is written. Nothing of Mojang's is kept here: no jar, class, vanilla file, `javap` listing or screenshot; only Minecraft, Fabric and GeckoLib class, member, folder and file names where an answer needs them.

Files beside this one:

- `measured.json`: the numbers behind the answers (OQ3's validation counts per pin, OQ6's counts per folder and the passing projects, OQ8's sizes per variant, the change sets' sizes).
- `library-on-1.21.11.txt`: every error message of OQ6, grouped, with how many projects and errors each has.
- `runtime-errors.txt`: OQ11's compile errors, by package, kind, missing symbol and file.

## How it was run

Everything ran in `<scratchpad>/b1370/` (deleted afterwards, with the Loom cache's 1.21.11 folders):

1. **Data.** A scratch worktree of the repository; `tools/new-target --from mc-26.3 --version 1.21.11 --dry-run --out <scratch>` as it is today; the made folder copied into the scratch worktree as `packages/targets/mc-1.21.11` and wired into `@msm/targets` (newest first, so 1.21.11 sorted last and `defaultTargetId` stayed `mc-26.4`); mcmeta's `1.21.11-data-json`, `1.21.11-assets-json`, `26.3-data-json` and `26.3-assets-json` tags fetched with `git fetch --depth=1` into the scratch folder and validated by a throwaway script over `@msm/schemas`; vanilla-mcdoc cloned to find the era commit and built at it with `tools/sync-mcdoc`.
2. **Library.** `tools/check-project` over all 193 projects of the `examples/` mirror with `--target mc-1.21.11 --json`, and a scratch hook in it that wrote the export zips for OQ7.
3. **Server.** Mojang's 1.21.11 server jar (SHA-1 checked) on a scratch Temurin JDK 21 (`21.0.13.1+2`, kept at `<scratchpad>/jdk21/` for the later briefs), console commands through a FIFO.
4. **Sizes.** `pnpm --filter @msm/app build` from an empty `app/out` and `tools/check-size`'s `measure`, on the base and on four scratch variants (OQ8).
5. **Runtime.** A copy of `engine-mod` in the scratch worktree with `versions/1.21.11.properties`, the overlay started as a copy of `src/mc/26.3/`, the remapping Loom plugin and `--release 21`, compiled with `-Xmaxerrs 100000`; a minimal Fabric mod for 1.21.11 with one GameTest and one client GameTest; `tools/run-fabric-server` unchanged.

## Answers: data

### OQ1: the newest 1.21 release

Mojang's version manifest (`piston-meta.mojang.com`, read 2026-12-15; latest release `26.4`, latest snapshot `26.4.1-rc-3`) lists **1.21.11** (released 2025-12-09T12:23:30Z) as the last release before `26.1`. Its version JSON: `javaVersion.majorVersion` **21** (component `java-runtime-delta`), `complianceLevel` 1, asset index 29, and `client_mappings` and `server_mappings` downloads (an obfuscated jar). mcmeta's `1.21.11-summary` `version.json`: data version **4671**, protocol 774, data pack **94.1**, resource pack **75.0**, `stable: true`. These match the targets' pack history (U1 of the plan).

### OQ2: mcmeta and `tools/sync-mcmeta`

mcmeta has `1.21.11-summary`, `-registries`, `-data`, `-assets`, `-data-json` and `-assets-json`. `tools/sync-mcmeta` (run by `new-target`) needed no change: the command report is in the old flat format, so nothing was converted (`SOURCE.json` has no `commands` record); 170 registries (26.3: 190); `blocks.json` 262,919 bytes; `files.json` 1,652,932 bytes. `--only versions --version 1.21.11` writes 43 releases, newest `1.21.11`. **Finding:** `new-target` copied mc-26.3's `versions.json` (ref `26.3-summary`, listing versions newer than the target) instead of running `--only versions` for the new version.

### OQ3: vanilla-mcdoc, which pin

Every JSON file of 1.21.11's data and assets that has a schema (13,022 files: `data/` folders, tags, `assets/` models, block states, item definitions, languages, particles, atlases, fonts, equipment, post effects, shaders, waypoint styles, `sounds.json`, credits) validated with `@msm/schemas` gated at `mcVersion` `1.21.11`, against 1.21.11's own registries:

| Pin | Failing files | Errors |
|---|---|---|
| `71d0840f` (newest, 2026-12-10) | 73 | 205 |
| `c70c29dd` (mc-26.4's pin) | 73 | 205 |
| `0ca060a4` (mc-26.3's pin) | 73 | 205 |
| `90c395cd` (2025-12-16, the last first-parent commit before `a1dabecd` added the first `#[since="26.1"]`) | 98 | 245 |
| Baseline: 26.3's own 15,846 files on mc-26.3's pin | 50 | 198 |

The era commit is worse (it lacks fixes for 1.21.11's own data: shelf block states as `multipart`, `nautilus_body` equipment layers, painting `author`). Of the newest pin's 205 errors, 177 have the same cause in 26.3's own data (model `elements/*/name`, `__comment`, `groups`, `texture_size`; font `__ranges`; `lang/deprecated.json`; one enchantment effect; one `disk` predicate `offset`). The rest are **in-place edits that need an `until` correction**:

- **17 feature types** of 1.21.11's `worldgen/feature` registry that are missing from the export's `minecraft:feature_config` dispatcher (removed in place when 26.3 reshaped features): `basalt_pillar`, `blue_ice`, `bonus_chest`, `chorus_plant`, `coral_mushroom`, `desert_well`, `end_island`, `end_platform`, `freeze_top_layer`, `glowstone_blob`, `ice_spike`, `kelp`, `monster_room`, `no_op`, `vines`, `void_start_platform`, `weeping_vines` (16 vanilla files fail). `vanilla-corrections.ts` today adds struct fields only; this needs a dispatcher-member correction with `until`.
- **`category`** on the 11 `crafting_special_*` recipe types (12 files): removed in place.

`c70c29dd`'s export is byte for byte the vendored `packages/targets/mc-26.4/vendor/vanilla-mcdoc/symbols.json` (rebuilt with `tools/sync-mcdoc`, `cmp` equal).

Gates seen on the `minecraft:resource` dispatcher at 1.21.11: `worldgen/configured_feature` and `worldgen/configured_carver` `until` 26.3; `worldgen/feature`, `worldgen/carver`, `worldgen/block_state_provider`, `worldgen/material_condition`, `worldgen/material_rule`, `block_transformer`, `context_int_provider`, `context_float_provider`, `decorated_pot_pattern` and `slot_source` `since` 26.3; the four `*_sound_variant` of cats, chickens, cows and pigs, `trade_set` and `world_clock` `since` 26.1; `dispense_behavior` and `block_sound_set` `since` 26.4. `villager_trade` and `sulfur_cube_archetype` carry no gate (so only the target's folders can refuse them). mcdoc accepts a `pack.mcmeta` with `pack_format` alone at 1.21.11; the game does not (OQ7).

### OQ4: `tools/new-target` on an older version

`node tools/new-target/index.ts --from mc-26.3 --version 1.21.11 --dry-run --out <scratch>` ran in 16 s and exited 0. It set `id`, `mcVersion`, `channel`, `mcdocRef` (newest), `mcmetaRef`, `dataVersion`, both pack formats and `noiseSettingsDefaultBlock`, and reported 11 derived facts changed: `worldgen.environmentAttributes` 51 to 45 (no `creature_world_gen_spawn_probability`, `natural_mob_spawns`, `straw_bed_rule`, `ambient_light_color`, `block_light_tint`, `night_vision_color`), `commands.vanillaNames` 94 to 90 (no `compute`, `posteffect`, `swing`, `unpublish`), `stats.vanillaCustomStats` 78 to 77 (no `sleep_in_straw_bed`), `blocks.soundTypes` not derivable (no `block_sound_set` registry; 26.3's 131 are hand facts), villager types, game rules (59) and statistic types the same. `VERIFY.md`: 161 checkboxes, 103 of them rows of 26.3's `CHANGES.md` to read again (73 flagged). What it does wrong for an older version (B1372's work):

- the change set runs **from mc-26.3 to mc-1.21.11** (6,521 changes, 6,260 manual; the wrong way);
- `previous` is "not set (do it by hand)", `java` stays 25 (the draft says 21);
- it copies every 26.3-measured optional fact and its lazy hook: `redstone`, `worldgen.designer`, `paper`, `geckolib`, `fabric`, `loadJavaProject` (and `src/java-project/` with 26.3's seams), the building, conversion, Bedrock add-on and preview facts;
- it copies 26.3's `versions.json` (OQ2);
- its Fabric draft reads Loom from the `fabric-loom` marker (newest `1.20.2`); the runtime's Loom `1.19.3` already publishes `net.fabricmc.fabric-loom-remap` (OQ10).

`tools/diff-targets --from <scratch mc-1.21.11> --to packages/targets/mc-26.3` (2.7 s): **2,041 changes** (1,252 manual, 786 none, 3 auto): 637 `member-removed` (263 `block_type`, 146 `texture`, 44 `model`, 36 trade-rebalance enchantment providers, 29 `worldgen/configured_feature`, 18 `worldgen/feature`, ...), 618 `field-addedOptional`, 269 `field-removed`, 152 `type-added`, 111 `field-addedRequired`, 60 `field-retyped`, 45 `type-removed`, 44 `path-removed`, 40 `default-changed`, 40 `type-changed`, 6 `registry-moved` (`worldgen/configured_feature` to `worldgen/feature`, `configured_carver` to `carver`, and the code registries `feature`, `carver`, `material_condition`, `material_rule` to `*_type`), the five pack values. Vanilla files: 4,298 added, 422 removed, 110 moved, 4,989 changed. Minified: the set 552,982 bytes (36,108 gzipped), its vanilla files 626,293, its additions 977,026; 26.4's set from 26.3 is 143 changes, 40,916 and 68,149 bytes.

### OQ5: folders and registries

Data pack folders of mc-26.3's `folders.data` that 1.21.11 does not read: `villager_trade`, `trade_set`, `cat_sound_variant`, `pig_sound_variant`, `cow_sound_variant`, `chicken_sound_variant`, `world_clock`, `decorated_pot_pattern` (a built-in registry of 24 on 1.21.11, data-driven since 26.3), `block_transformer`, `sulfur_cube_archetype`, `context_int_provider`, `context_float_provider`, and under `worldgen/`: `block_state_provider`, `material_condition`, `material_rule` (on 1.21.11 the last two are code registries, renamed `*_type` in 26.x). Renamed: `worldgen/feature` is **`worldgen/configured_feature`** and `worldgen/carver` is **`worldgen/configured_carver`** on 1.21.11. (`predicate` has no vanilla files on 1.21.11 but is read as on 26.x; `dispense_behavior` is already 26.4-only.) Kinds with no folder on 1.21.11: `minecraft:` `villager_trade`, `trade_set`, the four sound variants, `world_clock`, `decorated_pot_pattern`, `block_transformer`, `sulfur_cube_archetype`, `context_int_provider`, `context_float_provider`, `dispense_behavior`, `worldgen/block_state_provider`, `worldgen/material_condition`, `worldgen/material_rule`. Resource pack folders: the same set on both. Registries only 1.21.11 has: `block_type`, `loot_number_provider_type` and the two renamed worldgen ones; **nothing a pack can add that 26.x cannot** (no "older-only content" line for `coverage-check`).

### OQ6: the library on 1.21.11

On the scratch target (identity set, every other fact still 26.3's, no change set): **97 of 193 projects pass**: redstone 29/29, starters 26/68, flows 25/43, popular 10/17, games 6/24, rules 1/1; worlds 0/7, all-kinds, blocks-items, entities and scripts 0/1 each (`measured.json` names each passing project). The check "upgraded" each project from mc-26.4 to mc-1.21.11 with no complaint and nothing migrated (**finding for B1381:** the upgrade path has no direction check). The failures are almost all 26.x formats that 1.21.11 reads differently (`library-on-1.21.11.txt`): loot pools and entries (`condition`, `modifier`: 38 and 33 projects), predicates and item modifiers, noise settings (`aquifers_enabled`, `ore_veins_enabled`, `surface_rule`, the router's `barrier`, `fluid_level_*`, `lava`, `vein_*`, `preliminary_surface_level`; 13), noises (`amplitudes`, `firstOctave`; 11), density functions (`argument1`, `argument2`; 10), biomes (`spawners`, `spawn_costs`; 9), entity predicates (5), brewing recipes (`input`, `reagent`, `output`, and `minecraft:brewing` not a serializer; 4), `recipe_unlocked` (4), multi-noise parameter points (4), dimension types (`has_ender_dragon_fight`, `default_clock`), item model `transformation`, trim `palette_id`, wolf and pig `baby_asset_id`/`baby_assets`, two placement modifiers, `worldgen/feature`, `trade_set` and `decorated_pot_pattern` not known (11, 6 and 2 projects). E2 therefore needs per-target lowering or the move-down migration for each of these formats, not only refusals.

### OQ7: `pack.mcmeta` on a 1.21.11 server

On a vanilla 1.21.11 dedicated server (Java 21) with five exported data packs (`function_starter`, `enchantment`, `painting`, `goat-horn`, `lever_and_lamp`, each with `min_format` [94, 1], `max_format` [94, 1] and `pack_format` 94 as the exporter writes them today), all were found and enabled automatically and listed by `/datapack list`; `function msm_starter:greet` ran, 1,471 recipes loaded (vanilla 1,470 and the horn's), and `place template msm_examples:redstone/lever_and_lamp` placed the template (its `DataVersion` is the target's, 4671). A pack with `min_format`/`max_format` alone works too. A pack with **`pack_format` alone is refused** with `Couldn't load ... pack metadata: Pack declares support for version newer than 81, but is missing mandatory fields min_format and max_format` (an ERROR line; the server still lists it). A 26.4 pack (101.0) is enabled on the server with no warning, so the server never says a pack is for another version. No pack error in any log but the scratch flat world's own `No key layers` line (an empty `generator-settings`). The client check is the user's.

### OQ8: the cost of a third target

From an empty `app/out` (bytes; asar not built, `app/out/main` reported in its place since the target's data lands there):

| Variant | First paint | Renderer | `app/out/main` |
|---|---|---|---|
| Base `160eee6d` | 5,697,728 | 23,444,816 | 12,280,838 |
| A: the tool's copy of 26.3's facts | +127,612 | +222,557 | +663,248 |
| B: A without `redstone`, `designer`, `paper`, `geckolib`, `fabric`, `loadJavaProject` and the building, conversion, Bedrock and preview hooks | +81,483 | +84,045 | +395,869 |
| C: B with the 1.21.11 change set imported by mc-26.3 | +1,204,513 | +1,207,075 | +1,716,341 |
| E: identity and `folders` only | **+2,362** | +4,924 | +298,058 |

The vendored data adds 289,322 bytes gzipped (`mcmeta` 131,418, vanilla-mcdoc 157,904); with one vanilla-mcdoc file shared with 26.4 (the same pin, OQ3) about 157,900 of it goes. B alone crosses the first-paint stop line (5,779,211 against 5,767,168).

### OQ9: `@msm/terrain` on 1.21.11

With the Loom cache holding the 1.21.11 client jar, `packages/terrain/test/vanilla.test.ts` ran 11 cases on it: **10 pass** (density bit for bit against deepslate's own classes, the height search, the presets), 1 fails: in every preset's **End** the ground probe at y 40 to 72 is empty. The walker (`unsupported()`) reports 1.21's own names as unsupported on every noise world: the noise settings' `aquifers_enabled`, `ore_veins_enabled`, `surface_rule`, the router's fields, `noise.amplitudes`/`firstOctave`, and the density function types `flat_cache`, `cache_once`, `cache_2d`, `y_clamped_gradient`, `invert`, `shifted_noise`, `weird_scaled_sampler`, `end_islands`; the Overworld and the Nether still draw (deepslate reads the 1.21 forms). Nothing was compared with the game's own world (no parity fixture on 1.21.11): approximate and unmeasured until B1378.

## Answers: runtime

### OQ10: Fabric for 1.21.11

- Fabric Loader **0.20.1** (stable for 1.21.11 on Fabric's meta, as for 26.x).
- Fabric API **0.141.7+1.21.11**: the newest of 12 Modrinth builds whose `game_versions` is `["1.21.11"]` (version id `aBAd8A8F`, release, 2026-12-04, `fabric-api-0.141.7+1.21.11.jar`).
- Loom: **`net.fabricmc.fabric-loom-remap` at 1.19.3**, the same Loom version the runtime pins (the id exists from 1.14 on; newest 1.20.2). With `mappings(loom.officialMojangMappings())` and `modImplementation` for Loader and Fabric API it resolved, downloaded and remapped 1.21.11 under the wrapper's **Gradle 9.8.2** (2 min cold) and Mojang's names compiled.

### OQ11: the shared runtime compiled against 1.21.11

Java 22 and later syntax: only the three `case ... _ ->` of `registry/projectile/Projectiles.java` (lines 58 to 60); with them named, **588 errors in 102 files** (93 shared files of 20,444 lines out of 400 files and 61,751 lines; 9 overlay files): 389 "cannot find symbol", 70 "does not override", 19 + 9 missing packages, the rest signatures and access. By package: `registry` 119, `registry/types` 112, `registry/mob` 69, `client` 69, `registry/machine` 23, `scripting` 17, `client/dev` 15, screens, inventory and fluids about 14 each. The causes, in order of size (`runtime-errors.txt`):

- **The GeckoLib bridge** (115 errors in `MsmGeoModel`, `GeckolibRenderers`, `GeoControllers`, `MsmGeoEntity`, `MsmGeoAnimal`, `MsmGeoMonster`): GeckoLib 5.4.6 for 1.21.11 is in `software.bernie.geckolib`, 5.5.7 in `com.geckolib` (OQ14).
- **26.x-only game classes**: `EntityTypes` (1.21.11 has the constants on `EntityType`), `BonemealSource` (36), `GuiGraphicsExtractor` (19; 1.21.11 has `GuiGraphics`), `ContainerInput` (10), `ItemStackTemplate` (7), `TradeSet` and `VillagerTrade` (data-driven trades, 26.1), `Bucketable`, `BlockTintSource`, `BlockTransformer`, `CauldronInteractions`, the render states, `POPPED` (28), and 70 overrides whose supertype method differs (mobs, plant blocks, dripleaf, bamboo, beds, screens, recipes).
- **Fabric API modules renamed for 26.x**: `creativetab.v1` (1.21.11: `fabric-item-group-api-v1`), `menu.v1` (`fabric-screen-handler-api-v1`), `client.keymapping.v1` (`fabric-key-binding-api-v1`), `ServerEntityLevelChangeEvents`, `ParticleProviderRegistry`, `FabricSpriteSet`, `ExtendedMenuType`.
- **The 26.3 overlay itself**: 9 of its 26 main files fail (HUD, container screens, `ScreenDraw`, `Leaves`, `PoiTypes`, `RecordingOps`, `ArgumentTypes`, `VanillaPairs`, `TreeGrowers`).

javac stops attributing a class at some errors, so more may show once these are fixed. **Estimate:** a 1.21.11 overlay of about 60 to 90 files and 4,000 to 6,000 lines (26.3's is 36 files, 1,568 lines), with 40 to 60 new seams each needing a 26.3 and a 26.4 implementation as well; the data-driven traders (`MobTrader`, `MsmProfessions`, the `trade_set` and `villager_trade` kinds) have nothing to stand on in 1.21.11.

### OQ12: GameTests on 1.21.11

Fabric API 0.141.7 has `fabric-gametest-api-v1` 3.1.28 (`GameTest`, `CustomTestMethodInvoker`) and `fabric-client-gametest-api-v1` 4.3.5. A minimal 1.21.11 mod built with the remapping Loom: **`runGameTest`** passed ("All 2 required tests passed", 55 s cold) and **`runClientGameTest`** passed headless (`SDL_VIDEO_FORCE_EGL=1 LIBGL_ALWAYS_SOFTWARE=1 xvfb-run -a -s "-screen 0 1280x720x24"`, a singleplayer world and a screenshot, 66 s). Against the runtime's GameTests: 1.21.11's `@GameTest` has no **`padding`** (16 uses in 3 files); `TestDedicatedServerConnection` is missing (3 files; 1.21.11 has `TestServerConnection`); 48 of the 97 GameTest files name a class missing on 1.21.11 (44 of them `EntityTypes`). The runtime's own GameTests were not run (main does not compile yet).

### OQ13: the Mixins on 1.21.11

Every main Mixin's target method has the same descriptor in the 1.21.11 jar as Loom maps it: `Consumable.onConsume(Level, LivingEntity, ItemStack)`, `BlockItem.place(BlockPlaceContext)`, `ServerExplosion.explode()`, `interactWithBlocks(List)`, `createFire(List)`, `ItemStack.onCraftedBy(Player, int)`, `ItemEntity.playerTouch(Player)`, `AdvancementRewards.grant(ServerPlayer)`, `PlayerAdvancements.award(AdvancementHolder, String)`. The client **`FogRendererMixin` does not fit**: 1.21.11's `FogRenderer.setupFog` returns a `Vector4f`, 26.3's a `FogData`, and the Mixin changes the returned `FogData`; it needs a 1.21.11 version (the version-only Mixin plugin covers the main config, not the client one). `EntityFluidMixin` (26.4 only) has its three `Entity` targets on 1.21.11 and is off as on 26.3.

### OQ14: GeckoLib for 1.21.11

Modrinth lists 8 Fabric builds for 1.21.11; the newest is **5.4.6** (version id `OUCukQHN`, release, 2026-11-23, `geckolib-fabric-1.21.11-5.4.6.jar`, SHA-512 `7ea16133148f5d53231650721024d621f5235c0620265d735b7171d6181e8bacab8b4363b1337ab5eea55d2fd3c442601ed440606ded0b945fc010d9e05562aa`). The bridge does not compile against it (the package moved, OQ11), so GeckoLib on 1.21.11 needs the bridge behind a seam per GeckoLib line.

### OQ15: Java

A `--release 21` mod jar loaded on a 1.21.11 Fabric server on Java 21 (its line "loaded on Java 21" in the log). A 26.3 mod (GeckoLib 5.5.7: `minecraft >=26.3`, `java >=25`) is refused by Fabric Loader with "Replace 'Minecraft' (minecraft) 1.21.11 with version 26.3 or later", the same for Fabric API, and "Replace 'OpenJDK 64-Bit Server VM' (java) 21 with version 25 or later". Loom's runs (GameTests, client) start 1.21.11 on the build's JDK 25 without trouble. The managed instance and Prism were not started here (no Windows): `target.java` reaches the instance recipe (`packages/interop/src/instances/recipe.ts`), Prism takes the Java a component asks for, and the MultiMC and PolyMC sentence names it; the local server's Java search (`packages/interop/src/server/java.ts`) names only 26.x's `java-runtime-epsilon` in its comment, while 1.21.11's runtime is `java-runtime-delta`.

### OQ16: `tools/run-fabric-server` on 1.21.11

Unchanged, with `--minecraft 1.21.11 --loader 0.20.1 --fabric-api 0.141.7+1.21.11 --java <JDK 21> --no-runtime`, it installed the Fabric server, started it (Done in 3.7 s, the run 23 s cold) and passed with the minimal mod. CI's 1.21.11 leg needs a Java 21 runtime for the game beside JDK 25 for the build (`actions/setup-java` with both).

### OQ17: Paper for 1.21.11

Fill (`fill.papermc.io/v3/projects/paper/versions/1.21.11`, read 2026-12-15): 93 builds, **64 `STABLE`**, 17 `BETA`, 12 `ALPHA`; the newest is `STABLE` build **133** (2026-12-12T19:24:53Z, `paper-1.21.11-133.jar`), Java at least 21. Fill marks the version's support **`UNSUPPORTED`** (end 2026-06-15). B1387's trigger (a `STABLE` build) is met; Paper no longer supports the version.

## Recommendations for the fold (B1371)

- **D5 (schemas):** pin **`c70c29dd`**, mc-26.4's commit: on 1.21.11's own data it scores as the newest (205 errors, 177 of them shared with 26.3's data) and better than the era commit (245). Add two `until` corrections: the 17 feature types as dispatcher members, a new correction form, and `category` on the `crafting_special_*` recipes. `vanilla-corrections.ts` gains `until` and a dispatcher-member entry (B1375).
- **D12 (one vanilla-mcdoc file):** take it: with the same pin the file is byte for byte 26.4's, so main's build writes it once by content (about 157,900 bytes of `app.asar` saved). A later re-pin of 26.4 then moves 1.21.11 with it, or the sharing ends.
- **D6 (pack metadata and folders):** keep `pack.mcmeta` as written today (`min_format`, `max_format`, `pack_format`); never `pack_format` alone. The folder keys for `VersionedDataFolderKey` are OQ5's fifteen (twelve data folders and three under `worldgen/`), and `folders.data` names `worldgen/configured_feature` and `worldgen/configured_carver` on 1.21.11. Because a server enables a pack of any format, Play and the exporters must gate the version themselves.
- **D3 and the first paint:** an older target cannot carry its facts in first paint: everything beyond identity and `folders` costs about 79 KB (variant B against E) against the plan's 6,000 bytes. Load an older target's facts on first use; only its identity and folders stay in the first-paint bundle (about 2,400 bytes). The mechanism, a `@msm/targets` stub with the module loaded on first use or a lazy facts hook on the target, is an architecture choice for the fold and B1373.
- **D7's lazy hook:** required. The change set from 1.21.11 is 2,041 changes and costs 1,123,030 bytes of first paint when mc-26.3 imports it (variant C against B); 26.4's costs about 31.8 KB. mc-26.3 gets a lazy change-set hook (ADR 0136 F3's fallback; name and plugin API line at the fold). The move down needs a direction check in the upgrade path (OQ6) and the format conversions listed in `library-on-1.21.11.txt`.
- **D8 (runtime):** a **port with named features left out**: the data-driven traders (`msm:trader`'s offers and professions' trades, and the `trade_set` and `villager_trade` kinds, refused by folder anyway) and anything on a 26.x-only registry. Everything else is renames and reshaped calls a seam absorbs, at about twice the size B1376 and B1380 assume (OQ11's estimate). The build facts: `java_release=21`, `loom_plugin=net.fabricmc.fabric-loom-remap`, `loom_version=1.19.3` (the same), mappings and `mod*` configurations only on the remapping plugin. A Kotlin `plugins {}` block cannot take a variable id, so settings choose the id and the build script reaches Loom's extension by type. GeckoLib 5.4.6 with the bridge behind a seam; `FogRendererMixin` in a 1.21.11 version.
- **Java level:** only `Projectiles.java`'s three `_` stand in the way of `--release 21` today.

## Briefs the answers move

- **B1372:** `new-target --older` must run `sync-mcmeta --only versions` for the new version, set `java` from the version JSON, set `previous` to none, leave out or list for removal every 26.3-measured optional fact and its hook (OQ4), diff from the older target to the oldest current one, and draft Loom from the `net.fabricmc.fabric-loom-remap` marker.
- **B1373:** the lazy facts stub for an older target and the lazy change-set hook (if the fold puts it here); the fifteen folder keys.
- **B1374:** the three properties facts and the build switch above; the parity build the same.
- **B1375:** pin `c70c29dd`, the two correction forms with `until`, the shared vanilla-mcdoc file; the target's facts without the optional 26.3-measured ones; `versions.json` from 1.21.11.
- **B1376 and B1380:** about twice the work assumed (102 main files, 588 errors before the hidden ones; 48 GameTest files, `padding`, `TestDedicatedServerConnection`); the GeckoLib bridge, Fabric API's renamed modules and `FogRendererMixin` as seams; traders left out.
- **B1377:** the 26.x formats of OQ6 lowered for 1.21.11 (loot, predicates, item modifiers, noise settings, noises, density functions, biomes, entity predicates, brewing, `recipe_unlocked`, parameter points, dimension types, item models, trims, wolf and pig variants, placement modifiers) or refused in words.
- **B1378:** the walker and pre-pass learn 1.21's names; the End draws nothing. Once a 1.21.11 jar is in the Loom cache (after B1374 or B1376 builds), `packages/terrain/test/vanilla.test.ts` picks it up and fails on the End until B1378 lands.
- **B1379:** Java 21 for Play without mods and the local server's search (`java-runtime-delta`).
- **B1381:** the direction check; the lazy hook; the conversions of B1377 as migration steps where they are renames.
- **B1382:** GeckoLib 5.4.6 (`OUCukQHN`) facts; `run-fabric-server` needs no change but `--java`.
- **B1387:** Paper has `STABLE` builds for 1.21.11 (133) but calls the version unsupported.

## Not done

- The client check of an exported resource pack (the user's).
- Prism and the managed instance on 1.21.11 (code read only; Windows).
- The runtime's own GameTests on 1.21.11 (main does not compile yet) and parity of the terrain preview against the game.
- `app.asar` itself (not built; `app/out/main` measured in its place).

The Gradle module cache keeps the downloaded Fabric API 0.141.7+1.21.11 and GeckoLib 5.4.6 jars (small, harmless); the Loom cache's 1.21.11 folders were deleted so no test picks up a 1.21.11 jar before its brief.
