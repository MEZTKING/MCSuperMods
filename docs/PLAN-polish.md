# Polish batch: plan and briefs

Orchestrator, 2026-12-17, at commit `1262a624` (the 1.5.43 release commit; no plan open). The user's word of 2026-12-15, "do all of them", answered a list of six things to make next; this plan carries the sixth and last: a polish batch. Design: [ADR 0163](adr/0163-polish-batch.md) (Proposed): the open findings of ADRs [0143](adr/0143-ui-polish.md) and [0158](adr/0158-older-minecraft-versions.md) to [0162](adr/0162-working-together.md) that can be fixed **and checked in this container** (unit tests, e2e under xvfb, Gradle builds and GameTests with the local JDKs and Gradle caches), a first-paint trim with the start timed (D3), and nothing new: no kind, no plugin API member, no dependency, no spec file (D14).

Brief ids: **B1491** to **B1507**; reserves **B1508 to B1512**. The planning commit has no brief id of its own. B1486 to B1490 are ADR 0162's reserves, B1466 to B1470 ADR 0161's, B1445 to B1449 ADR 0160's, B1420 to B1424 ADR 0159's, B1386 to B1392 and B1397 ADR 0158's, B1206 to B1208 ADR 0148's (taken here by B1498 and B1499); all others stay on the user's word.

## 1. Goal, and what was checked

**Goal.** Every finding the six last closes left "to a polish batch" that a session here can fix and prove is fixed, with the proof in a test; the first paint smaller at the end than at the start, with the start time measured; nothing a user did before changes except where a finding said it was wrong.

What this batch brings:

| Source | What | Carried by |
|---|---|---|
| ADR 0161 F4 | The library's search questions, the first paint's search keywords and Monaco's TypeScript lib texts packed as B1451 packed five modules; the window's time to first paint measured with the packing on and off | B1491 |
| ADR 0158 F7, F11, F15, F18 (GameTest) | Parity's value checks read expected and actual the right way round on 1.21.11; project blocks in their cutout and translucent layers on 1.21.11; sample community games' parity on 1.21.11 counted here; the weathering lightning GameTest deterministic | B1492 (Gradle) |
| ADR 0159 F7, F9, F12, F13 | `neoforge:villager_types` written for project villager types and the two left-out GameTests back; a GameTest run folder per version; NeoForge parity on 1.21.11 counted here; a project fluid's own fluid type on NeoForge 1.21.11, or a sentence | B1493 (Gradle) |
| ADR 0158 F4, F18 (TypeScript); ADR 0161 F20 | The dead `needs Fabric (B1382)` mapping out; the tests near their time limits made faster; the specs reading `data-last-log` after a games ground waiting for What happened's line | B1494 |
| ADR 0160 F6, F12 | One Bedrock world lock rule; a Java export's report naming the two Bedrock-only kinds and not logging `kept/bedrock/` as skipped | B1495 |
| ADR 0160 F4, F5, F11 (preselection), F14 | A reserved namespace refused; the Bedrock check by the hook alone; a move to a version without Bedrock facts refused in words; the Add dialog preselecting a Bedrock template; Play in a Bedrock-only mod | B1496 |
| ADR 0162 F4, F8, F12, F13 | A new guest seeing the other guests at once; the autosave's minute as an e2e seam; a source kind for a shared mod; the shown name from the computer | B1497 |
| ADR 0143 F1, F8 (ADR 0148 B1207, B1206) | The game type sentences in one place; What happened's storage and score lines in words | B1498 |
| ADR 0143 F2, F10 (ADR 0148 B1208) | Plugins' settings pages named in Settings' page list; Bigger and Smaller from Automatic checked in the window | B1499 |
| ADR 0159 F10, F11 | **Where is it?** opening the folder for a Both mod's two files; `tools/new-target`'s properties draft with the NeoForge keys | B1500 |
| ADR 0143 F6 | The Game Studio's and the Mob Studio's long lists one Tab stop each | B1501 |
| ADR 0143 F4, F11, F12 | The Weapon flow's sword look; New project and the Creator drawing an example's still; F12's smaller leftovers | B1502 |
| ADR 0161 F8, F19 | The template index entry's optional Bedrock left-out count, before the catalogue opens; See it and Get more's Templates tab timed | B1503 |
| ADR 0161 F12 (first half) | **Rename with references** following model picture ids, language keys and a mob's model, animation and event ids | B1504 |
| ADR 0163 D14 | The whole e2e suite green once, each touched spec three times | B1505 |
| ADR 0158 F5, F9; ADR 0143 F13; ADR 0163 D12 | Guide lines, search words and golden queries, the changelog, the AI helper's words if any; the 1.21.11 gaps named; the Blockloom wishlist lines | B1506 |

**Not in scope** (ADR 0163 D2): the user's checks (ADR 0158 F8, ADR 0159 F8 and F14, ADR 0160 F19, ADR 0161 F11, ADR 0162's internet path, a start time on Windows); anything blocked on the user (B1465 and ADR 0161 F10, the catalogue's key; B1445, Mojang's EULA; ADR 0162 F18, the STUN provider's terms); new design (ADR 0160 F8 and F18, ADR 0158 F9's `biomeAttributes`, F12, F13, ADR 0159 F5, F6, F18, ADR 0161 F12's script and SNBT half); investigations kept as reserves (ADR 0159 F4, ADR 0158 F6 and F10).

What was checked at `1262a624` on 2026-12-17 (read in the repository; no build and no network; the sizes are ADR 0162's close's):

- **C1 The packing** (`app/packed-data.ts`, `PACKED_DATA_MODULES`, forms `json`, `raw` and `module`; unpacked by `app/src/renderer/src/packed-data.ts` over fflate's `inflateSync`; tested in `app/test/packed-data.test.ts`). The library's questions are a TypeScript module (`packages/plugins/library/src/search/questions.ts`, 87,168 bytes of source), not a `module` of string constants, so they move to a JSON file first. ADR 0161 F4: the main session's stand-in timing was about 31 ms to inflate the four first-paint JSON files against 7.6 ms to parse them; nothing was timed in a window.
- **C2 1.21.11's runtime and parity.** Overlays in `engine-mod/src/mc/1.21.11/` and `engine-mod/parity/src/mc/1.21.11/`; parity's tests call `helper.assertValueEqual(actual, expected, what)` from shared code (`engine-mod/parity/src/main/java/dev/mcsupermods/parity/`, for example `SampleModParityTest.java`). The Gradle caches here hold 1.21.11, 26.3 and 26.4 (`~/.gradle/caches/fabric-loom/`, `neoformruntime/`); 15 GB of memory, 43 GB of disk free.
- **C3 NeoForge.** `engine-mod/neoforge/build.gradle.kts` runs GameTests in `build/run/gametest` for every `-Pmc` (line 386, F9); `engine-mod/src/loader/neoforge/gametest-left-out.properties` holds `NEOFORGE_VILLAGER_TYPE_MAP` with `MsmVillagerTypeGameTest.projectTypesRegisterWithTheirBiomes` and `villagersSpawnAndAreBornWithTheirBiomesType`, pinned by `NeoForgeLeftOutTest`; `msm:fluid` is `packages/plugins/blocks-items/src/kinds/fluid.ts`; `ElementKind.neoforgeLeftOut?` exists since plugin API 1.55.0.
- **C4 Bedrock projects.** `bedrockWorldOpenState` in `packages/interop/src/bedrock/world-packs.ts` and `isBedrockWorldOpen` in `app/src/main/convert-world/node.ts` (F6); `packages/exporters/src/run-export.ts` (F12); `components/NewProjectDialog.tsx`, `components/wizard/wizard-model.ts`, `components/UpgradeTargetDialog.tsx` (F4, F5).
- **C5 Working together.** `AUTOSAVE_MS = 60_000` in `app/src/renderer/src/session/together/bridge.ts`; the source kinds in `bring-in/source-record.ts`; main's together settings in `app/src/main/together/` with `together-facts.ts`.
- **C6 Settings and plugins.** Plugins' settings pages in `components/plugins/PluginSettingsPage.tsx`, `plugins/settings-values.ts` and `plugins/manifest.ts` (plugin API `app/settings.ts`); Settings' pages in `components/settings-catalogue.ts` and `SettingsDialog.tsx`.
- **C7 Words and pictures.** "Modified storage …" in `packages/sim/src/commands/vanilla.ts`; the Weapon flow's look `look('mace', '#5197f8')` in `app/src/renderer/src/showcase/flow-clips.ts` line 202; JavaScript smooth scrolls in `components/home/gallery/HomeGallery.tsx` and `App.tsx`.
- **C8 The reference index** is `packages/core/src/refs/reference-index.ts` with `text-references.ts`, read by `app/src/renderer/src/session/references.ts` (155 lines); ADR 0161's spike counted 630 of 1,940 namespace strings in the library missed (`docs/reference/spikes/b1450/README.md` KQ6, `results/measured.json`).
- **C9 Versions.** Plugin API **1.56.0**, Script API 1.9, app 1.5.43, 102 e2e spec files; unchanged by this plan.
- **R Room** (ADR 0162's close): first paint **5,123,417** bytes (stop line 5,767,168: **643,751**); renderer **22,930,517** (stop line 23,907,532: **977,015**); `app.asar` **35,108,199** (stop line 36,700,160: **1,591,961**); the AI prompt 109,247 of 110,400 (**1,153**).
- **H How the last plans spent their first-paint shares:** +8,825 against +8,000 (ADR 0162), +5,552 against +5,000 (ADR 0161), +10,502 against +9,000 (ADR 0160), +4,794 against +1,500 (ADR 0159), +10,102 against +9,600 (ADR 0158). Every first-paint file a brief touched cost 250 to 2,700 bytes; importing a first-paint module from a lazy chunk lists the whole first paint as preloads (ADR 0161 F15); a slot imported from a lazy chunk becomes a chunk of its own (ADR 0162 F17). The shares below are small because this batch adds little, and each is a cap.

## 2. Exit criteria, decisions and questions

**The plan's exit criteria** (the close B1507 checks each against the briefs' reports):

- **E1** First paint ends **below 5,123,417** bytes, measured from an empty `app/out` at the close; B1491 alone at least -60,000; the window's time to first paint measured on the built app under xvfb with the packing on and off, ten starts each, medians and the inflation's own time in the report (D3).
- **E2** On 1.21.11 (Fabric): parity's failure messages name expected and actual the right way round (a test that fails on purpose in a scratch run shows it); a cutout and a translucent project block in their layers by a client GameTest; `MsmWeathering2GameTest` green ten runs in a row; the sample community games' parity count on 1.21.11 recorded; 783 required GameTests and 17 client GameTests on 1.21.11, 974 and 17 on 26.3 and 26.4, unchanged or higher.
- **E3** On NeoForge: the two villager type GameTests run and pass on 26.3, 26.4 and 1.21.11 (NeoForge GameTests 974, 974 and 783 where the left-out list held 972, 972 and 781, or the report names why not); the left-out list two shorter; parity on NeoForge 1.21.11 counted and recorded; each version's GameTests in a run folder of its own; a water- or lava-like project fluid on NeoForge 1.21.11 with its own fluid type, or its sentence in the version's words.
- **E4** No test near its limit: the named tests' times before and after, each at least 30 % under its limit on this machine; no limit raised, no wait lengthened; the dead mapping gone with the library counts unchanged (as the tests pin them at the base; 824 cases and 694 passing on 1.21.11 at B1440).
- **E5** Bedrock: one world lock function; a Java export's report with **Bedrock only** naming both kinds and no `export.asset-skipped` for `kept/bedrock/`; a reserved namespace refused in New project and Pack settings for Bedrock and Both; the Bedrock versions found by the hook alone; a Bedrock or Both mod refused a version without Bedrock facts in both move doors, in words; the Add dialog preselecting a Bedrock template in a Bedrock or Both mod; Play and Reload in a Bedrock-only mod as ADR 0163 D7 says; a Java mod and a Both mod behaving as today (tests).
- **E6** Working together: a guest joining third sees the other guest at once (a runner test and the spec); `working-together-path` at least 50 s shorter with the seam and `AUTOSAVE_MS` unchanged for users; Keep a copy's credit under the shared-mod source kind, read by Credit, the licence lines and Publish; the shown name's default from main when none is saved, editable, never sent before **Let them in**.
- **E7** UI: one source for each game type's sentences (the picker, the Game tab and the gallery read it; a test); What happened's storage and score lines in words with the id under More options; plugins' settings pages listed by name in Settings' page list; Bigger and Smaller from Automatic stepping right in the window (an e2e test); the Game Studio's and the Mob Studio's Tab walks under **100** stops at 1,920 by 1,080 (`ui-shots`' focus walk); the Weapon flow a sword; New project and the Creator drawing an example's still where the flow has an example; each of ADR 0143 F12's leftovers fixed or named as kept with why.
- **E8** The template index entry's optional Bedrock count written by the index builder, read by Get more's card, ignored by a reader without it, `indexVersion` 1; See it within 2 s and the Templates tab within 1 s, timed in `templates-path` over its stub.
- **E9** **Rename with references** changes the structured forms (D10): the library's missed count from 630 down by at least the structured forms' share (the brief measures with KQ6's count and reports before and after); the rename dialog names the places it did not change; the existing rename tests green unchanged.
- **E10** **Where is it?** for a Both mod in one folder opens the folder; `tools/new-target`'s draft writes `neoforge_version`, `moddev_version` and the other NeoForge keys when the line has NeoForge facts and leaves them blank otherwise (tests).
- **E11** Every touched spec green three runs in a row; the whole e2e suite (102 spec files) green once on the last commit before the close.
- **E12** The guide, search words with a golden query for each finding a user sees (at least eight, "older version of my mod" among them) found first, the changelog; the AI prompt within +100.
- **E13** Budgets (section 3) within their shares; no stop line crossed; plugin API 1.56.0; no new spec file, kind or dependency.

**Decisions** (ADR 0163 D1 to D14; none blocks wave P1):

- **D-a Two Gradle briefs, both in wave P1** (B1492 Fabric, B1493 NeoForge), so the longest builds start first; no other wave has a Gradle brief. They share no file: B1492 owns the shared runtime and parity sources outside `src/loader/neoforge/`, B1493 owns everything NeoForge (section 4).
- **D-b The trim runs first** (B1491, wave P1), so every later brief measures on the smaller base and its share is honest. Its rule (ADR 0163 D3, vetoable default 1): packed first-paint modules may cost the start at most 30 ms median in all.
- **D-c No new e2e spec file.** Briefs that need a window check add a test to the spec named in their row (`templates-path`, `working-together-path`, `bedrock-project-path`, and an existing spec for Size of everything named by B1499).
- **D-d A finding a brief cannot close** within its row is recorded in its report as not met with the reason; the close writes it as a finding, not a new brief.
- **D-e B1465 waits for B1503.** If the user gives the catalogue's key before B1503 merges, the main session runs B1503 first (ADR 0163 D9).

**Questions for the user** (ADR 0163's vetoable defaults; built on "yes"; asked at the close):

1. Packed data stays only where it costs the start at most 30 ms. Right?
2. A Bedrock or Both mod cannot move to a version without Bedrock facts, and is told to make it a Java mod first. Right?
3. In a mod made for Bedrock only, Play and Reload go to Test in Bedrock, and say why where it is not there. Right?
4. Working together's shown name starts as your computer's user name, which you can change. Right?
5. The catalogue's template entries can carry how many things Bedrock leaves out, decided now, before it opens. Right?
6. Rename with references changes pictures named in models, language keys and a mob's model, animation and event ids, and lists the places inside scripts and NBT text it leaves. Right?
7. Each game type's sentences live in one place. Right?
8. A long list in a Studio is one Tab stop, with the arrow keys inside it. Right?
9. Try it's What happened says storage and score changes in words, with the id under More options. Right?

No question only the user can answer was found at planning.

## 3. Rules for every brief below

These add to `docs/HANDOFF.md` "Rules" and "Rules for every brief", which all apply (worktrees in the scratchpad, commits as the user with no credit or trailer lines and ` [skip ci]`, never `git config`, never `git stash`, never push, owner files complete, no loosened tests, `df -h` before building).

- **Read first:** root `CLAUDE.md`; this plan's sections 1 to 4 and your brief; [ADR 0163](adr/0163-polish-batch.md); the "Close" section of each ADR your brief's findings come from (named in your brief); the scoped `CLAUDE.md` of your area; the last DEVLOG entry; section 7.
- **Who runs what:** every brief runs on the implementation workers' model chosen by the main session (no model is named in the repository's files), at the effort its heading names; a stuck brief is rerun at high effort.
- **Files only the orchestrator edits:** root `CLAUDE.md`, `docs/HANDOFF.md`, `docs/ROADMAP.md`, `docs/DESIGN.md`, the audits (`docs/COVERAGE-AUDIT.md`, `LIVE-VIEW-AUDIT.md`, `ONE-MODE-AUDIT.md`), `docs/adr/`, the scoped `CLAUDE.md` files and this plan. Lines for them go in the report's "Notes for the plan".
- **Fix at the cause.** No test limit raised, no wait lengthened, no case skipped or loosened to make a test pass; a flaky test is fixed where it flakes. Each finding's fix has a test that fails before it (name it in the report), except where the finding is a word or a picture, which the report shows before and after.
- **Nothing changes that the finding did not name.** A Java mod, a mod not shared, a Fabric mod and a mod on 26.x behave as today unless the brief's row says otherwise (tests). The exporters' goldens and the `examples/` mirror move only in B1493 and B1495, each move named in the report.
- **Nothing online:** no brief, test or spec contacts any host; no account, no key. Gradle uses the local caches (`--offline` first; if a dependency is missing, stop and report).
- **Version facts** live only in `packages/targets`. Invented test versions: MSM `9.9.0`, Minecraft `99.0`.
- **Nothing of Mojang's:** no Minecraft picture, sound, model or sentence in a fixture, a test mod or a golden; MSM's stand-ins only.
- **Live view (ADR 0119 D1):** no kind, Studio or flow is added; no new row in `LIVE-VIEW-AUDIT.md`.
- **Findable (ADR 0124 D15):** every new or changed sentence a user sees goes into the report for B1506's search words, with a golden query where it is a thing a user would look for.
- **Plain words:** British English; every new user-facing sentence listed in the report. The plan's words: "Make it a Java mod first.", "This version cannot make Bedrock add-ons, so a mod for Bedrock cannot move to it.", "`minecraft` is Minecraft's own; pick another short name.", "Bedrock only", "Test in Bedrock", "Ids inside scripts and NBT text were not changed:", "Changed this mod's stored data", "Changed a score".
- **Plugin API:** unchanged at 1.56.0. A brief that needs a member stops and reports.
- **Budgets** (stop lines: first paint 5,767,168; renderer 23,907,532; `app.asar` 36,700,160; the AI prompt 110,400). Each brief that touches the app measures before and after on its own base from an empty `app/out` (`pnpm --filter @msm/app build`, then `node tools/check-size/index.ts`; `dist:dir` for `app.asar` where its main share is above 0) and stops before crossing a stop line or its share. Everything not in a share is lazy (ADR 0126 D4):
  - **First paint:** B1491 at least **-60,000**. Shares for the rest, **+8,000** in all: B1496 **1,200** (New project's and Pack settings' refusals, the Play routing in `App.tsx`), B1497 **300**, B1498 **600** (the game sentences' one source where the gallery reads it), B1499 **800** (Settings' page list), B1500 **200**, B1501 **600**, B1502 **1,500** (`App.tsx`'s example still for New project and the Creator, the leftovers), B1503 **200**, B1504 **1,200** (the reference index is read in first paint), B1506 **800**; B1492 to B1495 and B1505 **0**. 7,400 shared, 600 held for the close's fixes.
  - **Renderer (lazy only):** B1491 at least **-200,000**. The rest at most **+60 KB**: B1496 12 KB, B1497 3 KB, B1498 4 KB, B1499 6 KB, B1500 1 KB, B1501 8 KB, B1502 8 KB, B1503 4 KB, B1504 6 KB, B1506 2 KB.
  - **`app.asar`:** the renderer's change plus main's and the preload's **+20 KB** at most: B1495 6 KB, B1497 3 KB, B1500 4 KB, B1503 2 KB, the rest 0; B1491's saving counted once.
  - **The AI prompt:** B1506 at most **+100 characters**, only where a sentence the helper reads changes; every other brief 0.
  - **Time:** D3's 30 ms rule (B1491); See it within 2 s and the Templates tab within 1 s (B1503); no test slower than before.
- **Gradle:** at most two Gradle briefs at once (B1492 and B1493 only). JDK 25 builds, the shared code at the Java 21 level, Mojang names only. Run one heavy command at a time: never a Gradle build and `pnpm --filter @msm/app build` or an e2e run together in one brief; on exit 137, rerun.
- **Tests:** one case an `it`; no golden rewritten without the report naming why it moved. e2e: `pnpm --filter @msm/app build`, then `cd app && xvfb-run -a pnpm exec playwright test -c e2e/playwright.config.ts <spec> --trace off`.

## 4. Waves and the owner of each shared file

At most five briefs at once (memory is shared), at most two of them Gradle briefs. A brief starts when its "After" is met and a slot is free, in the order listed.

| Wave | Briefs (effort; kind) | After | Notes |
|---|---|---|---|
| P1 | **B1491** the trim and the start timed (medium) · **B1492** the runtime on 1.21.11 (medium; Gradle) · **B1493** NeoForge (medium; Gradle) · **B1494** tests at their cause (medium) · **B1495** the Bedrock export's back end (medium) | at once | Five in parallel; the two Gradle briefs only here. B1491 merges first where it can, so later briefs measure on its base. |
| P2 | **B1496** Bedrock projects in the app (medium) · **B1497** working together's follow-ups (medium) · **B1498** the game sentences and What happened's words (medium) · **B1499** Settings' plugin pages and Size of everything (medium) · **B1500** Where is it? and the NeoForge keys' draft (medium) | B1491, B1494 and B1495 merged; a slot free (B1492 and B1493 may still run) | No shared file with P1's running Gradle briefs. B1496 holds `App.tsx` in P2; B1500 holds the IPC files. |
| P3 | **B1501** long Tab walks (medium) · **B1502** the smaller UI leftovers (medium) · **B1503** the template count and the catalogue's times (medium) · **B1504** Rename with references, the structured half (high) | P2 merged | B1502 holds `App.tsx` in P3. B1501 and B1498 share the Game Studio's folder in different waves only. |
| G | **B1505** the e2e sweep (medium) · **B1506** guide, search words, changelog, the AI helper (medium) | P1 to P3 merged | B1506 edits no spec; words that moved go to B1505 through the orchestrator. |
| C | **B1507** close (orchestrator) | G merged | |

**Shared files and their owners, wave by wave.** A file not listed here is owned by the one brief whose row names it. A brief that finds one of these held by another running brief stops before editing it and reports.

| Shared file | P1 | P2 | P3 | G |
|---|---|---|---|---|
| `app/packed-data.ts`, `app/test/packed-data.test.ts`, `app/electron.vite.config.ts`, `app/src/renderer/src/packed-data.ts` | B1491 | | | |
| `packages/plugins/library/src/search/` | B1491 (the questions' data file only) | | | B1506 (search words) |
| `engine-mod/src/` outside `src/loader/neoforge/` and `src/test/`'s `NeoForgeLeftOutTest`, `engine-mod/parity/src/` | B1492 | | | |
| `engine-mod/neoforge/`, `engine-mod/parity/neoforge/`, `engine-mod/src/loader/neoforge/`, `NeoForgeLeftOutTest`, `packages/exporters/src/neoforge-content-jar/` and its tests and goldens, `packages/plugins/blocks-items/src/kinds/fluid.ts` | B1493 | | | |
| `packages/exporters/test/library.test.ts`, `library-older-target.test.ts`, the sample creatures' content jar hash test, the two Bedrock library tests (files named by ADR 0158 F18's report), the specs reading `data-last-log` | B1494 | | | |
| `packages/exporters/src/run-export.ts` and its tests, `packages/interop/src/bedrock/world-packs.ts`, `app/src/main/convert-world/node.ts` | B1495 | | | |
| `app/src/renderer/src/App.tsx` | | B1496 (Play and Reload in a Bedrock-only mod) | B1502 (the example still for New project and the Creator) | |
| `components/NewProjectDialog.tsx`, `components/wizard/wizard-model.ts`, `components/UpgradeTargetDialog.tsx`, Pack settings' edition section and the move command (files named), `components/NewElementDialog.tsx` (preselection only), `app/src/main/menu.ts`, `app/e2e/bedrock-project-path.spec.ts` | | B1496 | | |
| `app/src/renderer/src/session/together/`, `components/together/`, `bring-in/source-record.ts`, `bring-in/credit.ts`, Publish's licence check (file named), `app/src/main/together/`, `app/src/main/e2e-hooks.ts`, `app/e2e/working-together-path.spec.ts` | | B1497 | | |
| `packages/sim/src/commands/vanilla.ts` (feedback lines), Try it's What happened (file named), `gamehub/catalogue-model.ts`, `studios/games/game-sections/game-model.ts`, the library's game type entries (file named) | | B1498 | | |
| `components/settings-catalogue.ts`, `SettingsDialog.tsx`, `components/plugins/PluginSettingsPage.tsx`, the size commands (file named), the existing spec for Size of everything (named) | | B1499 | | |
| `app/src/shared/ipc-channels.ts`, `ipc-contract.ts`, `app/src/preload/index.ts`, `app/src/main/ipc.ts`, `session/share-mod.ts`, `tools/new-target/` | | B1500 | | |
| `studios/games/` (the list components, not `game-model.ts`), `studios/entities/` (the list components), new `components/ui/RovingList.tsx` | | | B1501 | |
| `studios/worldgen/parts.tsx`, the Function editor's frame, `studios/blocks-items/BlockTypeSection.tsx`, `components/home/gallery/HomeGallery.tsx`, `InstanceList`, `MyStyleSection`, the card title's component, `components/ui/CardGrid.tsx`, `Rail.tsx`, `card-style.ts`, `showcase/flow-clips.ts`, the Structure example's note in the library (file named) | | | B1502 | |
| `packages/core/src/template/`, `tools/community-repo/templates/`, `community/templates/`, `components/plugins/GetMore.tsx` (the card's words), `app/e2e/templates-path.spec.ts` | | | B1503 | |
| `packages/core/src/refs/`, `app/src/renderer/src/session/references.ts`, the rename dialog (file named) | | | B1504 | |
| Every `app/e2e/*.spec.ts` (fixes only, each named) | | | | B1505 |
| `docs/guide/`, `docs/site/.vitepress/config.ts`, `CHANGELOG.md`, `app/test/search/golden-queries.json`, the search words' files (named), `packages/ai/src/prompt/`, `docs/reference/blockloom-upstream.md` | | | | B1506 |

**Owner files by brief:**

| Brief | Owner files |
|---|---|
| B1491 | `app/packed-data.ts`, `app/test/packed-data.test.ts`, `app/electron.vite.config.ts` (the Monaco worker's packing and a measurement-only flag), `app/src/renderer/src/packed-data.ts` (a timing mark only), `packages/plugins/library/src/search/questions.ts` and a new `questions.json` beside it (data moved, exports unchanged), the keyword modules named from the bundle's module sizes, `app/test/` units, a measurement script under `tools/check-size/` (named) |
| B1492 | `engine-mod/src/mc/1.21.11/` (the client overlay's render layers), `engine-mod/src/gametest/` (`MsmWeathering2GameTest`, a new client GameTest for the layers on 1.21.11), `engine-mod/parity/src/main/` and `engine-mod/parity/src/mc/*/` (the value-check seam and its callers, mechanically), the parity README's 1.21.11 count line |
| B1493 | `packages/exporters/src/neoforge-content-jar/` and its tests and goldens (the data map), `engine-mod/src/loader/neoforge/` (`gametest-left-out.properties`, `gametest-resources/`, the 1.21.11 fluid type), `engine-mod/src/test/` `NeoForgeLeftOutTest` (the pin), `engine-mod/neoforge/build.gradle.kts` (the run folder per version), `engine-mod/parity/neoforge/` (the run folder), `packages/plugins/blocks-items/src/kinds/fluid.ts` (`neoforgeLeftOut` on 1.21.11 only if the fluid type does not port) |
| B1494 | `packages/exporters/test/library.test.ts`, `library-older-target.test.ts`, the sample creatures' content jar hash test and the two Bedrock library tests (files named), the specs that read `data-last-log` (`app/e2e/tryit-path.spec.ts` and any other the brief finds; named), test helpers beside them |
| B1495 | `packages/exporters/src/run-export.ts` and its tests and report goldens, `packages/interop/src/bedrock/world-packs.ts` (exports only), `app/src/main/convert-world/node.ts`, `app/test/` main units |
| B1496 | `components/NewProjectDialog.tsx`, `components/wizard/wizard-model.ts`, `components/UpgradeTargetDialog.tsx`, Pack settings' edition section and the move command (files named), `components/NewElementDialog.tsx` (the preselection only), `App.tsx` (Play and Reload in a Bedrock-only mod), `app/src/main/menu.ts` (the File menu's Play), `app/e2e/bedrock-project-path.spec.ts` (one test), `app/test/` units |
| B1497 | `session/together/` (`host.ts`, `bridge.ts`'s seam), `components/together/KeepCopyDialog.tsx`, `bring-in/source-record.ts`, `bring-in/credit.ts`, Publish's licence check (file named), `app/src/main/together/` (the name's default), `app/src/main/e2e-hooks.ts` (the autosave seam), `app/e2e/working-together-path.spec.ts`, `app/test/` units |
| B1498 | `packages/sim/src/commands/vanilla.ts` and its tests, Try it's What happened row (file named), `gamehub/catalogue-model.ts`, `studios/games/game-sections/game-model.ts`, the library's game type entries (file named), their tests |
| B1499 | `components/settings-catalogue.ts`, `SettingsDialog.tsx`, `components/plugins/PluginSettingsPage.tsx`, the size commands (file named), one test in an existing spec (named), `app/test/` units |
| B1500 | the IPC files (one channel or an existing one reused, named), `app/src/main/` handler (named), `session/share-mod.ts`, the Share my mod dialog (file named), `tools/new-target/fabric-meta.ts` and its tests |
| B1501 | new `components/ui/RovingList.tsx`, the Game Studio's and Mob Studio's list components (files named from the focus walk), `app/test/components/ui/` units, `docs/reference/ui-polish/B1501/` (before and after counts) |
| B1502 | the files of ADR 0143 F12's list (named in the brief), `showcase/flow-clips.ts`, `App.tsx` (the example still), New project's and the Creator's picture (files named), the library's Structure example note (file named), `app/test/` units, `docs/reference/ui-polish/B1502/` |
| B1503 | `packages/core/src/template/` (the entry's optional field and its validator), `tools/community-repo/templates/` (the index builder), `community/templates/` (fixtures), `components/plugins/GetMore.tsx` (the card's words), `app/e2e/templates-path.spec.ts` (the two timings), tests |
| B1504 | `packages/core/src/refs/` and its tests, `app/src/renderer/src/session/references.ts`, the rename dialog (file named), `app/test/` units |
| B1505 | `app/e2e/` (fixes only, each named with its cause) |
| B1506 | `docs/guide/` (the pages each change touches, `older-versions.md`), `docs/site/.vitepress/config.ts`, `CHANGELOG.md` `[Unreleased]`, `app/test/search/golden-queries.json`, the search words' files (named), `packages/ai/src/prompt/` and its truth tests (only if a sentence moved), `docs/reference/blockloom-upstream.md` |

## 5. The briefs

### B1491 The trim and the start timed (wave P1; medium)

- **Purpose:** ADR 0163 D3; ADR 0161 F4.
- **Read first:** ADR 0161 F4 and B1451's DEVLOG entry; `app/packed-data.ts` and its test; `app/src/renderer/src/packed-data.ts`; `app/electron.vite.config.ts`; `packages/plugins/library/src/search/questions.ts`; `tools/check-size/`.
- **Owner files:** the B1491 row of section 4.
- **Work:**
  1. Measure the base: first paint, renderer, `app.asar` (`dist:dir`) from an empty `app/out`; list the first paint's twenty largest modules from the build's module sizes and name the search keyword modules among them.
  2. Move the library's questions to `questions.json` beside `questions.ts` (the TypeScript module re-exports the data with the same types; no caller changes) and pack the JSON; pack the keyword modules (as `json` or `module`, by their form); pack Monaco's TypeScript lib texts in `ts.worker` the same way, if the worker can import `packed-data.ts` (else report why not).
  3. Time the start: a measurement-only build flag (`MSM_PACK=off`, never in a release) builds without any packing; in the built app under `xvfb-run`, launched through the e2e fixtures, read `first-contentful-paint` and a mark after the window's index has evaluated, ten starts each with and without packing, and the inflation's own time from marks around `unpackText` (behind the same flag's measurement mode, removed from the release build). Apply ADR 0163 D3's 30 ms rule and report the medians.
  4. Re-measure after: first paint, renderer, `app.asar`.
- **Exit criteria:** first paint at least **-60,000** and renderer at least **-200,000** against the base (or the report names what the 30 ms rule kept unpacked and the bytes); `app.asar` lower by about the renderer's saving; the start's medians and the inflation's time in the report and the DEVLOG; `packed-data.test.ts` covers each new module (the packed module's exports deep-equal the source's); search's golden report unchanged (`app/test/search/`); typecheck, lint, check-deps.
- **Out of scope:** packing anything a user edits; a start time on Windows (the user's).

### B1492 The runtime on 1.21.11 (wave P1; medium; Gradle)

- **Purpose:** ADR 0163 D4; ADR 0158 F7, F11, F15 and F18's GameTest.
- **Read first:** ADR 0158's "Close (B1385)" findings F7, F11, F15, F18 and D8; `engine-mod/CLAUDE.md`; `engine-mod/src/mc/1.21.11/` (the client overlay); `engine-mod/parity/` (its overlays and a test calling `assertValueEqual`); `MsmWeathering2GameTest`; `.github/workflows/ci.yml`'s `engine-mod` job (how the community games' parity runs on a version).
- **Owner files:** the B1492 row of section 4.
- **Work:**
  1. **F7:** one value-check helper in parity (`ParityChecks.equal(helper, expected, actual, what)` or the name the code suggests) with a version overlay where 1.21.11's `assertValueEqual` takes its arguments the other way; every shared caller moved to it mechanically; a scratch run with a deliberately wrong value on 1.21.11 and on 26.4 shows the same message order (in the report, not committed).
  2. **F11:** in the 1.21.11 client overlay, put each project block whose model or facts ask for the cutout or translucent layer into that layer with Fabric API's block render layer map (its 1.21.11 name and layer type "(verify at implementation)" against the cached Fabric API sources); a client GameTest on 1.21.11 reads the layer of a cutout and a translucent block from the GameTest resources.
  3. **F18:** `MsmWeathering2GameTest`'s lightning case strikes a fixed spot (the game's own lightning entity placed by the test), not a random strike; ten runs green on 26.4.
  4. **F15:** run the sample community games' parity on 1.21.11 the way CI's 1.21.11 leg runs it (read `.github/workflows/ci.yml`; `tools/run-fabric-server` where CI uses it), and record the count (the parity README's line and the report).
- **Exit criteria:** `./gradlew build`, `./gradlew -p parity build` and the GameTests on `-Pmc=26.3`, `26.4` and `1.21.11` (required 974, 974, 783 and client 17, 17, 17, plus the new client GameTest on 1.21.11 where it counts; none fewer); parity counts unchanged on all three versions; F15's count recorded; ten green runs of `MsmWeathering2GameTest` on 26.4; the Fabric content jar's goldens unchanged.
- **Out of scope:** NeoForge (B1493); the in-game look of the layers (the user's check, HANDOFF item 65); ADR 0158 F6 and F10 (reserves B1508 and B1509).

### B1493 NeoForge (wave P1; medium; Gradle)

- **Purpose:** ADR 0163 D5; ADR 0159 F7, F9, F12, F13.
- **Read first:** ADR 0159's "Close (B1419)" findings F7, F9, F12, F13 and D3 to D5; the spike B1400's notes on data maps (`docs/reference/spikes/b1400/`); `engine-mod/neoforge/build.gradle.kts`; `engine-mod/src/loader/neoforge/`; `packages/exporters/src/neoforge-content-jar/`; `packages/plugins/blocks-items/src/kinds/fluid.ts`.
- **Owner files:** the B1493 row of section 4.
- **Work:**
  1. **F7:** the NeoForge content jar writes NeoForge's villager types data map for every biome (or biome tag, expanded as the runtime does) a project villager type names, merged over NeoForge's own entries without `replace` (its path and shape "(verify at implementation)" against NeoForge's sources in the Gradle cache); the same file in `src/loader/neoforge/gametest-resources/`; the two `NEOFORGE_VILLAGER_TYPE_MAP` lines and the reason removed; `NeoForgeLeftOutTest`'s pin two shorter. If 1.21.11's NeoForge lacks the data map, the lines stay for that version only (`src/loader/neoforge/mc/1.21.11/gametest-left-out.properties`) and the report says so.
  2. **F9:** the NeoForge GameTest and parity run folders per version (`build/run/gametest-<mc>`, and the same in `parity/neoforge/`); CI's paths checked (`.github/workflows/` read, a line for the orchestrator if they move).
  3. **F12:** NeoForge parity on 1.21.11 run here; counts recorded in the report.
  4. **F13:** on NeoForge 1.21.11, a water- or lava-like project fluid gets a fluid type of its own with its own pictures if 26.x's code ports to the 1.21.11 loader overlay (a GameTest reads the fluid's type on the server); otherwise `fluid.ts`' `neoforgeLeftOut` says, on 1.21.11 only: "On NeoForge for this version, it is drawn with Minecraft's water or lava pictures."
- **Exit criteria:** NeoForge GameTests on 26.3, 26.4 and 1.21.11 with the two villager type tests running (974, 974, 783, or the report names the version where they stay out and why); Fabric GameTests unchanged (the content jars' changes are NeoForge's only); the NeoForge jar's goldens moved only by the data map file, named; NeoForge parity counts on 1.21.11 recorded, and on 26.3 and 26.4 unchanged; runs of two versions one after the other in a clean checkout green; `pnpm --filter @msm/exporters test -- --maxWorkers=2`, typecheck, lint, check-deps.
- **Out of scope:** ADR 0159 F4 (reserve B1510), F6 and the other data maps (reserve B1421), the NeoForge client (reserve B1424).

### B1494 Tests at their cause (wave P1; medium)

- **Purpose:** ADR 0163 D6; ADR 0158 F4 and F18's TypeScript tests; ADR 0161 F20.
- **Read first:** ADR 0158 F4, F18 and B1385's DEVLOG entry; ADR 0161 F20 and FX12's commit; the named tests.
- **Owner files:** the B1494 row of section 4.
- **Work:** remove `NEEDS_FABRIC` and the `'needs Fabric (B1382)'` reason from both library tests, keeping their pinned counts; time the sample creatures' 26.4 content jar hash test and the two Bedrock library tests ten times each under two parallel workers, find what takes the time and remove it from the timed part (shared set-up, a cached lowering, a smaller input that still proves the case), with no limit changed; find every spec that reads `data-last-log` (or its helper) after a games ground and make it wait for What happened to hold the line it needs, as FX12 did.
- **Exit criteria:** each named test's median and slowest before and after in the report, each at least 30 % under its limit; the specs touched green three runs each; `pnpm --filter @msm/exporters test -- --maxWorkers=2` and the touched packages' tests; typecheck, lint.
- **Out of scope:** the GameTest (B1492); tests no finding names.

### B1495 The Bedrock export's back end (wave P1; medium)

- **Purpose:** ADR 0163 D7's back end; ADR 0160 F6 and F12.
- **Read first:** ADR 0160 F6, F12 and D4; `packages/interop/src/bedrock/world-packs.ts`; `app/src/main/convert-world/node.ts`; `packages/exporters/src/run-export.ts` and its report tests.
- **Owner files:** the B1495 row of section 4.
- **Work:** main's `isBedrockWorldOpen` calls `@msm/interop`'s `bedrockWorldOpenState` (one rule; the writer's lock check unchanged); `run-export.ts`' report names `msm:bedrock_extras` and `msm:bedrock_file` under **Bedrock only** for a Java export (counted there, not under **Other things**) and does not log `kept/bedrock/` assets as `export.asset-skipped`.
- **Exit criteria:** tests: Convert a world's open-world refusal and the development packs' lock read the same answer for the same folder; a Java export of a Both mod's sample names both kinds under **Bedrock only** and logs no skip for `kept/bedrock/`; a Java mod's report byte for byte as before; main's growth within 6 KB; typecheck, lint, check-deps.
- **Out of scope:** the window (B1496).

### B1496 Bedrock projects in the app (wave P2; medium)

- **Purpose:** ADR 0163 D7's app half; ADR 0160 F4, F5, F11's preselection, F14.
- **Read first:** ADR 0160 D1, D2, D5, F4, F5, F11, F14 and FX11's commit; `NewProjectDialog.tsx`, `wizard-model.ts` (`makesBedrock`, `measured`, `own`), Pack settings' edition section, `UpgradeTargetDialog.tsx` and **Move to another Minecraft version…**; the Add dialog; `App.tsx`'s Play and Reload handlers and the game commands; `menu.ts`.
- **Owner files:** the B1496 row of section 4.
- **Work:** New project and Pack settings refuse a reserved namespace from the paired facts' `identifiers` for a Bedrock or Both mod ("`minecraft` is Minecraft's own; pick another short name."), and Pack settings' list before a change to Bedrock names it; the versions that make Bedrock add-ons are found by the `loadBedrockAddonFacts` hook alone (one function both dialogs use); both move doors refuse, for a Bedrock or Both mod, a version without Bedrock facts ("This version cannot make Bedrock add-ons, so a mod for Bedrock cannot move to it." with "Make it a Java mod first."); the Add dialog in a Bedrock or Both mod preselects the first template that goes to Bedrock; in a Bedrock-only mod, File > **Play** and the game commands' **Play** and **Reload** go to **Test in Bedrock** and its **Reload** where they exist and say why elsewhere; one test in `bedrock-project-path`.
- **Exit criteria:** units for each refusal, the hook-only check, the preselection and the routing; a Java mod and a Both mod unchanged (Play first in Both, as FX11 left it); the spec's test green three runs; first paint within **1,200**; renderer within 12 KB; typecheck, lint, check-deps.
- **Out of scope:** names as you type in the Add dialog and Change id (ADR 0160 F10, kept as it is); Windows Bedrock (the user's).

### B1497 Working together's follow-ups (wave P2; medium)

- **Purpose:** ADR 0163 D8; ADR 0162 F4, F8, F12, F13.
- **Read first:** ADR 0162's "Close (B1485)" F4, F8, F12, F13 and D4, D6, D7; `session/together/host.ts`, `bridge.ts`, presence; `bring-in/source-record.ts`, `credit.ts`; `app/src/main/together/`; `app/src/main/e2e-hooks.ts`; `working-together-path.spec.ts`.
- **Owner files:** the B1497 row of section 4.
- **Work:** the host sends a joining guest the presence and holds of everyone it knows through the runners' seam (no new message type if an existing one carries it; otherwise protocol 1's validators gain it with a test); `MSM_E2E_TOGETHER` carries an autosave time the bridge reads in e2e only (`AUTOSAVE_MS` unchanged otherwise) and the spec uses a few seconds; a source kind for a shared mod in `source-record.ts` (its name, what it records: the host's shown name, the mod's name, the time; no address) read by Credit, the licence lines and Publish; main answers the shown name's default from the computer's user name when none is saved.
- **Exit criteria:** a runner test where a third person joins and sees the second at once, and the spec showing it; the spec at least 50 s shorter, green three runs; Keep a copy's record under the new kind with Credit's line; the name's default in a main test, never sent before **Let them in** (a test of the messages); main within 3 KB; typecheck, lint, check-deps.
- **Out of scope:** ADR 0162 F18 (the STUN terms, the user's question 10); the reserves B1486 to B1490.

### B1498 The game sentences and What happened's words (wave P2; medium)

- **Purpose:** ADR 0163 D11's first two; ADR 0143 F1 and F8 (ADR 0148's B1207 and B1206).
- **Read first:** ADR 0143 F1, F8; ADR 0148's reserves; `gamehub/catalogue-model.ts`, `studios/games/game-sections/game-model.ts` and the library's game type entries with their tests; `packages/sim/src/commands/vanilla.ts`; Try it's What happened.
- **Owner files:** the B1498 row of section 4.
- **Work:** each game type's short and long sentences in the library's entry; the picker and the Game tab read them and their own copies go (the mcdoc descriptions stay field help); `@msm/sim`'s storage and score feedback gives a plain line ("Changed this mod's stored data", "Changed a score") with the game's own text and id kept for More options in What happened.
- **Exit criteria:** a test that the picker, the Game tab and the gallery show the entry's sentences; the sim's feedback tests for the plain lines and the kept id; Try it's units; first paint within **600**; typecheck, lint, check-deps.
- **Out of scope:** other feedback lines (each a later finding if seen).

### B1499 Settings' plugin pages and Size of everything (wave P2; medium)

- **Purpose:** ADR 0163 D11; ADR 0143 F2 and F10 (ADR 0148's B1208).
- **Read first:** ADR 0143 D11, D18, F2, F10; `settings-catalogue.ts`, `SettingsDialog.tsx`, `components/plugins/PluginSettingsPage.tsx`, `plugins/manifest.ts`; the size commands and their tests.
- **Owner files:** the B1499 row of section 4.
- **Work:** each running plugin's settings pages listed by name in Settings' page list, opening the page that is today under the plugin's card (the card keeps its link); an e2e test in an existing spec that sets **Size of everything** to Automatic, presses **Bigger** and **Smaller** from the palette and reads the size each step gives; a fix if the window's real width makes them step wrong.
- **Exit criteria:** units for the page list with zero, one and two plugins with pages; the e2e test green three runs; first paint within **800**; typecheck, lint, check-deps.
- **Out of scope:** a theme gallery (ADR 0143's B1069).

### B1500 Where is it? and the NeoForge keys' draft (wave P2; medium)

- **Purpose:** ADR 0159 F10 and F11.
- **Read first:** ADR 0159 F10, F11; `session/share-mod.ts` and Share my mod's dialog; main's `openPath` (`node-platform.ts`) and the existing open-folder channels; `tools/new-target/fabric-meta.ts` (`propertiesDraft`) and `make.ts`.
- **Owner files:** the B1500 row of section 4.
- **Work:** for a Both mod whose two files are in one folder, **Where is it?** opens the folder (a channel that opens only a folder MSM just wrote to, checked in main; or an existing one reused); two folders keep today's two reveals; `propertiesDraft` writes the NeoForge keys from the line's NeoForge facts when it has them and leaves them blank otherwise.
- **Exit criteria:** a main test that the channel refuses a folder MSM did not write to; a unit for the dialog's choice; `tools/new-target`'s tests for both drafts; main within 4 KB; typecheck, lint, check-deps.
- **Out of scope:** other open-folder doors.

### B1501 Long Tab walks (wave P3; medium)

- **Purpose:** ADR 0163 D11; ADR 0143 F6.
- **Read first:** ADR 0143 D12, D24, F6 and its "Notes from implementation" (measuring a screen with `ui-shots`); `components/ui/CardGrid.tsx` (the roving focus); the Game Studio's and the Mob Studio's long lists.
- **Owner files:** the B1501 row of section 4.
- **Work:** `RovingList` (one Tab stop; the arrow keys, Home and End inside; Enter or F2 into a row's fields and Escape back out; the row's buttons reachable), used by the Game Studio's shop offers and generators and the Mob Studio's longest lists; the focus walk measured before and after with `ui-shots -g` on the two screens at 1,920 by 1,080.
- **Exit criteria:** both walks under **100** stops; `RovingList`'s units (keys, focus kept across an add and a remove, screen reader labels); the two Studios' existing tests green; before and after counts in `docs/reference/ui-polish/B1501/`; renderer within 8 KB; typecheck, lint.
- **Out of scope:** lists outside the two Studios.

### B1502 The smaller UI leftovers (wave P3; medium)

- **Purpose:** ADR 0163 D11; ADR 0143 F4, F11, F12.
- **Read first:** ADR 0143 F4, F11, F12 and the rules of its "Notes from implementation"; `showcase/flow-clips.ts`; New project and the Creator's flow pictures; `App.tsx`.
- **Owner files:** the B1502 row of section 4.
- **Work:** the Weapon flow's look a sword; New project and the Creator draw the flow's example still where the flow has one (the target and the example's files handed in as props from `App.tsx`, ADR 0161 F15); F12's list: the worldgen `Section` heading on the type scale; the Function editor's height by a flex chain from `editor-studio`; `hover:bg-hover` replaced by a token; the two JavaScript smooth scrolls honouring reduced motion; `InstanceList`'s and `MyStyleSection`'s help lines on the scale; long template titles breaking at word boundaries; `CardGrid` keeping a Tab stop with a Coming soon card current; `Rail.tsx`'s and `card-style.ts`' unused exports removed; the Structure example's note in words.
- **Exit criteria:** each item fixed with a unit or a picture before and after in `docs/reference/ui-polish/B1502/`, or named as kept with why; first paint within **1,500**; renderer within 8 KB; typecheck, lint, check-deps.
- **Out of scope:** ADR 0143 F13 (B1506's wishlist lines).

### B1503 The template count and the catalogue's times (wave P3; medium)

- **Purpose:** ADR 0163 D9; ADR 0161 F8, F19.
- **Read first:** ADR 0161 D3, D6, D8, D9 as found, F8, F19 and "Opening the catalogue (B1465)"; `packages/core/src/template/`; `tools/community-repo/templates/`; `GetMore.tsx`; `templates-path.spec.ts`.
- **Owner files:** the B1503 row of section 4.
- **Work:** an optional `bedrockLeftOut` (or the name the entry's style suggests) of two counts in the template index entry, validated, written by the index builder from the same Bedrock plan the manifest read uses; Get more's card says "On Bedrock, <n> of its <m> things are left out." from it and says nothing new without it; `indexVersion` stays 1; See it within 2 s of its download and the Templates tab within 1 s of the kept index timed in `templates-path` over its stub.
- **Exit criteria:** validator tests (with, without, malformed); the builder's test on a Both template; the card's words; an old index (without the field) read unchanged; the two timings in the spec, green three runs; main within 2 KB; typecheck, lint, check-deps.
- **Out of scope:** B1465 and anything live.

### B1504 Rename with references, the structured half (wave P3; high)

- **Purpose:** ADR 0163 D10; ADR 0161 F12's first half.
- **Read first:** [ADR 0016](adr/0016-reference-index-and-rename.md); ADR 0161 F12, F13; the spike B1450's KQ6 table (`docs/reference/spikes/b1450/README.md`, `results/measured.json`); `packages/core/src/refs/`; `session/references.ts`; the rename dialog.
- **Owner files:** the B1504 row of section 4.
- **Work:** the reference index sees a model's texture ids, language keys (and their dotted forms built from ids), and `msm:entity`'s model, animation and event ids; **Rename with references** changes them as one undo step; ids inside script text and SNBT are found by the text references (already read) and listed after the rename ("Ids inside scripts and NBT text were not changed:" with each place), not changed; KQ6's count re-run before and after.
- **Exit criteria:** cases for each new form (a rename of a block with a model and a language key, a mob with its model, animation and event); the existing rename and reference tests green unchanged; KQ6's missed count before and after in the report; the index's rebuild time on a 300-element mod within 10 % of before; first paint within **1,200**; typecheck, lint, check-deps.
- **Out of scope:** changing ids inside scripts and SNBT (reserve B1512).

### B1505 The e2e sweep (wave G; medium)

- **Purpose:** E11.
- **Read first:** section 3; every brief's report and section 7.
- **Owner files:** the B1505 row of section 4.
- **Work:** the whole suite (102 spec files) once on the last commit of P3, then each spec a brief touched three times; each failure fixed at its cause in the spec, or reported with the product file and the cause when the fault is not the spec's.
- **Exit criteria:** the suite green once and the touched specs three times; the run's time in the report.
- **Out of scope:** product changes (reported for the orchestrator).

### B1506 Guide, search words, changelog and the AI helper (wave G; medium)

- **Purpose:** ADR 0163 D12; ADR 0158 F5, F9; ADR 0143 F13.
- **Read first:** section 3; every brief's report and its listed sentences; `docs/guide/older-versions.md`, `bedrock-projects.md`, `working-together.md`, `templates.md`; the search words' files and the golden report; the AI prompt's truth tests.
- **Owner files:** the B1506 row of section 4.
- **Work:** guide lines for each change a user sees; `older-versions.md` names ADR 0158 F9's gaps in words; search words for every new sentence and golden queries (at least eight, "older version of my mod" among them, finding the older versions page or the move first); `CHANGELOG.md` `[Unreleased]`; the AI helper's words only where a sentence it reads moved (within +100); ADR 0143 F13's five cards as wishlist lines in `docs/reference/blockloom-upstream.md`.
- **Exit criteria:** the search suite's first rates not lower; the guide's own tests (links, anchors); the AI prompt's truth tests; `pnpm build` and check-size against section 3; `dist:dir` and `app.asar`.
- **Out of scope:** specs (B1505).

### B1507 Close (wave C; orchestrator)

ADR 0163 accepted with findings ("Close (B1507)": what shipped by brief with commits, each decision as built, the start's timings, the GameTest and parity counts, budgets as measured, findings, the vetoable defaults); each source ADR's findings marked closed or carried (ADRs 0143, 0158 to 0162, a line each); ADR 0016 amended for the structured forms; DESIGN's sections touched (7, 26, 29, 31 and the older versions' and NeoForge's sections where a sentence moved); ROADMAP's section ticked with a Milestone Log row; HANDOFF's state line, "Next" item 0 and a "Waiting on the user" item 70 with section 2's questions; the root `CLAUDE.md` and the scoped `CLAUDE.md` files; this plan folded into the ADR and deleted; then the release cut.

## 6. Reserves

Each on the user's word, or the main session's when its trigger is met:

- **B1508 Aquifers on 1.21.11** (ADR 0158 F6): measure 1.21.11's built-in aquifer behaviour on a server and convert `exclusion` and `surface_level` silently where they equal it.
- **B1509 The `worlds` facts on a 1.21.11 server** (ADR 0158 F10): the void biome, floating islands, the fixed placement and the first-join criterion measured as B1398 measured the games' data forms.
- **B1510 The production NeoForge GameTest mode** (ADR 0159 F4): find why game time stops at a far test position on an installed NeoForge server.
- **B1511 Places for shared Bedrock entries** (ADR 0160 F8): an `at` for the pictures' and sounds' shared lines; a plugin API minor version.
- **B1512 Ids inside scripts and SNBT** (ADR 0161 F12's second half): Rename with references changing ids in script text and NBT text, after B1504's listing shows how often they occur.

The six plans' reserves stay as they are (ADR 0163 D2). Anything a brief finds beyond its scope is a finding for the close, not a new brief, unless the user approves it.

## 7. Notes from implementation

- **Planning (orchestrator, 2026-12-17).** No network and no build were used. The findings were read from the closes of ADRs 0143 and 0158 to 0162, HANDOFF's "Next" items 0 and ROADMAP's follow-up lines; each finding is taken (section 1), left with its reason (ADR 0163 D2) or a reserve (section 6). The trim follows ADR 0161 F4's named candidates; its bytes are estimates until B1491 measures, so E1 asks only that the first paint ends lower than it started. The Gradle caches hold all three versions, so B1492 and B1493 build offline; both run in P1 so the slowest work starts first. Plugin API stays 1.56.0 (D14).
- Briefs add their notes here through the orchestrator.
