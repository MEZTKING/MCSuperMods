# ADR 0159: NeoForge: mods that run on NeoForge too, one runtime source built for two loaders, and brought-in NeoForge mods treated like Fabric ones

Drafted by the orchestrator on 2026-12-15 beside ADR 0158 (older Minecraft versions, written by another orchestrator at the same time) and ADRs [0160](0160-bedrock-projects.md), [0161](0161-plugin-and-template-catalogue.md) and [0162](0162-working-together.md). The user's word of 2026-12-15, "do all of them", answered a list of five things to make next; this is the second. The four ADRs get a plan each, one after another, after ADR 0158's plan, and each plan starts with a spike. **Planned 2026-12-16** in [`docs/PLAN-neoforge.md`](../PLAN-neoforge.md) (B1399, briefs B1400 to B1419, reserves B1420 to B1424); the choices the plan settles are marked "as planned" below. **The spike B1400 answered go** (2026-12-16, [`docs/reference/spikes/b1400/`](../reference/spikes/b1400/README.md)); its answers are folded in by B1402 as "as found" lines below and in "Amendment after the spike (B1400)". Docs only; nothing here is built yet.

**Status: Proposed (2026-12-15); planned 2026-12-16 (B1399); the spike folded in 2026-12-16 (B1402).**

## Context

**The request.** NeoForge mods: the user's mods export as NeoForge mods too; brought-in NeoForge mods get the same deeper support Fabric ones have; a second copy of the game-side runtime (`msm_runtime`) with its own tests. The ROADMAP has carried "NeoForge second" under "Other loaders and servers" since 2026-11-23 (the user: "slowly we can start adding support for other mod loaders that are needed that cant be done in fabric"), and [ADR 0134](0134-paper-server-plugins.md)'s section "NeoForge, Quilt and legacy Forge" sketched it as a third host of a target with a runtime built from one Java core with per-loader seams.

**What MSM has today** (read at `b2a5eb07`):

- **Targets** are Minecraft versions (`packages/targets/mc-26.3`, `mc-26.4`), each with `fabric?` facts (loader, API, Loom, the dependency range) and, on 26.3 only, `paper?` facts ([ADR 0134](0134-paper-server-plugins.md): Paper as a second host of a target, `Target.paper?`). Plugin API 1.53.0.
- **The runtime** `msm_runtime` (`engine-mod/`, Java 25, Mojang names, Loom's non-remapping 26.1+ variant) has 472 Java files in `src/main` and `src/mc/<mc>/`; **65 of them import `net.fabricmc`**, across about 25 Fabric API modules: `gametest.v1` and `client.gametest` (in the test source set, 94 of its 97 files), `loader.api` (24 imports), lifecycle events (23), entity events (16), networking (12 plus 6 client), attachments (11), player events (9), creative tabs (9), client rendering (7), biome modifications (7), the transfer API (4), loot v3 (4), particles, the object builder, registry events, menus, commands v2, key mappings, screens, game rules, messages. Two Mixin configs (seven common Mixins behind `MsmMixinPlugin`, a client set). Rhino is nested by Loom's `include`; GeckoLib is `compileOnly` and only `suggests`. Version seams live in `src/mc/<mc>/` with one class per seam per version (ADR 0038 D2), the model this ADR copies for loaders.
- **Tests:** 974 required GameTests a version, client GameTests on both versions through Fabric's client GameTest API, 1,350 JUnit tests, and the separate `parity/` GameTest build run against content and ejected jars by `tools/run-fabric-server` in CI's `engine-mod` job (a matrix over the versions).
- **The content jar** (`@msm/exporters` `fabric-content-jar`) writes `fabric.mod.json`, the lowered `msm/`, `data/` and `assets/`, and nests the runtime; the app ships one runtime jar a version as `resources/runtime/msm_runtime-mc-<mc>.jar` (`app/src/main/platform/runtime-jar.ts`). Play, Test in Minecraft, Reload and Measure in Minecraft drive the runtime's dev mode through `<gameDir>/msm-dev/` files ([ADR 0084](0084-one-click-play-and-reload.md), ADR 0154).
- **Instances** ([ADR 0133](0133-instances-for-anything.md)): the recipe's loader kind already lists `neoforge`, but only `none` and `fabric` are made; Prism's component id `net.neoforged` is known (ADR 0133 N2).
- **Bring in** ([ADR 0151](0151-bring-in-a-pack-or-mod.md) D10): a NeoForge mod's data and assets are read and shown like a Fabric mod's, with "Play runs Fabric mods only"; a `.mrpack` with NeoForge is refused by name (R-d); a changed copy of a jar (R2) and "what it registered after a Play" (`registered.json`) exist for Fabric mods only, the latter because only the Fabric runtime is in the game to write it.
- **Publish to Modrinth** ([ADR 0152](0152-publish-to-modrinth.md)) has routes for a Fabric mod, packs and a Paper plugin; Modrinth's loader `neoforge` is not used.

**What was checked outside MSM** (2026-12-15, public pages only):

- NeoForge numbers its builds after Minecraft since 26.1: the first three parts are the Minecraft version and the fourth the NeoForge build, with `-beta` while breaking changes may still come (neoforged.net, "NeoForge for Minecraft 26.1"); a 26.1.2 line was active. Whether builds exist for 26.3 and 26.4, and on which channel, was not found: (verify at implementation), question NQ1.
- Sinytra Connector (MIT) runs many Fabric mods on NeoForge with Forgified Fabric API; it is a player's choice, not a route MSM can promise (NQ12).

## Decision

### D1. NeoForge is a third host of a target, beside Fabric and Paper

A target gains **`neoforge?: NeoForgeFacts`**: the NeoForge version, its channel (`stable` or `beta`), the Maven coordinates and repository, the ModDevGradle (or the build tool the spike names) version, the `neoforge.mods.toml` loader and Minecraft ranges, the installer's URL and SHA-256 for a server, Prism's component id and version, and GeckoLib's NeoForge build when one exists. A target without a NeoForge build has no `neoforge` member, and the version picker says so in words ("NeoForge has no build for Minecraft 26.x yet"), as it does for Paper. Every value is "(verify at implementation)" until the spike pins it; facts live only in `packages/targets` (and, for the build, `engine-mod/versions/<mc>.properties`, which gains `neoforge_version` and the build tool's version, blank when there is none, checked against the target by `tools/check-deps`).

**Which targets.** NeoForge comes to every target that has a NeoForge build when the plan starts: 26.4 and 26.3 first, and the older targets of ADR 0158 when that plan has given them a runtime (NeoForge's largest modpack following is on older versions, so the plan counts them; a target ADR 0158 leaves without a runtime gets none here). A `beta` build may be pinned, as GeckoLib's test build was for 26.4 (ADR 0157's amendment), and the version picker says "NeoForge's test build" (vetoable default 2).

**As planned (B1399):** 26.4 and 26.3 in the plan's main waves. ADR 0158 has given 1.21.11 a runtime (B1385), so it counts: the spike answers NQ1 and NQ13 for it, and the plan carries it as brief B1417, which the fold (B1402) keeps if NeoForge has a 1.21.11 build and the port is estimated under about half the size of ADR 0158's overlay, or moves to reserve B1424 with its reason. 1.21.1 waits for ADR 0158's reserve B1386 (reserve B1423).

**As found (B1400, read 2026-12-16 from `maven.neoforged.net`; the values become facts in `packages/targets` through B1403):** 26.4 has only test builds, newest `26.4.0.34-beta` (no stable build eight days after Minecraft 26.4); 26.3 `26.3.0.119` (stable); 1.21.11 `21.11.48` (stable). NeoForge numbers a build `<mc major>.<mc minor>.<mc patch>.<build>` on 26.x and `21.11.<build>` on 1.21.11. The build tool is ModDevGradle (`net.neoforged.moddev` 2.0.150). Each installer is pinned by URL and SHA-256, equal to the `.sha256` NeoForge publishes beside it. NeoForge's first beta came the same day as each of the last four Minecraft releases; a stable build 26 to 54 days later. **Decided at the fold (B1402):** 26.4 is pinned on NeoForge's test build with `channel: 'beta'` and the version picker says "NeoForge's test build" (vetoable default 2, built on "yes"); a stable build when it comes is a change of facts. 1.21.11 keeps B1417 (NQ13).

### D2. One runtime source, built for two loaders; no fork

The "second copy of the runtime" is **a second build of the same source**, not a copy of the files: a fork would need every fix made twice and would drift from the Fabric runtime that the 974 GameTests and every parity fixture pin.

- **The shared core** stays in `engine-mod/src/main/java` and must not import `net.fabricmc` or `net.neoforged`. `tools/check-deps` gains a rule over Java imports that fails a loader import outside the loader folders, as it fails a version literal outside `packages/targets` today.
- **Loader seams** live in `engine-mod/src/loader/fabric/java` and `engine-mod/src/loader/neoforge/java` (resources beside them: `fabric.mod.json` and the Fabric Mixin configs' loader parts in one, `META-INF/neoforge.mods.toml` in the other), one class per seam per loader with the same name, exactly like the version seams of `src/mc/<mc>/`. A seam that differs by loader and version goes in `src/loader/<loader>/mc/<mc>/` (expected to be rare; the spike counts them).
- **The Fabric build** keeps its commands (`./gradlew build [-Pmc=<mc>]`) and its jar name. **The NeoForge build** is a sibling Gradle build, `engine-mod/neoforge/` (as `parity/` is today), on NeoForge's own Gradle plugin, that compiles the shared core and the NeoForge seams: `./gradlew -p neoforge build [-Pmc=<mc>]`, jar `msm_runtime-<mod_version>+mc<mc>-neoforge.jar`. Same mod id `msm_runtime`, same `mod_version`, same `msm/` definition format, same Script API (`script-api-v1.json` and its contract test are loader-free).
- **The move is mechanical first.** The plan's first runtime brief moves today's Fabric calls behind seams with no change of behaviour, proven by the 974 GameTests, the client GameTests and every parity count on both versions, before any NeoForge class is written.
- **As planned (B1399):** the move is two briefs in one Gradle slot, the main source set with `check-deps`' Java import rule (B1404) and the GameTests behind one registration seam (B1405), each with every count unchanged on 26.3, 26.4 and 1.21.11 (974, 974 and 783 required GameTests, 17 client GameTests each); the NeoForge build (B1408) starts only after both. Counted again at `8d172b99`: `src/main` 46 of 401 files name `net.fabricmc`, the overlays 21, 19 and 25 (26.3, 26.4, 1.21.11), `src/gametest` 94 of 100, `parity/` 47 of 82; the "65 files" above were read before the 1.21.11 overlay existed.
- **As found (B1400):** 95 Fabric-touching files (`src/main` 46; the overlays' `java/` 16, 14 and 19); about 300 call lines move into about 25 seam classes plus the per-version ones, about 1,200 to 1,600 lines of Fabric seam code (B1404, B1405) and about 2,000 to 2,500 of NeoForge's (B1408, B1410). The import rule alone is not enough: 18 calls on 26.4 (16 on 26.3) on Minecraft's own types work only because Fabric injects methods or widens access, and six of their files import nothing from Fabric; B1404 moves them by the spike's list and `check-deps` also fails their method names in shared code, and B1408's NeoForge compile proves none is left. **Registration:** the registry is frozen in NeoForge's mod constructor, so registration is a seam of its own: the scan and subscriptions in the constructor, one pass of every registry write at the first `RegisterEvent` (every vanilla registry is open for the whole registration phase), and on Fabric the same pass at once.

### D3. The seams, by what they do

From the 65 files and the modules above (the spike gives the exact list and each NeoForge counterpart, NQ2):

| Seam | Fabric today | NeoForge (to confirm) |
|---|---|---|
| Mods and their files (`DefinitionScanner`, `SoundScanner`) | `FabricLoader.getAllMods()`, `findPath("msm")` | the mod list and each mod file's resources |
| Registration at init | registry writes during the main entrypoint | the registration events of the mod bus; the runtime still registers everything in one call, at the moment the seam names |
| Lifecycle (server start, stop, ticks, data pack reload) | lifecycle events | the game bus's server and tick events |
| Entity, player, block and item events the scripts and triggers use | Fabric's entity and player events | NeoForge's events (often with more of them, so a Mixin on Fabric may be an event on NeoForge) |
| Networking (the runtime channel, ADR 0090) | payload registration | NeoForge's payload registration |
| Attachments (per-entity and per-player data) | attachments v1 | data attachments |
| Creative tabs | tab output event | the tab contents event |
| Biome additions (ADR 0060) | biome modifications | biome modifiers (which NeoForge also reads as data) |
| Loot additions | loot v3 events | the loot table load event or loot modifiers |
| Containers and fluids moving between blocks | the transfer API | capabilities |
| Commands, game rules, particles, menus | their Fabric modules | NeoForge's registration events |
| Client: renderers, key mappings, screens, the HUD, particles | Fabric's client modules | NeoForge's client mod bus events |
| Entity attributes and spawn placement | the object builder | the attribute creation and spawn placement events |

The seven common Mixins and the client ones stay in the core when they apply on NeoForge (NeoForge ships Mixin); where NeoForge has an event for the same hook, the NeoForge seam uses the event and the Mixin is left out of that build (the runtime's own rule, "events over Mixins", applied per loader). Access to private members, if any is needed, goes through each loader's own tool (an access widener on Fabric, an access transformer on NeoForge), listed side by side.

**As found (B1400; the table by file in `results/seam-table.md`):** 25 seams: Entrypoints, ModFiles, Registration time, Lifecycle, ClientLifecycle, PlayerEvents, EntityEvents, Interaction, Commands, Networking, Attachments, BiomeChanges, Loot, EntityTypes, Particles and GameRules, CreativeTabs, Components, BlockFacts, Pois, WoodTypes and BlockEntityTypes, Menus, ClientRegistration, Hud, FluidClient. Every Fabric module the runtime uses has a NeoForge counterpart. Five are per loader and version on NeoForge, because NeoForge's 26.4 API differs from its 26.3 and 1.21.11 one: client registration (26.4 has no menu screen or particle provider registration events), the HUD (`RegisterHudLayersEvent` on 26.4, `RegisterGuiLayersEvent` before), fluids (26.4's NeoForge has no `FluidType`; verify at implementation), creative tabs and networking. The ModFiles seam returns one `Path` root a mod (NeoForge's `JarContents` roots opened as zip file systems), so the scanners keep their walking code; biome additions become a `BiomeModifier` type of the runtime's own with one data entry in the runtime jar. **Mixins:** every Mixin's targets have the same names and descriptors on NeoForge 26.4, 26.3 and 1.21.11, and all applied, common, version-only and client, behind a plugin of `MsmMixinPlugin`'s shape; NeoForge reads the configs from `neoforge.mods.toml`'s `[[mixins]]`. NeoForge's events for the same hooks each cover less or fire at another moment (none for `AdvancementRewards.grant`). **Decided at the fold (B1402):** all Mixins stay shared on both loaders and no event replaces one; the "events over Mixins, per loader" rule above is not used.

### D4. Tests on both loaders

- **GameTests.** The `src/gametest` source set becomes loader-neutral through one registration seam (an MSM test annotation or table read by a Fabric registrar and a NeoForge registrar). Every required GameTest runs on both loaders on every version that has both; a test that cannot run on NeoForge is named in a list with its reason, and the list's length is pinned by a test so it only shrinks. The count stays one number a version and loader (974 on each today).
- **Client GameTests** keep Fabric's route. On NeoForge the spike finds the nearest route (NQ5); if there is none, NeoForge has a headless client start and the server GameTests only, a limit said in the guide and in CI's step names.
- **Parity.** `parity/` gains a NeoForge build of the same parity tests (the same seam), run against NeoForge content jars of every sample fixture by `tools/run-neoforge-server` (NeoForge's server installer, pinned by URL and SHA-256 from the facts). Each fixture's count is reported a version and loader; a NeoForge count below the Fabric count is a finding until it is equal or each difference is named.
- **CI.** The `engine-mod` job's matrix becomes version by loader. JUnit runs once (loader-free). The time added is measured by the spike and stated as a budget (D11).
- **As planned (B1399):** the matrix is Fabric on 26.3, 26.4 and 1.21.11 and NeoForge on 26.3 and 26.4 (and 1.21.11 if B1417 runs); every leg runs the full required GameTests; NeoForge's parity steps run on every CI run unless NQ6's numbers make the fold (B1402) name another trigger. The test that cannot run on NeoForge is listed in `src/loader/neoforge/gametest-left-out.properties`, read by the build's existing left-out generator (ADR 0158 D8 as built).
- **As found (B1400):** NeoForge 26.x has no `@GameTest` scanner: a test is a function in the test-function registry (written in the one registration pass) plus an instance given to `RegisterGameTestsEvent`, whose `TestData` carries everything Fabric's annotation sets; five checks modelled on `MsmSpikeGameTest` passed on 26.4 and 26.3. NeoForge does not read SNBT structures from Fabric API's `data/<ns>/gametest/structure/`; converted to `.nbt` under `data/<ns>/structure/` at build time they placed and passed. **NeoForge has no client GameTest driver** (its separate test framework is an interactive screen); a headless client start reached the title screen in 17 s. Server install 7 to 12 s, start 11 to 14 s; a NeoForge CI leg estimated at 25 to 35 minutes; a server whose mods fail logs "Failed to start FML" and never exits.
- **Decided at the fold (B1402):** one MSM test annotation read by a Fabric and a NeoForge registrar; the seven SNBT structures converted by the NeoForge build (never committed); on NeoForge a headless client start in CI in place of client GameTests, said in the guide and the step's name, with a scripted quick-play check as reserve B1424; each NeoForge leg at most 40 minutes, beside the Fabric legs, NeoForge's parity on every run, the build tool's cache kept by `actions/cache` (a leg over 40 minutes is reported, never trimmed, and its parity then moves to pull requests to `main`); every NeoForge server start watched for the failure line with a timeout.

### D5. The NeoForge content jar

- A new exporter entry, `@msm/exporters/neoforge-content-jar`, loaded by `import()` only like the Paper plugin's: `META-INF/neoforge.mods.toml` (the project's mod id, name, version, licence and credit, dependencies on `neoforge`, `minecraft` and `msm_runtime` with ranges from the facts, GeckoLib as optional where a mob needs it), and **the same bytes** as the Fabric jar for `msm/`, `data/` and `assets/` (a test compares them), with the runtime nested through NeoForge's jar-in-jar metadata as the Fabric jar nests it (NQ7).
- **Lowering does not change**: `lower(element, target)` writes the same files for both loaders. A kind or a part a loader cannot carry is left out by the exporter with one sentence, as the Paper route does (`export.neoforge.left-out`), through one plugin API member, **`ElementKind.neoforgeLeftOut?`** (a sentence, or a function of the element). The spike lists the parts (NQ9); the goal is none.
- **NeoForge's own data** (biome modifiers, loot modifiers, data maps, conditions) is not written by lowering at first: the runtime reads MSM's `msm/` definitions on both loaders. Where NeoForge can do with data what Fabric needs the runtime for, the spike lists it (NQ9) and a later ADR may lower to it.
- **Plugin API:** one minor (the next free one when the brief merges; ADR 0158 may take 1.54.0), every member `@experimental`: `Target.neoforge?`, `NeoForgeFacts`, `ElementKind.neoforgeLeftOut?`, and the instance and Modrinth loader names where they are typed.
- **As planned (B1399):** **1.55.0** (ADR 0158 took 1.54.0), added once by B1403; the instance and Modrinth loader names are `@msm/interop`'s types (`RecipeLoaderKind` already names `neoforge`), not the plugin API's.
- **As found (B1400):** the form that ran is a **`lowcodefml`** content jar (no code) with `msm/`, `data/` and `assets/` and the runtime nested at `META-INF/jarjar/<file>.jar`, listed in `META-INF/jarjar/metadata.json` (identifier group and artifact, version range and artifact version, path, `isObfuscated: false`); NeoForge extracted and loaded the nested runtime on real servers on 26.4 and 26.3. Rhino, a plain library, nested inside the runtime jar by the build tool's `jarJar` (so twice nested in a content jar) loaded too. `neoforge.mods.toml` needs `modLoader`, `loaderVersion`, `license` and `[[mods]] modId`; dependencies are `[[dependencies.<modid>]]` with a Maven range; `minecraft` `"[26.4,26.5)"` and `neoforge` `"[<pinned build>,)"` loaded, and a wrong `minecraft` range was refused in words. GeckoLib has NeoForge builds on 26.3 (release) and 26.4 (alpha), the same versions as the Fabric pins. A `data/` or `assets/` folder without `pack.mcmeta` loads. **Nothing must be left out of a NeoForge jar** (NQ9); `ElementKind.neoforgeLeftOut?` is still added (as a sentence or a function of the element and the target's facts, so a part one NeoForge version lacks can be said there only) and no kind sets it now. A NeoForge exporter that shares the Fabric jar's file assembly is about 1.4 KB minified, so B1409's `app.asar` share falls from 15 KB to 5 KB.

### D6. In the app: which loader a mod is for

- **A project's loaders**: `settings['msm.loaders']`, `["fabric"]` when absent (every existing mod stays as it is). New project and Pack settings ask **Which mod loader is it for?**: **Fabric**, **NeoForge** or **Both**, in plain words with one line each ("Fabric: lighter, most mods for new versions"; "NeoForge: the big modpacks"); the choices a target lacks are greyed with the reason.
- **Export:** the Fabric jar dialog becomes **Export as a mod…** with one row a loader (both ticked for **Both**); one jar a loader, named `<mod>-<version>+<loader>.jar`. **As planned (B1399):** a mod made for one loader keeps today's jar name (D12), and only **Both** adds `+fabric` and `+neoforge` (the plan's question 8).
- **Play, Test in Minecraft, Reload and Measure in Minecraft** run on the project's first loader; **Play on NeoForge** (or **on Fabric**) is under More options for a mod made for both. The instance recipe makes `neoforge` instances (Prism's `net.neoforged` component; MultiMC and PolyMC where their metadata has it, NQ10); the dev mode's files are the same on both loaders, so nothing in main's Play code knows the loader beyond the recipe and the runtime jar it copies.
- **Play with friends** can start a local NeoForge server (NeoForge's server installer, pinned) beside the Fabric and Paper ones.
- **Modpacks:** a modpack's loader is Fabric or NeoForge (the Modpack Studio, its instance, **Update mods** asking Modrinth with that loader), and an extra mod of the other loader is refused by name.
- **Publish to Modrinth:** a **NeoForge mod** route beside the Fabric one, one version a route in the same project, with Modrinth's loader `neoforge` (ADR 0152's other routes unchanged).
- **The app ships** one NeoForge runtime jar a version beside the Fabric one (`resources/runtime/msm_runtime-neoforge-mc-<mc>.jar`; `runtime-jar.ts` gains the loader).
- **As found (B1400):** Prism and MultiMC name NeoForge's component `net.neoforged`, PolyMC `net.neoforged.neoforge`; Prism has every pinned build (its NeoForge component conflicts with Fabric Loader), MultiMC lags 30 builds behind on 26.4 and PolyMC has no 26.4 build; the official launcher works through the pinned installer's `--install-client` into a folder with `launcher_profiles.json` (6 s, a profile "NeoForge"). A NeoForge runtime jar is about 4.0 MB a version. **Decided at the fold (B1402):** the facts carry each launcher's uid and whether its metadata had the pinned build; a launcher without it is refused in words naming Prism; Play can use the official launcher by running the pinned installer, checked by SHA-256. **The installer** (the Windows NSIS installer, `release.yml`'s 150 MiB line, not `app.asar`'s budget) was 139,362,959 bytes at 1.5.38; with 1.5.39's 1.21.11 Fabric jar and three NeoForge jars the spike's uncompressed sum leaves about 2 MB. No brief of its own: the plan's server brief estimates it, and the 1.21.11 NeoForge jar is added only if the estimate leaves at least 2 MB; otherwise the orchestrator chooses between one shared Rhino across the runtime jars (about 1.6 MB a jar; its own ADR, since it changes the Fabric content jar) and that jar downloaded on first use.

### D7. Brought-in NeoForge mods get what Fabric mods get

The amendments to [ADR 0151](0151-bring-in-a-pack-or-mod.md):

- **Play with it**: a brought-in NeoForge mod plays in a NeoForge instance, and its card loses "Play runs Fabric mods only".
- **What it registered**: after a Play on NeoForge, the NeoForge runtime's dev mode writes `registered.json` exactly as the Fabric one does, so What this mod does shows it.
- **Make a changed copy for my game** (R2) on NeoForge jars: entries copied as stored, `neoforge.mods.toml` and the nested jars untouched, the add-on's changes inside, the same limits (Zip64 refused, a signed jar's copy unsigned and said so).
- **Modpacks** (R3): a `.mrpack` for a target with `neoforge` comes in (vetoable default R-d narrowed: Quilt and Forge are still refused by name).
- **Add to my open mod** puts a NeoForge mod's files into a project whose loaders include NeoForge, and offers to add NeoForge to a Fabric-only project first.
- Unchanged: a mod's code is named, never read or run by MSM (D2 and D10 of ADR 0151).
- **As found (B1400):** the existing `changed-jar.ts` copied a public NeoForge mod with nine nested libraries (446 entries, all equal) and a changed copy of the spike's content jar kept `META-INF/jarjar/` and `neoforge.mods.toml` byte for byte and started on a NeoForge 26.4 server; `META-INF/` is never changeable, so only the file's comment (which names Fabric's `META-INF/jars/`) changes. No signed NeoForge jar was found; the signature rule is loader-free. A NeoForge `.mrpack` names `neoforge` with an exact build (often older than the pin), to keep as a Fabric pack keeps its `fabricLoader`. Modrinth's `loaders=["neoforge"]` and the search facet `categories:neoforge` work. On NeoForge the runtime wrote `registered.json` to `<gameDir>/msm-dev/` at server start, as on Fabric.

### D8. What NeoForge can do that Fabric cannot

The ROADMAP asks for this list "from evidence". The spike writes it (NQ9) from NeoForge's documentation and the runtime's own seams: which of MSM's kinds or limits (for example the Mixins MSM carries, the transfer between blocks, biome and loot changes as data, data maps) are simpler or only possible on NeoForge. Nothing in this ADR depends on the answer; a gap it finds becomes a line in `docs/COVERAGE-AUDIT.md`'s new **NeoForge** column and, if worth building, a later ADR.

**As found (B1400):** (1) biome changes as data (`neoforge:biome_modifier`); (2) loot changes as data (global loot modifiers); (3) data maps (compostables, furnace fuels, oxidizables and waxables, parrot imitations, vibration frequencies, villager types and more), where MSM's pairs, flammability and fuels are runtime code on Fabric; (4) structure modifiers (a structure's spawns as data); (5) conditions on data files; (6) capabilities (item, fluid and energy handlers on blocks and entities, with energy that Fabric API lacks); (7) fluid types on 26.3 and 1.21.11 (swimming, drowning, buoyancy and sounds without an `Entity` Mixin), not on 26.4's NeoForge (verify at implementation); (8) events where MSM has Mixins, and a game rule screen entry. These are the close's lines for the coverage audit; reserve B1421 may lower to (1) to (3).

### D9. Left out of this ADR

- **The Java project on NeoForge** (an ejected NeoForge source project). The eject stays Fabric's; ADR 0157's generator gains loader seams only in a later step (a named reserve).
- **Quilt**: the ROADMAP's check (one headless run of a Fabric content jar on Quilt's loader, written in the guide) stays separate and small.
- **Legacy Forge**: only with targets older than NeoForge's first version, if ADR 0158 ever adds them.
- **Fabric-on-NeoForge layers** (Sinytra Connector): not a route MSM builds or tests; the guide may name it as the player's own choice once NQ12 is answered. **As found (B1400):** Connector and Forgified Fabric API stop at 26.2, so the guide does not offer it for MSM's targets.
- **Paper and NeoForge together** on one server (hybrid servers): not supported.

### D10. Findable and explained

Search words ("neoforge", "neo forge", "forge", "modpack loader", "make it work on neoforge", "curseforge modpack"), golden queries for at least six; the guide page `neoforge.md`, and lines in `playing-and-testing.md`, `modpacks.md`, `bring-in-a-pack-or-mod.md`, `publish-to-modrinth.md` and `targets.md`; one AI helper prompt line (within the prompt's budget by rewording). No new kind, so no new live view; the export dialog's loader rows show what each jar gets.

### D11. Budgets

- First paint: at most +1,500 bytes (the loader question's words); every other new piece is lazy (ADR 0126 D4).
- Renderer: at most +40 KB. `app.asar`: at most +40 KB (the exporter entry and the instance recipe); the NeoForge runtime jars are `extraResources`, counted against the installer's 150 MB line, each measured by the spike.
- CI: the engine-mod job's time for both loaders is measured (NQ6) and stated in the plan; the GameTests are not cut to fit.
- Runtime: a GameTest's time and the tick cost of the script host must match Fabric's within 10 per cent on the same machine.
- **As planned (B1399):** the plan's shares by brief are in its section 3 (first paint +1,500: 1,200 for the loader question, 300 for the export dialog; renderer +40 KB; `app.asar` +40 KB, with B1409's exporter chunk the largest at 15 KB). `app.asar` had 75,396 bytes of room after ADR 0158 (its F3), so the plan's first app brief, B1401, makes room by minifying more of main's lazy chunks and asks for a raise in ADR 0126 only with numbers; that room serves ADRs 0159 to 0162 together. The AI helper's line is at most +300 characters (108,495 of 110,400).
- **As found:** B1401 made `app.asar` room without a raise (35,570,627 bytes, 1,129,533 under the stop line). The spike's numbers move two shares: B1409's `app.asar` share to 5 KB, and the NeoForge runtime jars, about 4.0 MB each, against the installer's line (D6's "as found"). CI: each NeoForge leg estimated at 25 to 35 minutes and bound at 40 (D4), about 50 to 70 more billed minutes a run, the wall time unchanged (Fabric 26.4's leg, 72 minutes, stays the longest).

### D12. What does not change

Projects made today open, play and export byte for byte as they did. The definition format, the Script API, Rules, the Fabric runtime's behaviour, Paper, the vanilla packs, Bedrock and the Java eject are unchanged.

## The spike's questions (NQ1 to NQ12)

The plan starts with a spike on both versions, a scratch NeoForge build and no change to the runtime:

- **NQ1** Which NeoForge builds exist for 26.3, 26.4 and ADR 0158's targets, their channel, Maven coordinates and Gradle plugin version, and how fast NeoForge followed recent Minecraft releases. *As found:* D1.
- **NQ2** Each of the 65 Fabric-touching runtime files: the Fabric call, the NeoForge counterpart, and whether the seam is per loader or per loader and version. *As found:* D2, D3.
- **NQ3** Registration timing: can the runtime's one-pass scan and registration run inside NeoForge's registration events with the registry freeze as on Fabric. *As found:* yes, at the first `RegisterEvent`, not in the constructor (D2).
- **NQ4** Do the seven common Mixins, the client Mixins and `MsmMixinPlugin` apply on NeoForge, and which have a NeoForge event instead. *As found:* all apply; no event replaces one (D3).
- **NQ5** GameTests: can one source set register on both loaders (Minecraft's data-driven test instances on 26.x), and what NeoForge offers for client GameTests. *As found:* yes, through two registrars; no client GameTests (D4).
- **NQ6** A headless NeoForge server and client in CI: install, start time, and the engine-mod job's total time with both loaders. *As found:* D4, D11.
- **NQ7** The content jar: the jar-in-jar form for the runtime and for Rhino (a plain library), what `neoforge.mods.toml` needs, and GeckoLib's NeoForge build on each version. *As found:* D5.
- **NQ8** Does the runtime's `msm/` scan read mod jars' resources the same way on NeoForge, including the dev mode's overlay and `registered.json`. *As found:* yes, through `JarContents` roots as one `Path` a mod (D3, D7).
- **NQ9** What NeoForge can do that Fabric cannot for MSM's kinds, and any kind or part the NeoForge jar must leave out. *As found:* eight things (D8); nothing left out (D5).
- **NQ10** Launchers: Prism's NeoForge component for these versions, MultiMC and PolyMC metadata, and the official launcher's installer route for Play. *As found:* D6.
- **NQ11** Bring in: the changed copy of a NeoForge jar (nested jars, manifest, signatures), `.mrpack` files with `neoforge`, and Modrinth's loader filter. *As found:* D7.
- **NQ12** Does a Fabric content jar with the Fabric runtime run on NeoForge through Sinytra Connector (one sample, one run), to say so or not in the guide. *As found:* not run; Connector has no build for these versions (D9).
- **NQ13** (added as planned, B1399) For 1.21.11: does NeoForge's 1.21.11 game run with Mojang names in production, does the shared code with the 1.21.11 overlay compile against it (errors by package), and how large is the port (brief B1417 or reserve B1424). *As found:* Mojang names in production; NeoForge's 1.21.11 API has 26.3's shapes; one compile difference beyond the Fabric seams (`MenuScreens.register` private, as on 26.3); B1417 estimated at 15 to 25 files, under half of ADR 0158's 92-file overlay, so **kept**.
- **NQ14** (added as planned, B1399) Sizes: each NeoForge runtime jar's bytes against the installer's 150 MB line, and the exporter entry's minified bytes in main. *As found:* about 4.0 MB a jar (estimated; measured once built), about 2 MB left under the installer's line after three, the exporter entry about 1.4 KB (D5, D6).

## Amendment after the spike (B1400)

Folded by B1402 on 2026-12-16; the status stays Proposed until the close (B1419). The verdict was **go**: NeoForge has a build for every MSM target; the shared runtime compiles against NeoForge's game on both 26.x versions with 18 and 16 errors, all at Fabric's injected methods or widened access; the one-pass scan and registration ran at NeoForge's first registration event; five GameTests passed on both versions; every Mixin applied unchanged; a content jar with the runtime nested by jar-in-jar, Rhino nested inside it, started real NeoForge servers on both versions. Each answer is in an "as found" line above (NQ1 and NQ13 under D1; NQ2 and NQ3 under D2 and D3; NQ4 under D3; NQ5 and NQ6 under D4 and D11; NQ7 and NQ9 under D5 and D8; NQ8 under D3 and D7; NQ10 and NQ14 under D6; NQ11 under D7; NQ12 under D9), and in short beside each question. The evidence, commands and numbers are in [`docs/reference/spikes/b1400/README.md`](../reference/spikes/b1400/README.md); no NeoForge, Minecraft or installer file is kept.

What the fold decided, each in [`docs/PLAN-neoforge.md`](../PLAN-neoforge.md) section 2 (D-f to D-k) and its briefs:

- **26.4 on NeoForge's test build** (D1; vetoable default 2 sharpened). A stable build later is a change of facts, not a new brief.
- **B1417 kept** (NQ13).
- **Registration** as a seam (the first `RegisterEvent` on NeoForge, at once on Fabric); **all Mixins shared**, no event in their place (D2, D3).
- **Tests:** one MSM test annotation and two registrars; SNBT test structures converted to `.nbt` by the NeoForge build; a headless client start on NeoForge in place of client GameTests, reserve B1424 for a scripted quick-play check; NeoForge legs of at most 40 minutes beside the Fabric legs, parity on every run (D4).
- **The jar:** `lowcodefml` with `META-INF/jarjar/` metadata; nothing left out; the exporter shares the Fabric jar's assembly (D5).
- **Launchers** by uid with refusals in words, the official launcher through the pinned installer (D6).
- **The installer's room** (D6): no brief of its own; estimated by the server brief, the third NeoForge jar added only with 2 MB left.

## Risks

- **NeoForge has no stable build for MSM's versions** when the plan starts. Mitigation: pin a beta with the version picker saying so (vetoable default 2), or carry NeoForge on the versions that have one. **As found:** 26.4 has only test builds; it is pinned on one (D1). Breaking changes may come before NeoForge's stable build; a pin bump reruns the NeoForge build and GameTests on 26.4.
- **NeoForge's 26.4 API differs from its 26.3 one** (as found) for client registration, the HUD and fluids, and has no `FluidType`. Mitigation: per-version NeoForge seams; a fluid part with no route on 26.4 becomes a `neoforgeLeftOut` sentence on 26.4 only and a finding, never a silent gap.
- **A failed NeoForge server never exits** (as found). Mitigation: every tool and CI step that starts one watches for "Failed to start FML" and has a timeout.
- **The installer's room** (as found: about 2 MB after three NeoForge jars). Mitigation: D6's "as found"; ADRs 0160 to 0162's plans start from the room this plan leaves.
- **Launchers lag** (as found: MultiMC on 26.4, PolyMC without 26.4). Mitigation: Play refuses in words and names Prism.
- **The seam move breaks the Fabric runtime.** Mitigation: the move is its own brief with every GameTest and parity count unchanged on both versions before any NeoForge code (D2).
- **CI time doubles.** Mitigation: measured by NQ6; the matrix may run NeoForge's parity on pull requests to `main` only, never by dropping tests. **As found:** it does not double in wall time (the NeoForge legs run beside the Fabric ones, 25 to 35 minutes each against Fabric 26.4's 72); billed minutes grow by about 50 to 70 a run.
- **Two loaders behave differently in small ways** (event order, tick phases). Mitigation: the parity fixtures on both loaders; each difference named in the ADR's findings or fixed.
- **Upkeep:** every Minecraft move now waits on two loaders. Mitigation: `tools/new-target` gains the NeoForge facts with "(verify at implementation)" blanks, and a target may ship without NeoForge for a while, said in the version picker.

## Vetoable defaults

1. A second build of one runtime source, not a forked copy of the runtime (D2).
2. A NeoForge `beta` build may be pinned when no stable build exists, said in the version picker (D1). As found, this is 26.4 today.
3. Fabric stays the default loader for new mods; **Both** and **NeoForge** are a choice (D6).
4. Every required GameTest runs on both loaders; exceptions are named and their number may only fall (D4).
5. The NeoForge jar's files are the Fabric jar's byte for byte; NeoForge's own data forms wait for a later ADR (D5).
6. Brought-in NeoForge modpacks come in; Quilt and Forge modpacks are still refused (D7).
7. No NeoForge Java eject in this plan (D9).

## What the user must provide

Nothing to pay for or host. NeoForge's Maven repository and installer are public; if the cloud environment's network refuses NeoForge's host, the plan's first brief asks for that one host to be allowed. The user's in-game checks on Windows (a NeoForge instance through Prism with a sample mod, a brought-in NeoForge mod played and changed) come at the close.

## Consequences

- `engine-mod/` gains `src/loader/` and the `neoforge/` sibling build; every runtime brief from now on names the loader seams it touches and runs both loaders' GameTests.
- `packages/targets` gains NeoForge facts on each target that has a build; `tools/new-target` and `tools/check-deps` learn them.
- ADR 0151's D10, R2's scope and R-d, ADR 0133's recipe kinds, ADR 0152's routes and DESIGN sections 9, 10 and 26 are amended at the close.
- ROADMAP "Other loaders and servers": NeoForge moves from proposed to planned.
