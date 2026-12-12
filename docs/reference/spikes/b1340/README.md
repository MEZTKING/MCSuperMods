# B1340: the Java project (eject) on Minecraft 26.4, the spike

The spike for [ADR 0157](../../../adr/0157-java-project-on-every-target.md) (brief B1340 of `docs/PLAN-approved-reserves.md`, wave R0; the plan was deleted at its close B1348 and folded into ADR 0157's "Close (B1348)"), run on 2026-12-12 in a scratch worktree of `main` after 1.5.36. It answers JQ1 to JQ12 and the mobs question (D5). `measured.json` holds the numbers, counts and names behind every answer. Nothing of Mojang's is kept here: no vanilla files, decompiled code, `javap` listings or screenshots, only Mojang and Fabric class and member names where an answer needs them.

## How it was run

1. **Eject.** The 26.3 generator (`packages/targets/mc-26.3/src/java-project/`) was pointed at 26.4's facts by a two-line change to `packages/targets/mc-26.4/src/target.ts` in the scratch worktree (26.3's GeckoLib facts and `loadJavaProject` importing the 26.3 folder). All 13 ejectable samples were exported for 26.3 and for 26.4 through the eject goldens' own path (`packages/exporters/test/sample-*.java.golden.test.ts` with `MSM_*_JAVA_OUT` and `MSM_TARGET_ID`). The change was reverted afterwards.
2. **Compile.** Each 26.4 eject was built with its own Gradle wrapper on JDK 25, with `-Xmaxerrs 100000` so every error was counted, not the first hundred. A throwaway parser reduced the output to unique errors and a classifier mapped each to one change (C01 to C18d; none left unclassified).
3. **Patch.** A throwaway script applied a hand patch of the 18 changes to copies of the ejects (described under "The hand patch" below). Every patched sample then built with `./gradlew build`.
4. **Run.** Each patched jar was started on a 26.4 dedicated server by `tools/run-fabric-server --no-runtime`, with the parity GameTest jar (`engine-mod/parity`, built for 26.4) and the same filters CI uses for the 26.3 ejected runs.
5. **Mobs.** `sample-mob`'s eject was rewritten to draw with the runtime's own renderer instead of GeckoLib (JQ5), built, run on the server and checked by a client GameTest under Xvfb.

The patches and scripts stayed in the scratch area and are not committed.

## Answers

### JQ1: the runtime's overlays

Each version has 36 overlay files: 26 under `src/mc/<mc>/java` and 10 under `src/mc/<mc>/gametest`.

- **Files in one version only.** One file on each side. 26.3 has `registry/fluid/MsmFlowingFluid.java` (26.3 has two fluid classes per liquid). 26.4 has `mixin/EntityFluidMixin.java` (26.4 has one fluid class and needs a Mixin for entities in water-like fluids).
- **Files in both versions.** All 25 shared Java files differ, though `FluidFog` differs only in a comment. All 10 GameTest files differ in code, by 2 to 60 lines. The changed code lines per file are in `measured.json` (`jq1.changedCodeLines`). The largest are `MsmFluid` (95), `ArgumentTypes` (88; 21 of its 42 rows differ), `OwnSounds` (61), `BlockSounds` (46), `PoiTypes` (43) and `HudRegistration` (39).

The differences fall into three kinds:

- **Names.** For example `RenderPipelines.GUI_TEXTURED` becomes `GuiPipeline.TEXTURED`, `BlockSetType.OAK` becomes `DEFAULT_WOOD`, and `Commands.LEVEL_*` becomes `PermissionCheck`/`Permissions`.
- **Shapes.** Some calls and types take a different form on 26.4:
  - the client registry comes first in `register` calls;
  - `HudElement` is split into update and extract;
  - container screens draw their background and labels without the mouse arguments;
  - `Slot` takes a `Slot.Section`;
  - `TreeGrower` has no name;
  - the leaves' ambient sound is an `Optional`;
  - `HolderGetter.Provider` replaces `HolderLookup.Provider` and `RegistryInfoLookup`;
  - a dispensed projectile is set in the item's properties;
  - there is one fluid class per liquid;
  - the boat item takes a different constructor.
- **APIs in one version only.**
  - `SoundType` is gone on 26.4. Its replacement is `BlockSoundSets` with `block_sound_set` data. 26.3 has 131 constants and 26.4 has 138; 128 have the same name, `amethyst` became `amethyst_block`, `empty` and `twisting_vines` have no 26.4 constant, and 10 are new.
  - Fabric's `PoiHelper` is gone.
  - Fabric's entity renderer registry is gone.
  - Brigadier's number, boolean and string argument types are no longer accepted in the command tree; 26.4 uses the game's own wrappers.

### JQ2: the 26.3 eject with 26.4's build facts

All 13 samples ejected without a problem, and none compiled on 26.4. The 301 unique errors were spread as follows:

| Sample | Errors | Files |
|---|---:|---:|
| client | 46 | 16 |
| creatures | 19 | 4 |
| machines | 12 | 3 |
| mob | 3 | 2 |
| mobs-commands | 54 | 10 |
| mod | 46 | 10 |
| particles | 3 | 1 |
| plants | 47 | 2 |
| portals | 6 | 1 |
| rules | 6 | 3 |
| script | 3 | 1 |
| vanilla-blocks | 33 | 2 |
| villagers | 23 | 7 |

Nothing in the build files caused an error (JQ7). Every error was in generated or copied Java.

### JQ3: each error traced to its generator site

The errors fall into 18 changes, listed with their errors (by sample in `measured.json`) and the generator files that write them. Paths are relative to `packages/targets/mc-26.3/src/java-project/`.

| Id | Change | Errors | Generator site |
|---|---|---:|---|
| C01 | `SoundType` constants to `BlockSoundSets` keys | 139 (11 samples) | `blocks.ts` (the import, the `.sound(...)` call, the table from `../sound-types.ts`) |
| C02 | own block sounds as `block_sound_set` data | 3 | `sounds-and-pairs.ts` (the own-sounds helper) |
| C03 | `BlockSetType` record shape (no name, `blockSoundSet()`) | 3 | `sounds-and-pairs.ts` (the own-set-type helper) |
| C04 | `WoodType` sound accessors | 2 | `blocks.ts` |
| C05 | `BlockSetType.OAK` to `DEFAULT_WOOD` | 4 | `block-types.ts` (`SET_TYPES`) |
| C06 | leaves without an ambient sound (`Optional`) | 1 | `block-types.ts` |
| C07 | `TreeGrower` without a name | 1 | `block-types.ts` |
| C08 | projectile dispensing in item properties | 12 | `items.ts`, `templates/throwable-item-java.ts` |
| C09 | spawn egg properties | 6 | `entities.ts` |
| C10 | `EntityRenderers.register` with the client registry first | 61 | `client.ts`, `templates/boats-java.ts` |
| C11 | `RegistryInfoLookup` to `HolderGetter.Provider` | 2 | `templates/vanilla-components-java.ts` |
| C12 | `getUpdateTag` parameter type | 5 | `templates/machine-block-entity-java.ts`, `templates/storage-block-entity-java.ts` |
| C13 | boat item and dispense behaviour | 5 | `templates/boats-java.ts` |
| C14 | Fabric `PoiHelper` gone | 2 | `professions.ts` |
| C15 | permission levels | 2 | `commands.ts` (`LEVELS`) |
| C16 | command argument factories (no build context; `TimeArgument.time(int)`) | 4 | `commands.ts` (`ARGUMENT_TYPES`) |
| C17 | one fluid per liquid, the dispenser and the fluid renderer registration | 36 | `templates/fluids-java.ts`, `fluids.ts` |
| C18a–d | the client seams (GUI pipeline, HUD element, screen and block entity renderer registration, container screen, slot sections) | 13 | `runtime-client-sources.generated.ts` (`CLIENT_SEAMS`) |

Three more changes compiled but failed when the jar ran:

| Id | Change | Where it failed | Site |
|---|---|---|---|
| C16b | Brigadier's `IntegerArgumentType.integer(...)` (and the double, boolean and string forms) must be the game's `IntegerArgument`, `DoubleArgument`, `BooleanArgument` or `StringArgument`. The getters stay Brigadier's. | server start: the command tree is validated and the server stops (vanilla-blocks, mobs-commands) | `commands.ts` |
| C19 | entities in water-like and lava-like project fluids need the runtime's 26.4 `EntityFluidMixin`. 26.4's `fabric-content-registries-v0` (16.0.1) has no `FluidBehavior`, unlike 26.3's 15.0.7. | 2 villagers parity tests | a new Mixin class and config entry on 26.4 |
| C20 | the dispense behaviour component only on dispensable throwables | 1 sample-mod parity test | the hand patch, not the generator: the C08 seam must keep the item's `dispensable` flag |

In all, about 40 template sites in 17 files would become seams, plus two tables (138 sound-set rows and 21 argument-type rows), the 7 client seam files, which already have a mechanism, and one new Mixin. `blocks.ts` imports `../sound-types.ts`, a file of the 26.3 target outside the generator's folder. That import must become a seam before D1's rule "imports no target" can hold.

### JQ4: the client seams and the script Mixins

- **Client seams.** All 7 `CLIENT_SEAMS` differ on 26.4, though `FluidFog` differs only in a comment. They are 12,776 bytes on 26.3 and 16,167 bytes on 26.4. Copying 26.4's overlay files into `sample-client`'s eject, with the eject's header and package, compiled.
- **Script Mixins and client sources.** The 7 script Mixins and `CLIENT_SOURCES` come from `engine-mod/src/main`, have the same bytes on both versions, and compiled on 26.4 unchanged.

D4's `SEAMS_26_4` is therefore exactly the 26.4 overlay's copies of these 7 files.

### JQ5: mobs without GeckoLib (D5)

- **Which mobs it covers.** The 26.3 eject draws every mob with GeckoLib, whatever its `renderer`. That includes `auto`, the default, and `vanilla`. The samples hold no `geckolib` mob: 6 are `auto`, 18 are `vanilla` and 1 (`sample-mob`) has the default. So D5's copied renderer would draw every mob in the samples on 26.4. D5 must name `vanilla` beside `auto`.
- **What would be copied.** The runtime draws `auto`/`vanilla` mobs with 4 classes the eject does not copy today: `MsmVanillaRenderer` (478 lines, 23,708 bytes), `MsmVanillaModel` (203; 9,428), `MsmVanillaRenderState` (41; 2,013) and `HandChain` (63; 2,662). Together they are 785 lines and 37,811 bytes. They also need 7 classes the eject already copies for the client batch: `GeoModelBaker`, `GeoAnimationBaker`, `AimPose`, `GeoMesh`, `GeoMeshReader`, `GeoAnimationClip` and `GeoAnimationReader`. With the header, the 11 classes in `sample-mob` come to 1,976 lines and 91,870 bytes. All 11 live in `engine-mod/src/main`, so they are version-free and would be copied once, not per target.
- **What they depend on in the runtime.** The renderer reaches into `MsmRuntime`, `EntityDefinition`, `EntityComponents`, `ClientComponents`, `MsmMob` and `MobAnimations`. Copying the renderer's import closure as it stands would pull in 345 runtime classes (about 2.66 MB), so a plain copy is not viable.
- **How the spike cut those links.** The spike changed 42 places in `MsmVanillaRenderer` so that it reads a generated `MobLook` record (25 lines; the mob's model, texture, variants and animations) and a `DrawnMob` interface (19 lines) on the mob class. The generated mob class drops its GeckoLib controllers for a synced integer, as the runtime's `DATA_ANIM` works: the animation index shifted left by 8, joined with a counter.
- **The result on 26.4.** `sample-mob` built without GeckoLib. Its parity passed 10 of 10 on a 26.4 server. A client GameTest under Xvfb (software GL) found `MsmVanillaRenderer` as the mob's renderer, with 7 parts and the mob's own texture, and its screenshot shows the mob drawn. The screenshot is not kept because it shows Mojang textures.
- **Verdict.** The copy is neither too tangled nor too large to work, so vetoable default 2 can stand. It does not fit B1342's budget, though (JQ9). The fold should either raise B1342's renderer budget by about 45 KB, which the plan's spare room allows, or take D5's fallback.
- **Patched samples that kept GeckoLib.** The patched `sample-creatures` and `sample-mobs-commands` kept 26.3's GeckoLib 5.5.7 nested. They started and passed parity on the 26.4 server, but a server draws nothing. That is no evidence that GeckoLib 26.3 works on a 26.4 client, so D5's refusal of `geckolib` mobs stands.

### JQ6: the patched ejects on a 26.4 server

All 13 patched jars started on a 26.4 dedicated server without `msm_runtime`, and no client class was loaded. Parity on the ejected jars, with CI's 26.3 ejected filters:

| Sample | Passed | Note |
|---|---|---|
| mod | 82 of 83 | `dispenser_throws_darts_but_not_boomerangs`: C20, the patch's simplification |
| mob (auto renderer) | 10 of 10 | |
| creatures | 12 of 12 | GeckoLib 26.3 nested |
| machines | 19 of 19 | |
| portals | 13 of 13 | |
| particles | 11 of 11 | |
| plants and storage | 22 of 22 | |
| script | 15 of 15 | |
| vanilla blocks | 21 of 21 | after C16b; before it, the server stopped at command registration |
| villagers and fluids | 13 of 15 | `brine_is_water_to_entities_and_makes_them_glow` and `molten_amber_is_lava_to_entities`: C19 |
| mobs and commands | 31 of 31 | after C16b; GeckoLib 26.3 nested |
| client | 15 of 15 | |
| rules | 3 of 3 | |

The rules, villagers and client jars also passed a plain headless start. Both failures trace to a seam B1342 must add (C19) or keep exact (C08/C20). Neither points to a gap in the approach.

### JQ7: the build files

- **Byte-identical.** `build.gradle.kts`, `settings.gradle.kts` and `gradle/wrapper/gradle-wrapper.properties` are the same bytes on both versions for all 13 samples (Gradle 9.8.2).
- **`gradle.properties`.** It differs only in `minecraft_version`, `loom_version` (1.19.3 to 1.19.7) and `fabric_api_version` (0.165.2+26.3 to 0.169.3+26.4). All three come from `Target.fabric`.

Nothing in the build files is version-specific beyond those three values, so no build seam is needed.

### JQ8: `fabric.mod.json` and the Mixin configuration

- **`fabric.mod.json`.** For all 13 samples the only difference is the `minecraft` range, `~26.3` against `~26.4`. Neither version writes a `java` dependency.
- **Mixin configuration.** `compatibilityLevel` is `JAVA_25` on both versions. On 26.4, C19 adds `EntityFluidMixin` to the configuration of a project with water-like or lava-like fluids.

### JQ9: sizes

All figures are from an empty `app/out` at the worktree's base.

**The generator's chunks today:**
- Renderer: `java-project-*.js` is 1,624,730 bytes. The renderer total is 23,269,747 bytes against a stop line of 23,907,532.
- Main: 1,918,898 bytes. The main total is 12,052,815 bytes.

ADR 0157's 976,443 and 1,228,398 bytes date from when the chunk was split out and are stale. A copy per target would now add about 1.62 MB to the renderer, more than twice the room, so D7 holds more firmly than the ADR says. The largest parts of the chunk are `runtime-sources.generated.ts` (282,102 bytes as source), `runtime-client-sources.generated.ts` (272,195) and `templates/fluids-java.ts` (62,327).

**Estimate of the 26.4 seams chunk:**

| Part | Size |
|---|---:|
| Client seams | about 16 KB |
| The one-fluid class and its dispenser | about 6 KB |
| The sound-set and argument-type tables, plus the snippets of C02–C16 and C19 | about 8 KB |
| **Without the renderer** | **about 30 KB** (at B1342's +30 KB) |
| The auto renderer's 4 classes and the adapter | about 39 KB |
| The mob template's variant | about 5 KB |
| **With the renderer** | **about 70 to 75 KB** |

Minified chunks may come out smaller than these source sizes. B1342 should still measure them, not assume they fit.

### JQ10: keeping the 26.3 goldens byte-identical

- **Goldens.** The exporters' goldens (13 `*-java.sha256` in `packages/exporters/test/fixtures/mc-26.3/` and 18 files in `expected/java-project/`) go through `loadJavaProject`. They survive a move untouched.
- **Static imports.** Nothing in `app/` imports the generator statically.
- **Tests that read internals by path.** 12 test files in `packages/targets/mc-26.3/test/` import 15 of the generator's internal modules by path: `index` in 10 files, `commands` and `portals` twice each, and once each `entities`, `names`, `particles`, `potions`, `read`, `vanilla-types`, `runtime-client-sources.generated`, `runtime-copies`, `templates/growing-plants-java` and `templates/vanilla-components-java`. They must move with the package or be repointed.
- **Imports from outside the folder.** One: `blocks.ts` imports `../sound-types.ts`. Apart from it, the generator imports only `@msm/plugin-api` (18 imports).
- **Version literals.**
  - In the source, 139 lines in 69 files match `tools/check-deps`' version pattern. Most are comments.
  - In the output, 40 distinct emitted lines carry `26.3`. 31 come from the generated runtime copies (headers and comments copied byte for byte from `engine-mod`). 9 come from templates: `vanilla-blocks-java`, `portal-frame-java`, `vanilla-rules.ts`, `professions.ts`, `storage-block-entity-java`, `particle-java` twice and `fluids-java` twice.
  - To keep 26.3's bytes, those 9 lines must become 26.3 seams, and D1's version check over the shared folder needs an exemption for the files `tools/sync-runtime-sources` writes. Otherwise those files must move per target, which would add their 554 KB of source a second time.

### JQ11: data and resources

Assets (lang, models, pictures) are identical between the two ejects. The data differs only where the content jar already lowers per target:

- fluid tags list one fluid per liquid on 26.4, with a new `tags/fluid/swimmable.json` (client, mobs-commands, villagers);
- own block sounds are written as `data/<ns>/block_sound_set/` on 26.4 (plants).

The Java seams C02 and C17 must name what these files declare. There is nothing new for the data generator.

### JQ12: timing

The `fixtures/sample-mod` eject, timed in-process over 12 rounds per target (no Gradle build of this spike running; another brief's may have been), with the 26.3 generator against each target's facts:

| Target | First run | Warm median |
|---|---:|---:|
| 26.3 | 153 ms | 41 ms |
| 26.4 | 381 ms | 45 ms |

The first run includes loading the chunk. The warm medians are 9.8 % apart, inside D8's 10 % but only just, and the patched 26.4 generator was not timed, since it exists only as a patch of the output. B1342 must time its own seams; the first-run gap is module loading, not generation.

## What B1220 and B1342 must do differently from ADR 0157

**B1220 (the shared generator):**
1. **Chunk sizes.** Use today's sizes (1,624,730 renderer, 1,918,898 main) in D7 and in B1220's +5 KB check.
2. **Sound types.** Make `SOUND_TYPES` (from `mc-26.3/src/sound-types.ts`) a seam: today the generator imports it from its target.
3. **Generated runtime copies.** Exempt the files `tools/sync-runtime-sources` writes from D1's version check, or keep their headers per target. Move the 9 template lines that print `26.3` into the 26.3 seams. Reword the 26.3 mentions in TypeScript comments, which are not emitted.
4. **Internal tests.** Move or repoint the 12 test files that import the generator's internals by path.

**B1342 (the 26.4 seams):**
1. **Seams.** Write C01–C18 as seams at the sites in JQ3, plus:
   - C16b: the game's argument wrappers. This is a server-start failure, not a compile error, so a compile-only check misses it.
   - C19: `EntityFluidMixin` and its Mixin configuration entry.
   - C08: keep the dispense behaviour only on dispensable items (C20).
2. **Mobs.** D5 covers `vanilla` mobs as well as `auto`, which is every mob in the samples. The copy works (JQ5) but costs about 39 KB of the new classes and the adapter, plus the mob template's variant. Either raise B1342's renderer budget to about 75 KB (of the plan's room), or refuse mobs by name as D5's fallback says. Either way, put the 4 renderer classes in the version-free `runtime-client-sources` with the 7 already there, not in the 26.4 seams.
3. **Parity counts.** Count C19's two villagers tests and C16b's two start failures in B1345's expected ejected parity on 26.4: 21, 31, 15 and so on, as in JQ6.

## The hand patch (scratch only, not committed)

The patch was a Python script over the 26.4 ejects. It changed:

- **C01:** `SoundType.X` to `BlockSoundSets.X` keys by name, with `amethyst` mapped to `amethyst_block`.
- **C02/C03:** own sounds as resource keys of the `block_sound_set` data the lowering already wrote, and the set-type record without a name.
- **C04–C07:** the renamed accessors, `DEFAULT_WOOD`, `Optional.empty()` and the unnamed `TreeGrower`.
- **C08:** the dispense component on every throwable. This is the simplification behind C20.
- **C09:** spawn eggs.
- **C10:** the registry-first renderer registration.
- **C11/C12:** `HolderGetter.Provider`.
- **C13:** the 26.4 boat item.
- **C14:** the point-of-interest registration through vanilla's registry, as the runtime's 26.4 `PoiTypes` does.
- **C15/C16/C16b:** permissions and argument factories, from the runtime's 26.4 `ArgumentTypes`.
- **C17:** a hand-written 26.4 one-fluid `ModFluid` in place of the two-class pair, with the dispenser and renderer registration of 26.4.
- **C18:** the client seams replaced by the 26.4 overlay's copies.

C19 was not patched, and its two failures were left to show it. The `sample-mob` renderer port for JQ5 was a separate script. It copied the 11 classes with the eject's header and package, rewrote the 42 places in the renderer, generated `MobLook` and `DrawnMob`, and removed GeckoLib from the build files and the mob class.
