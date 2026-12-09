# Rules on Paper: plan and briefs

Orchestrator, 2026-12-08, at commit `20789abb` (release 1.5.28 in CI). Design: [ADR 0144](adr/0144-rules-on-paper.md) (Proposed: D1 to D14, the spike's questions PR1 to PR16, limits RP1 to RP8), which takes ADR 0134's reserve **B793** and amends [ADR 0134](adr/0134-paper-server-plugins.md) (D4, D5, L7, `export.paper.rules-not-run`) and [ADR 0115](adr/0115-rules-3-for-games.md) (D5, the function bridge). Brief ids **B1096 to B1108**, reserves **B1109 to B1111** (B1076 to B1095 are redstone part 2's, B1089 to B1091 its reserves; B1067 to B1069 and B1073 to B1075 the UI polish batch's; B1070 to B1072 World designer part 2's; B1096 onward were free in ROADMAP, HANDOFF, DEVLOG, every ADR and the code on 2026-12-08). **Start with wave P0:** the spike B1096 (Paper server and Gradle), the catalogue brief B1097 and the facts brief B1098 need nothing of each other. The orchestrator folds B1096's answers into ADR 0144 and the briefs below before wave P1.

What this batch closes:

| Source | What | Carried by |
|---|---|---|
| Reserve B793 (ADR 0134 L7, F5, P15) | Rules act on a Paper server: the Paper runtime runs the Rules' generated scripts and a command's event | B1096, B1097, B1100, B1101, B1102, B1103 |
| P15's cheaper first step | Rules made of commands on the six games triggers compiled into the bridge's hook tags: they play on any server, with or without the plugin, and in vanilla packs and Maps | B1097, B1098, B1099 |
| `export.paper.rules-not-run` | Retired; a rule that cannot run is refused by name (`export.paper.rule-needs-mod`), the rest counted (`export.paper.rules-run`) | B1102, B1104, B1107 |
| `rules.needs-jar` on vanilla packs | Narrowed to the rules that need the mod | B1104 |
| Parity | `fixtures/sample-rules-paper`, one scenario file measured on Fabric, on Paper and as a data pack | B1105, B1106 |

**Not in scope:** hand-written scripts on Paper (D4; reserve B1109), more triggers on the function route through advancements and scores (reserve B1110), Paper for mc-26.4 (B795), a lobby across servers (B794), the ADR 0134 follow-ups not named here, the Try it follow-ups, any version or release step (the main session bumps versions and cuts releases; no brief touches `app/package.json`'s version, any `mod_version`, the CHANGELOG's release sections or anything `release.sh` reads).

## 1. What was checked, and what is true in the code

| # | Subject | Verified in | Finding |
|---|---|---|---|
| A1 | The Rules compiler | `packages/plugins/rules/src/compile/` (`index.ts` 795 lines, `script.ts` 2,080, `plain.ts` 248, `games.ts` 247, `check.ts` 617), `src/expander.ts`, `src/lowering/index.ts` and `signal.ts` | Two routes today, plain (events) and script; the expander is host-agnostic. The script names about 60 Script API members (`world.runCommand` ten times, `msm.players`, `msm.schedule`, `msm.bossBars`, `msm.storage`, `entity.setVelocity`, `raycast`, `equipment`, `runFunction`, `setBlock`, `breakBlock`, `explode`, `spawnEntity`, `dropItem`, `playSound`, `spawnParticle`, `setWeather`, `setGameRule`, the player's `give`, `heal`, `damage`, `setFood`, `addXp`, `setGameMode`, `teleport`, `sendMessage`, `showTitle`, `showActionBar`, `addEffect`, `removeEffect`, `openDialog`, `addStat`, `ride`, `dismount`, ...). Many games steps already write command text from `TargetFacts.commands.forms`. |
| A2 | The catalogue | `packages/plugins/rules/src/catalogue/` (`triggers.ts` 69, `steps.ts` 70, `conditions.ts` 27, `values.ts` 17, `types.ts`) | Each trigger has `subject`, `subjectKinds`, `scriptEvent`, `signal` (the six games triggers). 23 distinct `scriptEvent`s among the 32 triggers ADR 0144 D6 runs on Paper. |
| A3 | The bridge | `packages/plugins/rules/src/lowering/signal.ts`, `compile/games.ts` | One rule book (`generated_signal`) writes the signal command `msm/<ns>/command/msm_signal.json`, one function a hook `<ns>:msm_rules/signal/<kind>/<path>/<hook>[/<phase>]` and the hook tag entry (optional, `merge: 'tag'`). |
| A4 | The Paper runtime | `engine-paper/src/main/java/dev/mcsupermods/paper/` (`MsmPaperBootstrap`, `MsmPaperPlugin`, `content/`, `commands/` with `CommandRunner` logging signals, `games/`, `bootstrap/`); `engine-paper/CLAUDE.md` | No Rhino ("Don't add ... Rhino (before B793)"); signals are logged, nothing acts; index format 1 (`runs` is `function` or `signal`). |
| A5 | The exporter | `packages/exporters/src/paper-plugin/` (`index.ts`, `refusals.ts`, `index-json.ts`, `plugin-yml.ts`); `problem-codes.ts` | Rule scripts (`msm/<ns>/script/rules/`) left out with `export.paper.rules-not-run`; hand-written scripts and commands with an event refused (`export.paper.fabric-only`); no `transpileScript` input. |
| A6 | The app | `components/ExportPaperDialog.tsx` (207 lines), `components/export-paper-model.ts` (229), `gamehub/tabs/TestShareTab.tsx`, `gamehub/map-steps.ts`, `session/project-session.ts` (`paperPluginPreview`, `buildPaperPlugin`, line 3481 `loadPaperRuntimeJar`), `session/rules-view.ts` (`rules.needs-jar`), `session/plain-problems.ts`, `studios/rules/WhatThisBecomes.tsx`; `app/scripts/stage-runtime.mjs`, `app/src/main/platform/runtime-jar.ts` | The card, the pill and the note exist; the Rule book Studio has a per-rule live "What this becomes". |
| A7 | Fixtures and tools | `fixtures/sample-rules` (project blocks, items, a mob: cannot export for Paper), `fixtures/sample-game-modes` (`arena_rules`, `lucky_block_rules`), `tools/run-paper-server/` (`checks/*.ts`, `round.ts`, `bot/`), `engine-mod/parity/.../SampleRulesParityTest.java`, `SampleGameModesParityTest.java`, `.github/workflows/engine-paper.yml` | No fixture has rules that can run on Paper; the tool's checks read one suite a game. |
| A8 | Budgets | B1088's DEVLOG entry, root `CLAUDE.md` | First paint 5,674,364 bytes (stop line 5,767,168); renderer 21,622,882 bytes (about 187 KB under 20.8 MB); AI prompt 110,295 of 110,300 characters; 80 e2e spec files (158 tests); plugin API 1.42.0; Script API 1.9. |

## 2. Decisions and questions for the user

The decisions are ADR 0144's D1 to D14; its "Vetoable defaults" lists five defaults put to the user at the close. Work goes ahead on the standing word ("Do all the recommended", 2026-12-06). Questions only the user can answer, asked at the close with the in-game checks:

1. Should hand-written scripts be allowed on Paper when they use only what the Paper host has (reserve B1109)?
2. Should more Rules triggers (a player joining, dying, respawning, every few seconds) also play from the data pack alone, through advancements and scores (reserve B1110)?
3. Is a rule that cannot run on Paper better refused (the default) or left out with a warning?

**The user's answers of 2026-12-08** ("do all the recommended"): 1 yes and 2 yes: **B1109** and **B1110** join this batch and run before the close B1108 (the orchestrator writes their briefs in full at the fold from section 6's lines); 3: **left out with a warning**: a rule that cannot run on a server does not stop the export, it is left out and **What your server gets** names it with its "needs MSM's Fabric mod." sentence. ADR 0144 D6 and vetoable default 4 are amended at the fold; B1102, B1104 and B1107 follow the answer.

## 3. Rules for every brief below

These add to `docs/HANDOFF.md` "Rules" and "Rules for every brief", which all apply (worktrees in the scratchpad, commits as the user with no credit or trailer lines and ` [skip ci]`, never `git config`, never `git stash`, owner files complete, no loosened tests, no new dependency without the orchestrator's word: Rhino 1.9.2 in `engine-paper` is this plan's one allowed dependency, `compileOnly` nowhere, carried as D7 says).

- **Read first:** root `CLAUDE.md`; ADR 0144 in full; ADR 0134's "Rules the briefs kept", findings F5, F14, F23 and limits; ADR 0115 D5; `engine-paper/CLAUDE.md` for every Gradle brief; `packages/plugins/CLAUDE.md` and `packages/plugins/rules/src/compile/index.ts`'s header for the Rules briefs; `packages/exporters/CLAUDE.md` for the exporter; `app/CLAUDE.md` for app briefs; `docs/reference/spikes/b780/README.md` (P9, P15, P16 to P18) and, once it exists, `docs/reference/spikes/b1096/README.md` (the PR sections the brief names); the last DEVLOG entry; section 7 of this plan.
- **Files only the orchestrator edits:** root `CLAUDE.md`, `docs/HANDOFF.md`, `docs/ROADMAP.md`, `docs/DESIGN.md`, `docs/COVERAGE-AUDIT.md`, `docs/LIVE-VIEW-AUDIT.md`, `docs/adr/`, the scoped `CLAUDE.md` files, this plan. Lines for them go in the report's "Notes for the plan".
- **Files with one owner at a time across all plans** (HANDOFF): `App.tsx`, `Toolbar.tsx`, `app/e2e/fixtures.ts` and every existing spec, `app/test/search/golden-queries.json`, `packages/ai/src/prompt/` with the pinned hashes, `docs/guide/`. Section 4 names an owner for each one this plan needs; no brief here touches `App.tsx` or `Toolbar.tsx` (a brief that finds it must stops and reports).
- **The API only (ADR 0134 D3):** every Java file in `engine-paper` uses Paper's published API (and Rhino); `checkPaperApiOnly` stays green. Behaviour is learned by observation (the spike's traces, the parity scenarios), never by reading a server's source.
- **One contract a side:** the Rules profile (`packages/plugins/rules/api/rules-script-profile.json`, ADR 0144 D3) is written only by B1097's generator test and read by `engine-paper`'s contract test; the index format 2 (D5) by the shared fixture in its two copies; the sidecar (D8) by `ruleRoutes` and read by the exporter. A brief that needs one of them changed stops and reports.
- **Versions:** version facts only in `packages/targets` (plugin API 1.43.0 by B1098, additive); `engine-paper/gradle.properties` holds `rhino_version` equal to `engine-mod`'s (a test checks); no `26.<n>` literal outside `packages/targets` (`tools/check-deps`).
- **Fabric stays green:** every brief that changes what the compiler writes runs `pnpm --filter @msm/plugin-rules test`, `pnpm --filter @msm/plugin-games test` and `pnpm --filter @msm/exporters test` (goldens re-pinned once with `UPDATE_GOLDENS=1`, then a clean run) and says which goldens changed and why; B1105 runs the Fabric parity.
- **Live view (ADR 0144 D10):** no new kind; the card **What your server gets**, the pill and **What this becomes** are the live views; each app brief says what the user sees change and after which edit.
- **Findable:** new words ("rules on paper", "paper rules", "server rules", "rules without mods") go to the Rules plugin's `src/search/words.ts` (B1097) and the app's command sentences where a command is added; B1107 owns the golden queries.
- **Plain words:** British English, no ids in the default view; ids, routes and file names only under **More options**; every user-facing sentence goes into the notes for B1107.
- **First paint and the renderer (D10):** every app brief and B1098 measure first paint and the renderer total from an empty `app/out` before and after (`pnpm --filter @msm/app build`, `node tools/check-size/index.ts`) and report both and each new chunk. Ceiling for the batch: **5,676,364 bytes**; at most **500 bytes a brief**, B1098 at most 1,000; a brief stops and reports above its share, the ceiling or the stop line 5,767,168. New renderer code is lazy (the export dialog's, the Rule book Studio's or the hub tab's chunk); a brief that would put new code in `index.js` stops and reports. The renderer total stays at least 150 KB under 20.8 MB.
- **The AI prompt** is at 110,295 of 110,300 characters: B1107 trims at least as much as it adds; it never raises the budget.
- **Gradle:** at most two Gradle briefs at once across all plans (this plan: B1096, B1100, B1101, B1105, B1106; section 4 keeps them to two); never `./gradlew --stop`; JDK 25; `-Dorg.gradle.internal.repository.max.retries=8` when Maven Central answers 429.
- **Paper servers:** only through `tools/run-paper-server` and its cache (`fill.papermc.io`, `fill-data.papermc.io`, `piston-data.mojang.com`, `repo.papermc.io`; the tool's User-Agent); EULA accepted only in a scratch folder; stop a hung multi-suite run with `kill -9` and its Java servers by hand (ADR 0134 F17).
- **Exit criteria always:** `pnpm lint`, `pnpm typecheck`, the touched packages' tests, `node tools/check-deps/index.ts`; Gradle briefs `JAVA_HOME=<jdk 25> ./gradlew build` in `engine-paper` (and in `engine-mod` plus `-Pmc=26.4` and `./gradlew -p parity build` where they touch it); app briefs the size check above; build outputs deleted before reporting (`app/out`, `engine-paper/build`, `engine-mod/build`, `engine-mod/parity/build`).
- **Tiers:** "worker" is the default implementation model of root `CLAUDE.md`'s Agent workflow, "light" the smaller one it allows for docs and mechanical parts; effort as each brief says; a stuck brief is rerun on the worker tier at high effort.

## 4. Waves and the owner of each shared file

At most five executors at once across all plans; at most two Gradle briefs at once.

| Wave | Briefs (tier, effort) | After | Notes |
|---|---|---|---|
| P0 | **B1096** spike (worker, high; Gradle and Paper) · **B1097** the routes in the catalogue, `ruleRoutes` and the Rules profile (worker, medium) · **B1098** plugin API 1.43.0: the command forms (worker, medium) | nothing | Three executors, no shared file. |
| Fold | ADR 0144's answers and the decisions marked "after the spike"; the briefs below amended | B1096, B1097 | The orchestrator. |
| P1 | **B1099** the function route and the sidecar in the compiler (worker, high) · **B1100** the Paper script host (worker, high; Gradle) · **B1102** the exporter (worker, high) | the fold, B1098 | Three executors; merge B1100 before B1102 (the index fixture). |
| P2 | **B1101** the Paper runtime: commands' events, signals into scripts, reload (worker, high; Gradle) · **B1103** the app's staging and session (worker, medium) · **B1104** the live views and the words (worker, medium) · **B1105** the fixture and Fabric parity (worker, high; Gradle) | B1099, B1100, B1102 | Four executors, two of them Gradle. B1103 needs B1100's jar names; B1104 needs B1097 and B1102. |
| P3 | **B1106** parity on Paper and the workflow (worker, high; Gradle and Paper) · **B1107** e2e, guide, search, AI helper lines, changelog (worker for e2e and the prompt, light for the guide; medium) | B1101 and B1105 (B1106); B1103 and B1104 (B1107) | Two executors. |
| P4 | **B1108** close (main session) | B1106, B1107 | ADR 0144 accepted with findings, the plan folded in and deleted. |
| Reserve | **B1109** to **B1111** (section 6) | | Only on the main session's or the user's word. |

The shared files and who owns each (anything not listed is read-only for every brief but its owner; new files belong to the brief that makes them; "then" passes a file on only after the earlier owner has merged):

| Shared file | Owner |
|---|---|
| `docs/reference/spikes/b1096/` (all) | B1096; read-only from P1 on |
| `packages/plugins/rules/src/catalogue/` (all), new `src/hosts.ts` (`ruleRoutes`, `RuleRoute`), `src/index.ts` (exports), `src/search/words.ts`, new `api/rules-script-profile.json`, new `test/hosts.test.ts`, new `test/rules-profile.test.ts` | B1097 (P0); then `src/hosts.ts`, `src/index.ts` to B1099 (P1); the catalogue, the profile and its test read-only after B1097 (a needed change goes to the orchestrator) |
| `packages/plugin-api/src/target.ts`, `index.ts`, `version.ts`, `package.json` (its version only), `CHANGELOG.md`, the API report, `test/types.test.ts`, `test/define-plugin.test.ts`; `app/src/renderer/src/components/plugins/dev/api-stability.ts`; `packages/plugin-kit/src/api-stability.ts`; `packages/core/test/registry.test.ts` (the version it asserts); the command forms of `packages/targets/mc-26.3/src/` and `mc-26.4/src/` (the file that holds `commands.forms`) and their target tests | B1098 (P0); read-only after |
| `packages/plugins/rules/src/compile/` (all), `src/expander.ts`, `src/lowering/` (all), `src/hosts.ts` (after B1097), `test/` but B1097's two new tests, the rules plugin's goldens; `packages/plugins/games/test/` goldens that change with the hook tags; `packages/exporters/test/sample-game-modes.golden.test.ts` and `sample-rules.golden.test.ts` (re-pinned only) | B1099 (P1) |
| `engine-paper/build.gradle.kts`, `gradle.properties` (`rhino_version` only; never `mod_version`), new `engine-paper/src/main/java/dev/mcsupermods/paper/scripts/` (all), `content/PaperIndex.java`, `content/IndexReader.java`, `engine-paper/src/test/resources/index-sample.json` and `packages/exporters/test/fixtures/paper/index-sample.json` (both copies), new `engine-paper/src/test/java/dev/mcsupermods/paper/scripts/` (all, `RulesProfileContractTest` among them), `engine-paper/src/main/resources/META-INF/licenses/` (new) | B1100 (P1); then `build.gradle.kts`, `scripts/` and `content/` to B1101 (P2); the two fixture copies read-only after B1100 |
| `packages/exporters/src/paper-plugin/` (all), `src/problem-codes.ts` (the Paper codes), `packages/exporters/test/paper-plugin.test.ts`, `paper-plugin.samples.test.ts`, `paper-settings.test.ts`, `packages/exporters/package.json` (exports only, if needed) | B1102 (P1) |
| `engine-paper/src/main/java/dev/mcsupermods/paper/MsmPaperBootstrap.java`, `MsmPaperPlugin.java`, `commands/` (all), new `actions/` (all), `bootstrap/` (all), their tests | B1101 (P2) |
| `app/scripts/stage-runtime.mjs`, `app/src/main/platform/runtime-jar.ts`, the main-process file that answers the runtime jar loads (B1103 finds it from `loadPaperRuntimeJar` at `session/project-session.ts` line 3481), `app/electron-builder.yml` (only if the staged Rhino jar needs a line; `build/runtime` is copied whole today), `session/project-session.ts` (the Paper export's inputs only: `transpileScript`, `loadRhinoJar`), their tests | B1103 (P2) |
| `app/src/renderer/src/components/ExportPaperDialog.tsx`, `components/export-paper-model.ts`, `gamehub/tabs/TestShareTab.tsx` (the pill's reason only), `gamehub/map-steps.ts` (the same), `session/rules-view.ts`, `session/plain-problems.ts` (the Paper and Rules codes only), `studios/rules/WhatThisBecomes.tsx`, `studios/rules/copy-as-script.ts` (the More options line only), their tests | B1104 (P2) |
| new `fixtures/sample-rules-paper/` (all, `scenarios.json` and `README.md` among them), new `packages/exporters/test/sample-rules-paper.golden.test.ts`, new `engine-mod/parity/src/main/java/dev/mcsupermods/parity/SampleRulesPaperParityTest.java`, `engine-mod/parity/src/main/resources/fabric.mod.json` (its entry), `engine-mod/parity/build.gradle.kts` (its task, if one is needed), `.github/workflows/ci.yml` (the one step that runs it, in the `engine-mod` job) | B1105 (P2); then `fixtures/sample-rules-paper/scenarios.json` and `README.md` to B1106 (P3) |
| new `tools/run-paper-server/checks/sample-rules-paper.ts` and its test, `tools/run-paper-server/index.ts` (the suite's registration only), `bot/` (only an action a scenario needs, with its test), `.github/workflows/engine-paper.yml` | B1106 (P3) |
| new `app/e2e/rules-paper-path.spec.ts`, `app/e2e/fixtures.ts` (a helper only, if needed), `app/test/search/golden-queries.json`, `packages/ai/src/prompt/rules.ts`, `packages/ai/src/prompt/game-studio.ts` and the pinned hashes, `app/test/ai-prompt-truth*.test.ts` (the Rules and Paper lines), `docs/guide/` (`paper.md`, `rules.md`, `game-studio.md`, `maps.md`), `docs/site/.vitepress/config.ts` (only if a page is added), `CHANGELOG.md` `[Unreleased]` | B1107 (P3) |

Merge order: in P0 any order; in P1 B1100 before B1102 (B1102 then makes `paper-plugin.test.ts`'s tie to the shared fixture green), B1099 in any order; in P2 B1103 and B1104 in either order, B1101 and B1105 in either order; in P3 B1106 last (it counts every column).

## 5. The briefs

### B1096 Spike: rules on a real Paper server, measured (wave P0; worker, high; Gradle and Paper)

- **Purpose:** answer ADR 0144's PR1 to PR16 on Paper 26.3 build 273 and Fabric 26.3, and write the event map and the member map the host briefs build from.
- **Read first:** section 3; ADR 0144; ADR 0134 in full; `docs/reference/spikes/b780/README.md` (its method and `spike-src/`); `engine-paper/CLAUDE.md`; `tools/run-paper-server/README.md`; the Fabric runtime's `engine-mod/src/main/java/dev/mcsupermods/runtime/scripting/ScriptEvents.java`, `MoreEvents.java`, `CommandEvents.java` and `ScriptApi.java` for what each event and member does on Fabric (read MSM's own code; no Mojang body).
- **Owner files:** new `docs/reference/spikes/b1096/` only (`README.md`, `spike-src/` with a throwaway Paper plugin built against `paper-api` with Rhino 1.9.2 and a throwaway parity GameTest or script mod, `results/`). Nothing else changes.
- **Method:** a throwaway Paper plugin that registers the 23 events of ADR 0144 D3 and logs, for each, the tick, the state before and after (the block present or gone, the item counted, the player's position), and cancels on demand; the same scenarios as scripts on Fabric through `msm_runtime` (a throwaway project's content jar on `tools/run-fabric-server`); stand-ins and console commands through `tools/run-paper-server`'s bot. PR5 compiles `fixtures/sample-game-modes`' arena rules to functions by hand (the function text D2 describes) in a copy of the sample, never in the fixture. PR7 starts from the list in section 1, A1, and from `script.ts`' emitted calls.
- **Answers:** each of PR1 to PR16 a go, a go with a change or a no-go, with its evidence file; `results/event-map.json` (one row an event: Paper event, priority, timing against Fabric, readable fields, cancel) and `results/member-map.json` (one row a member: the Paper call, exact or with a stated difference); the measured jar sizes (PR3, PR16); the cost (PR12); "What this changes in each brief" (B1097 to B1106), including any function-table entry that must move to the script route and why.
- **Live view:** none (a spike).
- **Exit criteria:** every question answered with evidence; no file outside `docs/reference/spikes/b1096/` changed; throwaway builds referenced by no real build; outputs and server folders deleted.
- **Out of scope:** product code; ADR 0144 and this plan (the orchestrator folds the report).
- **Not beside:** two other Gradle briefs of any plan.

### B1097 The routes in the catalogue, `ruleRoutes` and the Rules profile (wave P0; worker, medium)

- **Purpose:** put ADR 0144 D2's function table and D6's Paper table into the catalogue, export the one pure answer `ruleRoutes`, and generate the Rules profile.
- **Read first:** section 3; ADR 0144 D1, D2, D3 ("The Rules profile"), D6, D8; `packages/plugins/rules/src/catalogue/types.ts`, `compile/index.ts`, `compile/plain.ts`, `compile/script.ts` (the switch from line 1544 and the event switch from line 735).
- **Owner files:** the B1097 row of section 4.
- **Work:**
  1. `types.ts`: on `TriggerEntry`, `StepEntry`, `ConditionEntry` and `ValueEntry`, `paper: true | { needs: string }` (plain words, ending "needs MSM's Fabric mod.") and, on steps, conditions and values, `functionRoute: boolean`; fill every entry in the four catalogue files to D2's and D6's tables (32 of 69 triggers, 63 of 70 steps, 26 of 27 conditions, 14 of 17 values on Paper; 49 steps, 18 conditions on the function route); places and who as D2 says (a `functionRoute` on each `place` and `who` entry, or a set in `hosts.ts`).
  2. New `src/hosts.ts`: `ruleRoutes(books, elements, target): RuleRoutes`, for every enabled rule of every book its `key`, `sentence` (from `sentence.ts`), `route` (`event`, `function` or `script`, by D2's four conditions and today's plain rule, hook by hook), `paper` and, when not, `needs` (the first part, in catalogue order, that cannot run). Pure, no I/O. B1099 makes the compiler use it; until then the compiler is unchanged and `hosts.test.ts` checks `ruleRoutes` against the compiler's own plain-or-script choice for every rule that is not function-routed (so the two never drift).
  3. New `test/rules-profile.test.ts`: compiles every trigger, step, condition and value in each allowed shape (a generated book a catalogue entry, with the actors and places it takes) and records every Script API global, member and event the output names into `api/rules-script-profile.json` (format 1, sorted: `{ "events": [...], "members": { "<type>": [...] }, "globals": [...] }`); `UPDATE_GOLDENS=1` writes it, a plain run fails on a difference. Members are named as `script-api-v1.json` names them (a test checks each exists there).
  4. Search words for "rules on paper", "paper rules", "server rules", "rules without mods" in `src/search/words.ts`.
- **Live view:** none here (B1104 shows `ruleRoutes`).
- **Exit criteria:** section 3's; `pnpm --filter @msm/plugin-rules test` green with the counts above printed by `hosts.test.ts`; the profile file written and stable over two runs; no change to any lowered output (`pnpm --filter @msm/exporters test` green with no golden change).
- **Out of scope:** the compiler's output (B1099); the app.

### B1098 Plugin API 1.43.0: the command forms of the function route (wave P0; worker, medium)

- **Purpose:** add the `CommandFormName`s ADR 0144 D12 needs, with their text on both targets.
- **Read first:** section 3; `packages/plugin-api/CLAUDE.md`, `packages/targets/CLAUDE.md`; `CommandFormName` in `packages/plugin-api/src/target.ts` (line 1292) and how 1.33.0 and 1.34.0 added forms (`packages/plugin-api/CHANGELOG.md`).
- **Owner files:** the B1098 row of section 4.
- **Work:** count the forms D2's function table needs that the targets lack (expected: `damage`, `xp_add_points`, `xp_add_levels`, `weather`, `weather_for`, `playsound`, `particle`, `ride_mount`, `ride_dismount`; and any condition form such as an inline `random_chance` or `weather_check` predicate that `as_at_if_predicate_run` does not already carry); add them, `@experimental`, to the union and to both targets' `commands.forms` with text checked against the vendored command tree of each target (verify at implementation); plugin API 1.43.0 in `version.ts`, `package.json`, the CHANGELOG, the API report and the stability lists; `registry.test.ts`' version.
- **Live view:** none.
- **Exit criteria:** section 3's; the targets' tests check each new form against the command tree; first paint at most +1,000 bytes (measured).
- **Out of scope:** any use of the forms (B1099).

### B1099 The function route and the sidecar in the compiler (wave P1; worker, high)

- **Purpose:** compile hooks whose rules all qualify into data pack functions (ADR 0144 D2), write the sidecar (D8), and keep every other rule as it is.
- **Read first:** section 3; ADR 0144 D1, D2, D8, D9; the spike's PR5, PR6 and "What this changes" for B1099; `compile/index.ts`, `compile/games.ts`, `lowering/signal.ts`, `lowering/index.ts`, `expander.ts`.
- **Owner files:** the B1099 row of section 4.
- **Work:** the compiler takes each hook's route from `ruleRoutes`; for a function-routed hook it writes one function a rule, `<book ns>:msm_rules/run/<book path>/<hook>/<rule key>` (a one block's phase as today's `/<phase>`, the phase check as today's `execute if score`), from `TargetFacts.commands.forms` only, and lists them in the hook tag in rule order (optional entries, `merge: 'tag'`), with no signal function for that hook; the signal command is written only when some hook still needs it; `pick_random` uses the objective `<ns>.msm_rules` (created at load by a function the bridge's load tag runs, only when used); the expander writes the function route's data on the host book as `generated_signal` does today (a new hidden field, never saved); the lowering writes the sidecar `msm/<ns>/paper/rules/<book path>.json` (format 1, D8) for every book with an enabled rule. Goldens: the rules plugin's, the games plugin's hook tags and `sample-game-modes` re-pinned once; say which changed.
- **Live view:** the Rule book Studio's **What this becomes** already shows the generated files; B1104 adds the host lines.
- **Exit criteria:** section 3's; a test a function-table entry (the function's text on both targets, and that it validates with the offline `mcfunction` checker of `@msm/schemas/mcfunction`); a test that a hook with one script-only rule keeps every rule on the signal route; `node tools/check-project/index.ts fixtures/sample-game-modes` clean on both targets; the vanilla data pack of `sample-game-modes` exports with the arena rules' functions and nothing above info.
- **Out of scope:** the Paper runtime, the exporter, the app.

### B1100 The Paper script host (wave P1; worker, high; Gradle)

- **Purpose:** `engine-paper` runs the Rules' generated scripts on Rhino over Paper's API (ADR 0144 D3), with the index format 2 reader (D5).
- **Read first:** section 3; ADR 0144 D3, D5, D7, D13; the spike's PR1 to PR4, PR7, PR8, PR10 to PR16 and its `results/event-map.json` and `member-map.json`; `engine-paper/CLAUDE.md`; the Fabric host `engine-mod/src/main/java/dev/mcsupermods/runtime/scripting/` (`ScriptHost`, `ScriptApi`, `MsmContextFactory`, `ScriptTimeout`, `ScriptJson`, `DataStore`, `ScriptEvents`) for behaviour (MSM's own code: pure helpers that name no Minecraft or Fabric class may be copied with a header line naming their source and a test that they differ only in package).
- **Owner files:** the B1100 row of section 4.
- **Work:** Rhino 1.9.2 as an `implementation` dependency of a separate output (`build/libs/rhino-<version>.jar` copied from the resolved artefact for staging; the runtime jar itself does not contain Rhino, D7); `scripts/`: the host (load the index's `scripts`, one scope each, the sandbox and timeout as on Fabric, `require` refused as on Fabric for a missing module), the profile's globals and types over the Paper API by the spike's member map, the 23 events by its event map (priorities fixed per row, `player.chat` by PR2's answer), `msm.storage` in persistent data containers (PR8), boss bars by key (PR15), the per-tick tasks, the cost timer logged at disable (D13); a script that names a member outside the profile: one `[msm_paper]` error line naming it and the book, that book not run; `content/`: index format 2 (`scripts`, `runs.event`), format 1 still read; both copies of `index-sample.json` grown with one event command and one script; `RulesProfileContractTest` reading `packages/plugins/rules/api/rules-script-profile.json` by its path; MockBukkit tests for each event's mapping and each member that MockBukkit can carry (the rest listed in the report for B1106).
- **Live view:** none (server side; seen through B1104's card and B1106's runs).
- **Exit criteria:** section 3's; `./gradlew build` with `checkPaperApiOnly` green; the contract test green for every profile member; the runtime jar's size reported (no Rhino inside) and Rhino's jar named; `engine-paper/CLAUDE.md`'s "Don't add Rhino" line reported for the orchestrator.
- **Out of scope:** commands' events and the signal wiring (B1101); the exporter (B1102).
- **Not beside:** two other Gradle briefs.

### B1101 The Paper runtime: commands' events, signals into scripts, reload (wave P2; worker, high; Gradle)

- **Purpose:** wire the host into the runtime: a project command's event (D5), the signal command's word into the script `command` event, the load report, reload.
- **Read first:** section 3; ADR 0144 D3, D5; the spike's PR4, PR9, PR11, PR13, PR14; `commands/CommandRunner.java`, `CommandRegistrar.java`, `MsmPaperBootstrap.java`, `MsmPaperPlugin.java`; the Fabric runtime's `CommandEvents.java` and its event action runner for behaviour.
- **Owner files:** the B1101 row of section 4.
- **Work:** `actions/`: the actions of D5's list (from B1097's catalogue list), self and `other` as on Fabric, `run_script` into the host by handler id; `commands/`: a command with `runs.event` registered and run; the signal command's run fires the host's `command` event with the word as on Fabric (the order fixed by PR4); the load report's `<n> rule scripts`; the host started after the pack is on and again at `/minecraft:reload` without doubling listeners (PR13); `playerGone` and `mobDead` checks after waits (PR14); MockBukkit tests for each action and for reload.
- **Live view:** none (server side).
- **Exit criteria:** section 3's; `./gradlew build` green; one manual run of the spike's plugin replaced by a jar made from the index sample shows the load report and one signal acting (reported).
- **Out of scope:** the exporter; the parity suite (B1106).

### B1102 The exporter: rule scripts, Rhino, the sidecar, the new codes (wave P1; worker, high)

- **Purpose:** `@msm/exporters/paper-plugin` carries rule scripts and Rhino when needed, refuses a rule that cannot run by name and counts the rest (ADR 0144 D5 to D8).
- **Read first:** section 3; ADR 0144 D5 to D8; `packages/exporters/src/paper-plugin/` (all), `fabric-content-jar/` (how it transpiles scripts), `problem-codes.ts`.
- **Owner files:** the B1102 row of section 4.
- **Work:** `createPaperPluginExporter` gains `transpileScript` and `loadRhinoJar` inputs; `checkPaperPlugin` reads every `msm/<ns>/paper/rules/*.json` sidecar: a rule with `paper: false` gives `export.paper.rule-needs-mod` (error, its sentence and `needs`), the others the info `export.paper.rules-run` with the counts; `PaperCheck` gains `rules: { key, sentence, route, paper, needs? }[]` in book and rule order (for B1104's card) and `scripts: string[]`; rule scripts are carried transpiled (`.js`, `export.transpiler-missing` without a transpiler); a command with an event is carried (index `runs.event`) when every action is in D5's list, else refused by name as today; Rhino's entries and `META-INF/licenses/rhino-LICENSE.txt` added only when there is a script (`export.paper.rhino-missing` without `loadRhinoJar`); hand-written scripts stay refused; `export.paper.rules-not-run` removed from `ExportProblemCodes` (report every place in the repository that still names it, for B1104 and B1107); index format 2 written (after B1100's merge, `paper-plugin.test.ts`' tie to the shared fixture green); determinism kept (entries sorted, Rhino's entries in path order among them).
- **Live view:** the card (B1104) reads `PaperCheck.rules`.
- **Exit criteria:** section 3's; tests for each code, a jar with and without Rhino (the sizes reported), the sample's jar from `paper-plugin.samples.test.ts` unchanged where it has no rules.
- **Out of scope:** the app; the fixture (B1105).

### B1103 The app's staging and session (wave P2; worker, medium)

- **Purpose:** the app stages Rhino beside the Paper runtime and gives the exporter `transpileScript` and `loadRhinoJar`.
- **Read first:** section 3; ADR 0144 D7; ADR 0134 F2, F20; `app/scripts/stage-runtime.mjs`, `app/src/main/platform/runtime-jar.ts`, the Paper export in `session/project-session.ts`.
- **Owner files:** the B1103 row of section 4.
- **Work:** stage `engine-paper/build/libs/rhino-<version>.jar` as `runtime/rhino-<version>.jar` (never a name beginning `msm_runtime` or `msm_paper`; the staging test lists it); the main process answers its load as it does the Paper runtime's (no new IPC channel if the existing one takes a name; else one channel, with its preload line and test); the session passes `transpileScript` (the existing script transpiler) and `loadRhinoJar` to the exporter; ADR 0134's follow-up "`stage-runtime.mjs` importing the name helpers from `runtime-jar.ts`" done on the way if it touches the same lines.
- **Live view:** none new (the export works where it did).
- **Exit criteria:** section 3's, with the size check; `pnpm --filter @msm/app dist:dir` lists the staged jar under `resources/runtime/`.
- **Out of scope:** the card and the words (B1104).

### B1104 The live views and the words (wave P2; worker, medium)

- **Purpose:** ADR 0144 D9 and D10 in the app: the card's **Your rules**, the pill, **What this becomes**' two lines, the narrowed `rules.needs-jar`, the new codes' words.
- **Read first:** section 3; ADR 0144 D6, D9, D10; ADR 0143's UI rules (HANDOFF Next item 0: sizes from the scale, colours from the tokens, `Button.tsx`, `DialogContent`'s `size`); the files of its row.
- **Owner files:** the B1104 row of section 4.
- **Work:** the card lists each enabled rule by its sentence with "Runs on your server", "Plays from the data pack, even without the plugin" or the reason, and the counts, under the existing sections' style (no new dialog width); the pill's first reason may be a rule; **What this becomes** gains "On a Paper server: …" and "In a data pack or a Map: …" under **More options** from `ruleRoutes`; `rules.needs-jar` says how many rules need the mod and how many play from the data pack; words for `export.paper.rule-needs-mod`, `export.paper.rules-run`, `export.paper.rhino-missing`, and the old `export.paper.rules-not-run` removed; "Copy as my own script" says under More options that the copy needs MSM's mod on Fabric (D4).
- **Live view:** this brief is the live view; the card re-checks 300 ms after an edit as today, **What this becomes** follows the rule.
- **Exit criteria:** section 3's, first paint at most +500 bytes; unit tests for the model's rules lines and the note's counts; a screenshot of the card with rules (`ui-shots` or the brief's own) in the report.
- **Out of scope:** e2e (B1107).

### B1105 The fixture and Fabric parity (wave P2; worker, high; Gradle)

- **Purpose:** `fixtures/sample-rules-paper` and its scenarios, measured on Fabric (ADR 0144 D11).
- **Read first:** section 3; ADR 0144 D6, D11; `fixtures/sample-rules/README.md` and `sample-rules.golden.test.ts` (how a fixture is built in code), `fixtures/sample-game-modes/`, `SampleGameModesParityTest.java` and `SampleRulesScriptParityTest.java` (how scripts are checked), `tools/run-paper-server/checks/sample-game-modes.ts` (the scenario style B1106 will read).
- **Owner files:** the B1105 row of section 4.
- **Work:** the project (namespace `msm_sample_rules_paper`, D11's contents) built in code by `sample-rules-paper.golden.test.ts`, which also checks it exports for Paper with nothing above info and for Fabric with zero problems, and pins both jars; `scenarios.json` (format 1, documented in the README: `setup` commands, `actions` of stand-ins or console, `wait` in ticks, `expect` reads by command: scores, tags, items, blocks, chat lines; each scenario marked with its columns `fabric`, `paper`, `datapack`); `SampleRulesPaperParityTest` reading it over the content jar on both targets and over the vanilla data pack for the `datapack` scenarios on 26.3; its CI step.
- **Live view:** none (a fixture).
- **Exit criteria:** section 3's; every scenario green on Fabric in its columns or named in the README with its cause; `./gradlew -p parity build` and the task on both targets; `node tools/check-project/index.ts fixtures/sample-rules-paper` clean.
- **Out of scope:** the Paper run (B1106).
- **Not beside:** two other Gradle briefs.

### B1106 Parity on Paper and the workflow (wave P3; worker, high; Gradle and Paper)

- **Purpose:** the same scenarios on Paper 26.3 build 273, with the plugin and as a plain data pack; `fixtures/sample-game-modes` with its rules acting.
- **Read first:** section 3; ADR 0144 D11, D13; `tools/run-paper-server/README.md`, `checks/round.ts`, `checks/sample-game-modes.ts`; `fixtures/sample-rules-paper/README.md`.
- **Owner files:** the B1106 row of section 4.
- **Work:** `checks/sample-rules-paper.ts` reading `scenarios.json`, run with `--plugin` (the jar B1105's test writes) and with `--datapack` for the `datapack` scenarios; the cost line (D13) read from the host's log; `sample-game-modes` re-run (64 of 64, now with the arena rules acting: the checks that read their effect added); the workflow runs the suite in the `engine-paper` job.
- **Live view:** none.
- **Exit criteria:** section 3's; every scenario green in its columns or named in the README with its measured cause (the counts per column in the report and the README); the cost at most 1 ms a tick on average; two runs green in a row; the CI minutes estimate for the job.
- **Out of scope:** product code (a failure that needs one is reported with its cause, for a follow-up brief).
- **Not beside:** two other Gradle briefs.

### B1107 e2e, guide, search, AI helper lines, changelog (wave P3; worker for e2e and the prompt, light for the guide; medium)

- **Purpose:** the user-facing close of the batch.
- **Read first:** section 3; ADR 0144 (limits RP1 to RP8); the reports' "Notes for the plan" (section 7); `app/e2e/paper-path.spec.ts`, `rules-path.spec.ts`; `docs/guide/paper.md`, `rules.md`; `packages/ai/src/prompt/rules.ts` (the sentence "rules need the Fabric mod jar, and vanilla packs carry none") and `game-studio.ts` (the three Paper codes).
- **Owner files:** the B1107 row of section 4.
- **Work:** e2e `rules-paper-path` (the 81st spec file): a game with a rule book from a Rules template, the card's **Your rules** lines, a rule on a project block refused by its sentence, the export written and read (the script `.js`, Rhino's licence, no sidecar in the jar's pack), **What this becomes**' Paper line; three green runs in a row. Guide: `paper.md` (a Rules section; L7 replaced by RP1, RP2 and RP7; the table "What works where"), `rules.md` ("Where rules run": Fabric, Paper, a data pack or a Map), `game-studio.md` and `maps.md` one line each. Golden queries for "rules on paper", "paper rules", "server rules", "rules without mods". AI prompt: the Rules sentence and the Paper codes rewritten to the new truth (function route, Paper, the two codes), trimmed so the total does not rise; the truth tests updated. CHANGELOG `[Unreleased]` lines.
- **Live view:** none new.
- **Exit criteria:** section 3's; the prompt's total at or under 110,295 characters; the golden queries' first-hit rate not lower than before.
- **Out of scope:** product code.

### B1108 Close (wave P4; main session)

- ADR 0144 accepted with findings (each decision's outcome, the spike's answers as found, the limits as found, the parity counts per column, budgets, findings), this plan folded into it and deleted; ADR 0134's L7 and D4 and ADR 0115 D5 marked as amended; DESIGN section 21 ("What goes where", the runtime) and section 11 or 12 where Rules' routes are described; ROADMAP ticks and a Milestone Log row; HANDOFF state, "Waiting on the user" (the in-game checks from `fixtures/sample-rules-paper/README.md` on a Paper server and with MSM's mod, the five defaults, section 2's questions); `engine-paper/CLAUDE.md` (Rhino, `scripts/`, `actions/`), `packages/plugins/CLAUDE.md` (the routes), root `CLAUDE.md` (plugin API 1.43.0, the batch line, e2e count, budgets). The release on the standing word.

## 6. Reserves

- **B1109** Hand-written scripts on Paper: a Paper typings file generated from a profile grown to what game scripts use, the Script Studio's check against it when the project exports for Paper, and the refusal narrowed (ADR 0144 D4; on the user's word, question 1).
- **B1110** More triggers on the function route: `player_joined`, `player_died`, `player_respawned` and `player_every` through advancements (`minecraft:tick` and criteria) and scores (`deathCount`), so more rules play from the data pack alone (question 2).
- **B1111** Free.

## 7. Notes from implementation

(Empty. The main session appends each executor's "Notes for the plan" here.)
