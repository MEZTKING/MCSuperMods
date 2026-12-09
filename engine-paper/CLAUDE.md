# engine-paper/ — Paper server runtime

Status: runtime 2 (B784, 2026-12-06; runtime 1 B783, scaffold B781): `mod_version` 1.5.20, equal to the app's. At bootstrap it reads the jar's `msm/paper/index.json`, registers the pack folder it names and every command of the index (the signal command among them), and logs a load report; at enable it reads each game's Paper settings file the index names and starts its extras (`games/`). Unreleased; the exporter is B786.

## Purpose

`msm_paper`: the Paper plugin runtime every exported Paper plugin jar carries (ADR 0134 D2). It registers the mod's data pack and commands at bootstrap and acts on the games' Paper settings. Java package `dev.mcsupermods.paper`.

## Contents

- `build.gradle.kts`, `settings.gradle.kts` — Gradle 9.8.2 (wrapper copied from `engine-mod/`), Kotlin DSL, the plain `java` plugin, toolchain 25; `-Pmc=<mc>` (default `default_mc`) selects the version facts, as `engine-mod` (ADR 0038 D1).
- `gradle.properties` — `default_mc`, `mod_version` (equal to the app's: `app/test/runtime-version.test.ts`), `archives_base_name=msm_paper`, the JUnit BOM (6.1.3, which MockBukkit needs).
- `versions/<mc>.properties` — the one copy Gradle reads of the Paper facts (ADR 0134 D1): `minecraft_version`, `paper_api` (the `paper-api` Maven version, `<mc>.build.<n>-stable`), `paper_api_version` (`api-version`), `paper_build` (the pinned server build), each with its source and date; MockBukkit's line (`mockbukkit_module`, `mockbukkit_version`) and, when MockBukkit lags, `test_paper_api` (the tests' API build). `packages/targets/all/test/paper.test.ts` checks them against `Target.paper` (B782). PaperMC builds released versions only: no file for a snapshot.
- `src/main/java/dev/mcsupermods/paper/` — `MsmPaperBootstrap` (the `PluginBootstrap`: runs before data packs load; the only place packs and commands are registered, B780 P9), `MsmPaperPlugin` (the `JavaPlugin`, not `final`: MockBukkit subclasses it; declares the permission nodes, writes the load report). Exported jars name both classes in `paper-plugin.yml`.
  - `content/` — `PaperIndex` (the index, format 1, documented in its Javadoc), `IndexReader` (closed keys, errors in words; the Fabric `CommandParser`'s command rules), `ArgumentKind` (the 44 types, 11 plain).
  - `commands/` — `CommandRegistrar` (one tree per literal, clashes refused as on Fabric), `CommandTree` (generic Brigadier builder), `PaperArgumentTypes`, `ArgumentValues` (macro values as the Fabric runtime's), `PlainToken` and `PlainValues` (the 11 plain types, checked by the server at run time), `FunctionLine` (`execute in .. positioned .. rotated .. [as ..] run function <id> {..}`), `CommandRunner` (runs it with a quiet sender whose red failures are logged; logs signals), `Permissions` (level above 0 = node `<mod id>.command.<label>`, operators' by default).
  - `games/` — the games extras (ADR 0134 D5, B784). `Games` (reads `msm/<ns>/paper/<path>.json` for each game the index names, starts its extras, one task each tick: the round's state and each extra's tick; logs `[msm_paper] <mod>: <name> (<game>) on Paper: <settings>`), `GameFile` (the settings file, format 1, documented in `packages/plugins/games/src/lowering/game/paper.ts`; a bad file or section is refused in words), `RoundWatch` (the round's state from the data pack's scoreboard), `GameContext`, `GameCommands` (functions run as a player with a quiet sender, failures logged), `Extra`. The extras: `RealTimeBan` (`Player.ban` with an end time when the kept-out tag appears, the end kept in the player's persistent data; the game's `back` function run as them when they come back), `BlockProtection` (break, place, buckets and explosions by the file's boxes, only in the game's world, only for survival and adventure players; blocks placed this round may be broken; a team never breaks its own bed; a plot is its builder's; logs the checks' cost at disable), `NoDeathScreen` (the death event cancelled for a player in the round: drops, the death message, `KillCredit` for the scores and kill advancements a death moves, the respawn on the next tick), `ChestMenus` (shops: a hit read from the interaction at the start of the tick, as Paper fires no attack event for an interaction, then the data pack's dialog closed and the chest opened on the next tick; the kit choice: the trigger becoming enabled; clicks set the trigger and run the game's `shop/buy` or `kit_choice/chose`), `FreshWorld` (a copy of the game world's loaded chunks when a round's countdown starts, put back block by block when it is over, entities new since the copy without tags removed), `Snbt` (an item as a command argument). Every extra calls the game's own functions and scores: the round engine stays the data pack's.
  - `bootstrap/` — `ServerCheck` (Folia, not Paper, or below `minBuild`: one line, nothing registered), `LoadState`, `MsmLog`.
- No `src/main/resources`: the runtime jar has no `paper-plugin.yml`; the exporter writes it (`@msm/exporters/paper-plugin`, B786).
- `src/test/` — JUnit 5 with MockBukkit (event logic only; no data packs, functions or Paper's argument types, B780 P7). `games/` reads the games lowering's golden `packages/plugins/games/test/fixtures/paper/arena.json` by its path, so both sides read one format. MockBukkit's `addSimpleWorld` gives every world the key `minecraft:overworld`; a second world needs `new WorldMock(new WorldCreator(key))`. `resources/index-sample.json` is the index fixture shared with B786 (copied to `packages/exporters/test/fixtures/paper/`); `resources/paper-plugin.yml` is MockBukkit's.
- Built jar: `build/libs/msm_paper-<mod_version>+mc<mc>.jar`, staged by `app/scripts/stage-runtime.mjs` as `app/build/runtime/msm_paper-mc-<mc>.jar` (never a name beginning `msm_runtime`).

## Conventions

- **Paper's published API only** (ADR 0134 D3): `compileOnly` on `io.papermc.paper:paper-api`, never shaded. The task `checkPaperApiOnly` (before `compileJava`, in `check`) fails the build with a plain message on any line naming `net.minecraft.`, `org.bukkit.craftbukkit.`, `ca.spottedleaf.` or a `com.mojang.` package other than Brigadier. No paperweight, no remapping, nothing of Paper or Mojang in the jar or the repository.
- Repositories: PaperMC's (`https://repo.papermc.io/repository/maven-public/`) first, then Maven Central.
- `includeEmptyDirs = false` on resources and the jar: an empty `data/<ns>/` folder makes the game warn at every reload.
- Packs and every command a function names are registered in the bootstrapper's lifecycle handlers only, never from `onEnable` (B780 P9). A command run from inside another runs after it finishes.
- Every log line begins `[msm_paper]`. Load report: `[msm_paper] <mod>: pack on, <n> commands, <n> signals` (again with ` (after a reload)`). Signal: `[msm_paper] <mod> signal #<n> msm_signal_<ns> <word> (sender=<name> executor=<name|none>)`, which `tools/run-paper-server` counts. Paper and servers built on it; not Spigot, not Folia (D8).
- Version facts only in `versions/` (and `packages/targets`); shared code names no class of one version only.
- Every session: append an entry to `docs/DEVLOG.md` (`## YYYY-MM-DD — <agent> — <topic>`, then What / Decisions / Next).

## Do / Don't

- Do keep the runtime free of any app dependency; it must work with hand-written `msm/` files in a plugin jar.
- Don't add Kotlin or anything shaded without the licence notice of D9. Rhino (`rhino_version` in `gradle.properties`) is a compile-only dependency staged beside the runtime jar with its MPL-2.0 licence (B1100, ADR 0144 A7); never shade it into `msm_paper`.
- Don't run `./gradlew --stop` (it stops every daemon of that Gradle version, other builds' too).

## Commands

- `JAVA_HOME=<jdk 25> ./gradlew build` (default version: the API-only check, JUnit, the jar); `./gradlew build -Pmc=<mc>` for another version.
- `./gradlew test` (JUnit only); `./gradlew checkPaperApiOnly`.
- CI: `.github/workflows/engine-paper.yml` (its own workflow with path filters; `ci.yml` stays untouched), also by `workflow_dispatch` before a release with Paper changes. The headless server runs are `tools/run-paper-server` (B787).
- A manual check: a jar put together from the built classes, a pack folder, `msm/paper/index.json` and a `paper-plugin.yml` (no directory entries), in `plugins/` of a Paper server of the pinned build (fetched through PaperMC's Fill service, checksum checked, EULA accepted only in a scratch folder); look for the load report and no `ERROR`.

## Read next

- [ADR 0134](../docs/adr/0134-paper-server-plugins.md), its "Rules the briefs kept" and findings (the plan `PLAN-paper.md` was deleted at B792), `docs/reference/spikes/b780/README.md` ("Facts for later briefs")
- [10. Engine Mod (Runtime)](../docs/DESIGN.md#10-engine-mod-runtime) for the Fabric runtime this one follows
