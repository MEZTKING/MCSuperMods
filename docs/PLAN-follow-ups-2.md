# Follow-ups 2: plan and briefs

Orchestrator, 2026-12-12, at commit `0115a48d` (1.5.37 being released; no plan open). The user's standing words are "keep going and start the next batch after publishing" and "do all the recommended". This plan carries only fixes and gaps in features the user has already approved, and the one approved reserve whose upstream build now exists:

- [ADR 0151](adr/0151-bring-in-a-pack-or-mod.md)'s findings **F16 to F24, F28 and F29** ("Close of the amendment (B1348)"): the changed copy, modpacks and Bedrock packs as R2 to R4 decided them, where the build fell short.
- [ADR 0157](adr/0157-java-project-on-every-target.md)'s findings **F2 to F5** ("Close (B1348)"): the eject's emitted comments, `tools/new-target`'s missing entry, CI's first run on 26.4, the runtime's Mixin comment.
- [ADR 0154](adr/0154-datapack-performance-check.md)'s finding **F7**: Export as a Map does not leave out the measure's pause pack (named in the batch's notes; a bug, not a feature).
- [ADR 0149](adr/0149-minecraft-26-4-release.md)'s reserve **B1219** (GeckoLib on 26.4), approved by the user on 2026-12-10 ("do all of them") and waiting only for a Fabric GeckoLib build for 26.4 on Modrinth, which now exists (section 1, U2). Design: ADR 0157 "Amendment (2026-12-12): GeckoLib on 26.4 (B1219)" (Proposed, this commit).

Brief ids: new briefs are **B1349 to B1361**; the reserve keeps its own id (**B1219**).

What this batch brings:

| Source | What | Carried by |
|---|---|---|
| ADR 0151 F16, F18 | **Test in Minecraft** installs an add-on's changed copy as Play does; **Reload** no longer writes the add-on's packs above the copy | B1349 |
| ADR 0151 F17 | A changed copy made from a Modrinth-pinned base as well as from `original/` (R2 named both) | B1350 |
| ADR 0151 F19, F21 | A brought-in modpack's export writes the pack's own Fabric Loader where the target accepts it; kept copies leave the modpack's instance when they leave the modpack | B1351 |
| ADR 0151 F20, F22 | A main-side e2e seam for `modpacks:downloadFiles` over a stub, the e2e pressing **Download them**; `gitlab.com` checked on Modrinth's format page if it answers | B1352 |
| ADR 0151 F23 | A Bedrock pack's TGA `pack_icon` converted; Bring in's refused answer carries its path | B1353 |
| ADR 0151 F24 | The modpack planning out of the first paint | B1354 |
| ADR 0151 F28, F29 | The flaky-test suspects made deterministic; "change a mod's jar" finds the changed copy | B1355 |
| ADR 0157 F2, F3, F5 | The eject's stale emitted comments fixed on 26.4 through seams (26.3 byte for byte); `tools/new-target` writes `sync-runtime-sources`' entries; the runtime's `EntityFluidMixin` comment | B1356 |
| ADR 0154 F7 | Export as a Map leaves out `msm_dev_measure_pause` | B1357 |
| ADR 0157 F4 | CI's first run of the eject on 26.4 read and named | B1358 |
| ADR 0149 B1219, ADR 0157 F6 | GeckoLib on 26.4: the facts, the runtime, Play and the content jar, and the eject | B1219 |
| All of the above | The guide's limits, the changelog, search words | B1360 |

**Not in scope** (each needs the user's new word, waits for upstream, or is already done):

- **B1218 Paper on 26.4**: PaperMC's Fill lists only `ALPHA` 26.4 builds (section 1, U1); ADR 0134 D1 and ADR 0149 D6 wait for the first `STABLE` one. Read again at the next release cut.
- **ADR 0151 F26 and ADR 0155 F15** (a Java id's `/` comes back as `_` or `.`): Bedrock documents no way to keep `/`; changing the export's names is a new decision, not a fix.
- **ADR 0155 F16 and its B1330** (Bedrock's own vanilla names) and **B1320 to B1329**: not approved.
- **ADR 0151 F27** (real files not tried): the user's check, HANDOFF item 63.
- **ADR 0151 F25**: done by FX1 (`5c5a70fb`).
- **The 26.3 facts in shared code** (`VANILLA_PROJECTILE_ITEMS`, `VANILLA_MOB_EFFECTS`, `PARTICLE_OPTIONS` and `OPTION_PARTICLES`): already moved into each target's seams by B1342 (section 1, C1); nothing left to do.
- ADR 0151's first close's findings F1 to F15 and its named follow-ups; the reserves of ADRs 0150 (B1234 to B1236), 0152 (B1271 to B1273), 0153 (B1285 to B1287) and 0154 (B1297 to B1299); ADR 0154's other follow-ups (B1291's renderer growth through `@msm/sim`'s barrel); the AI prompt's trim pass (reserve B695). On the user's or the main session's word.
- Any new feature, new door or new AI helper words (no new door is added, so the prompt is not touched).

## 1. What was checked, and what is true in the code

Checked at `0115a48d` and on public endpoints on 2026-12-12 with read-only GETs through the proxy, no keys (nothing downloaded into the repository):

- **U1 Paper.** `https://fill.papermc.io/v3/projects/paper` lists `26.4`, `26.4-rc-2` and `26.4-rc-1` under 26.4. `…/versions/26.4/builds` lists builds up to **64** (2026-12-11T19:01:43Z), every one on the `ALPHA` channel; `…/versions/26.4/builds?channel=STABLE` answers `[]`. 26.3's newest `STABLE` build is still 273. **B1218 waits.**
- **U2 GeckoLib.** `https://api.modrinth.com/v2/project/geckolib/version?loaders=["fabric"]` (220 versions): **`5.6-alpha-1`**, version id `L2ekeT1K`, `version_type` `alpha`, `game_versions` `["26.4"]`, loaders `["fabric"]`, published 2026-12-10T11:20:58Z, one file `geckolib-fabric-26.4-5.6-alpha-1.jar` of 1,203,320 bytes, no dependencies listed; the newest releases are 5.5.8 (26.2) and 5.5.7 (26.3, MSM's pin). ADR 0149 D6's trigger for B1219 is "a Fabric GeckoLib build for 26.4 on Modrinth" (unlike Paper's, it names no channel), so **B1219 runs**, on the decision in section 2 (D-h).
- **U3 `gitlab.com`.** Modrinth's format page (`support.modrinth.com/en/articles/8802351-modrinth-modpack-format-mrpack`) answered **403**; `docs.modrinth.com/docs/modpacks/format_definition/` and the old docs repository's raw files answered 404. `gitlab.com` stays "(verify at implementation)" unless B1352's one try reads the page.
- **C1 The 26.3 facts in shared code.** `VANILLA_PROJECTILE_ITEMS`, `VANILLA_MOB_EFFECTS` and `PARTICLE_OPTIONS` are in `packages/targets/mc-26.3/src/java-project/seams.ts` (lines 41, 62, 111) and `mc-26.4/src/java-project/seams.ts` (39, 61, 111), handed to the generator as `vanilla` (lines 949 to 951 and 1052 to 1054); `OPTION_PARTICLES` no longer exists; `packages/targets/java-project/src/` names none of them (ADR 0157 "Each decision as built" D2). The note that called them shared was written before B1342 merged.
- **C2 The changed copy.** `app/src/main/platform/play.ts` installs the copy in place of the mod on **Play with it** (from line 751); its `runReload` (from line 936) writes every reloadable change, the add-on's pack files among them, above whatever is in `mods/`; `app/src/renderer/src/session/project-session.ts` `testInMinecraft` (line 4095) calls `testInMinecraft.run(target.id, modId, data)` with the add-on as a pack over the base, as before B1258; the copy is made by `app/src/main/bring-in/changed-jar.ts` from `original/` only, its plan by `app/src/renderer/src/bring-in/changed-jar-plan.ts`; Play's side is `app/src/renderer/src/bring-in/add-on-play.ts`.
- **C3 Modpacks.** `packages/exporters/src/modpack/mrpack.ts` line 102 writes `dependencies: { 'fabric-loader': input.fabricLoader, minecraft: … }` with the target's loader; `packages/interop/src/packs/mrpack.ts` line 689 already reads the pack's own (`fabricLoader`); `packages/core/src/modpack/modpack.ts` (`msm.modpack.json` format 1) has no loader field; `app/src/main/platform/test-in-minecraft.ts` installs kept files from line 424 and nothing removes one that has left the modpack. `MRPACK_DOWNLOAD_HOSTS` is in `packages/interop/src/packs/mrpack-hosts.ts`; `app/src/main/e2e-hooks.ts` has the Modrinth stub `MSM_E2E_MODRINTH` (lines 48, 279 to 293) and no seam for the other hosts.
- **C4 Bring in.** `app/src/shared/bring-in.ts` line 221: `bringIn:open`'s answer refuses a modpack or a world with `kind` and no path; the refused step's **Open it in the Modpack Studio** (B1344) then gives the Modpack Studio no file. Bedrock pictures are converted from TGA by `app/src/main/bring-in/bedrock.ts` and `write-project.ts` (`convert: 'tga-to-png'`); the pack's `pack_icon.tga` is left out (F23).
- **C5 The eject's comments.** `packages/targets/java-project/src/emitters.ts` line 331 ("every project mob is") and `EmitterSources`' class comment; `templates/boats-java.ts` lines 10 to 12 and 70 (`BoatDispenseItemBehavior`); `packages/targets/mc-26.4/src/java-project/seams.ts` lines 1044 and 1049 ("26.4-snapshot-7"); `engine-mod/src/mc/26.4/java/dev/mcsupermods/runtime/mixin/EntityFluidMixin.java` line 22 ("Fabric API 0.165.4"). `tools/sync-runtime-sources/index.ts` holds `SEAMS_BY_TARGET` (line 127), `VERSION_MIXINS` (137) and `MOB_RENDERER_EDITS` (167); `tools/new-target/` (`make.ts`, `derive.ts`) writes none of them.
- **C6 GeckoLib's plumbing.** `engine-mod/versions/26.4.properties` leaves `geckolib_version` and `geckolib_modrinth_version_id` blank; `engine-mod/build.gradle.kts` (lines 125 to 133) compiles the bridge against `geckolib_compile_fallback_version_id` when the id is blank; `.github/workflows/ci.yml` sets `steps.facts.outputs.geckolib` from that id (lines 128 to 131), keys its download cache on `packages/targets/*/src/target.ts` (line 180) and exports the sample mob, creatures and client with `MSM_GECKOLIB_JAR` where the version has GeckoLib; `packages/exporters/src/java-project/index.ts` (lines 619 to 625): without GeckoLib facts only `geckolib` mobs stop the eject, with them every mob is drawn with GeckoLib and a `vanilla` mob gets `export.eject-uses-geckolib`; the version picker's "GeckoLib models: not yet for this version" comes from the facts (`components/wizard/wizard-model.ts` lines 499 and 500); the AI prompt says "a "geckolib" renderer on a target without GeckoLib" with no version (`packages/ai/src/prompt/not-available.ts`). `mc-26.4/src/target.ts` line 2435 carries the "No geckolib" comment.
- **C7 ADR 0154 F7.** `app/src/main/platform/map-export.ts` copies a world's `datapacks/`; the pack's name lives in the runtime's `engine-mod/src/main/java/dev/mcsupermods/runtime/dev/DevMeasure.java`.
- **C8 The flake.** FX1 (`5c5a70fb`) ran the search, guide, What's new and commands tests 30 times without a failure. Its suspects: `app/test/search/host.test.ts` (each layer's build time against 1,500 and 2,500 ms, lines 83 and 84; the last answer against 500 ms, line 130) and `app/test/search/feed.test.ts` (a real-timer `wait(20)` at line 129, the 300 ms debounce measured with `wait(PROJECT_DELAY_MS - 100)` and `wait(150)` at lines 153 to 155, `wait(50)` at line 180).
- **R Room** (B1346's measure at `311cd4d8`, from an empty `app/out`; FX1 changed one lazy sentence since): first paint 5,699,578 bytes (stop line 5,767,168: **67,590** of room); renderer 23,437,065 (stop line 23,907,532: **470,467**); `app.asar` 35,950,973 (stop line 36,700,160: **749,187**); AI prompt 108,433 characters (budget 110,400: **1,967**); plugin API 1.53.0; e2e 95 spec files.

## 2. Decisions and questions for the user

Each is a fix inside a decision the user approved (ADR 0151 R2 to R4, ADR 0157, ADR 0149 D6); none blocks a wave. The close records them in the ADRs; the ones the user may want to veto are asked with the checks (HANDOFF item 64):

- **D-a Test in Minecraft with a changed copy** (F16) does what Play does (R2 decision 4): when the add-on has a changed copy, the copy is made again from the add-on as it is now and goes in place of the mod, with none of the add-on's packs; without one, Test in Minecraft is unchanged.
- **D-b Reload with the copy in the game** (F18) writes nothing of the add-on above the copy. The jar cannot be swapped while the game runs (Windows holds it open), so the add-on's changes are counted as needing a restart and the result says so in words ("Your changes go into the changed copy the next time you press Play." or the brief's better sentence, listed in its report). Reloading the mod's own and other projects' files is unchanged. (Question 1.)
- **D-c A copy from a Modrinth-pinned base** (F17): the pinned file is fetched through `@msm/interop` `modrinth/` into MSM's download cache, checked against the pin's SHA-512 before the writer reads it, and never kept in the project; the copy is then made exactly as from `original/`.
- **D-d The modpack's own loader** (F19): `msm.modpack.json` (format 1, unchanged) gains an optional `fabricLoader`, written only when a brought-in pack names one; the export writes it when it is not older than the target's `fabric.loader` (compared as versions), else the target's, with one plain line in the export's result. A modpack made in MSM exports as today. (Question 2.)
- **D-e Kept copies tidied** (F21): the modpack's instance records which kept files it installed (in MSM's own record beside the instance's other records, never in the user's files) and removes those no longer in the modpack; a file MSM did not install is never removed.
- **D-f The refused answer's path** (F23): `bringIn:open`'s refusal of a modpack carries the chosen file's path, so **Open it in the Modpack Studio** opens that file's review without a second picker.
- **D-g A Bedrock pack's icon** (F23): a TGA `pack_icon` is converted to PNG like every other Bedrock picture and becomes the new mod's pack picture; a PNG icon is unchanged.
- **D-h GeckoLib on 26.4** (B1219; ADR 0157's amendment): MSM pins the newest Fabric GeckoLib build that names 26.4, a release when one exists, else GeckoLib's own test build (today `5.6-alpha-1`), and moves the pin when GeckoLib releases. GeckoLib is used only by mobs that ask for it (`renderer: geckolib`), so an alpha reaches only those mods. On 26.4 a Java project uses GeckoLib for every mob only when the project has a `geckolib` mob; a project without one keeps the runtime's renderer copied (ADR 0157 D5 as amended), so 26.4's goldens for such projects do not move. 26.3 is byte for byte. If the alpha does not build with the runtime or an ejected project, B1219 stops and goes back to waiting. (Question 3.)
- **D-i Deterministic tests** (F28): time is controlled by the test (fake timers, an injected clock, or the fastest of several runs against the same limit), never by a longer limit or a longer wait.

**Questions for the user** (vetoable defaults, built on "yes"; asked with the checks at the close):

1. While the changed copy is in the game, Reload leaves your add-on's changes for the next Play, because the copy can only be remade when the game is closed. Right?
2. A modpack you bring in keeps its own Fabric Loader version when you export it, unless it is older than the one MSM tests with for that Minecraft. Right?
3. GeckoLib's first build for Minecraft 26.4 is a test build (alpha); MSM uses it for mobs that ask for GeckoLib on 26.4, and moves to GeckoLib's release when there is one. Right?

## 3. Rules for every brief below

These add to `docs/HANDOFF.md` "Rules" and "Rules for every brief", which all apply (worktrees in the scratchpad, commits as the user with no credit or trailer lines and ` [skip ci]`, never `git config`, never `git stash`, never push, owner files complete, no loosened tests, `df -h` before building).

- **Read first:** root `CLAUDE.md`; this plan's sections 1 to 4 and your brief; the ADR and finding your brief names, in full (ADR 0151 with "Close of the amendment (B1348)"; ADR 0157 with "Close (B1348)" and its amendment; ADR 0154 F7; ADR 0149 D5 and D6); the scoped `CLAUDE.md` of the area; the last DEVLOG entry; section 7.
- **Who runs what:** every brief at the effort its heading names (workers at medium unless named high); a stuck brief is rerun at high effort.
- **Files only the orchestrator edits:** root `CLAUDE.md`, `docs/HANDOFF.md`, `docs/ROADMAP.md`, `docs/DESIGN.md`, the audits (`docs/COVERAGE-AUDIT.md`, `LIVE-VIEW-AUDIT.md`, `ONE-MODE-AUDIT.md`), `docs/adr/`, the scoped `CLAUDE.md` files and this plan. Lines for them go in the report's "Notes for the plan".
- **Nothing of anyone else's in the repository**: no mod, pack, modpack, Bedrock pack, GeckoLib jar or Mojang file committed, bundled or used in a test; tests use MSM's made-up files written at test time (`packages/interop/test/helpers/made-up-packs.ts`, `app/test/helpers/made-up-jars.ts`). GeckoLib is downloaded by the app, CI and the brief's own scratch folder from the target's URL and checked by SHA-512, as for 26.3 (ADR 0030).
- **Read, never run** (ADR 0151 D2, D14): brought-in files are read only in the bring-in `utilityProcess` under D2's limits.
- **Network:** only on the user's press; e2e through local stubs with `watchNetwork`; an e2e seam is active only under the e2e hooks (`app/src/main/e2e-hooks.ts`' rules: set by the e2e launch, an address on this machine) and never widens `MRPACK_DOWNLOAD_HOSTS` in a normal start.
- **No version literal** outside `packages/targets` (`node tools/check-deps/index.ts`); GeckoLib's facts only in `mc-26.4/src/target.ts` and `engine-mod/versions/26.4.properties`.
- **26.3's ejects byte for byte** (ADR 0157 D3): every brief that touches `packages/targets/java-project/`, a target's `java-project/` or the exporter's Java path hashes the 26.3 ejects of `examples/` and `fixtures/sample-*` before and after (B1220's method) and reports them identical. A 26.4 golden moves only with the report naming each file and why.
- **One undo step** for every change to an open mod; a game folder is changed only by moving aside and putting back (R2).
- **Live view (ADR 0119 D1):** no brief adds a kind or Studio; each names the existing view that shows its result (the add-on's page, the Modpack Studio's cards, the pack settings' picture, Try it for a GeckoLib mob on 26.4).
- **Findable (ADR 0124 D15):** every new sentence a user sees gets search words in B1360; B1355 adds "change a mod's jar".
- **Plain words:** British English; every new user-facing sentence listed in the report for B1360.
- **Budgets** (stop lines: first paint 5,767,168; renderer 23,907,532; `app.asar` 36,700,160; AI prompt 110,400). Each brief that touches the app measures before and after on its own base from an empty `app/out` (`pnpm --filter @msm/app build`, then `node tools/check-size/index.ts`) and stops before crossing a stop line or its share.
  - **First paint:** the plan ends **at least 1,500 bytes lower** than it starts: B1354 at least **−2,000**; B1353 and B1360 at most +250 each; every other brief 0.
  - **Renderer (lazy only):** at most **+40 KB**: B1349 6 KB, B1350 8 KB, B1351 6 KB, B1352 1 KB, B1353 4 KB, B1354 3 KB (what leaves the first paint lands in a lazy chunk), B1355 1 KB, B1357 0, B1219 3 KB, B1360 2 KB; 6 KB spare.
  - **`app.asar`:** at most **+90 KB**: the renderer's 40 KB with main's B1349 5 KB, B1350 10 KB, B1351 4 KB, B1352 3 KB, B1353 5 KB, B1354 5 KB (if the planning moves to main), B1357 2 KB, B1219 15 KB (the 26.4 seams' GeckoLib side in main's chunk); B1360 builds `dist:dir` once and reports it.
  - **The AI prompt:** 0. A truth test that fails because a fact moved (GeckoLib on 26.4) is fixed by rewording within the same length, named.
  - **Time:** the search host and feed tests take no longer than today (each brief's before and after in its report).
- **Gradle and servers:** at most two Gradle or server briefs at once (HANDOFF). This plan's: **B1219** (Gradle and server), **B1358** (only if a fix needs a local run), **B1356** (`./gradlew build -Pmc=26.4` once, for the Mixin's comment, only if the brief edits Java beyond the comment).
- **Tests:** one case an `it`; no golden rewritten without the report naming why it moved; no limit raised and no wait lengthened to make a test pass.

## 4. Waves and the owner of each shared file

At most five briefs at once (memory is shared), at most two of them Gradle or server briefs. A brief starts when its "After" is met and a slot is free, in the order listed. No other plan is open; if one opens, the orchestrator records the handovers in both plans' section 7.

| Wave | Briefs (effort; kind) | After | Notes |
|---|---|---|---|
| F1 | **B1349** the changed copy in Test in Minecraft and Reload (medium) · **B1352** modpack downloads over a stub, `gitlab.com` (medium) · **B1353** Bedrock icon and the refused answer's path (medium; S) · **B1355** deterministic search tests and "change a mod's jar" (medium; S) · **B1356** the eject's comments and `new-target`'s sync entry (medium) | at once | No Gradle brief. |
| F1b | **B1354** the modpack planning out of the first paint (medium) · **B1357** Export as a Map leaves out the pause pack (medium; S) · **B1358** CI's first run of the 26.4 eject read (medium; S) | a free slot; B1354 after B1352; B1358 once the 1.5.37 release commit's CI run has finished | B1358 is a Gradle brief only if it must fix and rerun something locally. |
| F2 | **B1350** a changed copy from a Modrinth-pinned base (medium) · **B1351** the modpack's own loader and kept copies tidied (medium) · **B1219** GeckoLib on 26.4 (high; Gradle and server) | B1350 after B1349; B1351 after B1349, B1352 and B1354; B1219 after B1356 and B1358 | One Gradle and server brief (two if B1358 is still fixing). |
| F3 | **B1360** guide, changelog and search words (medium) | F2 merged | |
| F4 | **B1361** close (orchestrator) | F3 merged | |

**Shared files and their owners, wave by wave.** A brief that finds one of these held by another running brief stops before editing it and reports.

| Shared file | F1 | F1b | F2 | F3 |
|---|---|---|---|---|
| `app/src/main/ipc.ts`, `app/src/preload/index.ts`, `app/src/shared/platform.ts`, `app/src/shared/ipc-contract.ts` | B1349 (only if a field is needed; named) | | B1350 | |
| `app/src/main/platform/test-in-minecraft.ts` | B1349 | | B1351 (kept files only) | |
| `app/src/main/platform/play.ts`, `app/src/renderer/src/bring-in/add-on-play.ts` | B1349 | | B1350 (`add-on-play.ts` only, the base's source) | |
| `app/src/renderer/src/session/project-session.ts` | B1349 (`testInMinecraft` only) | | | |
| `app/src/main/bring-in/changed-jar.ts`, `app/src/shared/changed-jar.ts`, `app/src/renderer/src/bring-in/changed-jar-plan.ts`, `whats-in-mod/parts/changed-jar.part.tsx`, `app/src/main/platform/bring-in.ts`, `bring-in-lazy.ts` | | | B1350 | |
| `app/src/main/platform/modpacks.ts` | B1352 | B1354 (only if the planning moves to main; named) | B1351 | |
| `app/src/main/e2e-hooks.ts`, `app/e2e/fixtures.ts`, `app/e2e/bring-in-more-path.spec.ts` | B1352 | | | B1360 (any spec whose words moved; named) |
| `packages/interop/src/packs/mrpack-hosts.ts` | B1352 (comment only) | | | |
| `packages/interop/src/packs/mrpack.ts`, `packs/index.ts` (export lines) | | B1354 | B1351 (only if the plan needs the loader field; named) | |
| `app/src/renderer/src/modpacks/` (`bring-in-modpack.ts`, `open-bring-in.ts`, `ModpackBringIn.tsx`) | | B1354 | B1351 (`bring-in-modpack.ts`, `build.ts`, `test-modpack.ts`, `kept-files.ts`) | |
| `app/src/shared/bring-in.ts`, `app/src/main/bring-in/jobs.ts`, `components/bring-in/BringInDialog.tsx`, `use-bring-in.ts` | B1353 | | | |
| `app/src/main/bring-in/bedrock.ts`, `write-project.ts`, `app/src/renderer/src/bring-in/bedrock/` | B1353 | | | |
| `packages/core/src/modpack/modpack.ts`, `packages/exporters/src/modpack/mrpack.ts` | | | B1351 | |
| `app/test/search/host.test.ts`, `feed.test.ts`, `app/src/renderer/src/search/` (only a clock seam; named) | B1355 | | | |
| `app/test/search/golden-queries.json` | B1355 | | | B1360 |
| `packages/targets/java-project/src/` (`emitters.ts`, `seams.ts`, `templates/boats-java.ts`) | B1356 | | B1219 | |
| `packages/targets/mc-26.3/src/java-project/seams.ts`, `mc-26.4/src/java-project/` | B1356 | | B1219 | |
| `packages/targets/mc-26.4/CHANGES.md` | B1356 | | B1219 | |
| `packages/exporters/test/` (26.4 eject goldens) | B1356 | | B1219 | |
| `tools/sync-runtime-sources/`, `tools/new-target/` | B1356 | | | |
| `engine-mod/src/mc/26.4/java/` | B1356 (`EntityFluidMixin.java`'s comment) | | B1219 (a GeckoLib bridge overlay only if needed; named) | |
| `.github/workflows/ci.yml` | | B1358 (a fix only; named) | B1219 (only if a step must change; named) | |
| `app/src/main/platform/map-export.ts` | | B1357 | | |
| `docs/guide/`, `CHANGELOG.md`, `docs/site/.vitepress/config.ts` | | | | B1360 |

**Owner files by brief:**

| Brief | Owner files |
|---|---|
| B1349 | `app/src/renderer/src/session/project-session.ts` (`testInMinecraft` only), `app/src/renderer/src/bring-in/add-on-play.ts`, `app/src/main/platform/play.ts` (`runReload` and its result's words), `app/src/main/platform/test-in-minecraft.ts` (the copy in place of the mod), the ipc four only if a field is needed (named), their tests in `app/test/` |
| B1350 | `app/src/main/bring-in/changed-jar.ts`, `app/src/shared/changed-jar.ts`, `app/src/renderer/src/bring-in/changed-jar-plan.ts`, `bring-in/add-on-play.ts` (the base's source), `whats-in-mod/parts/changed-jar.part.tsx`, `app/src/main/platform/bring-in.ts`, `bring-in-lazy.ts`, the ipc four (named lines), their tests, `app/test/helpers/made-up-jars.ts` (a made-up pinned base) |
| B1351 | `packages/core/src/modpack/modpack.ts` and its tests; `packages/exporters/src/modpack/mrpack.ts` and its tests; `app/src/renderer/src/modpacks/bring-in-modpack.ts`, `build.ts`, `test-modpack.ts`, `kept-files.ts`; `app/src/main/platform/test-in-minecraft.ts` (kept files only), `app/src/main/platform/modpacks.ts` (only if the tidy needs main; named); their tests |
| B1352 | `app/src/main/e2e-hooks.ts` (a stub for a modpack's other hosts), `app/src/main/platform/modpacks.ts` (the download's base taken from the hook when set), `packages/interop/src/packs/mrpack-hosts.ts` (the comment, only if U3's page answers), `app/e2e/bring-in-more-path.spec.ts` (press **Download them** over the stub, no seeded cache), `app/e2e/fixtures.ts` (the stub server), their unit tests |
| B1353 | `app/src/main/bring-in/bedrock.ts`, `write-project.ts`, `app/src/renderer/src/bring-in/bedrock/` (the icon's outcome), `app/src/shared/bring-in.ts` (the refusal's `path`), `app/src/main/bring-in/jobs.ts`, `components/bring-in/BringInDialog.tsx` and `use-bring-in.ts` (the refused step hands the path over), their tests; `packages/interop/test/helpers/made-up-packs.ts` (a made-up pack with a TGA icon) |
| B1354 | `app/src/renderer/src/modpacks/bring-in-modpack.ts`, `open-bring-in.ts`, `ModpackBringIn.tsx`; `packages/interop/src/packs/index.ts` and `mrpack.ts` (only export lines or a split; named); `app/src/main/platform/modpacks.ts` and a channel in the ipc four only if the planning moves to main (named); `app/electron.vite.config.ts` only if a chunk rule must follow (named); their tests |
| B1355 | `app/test/search/host.test.ts`, `app/test/search/feed.test.ts`, a clock seam in `app/src/renderer/src/search/` only if needed (named), `app/test/search/golden-queries.json` (one query), the file that holds the changed copy's search words (named) |
| B1356 | `packages/targets/java-project/src/emitters.ts`, `src/seams.ts`, `src/templates/boats-java.ts`; `packages/targets/mc-26.3/src/java-project/seams.ts` (26.3's text as today); `packages/targets/mc-26.4/src/java-project/` (`seams.ts`, the generated client seams); `mc-26.4/CHANGES.md`; `packages/exporters/test/` (26.4 goldens that move, named); `engine-mod/src/mc/26.4/java/dev/mcsupermods/runtime/mixin/EntityFluidMixin.java` (comment only); `tools/sync-runtime-sources/` (its per-target records as data `new-target` can write, if that is the way; named); `tools/new-target/` and its tests |
| B1357 | `app/src/main/platform/map-export.ts` and its test; the pack's name as a constant beside the dev request's in `@msm/interop` (named) with a test that reads `DevMeasure.java` for the same name |
| B1358 | none at the start; a fix, if any, in `.github/workflows/ci.yml`, `tools/run-fabric-server/` or the ejected parity configuration in `engine-mod/parity/` (named) |
| B1219 | `packages/targets/mc-26.4/src/target.ts` (`geckolib`), `mc-26.4/CHANGES.md`, `engine-mod/versions/26.4.properties`, `engine-mod/src/mc/26.4/java/` (a GeckoLib bridge overlay only if needed; named); `packages/targets/java-project/src/` and both targets' `java-project/seams.ts` (D-h's switch), `packages/exporters/src/java-project/index.ts` (the GeckoLib check by project), `packages/exporters/test/` (26.4 goldens for a project with a `geckolib` mob; tests that used mc-26.4 for "no GeckoLib" moved to a made-up target, named), `packages/targets/all/test/` and the wizard model's test where they pin 26.4 without GeckoLib (named); `.github/workflows/ci.yml` only if a step must change (named) |
| B1360 | `docs/guide/` (`bring-in-a-pack-or-mod.md`, `bring-in-check.md`, `modpacks.md`, `targets.md`, `eject.md`, `entities-and-models.md`, `getting-started.md`, `maps.md` or `performance.md` as named), `docs/site/.vitepress/config.ts` only if a page is added, `CHANGELOG.md` `[Unreleased]`, `app/test/search/golden-queries.json`, the search words of the batch's sentences (named), any e2e spec whose words moved (named) |

## 5. The briefs

### B1349 The changed copy in Test in Minecraft and Reload (wave F1; medium)

- **Purpose:** ADR 0151 F16 and F18, by D-a and D-b: the changed copy behaves the same in every way the mod reaches the game.
- **Read first:** ADR 0151 R2, "R2 as measured (B1341)" (CJ7) and F16 to F18; section 1 C2; `app/src/renderer/src/bring-in/add-on-play.ts`; `app/src/main/platform/play.ts` (Play with it from line 751, `runReload` from line 936); `test-in-minecraft.ts`; `project-session.ts` `testInMinecraft`.
- **Owner files:** the B1349 row of section 4.
- **Work:** Test in Minecraft for an add-on with a changed copy makes the copy again (through the same job as Play) and installs it in place of the mod with none of the add-on's packs, the mod's own file never installed beside it; without a copy, unchanged. Reload, when the game's `mods/` holds the changed copy, sends none of the add-on's files: they join the restart reasons with one plain sentence (D-b); everything else reloads as today. The guide's limit (F18) is B1360's; put the new sentence in the report.
- **Exit criteria:** app tests: Test in Minecraft over a made-up add-on with and without a copy (the instance's `mods/` holds the copy and not the mod; no add-on pack written); Reload with the copy in place writes no add-on file and reports the restart reason; Reload without a copy as before (existing tests unchanged); `pnpm --filter @msm/app test -- --maxWorkers=2` for the touched areas; typecheck, lint; check-size (first paint 0, renderer within 6 KB).
- **Out of scope:** making a copy from a pinned base (B1350); changing what a copy contains.

### B1350 A changed copy from a Modrinth-pinned base (wave F2; medium)

- **Purpose:** ADR 0151 F17, by D-c: R2's second named source.
- **Read first:** ADR 0151 D11 (an add-on's base), R2 and F17; B1349's report; `app/src/main/bring-in/changed-jar.ts`, `app/src/shared/changed-jar.ts`; `@msm/interop` `modrinth/download.ts` and how Play fetches a pinned mod today.
- **Owner files:** the B1350 row of section 4.
- **Work:** where the add-on's base is a Modrinth pin (no `original/` copy), **Make a changed copy for my game** fetches the pinned file into MSM's download cache on the user's press (or takes it from the cache), checks its SHA-512 against the pin, and hands it to the same writer; a mismatch or a failed download is refused in a plain sentence and nothing is written; the part **A copy for my game** no longer hides itself for such an add-on; Play, Test in Minecraft and **Put it in my game…** use the copy as for `original/`.
- **Exit criteria:** app tests over a made-up pinned base served by the test (the copy's unchanged entries equal byte for byte to the base's stored entries, as B1258's tests read them; a wrong hash refused; no network in the test); the part shown for a pinned add-on; existing changed-copy tests unchanged; typecheck, lint; check-size (renderer within 8 KB, main within 10 KB).
- **Out of scope:** a base from any other site.

### B1351 The modpack's own loader and kept copies tidied (wave F2; medium)

- **Purpose:** ADR 0151 F19 and F21, by D-d and D-e.
- **Read first:** ADR 0046, ADR 0151 R3 and F19, F21; section 1 C3; B1352's and B1354's reports.
- **Owner files:** the B1351 row of section 4.
- **Work:** `modpack.ts` parses and writes an optional `fabricLoader` (sorted keys, deterministic; a file without it reads as before); bringing a pack in records its loader; the export writes it when not older than the target's `fabric.loader` (a version comparison in one small pure function with its own tests), else the target's, with one plain line in the export's result; the modpack's instance records the kept files it installed and removes the ones no longer in the modpack before installing, never a file it did not install.
- **Exit criteria:** core and exporters tests (with and without `fabricLoader`; newer, equal and older than the target's; the existing `.mrpack` goldens byte for byte for a modpack made in MSM); app tests (bring in, export: the index's loader; a kept file removed from the modpack leaves the instance; a user's own file at another path stays); typecheck, lint; check-size.
- **Out of scope:** Quilt, Forge and NeoForge (refused as before).

### B1352 Modpack downloads over a stub, and `gitlab.com` (wave F1; medium)

- **Purpose:** ADR 0151 F22 and F20.
- **Read first:** ADR 0151 R3 and F20, F22; `app/src/main/e2e-hooks.ts` (the Modrinth stub's rules); `app/src/main/platform/modpacks.ts` (`modpacks:downloadFiles`); `app/e2e/bring-in-more-path.spec.ts` (the seeded cache); `packages/interop/src/packs/mrpack-hosts.ts`.
- **Owner files:** the B1352 row of section 4.
- **Work:** an e2e hook (for example `MSM_E2E_MRPACK_FILES`, an address on this machine, under the same rules as `MSM_E2E_MODRINTH`) that sends the downloads of `modpacks:downloadFiles` to the local stub while the host check still runs on the file's own URL; the spec drops the seeded cache, serves the made-up GitHub file from `fixtures.ts`' stub and presses **Download them**, then checks the file kept and its SHA-512, and a wrong-hash file refused; `watchNetwork` shows nothing leaving the machine. `gitlab.com`: fetch U3's format page once; if it answers, quote its host list in the comment with the date and remove "(verify at implementation)" (or drop `gitlab.com` if the page does not list it, with a test); if it does not answer, leave the comment as it is and say so in the report.
- **Exit criteria:** a unit test that the hook is off in a normal start and refuses an address off this machine; `bring-in-more-path` green three runs in a row under `xvfb-run -a`; typecheck, lint; check-size (first paint 0).
- **Out of scope:** other hosts.

### B1353 A Bedrock pack's icon, and the refused answer's path (wave F1; medium; S)

- **Purpose:** ADR 0151 F23, by D-f and D-g.
- **Read first:** ADR 0151 R4 ("R4 as built") and F23; section 1 C4; `app/src/main/bring-in/bedrock.ts`, `write-project.ts`; `app/src/shared/bring-in.ts` (`BringInOpenAnswer`); the refused step in `BringInDialog.tsx` and `use-bring-in.ts`.
- **Owner files:** the B1353 row of section 4.
- **Work:** a pack's `pack_icon.tga` becomes the new mod's pack picture through the same TGA conversion (`convert: 'tga-to-png'`), in main for a new mod and in the window for **Add to my open mod** (where the open mod's own pack picture is kept, as its pack settings are); the refusal of a modpack carries `path`, and **Open it in the Modpack Studio** passes it to the Modpack Studio's review (`openModpackBringIn({ type: 'path', path })`), the picker only when there is no path.
- **Exit criteria:** app tests over a made-up pack with a TGA icon (the written `pack.png` decodes to the icon's pixels) and with a PNG icon (unchanged); the refused step hands over the path (no second picker); interop tests if the helper changed; typecheck, lint; check-size (first paint at most +250, renderer within 4 KB).
- **Out of scope:** Bedrock behaviour packs.

### B1354 The modpack planning out of the first paint (wave F1b; medium)

- **Purpose:** ADR 0151 F24: B1343's +2,632 bytes of first paint (`packages/interop/src/packs/mrpack.ts` joined the interop chunk the first paint loads).
- **Read first:** ADR 0126 D2 and D4 (lazy renderer code); ADR 0151 F24; `app/electron.vite.config.ts`; B1343's commit `e670aa50`.
- **Owner files:** the B1354 row of section 4.
- **Work:** find which first-paint import pulls `mrpack.ts` (or its planning) in, and take it out: a lazy import at the Modpack Studio's door, a split of `packs/index.ts`' export lines, or the planning moved to main behind a channel as F24 suggests (the choice and its reason in the report). Behaviour unchanged.
- **Exit criteria:** first paint at least **2,000 bytes** below the brief's base, measured from an empty `app/out` before and after; the modpack bring-in tests unchanged and green; a lazy door's test through `App`'s own lazy import (ADR 0151 F1's rule); typecheck, lint, check-deps.
- **Out of scope:** other first-paint growth.

### B1355 Deterministic search tests, and "change a mod's jar" (wave F1; medium; S)

- **Purpose:** ADR 0151 F28 and F29, by D-i.
- **Read first:** section 1 C8; FX1's DEVLOG entry; `app/test/search/host.test.ts`, `feed.test.ts`; `app/src/renderer/src/search/` (the host's timing and the feed's debounce); `app/test/search/golden-queries.json`.
- **Owner files:** the B1355 row of section 4.
- **Work:** `feed.test.ts`: the 300 ms debounce with Vitest's fake timers (`vi.useFakeTimers`, `advanceTimersByTimeAsync`), checking the same before and after the delay; the fixed 20 ms and 50 ms waits replaced by waiting for the feed's own signal (a resolved promise or the worker's message). `host.test.ts`: the build and answer limits kept as they are, measured so load cannot fail them (the fastest of three runs, or the host's own clock injected and a separate fastest-of-three measure; the choice named); nothing loosened. The changed copy's words gain "change a mod's jar", with that golden query first.
- **Exit criteria:** both files green 50 runs in a row with four workers while another heavy test runs beside them (the command and count in the report), and green with fake time advanced past the debounce only; the search suite's golden first rates not lower; typecheck, lint.
- **Out of scope:** search ranking.

### B1356 The eject's comments, and `new-target`'s sync entry (wave F1; medium)

- **Purpose:** ADR 0157 F2, F3 and F5: what an ejected 26.4 project says is true, and a target made from 26.4 gets its client seams and version Mixins.
- **Read first:** ADR 0157 D2, D3, D5 as amended, F2, F3, F5; section 1 C5; `tools/sync-runtime-sources/index.ts`, its README and test; `tools/new-target/` (`make.ts`, `derive.ts`, README, `test/`).
- **Owner files:** the B1356 row of section 4.
- **Work:**
  - The emitted comments that differ by version become seams (one comment seam each, or a seam per emitter that owns them; named): 26.3's value is today's text exactly; 26.4's says the true thing (mobs drawn by the runtime's renderer copied; the boat's dispenser behaviour as the item's `dispensed(DispenseBehaviorIds.BOAT)` property; the notes read on the release, not "26.4-snapshot-7"). Where a comment is false on both versions, it is fixed only if 26.3's ejects stay byte for byte; otherwise it stays and is named.
  - `EntityFluidMixin.java`'s comment names the Fabric API 26.4 uses (from `engine-mod/versions/26.4.properties`, read at the time); the sync copies it, so 26.4's generated sources move.
  - `tools/new-target`: a target made from a base gets the base's `SEAMS_BY_TARGET`, `VERSION_MIXINS` and `MOB_RENDERER_EDITS` entries under its own id (the records moved to a data file the tool writes, or the tool edits them; named), and its `java-project/` folder as the base's with the generated client seams written by the sync; the README says so.
- **Exit criteria:** 26.3's ejects byte for byte (hashes before and after, section 3); the 26.4 goldens that move named with their lines; `node tools/sync-runtime-sources/index.ts --check`; `tools/new-target`'s test making a target from `mc-26.4` into a temporary folder and `sync-runtime-sources --check` passing over it; the targets', exporters' and tools' tests; `node tools/check-deps/index.ts`; typecheck, lint.
- **Out of scope:** GeckoLib (B1219); the generator's logic.

### B1357 Export as a Map leaves out the pause pack (wave F1b; medium; S)

- **Purpose:** ADR 0154 F7: a world left with `msm_dev_measure_pause` by a crash never passes it into a map.
- **Read first:** ADR 0154 D7 and F7; section 1 C7; `app/src/main/platform/map-export.ts`; `DevMeasure.java`.
- **Owner files:** the B1357 row of section 4.
- **Work:** the export skips `datapacks/msm_dev_measure_pause` (folder or zip) wherever it is, by a constant beside the dev request's types in `@msm/interop`; a test pins the constant to the name in `DevMeasure.java`.
- **Exit criteria:** a map-export test over a made-up world with the pause pack and another data pack (the other kept, the pause pack absent); typecheck, lint, check-deps; check-size (first paint 0).
- **Out of scope:** the runtime.

### B1358 CI's first run of the 26.4 eject (wave F1b; medium; S)

- **Purpose:** ADR 0157 F4: the eject steps on 26.4 run for the first time on the 1.5.37 release commit's CI; read them and name what they showed.
- **Read first:** ADR 0157 D6 and "Ejected parity on 26.4"; `.github/workflows/ci.yml` (the `engine-mod` job from the eject steps); B1345's commit `50324e7b`.
- **Owner files:** the B1358 row of section 4.
- **Work:** with `gh api` (REST only), read the release commit's workflow run and the `engine-mod` job for `mc: 26.4` and `mc: 26.3`. Check and report: (1) every eject step ran on 26.4 (none skipped) and on 26.3 as before; (2) the 14 ejected Gradle builds on 26.4 green; (3) every headless start ended `PASS: no msm_runtime`; (4) the ejected parity counts per sample on 26.4 against B1345's local 270 (sample mod 83, mob 10, creatures 12, machines 19, portals 13, particles 11, plants and storage 22, script 15, vanilla blocks 21, villagers and fluids 15, mobs and commands 31, client 15, rules 3), and on 26.3 unchanged; (5) `sample-mob` on 26.4 built without GeckoLib; (6) each version's job time against the last run before B1345 (the added time named). A failure is fixed at its cause in this brief (one Gradle or server slot) or reported with the log's lines if it needs a decision.
- **Exit criteria:** the six answers with the run's id and times in the report; any fix with its local run green.
- **Out of scope:** GeckoLib (B1219).

### B1219 GeckoLib on 26.4 (wave F2; high; Gradle and server)

- **Purpose:** ADR 0149's reserve B1219, ADR 0157 F6 and its amendment (D-h): GeckoLib models on 26.4 in Play, the content jar and the Java project.
- **Read first:** ADR 0149 D5, D6 and "Reserves"; ADR 0030; ADR 0029 D6; ADR 0038 D3; ADR 0072; ADR 0157 D5 as amended, F6 and "Amendment (2026-12-12): GeckoLib on 26.4 (B1219)"; section 1 U2 and C6; `mc-26.3/src/target.ts`' `geckolib` block; `app/src/main/platform/geckolib-jar.ts`; B1356's and B1358's reports.
- **Owner files:** the B1219 row of section 4.
- **Work:**
  1. Read Modrinth again (`/v2/project/geckolib/version`, Fabric, `game_versions` containing `26.4`): take the newest such build, a release if one exists. Download its jar into a scratch folder outside the repository, hash it with SHA-512 and compare with Modrinth's; never commit it.
  2. `mc-26.4/src/target.ts`' `geckolib` (`version`, `modId`, `dependency` `>=<version>`, `fileName`, `url` on `cdn.modrinth.com`, `sha512`, `modrinthVersionId`) with a comment naming the source, the date and the channel; the "No geckolib" comment goes; `CHANGES.md` line. `engine-mod/versions/26.4.properties`' `geckolib_version` and `geckolib_modrinth_version_id`.
  3. `cd engine-mod && ./gradlew build -Pmc=26.4` compiles the GeckoLib bridge against the 26.4 build. If it does not compile, a 26.4 overlay of the bridge in `engine-mod/src/mc/26.4/java/` with each change named; if GeckoLib's API changed beyond the bridge, **stop and report**: B1219 goes back to waiting and nothing merges.
  4. The runtime's GeckoLib checks on 26.4 with GeckoLib on the run classpath, as on 26.3: the client GameTests that draw a GeckoLib mob (`mx_geckolib_only`, `MsmMobClientBatchClientGameTest`), `GeoParityTest`, and the sample mob, creatures and client exported with `MSM_GECKOLIB_JAR` and started on a 26.4 server through `tools/run-fabric-server` as CI does.
  5. The eject (D-h): a seam in `JavaSeams` (named; 26.3's value "every mob", 26.4's "when the project has a `geckolib` mob") and the exporter's check by project: on 26.4 a project with a `geckolib` mob ejects with GeckoLib for every mob as on 26.3, and `export.eject-uses-geckolib` follows; one without keeps the runtime's renderer copied. 26.3 byte for byte; 26.4's existing goldens unchanged; a new 26.4 golden for a project with a `geckolib` mob (a made-up one in the test, or a sample named). That project ejected on 26.4, `gradlew build` with its wrapper on Java 25 and a headless start green.
  6. Tests that used mc-26.4 as "a target without GeckoLib" move to a made-up target without it (named); the version picker no longer shows "GeckoLib models: not yet for this version" on 26.4 (the wizard model's test reads the facts); the AI truth tests still pass (section 3).
  7. CI needs no change (its GeckoLib steps follow the properties file); `actionlint` if a step is touched.
- **Exit criteria:** the Modrinth answer (version, id, channel, size, both hashes equal) in the report; `./gradlew build -Pmc=26.4` and `-Pmc=26.3` green; the GameTests and server starts of step 4 green on 26.4 (log tails in the report) and on 26.3 unchanged; 26.3's ejects byte for byte; the targets', exporters', tools' and touched app tests; `node tools/check-deps/index.ts`; `node tools/sync-runtime-sources/index.ts --check`; typecheck, lint; check-size (renderer within 3 KB, `app.asar` within 15 KB). Every new user-facing sentence for B1360 (the guide's "GeckoLib on 26.4 is GeckoLib's test build").
- **Out of scope:** Paper (B1218); a GeckoLib release that does not exist yet (the pin moves in a later one-line brief when it does).

### B1360 Guide, changelog and search words (wave F3; medium)

- **Purpose:** the batch said where the user reads it, and findable.
- **Read first:** section 3; every brief's report and section 7; the guide pages named in the B1360 row.
- **Owner files:** the B1360 row of section 4.
- **Work:** the guide's limits that the batch removed or changed (`bring-in-a-pack-or-mod.md`: Test in Minecraft and Reload with a changed copy, a copy from a Modrinth pin, a Bedrock pack's icon; `modpacks.md`: the pack's own loader, kept files leaving the instance; `bring-in-check.md` if a step changes; `targets.md`, `eject.md`, `entities-and-models.md` and `getting-started.md`: GeckoLib on 26.4 as GeckoLib's test build, the eject's rule by project; `maps.md` or `performance.md`: the pause pack never in a map); search words for every new sentence from the reports with golden queries where a door's words changed; `CHANGELOG.md` `[Unreleased]`; any e2e spec whose words moved.
- **Exit criteria:** the search suite's golden first rates not lower; the guide's own tests (links, anchors) green; any touched spec green three runs in a row; `pnpm build`, `dist:dir` and check-size with `app.asar` reported.
- **Out of scope:** the AI helper's words (none needed).

### B1361 Close (wave F4; orchestrator)

ADR 0151's findings F16 to F24, F28 and F29 closed with their fixes ("Close of the follow-ups (B1361)", with D-a to D-g as built, `msm.modpack.json`'s optional `fabricLoader`, budgets and any new findings); ADR 0157's F2 to F6 closed and its GeckoLib amendment accepted with findings (or, if B1219 stopped, left Proposed and B1219 waiting); ADR 0154's F7 closed; ADR 0149's B1219 line (run or still waiting) and B1218's (still waiting, Fill read again); DESIGN sections 9 (GeckoLib on 26.4, the eject's rule by project), 26 (the changed copy, modpacks and Bedrock packs as fixed) and 30's map line if it moves; ROADMAP's section ticked with a Milestone Log row; HANDOFF's "Waiting on the user" item 64 (section 2's three questions; the checks: a changed copy through Test in Minecraft and Reload, a brought-in `.mrpack` exported and started in Prism Launcher with its own loader, a GeckoLib mob on 26.4 in Play and in an ejected project on Windows); the root and scoped `CLAUDE.md` lines (`packages/targets/CLAUDE.md` for GeckoLib on 26.4 and `new-target`'s sync entry); this plan folded into the ADRs and deleted; then the release cut.

## 6. Reserves

None. B1218 (Paper on 26.4) still waits for PaperMC's first `STABLE` 26.4 build (U1); the main session reads Fill at each release cut. Anything a brief finds beyond its scope is a finding for the close, not a new brief, unless the user approves it.

## 7. Notes from implementation

- **Planning (orchestrator, 2026-12-12).** Upstream read once with read-only GETs and no keys (U1, U2, U3). GeckoLib's 26.4 build is an alpha published on 2026-12-10, after ADR 0149's close read Modrinth that day; ADR 0149 D6 names no channel for GeckoLib, so B1219 runs on D-h, and question 3 lets the user veto the alpha. The note that called the 26.3 vanilla tables shared code predates B1342, which moved them (C1). The room is B1346's measure; nothing was built at planning.
- Briefs add their notes here through the orchestrator.
