# NeoForge: plan and briefs

Orchestrator, 2026-12-16, at commit `8d172b99` (the 1.5.39 release commit; no plan open). The user's word of 2026-12-15, "do all of them", answered a list of five things to make next; this plan carries the second: NeoForge mods. Design: [ADR 0159](adr/0159-neoforge.md) (Proposed; the choices this plan settles are marked "as planned" there): NeoForge as a third host of a target beside Fabric and Paper, one runtime source built for two loaders behind loader seams, the NeoForge content jar with the Fabric jar's files byte for byte, the loader choice in the app, and brought-in NeoForge mods treated like Fabric ones.

ADRs 0160 to 0162 (Bedrock projects, the plugin and template catalogue, working together) follow this plan in order, each with its own plan. If one of them opens while this plan runs, the orchestrator records the handovers of shared files in both plans' section 7.

Brief ids: **B1399** (this plan) to **B1419**; reserves **B1420 to B1424**. B1386 to B1392 and B1397 are ADR 0158's reserves and stay on the user's word.

## 1. Goal, and what was checked

**Goal.** A user chooses **Fabric**, **NeoForge** or **Both** for a mod, exports one jar a loader with the same content, plays and tests it on a NeoForge instance as on Fabric, plays it with friends on a local NeoForge server and publishes it to Modrinth as a NeoForge version; a brought-in NeoForge mod plays, shows what it registered and gets a changed copy as a Fabric mod does; a NeoForge `.mrpack` comes in. The runtime is one source built for both loaders, and every required GameTest and parity fixture runs on both. Nothing a Fabric user does today changes (ADR 0159 D12).

What this batch brings:

| Source | What | Carried by |
|---|---|---|
| ADR 0159 NQ1 to NQ12, and NQ13 and NQ14 added by this plan | The spike on 26.3 and 26.4 (and NQ1 and NQ13 on 1.21.11): NeoForge builds, the seams, registration, Mixins, GameTests, CI time, the jar, the scan, NeoForge's extras, launchers, Bring in, Sinytra Connector, sizes | B1400, folded by B1402 |
| ADR 0158 F3, HANDOFF item 0 | Room in `app.asar` before any brief adds to main: trim first, raise only with numbers | B1401 |
| ADR 0159 D1, D5 | Plugin API 1.55.0 (`NeoForgeFacts`, `TargetFacts.neoforge?`, `ElementKind.neoforgeLeftOut?`); the `neoforge` facts of `mc-26.3` and `mc-26.4`; `tools/new-target`'s NeoForge blanks | B1403 |
| ADR 0159 D2, D3 | The Fabric calls moved behind loader seams in `engine-mod/src/loader/fabric/`, with no change of behaviour; `check-deps`' Java import rule | B1404, B1405 |
| ADR 0159 D2, D3, D4 | The NeoForge build (`engine-mod/neoforge/`) and its seams; the GameTests on NeoForge; CI by version and loader | B1408, B1410 |
| ADR 0159 D5 | `@msm/exporters/neoforge-content-jar` | B1409 |
| ADR 0159 D4, D6 | `tools/run-neoforge-server`; the NeoForge runtime jars in the installer and `runtime-jar.ts` | B1411 |
| ADR 0159 D4 | Parity on NeoForge for every sample fixture | B1413 |
| ADR 0159 D6 | **Which mod loader is it for?**; **Export as a mod…**; Play, Test in Minecraft, Reload, Measure in Minecraft and Play with friends on NeoForge; modpacks; Publish's NeoForge route | B1406, B1407, B1412, B1414, B1415 |
| ADR 0159 D7 | Brought-in NeoForge mods: Play with it, what it registered, the changed copy, NeoForge `.mrpack` files, Add to my open mod | B1416 |
| ADR 0159 D1 (older targets) | NeoForge on 1.21.11, ADR 0158's older target, if the spike finds a build and the fold bounds the port | B1417 |
| ADR 0159 D8, D10 | NeoForge's extras listed; the guide page `neoforge.md`, search words, changelog, the AI helper's line | B1400, B1418 |

**Not in scope** (each needs the user's word or another ADR): the Java project on NeoForge (reserve B1420, ADR 0159 D9); lowering to NeoForge's own data forms (reserve B1421, D5 and D8); Quilt beyond its ROADMAP check (reserve B1422); NeoForge on 1.21.1 (reserve B1423, after ADR 0158's B1386); Fabric-on-NeoForge layers and hybrid servers (D9); legacy Forge.

What was checked at `8d172b99` on 2026-12-16 (read in the repository; no network):

- **C1 Targets and plugin API.** Plugin API 1.54.0 (`packages/plugin-api/package.json`), taken by ADR 0158's B1373, so this plan's minor is **1.55.0**. `packages/plugin-api/src/target.ts`: `FabricFacts` (line 3408), `PaperFacts` (line 3445, `@experimental`, the model for `NeoForgeFacts`), `TargetFacts.fabric?` (3975), `paper?` (3984), `geckolib?` (3991). `ElementKind.bedrockLeftOut?` is in `packages/plugin-api/src/contributions.ts` (line 162), the model for `neoforgeLeftOut?`. Three built-in targets: `mc-26.4` (default), `mc-26.3`, `mc-1.21.11` (`support: 'older'`, loaded lazily through `loadTarget`, ADR 0158 A2).
- **C2 The runtime, counted again.** `engine-mod/src/main` 401 Java files, **46** naming `net.fabricmc`; the version overlays `src/mc/26.3` 91 (21), `src/mc/26.4` 91 (19), `src/mc/1.21.11` 92 (25); `src/gametest` 100 (94); `src/test` 52 (0); `parity/` 82 (47). About 32 Fabric modules are imported; the most used: lifecycle events (22 imports), entity events (16), the loader API (15), client rendering (14), attachments (14), networking (13), biome modifications (13), client GameTests (12), the object builder (11). One common Mixin config (`msm_runtime.mixins.json`: seven Mixins behind `MsmMixinPlugin`, `compatibilityLevel` from `java_release`) and a client config. `settings.gradle.kts` applies Loom's plugin by `loom_plugin` (the remapping Loom for 1.21.11); `build.gradle.kts` (364 lines) joins `src/mc/<mc>/{java,gametest,test}` to the source sets, reads `gametest-left-out.properties` and generates `LeftOut.java`; `parity/build.gradle.kts` 766 lines. `versions/26.3.properties`, `26.4.properties`, `1.21.11.properties` carry `java_release`, `loom_plugin`, `geckolib_*` and `minecraft_dependency`, and no NeoForge key.
- **C3 Tests.** 974 required GameTests on 26.3 and 26.4, 783 on 1.21.11 (191 left out by name); 17 client GameTests on each; CI's `engine-mod` job a matrix `mc: ["26.3", "26.4", "1.21.11"]` (`.github/workflows/ci.yml` line 117), with `tools/run-fabric-server` for the content jars, the parity build (`./gradlew -p parity build`, line 775) and the vanilla checks.
- **C4 The jar and the app.** `packages/exporters/src/fabric-content-jar/` (`index.ts`, `sign-boards.ts`); `packages/exporters/package.json` exports `./paper-plugin` and `./bedrock-addon` as lazy entries (the model for `./neoforge-content-jar`). `app/src/main/platform/runtime-jar.ts`: `RUNTIME_JAR_NAME = /^msm_runtime-.+\+mc([0-9][0-9A-Za-z.]*)\.jar$/` (line 44), which a `…+mc<mc>-neoforge.jar` does not match; staging by `app/scripts/stage-runtime.mjs`; `app/electron-builder.yml` `extraResources` from `build/runtime`. The Fabric export dialog is `app/src/renderer/src/components/ExportFabricJarDialog.tsx`.
- **C5 Instances and Modrinth.** `packages/interop/src/instances/recipe.ts`: `RecipeLoaderKind` already names `neoforge` (line 39); `RecipeTargetFacts = Pick<TargetFacts, 'mcVersion' | 'channel' | 'java' | 'fabric'>` (line 163). `instances/mmc-writer.ts` line 56: `neoforge: { uid: 'net.neoforged', name: 'NeoForge', supported: false }`. `packs/mrpack.ts`: NeoForge named and refused (lines 188, 537, 584). `packs/mod-meta.ts` `readModsToml` reads `META-INF/neoforge.mods.toml` (line 425). `modrinth/publish.ts` line 24: `PublishRoute = 'fabric-mod' | 'data-pack' | 'resource-pack' | 'paper-plugin'`. `launchers/mmc.ts` and `curseforge.ts` already recognise NeoForge instances.
- **C6 Bring in.** `app/src/renderer/src/bring-in/loaders.ts` line 32: "This is a ${name} mod: MSM shows and changes its files; Play runs Fabric mods only, so test your changes in a ${name} game."; `app/src/main/bring-in/jobs.ts` line 191 reads NeoForge metadata; the changed copy is `app/src/main/bring-in/changed-jar.ts` with `app/src/renderer/src/bring-in/changed-jar-plan.ts`; what a mod registered is `engine-mod/src/main/java/dev/mcsupermods/runtime/dev/DevRegistered.java`, read by `app/src/main/bring-in/registered.ts`.
- **C7 `app.asar`.** `app/electron.vite.config.ts` minifies only the lazy main chunks named in `MINIFIED_CHUNK_PREFIXES` (line 109); the rest of main stays unminified "for readable stack traces" (the comment before line 109), among them large lazy chunks such as `java-project-*`, `mcfunction-*` and `world-files-*` (named from the chunk names, measured by B1401).
- **R Room** (ADR 0158 "Budgets as measured", to be measured again by each brief on its base): first paint 5,704,266 (stop line 5,767,168: **62,902** bytes); renderer 23,636,505 (stop line 23,907,532: **271,027**); `app.asar` 36,624,764 (stop line 36,700,160: **75,396**); the AI prompt 108,495 characters (budget 110,400: **1,905**); e2e 97 spec files.

## 2. Exit criteria, decisions and questions

**The plan's exit criteria** (the close B1419 checks each against the briefs' reports):

- **E1** `mc-26.3` and `mc-26.4` carry `neoforge` facts, each value verified with date and source in the target's `CHANGES.md`; plugin API 1.55.0 with every new member `@experimental`; `node tools/check-deps/index.ts` compares the facts with `engine-mod/versions/<mc>.properties` and fails a loader import outside `src/loader/<loader>/`.
- **E2** After the seam move, `engine-mod`'s shared code names neither loader, and every count is unchanged: 974, 974 and 783 required GameTests on 26.3, 26.4 and 1.21.11; 17 client GameTests on each; the JUnit suite's count; every parity fixture's count on both 26.x versions.
- **E3** `./gradlew -p neoforge build -Pmc=26.3` and `-Pmc=26.4` pass the required GameTests on NeoForge: 974 less a named list whose length a test pins (the goal is zero); the client route NQ5 found, or a headless client start; CI's NeoForge legs green; a GameTest's time and the script host's tick cost within 10 per cent of Fabric's on the same machine (ADR 0159 D11).
- **E4** The NeoForge content jar's `msm/`, `data/` and `assets/` equal the Fabric jar's byte for byte for every sample fixture (a test); the sample mod's NeoForge jar starts on a NeoForge server on both versions through `tools/run-neoforge-server`; the installer carries one NeoForge runtime jar a version with NeoForge facts.
- **E5** Every sample fixture's parity count on NeoForge equals its Fabric count, or each difference is named with its cause.
- **E6** In the app: **Which mod loader is it for?** in New project and Pack settings; **Export as a mod…** with one row a loader; Play, Test in Minecraft, Reload and Measure in Minecraft on a NeoForge instance (Prism's `net.neoforged`, and MultiMC and PolyMC where NQ10 found their metadata); a local NeoForge server in Play with friends; NeoForge modpacks; Publish's **NeoForge mod** route; e2e `neoforge-path` green three runs in a row.
- **E7** A brought-in NeoForge mod plays in a NeoForge instance, shows what it registered, gets a changed copy, and a NeoForge `.mrpack` comes in; e2e `bring-in-neoforge-path` green three runs in a row.
- **E8** ADR 0159 D12: every existing project exports byte for byte (the exporters' goldens, the `examples/` mirror and the Fabric content jar goldens unchanged); a project with no `msm.loaders` setting is Fabric's.
- **E9** Budgets (section 3) within their shares; no stop line crossed; any raise made by B1401 with its numbers in ADR 0126.
- **E10** The guide page `neoforge.md` and the lines in the five pages D10 names; at least six golden queries found first and the suite's first rates not lower; the changelog; the AI helper's line within +300 characters.
- **E11** The spike's list of what NeoForge can do that Fabric cannot (NQ9), for the coverage audit's new **NeoForge** column at the close.
- **E12** NeoForge on 1.21.11 per B1417 (783 less a named list), or B1417 moved to a reserve by the fold with its reason.

**Decisions** (ADR 0159 D1 to D12; none blocks wave N0):

- **D-a** The spike runs first and alone among the NeoForge briefs; the `app.asar` brief runs beside it. The fold (B1402) amends ADR 0159 ("Amendment after the spike (B1400)") and rewrites the briefs the answers move before wave N1.
- **D-b** The runtime is one chain in one Gradle slot (B1404, B1405, B1408, B1410, then B1417), as ADR 0158's port was; the second slot carries the spike, the server tool, parity and Bring in's server check. The app and exporter side runs beside the chain from wave N2 and shares no file with it.
- **D-c** The seam move proves itself before any NeoForge class: B1408 starts only when B1404 and B1405 have merged with every count of E2 unchanged.
- **D-d** No new dependency in the repository: the spike's and every brief's NeoForge, installer and Gradle plugin downloads go to the scratchpad or Gradle's cache, never into the repository; the NeoForge Maven host, if the network refuses it, is asked for once by the main session through the environment tools.
- **D-e** A mod made for one loader keeps today's jar name; only **Both** names the jars `<mod>-<version>+<loader>.jar` (ADR 0159 D6 as planned; D12's "byte for byte" holds for the file name too).

**Questions for the user** (ADR 0159's vetoable defaults and D-e, built on "yes"; asked with the checks at the close):

1. One runtime source built for two loaders, not a copy of the runtime. Right?
2. A NeoForge test (`beta`) build may be used where no stable build exists, and the version picker says so. Right?
3. Fabric stays where new mods start; **NeoForge** and **Both** are a choice. Right?
4. Every required GameTest runs on both loaders; any that cannot are named and their number may only fall. Right?
5. The NeoForge jar's files are the Fabric jar's byte for byte; NeoForge's own data forms wait for a later ADR. Right?
6. NeoForge modpacks come in; Quilt and Forge modpacks are still refused. Right?
7. No NeoForge Java project in this plan. Right?
8. A mod for one loader keeps today's jar name; **Both** adds `+fabric` and `+neoforge`. Right?

## 3. Rules for every brief below

These add to `docs/HANDOFF.md` "Rules" and "Rules for every brief", which all apply (worktrees in the scratchpad, commits as the user with no credit or trailer lines and ` [skip ci]`, never `git config`, never `git stash`, never push, owner files complete, no loosened tests, `df -h` before building, the clean room).

- **Read first:** root `CLAUDE.md`; this plan's sections 1 to 4 and your brief; [ADR 0159](adr/0159-neoforge.md) in full (with its amendment after B1402); the ADRs your brief names; the scoped `CLAUDE.md` of the area (`engine-mod/CLAUDE.md` for every runtime brief, `packages/targets/CLAUDE.md` for every facts brief, `app/CLAUDE.md` for every app brief, `packages/interop/CLAUDE.md`, `packages/exporters/CLAUDE.md`); the last DEVLOG entry; section 7.
- **Who runs what:** every brief runs on the implementation workers' model chosen by the main session (no model is named in the repository's files), at the effort its heading names; a stuck brief is rerun at high effort.
- **Files only the orchestrator edits:** root `CLAUDE.md`, `docs/HANDOFF.md`, `docs/ROADMAP.md`, `docs/DESIGN.md`, the audits (`docs/COVERAGE-AUDIT.md`, `LIVE-VIEW-AUDIT.md`, `ONE-MODE-AUDIT.md`), `docs/adr/`, the scoped `CLAUDE.md` files and this plan. Lines for them go in the report's "Notes for the plan".
- **Version facts** live only in `packages/targets` and `engine-mod/versions/` (`node tools/check-deps/index.ts`). A NeoForge, ModDevGradle (or the build tool the spike names), installer or GeckoLib version is verified with date and source in the target's `CHANGES.md` or written "(verify at implementation)"; no brief writes a NeoForge version from memory. Invented test versions: 90 and above (`99.0`), and `1.90.1` for an older one; an invented NeoForge build is `99.0.1-beta`.
- **Loader seams:** the shared runtime code (`engine-mod/src/main/java`, `src/mc/<mc>/java`, `src/gametest/java`, `src/mc/<mc>/gametest`, `src/test/java`) names neither `net.fabricmc` nor `net.neoforged` from B1404 and B1405 on; a loader call goes in `src/loader/<loader>/` as one class per seam per loader with the same name (ADR 0159 D2), and a seam that differs by loader and version in `src/loader/<loader>/mc/<mc>/` (each named in the report). Mojang names only, on both loaders.
- **Fabric byte for byte:** every brief that touches the runtime, an exporter, a target or the app's export or Play path shows that the Fabric runtime's GameTests (974, 974, 783; 17 client each), the exporters' goldens, the Fabric content jar goldens and the `examples/` mirror are unchanged (a moved golden only with the report naming why).
- **Nothing of Mojang's or NeoForge's in the repository:** no Minecraft, NeoForge or installer jar, class or data file is committed or bundled; `javap` signatures only, never a method body (the clean room). The installer runs in the scratchpad or CI only.
- **Live view (ADR 0119 D1):** no brief adds a kind; the export dialog's loader rows show what each jar gets (D10).
- **Findable (ADR 0124 D15):** every new sentence a user sees goes into the report for B1418's search words; B1407 and B1416 add one golden query each for their doors.
- **Plain words:** British English; the plan's words are **Which mod loader is it for?**, **Fabric**, **NeoForge**, **Both**, **Export as a mod…**, **Play on NeoForge**, **Play on Fabric**, "NeoForge has no build for Minecraft <version> yet" and "NeoForge's test build"; every new user-facing sentence listed in the report.
- **Plugin API:** only B1403 edits `packages/plugin-api/src/` (1.55.0, every new member `@experimental`, its changelog and API report).
- **Budgets** (stop lines: first paint 5,767,168; renderer 23,907,532; `app.asar` 36,700,160 unless B1401 raises it with numbers; AI prompt 110,400). Each brief that touches the app measures before and after on its own base from an empty `app/out` (`pnpm --filter @msm/app build`, then `node tools/check-size/index.ts`; `dist:dir` for `app.asar`) and stops before crossing a stop line or its share:
  - **First paint:** at most **+1,500 bytes** for the plan (ADR 0159 D11): B1407 1,200, B1412 300; every other brief 0. Everything else new is lazy (ADR 0126 D4).
  - **Renderer (lazy only):** at most **+40 KB**: B1407 10 KB, B1412 8 KB, B1414 6 KB, B1415 6 KB, B1416 8 KB, B1418 2 KB.
  - **`app.asar`:** at most **+40 KB** for the plan's code: B1406 8 KB, B1409 15 KB (the exporter's lazy chunk), B1411 2 KB, B1414 8 KB, B1416 5 KB, B1418 2 KB. B1401's room is not lent: it is for ADRs 0159 to 0162 together.
  - **The NeoForge runtime jars** are `extraResources`, counted against the installer's 150 MB line in `release.yml` (each jar's bytes measured by B1400 and B1411).
  - **The AI prompt:** B1418 at most +300 characters, by rewording where it can; every other brief 0.
  - **CI time:** the engine-mod job's NeoForge legs are measured by B1400 (NQ6) and their bound written by the fold; GameTests are never cut to fit.
- **Gradle and servers:** at most two Gradle or server briefs at once (HANDOFF). This plan's: **B1400** (scratch NeoForge builds and servers), **B1404**, **B1405**, **B1408**, **B1410** (the runtime chain, Gradle), **B1411** (servers), **B1413** (Gradle and servers), **B1416** (one server check), **B1417** (Gradle and servers). A client GameTest run is one at a time per container.
- **Java:** the toolchain stays JDK 25; a 1.21.11 game or server runs on Java 21 (ADR 0158 D8). The shared code stays at the Java 21 level.
- **Tests:** one case an `it`; no golden rewritten without the report naming why it moved; no limit raised and no wait lengthened to make a test pass. A test of a NeoForge fact runs on the targets that have it (`targetsWith`, ADR 0158's rule), never by a target id, with a test of what a target without it does.

## 4. Waves and the owner of each shared file

At most five briefs at once (memory is shared), at most two of them Gradle or server briefs. A brief starts when its "After" is met and a slot is free, in the order listed.

| Wave | Briefs (effort; kind) | After | Notes |
|---|---|---|---|
| N0 | **B1400** the spike (high; Gradle and server) · **B1401** room in `app.asar` (medium) | at once | One Gradle brief. B1401 may merge before the spike. |
| N0b | **B1402** the spike folded into ADR 0159 and this plan (orchestrator) | B1400 | The briefs below are rewritten where the answers move them. |
| N1 | **B1403** plugin API 1.55.0 and the targets' NeoForge facts (medium) · **B1404** the seam move, part 1: the main source set, `check-deps`' Java import rule (high; Gradle) | B1402; B1403 also after B1401 | One Gradle brief. |
| N2 | **B1405** the seam move, part 2: the GameTests behind one registration seam (high; Gradle) · **B1406** `@msm/interop`: NeoForge instances, `.mrpack` files, Modrinth's loader and route (medium) · **B1407** the loader choice in the app (medium) | B1405 after B1404; B1406 and B1407 after B1403 | One Gradle brief. |
| N3 | **B1408** the NeoForge build and its main seams (high; Gradle) · **B1409** the NeoForge content jar exporter (high) | B1408 after B1404, B1405 (D-c) and B1403; B1409 after B1403 | One Gradle brief. |
| N4 | **B1410** the GameTests on NeoForge and CI by version and loader (high; Gradle) · **B1411** `tools/run-neoforge-server`, the runtime jars in the installer (high; server) · **B1412** **Export as a mod…** (medium) | B1410 after B1408; B1411 after B1408 and B1409; B1412 after B1407, B1409 and B1411 | Two Gradle or server briefs. |
| N5 | **B1413** parity on NeoForge (high; Gradle and server) · **B1414** Play, Test in Minecraft, Reload, Measure in Minecraft and Play with friends on NeoForge (high) · **B1415** modpacks and Publish to Modrinth on NeoForge (medium) | B1413 after B1410 and B1411; B1414 after B1406, B1411 and B1412; B1415 after B1406 and B1412 | One Gradle brief. |
| N6 | **B1416** brought-in NeoForge mods (high; one server check) · **B1417** NeoForge on 1.21.11 (high; Gradle and server; only if the fold keeps it) | B1416 after B1414 and B1415; B1417 after B1413 | Two Gradle or server briefs. |
| G | **B1418** guide, changelog, search words and the AI helper's line (medium) | N5 and N6 merged | |
| C | **B1419** close (orchestrator) | G merged | |

**Shared files and their owners, wave by wave.** A file not listed here is owned by the one brief whose row names it. A brief that finds one of these held by another running brief stops before editing it and reports.

| Shared file | N0 | N1 | N2 | N3 | N4 | N5 | N6 | G |
|---|---|---|---|---|---|---|---|---|
| `app/electron.vite.config.ts` | B1401 (main's chunk options and `MINIFIED_CHUNK_PREFIXES`) | | | | B1412 (the exporter's chunk prefix only; named) | | | |
| `tools/check-size/` (index, README, test) | B1401 (only with a raise; named) | | | | | | | |
| `packages/plugin-api/src/` (`target.ts`, `contributions.ts`), `package.json`, `CHANGELOG.md` | | B1403 | | | | | | |
| `packages/targets/mc-26.3/`, `mc-26.4/` (`src/target.ts`' `neoforge`, `CHANGES.md`, `VERIFY.md`) | | B1403 | | B1408 (a fact read again by the build; named) | | | | |
| `packages/targets/mc-1.21.11/` | | | | | | | B1417 | |
| `tools/new-target/` | | B1403 | | | | | | |
| `tools/check-deps/` | | B1404 (the Java import rule) | | B1408 (check 6 with the NeoForge facts) | | B1413 (the rule over `parity/`) | B1417 (1.21.11's facts) | |
| `engine-mod/build.gradle.kts`, `settings.gradle.kts`, `gradle.properties` | | B1404 | B1405 | B1408 (only a shared switch; named) | B1410 (only a GameTest switch; named) | | | |
| `engine-mod/versions/*.properties` | | | | B1408 | | | B1417 (`1.21.11.properties`) | |
| `engine-mod/src/main/`, `src/mc/<mc>/java` | | B1404 | | B1408 (a call behind a seam only; named) | | | B1417 (named) | |
| `engine-mod/src/gametest/`, `src/mc/<mc>/gametest`, `src/test/` | | | B1405 | | B1410 (named) | | B1417 (named) | |
| `engine-mod/src/loader/fabric/` (new) | | B1404 | B1405 (the GameTest registrar) | | | | | |
| `engine-mod/src/loader/neoforge/` (new), `engine-mod/neoforge/` (new) | | | | B1408 | B1410 | | B1417 | |
| `engine-mod/parity/` | | | | | | B1413 | B1417 (the 1.21.11 NeoForge parity; named) | |
| `.github/workflows/ci.yml` | | | | | B1410 | B1413 | B1417 | |
| `.github/workflows/release.yml`, `app/electron-builder.yml`, `app/scripts/stage-runtime.mjs` | | | | | B1411 | | B1417 (the 1.21.11 NeoForge jar) | |
| `tools/run-neoforge-server/` (new) | | | | | B1411 | B1413 (fixes only; named) | B1417 (Java 21; named) | |
| `app/src/main/platform/runtime-jar.ts` | | | | | B1411 | | | |
| `packages/interop/src/instances/`, `packs/mrpack.ts`, `modrinth/` and their tests | | | B1406 | | | | | |
| `packages/core/src/project/loaders.ts` (new) and its test | | | B1407 | | | | | |
| `app/src/renderer/src/components/wizard/`, `NewProjectDialog.tsx`, `NewModDialog.tsx`, `studios/PackSettings.tsx`, `session/version-words.ts` | | | B1407 | | | | | |
| `packages/exporters/src/neoforge-content-jar/` (new), `packages/exporters/package.json`, `problem-codes.ts`, `packages/plugins/*/src/` (`neoforgeLeftOut` only) | | | | B1409 | | | | |
| `packages/exporters/src/run-export.ts`, `app/src/main/platform/exports.ts`, `ExportFabricJarDialog.tsx` (renamed), `Toolbar.tsx`, `App.tsx` | | | | | B1412 | | | |
| `app/e2e/neoforge-path.spec.ts` (new) | | | | | B1412 | B1414 | | B1418 (words that moved; named) |
| `app/e2e/bring-in-neoforge-path.spec.ts` (new) | | | | | | | B1416 | B1418 (named) |
| `app/src/main/platform/play.ts`, `test-in-minecraft.ts`, `local-server.ts`, `node-platform.ts`, `instances.ts` | | | | | | B1414 | B1416 (`play.ts`' brought-in mods only; named) | |
| `app/src/renderer/src/modpacks/`, `app/src/main/platform/modpacks.ts` | | | | | | B1415 | B1416 (`bring-in-modpack.ts` only; named) | |
| `app/src/renderer/src/publish/`, `app/src/main/platform/publish.ts` | | | | | | B1415 | | |
| `app/src/renderer/src/bring-in/`, `whats-in-mod/`, `app/src/main/bring-in/` | | | | | | | B1416 | |
| `app/test/search/golden-queries.json` | | | B1407 (one query) | | | | B1416 (one query) | B1418 |
| `fixtures/*/README.md` | | | | | | B1413 (NeoForge counts) | | |
| `docs/guide/`, `docs/site/.vitepress/config.ts`, `CHANGELOG.md`, `packages/ai/src/prompt/`, `app/src/renderer/src/commands/built-in-commands.ts` | | | | | | | | B1418 |

**Owner files by brief:**

| Brief | Owner files |
|---|---|
| B1400 | `docs/reference/spikes/b1400/` (README and results, no Mojang or NeoForge data); scratch copies outside the repository |
| B1401 | `app/electron.vite.config.ts` (main's chunk options and `MINIFIED_CHUNK_PREFIXES` only); `tools/check-size/` (only with a raise the fold agreed; named); an app test that pins the minified list, if one exists (named) |
| B1403 | `packages/plugin-api/src/target.ts`, `contributions.ts`, `package.json`, `CHANGELOG.md`, its API report if one is checked in (named); `packages/targets/mc-26.3/` and `mc-26.4/` (`src/target.ts`' `neoforge`, `CHANGES.md`, `VERIFY.md`, tests); `packages/targets/all/test/` (a made-up target with `neoforge`); `tools/new-target/` (the NeoForge blanks, tests, README) |
| B1404 | `engine-mod/src/main/` (calls moved behind seams), `engine-mod/src/mc/26.3/java/`, `26.4/java/`, `1.21.11/java/` (the same, per version), new `engine-mod/src/loader/fabric/java/` and `resources/` (`fabric.mod.json`, the Fabric-only Mixin parts if any), `engine-mod/build.gradle.kts`, `settings.gradle.kts`; `tools/check-deps/index.ts`, `check-deps.test.ts`, its README (the Java import rule) |
| B1405 | `engine-mod/src/gametest/` (a call behind a seam only), `src/mc/<mc>/gametest/`, `src/test/` (only if a unit test names Fabric; named), `engine-mod/src/loader/fabric/gametest/` and `gametest-resources/` (the registrar, `fabric.mod.json` of the gametest mod), `build.gradle.kts` (the gametest source set's loader folder; the `LeftOut` generator unchanged in what it reads) |
| B1406 | `packages/interop/src/instances/` (`recipe.ts`, `mmc-writer.ts`, `install.ts`, `curseforge-profile.ts` only if needed; named), `packages/interop/src/packs/mrpack.ts`, `packages/interop/src/modrinth/` (`publish.ts`' route, `updates.ts`' loader), their tests and `packages/interop/test/helpers/` (named) |
| B1407 | new `packages/core/src/project/loaders.ts` and test (`projectLoaders`, the default `["fabric"]`, the setting key `msm.loaders`); `app/src/renderer/src/components/wizard/wizard-model.ts`, `StarterWizard.tsx`, `NewProjectDialog.tsx`, `NewModDialog.tsx`, `studios/PackSettings.tsx`, `session/version-words.ts`; `app/test/` units; `app/test/search/golden-queries.json` (one query) |
| B1408 | new `engine-mod/neoforge/` (its `settings.gradle.kts`, `build.gradle.kts`, `gradle.properties`, wrapper only if it cannot share the parent's; named), new `engine-mod/src/loader/neoforge/java/` and `resources/` (`META-INF/neoforge.mods.toml`, access transformers if any), `engine-mod/versions/*.properties` (`neoforge_version`, the build tool's version, blank where none), `tools/check-deps/` (check 6), `engine-mod/src/main/` (a call behind a new seam only; named), `engine-mod/CLAUDE.md` lines as "Notes for the plan" |
| B1409 | new `packages/exporters/src/neoforge-content-jar/` (`index.ts`, `mods-toml.ts`, jar-in-jar metadata), `packages/exporters/package.json` (`./neoforge-content-jar`), `problem-codes.ts` (`export.neoforge.left-out`, `export.neoforge.runtime-missing`), `packages/exporters/test/` (NeoForge goldens, the same-bytes test), `packages/plugins/*/src/` (`neoforgeLeftOut` on a kind only if NQ9 named one; each named) |
| B1410 | new `engine-mod/src/loader/neoforge/gametest/` (the registrar, the NeoForge left-out list), `engine-mod/neoforge/` (the GameTest runs), `engine-mod/src/gametest/` (a fix at its cause only; named), `.github/workflows/ci.yml` (the matrix by version and loader) |
| B1411 | new `tools/run-neoforge-server/` (index, README, tests); `app/src/main/platform/runtime-jar.ts` and its test; `app/scripts/stage-runtime.mjs`; `app/electron-builder.yml` (only if `build/runtime` does not already carry the jars; named); `.github/workflows/release.yml` (the NeoForge runtime jars) |
| B1412 | `ExportFabricJarDialog.tsx` renamed `ExportModDialog.tsx` (with its imports in `Toolbar.tsx`, `App.tsx` and the palette's command; named), `packages/exporters/src/run-export.ts`, `app/src/main/platform/exports.ts`, `app/electron.vite.config.ts` (the chunk prefix only), new `app/e2e/neoforge-path.spec.ts`, `app/test/` units |
| B1413 | `engine-mod/parity/` (its seam move and its NeoForge build), `tools/check-deps/` (the rule over `parity/`), `.github/workflows/ci.yml` (the parity steps on the NeoForge legs), `tools/run-neoforge-server/` (fixes only; named), `fixtures/*/README.md` (NeoForge counts) |
| B1414 | `app/src/main/platform/play.ts`, `test-in-minecraft.ts`, `local-server.ts`, `node-platform.ts`, `instances.ts`; the renderer's Play and Test in Minecraft words (`TestInMinecraftDialog.tsx`, `components/install-target.ts`, the More options line; files named); Play with friends' dialog (file named); `app/e2e/neoforge-path.spec.ts` (Play's steps); `app/test/` units |
| B1415 | `app/src/renderer/src/modpacks/` (but `bring-in-modpack.ts`'s NeoForge acceptance, which is B1416's), `app/src/main/platform/modpacks.ts`, `app/src/renderer/src/publish/`, `app/src/main/platform/publish.ts`, `app/test/` units, the e2e specs of modpacks and Publish if their words move (named) |
| B1416 | `app/src/renderer/src/bring-in/` (`loaders.ts`, `changed-jar-plan.ts`), `whats-in-mod/parts/` (`mod.part.tsx`, `registered.part.tsx`, `changed-jar.part.tsx`), `app/src/main/bring-in/` (`changed-jar.ts`, `registered.ts`, `jobs.ts`), `app/src/renderer/src/modpacks/bring-in-modpack.ts`, `app/src/main/platform/play.ts` (brought-in mods on NeoForge only; named), Add to my open mod's file (named), new `app/e2e/bring-in-neoforge-path.spec.ts`, `app/test/search/golden-queries.json` (one query), `app/test/` units |
| B1417 | `packages/targets/mc-1.21.11/` (`neoforge`, `CHANGES.md`), `engine-mod/versions/1.21.11.properties`, `engine-mod/src/loader/neoforge/mc/1.21.11/`, `engine-mod/neoforge/` and `engine-mod/parity/` (1.21.11 only; named), `tools/check-deps/` (1.21.11's facts), `tools/run-neoforge-server/` (Java 21), `.github/workflows/ci.yml` and `release.yml` (the 1.21.11 NeoForge leg and jar) |
| B1418 | `docs/guide/` (new `neoforge.md`; lines in `playing-and-testing.md`, `modpacks.md`, `bring-in-a-pack-or-mod.md`, `publish-to-modrinth.md`, `targets.md`, `older-versions.md` if B1417 ran, the guide's `README.md`), `docs/site/.vitepress/config.ts`, `CHANGELOG.md` `[Unreleased]`, `app/test/search/golden-queries.json`, `app/src/renderer/src/commands/built-in-commands.ts` and the other search words' files (named), `packages/ai/src/prompt/` (one line) and the prompt's truth tests, any e2e spec whose words moved (named) |

## 5. The briefs

### B1400 The spike: NeoForge on 26.3 and 26.4 (wave N0; high; Gradle and server)

- **Purpose:** answer ADR 0159 NQ1 to NQ12, and NQ13 and NQ14 added by this plan, with evidence before any NeoForge code is written.
- **Read first:** ADR 0159 in full; ADR 0134 D1 and "NeoForge, Quilt and legacy Forge"; ADR 0158 D8, A7 and "Close (B1385)" (how the 1.21.11 port went: seams, left-out lists, CI's third leg); ADR 0038 D2; ADR 0084 and ADR 0154 (the dev mode's files); ADR 0151 D10, R2, R3; `engine-mod/CLAUDE.md`, `build.gradle.kts`, `settings.gradle.kts`, `versions/`; section 1 of this plan.
- **Owner files:** `docs/reference/spikes/b1400/` only. Everything else in scratch copies (`<scratchpad>/b1400/`): a copy of `engine-mod` for a scratch NeoForge build, downloaded NeoForge, installer and GeckoLib jars. Nothing else in the repository changes.
- **Work:**
  1. **NQ1:** NeoForge's builds for 26.3, 26.4 and 1.21.11 from NeoForge's Maven metadata and site (versions, `-beta` or stable, dates, the Maven coordinates and repository), the Gradle plugin and its version (ModDevGradle or another), the installer's URL and SHA-256 for each pinned build, and how many days NeoForge followed the last three Minecraft releases. Every value with its source and date; nothing pinned in the repository. If NeoForge's host is refused by the network, stop and report the host for the main session to allow (D-d).
  2. **NQ2:** every Fabric-touching file of `src/main`, `src/mc/<mc>/java` and `src/gametest` (section 1 C2): the Fabric call, its NeoForge counterpart, and whether the seam is per loader or per loader and version; the seam list with names (one table); an estimate of the seam move's size (files, lines) and of the NeoForge seams'.
  3. **NQ3:** in the scratch build, the runtime's one-pass scan and registration inside NeoForge's registration events on 26.4, the registry freeze, and what moves (with a minimal scratch seam).
  4. **NQ4:** each common and client Mixin against NeoForge's game on 26.3 and 26.4 (`javap` of the targets; whether `MsmMixinPlugin` loads); which hooks NeoForge offers as events instead.
  5. **NQ5:** NeoForge's GameTest registration on 26.x (Minecraft's data-driven test instances), a scratch run of five of the runtime's GameTests on NeoForge 26.4, and what NeoForge offers for client GameTests (none, a headless client start, or a route).
  6. **NQ6:** a headless NeoForge server and client start in the container: the install time, the start time; an estimate of CI's engine-mod job with two NeoForge legs (the Fabric leg's time from a recent CI run named by id).
  7. **NQ7:** NeoForge's jar-in-jar metadata for the runtime and for Rhino (a plain library); `neoforge.mods.toml`'s required keys, the dependency ranges' syntax, the mixin config's entry; GeckoLib's NeoForge builds for 26.3 and 26.4 (Modrinth `loaders` and `game_versions`, version ids).
  8. **NQ8:** the `msm/` scan of mod jars' resources on NeoForge (a scratch content jar with the runtime), the dev mode's overlay and `registered.json`.
  9. **NQ9:** from NeoForge's documentation and the seams, what NeoForge can do that Fabric cannot for MSM's kinds and limits (the Mixins MSM carries, transfer between blocks, biome and loot changes as data, data maps), and any kind or part a NeoForge jar must leave out (each with a sentence for `neoforgeLeftOut`).
  10. **NQ10:** Prism Launcher's NeoForge component for 26.3 and 26.4 (its metadata: `net.neoforged` uid, version, requirements), MultiMC's and PolyMC's metadata for the same, and the official launcher's route (the installer's client install into a profile, or refused in words).
  11. **NQ11:** a changed copy of a NeoForge jar (nested jars under `META-INF/jarjar/`, the manifest, signatures) by the existing `changed-jar.ts` code against one public NeoForge mod read in the scratchpad (never committed); a `.mrpack` with `neoforge` from Modrinth's format; Modrinth's `loaders` filter for `neoforge`.
  12. **NQ12:** a Fabric content jar of the sample mod with the Fabric runtime on NeoForge 26.4 through Sinytra Connector, if Connector has a build for 26.4: one run, yes or no and why.
  13. **NQ13 (this plan):** for 1.21.11: whether NeoForge's 1.21.11 game runs with Mojang names in production (so the 1.21.11 overlay's names hold), a scratch compile of the shared code with the 1.21.11 overlay against NeoForge 1.21.11 (error count by package), and an estimate of B1417's size against the fold's bound.
  14. **NQ14 (this plan):** sizes: each NeoForge runtime jar's bytes (against the installer's 150 MB line), the scratch exporter entry's minified bytes in main (against B1409's 15 KB share).
- **Exit criteria:** `docs/reference/spikes/b1400/README.md` with each question answered (sources, dates, commands, numbers), the seam table of NQ2, the list of NQ9, the recommendations for ADR 0159 D1 (pins, channel), D3, D4 (client route, CI bound) and D5, and the briefs below that the answers move; result files small and free of Mojang and NeoForge data; nothing else in the repository changed; scratch builds deleted.
- **Out of scope:** writing seams or the NeoForge build for real.

### B1401 Room in `app.asar` (wave N0; medium)

- **Purpose:** ADR 0158 F3 and HANDOFF item 0: make room before any brief of ADRs 0159 to 0162 adds to main. Trim first; raise only with numbers.
- **Read first:** ADR 0126 (D2, D4 and every amendment); ADR 0158 "Budgets as measured" and F3; `tools/check-size/index.ts` and README; `app/electron.vite.config.ts` (`MINIFIED_CHUNK_PREFIXES`, `minifyLazyChunks`, `mainChunkFileName`, `MAIN_LIBRARY_SIDE_EFFECTS`); `app/electron-builder.yml`.
- **Owner files:** the B1401 row of section 4.
- **Work:**
  1. Build from an empty `app/out`, then `dist:dir`; list main's chunks by size with whether each is minified and whether it is lazy (loaded by `import()` only) or on main's start path.
  2. For each lazy, unminified chunk (for example `java-project-*`, `mcfunction-*`, `world-files-*`), measure the asar with its prefix added to `MINIFIED_CHUNK_PREFIXES`; keep each prefix that saves at least 20 KB, with its bytes in the comment (B1354's comment style). Main's entry and start-path chunks stay unminified for readable stack traces.
  3. Look for duplicated content in main (the same module in two chunks, a vendored file twice) and remove what can go without changing behaviour; each with its bytes.
  4. If the room after steps 2 and 3 is under **400 KB**, write the numbers for a raise (the room each of ADRs 0159 to 0162 needs, from their D11-like budgets) into the report; the orchestrator writes the ADR 0126 line and the raise lands in `tools/check-size` in this brief only after that line exists (named).
- **Exit criteria:** `app.asar` measured before and after (bytes, room under the stop line) with each kept prefix's saving; the features whose chunks were minified tested (the Java project export tests, `mcfunction` tests, a world-files test, each named) and `pnpm --filter @msm/app smoke` and `smoke:packaged` green; first paint and the renderer unchanged; typecheck, lint, check-deps.
- **Out of scope:** moving or splitting modules; the renderer's budgets.

### B1402 The spike folded in (wave N0b; orchestrator)

ADR 0159 amended after the spike ("Amendment after the spike (B1400)"): each NQ's answer in brief; D1's pins and channels by target; D3's seam table; D4's client route and the CI bound (whether NeoForge's parity runs on every CI run); D5's jar-in-jar form and the parts left out, if any; NQ9's list; NQ13's verdict on B1417 (kept if a NeoForge build for 1.21.11 exists and the port is estimated under about half the size of ADR 0158's overlay, else moved to reserve B1424 with its reason); the briefs below rewritten where the answers move them (files, exit criteria, shares); section 7's planning note.

### B1403 Plugin API 1.55.0 and the targets' NeoForge facts (wave N1; medium)

- **Purpose:** ADR 0159 D1 and D5's API half.
- **Read first:** ADR 0159 D1, D5 and the amendment; `packages/plugin-api/CLAUDE.md`; `PaperFacts` and `FabricFacts` in `target.ts`; `bedrockLeftOut?` in `contributions.ts`; `packages/targets/CLAUDE.md`; `tools/new-target/README.md`; B1400's NQ1, NQ7 and NQ10.
- **Owner files:** the B1403 row of section 4.
- **Work:** `NeoForgeFacts` (the NeoForge version, `channel: 'stable' | 'beta'`, the Maven coordinates and repository, the build tool and its version, the `neoforge.mods.toml` loader and Minecraft ranges, the installer's URL and SHA-256, Prism's component uid and version, GeckoLib's NeoForge build as `ModrinthFileFacts` when one exists), `TargetFacts.neoforge?`, `ElementKind.neoforgeLeftOut?` (a sentence, or a function of the element, as `bedrockLeftOut?`); each `@experimental` with "Since 1.55.0"; the minor version, changelog and API report. `mc-26.3` and `mc-26.4`: `neoforge` from B1400's pins, each value in `CHANGES.md` with date and source and a `VERIFY.md` line. `tools/new-target`: a new target's `neoforge` written as "(verify at implementation)" blanks (or left out with a `VERIFY.md` step), as it does for `paper`.
- **Exit criteria:** plugin API tests and the API report; the targets' tests with `neoforge` (a made-up target without it in `all/test/` showing nothing breaks); every built-in plugin declaring `^1.0.0` builds; `new-target`'s tests (a dry run's `neoforge` blanks); `pnpm typecheck`, lint, check-deps; check-size (first paint 0).
- **Out of scope:** `engine-mod/versions/` and check 6 (B1408); the app's words (B1407).

### B1404 The seam move, part 1: the main source set (wave N1; high; Gradle)

- **Purpose:** ADR 0159 D2 and D3: today's Fabric calls behind loader seams with no change of behaviour.
- **Read first:** ADR 0159 D2, D3 and the amendment (B1400's seam table); ADR 0038 D2; `engine-mod/CLAUDE.md`; `build.gradle.kts`, `settings.gradle.kts`; `src/mc/<mc>/` (how a version seam is written); `tools/check-deps/index.ts` (how `VERSION_FACT` fails a literal).
- **Owner files:** the B1404 row of section 4.
- **Work:** every `net.fabricmc` use in `src/main/java` and `src/mc/<mc>/java` (46, 21, 19 and 25 files at planning) moved into `src/loader/fabric/java/` as one class per seam with the name of B1400's table; a seam that differs by version too in `src/loader/fabric/mc/<mc>/java/` (each named); `fabric.mod.json` into `src/loader/fabric/resources/`; the Mixin configs stay shared unless NQ4 put a Fabric-only part aside (named); `build.gradle.kts` joins `src/loader/fabric/` (and its version folder) to the main source set; `check-deps` fails a `net.fabricmc` or `net.neoforged` token in Java under `engine-mod/src/` outside `src/loader/<loader>/`, except the gametest source sets until B1405 (an allow-list of those folders that B1405 empties; a test that the list may only shrink).
- **Exit criteria:** `./gradlew build` (26.3) and `-Pmc=26.4` with 974 required GameTests each, `-Pmc=1.21.11` with 783; `runClientGameTest` 17 on each version (one at a time); the JUnit count unchanged; `./gradlew -p parity build` on 26.3 and 26.4; the sample mod's parity on 26.4 through `tools/run-fabric-server` unchanged; `node tools/check-deps/index.ts` green with the rule and its tests (a planted import fails); the seam move's size (files, lines, seams) against B1400's estimate.
- **Out of scope:** the gametest source set (B1405); any NeoForge class (B1408).

### B1405 The seam move, part 2: the GameTests behind one registration seam (wave N2; high; Gradle)

- **Purpose:** ADR 0159 D4: a loader-neutral `src/gametest`, registered by a Fabric registrar now and a NeoForge one later.
- **Read first:** ADR 0159 D4 and the amendment (NQ5); B1404's report; `engine-mod/src/gametest/`, `build.gradle.kts` (the gametest mod, `LeftOut.java`, `gametest-left-out.properties`); ADR 0158 D8 as built (the left-out list).
- **Owner files:** the B1405 row of section 4.
- **Work:** one MSM registration seam for GameTests (an annotation or a table the tests already carry, read by `src/loader/fabric/gametest/`'s registrar; B1400's recommendation); the 94 Fabric-naming gametest files moved behind it with the assertions unchanged; Fabric's client GameTest route stays as it is, in `src/loader/fabric/gametest/` (ADR 0159 D4); the left-out lists and `LeftOut.java` read as today; `check-deps`' allow-list emptied for the gametest folders (B1404's rule).
- **Exit criteria:** the same counts as B1404 on all three versions (974, 974, 783; 17 client each), each GameTest by name before and after (a list diff in the report: none added, none lost); `check-deps` green with no allow-listed folder left; `./gradlew -p parity build` on 26.3 and 26.4.
- **Out of scope:** the NeoForge registrar (B1410); `parity/` (B1413).

### B1406 `@msm/interop`: NeoForge instances, `.mrpack` files, Modrinth's loader and route (wave N2; medium)

- **Purpose:** ADR 0159 D6 and D7's interop half.
- **Read first:** ADR 0133 (recipes, N2), ADR 0151 R3 and its R-d, ADR 0152 D3; ADR 0159 D6, D7 and the amendment (NQ10, NQ11); section 1 C5; the files named in the B1406 row.
- **Owner files:** the B1406 row of section 4.
- **Work:** `RecipeTargetFacts` gains `neoforge`; a recipe with loader `neoforge` is made for Prism (`net.neoforged` component at the facts' version, with its requirements as NQ10 found), MultiMC and PolyMC where their metadata has it (else refused in words), and the official launcher by NQ10's route (or refused in words); `mmc-writer.ts`' `neoforge` supported. `mrpack.ts`: a `.mrpack` whose loader is `neoforge` is planned for a target with `neoforge` facts (refused in words for one without); Quilt and Forge still refused by name. `modrinth/publish.ts`: `PublishRoute` gains `'neoforge-mod'` with its `MODRINTH_ROUTE_FACTS` (Modrinth's loader `neoforge`, the same project, one version a route); `updates.ts` asks Modrinth with the modpack's loader.
- **Exit criteria:** the instance tests (a NeoForge recipe for Prism and MultiMC written and read back with made-up facts; the official launcher's route or refusal); the `.mrpack` tests (a NeoForge pack planned on a target with `neoforge`, refused on one without, Quilt and Forge refused); the publish tests (the NeoForge route's version body, a dry run's hash); every existing interop test unchanged; `pnpm --filter @msm/interop test -- --maxWorkers=2`; typecheck, lint, check-deps; check-size (`app.asar` within 8 KB).
- **Out of scope:** the app's use of them (B1414, B1415, B1416).

### B1407 The loader choice in the app (wave N2; medium)

- **Purpose:** ADR 0159 D6: **Which mod loader is it for?**, and the version picker's NeoForge lines.
- **Read first:** ADR 0159 D1, D6 and the amendment; ADR 0130 (More options), ADR 0143's rules (`app/CLAUDE.md`); `wizard-model.ts` (`NOT_YET_THINGS`, `notYetLines`, the older-version words of B1379), `NewProjectDialog.tsx`, `NewModDialog.tsx`, `studios/PackSettings.tsx`, `session/version-words.ts`.
- **Owner files:** the B1407 row of section 4.
- **Work:** `@msm/core` `project/loaders.ts`: `projectLoaders(settings)` returning `["fabric"]` when `msm.loaders` is absent, the order kept (the first is where Play runs), unknown names dropped with a problem; New project and Pack settings ask **Which mod loader is it for?** with **Fabric** ("Fabric: lighter, most mods for new versions"), **NeoForge** ("NeoForge: the big modpacks") and **Both**, Fabric chosen by default; a choice the target lacks greyed with "NeoForge has no build for Minecraft <version> yet"; a `beta` pin said as "NeoForge's test build" in the picker's lines; the version picker's lines read `neoforge` from the facts; a project without the setting unchanged on disk until the user chooses.
- **Exit criteria:** `projectLoaders`' tests (absent, Fabric, NeoForge, Both, unknown); the wizard model's tests (lines from facts on a made-up target with and without `neoforge`, a `beta` pin; 26.4 unchanged); Pack settings' test; every existing project fixture opening with no write; one golden query ("make it work on neoforge") first; typecheck, lint; check-size (first paint within 1,200 bytes, renderer within 10 KB).
- **Out of scope:** export, Play and the rest (B1412 on).

### B1408 The NeoForge build and its main seams (wave N3; high; Gradle)

- **Purpose:** ADR 0159 D2 and D3: the same source built for NeoForge on 26.3 and 26.4.
- **Read first:** ADR 0159 D2, D3, D4 and the amendment; B1400's README; B1404's and B1405's reports; `engine-mod/CLAUDE.md`; `parity/`'s build (the sibling build model).
- **Owner files:** the B1408 row of section 4.
- **Work:** `engine-mod/neoforge/`, a sibling Gradle build on the plugin B1400 named, compiling `../src/main`, `../src/mc/<mc>/java` and `../src/loader/neoforge/` for `-Pmc=<mc>`, jar `msm_runtime-<mod_version>+mc<mc>-neoforge.jar` (same mod id, `mod_version`, `msm/` format, Script API); `versions/<mc>.properties` gain `neoforge_version` and the build tool's version (blank where none) with sources, and check 6 compares them with each target's `neoforge`; every seam of B1400's table implemented for NeoForge (registration in the mod bus's events at the moment the seam names, lifecycle, events, payloads, data attachments, tabs, biome modifiers or the runtime's own reading, loot, capabilities, commands, client events), with Mixins that NeoForge covers by an event left out of this build (named); Rhino nested by NeoForge's jar-in-jar (NQ7); `neoforge.mods.toml` from the facts.
- **Exit criteria:** `./gradlew -p neoforge build -Pmc=26.3` and `-Pmc=26.4` green (compile, jar); a NeoForge dedicated server with the runtime alone starts and stops cleanly on both versions (log tail in the report); the Fabric builds and counts unchanged (E2's numbers once on 26.4); check-deps green with check 6; the NeoForge seams' size against B1400's estimate.
- **Out of scope:** GameTests on NeoForge (B1410); the content jar (B1409).

### B1409 The NeoForge content jar exporter (wave N3; high)

- **Purpose:** ADR 0159 D5.
- **Read first:** ADR 0159 D5 and the amendment (NQ7, NQ9); ADR 0026 D4, ADR 0038 D4; `packages/exporters/CLAUDE.md`; `fabric-content-jar/index.ts`; `paper-plugin/` (a lazy entry); `problem-codes.ts`.
- **Owner files:** the B1409 row of section 4.
- **Work:** `@msm/exporters/neoforge-content-jar`, loaded by `import()` only: `META-INF/neoforge.mods.toml` (the project's mod id, name, version, licence and credit; dependencies on `neoforge`, `minecraft` and `msm_runtime` with ranges from the facts; GeckoLib optional where a mob needs it and the facts have a build), the same `msm/`, `data/` and `assets/` as the Fabric jar from the same lowered files, the runtime nested through NeoForge's jar-in-jar metadata, the mod's own icon and credit; a kind with `neoforgeLeftOut` left out with one `export.neoforge.left-out` sentence; a missing runtime jar reported as `export.neoforge.runtime-missing` in words. Lowering unchanged.
- **Exit criteria:** NeoForge goldens for the sample mod and the sample mob on 26.4 and 26.3 (with a made-up runtime jar); the same-bytes test over every sample fixture's `msm/`, `data/` and `assets/` against its Fabric jar; a left-out kind's sentence (a made-up kind); the Fabric goldens unchanged; `pnpm --filter @msm/exporters test -- --maxWorkers=2`; typecheck, lint, check-deps; the entry's minified bytes against 15 KB.
- **Out of scope:** the app's dialog (B1412); a server run (B1411).

### B1410 The GameTests on NeoForge, and CI by version and loader (wave N4; high; Gradle)

- **Purpose:** ADR 0159 D4.
- **Read first:** ADR 0159 D4, D11 and the amendment (NQ5, NQ6); B1405's and B1408's reports; `.github/workflows/ci.yml`'s `engine-mod` job.
- **Owner files:** the B1410 row of section 4.
- **Work:** the NeoForge registrar in `src/loader/neoforge/gametest/`; the required GameTests on NeoForge 26.3 and 26.4; a GameTest that cannot run on NeoForge named in `src/loader/neoforge/gametest-left-out.properties` with its reason, read by the same generator, its length pinned by a test that only lets it shrink; client GameTests by NQ5's route, or a headless NeoForge client start with the limit in the step's name; CI's matrix by version and loader (Fabric on 26.3, 26.4 and 1.21.11; NeoForge on 26.3 and 26.4), JUnit once, the NeoForge legs' steps from the facts as the GeckoLib steps are (`steps.facts`), `actionlint` clean; the times of a GameTest and of the script host's tick on both loaders on one machine (`MsmDevMeasureGameTest` or the nearest named).
- **Exit criteria:** `./gradlew -p neoforge build -Pmc=26.3` and `-Pmc=26.4` with 974 less the named list (count and list in the report; each failure fixed at its cause in shared code where it is shared code's, named); the client route's count or the headless start; Fabric's counts unchanged; CI's NeoForge legs green on the brief's branch (run id) with each leg's time; the 10 per cent bound met or each excess named.
- **Out of scope:** parity (B1413); 1.21.11 (B1417).

### B1411 `tools/run-neoforge-server` and the runtime jars in the installer (wave N4; high; server)

- **Purpose:** ADR 0159 D4 and D6: a NeoForge server for checks, the sample mod's NeoForge jar on it, and the NeoForge runtime jars in the app.
- **Read first:** `tools/run-fabric-server/README.md` and `index.ts` (the model); `tools/run-paper-server/` (a pinned download); ADR 0159 D4, D6; B1408's and B1409's reports; `app/src/main/platform/runtime-jar.ts`, `app/scripts/stage-runtime.mjs`, `.github/workflows/release.yml`.
- **Owner files:** the B1411 row of section 4.
- **Work:** `tools/run-neoforge-server`: NeoForge's server installer from the facts' URL, checked by SHA-256, installed into a cache folder; a server with given mods and data packs, the GameTest server mode for parity jars, the log checks `run-fabric-server` makes; Java from the target's facts. `runtime-jar.ts` finds `msm_runtime-neoforge-mc-<mc>.jar` packaged and `msm_runtime-<version>+mc<mc>-neoforge.jar` in `engine-mod/neoforge/build/libs/` in development, with the loader as a parameter, the Fabric pattern never taking a NeoForge jar and the reverse (tests); `stage-runtime.mjs` stages them; `release.yml` builds `./gradlew -p neoforge build -Pmc=<mc>` for each target with `neoforge` and checks the installer's 150 MB line.
- **Exit criteria:** the tool's tests (made-up installer bytes refused on a wrong SHA-256; the server command line); the sample mod's NeoForge content jar with the NeoForge runtime starting on a NeoForge server on 26.3 and 26.4 (log tails); `runtime-jar.ts`' tests; `dist:dir` holding the two NeoForge runtime jars beside the three Fabric ones (sizes); the Fabric jars' lookup unchanged; typecheck, lint, check-deps.
- **Out of scope:** parity runs (B1413); Play (B1414).

### B1412 **Export as a mod…** (wave N4; medium)

- **Purpose:** ADR 0159 D6's export: one jar a loader.
- **Read first:** ADR 0159 D5, D6, D12 and section 2 D-e; `ExportFabricJarDialog.tsx`; `packages/exporters/src/run-export.ts`; `app/src/main/platform/exports.ts`; B1407's `projectLoaders`; B1409's and B1411's reports.
- **Owner files:** the B1412 row of section 4.
- **Work:** the dialog renamed **Export as a mod…** (menu, palette and toolbar labels; the old words kept as search words for B1418) with one row a loader of the project's loaders, each row saying what its jar gets and a left-out part's sentence; `run-export.ts` runs the NeoForge exporter by `import()` with the NeoForge runtime jar; file names by D-e; the exporter's chunk minified if it is its own (the prefix). e2e `neoforge-path`: New project for **Both**, a block made, both jars exported, their `msm/`, `data/` and `assets/` entries equal, `neoforge.mods.toml` present.
- **Exit criteria:** the dialog's tests (rows by loader, a Fabric-only project's single row and today's file name); `run-export`'s tests with both loaders; every existing export test and golden unchanged; `neoforge-path` green three runs in a row under `xvfb-run -a`; typecheck, lint; check-size (first paint within 300 bytes, renderer within 8 KB, `app.asar` measured).
- **Out of scope:** Play (B1414); Publish (B1415).

### B1413 Parity on NeoForge (wave N5; high; Gradle and server)

- **Purpose:** ADR 0159 D4 and E5: every sample fixture's parity on NeoForge.
- **Read first:** `engine-mod/parity/`; ADR 0033 D5; the fixtures' READMEs; CI's parity steps; B1405's, B1410's and B1411's reports.
- **Owner files:** the B1413 row of section 4.
- **Work:** `parity/`'s 47 Fabric-naming files behind the same registration seam (its own `src/loader/<loader>/` folders), a NeoForge parity build beside its Fabric one; the parity GameTests of every sample fixture on its NeoForge content jar through `tools/run-neoforge-server` on 26.3 and 26.4; `check-deps`' rule over `parity/`; CI's parity steps on the NeoForge legs (on every run unless the fold's bound says otherwise); each failing case fixed at its cause (in the runtime's NeoForge seams or shared code, named) or listed with its reason.
- **Exit criteria:** each fixture's count on NeoForge against Fabric's on both versions (a table; each difference named); the Fabric parity unchanged; CI's NeoForge legs green with parity (run id and times); the fixtures' READMEs with the NeoForge counts.
- **Out of scope:** ejected parity (no NeoForge Java project, reserve B1420); 1.21.11 (B1417).

### B1414 Play, Test in Minecraft, Reload, Measure in Minecraft and Play with friends on NeoForge (wave N5; high)

- **Purpose:** ADR 0159 D6: the game paths on the project's first loader, the other one under More options, a local NeoForge server.
- **Read first:** ADR 0084, ADR 0133, ADR 0154 (the dev mode's files), ADR 0159 D6; `play.ts`, `test-in-minecraft.ts`, `local-server.ts`, `node-platform.ts`, `instances.ts`; B1406's and B1411's reports.
- **Owner files:** the B1414 row of section 4.
- **Work:** Play, Test in Minecraft, Reload and Measure in Minecraft build the instance recipe with the project's first loader and copy that loader's runtime jar and content jar; **Play on NeoForge** (or **Play on Fabric**) under More options for a mod made for both; the dev mode's files written as today (a test that they are the same for both loaders); Play with friends starts a local NeoForge server through the pinned installer (as the Paper server is started), with its words; a target without `neoforge` keeps NeoForge's choices greyed with B1407's sentence. e2e `neoforge-path` gains Play on NeoForge through the e2e launch stub (the recipe's loader checked).
- **Exit criteria:** the Play, Test in Minecraft, Reload and Measure tests for both loaders (made-up facts; the Fabric cases unchanged); the local server's test; `neoforge-path` green three runs in a row; typecheck, lint; check-size (renderer within 6 KB, `app.asar` within 8 KB).
- **Out of scope:** brought-in mods (B1416); modpacks (B1415).

### B1415 Modpacks and Publish to Modrinth on NeoForge (wave N5; medium)

- **Purpose:** ADR 0159 D6's modpacks and Publish.
- **Read first:** ADR 0132 D14 (the Modpack Studio), ADR 0151 R3, ADR 0152 (D3 and the routes); ADR 0159 D6; B1406's report; `app/src/renderer/src/modpacks/`, `publish/`.
- **Owner files:** the B1415 row of section 4.
- **Work:** a modpack's loader is **Fabric** or **NeoForge** (the Modpack Studio, its instance, **Update mods** asking Modrinth with that loader, What players get); an extra mod of the other loader refused by name in words; Publish to Modrinth's **NeoForge mod** route beside the Fabric one, ticked by default for a project whose loaders include NeoForge, one version a route in the same project, its dependencies (NeoForge, GeckoLib's NeoForge project where a mob needs it) and its checks as the Fabric route's.
- **Exit criteria:** the modpack tests (a NeoForge modpack's instance recipe, Update mods' loader, a Fabric mod refused in a NeoForge pack); the publish tests (the NeoForge route's dry run, its hash and files); the existing modpack and publish e2e specs green once (named); typecheck, lint; check-size (renderer within 6 KB).
- **Out of scope:** bringing modpacks in (B1416).

### B1416 Brought-in NeoForge mods (wave N6; high; one server check)

- **Purpose:** ADR 0159 D7: the amendments to ADR 0151.
- **Read first:** ADR 0151 D10, D11, R2, R3, F16 to F36; ADR 0159 D7 and the amendment (NQ8, NQ11); the files of the B1416 row; B1414's and B1415's reports.
- **Owner files:** the B1416 row of section 4.
- **Work:** **Play with it** for a NeoForge mod in a NeoForge instance, its card losing "Play runs Fabric mods only" (`loaders.ts` line 32's sentence rewritten for Quilt and Forge only); **What it registered** after a Play on NeoForge (the NeoForge runtime writes the same `registered.json`, B1408); **Make a changed copy for my game** on NeoForge jars (entries copied as stored, `neoforge.mods.toml` and the nested jars untouched, the add-on's changes inside, Zip64 refused, a signed jar's copy unsigned and said so), with **Play with it**, **Put it in my game…** and **Put the original back** on a NeoForge instance; a NeoForge `.mrpack` comes in (B1406's plan) with its instance on NeoForge; **Add to my open mod** puts a NeoForge mod's files into a project whose loaders include NeoForge and offers to add NeoForge to a Fabric-only project first. e2e `bring-in-neoforge-path`: a made-up NeoForge mod brought in, its page, a changed copy made, Play with it through the e2e launch stub.
- **Exit criteria:** the changed-copy tests over made-up NeoForge jars (nested jars, a signed jar, Zip64); the registered part's test; the `.mrpack` app test; one server check: the changed copy of the sample mod's NeoForge jar starting on a NeoForge server through `tools/run-neoforge-server` (log tail); the Fabric bring-in tests and `bring-in-path` and `bring-in-more-path` unchanged; `bring-in-neoforge-path` green three runs in a row; one golden query first; typecheck, lint; check-size (renderer within 8 KB, `app.asar` within 5 KB).
- **Out of scope:** reading or running a mod's code (ADR 0151 D2 and D10 stand).

### B1417 NeoForge on 1.21.11 (wave N6; high; Gradle and server; only if the fold keeps it)

- **Purpose:** ADR 0159 D1's older targets: NeoForge on ADR 0158's 1.21.11, which has a runtime.
- **Read first:** ADR 0158 D8, A7 and "Close (B1385)"; ADR 0159 D1 and the amendment (NQ13); B1408's, B1410's and B1413's reports.
- **Owner files:** the B1417 row of section 4.
- **Work:** `mc-1.21.11`'s `neoforge` facts with sources; `versions/1.21.11.properties`' NeoForge keys; the NeoForge seams that differ on 1.21.11 in `src/loader/neoforge/mc/1.21.11/`; the NeoForge build at `--release 21` on Java 21; GameTests with both left-out lists (ADR 0158's 191 and the NeoForge list); parity on 1.21.11 NeoForge; CI's NeoForge 1.21.11 leg; the release's 1.21.11 NeoForge runtime jar.
- **Exit criteria:** `./gradlew -p neoforge build -Pmc=1.21.11` with 783 less the NeoForge list (named); the sample mod's NeoForge jar on a 1.21.11 NeoForge server; parity counts against 1.21.11's Fabric counts (each difference named); CI's leg green (run id); 26.x and Fabric unchanged.
- **Out of scope:** 1.21.1 (reserve B1423).

### B1418 Guide, changelog, search words and the AI helper's line (wave G; medium)

- **Purpose:** ADR 0159 D10: the batch said where the user reads it, and findable.
- **Read first:** section 3; every brief's report and section 7; `docs/guide/targets.md`, `playing-and-testing.md`, `modpacks.md`, `bring-in-a-pack-or-mod.md`, `publish-to-modrinth.md`; the AI prompt's truth tests.
- **Owner files:** the B1418 row of section 4.
- **Work:** the guide page `neoforge.md` (which loader to choose, **Both**, export, Play and Test in Minecraft on NeoForge, a local NeoForge server, modpacks, publishing, brought-in NeoForge mods, what NeoForge leaves out if anything, the client GameTest limit if NQ5 left one, Sinytra Connector as the player's own choice by NQ12's answer) and the lines in the five pages D10 names (and `older-versions.md` if B1417 ran); search words for every new sentence and the dialog's old name; golden queries ("neoforge", "neo forge", "forge", "modpack loader", "make it work on neoforge", "curseforge modpack" and the briefs' two) found first; `CHANGELOG.md` `[Unreleased]`; one line in the AI prompt within +300 characters with its truth test.
- **Exit criteria:** the search suite's golden first rates not lower; the guide's own tests (links, anchors) green; the AI prompt truth tests; any touched spec green three runs in a row; `pnpm build`, `dist:dir` and check-size with `app.asar`, the renderer and first paint reported against the plan's shares.
- **Out of scope:** reserves.

### B1419 Close (wave C; orchestrator)

ADR 0159 accepted with findings ("Close (B1419)": what shipped by brief with commits, each decision as built, the spike's answers as they held, counts (GameTests a version and loader, parity a fixture and loader, e2e), budgets as measured, findings and the vetoable defaults); ADR 0151 D10, R2's scope and R-d, ADR 0133's recipe kinds and ADR 0152's routes amended; DESIGN sections 9 (a third host of a target), 10 (the loader seams and the sibling build), 13 (NeoForge instances), 26 and 27; `docs/COVERAGE-AUDIT.md`'s new **NeoForge** column from NQ9; ROADMAP's section ticked with a Milestone Log row; HANDOFF's "Waiting on the user" item 66 (section 2's eight questions; the checks: a NeoForge instance in Prism Launcher on Windows with the sample mod made for **Both**, a brought-in NeoForge mod played and changed, a NeoForge modpack brought in); the root `CLAUDE.md`, `engine-mod/CLAUDE.md` and `packages/targets/CLAUDE.md`; this plan folded into the ADR and deleted; then the release cut; then ADR 0160's plan.

## 6. Reserves

Each on the user's word, or the main session's when its trigger is met:

- **B1420 The Java project on NeoForge** (ADR 0159 D9): loader seams in `@msm/target-java-project` (ADR 0157), an ejected NeoForge project and its parity.
- **B1421 NeoForge's own data forms** (D5, D8): lowering to biome modifiers, loot modifiers or data maps where NQ9 found NeoForge does with data what Fabric needs the runtime for; a later ADR first.
- **B1422 Quilt's check** (ROADMAP "Other loaders and servers"): one headless run of a Fabric content jar on Quilt's loader, written in the guide.
- **B1423 NeoForge on 1.21.1**: after ADR 0158's reserve B1386 (1.21.1, packs only) has given 1.21.1 a target and a runtime; NeoForge's largest modpack following is there (ADR 0159 D1).
- **B1424 A client GameTest route on NeoForge** (D4): if NQ5 finds none in the plan, when NeoForge offers one; or NeoForge on 1.21.11 if the fold moves B1417 here.

Anything a brief finds beyond its scope is a finding for the close, not a new brief, unless the user approves it.

## 7. Notes from implementation

- **Planning (orchestrator, 2026-12-16).** No network was used: every NeoForge, installer, build tool, launcher and GeckoLib fact is the spike's (NQ1, NQ7, NQ10) or "(verify at implementation)". The runtime was counted again at `8d172b99` (section 1 C2): ADR 0159's "65 files" was read at `b2a5eb07`, before ADR 0158 added the 1.21.11 overlay. ADR 0158 has given 1.21.11 a runtime, so D1 counts it: the plan carries it as B1417, kept or moved to a reserve by the fold on NQ13. The last plan ran over its first paint and `app.asar` shares (ADR 0158 F1 to F3), so this plan starts with B1401 and keeps every share it can at 0. Plugin API 1.55.0 is claimed for B1403; ADRs 0160 to 0162 take later minors.
- Briefs add their notes here through the orchestrator.
