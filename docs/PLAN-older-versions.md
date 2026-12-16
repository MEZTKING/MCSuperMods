# Older Minecraft versions: plan and briefs

Orchestrator, 2026-12-15, at commit `b2a5eb07` (1.5.38 prepared; no plan open). The user asked "what else should we make" and answered a list of six with "do all of them". This plan carries two of them:

- **Item 1, older Minecraft versions (1.21.x)**: data and resource packs first, then Fabric mods, as a new target. Design: [ADR 0158](adr/0158-older-minecraft-versions.md) (Proposed, this commit): the target `mc-1.21.11`, marked `support: 'older'`, packs before the runtime, moving mods both ways, what it leaves out said by the facts.
- **Item 6, a polish batch** (wave 0, beside the spike): Change this mod's listing for a Modrinth-pinned base ([ADR 0151](adr/0151-bring-in-a-pack-or-mod.md) F31), `gitlab.com` among the modpack download hosts (F20), more `@msm/interop` folders free of side effects in the renderer (F34), `docs/reference/search-golden-report.md` regenerated (F35).

Items 2 to 5 (NeoForge mods, Bedrock add-ons as a project type, the plugin and template catalogue, working on a mod together) are ADRs 0159 to 0162, drafted beside this plan by another orchestrator; they follow in that order after this one, each with its own plan. If one of them opens while this plan runs, the orchestrator records the handovers of shared files in both plans' section 7.

**Amended by B1371 (orchestrator, 2026-12-15)** after the spike B1370 (`1428f900`) and wave 0: ADR 0158's "Amendment after the spike (B1370)" (A1 to A11) holds where it and D1 to D13 differ; sections 1 to 7 below are rewritten where the answers moved them.

Brief ids: **B1370 to B1385** and, since the fold B1371, **B1393 to B1396**; reserves **B1386 to B1392** and **B1397**; the polish briefs **FX7 to FX10**.

## 1. Goal, and what was checked

**Goal.** A user can start a mod on Minecraft 1.21.11, make anything both 1.21.11 and 26.x have, export its data and resource packs, play them in 1.21.11, and then make Fabric mods for 1.21.11 exactly as for 26.x; can move a mod between 1.21.11 and 26.x with a report; and is told, before choosing, what 1.21.11 does not have. Nothing on 26.3 or 26.4 changes for the user.

What this batch brings:

| Source | What | Carried by |
|---|---|---|
| ADR 0158 OQ1 to OQ17 | The spike on both sides: data (mcmeta, vanilla-mcdoc pins, folders, the library on 1.21.11, `pack.mcmeta`, the cost of a third target, the terrain preview) and runtime (Fabric and Loom for 1.21.11, the shared tree compiled against it, GameTests, Mixins, GeckoLib, Java 21, servers) | B1370, folded by B1371 |
| ADR 0158 D13, A11 | `tools/new-target --older`; `tools/check-deps` catching the older line's literals | B1372 |
| ADR 0158 D3, D6, A2, A4 to A6, A8 | Plugin API 1.54.0's members; `@msm/targets` with an older target in first paint by its identity only, loaded on first use | B1373 |
| ADR 0158 D8, A7 | The runtime's build on Java 21 and the remapping Loom for 1.21.11; the shared code at the Java 21 level | B1374 |
| ADR 0158 D1, D5, D11, A1, A3, A4 | `packages/targets/mc-1.21.11/` made with the tool, verified, wired; schema corrections with `until`; one vanilla-mcdoc file shared; the terrain preview's facts | B1375 |
| ADR 0158 D8, A7 | The runtime's 1.21.11 overlay in four parts: shared seams and `registry/`, the other packages, the client, the GameTests with CI's third leg | B1376, B1393, B1380, B1395 |
| ADR 0158 D2, D6, A5 | The 26.x formats converted, dropped or refused in the older target; the lowering driver | B1377 |
| ADR 0158 D2, D6, A4 | Kinds refused by folder; vanilla packs for 1.21.11; the library's counts | B1394 |
| ADR 0158 D10, D11, A9 | `coverage-check` and the audits' lines; `@msm/terrain` on 1.21.11 | B1378 |
| ADR 0158 D3, D9, A2 | The version picker, labels and words for an older target; opening a 1.21.11 project; Play without mods on 1.21.11; e2e `older-version-path` | B1379 |
| ADR 0158 D7, A6 | Moving a mod from 1.21.11 up, and from 26.x down: the engine, then the app and the library | B1381, B1396 |
| ADR 0158 D2, D8 | Fabric mods on 1.21.11: the target's `fabric` facts, the content jar, Play and Test in Minecraft, the installer's third runtime jar; then parity on 1.21.11 | B1382, B1383 |
| All of the above | Guide, changelog, search words, the AI helper's sentence | B1384 |
| ADR 0151 F31, F20, F34, F35 | The polish batch | FX7 to FX10 |

**Not in scope** (each needs the user's word or another ADR): 1.21.1 (reserve B1386); Paper, the Java project, Export for Bedrock, Try it's measured facts, Copy a building's world writer and the World designer on 1.21.11 (reserves B1387 to B1392); GeckoLib on 1.21.11 (reserve B1397, since the fold); the data-driven traders on 1.21.11 (refused: 1.21.11 has no such data); any target before 1.21 (ADR 0158 D4); NeoForge (ADR 0159); ADR 0151's F30 and F32 and ADR 0157's F7 and F10 (follow-ups on the user's or the main session's word); B1218 (Paper on 26.4, waiting for a `STABLE` build).

What was checked at `b2a5eb07` on 2026-12-15 (read in the repository; no network):

- **U1 The 1.21 line.** `packages/targets/mc-26.4/vendor/mcmeta/versions.json` (`tools/sync-mcmeta --only versions`): `1.21` (2024-06-13, data 48.0, resource 34.0) to `1.21.11` (2025-12-09, data **94.1**, resource **75.0**), the last 1.21 release before `26.1` (2026-03-24, 101.1 and 84.0); `1.21.9` and `1.21.10` 88.0 and 69.0; `1.21.1` 48.0 and 34.0. Mojang's manifest is read by B1370 (OQ1).
- **C1 Targets.** `packages/targets/all/src/index.ts` imports `mc_26_3` and `mc_26_4` statically (lines 12, 13); `builtInTargets` newest first, `releaseTargets`, `defaultTargetId` = the first release (line 45). `TargetChannel = 'release' | 'snapshot'` (`packages/plugin-api/src/target.ts` line 3835); `VersionedDataFolderKey = 'dispense_behavior'` (line 546), `folders.dataSince?` (line 3896). Plugin API 1.53.0. `packages/targets/CLAUDE.md` line 40: "Don't add pre-26.1 targets in v1". Each target's `src/target.ts` is 102,606 (26.3) and 111,178 (26.4) bytes of source.
- **C2 The picker.** `app/src/renderer/src/components/wizard/wizard-model.ts`: `targetLabel` (line 493), `notYetLine` (500), `NOT_YET_THINGS` (Paper server plugins, Export as a Java project, GeckoLib models; line 503), `notYetLines` (525).
- **C3 Schemas.** `packages/schemas/src/version/compare.ts`: `compareGameVersions`, `isVersionInRange`, `releaseOfGameVersion`; `packages/schemas/src/form/normalise.ts` `isAvailable` (line 102); `packages/schemas/src/msm/vanilla-corrections.ts` has `since` only (line 25). vanilla-mcdoc pins: 26.3 `0ca060a4`, 26.4 `c70c29dd`; each `symbols.json` about 3.4 MB, 212 KB gzipped.
- **C4 Packs.** `packages/exporters/src/vanilla-packs/index.ts` `packMcmeta` (line 29) writes `max_format`, `min_format` and `pack_format`.
- **C5 The runtime.** `engine-mod/build.gradle.kts` line 5 (`net.fabricmc.fabric-loom`, Loom's non-remapping plugin, version from `settings.gradle.kts`) and line 168 (`options.release = 25`); `versions/26.3.properties`, `26.4.properties`; overlays `src/mc/26.3/`, `src/mc/26.4/`; 621 Java files; Java 22 syntax in shared code: `registry/projectile/Projectiles.java` lines 58 to 60 (`case ArrowItem _`). CI's matrix `mc: ["26.3", "26.4"]` (`.github/workflows/ci.yml` line 106).
- **C6 Tools.** `tools/new-target` makes a target from the newest (`--from`) or re-pins (`--repin`); nothing for an older one. `tools/check-deps/index.ts` `VERSION_FACT` (line 156) catches `26.x` and 27 to 89 but not `1.21.x`; `CONVERSION_FACT` (line 233) already catches `1.21.11` and `JAVA_1_21_11` in its own checks. `tools/coverage-check` runs over every target in `builtInTargets`.
- **C7 FX7.** `app/src/renderer/src/whats-in-mod/parts/add-on.part.tsx` `useBase` (line 135): the path is set only for `'original' in addOn.base` (lines 137 to 140), so a pinned base reads as `no-copy` (line 145). `app/src/renderer/src/bring-in/changed-jar-plan.ts` `baseOf` (line 425, not exported) fetches a pinned base through `onlinePacks.download`, checks its SHA-512 and opens it as `{ type: 'download', sha512, fileName }`. No test of the add-on part exists (`app/test/components/whats-in-mod/` has `changed-jar-part.test.tsx`).
- **C8 FX8.** `packages/interop/src/packs/mrpack-hosts.ts` lines 9 to 20: `cdn.modrinth.com`, `github.com`, `raw.githubusercontent.com` from Modrinth's server configuration (`WHITELISTED_MODPACK_DOMAINS`, read 2026-12-12); `gitlab.com` "as remembered … (verify at implementation)". Used by `packages/interop/src/packs/mrpack.ts` and `app/src/main/platform/modpacks.ts`.
- **C9 FX9.** `app/electron.vite.config.ts` `RENDERER_SIDE_EFFECTS` (line 299, used at line 363): `packages/core/src/history/` and, since B1354, `packages/interop/src/packs/` are `sideEffects: false`. `packages/interop/src/` folders: `bedrock`, `blockbench`, `convert`, `fabric`, `git`, `instances`, `launchers`, `minecraft-install`, `modrinth`, `nbt`, `packs`, `server`, `world`, and `png.ts`, `node.ts`, `index.ts`.
- **C10 FX10.** `docs/reference/search-golden-report.md`'s last section is "At the World designer (B929, 2026-12-06)"; its runner is `GOLDEN_REPORT=<file> pnpm --filter @msm/app exec vitest run test/search/golden.test.ts` (`app/test/search/golden.test.ts` line 76).
- **R Room** (after B1219, ADR 0151 "Budgets as measured"; to be measured again by each brief on its base): first paint about 5,697,666 (stop line 5,767,168: about **69 KB**); renderer about 23,442,000 (stop line 23,907,532: about **465 KB**); `app.asar` about 35,970,000 (stop line 36,700,160: about **730 KB**); the AI prompt 108,495 characters (budget 110,400: **1,905**); e2e 95 spec files; 974 required GameTests a version.

## 2. Exit criteria, decisions and questions

**The plan's exit criteria** (the close B1385 checks each against the briefs' reports):

- **E1** `mc-1.21.11` is in `builtInTargets` with `support: 'older'`; every target test and every real-data test in `packages/targets/all/test/` (`schemas-load`, `schema-coverage` with zero unsupported nodes, `validate-loot`, `validate-item-definition`, `mcfunction*`) passes on it; `defaultTargetId` is still `mc-26.4`; every 26.3 and 26.4 golden is byte for byte.
- **E2** Every library starter and example (99 and 319 today) made on 1.21.11 (made on its own target and moved down, ADR 0158 A6) lowers and validates there or is refused in words; the counts are pinned in a test and recorded in the close (the spike's base: 97 of 193 example projects as they are).
- **E3** A data pack and a resource pack exported for 1.21.11 load on a 1.21.11 server and client with no pack error in the log (`/datapack list` shows the data pack); Play without mods opens the test world on 1.21.11 with the packs on Java 21.
- **E4** The version picker shows "Minecraft 1.21.11 (older version)" and, from the facts, each thing 1.21.11 does not have as "<thing>: not on this older version"; each refusing export or door names the version that has it; e2e `older-version-path` green three runs in a row.
- **E5** A 1.21.11 example moves up to 26.4 and back through the dry run's report as one undo step each; a 26.x example moves down with every thing that cannot come listed; every example's round trip from 26.4 down and up again is equal or each difference named; `tools/check-project` names a move down as one.
- **E6** `./gradlew build -Pmc=1.21.11` passes the required GameTests (the count against 974; every one left out named in the build's list: the data-driven traders, GeckoLib and anything on a 26.x-only registry, ADR 0158 A7) and the client GameTests; 26.3 and 26.4 unchanged; CI's `engine-mod` matrix has a green 1.21.11 leg.
- **E7** A Fabric content jar for 1.21.11 (the sample mod's) starts on a 1.21.11 Fabric server through `tools/run-fabric-server`, Play and Test in Minecraft run it; the installer carries the 1.21.11 runtime jar; the parity fixtures' counts on 1.21.11 are recorded; GeckoLib models are refused by name on 1.21.11 (reserve B1397).
- **E8** `tools/coverage-check` and its test green with 1.21.11; `node tools/check-deps/index.ts` green with the older line's pattern.
- **E9** Budgets (section 3) within their shares; the stop lines not raised; first paint holds no older target beyond its identity (ADR 0158 A2).
- **E10** The guide says what 1.21.11 has and lacks; search finds it ("older version", "1.21", "1.21.11"); the changelog; the AI helper's sentence within its length.
- **E11** FX7 to FX10 meet their own exit criteria.

**Decisions** (ADR 0158 D1 to D13; none blocks wave 0):

- **D-a** The spike runs first and alone among the 1.21.11 briefs; its answers amend ADR 0158 (B1371) before wave D1. If OQ11 finds the runtime port far beyond the overlays' size today (36 files a version), the fold names features left out on 1.21.11 rather than stopping the plan. **Folded (B1371):** the port is about twice the estimate; the data-driven traders and GeckoLib are left out on 1.21.11, and the overlay runs as four briefs (ADR 0158 A7).
- **D-b** Packs and the runtime run side by side from wave D1 on: they share no file until B1382 but `packages/terrain/test/vanilla-jar.ts` (B1374's guard, B1378's fix, waves apart).
- **D-c** No new dependency anywhere: the spike's scratch copies download Minecraft, Fabric and GeckoLib jars into the scratchpad only, never into the repository.

**Questions for the user** (ADR 0158's vetoable defaults, built on "yes"; asked with the checks at the close):

1. One older version, 1.21.11, the last of the 1.21 line; 1.21.1 only if you ask (packs only). Right?
2. Packs first, then Fabric mods, in one plan; the packs part may ship before the mods part. Right?
3. 1.21.11 is never where new mods start, is labelled "(older version)" and stays until you say to drop it. Right?
4. Mods move both ways between 1.21.11 and 26.x, down with a report of what cannot come. Right?
5. At first 1.21.11 leaves out Paper plugins, the Java project, Export for Bedrock, Try it's measured blocks and redstone, putting a building in a world, the World designer and (since the spike) GeckoLib models and villager trades made as data. Right?
6. "Anything vanilla can make" is held in full on the current versions; on 1.21.11, what both versions have. Right?
7. The runtime's shared code stays at Java 21 so one source tree serves 1.21.11. Right?
8. `gitlab.com` stays an allowed modpack download host only if a Modrinth page lists it. Right? (FX8 found that Modrinth's server list does not, so it was removed.)

## 3. Rules for every brief below

These add to `docs/HANDOFF.md` "Rules" and "Rules for every brief", which all apply (worktrees in the scratchpad, commits as the user with no credit or trailer lines and ` [skip ci]`, never `git config`, never `git stash`, never push, owner files complete, no loosened tests, `df -h` before building, the clean room).

- **Read first:** root `CLAUDE.md`; this plan's sections 1 to 4 and your brief; [ADR 0158](adr/0158-older-minecraft-versions.md) in full, with its "Amendment after the spike (B1370)" (A1 to A11), which holds where it and D1 to D13 differ; `docs/reference/spikes/b1370/README.md` (the answers your brief names); the ADRs your brief names; the scoped `CLAUDE.md` of the area (`packages/targets/CLAUDE.md` for every target and tools brief, `engine-mod/CLAUDE.md` for every runtime brief); the last DEVLOG entry; section 7.
- **Who runs what:** every brief at the effort its heading names (workers at medium unless named high); a stuck brief is rerun at high effort.
- **Files only the orchestrator edits:** root `CLAUDE.md`, `docs/HANDOFF.md`, `docs/ROADMAP.md`, `docs/DESIGN.md`, the audits (`docs/COVERAGE-AUDIT.md`, `LIVE-VIEW-AUDIT.md`, `ONE-MODE-AUDIT.md`), `docs/adr/`, the scoped `CLAUDE.md` files and this plan. Lines for them go in the report's "Notes for the plan".
- **Version facts** live only in `packages/targets` and `engine-mod/versions/` (`node tools/check-deps/index.ts`); a 1.21.11 fact is verified with date and source in `packages/targets/mc-1.21.11/CHANGES.md` or marked "(verify at implementation)". The spike's facts (data version 4671, Java 21, Loader 0.20.1, Fabric API 0.141.7+1.21.11, Loom `net.fabricmc.fabric-loom-remap` 1.19.3) are cited from its README with its date. Invented test versions: 90 and above for a newer one (`99.0`), and `1.90.1` for an older one (named in `check-deps`' comment by B1372). A literal `1.21.11` outside `packages/targets` and `engine-mod/versions/` carries `msm-allow-version` and a reason.
- **Nothing of Mojang's in the repository**: no jar, class, texture, sound or vanilla data file is committed, bundled or exported; vendored data only through `tools/sync-mcmeta` and `tools/sync-mcdoc`; tests that need the 1.21.11 client jar read Loom's or the launcher's cached copy and skip without it. `javap` signatures only, never a method body (clean room).
- **26.3 and 26.4 byte for byte**: every brief that touches a target, a plugin's lowering, the lowering driver, an exporter or the runtime shows that 26.3's and 26.4's goldens, the `examples/` mirror and the runtime's 974 GameTests a version are unchanged (a moved golden only with the report naming why).
- **Live view (ADR 0119 D1):** no brief adds a kind; each names the existing view that shows its result on 1.21.11 (the preview panel's views over the user's 1.21.11 jar, the live world map, Try it with its older-version line).
- **Findable (ADR 0124 D15):** every new sentence a user sees goes into the report for B1384's search words; B1379 and B1396 add one golden query each for their doors.
- **Plain words:** British English; "(older version)", "not on this older version" and "cannot come" are the plan's words; every new user-facing sentence listed in the report, with each converter's drop and refusal sentences (B1377).
- **Plugin API:** only B1373 edits `packages/plugin-api/src/target.ts`, and it adds every member the amendment names (A8): `support?`, the fifteen `VersionedDataFolderKey` members, `folders.dataRenamed?`, `Target.convertLowered?`, `Target.loadChanges?`, `Target.migrateTo?`, and `migrateFrom`'s documentation for an older target. The version is the next free minor at B1373's merge (1.54.0 if ADRs 0159 to 0162 have taken none); members `@experimental`. A later brief that finds a member's shape wrong stops and reports; it does not edit `target.ts`.
- **An older target in the renderer (A2):** renderer code never imports an older target's package; it reaches an older target through `@msm/targets`' `loadTarget`, and inside an open project synchronously. Node code (tools, tests, main) sees every target as today.
- **Budgets** (stop lines: first paint 5,767,168; renderer 23,907,532; `app.asar` 36,700,160; AI prompt 110,400). Base after wave 0: first paint 5,694,164 (FX9; its −3,564 is not lent), renderer about 23,443,400, `app.asar` about 35,970,000. Each brief that touches the app measures before and after on its own base from an empty `app/out` (`pnpm --filter @msm/app build`, then `node tools/check-size/index.ts`) and stops before crossing a stop line or its share:
  - **First paint:** at most **+9,600 bytes** for the plan (raised by the main session on 2026-12-16 after B1373 measured +2,065, about 1,230 of it the thirty `dataSince` entries the brief required, and B1375 measured +5,264, about 2,813 of it the A3 schema corrections the share did not budget; the stop line is not raised): B1373 2,100 (measured +2,065), B1375 5,300 (measured +5,264) (identity and `folders`: +2,362 measured by the spike), B1379 600, B1381 1,500; every other brief 0.
  - **Renderer (lazy only):** at most **+200 KB**: B1373 3 KB, B1375 100 KB (the lazily loaded target: about 84 KB measured), B1377 30 KB (the converters, in that lazy chunk), B1378 10 KB, B1379 20 KB, B1381 10 KB, B1394 5 KB, B1396 10 KB, B1382 5 KB, B1384 2 KB; FX7 used 1,898 bytes; about 3 KB spare.
  - **`app.asar`:** at most **+500 KB**: B1375 260 KB (main's chunk of the target and its vendored data, one vanilla-mcdoc file shared: about 238 KB measured), B1381 150 KB (the change set's vendored files, gzipped), B1377 10 KB, B1382 15 KB, the rest 15 KB; about 50 KB spare. B1384 builds `dist:dir` once and reports it.
  - **The AI prompt:** B1384 at most +300 characters; every other brief 0.
- **Gradle and servers:** at most two Gradle or server briefs at once (HANDOFF). This plan's: **B1374**, **B1376**, **B1393**, **B1380**, **B1395** (the runtime, one after another), **B1394** (a vanilla 1.21.11 server, a slot only while it runs), **B1382** (Gradle and server), **B1383** (Gradle and server). Section 4 runs at most two at once; a client GameTest run is one at a time per container.
- **Java:** the toolchain stays JDK 25 for building (`export JAVA_HOME=<scratchpad>/jdk25/jdk-25.0.5.1+2`); a 1.21.11 game, server or GameTest run uses Java 21: the spike's scratch Temurin JDK 21 at **`/tmp/claude-0/s/250447040010/scratchpad/jdk21/jdk-21.0.13.1+2`** (if that path is gone, fetch Temurin 21.0.13.1+2 into `<scratchpad>/jdk21/` and name it in the report), CI's `actions/setup-java` with 21 and 25. The shared runtime source compiles at `--release 21` from B1374 on (ADR 0158 D8).
- **Loom's cache:** a brief that builds 1.21.11 leaves a 1.21.11 jar in the shared Gradle cache; `packages/terrain/test/vanilla.test.ts` skips it until B1378 (A9).
- **Tests:** one case an `it`; no golden rewritten without the report naming why it moved; no limit raised and no wait lengthened to make a test pass.

## 4. Waves and the owner of each shared file

At most five briefs at once (memory is shared), at most two of them Gradle or server briefs. A brief starts when its "After" is met and a slot is free, in the order listed. The runtime runs as one chain in one Gradle slot (B1374, B1376, B1393, B1380, B1395, then B1382 and B1383); the packs side runs beside it, with B1394's server check the only other slot user.

| Wave | Briefs (effort; kind) | After | Notes |
|---|---|---|---|
| W0 | B1370 the spike · FX7 · FX8 · FX9 · FX10 | done | Merged: FX10 `f745897c`, FX8 `0eedaa4d`, FX7 `fa9d606c`, FX9 `e33b92f0`, B1370 `1428f900`. |
| W0b | B1371 the spike folded in (orchestrator) | done | This commit. |
| D1 | **B1372** `new-target --older` and `check-deps` (medium) · **B1373** plugin API 1.54.0 and `@msm/targets`' lazy older targets (high) · **B1374** the runtime's build for 1.21.11 (high; Gradle) | B1371 | Three workers, one Gradle slot. |
| D2 | **B1375** `mc-1.21.11` made, verified and wired (high) · **B1376** the overlay, part 1: shared seams, `registry/` and `registry/types/` (high; Gradle) | B1375 after B1372 and B1373; B1376 after B1374 | One Gradle slot. |
| D3 | **B1377** the 1.21.11 formats and the lowered files (high) · **B1378** coverage, the audits' lines and the terrain preview (medium) · **B1379** the app: picker, words, opening an older target, Play without mods (medium) · **B1393** the overlay, part 2: the other packages outside `client/` (high; Gradle) | B1377, B1378, B1379 after B1375; B1393 after B1376 | Four workers, one Gradle slot. |
| D4 | **B1381** the change set and the chain both ways (high) · **B1394** vanilla packs on 1.21.11 and the library's counts (medium; server check) · **B1380** the overlay, part 3: the client packages, `compileJava` green, a server starts (high; Gradle) | B1381 after B1377; B1394 after B1377; B1380 after B1393 | Two slots while B1394's server runs. |
| D5 | **B1396** the move in the app and the library on an older target (medium) · **B1395** the overlay, part 4: GameTests and CI's 1.21.11 leg (high; Gradle) | B1396 after B1379, B1381 and B1394; B1395 after B1380 | One Gradle slot. |
| D6 | **B1382** Fabric mods on 1.21.11 (high; Gradle and server) | B1395, B1379 and B1381 | One slot. |
| D7 | **B1383** parity on 1.21.11 (medium; Gradle and server) | B1382 | One slot. |
| G | **B1384** guide, changelog, search words and the AI helper's sentence (medium) | D5 to D7 merged | |
| C | **B1385** close (orchestrator) | G merged | |

**Shared files and their owners, wave by wave.** A file not listed here is owned by the one brief whose row names it. A brief that finds one of these held by another running brief stops before editing it and reports.

| Shared file | D1 | D2 | D3 | D4 | D5 | D6 and D7 | G |
|---|---|---|---|---|---|---|---|
| `packages/plugin-api/src/target.ts`, `package.json`, `CHANGELOG.md` | B1373 | | | | | | |
| `packages/targets/all/` (`src/`, `package.json`, `tsconfig.json`, `test/`) | B1373 | B1375 | | B1381 (the optional vendored keys filled, the chain's test; named) | | | |
| `packages/targets/mc-26.3/src/target.ts` | B1373 (`folders.dataSince` entries only) | | | B1381 | | | |
| `packages/targets/mc-26.3/` (`src/changes/`, `src/vendored.ts`, `vendor/changes/`, `src/migrate.ts`, `src/removed-ids.ts`, `test/`, `package.json`, `CHANGES.md`) | | | | B1381 | | | |
| `packages/targets/mc-26.4/src/target.ts` | B1373 (`folders.dataSince` entries only) | | | | | | |
| `packages/targets/mc-1.21.11/` (new) | | B1375 | B1377 (`src/formats/`, `target.ts`' `convertLowered`) | B1381 (`src/migrate.ts`, `target.ts`' `migrateFrom` and `migrateTo`) | | B1382 (`target.ts`' `fabric`, `CHANGES.md`) | |
| `tools/new-target/`, `tools/diff-targets/` | B1372 | | | B1381 (`diff-targets` only if the vendored set needs a fix; named) | | | |
| `tools/check-deps/` | B1372 | B1375 (layers line) | | | | B1382 (check 6 with Fabric facts) | |
| `tools/check-project/` | | | | B1381 (the direction) | | | |
| root `tsconfig.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml` | | B1375 | | | | | |
| `packages/schemas/src/msm/vanilla-corrections.ts`, `src/form/normalise.ts`, the schema lookup of `resource:<path>` (file named by B1375) | | B1375 | | | | | |
| `packages/core/src/lowering/` | | | B1377 | | | | |
| `packages/core/src/upgrade/` | | | | B1381 | | | |
| `packages/plugins/*/src/` (refusals by folder), `packages/plugins/*/test/` | | | | B1394 | | | |
| `packages/plugins/library/test/` (the counts on 1.21.11) | | | | B1394 | B1396 | | |
| `packages/exporters/src/vanilla-packs/`, `problem-codes.ts` | | | | B1394 | | | |
| `packages/exporters/src/fabric-content-jar/`, `packages/exporters/test/` | | | | B1394 (vanilla pack goldens only) | | B1382 | |
| `tools/coverage-check/` | | | B1378 | | | | |
| `packages/terrain/src/`, `packages/terrain/test/` | B1374 (`test/vanilla-jar.ts`' guard only) | | B1378 | | | | |
| `app/electron.vite.config.ts` | B1373 (the renderer's alias, only if the export condition does not serve; named) | B1375 (vendored files by content) | | B1381 (only if the vendored change set needs it; named) | | | |
| `app/src/shared/ipc-channels.ts` (`VENDORED_KEYS`), `app/src/main/platform/targets.ts` | | B1375 (only if sharing by content needs it; named) | | B1381 (the change set's keys) | | | |
| `app/src/renderer/src/session/project-session.ts` | | | B1379 (`loadTarget` before a session) | | B1396 (the upgrade notice for an older target, if there; named) | | |
| `app/src/renderer/src/components/wizard/`, `session/version-words.ts`, the status bar's version label, the export dialog's routes | | | B1379 | | B1396 (the wizard's make-and-move-down; named) | B1382 (only if a Fabric line needs words beyond the facts; named) | |
| `app/src/renderer/src/session/upgrade/`, `components/UpgradeTargetDialog.tsx` | | | | | B1396 | | |
| `app/e2e/older-version-path.spec.ts` | | | B1379 | | | | B1384 (words that moved; named) |
| `app/e2e/older-move-path.spec.ts` (new) | | | | | B1396 | | |
| `app/test/search/golden-queries.json` | | | B1379 (one query) | | B1396 (one query) | | B1384 |
| `app/src/main/platform/play.ts`, `test-in-minecraft.ts`, `node-platform.ts`; `packages/interop/src/server/java.ts` | | | B1379 (Java 21 for Play without mods and the local server's search, only if needed; named) | | | B1382 | |
| `engine-mod/build.gradle.kts`, `settings.gradle.kts`, `gradle.properties`, `versions/` | B1374 | | | | | B1382 (`versions/1.21.11.properties` read again) | |
| `engine-mod/src/main/java/`, `src/gametest/` (a call moved behind a seam only) | B1374 (Java 21 level) | B1376 | B1393 | B1380 | B1395 | | |
| `engine-mod/src/mc/26.3/`, `src/mc/26.4/` (a new seam's two implementations), `engine-mod/src/mc/1.21.11/` (new) | | B1376 | B1393 | B1380 | B1395 | | |
| `engine-mod/src/main/resources/msm_runtime.client.mixins.json` and the version-only Mixin plugin | | | | B1380 | | | |
| `engine-mod/parity/` | B1374 (build facts only) | | | | | B1383 | |
| `.github/workflows/ci.yml` | | | | | B1395 (the 1.21.11 leg) | B1383 (parity steps) | |
| `.github/workflows/release.yml`, `app/electron-builder.yml` | | | | | | B1382 | |
| `tools/run-fabric-server/` | | | | | | B1382, then B1383 (fixes only; named) | |
| `docs/guide/`, `CHANGELOG.md`, `docs/site/.vitepress/config.ts`, `packages/ai/src/prompt/` | | | | | | | B1384 |

**Owner files by brief:**

| Brief | Owner files |
|---|---|
| B1370, FX7 to FX10 | Done (section 5). |
| B1372 | `tools/new-target/` (all, tests and README), `tools/diff-targets/` (only if `--older` needs a direction or vendored-output flag; named), `tools/check-deps/index.ts`, `check-deps.test.ts`, its README |
| B1373 | `packages/plugin-api/src/target.ts`, `package.json`, `CHANGELOG.md` and its API report if one is checked in (named); `packages/targets/all/` (`src/index.ts`, the renderer build's module, `package.json` exports, `test/`); `packages/targets/mc-26.3/src/target.ts` and `mc-26.4/src/target.ts` (the fifteen `folders.dataSince` entries only); `app/electron.vite.config.ts` (only the renderer's alias, if the export condition does not serve; named); the renderer workers that import `@msm/targets` (named, only if one needs `loadTarget`) |
| B1374 | `engine-mod/build.gradle.kts`, `settings.gradle.kts`, `gradle.properties` (only a shared fact; named), `versions/26.3.properties`, `26.4.properties`, new `versions/1.21.11.properties`; `engine-mod/parity/build.gradle.kts`, `parity/settings.gradle.kts` (the same facts); `registry/projectile/Projectiles.java` and any other shared source with Java 22 and later syntax (named); `packages/terrain/test/vanilla-jar.ts` (the guard only) |
| B1375 | new `packages/targets/mc-1.21.11/` (made by the tool, then by hand from `VERIFY.md`); `packages/targets/all/` (wiring, the `describe.each` tests); root `tsconfig.json`, `pnpm-workspace.yaml` (if it lists packages), `pnpm-lock.yaml`; `packages/schemas/src/msm/vanilla-corrections.ts` (`until`, the dispatcher-member form), `packages/schemas/src/form/normalise.ts` (only if `until` needs code; named), the schema lookup that honours `folders.dataRenamed` (file named), and their tests; `tools/check-deps/layers.json`; `app/electron.vite.config.ts` (vendored files written once by content) and `app/src/main/platform/targets.ts` (only if `readVendored` needs it; named) |
| B1376 | `engine-mod/src/mc/1.21.11/java/` (new); `engine-mod/src/main/java/` (a call moved behind a seam only; each named); `engine-mod/src/mc/26.3/java/` and `26.4/java/` (each new seam's two implementations; named) |
| B1377 | new `packages/targets/mc-1.21.11/src/formats/` and its tests; `mc-1.21.11/src/target.ts` (the `convertLowered` line); `packages/core/src/lowering/` (`lower-project.ts`, `lower-project-async.ts`: renamed paths and `convertLowered`) and its tests |
| B1378 | `tools/coverage-check/reasons.json`, its test and README; `packages/terrain/src/` (1.21's names, the End; named) and `test/` (a 1.21.11 case that skips without the jar; B1374's guard taken out); `app/src/renderer/src/liveviews/` (only a view that reads a fact 1.21.11 lacks; named) |
| B1379 | `app/src/renderer/src/components/wizard/wizard-model.ts`, `StarterWizard.tsx`; `app/src/renderer/src/session/version-words.ts`; `session/project-session.ts` (`loadTarget` before a session only); the status bar's version label and the export dialog's routes (files named); Try it's one older-version line (file named); `app/src/main/platform/play.ts` and `packages/interop/src/server/java.ts` (only for Java 21; named); new `app/e2e/older-version-path.spec.ts`; `app/test/` units; `app/test/search/golden-queries.json` (one query) |
| B1393 | `engine-mod/src/mc/1.21.11/java/`; `engine-mod/src/main/java/` (a call behind a seam only; named); `engine-mod/src/mc/26.3/java/`, `26.4/java/` (new seams' implementations; named) |
| B1380 | `engine-mod/src/mc/1.21.11/java/` (the client seams); `engine-mod/src/main/java/` `client/` packages (a call behind a seam only; named); `engine-mod/src/mc/26.3/`, `26.4/` (new seams' implementations; named); the client Mixin configuration and the version-only Mixin plugin (named) |
| B1381 | `packages/targets/mc-26.3/` (`target.ts`' `previous` and `loadChanges`; `src/changes/`, `src/vendored.ts`, `vendor/changes/`, `src/migrate.ts`, `src/removed-ids.ts`; `test/changes.test.ts`, `test/migrate.test.ts`; `package.json`; `CHANGES.md`); `packages/targets/mc-1.21.11/src/migrate.ts` (new) and `target.ts`' `migrateFrom` and `migrateTo` lines; `packages/targets/all/` (the vendored keys filled, the chain's test); `packages/core/src/upgrade/` and tests; `tools/check-project/`; `tools/diff-targets/` (fix only; named); `app/src/shared/ipc-channels.ts` (`VENDORED_KEYS`) and `app/src/main/platform/targets.ts` (the optional keys) |
| B1394 | `packages/plugins/*/src/` where a kind refuses by folder (each named), `packages/plugins/*/test/` (1.21.11 cases), new `packages/plugins/library/test/older-target.test.ts` (the counts), `packages/exporters/src/vanilla-packs/`, `problem-codes.ts`, `packages/exporters/test/` (1.21.11 pack goldens) |
| B1395 | `engine-mod/src/mc/1.21.11/gametest/`, `engine-mod/src/gametest/` (a call behind a seam only; named), `engine-mod/src/mc/26.3/`, `26.4/` (new seams' implementations; named), the left-out list the build reads (new; named), `.github/workflows/ci.yml` (the 1.21.11 leg) |
| B1396 | `app/src/renderer/src/session/upgrade/`, `components/UpgradeTargetDialog.tsx`; `session/project-session.ts` (the upgrade notice for an older target, if there; named); the wizard's make-and-move-down (files named); new `app/e2e/older-move-path.spec.ts`; `app/test/` units; `app/test/search/golden-queries.json` (one query); `packages/plugins/library/test/older-target.test.ts` (the counts after the move down) |
| B1382 | `packages/targets/mc-1.21.11/src/target.ts` (`fabric`), `mc-1.21.11/CHANGES.md`; `engine-mod/versions/1.21.11.properties`; `tools/check-deps/` (check 6); `packages/exporters/src/fabric-content-jar/` (only if needed; named) and the 1.21.11 content jar golden; `app/src/main/platform/node-platform.ts`, `play.ts`, `test-in-minecraft.ts` (only where the runtime jar or Java 21 is chosen; named); `app/electron-builder.yml`; `.github/workflows/release.yml`; `tools/run-fabric-server/` (Java 21 for 1.21.11) |
| B1383 | new `engine-mod/parity/src/mc/1.21.11/`; `engine-mod/parity/` (a seam move only; named); `.github/workflows/ci.yml` (parity steps on 1.21.11); `tools/run-fabric-server/` (fixes only; named); the fixtures' READMEs (counts on 1.21.11) |
| B1384 | `docs/guide/` (`targets.md` with its "Moving to a newer Minecraft", a new `older-versions.md` or a section of `targets.md` (named), `getting-started.md`, `playing-and-testing.md`), `docs/site/.vitepress/config.ts` (if a page is added), `CHANGELOG.md` `[Unreleased]`, `app/test/search/golden-queries.json`, the search words' files (named), `packages/ai/src/prompt/` (one sentence) and the prompt's truth tests, any e2e spec whose words moved (named) |

## 5. The briefs

### B1370 The spike: 1.21.11, data and runtime (wave W0; high; Gradle and server; done, `1428f900`)

- **Purpose:** answer ADR 0158 OQ1 to OQ17 with evidence before any 1.21.11 code is written.
- **Read first:** ADR 0158 in full; ADR 0136 "Close (B827)" (the seven steps and F3, F7, F10, F11); ADR 0149 D1 to D3; ADR 0157 D1 and D2; ADR 0038; `packages/targets/CLAUDE.md`; `tools/new-target/README.md`; `tools/sync-mcmeta`, `tools/sync-mcdoc`, `tools/diff-targets`; `engine-mod/CLAUDE.md` and `build.gradle.kts`; section 1 of this plan.
- **Owner files:** `docs/reference/spikes/b1370/` only. Everything else in scratch copies (`<scratchpad>/b1370/`): a copy of the repository for the scratch target, a copy of `engine-mod` for the scratch build, downloaded jars and vanilla data. Nothing else in the repository changes.
- **Work (data side):**
  1. OQ1, OQ2: read Mojang's version manifest and 1.21.11's version JSON (data version, `javaVersion.majorVersion`); run `tools/sync-mcmeta --version 1.21.11` and `--only versions` into the scratch copy; note what the tool needed.
  2. OQ3: build vanilla-mcdoc with `tools/sync-mcdoc` at the newest commit and at the last commit before the first `#[since="26.1"]` gate (named with its date); with `@msm/schemas` gated at `1.21.11`, validate every JSON file of mcmeta's `1.21.11-data` (or the 1.21.11 client jar's data, read in place); count errors per pin by schema and list each in-place edit that needs an `until` correction.
  3. OQ4, OQ5: `tools/new-target --from mc-26.3 --version 1.21.11 --dry-run --out <scratch>`: what it does and fails at; the derived facts; `tools/diff-targets` from the scratch 1.21.11 target to `mc-26.3` (changes, manual, additions, vanilla files, bytes); folders and registries added, removed and renamed.
  4. OQ6: with the scratch target wired into a scratch `@msm/targets`, lower and validate every library starter and example on it (as `tools/check-project` does): counts and failures by kind and reason.
  5. OQ7: export `fixtures/sample-datapack` and `sample-resourcepack` for the scratch target; start a 1.21.11 vanilla server on Java 21 with the data pack; `/datapack list` and the log; the client check is the user's.
  6. OQ8: from an empty `app/out` in the scratch copy, measure first paint, the renderer and `app.asar` with the third target wired; with the change set of step 3 imported by `mc-26.3`; with one vanilla-mcdoc file shared by content.
  7. OQ9: `@msm/terrain`'s live map over 1.21.11's worldgen data from the cached client jar (the jar's data read in place): does it draw, what is approximate.
- **Work (runtime side):**
  8. OQ10: Fabric Loader, Fabric API (Modrinth's builds whose `game_versions` name 1.21.11), the remapping Loom plugin id and version that support 1.21.11 with Gradle 9.8.2, `officialMojangMappings()`.
  9. OQ11, OQ13: in a scratch copy of `engine-mod`, add `versions/1.21.11.properties` and the build switches, start the overlay as a copy of `src/mc/26.3/`, compile `--release 21`: count the errors by package and kind; for each Mixin, its target class and method on 1.21.11 (`javap`); estimate the overlay; recommend D8's choice with the features to leave out, if any.
  10. OQ12: Fabric's GameTest API on 1.21.11 against the runtime's GameTests; whether `runGameTest` and `runClientGameTest` start.
  11. OQ14 to OQ17: GeckoLib on Modrinth for 1.21.11 (and the bridge's compile); Java 21 for the instance and the jar (`target.java`); `tools/run-fabric-server` on 1.21.11; Paper's Fill for 1.21.11's builds and their channel.
- **Exit criteria:** `docs/reference/spikes/b1370/README.md` with each OQ answered (sources, dates, commands, numbers), the recommendations for D5, D6, D7's lazy hook, D8 and D12, and the briefs below that the answers move; result files small and free of Mojang data; nothing else in the repository changed; scratch builds deleted.
- **Out of scope:** writing the target or the overlay for real.

### FX7 Change this mod's listing for a Modrinth-pinned base (wave W0; medium; S; done, `fa9d606c`)

- **Purpose:** ADR 0151 F31: an add-on whose base is a Modrinth pin shows the mod's listing on its page, as an `original/` base does.
- **Read first:** ADR 0151 D11, R2, F17 and F31; section 1 C7; `whats-in-mod/parts/add-on.part.tsx`; `bring-in/changed-jar-plan.ts` (`baseOf`, `PINNED_BASE_NOT_THE_SAME`); B1350's commit `9cdabdc0`.
- **Owner files:** the FX7 row of section 4.
- **Work:** export the base resolver from `changed-jar-plan.ts` (renamed if clearer; no behaviour change). In `useBase`, a pinned base shows one plain line and a button ("List <mod> from Modrinth" or a better sentence, listed in the report); on the press only (no network before it), the base is fetched or taken from the download cache by the resolver, its SHA-512 checked, opened as `{ type: 'download', sha512, fileName }`, and listed as an `original/` base is; a failed download or a wrong hash says so in a plain sentence and shows no listing. The `original/` path is unchanged.
- **Exit criteria:** a new test of the add-on part over a made-up pinned base served by a test double: the button and no listing before the press, the listing after, a wrong hash refused, no network; an `original/` add-on as before; the changed-copy tests unchanged; typecheck, lint; check-size (first paint 0, renderer within 3 KB).
- **Out of scope:** **Change this mod** writing a pinned base (F31's second half); F30.

### FX8 `gitlab.com` among the modpack download hosts (wave W0; medium; S; done, `0eedaa4d`)

- **Purpose:** ADR 0151 F20, on ADR 0158's vetoable default 8.
- **Read first:** ADR 0151 R3, F20; section 1 C8; B1352's DEVLOG entry (what it tried).
- **Owner files:** the FX8 row of section 4.
- **Work:** read once, read-only and with no key: Modrinth's format page (`support.modrinth.com/en/articles/8802351-modrinth-modpack-format-mrpack`), `docs.modrinth.com`, and Modrinth's server source on GitHub (`WHITELISTED_MODPACK_DOMAINS`). If a Modrinth page or source lists `gitlab.com`: keep it, quote the list with the date and source in the comment, and remove "(verify at implementation)". If none does: remove `gitlab.com`, the comment saying why with the date; a modpack file from it is then planned as a file from another host (the existing path, its sentence unchanged unless it names the hosts), and `modpacks.md`'s host line follows.
- **Exit criteria:** the sources read (URL, answer, date) in the report; the interop tests for the host list (kept or removed, with a file from `gitlab.com` planned accordingly); `bring-in-more-path` unchanged and green once; typecheck, lint, check-deps.
- **Out of scope:** other hosts.

### FX9 More `@msm/interop` folders free of side effects in the renderer (wave W0; medium; done, `e33b92f0`)

- **Purpose:** ADR 0151 F34: first paint lower, as B1354 did for `packs/`.
- **Read first:** ADR 0126 D2 and D4; B1354's commit `47fe0801` and DEVLOG entry; `app/electron.vite.config.ts` (`RENDERER_SIDE_EFFECTS`); `packages/interop/src/index.ts` and each folder's `index.ts`.
- **Owner files:** the FX9 row of section 4.
- **Work:** for each folder the renderer's build reaches through the `@msm/interop` barrel, check that every module only declares constants, types, functions and classes (no top-level call with an effect, no registration, no global write); measure first paint from an empty `app/out` with that folder added to `RENDERER_SIDE_EFFECTS` (with B1354's comment style); keep only the folders whose entry lowers first paint, each with its bytes in the comment.
- **Exit criteria:** first paint lower than the brief's base (each kept folder's bytes in the report; a folder that saves nothing is not added); the tests of the features the kept folders serve (named) and `pnpm --filter @msm/app smoke` green; typecheck, lint, check-deps.
- **Out of scope:** splitting modules or moving code.

### FX10 The search golden report regenerated (wave W0; medium; S; done, `f745897c`)

- **Purpose:** ADR 0151 F35.
- **Read first:** `docs/reference/search-golden-report.md` (its scoring and its sections since B666); `app/test/search/golden.test.ts`, `golden-runner.ts`.
- **Owner files:** the FX10 row of section 4.
- **Work:** run `GOLDEN_REPORT=<scratch file> pnpm --filter @msm/app exec vitest run test/search/golden.test.ts`; add a section "At the 1.5.38 build (FX10, 2026-12-15)" with the per-configuration tables (mc-26.3 and the mc-26.4 release, both names settings, empty and sample mod), the bars, what still misses, and the queries added since the last section (by brief, from `git log` of `golden-queries.json`); correct the header's target line (26.4 is the release).
- **Exit criteria:** the report's numbers equal the run's (the command and its output file named); every bar met or each miss named; no code, query or expectation changed.
- **Out of scope:** search ranking or words.

### B1371 The spike folded in (wave W0b; orchestrator; done)

ADR 0158's "Amendment after the spike (B1370)": the answers in brief (OQ1 to OQ17) and A1 to A11 (identity as measured; an older target in first paint by its identity only, the rest loaded on first use; vanilla-mcdoc `c70c29dd` shared by content with two `until` corrections; `pack.mcmeta` unchanged, the fifteen folder keys and `folders.dataRenamed`; the format differences as converters in the older target with `convertLowered`; the change set as vendored data with `loadChanges`, the direction check, `migrateTo`; the runtime as a port with the traders and GeckoLib left out, in four briefs; plugin API 1.54.0's members; budgets as shared; `new-target --older` as found). Sections 1 to 7 of this plan rewritten where the answers moved them: new briefs B1393 to B1396 and reserve B1397.

### B1372 `tools/new-target --older`, and `check-deps` for the older line (wave D1; medium)

- **Purpose:** ADR 0158 D13 as A11 amends it.
- **Read first:** ADR 0158 D7, D13, A1, A2, A6 and A11; ADR 0136 D11, F7 to F11, F16; the spike's README, OQ2 and OQ4; `tools/new-target/README.md` and its tests; `tools/check-deps/index.ts` (`VERSION_FACT`, `ALLOW_MARKER`, `CONVERSION_FACT`, check 6) and tests.
- **Owner files:** the B1372 row of section 4.
- **Work:**
  1. `--older` with `--from <the oldest current target> --version <v>`: the new target with `previous` none and `support: 'older'`; `java` from the version JSON's `javaVersion.majorVersion` (21 for 1.21.11); `vendor/mcmeta/versions.json` from `sync-mcmeta --only versions --version <v>`, never the source target's copy (OQ2); `src/identity.ts` (`id`, `mcVersion`, `channel`, `support`, `dataVersion`, `java`, `packFormats`, `folders`, plain data) and `package.json`'s `./identity` export, with `target.ts` spreading it (A2); every optional fact the source target measured left out, each with a `VERIFY.md` line naming its feature and reserve (`redstone`, `worldgen.designer`, `paper`, `geckolib`, `fabric`, `loadJavaProject` and `src/java-project/`, `loadBuildingFacts`, `loadConversionFacts`, `loadBedrockAddonFacts`, `loadPreviewFacts`, `dispenseBehaviours` and anything else measured; the tool lists them from the source's `target.ts`, not from a hand list); the Fabric draft's Loom from the `net.fabricmc.fabric-loom-remap` marker, written into `VERIFY.md` for B1382 only.
  2. The change set runs **from the older target to the oldest current one** (OQ4 found it the wrong way) and is written as that target's vendored data (A6): `vendor/changes/generated.json`, `generated.vanilla-files.json`, `generated.additions.json`, `CHANGES-draft.md` in the oldest current target's folder, with a `VERIFY.md` section naming the hand steps B1381 takes (`curated.ts`, `index.ts`, `vendored.ts`, `migrate.ts`, `removed-ids.ts`, `previous`, `loadChanges`). `--dry-run` as today; `--check` lists an older line's patch releases (none expected for 1.21).
  3. `check-deps`: `VERSION_FACT` catches `'1.21.11'`, `"1.21.11"` and `mc-1.21.11` (an older Minecraft release written as a string or an id), not the plugin API's `x.y.0`, Bedrock's three-digit patches (`1.21.130`) or Blockbench's format numbers (each a test); `1.90.1` named in the comment as the invented older test version; `msm-allow-version` honoured as today.
- **Exit criteria:** the tool's tests with a fixture older target (made from the repository's oldest target with planted changes, as the existing tests do), including the direction of the change set, the left-out facts and `identity.ts`; a dry run of the real `--older --from mc-26.3 --version 1.21.11` into a temporary folder succeeding (its summary in the report: derived facts, left-out facts, the change set's counts against OQ4's 2,041; nothing written into the repository); `check-deps`' tests and `node tools/check-deps/index.ts` green on the repository; `pnpm --filter @msm/tools test`; typecheck, lint.
- **Out of scope:** making the real target (B1375); the change set's curated half (B1381).

### B1373 Plugin API 1.54.0 and `@msm/targets`' lazy older targets (wave D1; high)

- **Purpose:** ADR 0158 D3, D6 and the amendment's A2, A4, A5, A6 and A8: every plugin API member the plan needs, and the architecture that keeps an older target out of first paint.
- **Read first:** ADR 0158 D3, D6, D7 and A2 to A8 in full; `packages/plugin-api/CLAUDE.md`; `packages/plugin-api/src/target.ts` (`DataFolderKey`, `VersionedDataFolderKey`, `folders.dataSince`, `TargetFacts.changes`, `Target.migrateFrom`, `previous`); `packages/targets/all/src/index.ts` and tests; `app/electron.vite.config.ts` (how the renderer resolves workspace packages; `msm:drop-vendored-data-from-renderer`); `tools/check-size`; ADR 0126 D4 (lazy renderer code).
- **Owner files:** the B1373 row of section 4.
- **Work:**
  1. Plugin API (the next free minor, 1.54.0 if free; every member `@experimental` with its doc as the ADR words it): `TargetFacts.support?: 'older'`; the fifteen `VersionedDataFolderKey` members of OQ5 (the twelve `DataFolderKey` members stay in `DataFolderKey`; the three under `worldgen/` keyed so a `dataSince` value stays one path segment; the doc says what a key in both unions means, A4); `folders.dataRenamed?` (a current path under `data/<ns>/` to this target's); `Target.convertLowered?(files)` answering the converted files and the problems of anything dropped or refused (A5; reuse the API's existing output file and problem types); `Target.loadChanges?(readJson)` (A6; a target has `changes` or `loadChanges`); `Target.migrateTo?(next, project): MigrationReport`; `migrateFrom`'s doc for an older target's move down; the changelog with no migration note (nothing breaks) and the API report.
  2. mc-26.3's and mc-26.4's `folders.dataSince` gain the fifteen entries (the folder names their games read); nothing else in either target; their goldens and the examples' mirror unchanged.
  3. `@msm/targets` (A2): `TargetIdentity` (`Pick` of the facts the identity module carries); `targetChoices`; `loadTarget(id)` (cached; at once for a loaded target); `defaultTargetId` the first `release` target that is not `support: 'older'`; `targetFacts()` strips `convertLowered`, `loadChanges` and `migrateTo` as it strips `migrateFrom`; the optional vendored keys of `TargetBundle.vendored` for a change set (A6; names chosen here, filled by B1381). The **complete** build (`src/index.ts`) imports every target statically; the **renderer** build imports current targets statically and older targets' `./identity` only, their full modules with `import()`, its `builtInTargets` (a live binding), `releaseTargets`, `targetById` and `targetFacts` answering the loaded targets. Choose and prove the selector: a package export condition the renderer's Vite build and its workers resolve and vitest's Node runs do not, or failing that the renderer's alias in `app/electron.vite.config.ts` (named). A test that the two builds export the same names; tests with a made-up older target (`1.90.1`, `support: 'older'`, its identity module and a full module): never the default, sorted last, absent from the renderer build's `builtInTargets` until `loadTarget`, present after.
  4. List in the report every renderer and worker site that resolves a target id from outside an open project (for B1379 and B1396), and fix any worker that imports `@msm/targets` and would need an older target (named).
- **Exit criteria:** plugin API tests and the API report; `@msm/targets`' tests on both builds; `pnpm --filter "@msm/target-*" test` with 26.3's and 26.4's goldens unchanged; every built-in plugin still declaring `^1.0.0` builds; a renderer build proving the selector (the made-up older target's full module in a lazy chunk, not in first paint; named how it was checked); `pnpm typecheck`, lint, check-deps; check-size (first paint within 800 bytes, renderer within 3 KB).
- **Out of scope:** the real target (B1375); the converters (B1377); the change set (B1381); the app's calls to `loadTarget` (B1379, B1396).

### B1374 The runtime's build for 1.21.11 (wave D1; high; Gradle)

- **Purpose:** ADR 0158 D8's build half as A7 amends it: one tree that builds for 26.3, 26.4 and 1.21.11.
- **Read first:** ADR 0158 D8 and A7; the spike's README, OQ10, OQ11 and OQ15; ADR 0038; `engine-mod/CLAUDE.md`; `build.gradle.kts`, `settings.gradle.kts`, `gradle.properties`, `versions/`; `parity/`'s build files; how `-PwithoutGeckolib` leaves the bridge out.
- **Owner files:** the B1374 row of section 4.
- **Work:**
  1. `versions/<mc>.properties` gain `java_release`, `loom_plugin` and `loom_version` (26.x: `25`, `net.fabricmc.fabric-loom`, the pinned version, as today); new `versions/1.21.11.properties` from the spike's answers with source and date (`java_release=21`, `loom_plugin=net.fabricmc.fabric-loom-remap`, `loom_version=1.19.3`, Loader 0.20.1, Fabric API 0.141.7+1.21.11, `minecraft_dependency` as Fabric reads a release range, no GeckoLib).
  2. `settings.gradle.kts` chooses the plugin id from the properties (a Kotlin `plugins {}` block cannot take a variable); `build.gradle.kts` reaches Loom's extension by type, sets `options.release` from `java_release`, and only under the remapping plugin adds `mappings(loom.officialMojangMappings())` and the `mod*` configurations; a version with no GeckoLib leaves the bridge out as `-PwithoutGeckolib` does (A7). The parity build reads the same facts.
  3. Shared code at the Java 21 level: `Projectiles.java`'s three `case ... _ ->` named, behaviour unchanged, and any other Java 22 and later syntax found (named).
  4. `packages/terrain/test/vanilla-jar.ts`: `loomJars()` leaves out the folder `1.21.11` (with `msm-allow-version` and a line naming B1378, which takes it out), so the End case does not fail on a shared Loom cache (A9).
- **Exit criteria:** `./gradlew build` and `-Pmc=26.4` green with every required GameTest (974 each), `-PwithoutGeckolib` once; `./gradlew -Pmc=1.21.11 compileJava` with the JDK 25 toolchain reaches the compiler and fails only with the spike's classes of error (Loom's setup, mappings and dependencies resolved; the count in the report against 588 less the GeckoLib bridge's 115); `./gradlew -p parity build` on both 26.x versions; `pnpm --filter @msm/terrain test` green with a 1.21.11 jar in the cache; `node tools/check-deps/index.ts` (check 6 has no 1.21.11 target yet; if it needs an entry, the note goes to B1375).
- **Out of scope:** the overlay (B1376 on); CI (B1395).

### B1375 `mc-1.21.11` made, verified and wired (wave D2; high)

- **Purpose:** ADR 0158 D1, D3, D5, D6 and D11's facts as A1 to A4 amend them: the packs half's target, in first paint by its identity only.
- **Read first:** ADR 0158 and its amendment in full; `packages/targets/CLAUDE.md`; ADR 0136 "Close (B827)" steps 1 to 7; ADR 0149 D1 and D2 (the worked example); B1372's and B1373's reports; the spike's README (OQ1 to OQ5, OQ8, OQ9) and `measured.json`.
- **Owner files:** the B1375 row of section 4.
- **Work:**
  1. `node tools/new-target/index.ts --from mc-26.3 --version 1.21.11 --older` (dry run first) with the vanilla-mcdoc pin `c70c29dd` (A3). The change set it writes into `mc-26.3/vendor/changes/` is **not** committed by this brief (it is B1381's); the brief commits only the new target and keeps the tool's output for B1381 in its report (path and counts).
  2. Work through `VERIFY.md`: every hand-verified fact read again for 1.21.11 and recorded in `mc-1.21.11/CHANGES.md` with date and source, or left out with its feature (A1; ADR 0158 D9 as A9 amends it: no `paper`, `loadJavaProject`, `loadBedrockAddonFacts`, `loadPreviewFacts`, `redstone`, `loadBuildingFacts`, `worldgen.designer`, `geckolib`, `dispenseBehaviours`; no `fabric` until B1382; `loadConversionFacts` only if version-free); `support: 'older'`, data version 4671, `java` 21; `folders.dataSince` without the fifteen keys; `folders.dataRenamed` with the two worldgen folders and their tag folders, each verified against 1.21.11's data; `worldgen.terrainPreview` derived and pinned against the cached 1.21.11 client jar as `all/test/terrain-preview.test.ts` pins 26.x's (its data folders name `configured_feature` and `configured_carver`); `loadPackHistory` (the same file as the other targets); `src/identity.ts` and the `./identity` export as B1372's tool wrote them.
  3. Wire it through B1373's mechanism: `@msm/targets`' complete build imports it, the renderer build only its identity; the tsconfig references, the workspace, `check-deps`' layers line; the real-data tests of `all/test/` (`schemas-load`, `schema-coverage` with zero unsupported nodes, `validate-loot`, `validate-item-definition`, `mcfunction*`) pass on it.
  4. Schemas (A3): `vanilla-corrections.ts` gains `until` beside `since`, and a dispatcher-member correction form; the 17 feature types of `minecraft:feature_config` until 26.3 and `category` on the 11 `crafting_special_*` recipe types until 26.3, each a test on 1.21.11 and both 26.x targets; the schema lookup of `resource:<path>` at a target honours `folders.dataRenamed` (file named), so a `minecraft:worldgen/feature` element finds `worldgen/configured_feature`'s schema on 1.21.11.
  5. One vanilla-mcdoc file shared (A3): the repository keeps the target's own copy; the main build writes a vendored file once by content and `readVendored` finds it for both targets (named); a test that two targets with equal bytes share one emitted file and unequal bytes get two.
- **Exit criteria:** `pnpm --filter "@msm/target-*" test` with the new target; `all/test/` on three targets; schemas, plugins and exporters tests with 26.3's and 26.4's goldens unchanged (the 1.21.11 cases are B1377's and B1394's); `node tools/check-deps/index.ts`; `node tools/coverage-check/index.ts` run and its rows for 1.21.11 handed to B1378 (the tool may fail until then; named); typecheck, lint; check-size from an empty `app/out` (first paint within 3,000 bytes, renderer within 100 KB, `app.asar` or `app/out/main` within 260 KB; the shared vanilla-mcdoc file's saving named).
- **Out of scope:** the converters and the lowering driver (B1377); kinds refusing by folder (B1394); the app's words and `loadTarget` calls (B1379); the change set into 26.3 (B1381).

### B1376 The runtime's 1.21.11 overlay, part 1: shared seams, `registry/` and `registry/types/` (wave D2; high; Gradle)

- **Purpose:** ADR 0158 D8 as A7 amends it: the seams every later part stands on, and the two largest packages.
- **Read first:** ADR 0158 D8 and A7; `engine-mod/CLAUDE.md` (seams, the clean room); `engine-mod/src/mc/26.3/` and `26.4/` (every seam); the spike's `runtime-errors.txt` and OQ11; B1374's report.
- **Owner files:** the B1376 row of section 4.
- **Work:** `engine-mod/src/mc/1.21.11/java/` starting from an implementation of every existing seam; the 1.21.11 versions of the nine 26.3 overlay main files that fail (HUD, container screens, `ScreenDraw`, `Leaves`, `PoiTypes`, `RecordingOps`, `ArgumentTypes`, `VanillaPairs`, `TreeGrowers`); new seams for the 26.x-only classes used across the tree (`EntityTypes`, `BonemealSource`, `ContainerInput`, `ItemStackTemplate`, `POPPED`, `Bucketable`, `BlockTintSource`, `BlockTransformer`, `CauldronInteractions` and any other the errors name) and for Fabric API's renamed modules (`creativetab.v1`, `menu.v1`, `ServerEntityLevelChangeEvents`, `ExtendedMenuType`), each with its 26.3 and 26.4 implementations moving the existing code unchanged; then `registry/` and `registry/types/` (231 errors). The data-driven traders behind a seam whose 1.21.11 side logs the feature as left out (A7). `javap` of the 1.21.11 jar as Loom maps it for signatures only.
- **Exit criteria:** `./gradlew -Pmc=1.21.11 compileJava` output (javac's `-Xmaxerrs` raised, as the spike did) with no error in `registry/` (top level) and `registry/types/`, the remaining count by package in the report; `./gradlew build` and `-Pmc=26.4` unchanged (974 GameTests each); the seams added (names) and the overlay's size (files, lines) against the spike's estimate.
- **Out of scope:** the other packages (B1393, B1380); GameTests (B1395).

### B1377 The 1.21.11 formats and the lowered files (wave D3; high)

- **Purpose:** ADR 0158 D2 and D6 as A4 and A5 amend them: every 26.x format 1.21.11 reads differently is converted, dropped with a sentence or refused with a sentence, in the older target; the plugins stay version-free.
- **Read first:** ADR 0158 D2, D6, A4 and A5; the spike's `library-on-1.21.11.txt` and OQ6; `packages/core/src/lowering/` (`lower-project.ts`, `lower-project-async.ts`); `packages/targets/migrate/` (how a migration's table reads); `packages/core/CLAUDE.md`; B1373's and B1375's reports.
- **Owner files:** the B1377 row of section 4.
- **Work:**
  1. `packages/targets/mc-1.21.11/src/formats/`: for each line of `library-on-1.21.11.txt` that is a format difference (not a missing folder, which B1394 refuses), a pair of converters, down (26.x to 1.21.11) and up (the inverse, for B1381), classified **converted**, **dropped with a sentence** or **refused with a sentence** as A5 lists; each converter leaves a file already in the target's shape unchanged; the shapes read from both pinned vanilla-mcdoc builds (26.3's `0ca060a4` and `c70c29dd` gated at 1.21.11), never from Mojang's files. The classification table (format, direction, class, sentence) in the report and in the folder's README.
  2. `convertLowered` on mc-1.21.11 over the down converters, with the problems of every drop and refusal in plain words.
  3. `@msm/core`'s lowering driver: on a target with `folders.dataRenamed` or `convertLowered`, renamed paths and then the converted files, after lowering and before validation, the live views and the exporters; nothing on a target without them.
  4. Tests: each converter on made-up MSM inputs (no Mojang data), down and up, the identity case, the round trip where the class is "converted"; the driver on a made-up older target; `tools/check-project --target mc-1.21.11` over the `examples/` mirror before and after, counted by project and by message (the counts in the report; B1394 pins them).
- **Exit criteria:** the tests above; `pnpm --filter @msm/core test`, `pnpm --filter "@msm/target-*" test`; plugins' and exporters' tests with 26.3's and 26.4's goldens and the `examples/` mirror unchanged; the check-project counts (the spike's 97 of 193 as the base); typecheck, lint, check-deps; check-size (renderer within 30 KB, `app.asar` within 10 KB, first paint 0: the converters must be in the lazily loaded target's chunk, named how it was checked).
- **Out of scope:** kinds whose folder is missing (B1394); moving a mod (B1381); the up converters' use (B1381).

### B1378 Coverage, the audits' lines and the terrain preview on 1.21.11 (wave D3; medium)

- **Purpose:** ADR 0158 D10 and D11 as A4 and A9 amend them.
- **Read first:** ADR 0158 D10, D11, A4, A9; the spike's OQ5 and OQ9; `tools/coverage-check/README.md`; `docs/COVERAGE-AUDIT.md` section 1; `docs/LIVE-VIEW-AUDIT.md`; `packages/terrain/CLAUDE.md`; B1375's report.
- **Owner files:** the B1378 row of section 4.
- **Work:** `reasons.json` lines for every 1.21.11 row without a kind (1.21.11's code registries such as `block_type` and `loot_number_provider_type` with ordinary reasons; no "older-only content" line, OQ5, unless the tool finds one, which is a finding); `@msm/terrain`: the walker and pre-pass learn 1.21's names (the noise settings' `aquifers_enabled`, `ore_veins_enabled`, `surface_rule`, the router's fields, `noise.amplitudes` and `firstOctave`, and the density function types `flat_cache`, `cache_once`, `cache_2d`, `y_clamped_gradient`, `invert`, `shifted_noise`, `weird_scaled_sampler`, `end_islands`) and the End draws its ground; B1374's guard in `test/vanilla-jar.ts` taken out; a 1.21.11 case that skips without the jar; the live views that read a fact 1.21.11 lacks show their older-version line instead of failing (named). The audits' new sections as lines in the report for the close.
- **Exit criteria:** `node tools/coverage-check/index.ts` exit 0 and its test; the terrain tests with a 1.21.11 jar in the cache, all 11 vanilla cases green on 1.21.11 and the 26.x cases unchanged (the map drawn for one seed, approximate parts named); typecheck, lint; check-size (renderer within 10 KB).
- **Out of scope:** the audit files themselves (orchestrator); a terrain parity fixture on 1.21.11 (a finding for the close).

### B1379 The app: the picker, the words, opening an older target, Play without mods (wave D3; medium)

- **Purpose:** ADR 0158 D3, D9 and A2: the user sees 1.21.11 as an older version, knows what it lacks before choosing, and a 1.21.11 project opens.
- **Read first:** ADR 0158 D3, D9, D11, A2, A4, A7 and A9; ADR 0149 D5 as built; `wizard-model.ts` (`targetLabel`, `NOT_YET_THINGS`, `notYetLines`), `StarterWizard.tsx`, `session/version-words.ts`, `session/project-session.ts`; B1373's report (the sites that resolve a target id); Play without mods (ADR 0084, 1.5.11); the spike's OQ15; `app/CLAUDE.md`.
- **Owner files:** the B1379 row of section 4.
- **Work:** the picker lists `targetChoices`; choosing an older version calls `loadTarget` before its lines are read; opening a project awaits `loadTarget` for its target before the session is made, and a target that fails to load is said in words; `targetLabel` adds "(older version)" for `support: 'older'`; `NOT_YET_THINGS` grows to D9's table as A9 amends it (GeckoLib models from `geckolib`), each read from its fact, with the older wording "<thing>: not on this older version"; the status bar and the export dialog name the version the same way; the export dialog's Fabric route says it is not on 1.21.11 until `fabric` exists; `version-words.ts` names the version that has a refused thing on an older target; Try it's one line on an older target (D11); Play without mods on 1.21.11 on Java 21 from `target.java`, and the local server's Java search knowing `java-runtime-delta` (`packages/interop/src/server/java.ts`), each fixed only if not already right (named). e2e `older-version-path`: New project on 1.21.11, the picker's lines, a data pack made and exported, Play without mods started through the e2e launch stub, the export dialog's Fabric line, the project reopened.
- **Exit criteria:** the wizard model's tests (lines from facts on a made-up older target, unchanged on 26.4); a unit test of opening a project on a made-up older target (loaded first; a failed load in words); `older-version-path` green three runs in a row under `xvfb-run -a`; one golden query ("older minecraft version") first; typecheck, lint; check-size (first paint within 600 bytes, renderer within 20 KB).
- **Out of scope:** moving mods (B1381, B1396); Fabric (B1382).

### B1393 The runtime's 1.21.11 overlay, part 2: the other packages outside `client/` (wave D3; high; Gradle)

- **Purpose:** ADR 0158 D8 as A7 amends it.
- **Read first:** ADR 0158 D8 and A7; B1376's report (the seams added); `runtime-errors.txt`; `engine-mod/CLAUDE.md`.
- **Owner files:** the B1393 row of section 4.
- **Work:** `registry/mob` (69 errors), `registry/machine`, `registry/inventory`, `registry/screen`, `registry/fluid`, `registry/vehicle`, `registry/boat`, `registry/container`, `registry/weathering`, `registry/display`, `scripting`, `commands`, `events`, `net`, `hud`, `controls` and every other package outside `client/`: the 70 overrides of changed supertype methods among them, through B1376's seams and new ones (each with its 26.3 and 26.4 implementations, named); the data-driven traders' code on 1.21.11 left out at load with a log line naming the feature; any other feature found standing on a 26.x-only registry named in the report with the fact its validator should read (a finding for the close if no fact exists).
- **Exit criteria:** `./gradlew -Pmc=1.21.11 compileJava` with no error outside `client/` (the remaining `client/` count in the report); `./gradlew build` and `-Pmc=26.4` unchanged (974 GameTests each); the overlay's size so far against the spike's estimate.
- **Out of scope:** the client packages (B1380); GameTests (B1395).

### B1380 The runtime's 1.21.11 overlay, part 3: the client packages (wave D4; high; Gradle)

- **Purpose:** ADR 0158 D8 as A7 amends it: the whole tree compiles and the runtime starts on 1.21.11.
- **Read first:** ADR 0158 D8 and A7; the spike's OQ11 and OQ13; B1376's and B1393's reports; `MsmMixinPlugin.java` and `msm_runtime.client.mixins.json`.
- **Owner files:** the B1380 row of section 4.
- **Work:** `client/`, `client/dev`, `client/fluid`, `client/particle`, `client/vehicle`, `client/blockentity`, `client/hud`, `client/controls`, `client/screen` and the rest: `GuiGraphicsExtractor` (1.21.11's `GuiGraphics`), the render states, `ParticleProviderRegistry`, `FabricSpriteSet`, `client.keymapping.v1` (1.21.11's `fabric-key-binding-api-v1`) behind seams; `FogRendererMixin`'s 1.21.11 version (`setupFog` returns a `Vector4f`) with the version-only Mixin plugin covering the client configuration; the GeckoLib bridge stays out of the 1.21.11 build (A7).
- **Exit criteria:** `./gradlew -Pmc=1.21.11 compileJava` and `assemble` green; a 1.21.11 dedicated server with the runtime alone starts and stops cleanly through `tools/run-fabric-server --minecraft 1.21.11 --loader 0.20.1 --fabric-api 0.141.7+1.21.11 --java /tmp/claude-0/s/250447040010/scratchpad/jdk21/jdk-21.0.13.1+2` (log tail in the report); `./gradlew -Pmc=1.21.11 runClient` headless reaches the title screen once (the HANDOFF's xvfb command; a screenshot kept out of the repository); `./gradlew build` and `-Pmc=26.4` unchanged (974 GameTests each); the overlay's size (files, lines) against the spike's estimate.
- **Out of scope:** GameTests and CI (B1395); the content jar and Play (B1382).

### B1381 The change set and the chain both ways (wave D4; high)

- **Purpose:** ADR 0158 D7 as A6 amends it: the engine that moves a mod between 1.21.11 and 26.x, without the app's dialog.
- **Read first:** ADR 0136 in full (D2 to D11, F3); ADR 0158 D7, A5 and A6; `packages/targets/mc-26.4/src/changes/`, `migrate.ts`, `removed-ids.ts`, `vendored.ts` (the worked example and the vendored-data pattern); `packages/core/src/upgrade/` (`chain.ts`: directions, `runChain`, the inverse); `tools/check-project/`; B1372's `VERIFY.md` section; B1375's change-set output; B1377's converters and classification.
- **Owner files:** the B1381 row of section 4.
- **Work:**
  1. mc-26.3: the change set from mc-1.21.11 regenerated by B1372's `--older` (or B1375's output, regenerated) as vendored data in `vendor/changes/` (A6), `vendored.ts`' keys, `src/changes/` with `curated.ts` (renames proved by shape against both pinned vanilla-mcdoc builds, sentences, hints, in-game checks) and the loader; `loadChanges` (the curated half vendored too if it would cross the first-paint share); `previous: 'mc-1.21.11'`; `migrateFrom` with the change set's renames only; `removed-ids.ts`; `@msm/target-migrate` in `package.json`; `test/changes.test.ts` (`diff-targets --check` against the vendored files) and `test/migrate.test.ts`.
  2. mc-1.21.11: `src/migrate.ts` with `migrateFrom` (a move down from mc-26.3: the vanilla kinds' contents through B1377's down converters) and `migrateTo` (a move up: the up converters), every drop and refusal a line of the report's "cannot come" part in plain words; both hooks in `target.ts`.
  3. `@msm/core` `upgrade/`: each hop's change set loaded (`loadChanges` through the host's reader) before the chain runs; a move to an older target is a move down; a down hop with no saved report runs the older target's `migrateFrom`; an up hop from an older target runs its `migrateTo` before the newer target's `migrateFrom`; a move back after a move keeps the saved report's inverse. `tools/check-project --target` names a move down as one (OQ6).
  4. The app's vendored keys (`VENDORED_KEYS`, main's `targets.ts` for optional keys) so the renderer can read the set; `@msm/targets`' optional vendored keys filled for mc-26.3.
- **Exit criteria:** the targets' and core's tests (the chain across three targets in `all/test/`: up, down from a mod made on 26.x, back after a move, each one undo step's report); every example of the `examples/` mirror moved 26.4 to 1.21.11 and back up to 26.4 in a test, counted (equal after the round trip, or each difference named by its converter's class); 26.3 to 26.4 moves unchanged (the existing tests); typecheck, lint, check-deps; check-size (first paint within 1,500 bytes, renderer within 10 KB, `app.asar` within 150 KB; the change set's bytes in the report).
- **Out of scope:** the app's dialog, notice and wizard (B1396).

### B1394 Vanilla packs on 1.21.11 and the library's counts (wave D4; medium; server check)

- **Purpose:** ADR 0158 D2 and D6 as A4 amends it: kinds whose folder 1.21.11 lacks refuse in words; the packs exported for 1.21.11 load.
- **Read first:** ADR 0158 D2, D6, D10, A4 and A5; ADR 0149 D4 (`dataSince`, `msm.datapack.not-in-this-version`, templates only where the folder exists); `packages/plugins/CLAUDE.md`; `packages/exporters/CLAUDE.md`; the spike's OQ6 and OQ7; B1377's report.
- **Owner files:** the B1394 row of section 4.
- **Work:** each kind writing one of the fifteen folders refuses through `dataSince` with `msm.datapack.not-in-this-version` in words and its templates offered only where the folder exists (each kind named; `minecraft:dispense_behavior` is the pattern); the vanilla pack exporters on 1.21.11 (`pack.mcmeta` with `min_format`, `max_format` and `pack_format` 94.1 and 75.0 as today, a test that `pack_format` is never written alone); ADR 0144's no-mod rules overlay on 1.21.11's data pack as on 26.x's; new `packages/plugins/library/test/older-target.test.ts` lowering and validating every starter and example on 1.21.11 and pinning the counts (passing; refused by reason; failing only for want of the move down, left for B1396 by name); 1.21.11 goldens for the sample data pack and resource pack; `tools/check-project --target mc-1.21.11` over `fixtures/sample-datapack` and `sample-resourcepack`.
- **Exit criteria:** the plugins' and exporters' tests with 26.3's and 26.4's goldens unchanged; the library's 1.21.11 counts test; the 1.21.11 packs started once on a vanilla 1.21.11 server on the scratch JDK 21 (`/tmp/claude-0/s/250447040010/scratchpad/jdk21/jdk-21.0.13.1+2`; the server jar in a scratch folder, SHA-1 checked; no Gradle) with `/datapack list` and a log with no pack error (log tail in the report); typecheck, lint, check-deps; check-size (renderer within 5 KB, first paint 0).
- **Out of scope:** the Fabric content jar (B1382); the move down (B1381, B1396).

### B1395 The runtime's 1.21.11 overlay, part 4: GameTests and CI's 1.21.11 leg (wave D5; high; Gradle)

- **Purpose:** ADR 0158 D8 as A7 amends it: the required GameTests and the client GameTests on 1.21.11, held by CI.
- **Read first:** ADR 0158 D8 and A7; the spike's OQ12; B1380's report; `engine-mod/src/gametest/`; `.github/workflows/ci.yml`'s `engine-mod` job (the GeckoLib steps skipped by `steps.facts`).
- **Owner files:** the B1395 row of section 4.
- **Work:** the GameTest seams in `src/mc/1.21.11/gametest/`: `@GameTest`'s `padding` (16 uses; absent on 1.21.11), `TestDedicatedServerConnection` (1.21.11's `TestServerConnection`), `EntityTypes` through B1376's seam (44 files) and the rest of the 48 failing files; one list the build reads of the GameTests left out on 1.21.11, each with its reason (the data-driven traders, GeckoLib, anything on a 26.x-only registry, named by B1393 and B1380); CI's matrix gains `"1.21.11"` with Java 21 for the game beside JDK 25 for the build (`actions/setup-java` with both), the eject and GeckoLib steps skipped by the target's facts, `actionlint` clean.
- **Exit criteria:** `./gradlew build -Pmc=1.21.11` green with the required GameTests (the count against 974, the left-out list named); the client GameTests on 1.21.11 under the HANDOFF's command; 26.3 and 26.4 unchanged; CI's 1.21.11 leg green on the brief's branch (run id) and the leg's time against the 26.3 leg's.
- **Out of scope:** the content jar and Play (B1382); parity (B1383).

### B1396 The move in the app, and the library on an older target (wave D5; medium)

- **Purpose:** ADR 0158 D7 as A6 amends it: the user moves a mod between 1.21.11 and 26.x and makes a starter or example on 1.21.11.
- **Read first:** ADR 0158 D7 and A6; ADR 0136 D6 to D9 (the dialog, the report, the notice); B1381's report; `app/src/renderer/src/session/upgrade/`, `components/UpgradeTargetDialog.tsx`; B1379's report (the wizard, `loadTarget`); B1394's counts test.
- **Owner files:** the B1396 row of section 4.
- **Work:** **Move to another Minecraft version…** offers 1.21.11 to a 26.x mod, `loadTarget` before the dry run, and shows the report's "cannot come" part; a 1.21.11 mod gets the upgrade notice for 26.4; the starter wizard makes a starter or example on 1.21.11 by making it on its own target and moving it down through the chain (one step, before the project opens); e2e `older-move-path`: a 1.21.11 example moved to 26.4 and back, a 26.4 example moved down with its report; the library counts test re-pinned after the move down.
- **Exit criteria:** the app's unit tests for the dialog and the notice on a made-up older target; `older-move-path` green three runs in a row under `xvfb-run -a`; the library counts on 1.21.11 after the move down (passing, refused by reason; the counts recorded for the close, E2); one golden query ("move my mod to an older minecraft") first; typecheck, lint; check-size (first paint 0, renderer within 10 KB).
- **Out of scope:** moving Java projects (none on 1.21.11).

### B1382 Fabric mods on 1.21.11 (wave D6; high; Gradle and server)

- **Purpose:** ADR 0158 D2's second half: the target's `fabric` facts, the content jar, Play and Test in Minecraft, the installer.
- **Read first:** ADR 0158 D2, D8, D9 and A7; ADR 0027, ADR 0038 D3 and D4; B1395's report; `app/src/main/platform/node-platform.ts` (`runtimeJar`); `app/electron-builder.yml`; `.github/workflows/release.yml`; `tools/run-fabric-server/`.
- **Owner files:** the B1382 row of section 4.
- **Work:** `mc-1.21.11/src/target.ts`' `fabric` (Loader 0.20.1, Fabric API 0.141.7+1.21.11, the remapping Loom 1.19.3, the range, Gradle) equal to `versions/1.21.11.properties` (`check-deps` check 6, read again on Modrinth and Fabric's meta with date); no `geckolib` (A7, reserve B1397); the content jar nests the 1.21.11 runtime jar; Play and Test in Minecraft on 1.21.11 with the runtime and Java 21; the release workflow builds the third runtime jar into `resources/runtime/`; `tools/run-fabric-server` picks Java 21 for 1.21.11 (it passes today with `--java`).
- **Exit criteria:** the sample mod's content jar for 1.21.11 starts on a 1.21.11 Fabric server with the runtime (`tools/run-fabric-server`, log tail); the exporters' 1.21.11 content jar golden; the picker no longer says "Fabric mods: not on this older version" (the wizard test reads the facts) and still says it for GeckoLib models; the app's Play and Test in Minecraft tests for 1.21.11; `dist:dir` holding three runtime jars; check-deps; typecheck, lint; check-size (renderer within 5 KB, `app.asar` within 15 KB).
- **Out of scope:** parity (B1383); the Java project (reserve B1388); GeckoLib (reserve B1397).

### B1383 Parity on 1.21.11 (wave D7; medium; Gradle and server)

- **Purpose:** E7: the parity fixtures' counts on 1.21.11.
- **Read first:** `engine-mod/parity/`; ADR 0033 D5; the fixtures' READMEs; CI's parity steps; B1382's and B1395's reports (the left-out list).
- **Owner files:** the B1383 row of section 4.
- **Work:** `engine-mod/parity/src/mc/1.21.11/` (the parity seams); the parity GameTests of every sample fixture on its 1.21.11 content jar through `tools/run-fabric-server` on Java 21, as CI runs them on 26.x; CI's parity steps on the 1.21.11 leg; each failing case fixed at its cause in its owner's code if it is the runtime's (named), or listed with its reason; the cases standing on a left-out feature (traders, GeckoLib mobs) listed by B1395's list.
- **Exit criteria:** the counts per fixture on 1.21.11 against 26.4's (each difference named); CI's 1.21.11 leg green with parity (run id); 26.x unchanged.
- **Out of scope:** the ejected parity (no Java project on 1.21.11).

### B1384 Guide, changelog, search words and the AI helper's sentence (wave G; medium)

- **Purpose:** the batch said where the user reads it, and findable.
- **Read first:** section 3; every brief's report and section 7; `docs/guide/targets.md`; the AI prompt's truth tests.
- **Owner files:** the B1384 row of section 4.
- **Work:** the guide: what an older version is, what 1.21.11 has and lacks (from the facts, as the picker says it: Paper, the Java project, Export for Bedrock, Try it's measured blocks and redstone, putting a building in a world, the World designer, GeckoLib models and the villager trades made as data), moving a mod between 1.21.11 and 26.x and what "cannot come" means, Play without mods and with Fabric on 1.21.11, Java 21; search words for every new sentence with golden queries ("older version", "1.21", "1.21.11", "move my mod to an older minecraft"); `CHANGELOG.md` `[Unreleased]`; one sentence in the AI prompt (an older target and what it lacks) within +300 characters with its truth test.
- **Exit criteria:** the search suite's golden first rates not lower; the guide's own tests (links, anchors) green; the AI prompt truth tests; any touched spec green three runs in a row; `pnpm build`, `dist:dir` and check-size with `app.asar` reported.
- **Out of scope:** reserves.

### B1385 Close (wave C; orchestrator)

ADR 0158 accepted with findings ("Close (B1385)": what shipped by brief with commits, each decision and amendment as built, the spike's answers as they held, counts (library on 1.21.11 before and after the move down, GameTests against 974 with the left-out list, parity), budgets, findings and the vetoable defaults); ADR 0151's F20, F31 (first half), F34 and F35 closed with FX7 to FX10; DESIGN sections 1 (the non-goal row), 9 (an older line in the support policy, `support`, the lazy older target, `convertLowered`, the third target), 10 (Java 21 for the shared code, the remapping Loom for 1.21.11, the left-out features) and 13 if Play's instance moved; ROADMAP's section ticked with a Milestone Log row; the audits' sections from B1378's lines; HANDOFF's "Waiting on the user" item 65 (section 2's eight questions; the checks: a data pack and a resource pack in a 1.21.11 client, a Fabric mod made on 1.21.11 in Prism Launcher on Windows, a mod moved from 1.21.11 to 26.4 and one moved down); the root `CLAUDE.md` (the targets, the Java rule) and `packages/targets/CLAUDE.md` (the older line, `--older`, the lazy identity module, the removed "Don't add pre-26.1 targets" line) and `engine-mod/CLAUDE.md`; this plan folded into the ADR and deleted; then the release cut; then ADR 0159's plan.

## 6. Reserves

Each on the user's word, or the main session's when its trigger is met:

- **B1386 Minecraft 1.21.1, packs only** (ADR 0158 D1): a second older target with `pack_format` metadata; the folder renames of 1.21 already in the pack history. Trigger: the user's word, or ADR 0159 (NeoForge) asking for it.
- **B1387 Paper on 1.21.11**: `paper` facts from Fill's `STABLE` 1.21.11 builds (133, 2026-12-12, by the spike) and `engine-paper` on 1.21.11. Fill calls the version unsupported (support ended 2026-06-15), so the trigger is the user's word only.
- **B1388 The Java project on 1.21.11**: `mc-1.21.11/src/java-project/` seams over `@msm/target-java-project` (ADR 0157), the eject's CI steps on the 1.21.11 leg.
- **B1389 Export for Bedrock from 1.21.11**: `bedrock-addon-facts/` measured on 1.21.11 (ADR 0155).
- **B1390 Try it's measured facts on 1.21.11**: `PreviewFacts`, redstone, the push sweep and vibrations measured by the runtime's GameTests on 1.21.11 (ADRs 0138, 0147).
- **B1391 Copy a building's facts on 1.21.11** (ADR 0145): `tools/measure-building-facts` on 1.21.11 and the region writer.
- **B1392 The World designer on 1.21.11** (ADR 0139): `worldgen.designer` facts and the designer parity on 1.21.11.
- **B1397 GeckoLib on 1.21.11** (ADR 0158 A7): GeckoLib 5.4.6 (Modrinth `OUCukQHN`, by the spike; read again) in `geckolib` and the runtime's properties, the bridge behind a seam per GeckoLib line (`software.bernie.geckolib` on 5.4.x, `com.geckolib` on 5.5 and later), the GeckoLib GameTests and parity on 1.21.11. Trigger: the user's word.

Anything a brief finds beyond its scope is a finding for the close, not a new brief, unless the user approves it.

## 7. Notes from implementation

- **Planning (orchestrator, 2026-12-15).** No network was used: 1.21.11's identity is from the targets' vendored pack history; everything else upstream is the spike's (OQ1, OQ10, OQ14, OQ17). The other orchestrator drafts ADRs 0159 to 0162 at the same time; this plan claims plugin API's next minor only at B1373's merge, and touches none of the files those ADRs are likely to need until wave D1 (the polish batch's files are named in section 4). The room in section 1 is ADR 0151's last measure; nothing was built at planning.
- **Wave 0 (merged 2026-12-15).** FX10 `f745897c`: the search golden report at the 1.5.38 build (670 queries; 99.2 % and 99.0 % first; one new miss, `an animal you can ride`, named for a search brief) (ADR 0151 F35 done). FX8 `0eedaa4d`: Modrinth's server list (`WHITELISTED_MODPACK_DOMAINS`, read 2026-12-15) has no `gitlab.com`, so it is out of the modpack download hosts and a file from it is left out like any other host's; `modpacks.md` says GitHub only (F20 done; vetoable default 8 answered by that source). FX7 `fa9d606c`: an add-on over a Modrinth-pinned base lists the mod's files on **List <mod>'s files from Modrinth** (B1350's resolver exported as `resolveAddOnBase`); renderer +1,898 bytes (F31's first half done; **Change this mod** writing a pinned base stays out of scope). FX9 `e33b92f0`: `bedrock/`, `fabric/`, `git/`, `minecraft-install/`, `modrinth/` and `world/` free of side effects in the renderer, first paint 5,697,728 to 5,694,164 (−3,564, not lent) (F34 done). B1370 `1428f900`: the spike (ADR 0158 "Amendment after the spike (B1370)").
- **The fold (B1371, orchestrator, 2026-12-15).** The amendment A1 to A11 in ADR 0158. Moved: B1372 (the direction, the left-out facts, `versions.json`, `java`, `identity.ts`, the vendored change set), B1373 (now high: every plugin API member and the lazy older target), B1374 (three properties facts, the plugin id in settings, the terrain test's guard), B1375 (the pin, the corrections, sharing by content, `dataRenamed`, the identity module), B1377 (now the formats and the lowering driver, high), B1379 (`loadTarget` at opening), B1381 (now the engine only: the vendored change set, the chain both ways, `check-project`), B1380 (now the client packages), B1382 (no GeckoLib). New: B1393 (the runtime's other packages outside `client/`), B1394 (refusals by folder, vanilla packs and the library's counts, split from B1377), B1395 (GameTests and CI, split from B1380), B1396 (the app's move and the library on an older target, split from B1381); reserve B1397 (GeckoLib on 1.21.11). The runtime is one chain in one Gradle slot; B1394's server check is the only other slot user until B1382. Questions for the main session: none blocking; plugin API 1.54.0 is claimed by B1373 at its merge (ADR 0159 names 1.54.0 as possibly taken by this plan).
- Briefs add their notes here through the orchestrator.
