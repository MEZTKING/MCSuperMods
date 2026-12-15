# Older Minecraft versions: plan and briefs

Orchestrator, 2026-12-15, at commit `b2a5eb07` (1.5.38 prepared; no plan open). The user asked "what else should we make" and answered a list of six with "do all of them". This plan carries two of them:

- **Item 1, older Minecraft versions (1.21.x)**: data and resource packs first, then Fabric mods, as a new target. Design: [ADR 0158](adr/0158-older-minecraft-versions.md) (Proposed, this commit): the target `mc-1.21.11`, marked `support: 'older'`, packs before the runtime, moving mods both ways, what it leaves out said by the facts.
- **Item 6, a polish batch** (wave 0, beside the spike): Change this mod's listing for a Modrinth-pinned base ([ADR 0151](adr/0151-bring-in-a-pack-or-mod.md) F31), `gitlab.com` among the modpack download hosts (F20), more `@msm/interop` folders free of side effects in the renderer (F34), `docs/reference/search-golden-report.md` regenerated (F35).

Items 2 to 5 (NeoForge mods, Bedrock add-ons as a project type, the plugin and template catalogue, working on a mod together) are ADRs 0159 to 0162, drafted beside this plan by another orchestrator; they follow in that order after this one, each with its own plan. If one of them opens while this plan runs, the orchestrator records the handovers of shared files in both plans' section 7.

Brief ids: **B1370 to B1385**; reserves **B1386 to B1392**; the polish briefs **FX7 to FX10**.

## 1. Goal, and what was checked

**Goal.** A user can start a mod on Minecraft 1.21.11, make anything both 1.21.11 and 26.x have, export its data and resource packs, play them in 1.21.11, and then make Fabric mods for 1.21.11 exactly as for 26.x; can move a mod between 1.21.11 and 26.x with a report; and is told, before choosing, what 1.21.11 does not have. Nothing on 26.3 or 26.4 changes for the user.

What this batch brings:

| Source | What | Carried by |
|---|---|---|
| ADR 0158 OQ1 to OQ17 | The spike on both sides: data (mcmeta, vanilla-mcdoc pins, folders, the library on 1.21.11, `pack.mcmeta`, the cost of a third target, the terrain preview) and runtime (Fabric and Loom for 1.21.11, the shared tree compiled against it, GameTests, Mixins, GeckoLib, Java 21, servers) | B1370, folded by B1371 |
| ADR 0158 D13 | `tools/new-target --older`; `tools/check-deps` catching the older line's literals | B1372 |
| ADR 0158 D3, D6 | `TargetFacts.support?`, the folder keys 1.21.11 lacks, `@msm/targets` never defaulting to an older target | B1373 |
| ADR 0158 D8 | The runtime's build on Java 21 and the remapping Loom for 1.21.11; the shared code at the Java 21 level | B1374 |
| ADR 0158 D1, D5, D11 | `packages/targets/mc-1.21.11/` made with the tool, verified, wired; schema corrections with `until`; the terrain preview's facts | B1375 |
| ADR 0158 D8 | The runtime's 1.21.11 overlay: the main source set, then the client and the GameTests, CI's third leg | B1376, B1380 |
| ADR 0158 D2, D6 | Every kind lowered on 1.21.11 or refused in words; vanilla packs for 1.21.11; the library's counts | B1377 |
| ADR 0158 D10, D11 | `coverage-check` and the audits' lines; `@msm/terrain` on 1.21.11 | B1378 |
| ADR 0158 D3, D9 | The version picker, labels and words for an older target; Play without mods on 1.21.11; e2e `older-version-path` | B1379 |
| ADR 0158 D7 | Moving a mod from 1.21.11 up, and from 26.x down, through ADR 0136's engine | B1381 |
| ADR 0158 D2, D8 | Fabric mods on 1.21.11: the target's `fabric` facts, the content jar, Play and Test in Minecraft, the installer's third runtime jar; then parity on 1.21.11 | B1382, B1383 |
| All of the above | Guide, changelog, search words, the AI helper's sentence | B1384 |
| ADR 0151 F31, F20, F34, F35 | The polish batch | FX7 to FX10 |

**Not in scope** (each needs the user's word or another ADR): 1.21.1 (reserve B1386); Paper, the Java project, Export for Bedrock, Try it's measured facts, Copy a building's world writer and the World designer on 1.21.11 (reserves B1387 to B1392); any target before 1.21 (ADR 0158 D4); NeoForge (ADR 0159); ADR 0151's F30 and F32 and ADR 0157's F7 and F10 (follow-ups on the user's or the main session's word); B1218 (Paper on 26.4, waiting for a `STABLE` build).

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
- **E2** Every library starter and example (99 and 319 today) lowers and validates on 1.21.11 or is refused in words; the counts are pinned in a test and recorded in the close.
- **E3** A data pack and a resource pack exported for 1.21.11 load on a 1.21.11 server and client with no pack error in the log (`/datapack list` shows the data pack); Play without mods opens the test world on 1.21.11 with the packs on Java 21.
- **E4** The version picker shows "Minecraft 1.21.11 (older version)" and, from the facts, each thing 1.21.11 does not have as "<thing>: not on this older version"; each refusing export or door names the version that has it; e2e `older-version-path` green three runs in a row.
- **E5** A 1.21.11 example moves up to 26.4 and back through the dry run's report as one undo step each; a 26.x example moves down with every thing that cannot come listed; every example's move up needs nothing or is named.
- **E6** `./gradlew build -Pmc=1.21.11` passes the required GameTests (the count against 974, every one left out named by the fold) and the client GameTests; 26.3 and 26.4 unchanged; CI's `engine-mod` matrix has a green 1.21.11 leg.
- **E7** A Fabric content jar for 1.21.11 (the sample mod's) starts on a 1.21.11 Fabric server through `tools/run-fabric-server`, Play and Test in Minecraft run it; the installer carries the 1.21.11 runtime jar; the parity fixtures' counts on 1.21.11 are recorded.
- **E8** `tools/coverage-check` and its test green with 1.21.11; `node tools/check-deps/index.ts` green with the older line's pattern.
- **E9** Budgets (section 3) within their shares; the stop lines not raised.
- **E10** The guide says what 1.21.11 has and lacks; search finds it ("older version", "1.21", "1.21.11"); the changelog; the AI helper's sentence within its length.
- **E11** FX7 to FX10 meet their own exit criteria.

**Decisions** (ADR 0158 D1 to D13; none blocks wave 0):

- **D-a** The spike runs first and alone among the 1.21.11 briefs; its answers amend ADR 0158 (B1371) before wave D1. If OQ11 finds the runtime port far beyond the overlays' size today (36 files a version), the fold names features left out on 1.21.11 rather than stopping the plan.
- **D-b** Packs and the runtime run side by side from wave D1 on: they share no file until B1382.
- **D-c** No new dependency anywhere: the spike's scratch copies download Minecraft, Fabric and GeckoLib jars into the scratchpad only, never into the repository.

**Questions for the user** (ADR 0158's vetoable defaults, built on "yes"; asked with the checks at the close):

1. One older version, 1.21.11, the last of the 1.21 line; 1.21.1 only if you ask (packs only). Right?
2. Packs first, then Fabric mods, in one plan; the packs part may ship before the mods part. Right?
3. 1.21.11 is never where new mods start, is labelled "(older version)" and stays until you say to drop it. Right?
4. Mods move both ways between 1.21.11 and 26.x, down with a report of what cannot come. Right?
5. At first 1.21.11 leaves out Paper plugins, the Java project, Export for Bedrock, Try it's measured blocks and redstone, putting a building in a world and the World designer. Right?
6. "Anything vanilla can make" is held in full on the current versions; on 1.21.11, what both versions have. Right?
7. The runtime's shared code stays at Java 21 so one source tree serves 1.21.11. Right?
8. `gitlab.com` stays an allowed modpack download host only if a Modrinth page lists it. Right?

## 3. Rules for every brief below

These add to `docs/HANDOFF.md` "Rules" and "Rules for every brief", which all apply (worktrees in the scratchpad, commits as the user with no credit or trailer lines and ` [skip ci]`, never `git config`, never `git stash`, never push, owner files complete, no loosened tests, `df -h` before building, the clean room).

- **Read first:** root `CLAUDE.md`; this plan's sections 1 to 4 and your brief; [ADR 0158](adr/0158-older-minecraft-versions.md) in full (with its amendment after B1371); the ADRs your brief names; the scoped `CLAUDE.md` of the area (`packages/targets/CLAUDE.md` for every target and tools brief, `engine-mod/CLAUDE.md` for every runtime brief); the last DEVLOG entry; section 7.
- **Who runs what:** every brief at the effort its heading names (workers at medium unless named high); a stuck brief is rerun at high effort.
- **Files only the orchestrator edits:** root `CLAUDE.md`, `docs/HANDOFF.md`, `docs/ROADMAP.md`, `docs/DESIGN.md`, the audits (`docs/COVERAGE-AUDIT.md`, `LIVE-VIEW-AUDIT.md`, `ONE-MODE-AUDIT.md`), `docs/adr/`, the scoped `CLAUDE.md` files and this plan. Lines for them go in the report's "Notes for the plan".
- **Version facts** live only in `packages/targets` and `engine-mod/versions/` (`node tools/check-deps/index.ts`); a 1.21.11 fact is verified with date and source in `packages/targets/mc-1.21.11/CHANGES.md` or marked "(verify at implementation)". Invented test versions: 90 and above for a newer one (`99.0`), and `1.90.1` for an older one (named in `check-deps`' comment by B1372).
- **Nothing of Mojang's in the repository**: no jar, class, texture, sound or vanilla data file is committed, bundled or exported; vendored data only through `tools/sync-mcmeta` and `tools/sync-mcdoc`; tests that need the 1.21.11 client jar read Loom's or the launcher's cached copy and skip without it. `javap` signatures only, never a method body (clean room).
- **26.3 and 26.4 byte for byte**: every brief that touches a target, a plugin's lowering, an exporter or the runtime shows that 26.3's and 26.4's goldens, the `examples/` mirror and the runtime's 974 GameTests a version are unchanged (a moved golden only with the report naming why).
- **Live view (ADR 0119 D1):** no brief adds a kind; each names the existing view that shows its result on 1.21.11 (the preview panel's views over the user's 1.21.11 jar, the live world map, Try it with its older-version line).
- **Findable (ADR 0124 D15):** every new sentence a user sees goes into the report for B1384's search words; B1379 and B1381 add one golden query each for their doors.
- **Plain words:** British English; "(older version)" and "not on this older version" are the plan's words; every new user-facing sentence listed in the report.
- **Plugin API:** only B1373 edits `packages/plugin-api/src/target.ts` (and B1381 only for the lazy change-set hook if the fold gives it to B1381; named). The version is the next free minor at B1373's merge (1.54.0 if ADRs 0159 to 0162 have taken none); members `@experimental`.
- **Budgets** (stop lines: first paint 5,767,168; renderer 23,907,532; `app.asar` 36,700,160; AI prompt 110,400). Each brief that touches the app measures before and after on its own base from an empty `app/out` (`pnpm --filter @msm/app build`, then `node tools/check-size/index.ts`) and stops before crossing a stop line or its share:
  - **First paint:** at most **+6,000 bytes** for the plan: B1373 500, B1375 4,500, B1379 600, B1381 400; every other brief 0 (FX9 is expected to lower it; its drop is not lent to other briefs). If B1370 measures more for the target's facts, B1371 moves the facts behind a lazy load rather than raising a share.
  - **Renderer (lazy only):** at most **+200 KB**: B1375 120 KB, B1377 10 KB, B1378 10 KB, B1379 25 KB, B1381 20 KB, B1382 5 KB, FX7 3 KB, B1384 2 KB; 5 KB spare.
  - **`app.asar`:** at most **+500 KB**: B1375 420 KB (the vendored data and main's chunk of the target; less if the vanilla-mcdoc file is shared, ADR 0158 D12), B1381 50 KB, B1382 15 KB, the rest 15 KB; B1384 builds `dist:dir` once and reports it.
  - **The AI prompt:** B1384 at most +300 characters; every other brief 0.
- **Gradle and servers:** at most two Gradle or server briefs at once (HANDOFF). This plan's: **B1370** (the spike's scratch builds and a 1.21.11 server), **B1374**, **B1376**, **B1380**, **B1382** (Gradle and server), **B1383** (Gradle and server). Section 4 runs at most two at once; a client GameTest run is one at a time per container.
- **Java:** the toolchain stays JDK 25 for building; a 1.21.11 game or server runs on a Java 21 runtime (the brief's scratch JDK 21, CI's `actions/setup-java` with both). The shared runtime source compiles at `--release 21` from B1374 on (ADR 0158 D8).
- **Tests:** one case an `it`; no golden rewritten without the report naming why it moved; no limit raised and no wait lengthened to make a test pass.

## 4. Waves and the owner of each shared file

At most five briefs at once (memory is shared), at most two of them Gradle or server briefs. A brief starts when its "After" is met and a slot is free, in the order listed.

| Wave | Briefs (effort; kind) | After | Notes |
|---|---|---|---|
| W0 | **B1370** the spike, data and runtime (high; Gradle and server) · **FX7** Change this mod's listing for a pinned base (medium) · **FX8** `gitlab.com` (medium; S) · **FX9** `@msm/interop` folders free of side effects in the renderer (medium) · **FX10** the search golden report regenerated (medium; S) | at once | One Gradle brief. FX7 to FX10 do not wait for the spike and may merge before it. |
| W0b | **B1371** the spike folded into ADR 0158 and this plan (orchestrator) | B1370 | The briefs below are rewritten where the answers move them. |
| D1 | **B1372** `new-target --older` and `check-deps` (medium) · **B1373** plugin API and `@msm/targets` (medium) · **B1374** the runtime's build for 1.21.11 (high; Gradle) | B1371 | One Gradle brief. |
| D2 | **B1375** `mc-1.21.11` made, verified and wired (high) · **B1376** the runtime's 1.21.11 overlay, part 1: the main source set (high; Gradle) | B1375 after B1372 and B1373; B1376 after B1374 | One Gradle brief. |
| D3 | **B1377** lowering and vanilla packs on 1.21.11 (medium) · **B1378** coverage, audits' lines and the terrain preview on 1.21.11 (medium) · **B1379** the app: picker, words, Play without mods, e2e (medium) · **B1380** the runtime's overlay, part 2: client, GameTests, CI leg (high; Gradle) | B1377, B1378 and B1379 after B1375; B1380 after B1376 | One Gradle brief. |
| D4 | **B1381** moving mods between 1.21.11 and 26.x (high) · **B1382** Fabric mods on 1.21.11 in the app and exporters (high; Gradle and server) | B1381 after B1377; B1382 after B1379 and B1380 | One Gradle brief. |
| D5 | **B1383** parity on 1.21.11 (medium; Gradle and server) | B1382 | One Gradle brief. |
| G | **B1384** guide, changelog, search words and the AI helper's sentence (medium) | D4 and D5 merged | |
| C | **B1385** close (orchestrator) | G merged | |

**Shared files and their owners, wave by wave.** A file not listed here is owned by the one brief whose row names it. A brief that finds one of these held by another running brief stops before editing it and reports.

| Shared file | W0 | D1 | D2 | D3 | D4 | D5 | G |
|---|---|---|---|---|---|---|---|
| `app/electron.vite.config.ts` | FX9 (`RENDERER_SIDE_EFFECTS` only) | | B1375 (main's vendored copy by content, only if taken; named) | | | | |
| `app/src/renderer/src/bring-in/changed-jar-plan.ts` | FX7 (the base resolver exported, no behaviour change) | | | | | | |
| `packages/interop/src/packs/mrpack-hosts.ts`, `packages/interop/test/packs/mrpack.test.ts` | FX8 | | | | | | |
| `docs/guide/` | FX8 (`modpacks.md`'s host line only) | | | | | | B1384 |
| `docs/reference/search-golden-report.md` | FX10 | | | | | | |
| `tools/new-target/`, `tools/diff-targets/` | | B1372 | | | B1381 (`diff-targets` only if the 1.21.11 set needs a fix; named) | | |
| `tools/check-deps/` | | B1372 | B1375 (layers line, check 6 entry) | | B1382 (check 6 with Fabric facts) | | |
| `packages/plugin-api/src/target.ts`, `packages/plugin-api/package.json`, `CHANGELOG.md` | | B1373 | | | B1381 (the lazy change-set hook only if the fold gave it to B1381; named) | | |
| `packages/targets/all/src/index.ts`, `packages/targets/all/test/` | | B1373 | B1375 | | B1381 (the chain's test; named) | | |
| `packages/targets/mc-1.21.11/` (new) | | | B1375 | | B1382 (`target.ts`' `fabric` and `geckolib`, `CHANGES.md`) | | |
| `packages/targets/mc-26.3/` (`target.ts`, `src/changes/`, `migrate.ts`, `removed-ids.ts`, `test/`, `package.json`, `CHANGES.md`) | | | | | B1381 | | |
| root `tsconfig.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `packages/targets/all/package.json` | | | B1375 | | | | |
| `packages/schemas/src/msm/vanilla-corrections.ts`, `packages/schemas/src/form/normalise.ts` | | | B1375 | | | | |
| `packages/plugins/*/src/` (lowering), `packages/plugins/*/test/` | | | | B1377 | | | |
| `packages/exporters/src/vanilla-packs/`, `problem-codes.ts` | | | | B1377 | | | |
| `packages/exporters/src/fabric-content-jar/`, `packages/exporters/test/` | | | | B1377 (vanilla pack goldens only) | B1382 (content jar on 1.21.11) | | |
| `tools/coverage-check/` | | | | B1378 | | | |
| `packages/terrain/` | | | | B1378 | | | |
| `app/src/renderer/src/components/wizard/`, `session/version-words.ts`, the status bar's version label, the export dialog's routes | | | | B1379 | B1382 (only if a Fabric line needs words beyond the facts; named) | | |
| `app/src/renderer/src/session/upgrade/` and `components/UpgradeTargetDialog.tsx`, `packages/core/src/upgrade/` | | | | | B1381 | | |
| `app/e2e/older-version-path.spec.ts` | | | | B1379 | | | B1384 (words that moved; named) |
| `app/e2e/older-move-path.spec.ts` (new) | | | | | B1381 | | |
| `app/test/search/golden-queries.json` | | | | B1379 (one query) | B1381 (one query) | | B1384 |
| `app/src/main/platform/play.ts`, `test-in-minecraft.ts`, `node-platform.ts` | | | | B1379 (Play without mods on Java 21, only if needed; named) | B1382 | | |
| `engine-mod/build.gradle.kts`, `settings.gradle.kts`, `gradle.properties`, `versions/` | | B1374 | | | B1382 (`versions/1.21.11.properties` read again) | | |
| `engine-mod/src/main/java/`, `engine-mod/src/gametest/` (moving a call behind a seam only) | | B1374 (Java 21 level) | B1376 | B1380 | | | |
| `engine-mod/src/mc/26.3/`, `engine-mod/src/mc/26.4/` (a new seam's two implementations) | | | B1376 | B1380 | | | |
| `engine-mod/src/mc/1.21.11/` (new) | | | B1376 | B1380 | | | |
| `engine-mod/parity/` | | B1374 (build facts only) | | | | B1383 | |
| `.github/workflows/ci.yml` | | | | B1380 (the 1.21.11 leg) | B1382 (only a step the content jar needs; named) | B1383 (parity steps) | |
| `.github/workflows/release.yml`, `app/electron-builder.yml` | | | | | B1382 | | |
| `tools/run-fabric-server/` | | | | | B1382 | B1383 (fixes only; named) | |
| `CHANGELOG.md`, `docs/site/.vitepress/config.ts`, `packages/ai/src/prompt/` | | | | | | | B1384 |

**Owner files by brief:**

| Brief | Owner files |
|---|---|
| B1370 | `docs/reference/spikes/b1370/` (README and results, no Mojang data); scratch copies outside the repository |
| FX7 | `app/src/renderer/src/whats-in-mod/parts/add-on.part.tsx`; `app/src/renderer/src/bring-in/changed-jar-plan.ts` (the base resolver exported); new `app/test/components/whats-in-mod/add-on-part.test.tsx`; `app/test/helpers/made-up-jars.ts` (a helper only if needed; named) |
| FX8 | `packages/interop/src/packs/mrpack-hosts.ts`, `packages/interop/test/packs/mrpack.test.ts` (host cases), `docs/guide/modpacks.md` (the host line), `app/src/main/platform/modpacks.ts` (only if a sentence names the hosts; named) |
| FX9 | `app/electron.vite.config.ts` (`RENDERER_SIDE_EFFECTS` only); an app test that pins the list, if one exists (named) |
| FX10 | `docs/reference/search-golden-report.md` |
| B1372 | `tools/new-target/` (all, tests and README), `tools/diff-targets/` (only if `--older` needs a direction flag; named), `tools/check-deps/index.ts`, `check-deps.test.ts`, its README |
| B1373 | `packages/plugin-api/src/target.ts`, `package.json`, `CHANGELOG.md` and its API report if one is checked in (named); `packages/targets/all/src/index.ts` and `all/test/` (the default pick, a made-up older target in tests) |
| B1374 | `engine-mod/build.gradle.kts`, `settings.gradle.kts`, `gradle.properties` (only a shared fact; named), `versions/26.3.properties`, `26.4.properties`, new `versions/1.21.11.properties`; `engine-mod/parity/build.gradle.kts`, `parity/settings.gradle.kts` (the same facts); shared sources with Java 22 and later syntax (`registry/projectile/Projectiles.java` and any other found; named) |
| B1375 | new `packages/targets/mc-1.21.11/` (made by the tool, then by hand from `VERIFY.md`); `packages/targets/all/` (wiring, the `describe.each` tests); root `tsconfig.json`, `pnpm-workspace.yaml` (if it lists packages), `pnpm-lock.yaml`, `packages/targets/all/package.json` and `tsconfig.json`; `packages/schemas/src/msm/vanilla-corrections.ts` (`until`), `packages/schemas/src/form/normalise.ts` (only if `until` needs code; named) and their tests; `tools/check-deps/layers.json` and check 6's entry (named); `app/electron.vite.config.ts` and main's vendored copy (only for one vendored file shared by content; named); `app/src/main/` vendored keys if a key is added (named) |
| B1376 | new `engine-mod/src/mc/1.21.11/java/`; `engine-mod/src/main/java/` (a call moved behind a seam only; each named); `engine-mod/src/mc/26.3/java/` and `26.4/java/` (each new seam's two implementations; named) |
| B1377 | `packages/plugins/*/src/` where a kind refuses on 1.21.11 or a folder differs (each named), `packages/plugins/*/test/` (1.21.11 cases), `packages/plugins/library/test/` (the library's counts on 1.21.11), `packages/exporters/src/vanilla-packs/`, `problem-codes.ts`, `packages/exporters/test/` (1.21.11 pack goldens) |
| B1378 | `tools/coverage-check/reasons.json`, its test and README; `packages/terrain/src/` (fixes for 1.21.11; named) and `test/` (a 1.21.11 case that skips without the jar); `app/src/renderer/src/liveviews/` (only a view that reads a fact 1.21.11 lacks; named) |
| B1379 | `app/src/renderer/src/components/wizard/wizard-model.ts`, `StarterWizard.tsx`; `app/src/renderer/src/session/version-words.ts`; the status bar's version label and the export dialog's routes (files named); Try it's one older-version line (file named); `app/src/main/platform/play.ts` (only if Play without mods needs a change for Java 21; named); new `app/e2e/older-version-path.spec.ts`; `app/test/` units; `app/test/search/golden-queries.json` (one query) |
| B1380 | `engine-mod/src/mc/1.21.11/` (java and gametest), `engine-mod/src/gametest/` (a call behind a seam only; named), `engine-mod/src/mc/26.3/`, `26.4/` (new seams' implementations; named), `.github/workflows/ci.yml` (the 1.21.11 leg) |
| B1381 | `packages/targets/mc-26.3/` (`target.ts`' `previous`, `changes` and `migrateFrom`; new `src/changes/`, `src/migrate.ts`, `src/removed-ids.ts`; `test/changes.test.ts`, `test/migrate.test.ts`; `package.json`; `CHANGES.md`); `packages/targets/all/test/` (the chain); `packages/core/src/upgrade/` and tests; `app/src/renderer/src/session/upgrade/` and `components/UpgradeTargetDialog.tsx`; new `app/e2e/older-move-path.spec.ts`; `app/test/search/golden-queries.json` (one query); `tools/diff-targets/` (fix only; named); `packages/plugin-api/src/target.ts` (the lazy hook only if the fold gave it here; named) |
| B1382 | `packages/targets/mc-1.21.11/src/target.ts` (`fabric`, `geckolib`), `mc-1.21.11/CHANGES.md`; `engine-mod/versions/1.21.11.properties`; `tools/check-deps/` (check 6); `packages/exporters/src/fabric-content-jar/` (only if needed; named) and the 1.21.11 content jar golden; `app/src/main/platform/node-platform.ts`, `play.ts`, `test-in-minecraft.ts` (only where the runtime jar or Java 21 is chosen; named), `geckolib-jar.ts` (if GeckoLib; named); `app/electron-builder.yml`; `.github/workflows/release.yml`; `tools/run-fabric-server/` (Java 21 for 1.21.11) |
| B1383 | new `engine-mod/parity/src/mc/1.21.11/`; `engine-mod/parity/` (a seam move only; named); `.github/workflows/ci.yml` (parity steps on 1.21.11); `tools/run-fabric-server/` (fixes only; named); the fixtures' READMEs (counts on 1.21.11) |
| B1384 | `docs/guide/` (`targets.md` with its "Moving to a newer Minecraft", a new `older-versions.md` or a section of `targets.md` (named), `getting-started.md`, `playing-and-testing.md`), `docs/site/.vitepress/config.ts` (if a page is added), `CHANGELOG.md` `[Unreleased]`, `app/test/search/golden-queries.json`, the search words' files (named), `packages/ai/src/prompt/` (one sentence) and the prompt's truth tests, any e2e spec whose words moved (named) |

## 5. The briefs

### B1370 The spike: 1.21.11, data and runtime (wave W0; high; Gradle and server)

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

### FX7 Change this mod's listing for a Modrinth-pinned base (wave W0; medium; S)

- **Purpose:** ADR 0151 F31: an add-on whose base is a Modrinth pin shows the mod's listing on its page, as an `original/` base does.
- **Read first:** ADR 0151 D11, R2, F17 and F31; section 1 C7; `whats-in-mod/parts/add-on.part.tsx`; `bring-in/changed-jar-plan.ts` (`baseOf`, `PINNED_BASE_NOT_THE_SAME`); B1350's commit `9cdabdc0`.
- **Owner files:** the FX7 row of section 4.
- **Work:** export the base resolver from `changed-jar-plan.ts` (renamed if clearer; no behaviour change). In `useBase`, a pinned base shows one plain line and a button ("List <mod> from Modrinth" or a better sentence, listed in the report); on the press only (no network before it), the base is fetched or taken from the download cache by the resolver, its SHA-512 checked, opened as `{ type: 'download', sha512, fileName }`, and listed as an `original/` base is; a failed download or a wrong hash says so in a plain sentence and shows no listing. The `original/` path is unchanged.
- **Exit criteria:** a new test of the add-on part over a made-up pinned base served by a test double: the button and no listing before the press, the listing after, a wrong hash refused, no network; an `original/` add-on as before; the changed-copy tests unchanged; typecheck, lint; check-size (first paint 0, renderer within 3 KB).
- **Out of scope:** **Change this mod** writing a pinned base (F31's second half); F30.

### FX8 `gitlab.com` among the modpack download hosts (wave W0; medium; S)

- **Purpose:** ADR 0151 F20, on ADR 0158's vetoable default 8.
- **Read first:** ADR 0151 R3, F20; section 1 C8; B1352's DEVLOG entry (what it tried).
- **Owner files:** the FX8 row of section 4.
- **Work:** read once, read-only and with no key: Modrinth's format page (`support.modrinth.com/en/articles/8802351-modrinth-modpack-format-mrpack`), `docs.modrinth.com`, and Modrinth's server source on GitHub (`WHITELISTED_MODPACK_DOMAINS`). If a Modrinth page or source lists `gitlab.com`: keep it, quote the list with the date and source in the comment, and remove "(verify at implementation)". If none does: remove `gitlab.com`, the comment saying why with the date; a modpack file from it is then planned as a file from another host (the existing path, its sentence unchanged unless it names the hosts), and `modpacks.md`'s host line follows.
- **Exit criteria:** the sources read (URL, answer, date) in the report; the interop tests for the host list (kept or removed, with a file from `gitlab.com` planned accordingly); `bring-in-more-path` unchanged and green once; typecheck, lint, check-deps.
- **Out of scope:** other hosts.

### FX9 More `@msm/interop` folders free of side effects in the renderer (wave W0; medium)

- **Purpose:** ADR 0151 F34: first paint lower, as B1354 did for `packs/`.
- **Read first:** ADR 0126 D2 and D4; B1354's commit `47fe0801` and DEVLOG entry; `app/electron.vite.config.ts` (`RENDERER_SIDE_EFFECTS`); `packages/interop/src/index.ts` and each folder's `index.ts`.
- **Owner files:** the FX9 row of section 4.
- **Work:** for each folder the renderer's build reaches through the `@msm/interop` barrel, check that every module only declares constants, types, functions and classes (no top-level call with an effect, no registration, no global write); measure first paint from an empty `app/out` with that folder added to `RENDERER_SIDE_EFFECTS` (with B1354's comment style); keep only the folders whose entry lowers first paint, each with its bytes in the comment.
- **Exit criteria:** first paint lower than the brief's base (each kept folder's bytes in the report; a folder that saves nothing is not added); the tests of the features the kept folders serve (named) and `pnpm --filter @msm/app smoke` green; typecheck, lint, check-deps.
- **Out of scope:** splitting modules or moving code.

### FX10 The search golden report regenerated (wave W0; medium; S)

- **Purpose:** ADR 0151 F35.
- **Read first:** `docs/reference/search-golden-report.md` (its scoring and its sections since B666); `app/test/search/golden.test.ts`, `golden-runner.ts`.
- **Owner files:** the FX10 row of section 4.
- **Work:** run `GOLDEN_REPORT=<scratch file> pnpm --filter @msm/app exec vitest run test/search/golden.test.ts`; add a section "At the 1.5.38 build (FX10, 2026-12-15)" with the per-configuration tables (mc-26.3 and the mc-26.4 release, both names settings, empty and sample mod), the bars, what still misses, and the queries added since the last section (by brief, from `git log` of `golden-queries.json`); correct the header's target line (26.4 is the release).
- **Exit criteria:** the report's numbers equal the run's (the command and its output file named); every bar met or each miss named; no code, query or expectation changed.
- **Out of scope:** search ranking or words.

### B1371 The spike folded in (wave W0b; orchestrator)

ADR 0158 amended after the spike ("Amended after the spike (B1370)"): each OQ's answer in brief; D5's pin, D6's `pack.mcmeta` form and folder keys, D7's lazy hook (and which brief adds it), D8's choice (full port or named features left out), D12's shares as measured; the briefs below rewritten where the answers move them (files, exit criteria, shares), and section 7's planning note.

### B1372 `tools/new-target --older`, and `check-deps` for the older line (wave D1; medium)

- **Purpose:** ADR 0158 D13.
- **Read first:** ADR 0158 D7, D13 and the amendment; ADR 0136 D11, F7 to F11, F16; `tools/new-target/README.md` and its tests; `tools/check-deps/index.ts` (`VERSION_FACT`, `CONVERSION_FACT`, check 6) and tests; B1370's step 3 notes.
- **Owner files:** the B1372 row of section 4.
- **Work:** `--older` with `--from <the oldest target> --version <v>`: the new target with no `previous`, `support: 'older'` set, its own `CHANGES.md` and `VERIFY.md`; the oldest current target's change set from it written into that target's `src/changes/` (`generated.json`, `generated.additions.json`, `generated.vanilla-files.json`, `CHANGES-draft.md`) with a `VERIFY.md` section naming the hand steps B1381 takes (`curated.ts`, `index.ts`, `migrate.ts`, `removed-ids.ts`, `previous`, `migrateFrom`); `--dry-run` as today; `--check` lists an older line's patch releases. `check-deps`: `VERSION_FACT` catches `'1.21.11'`, `"1.21.11"` and `mc-1.21.11` (an older Minecraft release written as a string or an id), not the plugin API's `x.y.0`, Bedrock's three-digit patches or Blockbench's format numbers (each a test); `1.90.1` named as the invented older test version.
- **Exit criteria:** the tool's tests with a fixture older target (made from the repository's oldest target with planted changes, as the existing tests do); a dry run of the real `--older` for 1.21.11 into a temporary folder succeeding (its summary in the report, nothing written into the repository); `check-deps`' tests and `node tools/check-deps/index.ts` green on the repository; `pnpm --filter @msm/tools test`; typecheck, lint.
- **Out of scope:** making the real target (B1375).

### B1373 Plugin API and `@msm/targets` for an older target (wave D1; medium)

- **Purpose:** ADR 0158 D3 and D6.
- **Read first:** ADR 0158 D3, D6, D7 and the amendment; `packages/plugin-api/CLAUDE.md`; `packages/plugin-api/src/target.ts` (`TargetChannel`, `VersionedDataFolderKey`, `folders.dataSince`); `packages/targets/all/src/index.ts` and tests.
- **Owner files:** the B1373 row of section 4.
- **Work:** `TargetFacts.support?: 'older'` (`@experimental`, documented as ADR 0158 D3 words it); the `VersionedDataFolderKey` members B1370 listed (folders 26.x has and 1.21.11 lacks), with each key's doc; the lazy change-set hook if the fold gave it to this brief; the plugin API's minor version, changelog and API report. `@msm/targets`: `defaultTargetId` the first `release` target that is not `support: 'older'`; `releaseTargets` keeps older targets (a move up is offered from them); a test with a made-up older target (`1.90.1`).
- **Exit criteria:** plugin API tests and the API report; `@msm/targets`' tests (the default unchanged; a made-up older target never the default and sorted last); every built-in plugin still declaring `^1.0.0` builds; `pnpm typecheck`, lint, check-deps; check-size (first paint within 500 bytes).
- **Out of scope:** the real target; the app's words (B1379).

### B1374 The runtime's build for 1.21.11 (wave D1; high; Gradle)

- **Purpose:** ADR 0158 D8's build half: one tree that builds for 26.3, 26.4 and 1.21.11.
- **Read first:** ADR 0158 D8 and the amendment; ADR 0038; `engine-mod/CLAUDE.md`; `build.gradle.kts`, `settings.gradle.kts`, `gradle.properties`, `versions/`; `parity/`'s build files; B1370's steps 8 to 10.
- **Owner files:** the B1374 row of section 4.
- **Work:** `versions/<mc>.properties` gain `java_release` and the Loom variant (26.x: 25 and the non-remapping plugin, as today); `versions/1.21.11.properties` from B1370's answers with sources and dates (`minecraft_dependency` as Fabric reads a release range); `settings.gradle.kts` and `build.gradle.kts` pick the plugin, `options.release` and, for the remapping variant, `mappings loom.officialMojangMappings()`; the parity build reads the same facts; shared code at the Java 21 level (`Projectiles.java`'s three unnamed patterns and any other found, behaviour unchanged).
- **Exit criteria:** `./gradlew build` and `-Pmc=26.4` green with every required GameTest (974 each), `-PwithoutGeckolib` once; the jars of 26.3 and 26.4 byte-compatible in behaviour (their GameTests); `./gradlew -Pmc=1.21.11 compileJava` reaches the compiler and fails only with the errors B1370 classified (the count in the report, nothing else failing: Loom's setup, mappings and dependencies resolved); `./gradlew -p parity build` on both 26.x versions; `node tools/check-deps/index.ts` (if check 6 needs a 1.21.11 entry before the target exists, the note goes to B1375).
- **Out of scope:** the overlay (B1376); CI (B1380).

### B1375 `mc-1.21.11` made, verified and wired (wave D2; high)

- **Purpose:** ADR 0158 D1, D3, D5, D6 and D11's facts: the packs half's target.
- **Read first:** ADR 0158 and its amendment; `packages/targets/CLAUDE.md` in full; ADR 0136 "Close (B827)" steps 1 to 7; ADR 0149 D1 and D2 (the worked example); B1372's report; B1370's README.
- **Owner files:** the B1375 row of section 4.
- **Work:**
  1. `node tools/new-target/index.ts --from mc-26.3 --version 1.21.11 --older` (dry run first), with the vanilla-mcdoc pin of the amendment. The change set it writes into `mc-26.3/src/changes/` is **not** committed by this brief (it is B1381's); the brief commits only the new target.
  2. Work through `VERIFY.md`: every hand-verified fact read again for 1.21.11 and recorded in `mc-1.21.11/CHANGES.md` with date and source, or left out with its feature (ADR 0158 D9: no `paper`, no `loadJavaProject`, no `loadBedrockAddonFacts`, no `loadPreviewFacts`, no `redstone`, no `loadBuildingFacts`, no `worldgen.designer`, no `fabric` and no `geckolib` until B1382, no `loadConversionFacts` unless it is version-free); `support: 'older'`; `java` from OQ1; `worldgen.terrainPreview` derived and pinned against the cached 1.21.11 client jar as `all/test/terrain-preview.test.ts` pins 26.x's; `loadPackHistory` (the same file as the other targets).
  3. Wire it: `@msm/targets`, the tsconfig references, the workspace, `check-deps`' layers line; the real-data tests of `all/test/` pass on it, with each vanilla-mcdoc in-place edit that breaks 1.21.11 corrected in `vanilla-corrections.ts` with `until` (each a test).
  4. If the amendment shares one vanilla-mcdoc file between targets, the main build writes it once by content and `readVendored` finds it for both (named).
- **Exit criteria:** `pnpm --filter "@msm/target-*" test` with the new target; `all/test/` on three targets; `pnpm test` for schemas, plugins and exporters with 26.3's and 26.4's goldens unchanged (the 1.21.11 cases are B1377's); `node tools/check-deps/index.ts`; `node tools/coverage-check/index.ts` run and its rows for 1.21.11 handed to B1378 (the tool may fail until then; named); typecheck, lint; check-size (first paint within 4,500 bytes, renderer within 120 KB, `app.asar` within 420 KB).
- **Out of scope:** lowering changes (B1377); the app's words (B1379); the change set into 26.3 (B1381).

### B1376 The runtime's 1.21.11 overlay, part 1: the main source set (wave D2; high; Gradle)

- **Purpose:** ADR 0158 D8: the shared tree compiles and the runtime starts on 1.21.11.
- **Read first:** ADR 0158 D8 and the amendment; `engine-mod/CLAUDE.md` (seams, the clean room); `engine-mod/src/mc/26.3/` and `26.4/` (every seam); B1370's error classes; B1374's report.
- **Owner files:** the B1376 row of section 4.
- **Work:** `engine-mod/src/mc/1.21.11/java/` with an implementation of every existing seam and the new seams the errors need (each new seam with its 26.3 and 26.4 implementations moving the existing code unchanged); features the amendment leaves out on 1.21.11 refused at load with a log line naming the feature, never silently. `javap` of the 1.21.11 jar as Loom maps it for signatures only.
- **Exit criteria:** `./gradlew -Pmc=1.21.11 compileJava` green; a 1.21.11 dedicated server with the runtime alone starts and stops cleanly (`./gradlew -Pmc=1.21.11 runServer` headless or `tools/run-fabric-server`'s start check; log tail in the report); `./gradlew build` and `-Pmc=26.4` unchanged (974 GameTests each); the overlay's size (files, lines) against B1370's estimate.
- **Out of scope:** the client, GameTests and CI (B1380).

### B1377 Lowering and vanilla packs on 1.21.11 (wave D3; medium)

- **Purpose:** ADR 0158 D2 and D6: every kind lowers on 1.21.11 or is refused in words; the packs exported for 1.21.11 load.
- **Read first:** ADR 0158 D2, D6, D10 and the amendment; ADR 0149 D4 (`dataSince`, `msm.datapack.not-in-this-version`); `packages/plugins/CLAUDE.md`; `packages/exporters/CLAUDE.md`; B1370's step 4 and 5 results; B1375's report.
- **Owner files:** the B1377 row of section 4.
- **Work:** each kind whose folder 1.21.11 lacks refuses through `dataSince` with its templates offered only where the folder exists; each folder 1.21.11 names differently comes from `folders`; the vanilla pack exporters write `pack.mcmeta` in the form the amendment chose; ADR 0144's no-mod rules overlay on 1.21.11's data pack as on 26.x's; a library test that lowers and validates every starter and example on 1.21.11 and pins the counts (passing, refused by reason); 1.21.11 goldens for the sample data pack and resource pack; `tools/check-project --target mc-1.21.11` over `fixtures/sample-datapack` and `sample-resourcepack`.
- **Exit criteria:** the plugins' and exporters' tests with 26.3's and 26.4's goldens unchanged; the library's 1.21.11 counts test; the 1.21.11 packs started on a 1.21.11 vanilla server once with `/datapack list` and a clean log (log tail in the report; no Gradle needed: the server jar in a scratch folder on Java 21); typecheck, lint, check-deps; check-size (renderer within 10 KB, first paint 0).
- **Out of scope:** the Fabric content jar (B1382).

### B1378 Coverage, the audits' lines and the terrain preview on 1.21.11 (wave D3; medium)

- **Purpose:** ADR 0158 D10 and D11.
- **Read first:** ADR 0158 D10, D11; `tools/coverage-check/README.md`; `docs/COVERAGE-AUDIT.md` section 1; `docs/LIVE-VIEW-AUDIT.md`; `packages/terrain/CLAUDE.md`; B1370's OQ5 and OQ9; B1375's report.
- **Owner files:** the B1378 row of section 4.
- **Work:** `reasons.json` lines for every 1.21.11 row without a kind (`waits` on ADR 0158 "older-only content", or the existing reason where the row is the same as 26.x's); `@msm/terrain` fixes for 1.21.11's worldgen data, with a test that skips without a cached 1.21.11 jar; the live views that read a fact 1.21.11 lacks show their older-version line instead of failing (named). The audits' new sections as lines in the report for the close.
- **Exit criteria:** `node tools/coverage-check/index.ts` exit 0 and its test; the terrain tests (with a jar locally: the map drawn for one seed, approximate parts named); typecheck, lint; check-size (renderer within 10 KB).
- **Out of scope:** the audit files themselves (orchestrator).

### B1379 The app: the picker, the words, Play without mods (wave D3; medium)

- **Purpose:** ADR 0158 D3 and D9: the user sees 1.21.11 as an older version and knows what it lacks before choosing.
- **Read first:** ADR 0158 D3, D9, D11; ADR 0149 D5 as built; `wizard-model.ts` (`targetLabel`, `NOT_YET_THINGS`, `notYetLines`), `StarterWizard.tsx`, `session/version-words.ts`; Play without mods (ADR 0084, 1.5.11); `app/CLAUDE.md`.
- **Owner files:** the B1379 row of section 4.
- **Work:** `targetLabel` adds "(older version)" for `support: 'older'`; `NOT_YET_THINGS` grows to D9's table, each read from its fact; the older wording "<thing>: not on this older version"; the status bar and the export dialog name the version the same way; the export dialog's Fabric route says it is not on 1.21.11 until `fabric` exists; `version-words.ts` names the version that has a refused thing on an older target; Try it's one line on an older target (D11); Play without mods on 1.21.11 on Java 21 from `target.java` (fixed only if it is not already right). e2e `older-version-path`: New project on 1.21.11, the picker's lines, a data pack made and exported, Play without mods started through the e2e launch stub, the export dialog's Fabric line.
- **Exit criteria:** the wizard model's tests (lines from facts on a made-up older target, unchanged on 26.4); `older-version-path` green three runs in a row under `xvfb-run -a`; one golden query ("older minecraft version") first; typecheck, lint; check-size (first paint within 600 bytes, renderer within 25 KB).
- **Out of scope:** moving mods (B1381); Fabric (B1382).

### B1380 The runtime's 1.21.11 overlay, part 2: client, GameTests, CI (wave D3; high; Gradle)

- **Purpose:** ADR 0158 D8: the required GameTests and the client GameTests on 1.21.11, held by CI.
- **Read first:** ADR 0158 D8 and the amendment; B1376's report; `engine-mod/src/gametest/`; `.github/workflows/ci.yml`'s `engine-mod` job.
- **Owner files:** the B1380 row of section 4.
- **Work:** the client seams and GameTest seams in `src/mc/1.21.11/` (`java` and `gametest`); GameTests the amendment leaves out named in one list the build reads, each with its reason; CI's matrix gains `"1.21.11"` with Java 21 for the game beside JDK 25 for the build (the eject steps skipped on a version without a Java project, by the target's facts, as the GeckoLib steps are by `steps.facts`), `actionlint` clean.
- **Exit criteria:** `./gradlew build -Pmc=1.21.11` green with the required GameTests (count against 974, the left-out list named); the client GameTests on 1.21.11 under the HANDOFF's command; 26.3 and 26.4 unchanged; CI's 1.21.11 leg green on the brief's branch (run id); the leg's time against the 26.3 leg's.
- **Out of scope:** the content jar and Play (B1382); parity (B1383).

### B1381 Moving mods between 1.21.11 and 26.x (wave D4; high)

- **Purpose:** ADR 0158 D7.
- **Read first:** ADR 0136 in full (D2 to D11, F3); ADR 0158 D7 and the amendment; `packages/targets/mc-26.4/src/changes/`, `migrate.ts`, `removed-ids.ts` (the worked example); `packages/core/src/upgrade/`; B1372's `VERIFY.md` section; B1377's report.
- **Owner files:** the B1381 row of section 4.
- **Work:** run B1372's `--older` change-set half for `mc-26.3` (or take B1375's scratch output, regenerated); `curated.ts` (renames proved by shape against both vanilla-mcdoc builds, sentences, hints, in-game checks), `index.ts`, `migrate.ts`, `removed-ids.ts`, `previous: 'mc-1.21.11'`, `changes`, `migrateFrom`, `@msm/target-migrate` in `package.json`; the set loaded lazily if the amendment says so; `@msm/core` `upgrade/` across three targets, both directions; the app offers 1.21.11 in Move to another Minecraft version… for a 26.x mod, with the report's "cannot come" part; a 1.21.11 mod gets the upgrade notice. e2e `older-move-path`: a 1.21.11 example moved to 26.4 and back; a 26.4 example moved down with its report.
- **Exit criteria:** `test/changes.test.ts` (`diff-targets --check` up to date) and `migrate.test.ts` on `mc-26.3`; every example's move from 1.21.11 to 26.4 needs nothing or is named (counts); `older-move-path` green three runs in a row; 26.3 to 26.4 moves unchanged (the existing tests); one golden query first; typecheck, lint, check-deps; check-size (first paint within 400 bytes, renderer within 20 KB, `app.asar` within 50 KB).
- **Out of scope:** moving Java projects (none on 1.21.11).

### B1382 Fabric mods on 1.21.11 (wave D4; high; Gradle and server)

- **Purpose:** ADR 0158 D2's second half: the target's `fabric` facts, the content jar, Play and Test in Minecraft, the installer.
- **Read first:** ADR 0158 D2, D8, D9; ADR 0027, ADR 0038 D3 and D4, ADR 0029 and ADR 0030 (GeckoLib); B1380's report; `app/src/main/platform/node-platform.ts` (`runtimeJar`); `app/electron-builder.yml`; `.github/workflows/release.yml`; `tools/run-fabric-server/`.
- **Owner files:** the B1382 row of section 4.
- **Work:** `mc-1.21.11/src/target.ts`' `fabric` (Loader, API, Loom, range, Gradle) equal to `versions/1.21.11.properties` (`check-deps` check 6), and `geckolib` if OQ14 found a build (read again on Modrinth, hashed in a scratch folder, never committed); the content jar nests the 1.21.11 runtime jar; Play and Test in Minecraft on 1.21.11 with the runtime and Java 21; the release workflow builds the third runtime jar into `resources/runtime/`; `tools/run-fabric-server` starts 1.21.11 servers on Java 21.
- **Exit criteria:** the sample mod's content jar for 1.21.11 starts on a 1.21.11 Fabric server with the runtime (`tools/run-fabric-server`, log tail); the exporters' 1.21.11 content jar golden; the picker no longer says "Fabric mods: not on this older version" (the wizard test reads the facts); the app's Play and Test in Minecraft tests for 1.21.11; `dist:dir` holding three runtime jars; check-deps; typecheck, lint; check-size (renderer within 5 KB, `app.asar` within 15 KB).
- **Out of scope:** parity (B1383); the Java project (reserve B1388).

### B1383 Parity on 1.21.11 (wave D5; medium; Gradle and server)

- **Purpose:** E7: the parity fixtures' counts on 1.21.11.
- **Read first:** `engine-mod/parity/`; ADR 0033 D5; the fixtures' READMEs; CI's parity steps; B1382's report.
- **Owner files:** the B1383 row of section 4.
- **Work:** `engine-mod/parity/src/mc/1.21.11/` (the parity seams); the parity GameTests of every sample fixture on its 1.21.11 content jar through `tools/run-fabric-server`, as CI runs them on 26.x; CI's parity steps on the 1.21.11 leg; each failing case fixed at its cause in its owner's code if it is the runtime's (named) or listed with its reason.
- **Exit criteria:** the counts per fixture on 1.21.11 against 26.4's (each difference named); CI's 1.21.11 leg green with parity (run id); 26.x unchanged.
- **Out of scope:** the ejected parity (no Java project on 1.21.11).

### B1384 Guide, changelog, search words and the AI helper's sentence (wave G; medium)

- **Purpose:** the batch said where the user reads it, and findable.
- **Read first:** section 3; every brief's report and section 7; `docs/guide/targets.md`; the AI prompt's truth tests.
- **Owner files:** the B1384 row of section 4.
- **Work:** the guide: what an older version is, what 1.21.11 has and lacks (from the facts, as the picker says it), moving a mod between 1.21.11 and 26.x, Play without mods and with Fabric on 1.21.11, Java 21; search words for every new sentence with golden queries ("older version", "1.21", "1.21.11", "move my mod to an older minecraft"); `CHANGELOG.md` `[Unreleased]`; one sentence in the AI prompt (an older target and what it lacks) within +300 characters with its truth test.
- **Exit criteria:** the search suite's golden first rates not lower; the guide's own tests (links, anchors) green; the AI prompt truth tests; any touched spec green three runs in a row; `pnpm build`, `dist:dir` and check-size with `app.asar` reported.
- **Out of scope:** reserves.

### B1385 Close (wave C; orchestrator)

ADR 0158 accepted with findings ("Close (B1385)": what shipped by brief with commits, each decision as built, the spike's answers as they held, counts (library on 1.21.11, GameTests, parity), budgets, findings and the vetoable defaults); ADR 0151's F20, F31, F34 and F35 closed with FX7 to FX10; DESIGN sections 1 (the non-goal row), 9 (an older line in the support policy, `support`, the third target), 10 (Java 21 for the shared code, the remapping Loom for 1.21.11) and 13 if Play's instance moved; ROADMAP's section ticked with a Milestone Log row; the audits' sections from B1378's lines; HANDOFF's "Waiting on the user" item 65 (section 2's eight questions; the checks: a data pack and a resource pack in a 1.21.11 client, a Fabric mod made on 1.21.11 in Prism Launcher on Windows, a mod moved from 1.21.11 to 26.4); the root `CLAUDE.md` (the targets, the Java rule) and `packages/targets/CLAUDE.md` (the older line, `--older`, the removed "Don't add pre-26.1 targets" line) and `engine-mod/CLAUDE.md`; this plan folded into the ADR and deleted; then the release cut; then ADR 0159's plan.

## 6. Reserves

Each on the user's word, or the main session's when its trigger is met:

- **B1386 Minecraft 1.21.1, packs only** (ADR 0158 D1): a second older target with `pack_format` metadata; the folder renames of 1.21 already in the pack history. Trigger: the user's word, or ADR 0159 (NeoForge) asking for it.
- **B1387 Paper on 1.21.11**: `paper` facts from Fill's `STABLE` 1.21.11 builds (OQ17) and `engine-paper` on 1.21.11.
- **B1388 The Java project on 1.21.11**: `mc-1.21.11/src/java-project/` seams over `@msm/target-java-project` (ADR 0157), the eject's CI steps on the 1.21.11 leg.
- **B1389 Export for Bedrock from 1.21.11**: `bedrock-addon-facts/` measured on 1.21.11 (ADR 0155).
- **B1390 Try it's measured facts on 1.21.11**: `PreviewFacts`, redstone, the push sweep and vibrations measured by the runtime's GameTests on 1.21.11 (ADRs 0138, 0147).
- **B1391 Copy a building's facts on 1.21.11** (ADR 0145): `tools/measure-building-facts` on 1.21.11 and the region writer.
- **B1392 The World designer on 1.21.11** (ADR 0139): `worldgen.designer` facts and the designer parity on 1.21.11.

Anything a brief finds beyond its scope is a finding for the close, not a new brief, unless the user approves it.

## 7. Notes from implementation

- **Planning (orchestrator, 2026-12-15).** No network was used: 1.21.11's identity is from the targets' vendored pack history; everything else upstream is the spike's (OQ1, OQ10, OQ14, OQ17). The other orchestrator drafts ADRs 0159 to 0162 at the same time; this plan claims plugin API's next minor only at B1373's merge, and touches none of the files those ADRs are likely to need until wave D1 (the polish batch's files are named in section 4). The room in section 1 is ADR 0151's last measure; nothing was built at planning.
- Briefs add their notes here through the orchestrator.
