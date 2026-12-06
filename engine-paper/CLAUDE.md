# engine-paper/ — Paper server runtime

Status: scaffold (B781, 2026-12-06): `mod_version` 1.5.20, equal to the app's; it builds, loads on a Paper server of the pinned build and logs one `[msm_paper]` line at bootstrap and one when enabled. The data pack and commands come with B783, the games extras with B784 (`docs/PLAN-paper.md`). Unreleased; nothing exports it yet.

## Purpose

`msm_paper`: the Paper plugin runtime every exported Paper plugin jar carries (ADR 0134 D2). It registers the mod's data pack and commands at bootstrap and acts on the games' Paper settings. Java package `dev.mcsupermods.paper`.

## Contents

- `build.gradle.kts`, `settings.gradle.kts` — Gradle 9.8.2 (wrapper copied from `engine-mod/`), Kotlin DSL, the plain `java` plugin, toolchain 25; `-Pmc=<mc>` (default `default_mc`) selects the version facts, as `engine-mod` (ADR 0038 D1).
- `gradle.properties` — `default_mc`, `mod_version` (equal to the app's: `app/test/runtime-version.test.ts`), `archives_base_name=msm_paper`, the JUnit BOM (6.1.3, which MockBukkit needs).
- `versions/<mc>.properties` — the one copy Gradle reads of the Paper facts (ADR 0134 D1): `minecraft_version`, `paper_api` (the `paper-api` Maven version, `<mc>.build.<n>-stable`), `paper_api_version` (`api-version`), `paper_build` (the pinned server build), each with its source and date; MockBukkit's line (`mockbukkit_module`, `mockbukkit_version`) and, when MockBukkit lags, `test_paper_api` (the tests' API build). `packages/targets/all/test/paper.test.ts` checks them against `Target.paper` (B782). PaperMC builds released versions only: no file for a snapshot.
- `src/main/java/dev/mcsupermods/paper/` — `MsmPaperBootstrap` (the `PluginBootstrap`: runs before data packs load; the only place packs and commands are registered, B780 P9), `MsmPaperPlugin` (the `JavaPlugin`, not `final`: MockBukkit subclasses it).
- `src/main/resources/paper-plugin.yml` — for the scaffold's own test runs only (`msm_paper_scaffold`); an exported jar carries the one the exporter writes (`@msm/exporters/paper-plugin`, B786).
- `src/test/` — JUnit 5 API with MockBukkit (event logic only; no data packs or functions, B780 P7).
- Built jar: `build/libs/msm_paper-<mod_version>+mc<mc>.jar`, staged by `app/scripts/stage-runtime.mjs` as `app/build/runtime/msm_paper-mc-<mc>.jar` (never a name beginning `msm_runtime`).

## Conventions

- **Paper's published API only** (ADR 0134 D3): `compileOnly` on `io.papermc.paper:paper-api`, never shaded. The task `checkPaperApiOnly` (before `compileJava`, in `check`) fails the build with a plain message on any line naming `net.minecraft.`, `org.bukkit.craftbukkit.`, `ca.spottedleaf.` or a `com.mojang.` package other than Brigadier. No paperweight, no remapping, nothing of Paper or Mojang in the jar or the repository.
- Repositories: PaperMC's (`https://repo.papermc.io/repository/maven-public/`) first, then Maven Central.
- `includeEmptyDirs = false` on resources and the jar: an empty `data/<ns>/` folder makes the game warn at every reload.
- Packs and every command a function names are registered in the bootstrapper's lifecycle handlers only, never from `onEnable` (B780 P9). A command run from inside another runs after it finishes.
- Every log line begins `[msm_paper]`. Paper and servers built on it; not Spigot, not Folia (D8).
- Version facts only in `versions/` (and `packages/targets`); shared code names no class of one version only.
- Every session: append an entry to `docs/DEVLOG.md` (`## YYYY-MM-DD — <agent> — <topic>`, then What / Decisions / Next).

## Do / Don't

- Do keep the runtime free of any app dependency; it must work with hand-written `msm/` files in a plugin jar.
- Don't add Kotlin, Rhino (before B793) or anything shaded without the licence notice of D9.
- Don't run `./gradlew --stop` (it stops every daemon of that Gradle version, other builds' too).

## Commands

- `JAVA_HOME=<jdk 25> ./gradlew build` (default version: the API-only check, JUnit, the jar); `./gradlew build -Pmc=<mc>` for another version.
- `./gradlew test` (JUnit only); `./gradlew checkPaperApiOnly`.
- CI: `.github/workflows/engine-paper.yml` (its own workflow with path filters; `ci.yml` stays untouched), also by `workflow_dispatch` before a release with Paper changes. The headless server runs are `tools/run-paper-server` (B787).
- A manual load check: drop the jar into `plugins/` of a Paper server of the pinned build (fetched through PaperMC's Fill service, checksum checked, EULA accepted only in a scratch folder) and look for both `[msm_paper]` lines.

## Read next

- [ADR 0134](../docs/adr/0134-paper-server-plugins.md), `docs/PLAN-paper.md` (sections 3 and 10), `docs/reference/spikes/b780/README.md` ("Facts for later briefs")
- [10. Engine Mod (Runtime)](../docs/DESIGN.md#10-engine-mod-runtime) for the Fabric runtime this one follows
