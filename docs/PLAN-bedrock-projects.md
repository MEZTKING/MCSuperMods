# Bedrock projects: plan and briefs

Orchestrator, 2026-12-16, at commit `426d7f97` (the 1.5.40 release commit; no plan open). The user's word of 2026-12-15, "do all of them", answered a list of five things to make next; this plan carries the third: Bedrock add-ons as a project type. Design: [ADR 0160](adr/0160-bedrock-projects.md) (Proposed; the choices this plan settles are marked "as planned" there): a project says which edition it is for (`settings['msm.edition']`), Bedrock stays an export over the Java target's pairing (ADR 0155 D2 stands), the editor shows what Bedrock takes while the mod is built, Bedrock's own things a project can hold, Bedrock packs brought into a Bedrock project, and **Test in Bedrock** on Windows.

ADRs 0161 and 0162 (the plugin and template catalogue, working together) follow this plan in order, each with its own plan. If one of them opens while this plan runs, the orchestrator records the handovers of shared files in both plans' section 7.

Brief ids: **B1425** (this plan) to **B1444**; reserves **B1445 to B1449**. B1420 to B1424 are ADR 0159's reserves, B1386 to B1392 and B1397 ADR 0158's, B1320 to B1330 ADR 0155's; all stay on the user's word.

## 1. Goal, and what was checked

**Goal.** A user starts a mod **for Bedrock** (or for **Both**), sees in New project, the Add dialog, the Creator, every Studio, Things to fix, the element list and the status bar what Bedrock takes, changes and leaves out while building, adds Bedrock's own components and files where Java has nothing to say, brings a Bedrock pack into a Bedrock project, and tests the add-on in their own Bedrock on Windows through development packs. A Java project (no edition set) looks, behaves and exports exactly as today (ADR 0160 D11).

What this batch brings:

| Source | What | Carried by |
|---|---|---|
| ADR 0160 BPQ1 to BPQ10, and BPQ11 to BPQ13 added by this plan | The spike: left-out parts' places, planning cost, Bedrock's components, behaviour-pack files, the round trip, Bedrock's folders and link on Windows, the library's counts, where the kinds go, a world's pack lists; Bedrock tooling a Linux container can run; what "a Bedrock project" is in the model; sizes | B1426, folded by B1428 |
| ADR 0160 D1, D2 (the question) | `settings['msm.edition']` in `@msm/core`; **Which Minecraft is it for?** in New project; the edition in Pack settings with what Bedrock will leave out before it applies | B1427 |
| ADR 0160 D6, D4 (facts) | Plugin API 1.56.0 (`BedrockLeftOut.at?` and `section?`, `ElementKind.bedrockSupport?`, `ProjectEdition`, `TemplateContext.edition?`, `ValidationInput.edition?`, `BedrockRef`'s `at`, the facts' component shapes and behaviour-pack file types); both targets' `bedrock-addon-facts/` | B1429 |
| ADR 0160 D5 (files) | `@msm/interop` `bedrock/`: the development pack folders beside the worlds folders, writing the two packs as folders, a closed world's pack lists with a backup | B1430 |
| ADR 0160 D6, D3 (`at`) | `at`, `section` and `bedrockSupport` in every built-in kind with a Bedrock lowering, and in the exporter's own left-out parts | B1431 |
| ADR 0160 D3, D7 | The whole project's plan in main, debounced and cached per element, for the editor | B1432 |
| ADR 0160 D4 | `msm:bedrock_extras` and `msm:bedrock_file` in `@msm/plugin-bedrock`, merged and written by the assembler | B1433 |
| ADR 0160 D5 | **Test in Bedrock**, Reload's words, **Put it in a Bedrock world…**, Settings > **Bedrock**; Export on Mac and Linux | B1434 |
| ADR 0160 D2, D3 | **Works on Bedrock** marks from the library's floor; the Add dialog's marks; the Creator's **Java only**; New project's order | B1435 |
| ADR 0160 D3 | Field notes and section heads in every Studio; Things to fix's `bedrock.left-out`; identifier errors with **Fix it**; names as you type | B1436 |
| ADR 0160 D3, D5 | The status bar's count; the element list's badge; **On Bedrock** first; Try it's line | B1437 |
| ADR 0160 D4, D8 | **More options > Bedrock only** in the block, item and mob Studios; the Bedrock file Studio; their live views | B1438 |
| ADR 0160 D4 | A Bedrock pack into a Bedrock project: behaviour-pack files as Bedrock files of your own; MSM's own add-on back as its elements | B1439 |
| ADR 0160 D2 | Three to five new starters made for Bedrock; the floor raised | B1440 |
| ADR 0160 BPQ10, this plan's BPQ11 | A Bedrock Dedicated Server check of the sample add-on on Linux, only if the spike finds it may run and the user agrees to its terms | B1441, kept or moved to reserve B1445 by the fold |
| ADR 0160 D10 | e2e `bedrock-project-path` whole, three runs green | B1442 |
| ADR 0160 D9 | The guide pages `bedrock-projects.md` and `bedrock-projects-check.md`, lines in two pages, search words and golden queries, the changelog, the AI helper's line | B1443 |

**Not in scope** (each needs the user's word or another ADR): Bedrock's Script API (ADR 0155's reserve B1323, its own spike and ADR); particles (B1325), world generation (B1326) and block types that need code (B1324) on Bedrock beyond a Bedrock file of your own; a Bedrock Try it (ADR 0160 D5); driving the Bedrock game; a Bedrock target (ADR 0155 D2); Bedrock projects on the older target `mc-1.21.11`, which has no Bedrock add-on facts (ADR 0158 D9; reserve B1449).

What was checked at `426d7f97` on 2026-12-16 (read in the repository and one build; no network):

- **C1 The plugin API.** Version **1.55.0** (`packages/plugin-api/package.json`), taken by ADR 0159's B1403, so this plan's minor is **1.56.0**. `packages/plugin-api/src/bedrock.ts`: `BedrockLeftOut` (line 316) has `element`, `part?`, `reason` and `words`, and no place in the element's data; `BedrockLeftOutReason` (line 284) is a closed list; `BedrockLowering` (line 334), `BedrockLowerContext` (line 348); `BedrockAddonFacts` (about line 893) carries manifest, format versions, identifiers, paths, blocks, items, entities, spawn rules, recipes, loot, languages, sounds, textures, commands, structures, names, `notInPairedVersion` and `reading?`, and no component value shapes and no list of behaviour-pack file types MSM has no element for. `packages/plugin-api/src/contributions.ts`: `ElementKind.lowerBedrock?` (line 149), `bedrockLeftOut?` (line 162), `ValidationInput` (line 419) without the project's settings. `packages/plugin-api/src/library.ts`: `TemplateContext` (line 21) without them either.
- **C2 The Bedrock lowerings.** 16 kinds in six plugins have `lowerBedrock`, each a one-line `import()` through the plugin's `src/bedrock-hook.ts` into `src/bedrock/`: `blocks-items` (block, item; 5 files), `datapack` (recipe, loot table, function, and tag where the facts allow; 5), `entities` (entity; 6), `models-anim` (geo model, animation; 5), `resourcepack` (lang, sounds, block definition, model, item definition; 4), `structures` (structure template, building; 3). The plugins' `bedrock/` files name a left-out part at 41 places; the exporter's `packages/exporters/src/bedrock-addon/` (`assemble.ts`, `resolve.ts`, `identifiers.ts`, `lists.ts`, `manifest.ts`, `record.ts`, `report.ts`, `parts/`) adds its own (references with no answer, identifier clashes), about 46 lines naming `leftOut` or a reason. None gives a place in the element's data (BPQ1).
- **C3 The export path.** Main runs `plan` and `build` (`assemble.ts`) in `app/src/main/bedrock-export/` (`plan.ts`, `build.ts`, `preview.ts`, `jobs.ts`; lazily through `app/src/main/platform/bedrock-export-lazy.ts`), over the channels `msm:v1:bedrockExport:{facts,plan,build,previewElement,openInMinecraft,showInFolder}` (`app/src/shared/ipc-channels.ts` lines 256 to 261; contract `app/src/shared/bedrock-export-contract.ts`). The renderer gathers lowerings in `app/src/renderer/src/components/bedrock-export/gather.ts`; the **On Bedrock** tab (`OnBedrockTab.tsx`, `on-bedrock-model.ts`, `parts/`) is loaded lazily by `app/src/renderer/src/preview/PreviewPanel.tsx` (line 54) for a kind with `lowerBedrock` when the window has the channels. Plain words for the codes and reasons: `app/src/renderer/src/session/plain-problems-bedrock.ts` (a lazy chunk). ADR 0155's timings: a made-up 300-element project planned in 19 ms and built in 107 ms in main, the tables' loading not counted; the tab 10 to 46 ms warm after the ask.
- **C4 The library floor.** `tools/check-bedrock-addon/floor.json` pins **73** entries with nothing left out and **5** whole on `mc-26.3` and on `mc-26.4`; `floor.test.ts` lives with the tool, because `@msm/plugin-library` may depend only on the plugin API, the schemas and the targets (`tools/check-deps/layers.json`). So **Works on Bedrock** must be a data file the tool writes and its test checks, never an import of the exporter by the library. The library: 99 starters (72 Creator flows), 319 examples, 334 templates.
- **C5 The setting's pattern.** `packages/core/src/project/loaders-setting.ts` (`LOADERS_SETTING = 'msm.loaders'`, in a module of its own so New project carries no reader) and `loaders.ts` (101 lines, the reader); `packages/core/src/problems/codes.ts` names the unknown-loader problem; New project's loader question is `app/src/renderer/src/components/wizard/LoaderChoice.tsx` and `loader-choice.ts` (ADR 0159 B1407).
- **C6 First paint and lazy.** `app/src/renderer/src/App.tsx` imports `ElementSidebar`, `NewElementDialog` (the Add dialog), `StatusBar` and `ThingsToFix` statically (first paint) and `NewProjectDialog` (line 364) and `SettingsDialog` (line 379) lazily. Settings pages are listed in `components/settings-catalogue.ts` (no Bedrock page); the Studio shell is `components/EditorArea.tsx`, sections fold under `components/ui/MoreOptions.tsx`, the schema form is `forms/` (`SchemaForm.tsx`, `context.ts`, `pointer.ts`, `field-words.ts`); the Creator is `components/creator/`; the toolbar's Play is `components/Toolbar.tsx`.
- **C7 Bedrock on the computer.** `packages/interop/src/bedrock/locations.ts` keeps Bedrock's world folders on Windows (`Minecraft Bedrock`, `Minecraft Bedrock Preview`, `Users`, `games/com.mojang/minecraftWorlds`, the old Store app's folder) as **facts of a computer, not of a version** (ADR 0146 A7, after ADR 0019), every path "(verify at implementation)" until the user's check. So the development pack folders of ADR 0160 D5 belong there, not in the targets' facts (D-c below). `@msm/interop` `bedrock/` also reads `level.dat` and LevelDB worlds (ADR 0146) and `bedrock/packs/` reads Bedrock packs (ADR 0151 R4: `addon.ts`, `layout.ts`, `manifest.ts`, `lang.ts`, `sound-definitions.ts`, `texture-lists.ts`, `tga.ts`).
- **C8 Bring in and the AI helper.** Bedrock packs come in through `app/src/main/bring-in/bedrock.ts` and the window's `app/src/renderer/src/bring-in/bedrock/` (`bring-in-plan.ts`, `names.ts`, `places.ts`, `report.ts`); a behaviour pack's contents are listed, not brought in (R-h). The AI helper's `bedrock_check` is in `packages/ai/src/tools/read.ts`, its line in `packages/ai/src/prompt/app-map.ts` (line 280).
- **R Room**, measured at `426d7f97` from an empty `app/out` (`pnpm --filter @msm/app build`, `tools/check-size`'s `measure`): first paint **5,709,060** bytes (stop line 5,767,168: **58,108**); renderer **23,693,666** (stop line 23,907,532: **213,866**); `app.asar` 35,678,136 at ADR 0159's close (not packaged again here; stop line 36,700,160: **1,022,024**, for ADRs 0160 to 0162 together); the AI prompt 108,768 of 110,400 characters (**1,632**); e2e 99 spec files.
- **H How the last five plans spent their shares** (their closes): first paint +4,420 against +2,200 (ADR 0155), +4,979 against +1,500 (ADR 0153), +4,059 against +1,000 (ADR 0152), +7,573 against +2,000 (ADR 0151's reserves), +4,794 against +1,500 (ADR 0159); renderer +115 KB against +95 KB (ADR 0155), +82 KB against +40 KB (ADR 0153), +54 KB against +40 KB (ADR 0159); `app.asar` +275 KB against +185 KB (ADR 0155, with the renderer's chunks), +107,509 against +40 KB (ADR 0159). Every first-paint file a brief touched cost 300 to 2,500 bytes; every share of 0 on a brief that touched one was overrun. This plan's shares (section 3) are set from these numbers, not from ADR 0160 D10's first guess, which is amended "as planned".

## 2. Exit criteria, decisions and questions

**The plan's exit criteria** (the close B1444 checks each against the briefs' reports):

- **E1** `settings['msm.edition']` read by `@msm/core` (`"java"` when absent); **Which Minecraft is it for?** in New project and Pack settings; a Java project's saved files, exports (the exporters' goldens, the `examples/` mirror, the Bedrock sample's goldens) and screens unchanged (D11).
- **E2** Plugin API 1.56.0 with every new member `@experimental`; both targets' `bedrock-addon-facts/shared.ts` still the same bytes (the existing test) with the component shapes and behaviour-pack file types, each value's source and date in `CHANGES.md`; `node tools/check-deps/index.ts` green.
- **E3** Every left-out part a built-in kind names carries `at` (a JSON pointer that resolves in the element's data) or is on a named list whose length a test pins (the goal is zero), over every library entry on both targets; every built-in kind declares `bedrockSupport`.
- **E4** The whole project's plan in main: the sample add-on and a made-up 300-element project within **1 s** from an edit to the status bar's count, a field note within **300 ms** of an edit (BPQ2's numbers in the report); nothing of the Bedrock tables in the renderer.
- **E5** `msm:bedrock_extras` and `msm:bedrock_file` lower to nothing on Java and to their merged or written files on Bedrock (goldens over a fixture), with live views (D8) and rows in `docs/LIVE-VIEW-AUDIT.md` at the close.
- **E6** In the editor of a Bedrock project: the Add dialog's three marks, the Creator's **Java only**, **Works on Bedrock** starters first, field notes and section heads, `bedrock.left-out` warnings with **Show me**, identifier errors with **Fix it**, names as you type, the status bar's count, the element list's badge, **On Bedrock** first, Try it's line; none of them in a Java project (a test per surface).
- **E7** **Test in Bedrock** writes both packs as folders into a chosen development folder and **Put it in a Bedrock world…** writes a closed world's two pack lists after a backup (tests on made-up folders); the door is **Export for Bedrock…** on Mac and Linux.
- **E8** A Bedrock pack brought into a Bedrock project keeps every behaviour-pack file byte for byte as a Bedrock file of your own; MSM's own sample add-on comes back with its elements and exports again byte for byte (BPQ5's answer, a test); a Java project keeps R-h.
- **E9** **Works on Bedrock** marks equal the floor's measured set on both targets (a test); three to five new Bedrock starters, each with nothing left out; `floor.json` raised by them.
- **E10** e2e `bedrock-project-path` green three runs in a row (100 spec files).
- **E11** Budgets (section 3) within their shares; no stop line crossed.
- **E12** The guide pages and lines, at least eight golden queries found first and the suite's first rates not lower; the changelog; the AI helper's line within +300 characters.
- **E13** The spike's BPQ11 answered: a Bedrock server check run (B1441) or moved to reserve B1445 with its reason.

**Decisions** (ADR 0160 D1 to D11; none blocks wave P0):

- **D-a** The spike runs first; the edition setting and New project's question (B1427) run beside it, since ADR 0160 D1 and D2 fix them. The fold (B1428) amends ADR 0160 ("Amendment after the spike (B1426)") and rewrites the briefs the answers move before wave P1.
- **D-b A Bedrock project is a setting over a Java target, not a target and not a kind** (ADR 0160 D1 as planned). `settings['msm.edition']` is one string, `"java" | "bedrock" | "both"`, read by `projectEdition(settings)` in new `packages/core/src/project/edition.ts`, with the key in `edition-setting.ts` (the pattern of C5); an unknown value is read as `"java"` with the warning `project.edition-unknown`. A Bedrock or Both project starts on the default target among those with Bedrock add-on facts (`Target.loadBedrockAddonFacts`, chosen by presence, never by id; `mc-26.4` today) and its version picker says the paired Bedrock version first ("For Bedrock 1.26.60, made with Minecraft Java 26.4"), the Java version under **More options**; a move to a target without Bedrock facts (`mc-1.21.11`) is refused in words. `msm.loaders` is untouched by the edition: a Both project's Java side keeps its loaders. The spike's BPQ12 lists every part of the editor that reads the target and confirms or moves this.
- **D-c Bedrock's folders on the computer are interop's, not the targets'.** The development pack folders join the worlds folders in `@msm/interop` `bedrock/locations.ts` (ADR 0146 A7's rule: facts of a computer, not of a version), with a folder the user picks in Settings > **Bedrock** winning (ADR 0160 D5 as planned). Version facts (component names and shapes, behaviour-pack file types) stay in the targets' `bedrock-addon-facts/`.
- **D-d One new plugin, `@msm/plugin-bedrock`** (`packages/plugins/bedrock/`), holds both new kinds (ADR 0160 D6 as planned, unless BPQ9's sizes say otherwise): its chunk is lazy and Java lowers both to nothing, and it keeps B1433 off the files B1431 changes in `blocks-items` and `resourcepack`. A Bedrock file of your own is `{ pack, path, text }` (text, so a brought-in file goes back byte for byte); a binary behaviour-pack file, if BPQ4 finds any, is kept as `kept/bedrock/<pack>/<path>` by ADR 0151's kept route.
- **D-e The editor's plan is the export's plan.** The renderer keeps each element's Bedrock lowering in a cache keyed by the element's content; main keeps the last plan and re-plans only the elements whose lowering changed when BPQ2 says a whole plan misses 1 s; at most one plan a second while typing, one at once after a save (ADR 0160 D7). New channels join the `bedrockExport` family (`projectPlan`); the export dialog's `plan` is unchanged.
- **D-f Works on Bedrock means nothing left out** (the floor's `nothingLeftOut`, 73 today), not "whole" (5): an entry that goes with changes is marked **Goes with changes**. The marks are written by `node tools/check-bedrock-addon/index.ts --library --write-marks` into `packages/plugins/library/src/bedrock-marks.json` (entry ids by target id) and checked by `floor.test.ts`.
- **D-g No runtime change and no Gradle brief.** Bedrock projects change the app, the plugins, the exporter, interop, core and the targets' facts only; `engine-mod`, `engine-paper` and the parity fixtures are untouched, and their counts are not run by any brief. The only server brief is B1441, and only if the fold keeps it.
- **D-h No Bedrock software or Mojang file in the repository** (ADR 0155 D5 and A11): the spike reads Microsoft's MIT and CC BY packages and public pages; Bedrock Dedicated Server, if the user agrees to its terms (BPQ11), lives in the scratchpad only and is never committed, bundled, cached by CI or run by a test.

**Questions for the user** (ADR 0160's vetoable defaults and D-b, D-f; built on "yes"; asked with the checks at the close):

1. Edition is a project setting over the Java version's pairing; Bedrock does not become a version of its own. Right?
2. Java-only things stay addable in a Bedrock project, folded under **Java only**. Right?
3. In a Bedrock project a name Bedrock refuses is an error, a thing Bedrock leaves out a warning. Right?
4. A Bedrock project brings a behaviour pack's files in as Bedrock files of your own, byte for byte. Right?
5. **Test in Bedrock** writes development packs and a world's pack lists; MSM never drives the Bedrock game. Right?
6. Try it stays Java's preview with a line saying so; no Bedrock Try it. Right?
7. Bedrock's Script API waits for its own ADR. Right?
8. A Bedrock mod starts on the newest Minecraft Java version that has Bedrock facts and shows Bedrock's version first. Right?
9. **Works on Bedrock** means nothing left out; things that go with changes are marked so. Right?

## 3. Rules for every brief below

These add to `docs/HANDOFF.md` "Rules" and "Rules for every brief", which all apply (worktrees in the scratchpad, commits as the user with no credit or trailer lines and ` [skip ci]`, never `git config`, never `git stash`, never push, owner files complete, no loosened tests, `df -h` before building).

- **Read first:** root `CLAUDE.md`; this plan's sections 1 to 4 and your brief; [ADR 0160](adr/0160-bedrock-projects.md) in full (with its amendment after B1428); [ADR 0155](adr/0155-export-to-bedrock.md) D2, D4, D8, D10, D12, A1 to A14 and "Close (B1319)"; [ADR 0151](adr/0151-bring-in-a-pack-or-mod.md) R4 for any Bring in brief; the scoped `CLAUDE.md` of the area (`app/CLAUDE.md`, `packages/plugin-api/CLAUDE.md`, `packages/plugins/CLAUDE.md`, `packages/exporters/CLAUDE.md`, `packages/targets/CLAUDE.md`, `packages/interop/CLAUDE.md`, `packages/core/CLAUDE.md`); the last DEVLOG entry; section 7.
- **Who runs what:** every brief runs on the implementation workers' model chosen by the main session (no model is named in the repository's files), at the effort its heading names; a stuck brief is rerun at high effort.
- **Files only the orchestrator edits:** root `CLAUDE.md`, `docs/HANDOFF.md`, `docs/ROADMAP.md`, `docs/DESIGN.md`, the audits (`docs/COVERAGE-AUDIT.md`, `LIVE-VIEW-AUDIT.md`, `ONE-MODE-AUDIT.md`), `docs/adr/`, the scoped `CLAUDE.md` files and this plan. Lines for them go in the report's "Notes for the plan".
- **Version facts** live only in `packages/targets` (`node tools/check-deps/index.ts`, which already fails a Bedrock version literal elsewhere). A Bedrock version, format version, component name or value shape is written with its source and date in the target's `CHANGES.md` or as "(verify at implementation)"; no brief writes a Bedrock version from memory. Invented test versions: Bedrock `1.90.0`, Java `99.0`. Computer facts (Bedrock's folders on Windows) stay in `@msm/interop` `bedrock/locations.ts` (D-c).
- **Nothing of Mojang's:** no Bedrock or Java file (picture, sound, model, JSON body, sentence) and no Bedrock software in the repository, a test or a fixture; names only, from MSM's measurement, Microsoft's MIT `@minecraft/vanilla-data` and `@minecraft/bedrock-schemas` and its CC BY documentation (ADR 0155 D5 and A3). Behaviour packs used for counts or tests are MSM's own or public MIT or CC samples read in the scratchpad.
- **A Java project is untouched:** every brief that touches the editor, the exporter, core or the plugins shows a Java project's screens and files unchanged: the exporters' goldens, the `examples/` mirror, `fixtures/sample-bedrock-addon`'s goldens and `tools/check-bedrock-addon`'s floor unchanged (a moved golden only with the report naming why); a test per surface that a Java project shows nothing new.
- **Edition, not target:** code asks `projectEdition(project.settings)` and a target's facts by presence; never a target id, never `project.targets` to mean Bedrock.
- **Live view (ADR 0119 D1):** the two new kinds have their live views in the brief that adds their Studio (B1438); every new surface follows an edit by itself.
- **Findable (ADR 0124 D15):** every new sentence a user sees goes into the report for B1443's search words; B1427 and B1434 add one golden query each for their doors; B1439 writes its query in its report for B1443.
- **Plain words:** British English; the plan's words are **Which Minecraft is it for?**, **Java**, **Bedrock**, **Both**, **Works on Bedrock**, **Goes to Bedrock**, **Goes with changes**, **Java only**, **Bedrock only**, "Bedrock leaves this out", **Test in Bedrock**, **Put it in a Bedrock world…**, "Leave the world and open it again in Bedrock", and "Try it shows Java's behaviour; Bedrock can look and act a little differently"; every new user-facing sentence listed in the report.
- **Plugin API:** only B1429 edits `packages/plugin-api/src/` (1.56.0, every new member `@experimental`, its changelog and API report). A later brief that needs a member stops and reports.
- **Budgets** (stop lines: first paint 5,767,168; renderer 23,907,532; `app.asar` 36,700,160; the AI prompt 110,400). Each brief that touches the app measures before and after on its own base from an empty `app/out` (`pnpm --filter @msm/app build`, then `node tools/check-size/index.ts`; `dist:dir` for `app.asar` where its share is above 0) and stops before crossing a stop line or its share. The shares sum to the plan's totals and are set from section 1 H; everything not in a share is lazy (ADR 0126 D4):
  - **First paint:** at most **+5,000 bytes** for the plan (ADR 0160 D10's +2,000 amended as planned): B1427 600 (the edition read in `App.tsx`; the question itself is in the lazy New project), B1434 1,000 (the toolbar's Play in a Bedrock project), B1435 500 (the Add dialog's hook; the marks are lazy), B1436 1,300 (Things to fix and the Studio shell's hook; the notes are lazy), B1437 1,300 (the plan's store started in `App.tsx`, the status bar's line and the list's badge), B1439 100, B1443 200; every other brief 0 (B1432's store is lazy until B1437 starts it). Room after the plan: 53,108 bytes.
  - **Renderer (lazy only):** at most **+110 KB**: B1427 6 KB, B1432 8 KB, B1433 14 KB (the plugin's chunks), B1434 12 KB, B1435 10 KB, B1436 16 KB, B1437 6 KB, B1438 14 KB, B1439 8 KB, B1440 12 KB (the starters' library data), B1443 4 KB. Room after the plan: 101,226 bytes for ADRs 0161 and 0162 (section 7).
  - **`app.asar`:** at most **+180 KB**, which holds the renderer's +110 KB and main's **+70 KB**: B1429 40 KB (the facts' new members, twice, one copy a target), B1430 6 KB, B1432 6 KB, B1433 6 KB (the assembler's merge and own files), B1434 6 KB, B1439 6 KB. Room after the plan: 837,704 bytes for ADRs 0161 and 0162.
  - **The AI prompt:** B1443 at most +300 characters, by rewording where it can; every other brief 0.
  - **Time:** the status bar's count within 1 s of an edit and a field note within 300 ms on a made-up 300-element project (E4); the export's own timings (ADR 0155 D17) not slower.
- **Gradle and servers:** at most two Gradle or server briefs at once (HANDOFF). This plan has none but **B1426** (a server only if BPQ11 allows it) and **B1441** (only if the fold keeps it), D-g.
- **Tests:** one case an `it`; no golden rewritten without the report naming why it moved; no limit raised and no wait lengthened to make a test pass. A test of a Bedrock fact runs on the targets that have it (`targetsWith`, ADR 0158's rule), never by a target id, with a test of what a target without it does. Windows-only code is tested through injected platforms and made-up folders, never by skipping on Linux.

## 4. Waves and the owner of each shared file

At most five briefs at once (memory is shared), at most two of them Gradle or server briefs. A brief starts when its "After" is met and a slot is free, in the order listed.

| Wave | Briefs (effort; kind) | After | Notes |
|---|---|---|---|
| P0 | **B1426** the spike (high; a server only on the user's word) · **B1427** the edition, New project's question and Pack settings (medium) | at once | B1427 may merge before the spike. |
| P0b | **B1428** the spike folded into ADR 0160 and this plan (orchestrator) | B1426 | The briefs below are rewritten where the answers move them. |
| P1 | **B1429** plugin API 1.56.0 and the targets' facts (medium) · **B1430** `@msm/interop`: development packs and a world's pack lists (medium) | B1428 | Parallel; no shared file. |
| P2 | **B1431** `at`, `section` and `bedrockSupport` in every built-in kind and the exporter (high) · **B1432** the project's plan in main (high) · **B1433** `@msm/plugin-bedrock` and the assembler (high) | B1429 | Three in parallel; the exporter's files are split (section 4 table). |
| P3 | **B1435** **Works on Bedrock**: marks, the Add dialog, the Creator, New project's order (medium) · **B1436** field notes, Things to fix, names as you type (high) · **B1437** the status bar, the list's badge, the tabs, Try it's line (medium) · **B1438** the Bedrock only section and the Bedrock file Studio (medium) | B1435 after B1431; B1436 and B1437 after B1431 and B1432; B1438 after B1433 | Four in parallel. |
| P4 | **B1434** **Test in Bedrock** (medium) · **B1439** a Bedrock pack into a Bedrock project, the round trip (high) · **B1440** new Bedrock starters (medium) · **B1441** a Bedrock Dedicated Server check (high; server; only if the fold keeps it) | B1434 after B1427, B1430, B1432 and B1437 (the IPC files and `App.tsx` free); B1439 after B1433 and B1436; B1440 after B1435; B1441 after B1433 | Four in parallel, one server brief. B1434 waits for the files, not for the design: it could run earlier only by sharing them. |
| G | **B1442** e2e `bedrock-project-path` whole (medium) · **B1443** guide, search words, changelog and the AI helper's line (medium) | P3 and P4 merged | B1443 edits no spec; words that moved go to B1442 through the orchestrator. |
| C | **B1444** close (orchestrator) | G merged | |

**Shared files and their owners, wave by wave.** A file not listed here is owned by the one brief whose row names it. A brief that finds one of these held by another running brief stops before editing it and reports.

| Shared file | P0 | P1 | P2 | P3 | P4 | G |
|---|---|---|---|---|---|---|
| `packages/core/src/project/edition.ts`, `edition-setting.ts` (new), `problems/codes.ts` | B1427 | B1429 (`ProjectEdition` taken from the plugin API; named) | | B1436 (`bedrock.*` codes only; named) | | |
| `packages/plugin-api/src/` (`bedrock.ts`, `contributions.ts`, `library.ts`), `package.json`, `CHANGELOG.md` | | B1429 | | | | |
| `packages/targets/mc-26.3/` and `mc-26.4/` `src/bedrock-addon-facts/`, `CHANGES.md`, `VERIFY.md` | | B1429 | | | | |
| `packages/interop/src/bedrock/` (`locations.ts`, new `dev-packs.ts`, `world-packs.ts`) | | B1430 | | | | |
| `packages/interop/src/bedrock/packs/` | | | | | B1439 | |
| `packages/plugins/{blocks-items,datapack,entities,models-anim,resourcepack,structures}/src/bedrock/`, `bedrock-hook.ts`, the kinds' `bedrockSupport` | | | B1431 | | | |
| `packages/exporters/src/bedrock-addon/resolve.ts`, `identifiers.ts`, `parts/` | | | B1431 | | | |
| `packages/exporters/src/bedrock-addon/assemble.ts`, `index.ts`, `report.ts`, new `extras.ts`, `own-files.ts` | | | B1433 | | B1439 (the round trip's read of a record only; named) | |
| `packages/plugins/bedrock/` (new) | | | B1433 | B1438 (Studio hints only; named) | | |
| `app/src/shared/ipc-channels.ts`, `ipc-contract.ts`, `bedrock-export-contract.ts`, `app/src/preload/index.ts`, `app/src/main/ipc.ts` | | | B1432 (`projectPlan`) | | B1434 (`bedrockDev:*`) | |
| `app/src/main/bedrock-export/` | | | B1432 (`plan.ts`, new `project-plan.ts`) | | B1439 (the round trip; named) | |
| `app/src/main/platform/bedrock-dev.ts` (new), `settings.ts` | | | | | B1434 | |
| `app/src/renderer/src/components/bedrock-export/gather.ts` and new `app/src/renderer/src/bedrock-project/` | | | B1432 | B1436, B1437 (their own new files in `bedrock-project/` only; named) | | |
| `app/src/renderer/src/App.tsx` | B1427 (the edition read) | | | B1437 (the plan store's start and the status bar's props) | B1434 (the door's wiring) | |
| `app/src/renderer/src/components/NewProjectDialog.tsx`, `wizard/` (`wizard-model.ts`, new `EditionChoice.tsx`, `edition-choice.ts`), `studios/PackSettings.tsx`, `session/version-words.ts` | B1427 | | | B1435 (`NewProjectDialog.tsx` and `wizard-model.ts`: starters' order only; named) | | |
| `app/src/renderer/src/components/Toolbar.tsx`, `TestInMinecraftDialog.tsx`, `settings-catalogue.ts`, `SettingsDialog.tsx` | | | | | B1434 | |
| `app/src/renderer/src/components/NewElementDialog.tsx`, `components/creator/` | | | | B1435 | | |
| `tools/check-bedrock-addon/` (`run.ts`, `cli.ts`, `floor.test.ts`, `floor.json`), `packages/plugins/library/src/bedrock-marks.json` (new) | | | | B1435 | B1440 (`floor.json` and the marks rewritten by the tool only) | |
| `app/src/renderer/src/components/EditorArea.tsx`, `forms/` (`context.ts`, `SchemaForm.tsx`, `field-words.ts`), `components/ui/MoreOptions.tsx` | | | | B1436 | | |
| `app/src/renderer/src/components/ThingsToFix.tsx`, `session/plain-problems-bedrock.ts`, `forms/IdInput.tsx` | | | | B1436 | | |
| `app/src/renderer/src/components/StatusBar.tsx`, `ElementSidebar.tsx`, `preview/PreviewPanel.tsx`, `components/bedrock-export/OnBedrockTab.tsx`, Try it's header line (file named) | | | | B1437 | | |
| `app/src/renderer/src/studios/blocks-items/`, `studios/entities/` (the Bedrock only section), new `studios/bedrock/` | | | | B1438 | | |
| `app/src/main/bring-in/bedrock.ts`, `app/src/renderer/src/bring-in/bedrock/`, `whats-in-mod/` Bedrock parts | | | | | B1439 | |
| `packages/plugins/library/src/` starters and examples, `examples/` mirror | | | | | B1440 | |
| `fixtures/sample-bedrock-addon/` | | | B1433 (extras and a file of its own; named) | | B1439 (the round trip's read only) | |
| `app/e2e/bedrock-project-path.spec.ts` (new) | B1427 | | | | B1434 (Test in Bedrock's steps) | B1442 |
| `app/test/search/golden-queries.json` | B1427 (one query) | | | | B1434 (one query) | B1443 (with B1439's query from its report) |
| `docs/guide/`, `docs/site/.vitepress/config.ts`, `CHANGELOG.md`, `packages/ai/src/prompt/`, `packages/ai/src/tools/read.ts`, `app/src/renderer/src/ai/bedrock-check-tool.ts`, `app/src/renderer/src/commands/built-in-commands.ts` | | | | | | B1443 |

**Owner files by brief:**

| Brief | Owner files |
|---|---|
| B1426 | `docs/reference/spikes/b1426/` (README and small result files; no Mojang data, no Bedrock software); scratch copies outside the repository |
| B1427 | new `packages/core/src/project/edition.ts`, `edition-setting.ts` and their tests, `packages/core/src/problems/codes.ts` (`project.edition-unknown`), `packages/core/src/index.ts` (the export; named); `app/src/renderer/src/components/NewProjectDialog.tsx`, `wizard/wizard-model.ts`, new `wizard/EditionChoice.tsx` and `edition-choice.ts`, `studios/PackSettings.tsx`, `session/version-words.ts`, `App.tsx` (the edition read only); new `app/e2e/bedrock-project-path.spec.ts` (New project's steps); `app/test/` units; `app/test/search/golden-queries.json` (one query) |
| B1429 | `packages/plugin-api/src/bedrock.ts`, `contributions.ts`, `library.ts`, `index.ts`, `package.json`, `CHANGELOG.md`, its API report if one is checked in (named); `packages/targets/mc-26.3/` and `mc-26.4/` (`src/bedrock-addon-facts/shared.ts`, `index.ts`, `CHANGES.md`, `VERIFY.md`, tests); `packages/core/src/project/edition.ts` (the type from the plugin API); `tools/new-target/` only if it copies the facts (named); `tools/check-bedrock-addon/schemas.ts` only if the shapes are read there (named) |
| B1430 | `packages/interop/src/bedrock/locations.ts`, new `dev-packs.ts` and `world-packs.ts`, `bedrock/index.ts`, their tests and `packages/interop/test/helpers/` (named) |
| B1431 | the six plugins' `src/bedrock/` and `bedrock-hook.ts`, each built-in kind's `bedrockSupport` (in `src/kinds/`; every plugin's kinds, `none` for kinds without a lowering; named per plugin), their tests; `packages/exporters/src/bedrock-addon/resolve.ts`, `identifiers.ts`, `parts/` and tests; new `tools/check-bedrock-addon/at.test.ts` (the library-wide `at` check) |
| B1432 | new `app/src/main/bedrock-export/project-plan.ts`, `plan.ts` (shared helpers only; named), the `projectPlan` block of the IPC files (section 4), `app/src/renderer/src/components/bedrock-export/gather.ts` (the per-element cache), new `app/src/renderer/src/bedrock-project/` (`plan-store.ts`, `use-bedrock-plan.ts`), `app/test/` units, a timing test (named); no `App.tsx` change (the store starts on first use; B1437 starts it) |
| B1433 | new `packages/plugins/bedrock/` (package, kinds, schemas, `bedrock/` lowering, templates, `searchData`, tests), its registration among the built-in plugins (file named), `tools/check-deps/layers.json` (the new package; named); `packages/exporters/src/bedrock-addon/assemble.ts`, `index.ts`, `report.ts`, new `extras.ts`, `own-files.ts`, their tests and goldens; `fixtures/sample-bedrock-addon/` (one extras element and one file of its own; goldens named) |
| B1434 | new `app/src/main/platform/bedrock-dev.ts` and its lazy entry, `app/src/main/platform/settings.ts` (the folder setting), the `bedrockDev:*` block of the IPC files, `app/src/renderer/src/components/Toolbar.tsx`, `TestInMinecraftDialog.tsx` or a new `TestInBedrockDialog.tsx` (named), `components/settings-catalogue.ts`, `SettingsDialog.tsx` (the Bedrock page), `App.tsx` (the door's wiring only), `app/e2e/bedrock-project-path.spec.ts` (Test in Bedrock's steps, with `MSM_E2E_BEDROCK_DEV_DIR`), `app/test/` units, `app/test/search/golden-queries.json` (one query) |
| B1435 | `tools/check-bedrock-addon/run.ts`, `cli.ts`, `floor.test.ts`, `README.md`, new `packages/plugins/library/src/bedrock-marks.json` and its reader in the library (named); `app/src/renderer/src/components/NewElementDialog.tsx` and a new lazy `components/bedrock-marks/` chunk, `components/creator/` (`CreatorCards.tsx`, `creator-cards.ts`), `NewProjectDialog.tsx` and `wizard/wizard-model.ts` (the order only); `app/test/` units |
| B1436 | `app/src/renderer/src/components/EditorArea.tsx`, `forms/context.ts`, `SchemaForm.tsx`, `field-words.ts`, `IdInput.tsx`, `components/ui/MoreOptions.tsx` (a section head's note), new `bedrock-project/notes.ts` and `FieldNote.tsx`, `ThingsToFix.tsx`, `session/plain-problems-bedrock.ts`, `packages/core/src/problems/codes.ts` (`bedrock.left-out`, `bedrock.identifier`), the rename's **Fix it** hook (file named), `app/test/` units |
| B1437 | `app/src/renderer/src/components/StatusBar.tsx`, `ElementSidebar.tsx`, `preview/PreviewPanel.tsx`, `components/bedrock-export/OnBedrockTab.tsx` (first in a Bedrock project), new `bedrock-project/StatusCount.tsx`, Try it's header line (file named), `App.tsx` (the plan store's start and the status bar's props), `app/test/` units |
| B1438 | new `app/src/renderer/src/studios/bedrock/` (the Bedrock file Studio, the extras editor), `studios/blocks-items/` and `studios/entities/` (the **Bedrock only** section; files named), `components/bedrock-export/parts/` (the merged file in the tab; files named), `packages/plugins/bedrock/` (Studio hints only; named), `app/test/` units |
| B1439 | `packages/interop/src/bedrock/packs/` (behaviour files read whole), `app/src/main/bring-in/bedrock.ts`, `app/src/renderer/src/bring-in/bedrock/`, the Bedrock parts of `whats-in-mod/` (files named), `app/src/main/bedrock-export/` and `packages/exporters/src/bedrock-addon/` (reading the add-on record for the round trip only; named), a round-trip test over `fixtures/sample-bedrock-addon`, `app/test/` units; no IPC file (Bring in's existing channels; a needed one stops the brief and is reported); its golden query goes to B1443 in its report |
| B1440 | `packages/plugins/library/src/` (three to five new starters with examples; files named), the `examples/` mirror (`UPDATE_GOLDENS=1`), `tools/check-bedrock-addon/floor.json` and `packages/plugins/library/src/bedrock-marks.json` (rewritten by the tool only) |
| B1441 | new `tools/run-bedrock-server/` (index, README, tests that run without the server), `docs/reference/spikes/b1426/` results only if it adds to them (named) |
| B1442 | `app/e2e/bedrock-project-path.spec.ts`, its helpers (named), the e2e env hooks in `app/src/main/e2e-hooks.ts` (named) |
| B1443 | `docs/guide/` (new `bedrock-projects.md`, `bedrock-projects-check.md`; lines in `export-for-bedrock.md`, `bring-in-a-pack-or-mod.md`, the guide's `README.md`), `docs/site/.vitepress/config.ts`, `CHANGELOG.md` `[Unreleased]`, `app/test/search/golden-queries.json`, `app/src/renderer/src/commands/built-in-commands.ts` and the other search words' files (named), `packages/ai/src/prompt/` (one line), `packages/ai/src/tools/read.ts` and `app/src/renderer/src/ai/bedrock-check-tool.ts` (`bedrock_check` per field), the prompt's truth tests |

## 5. The briefs

### B1426 The spike: Bedrock projects (wave P0; high; a server only on the user's word)

- **Purpose:** answer ADR 0160 BPQ1 to BPQ10, and BPQ11 to BPQ13 added by this plan, with evidence before any brief past B1427 is written in code.
- **Read first:** ADR 0160 in full; ADR 0155 D2, D4 to D12, D14, A1 to A14 and "Close (B1319)" (F3 to F12); ADR 0151 R4 and its close; ADR 0146 A7 and A11; section 1 of this plan; `packages/exporters/src/bedrock-addon/`; `tools/check-bedrock-addon/`; `packages/interop/src/bedrock/locations.ts`.
- **Owner files:** `docs/reference/spikes/b1426/` only. Everything else in scratch copies (`<scratchpad>/b1426/`). Nothing else in the repository changes.
- **Work:**
  1. **BPQ1:** for each of the 16 kinds (C2) and the exporter's own left-out parts, whether the part can name its place in the element's data (a JSON pointer) and a Studio section id; a table by file and line: given today, derivable without a code change, or needing the lowering changed (with an estimate). The `BedrockRef` references that the exporter removes: can a lowering put the place on the reference.
  2. **BPQ2:** in a scratch app, the time from an edit to a whole plan for the sample add-on and a made-up 300-element project (gathering the lowerings in the renderer, sending them, planning in main), warm and cold, and with a per-element cache of lowerings; whether main must re-plan only the changed elements (D-e).
  3. **BPQ3:** Bedrock's component names and value shapes for blocks, items and entities at the paired version 1.26.60 from `@minecraft/bedrock-schemas` and `@minecraft/vanilla-data` (MIT, the versions the repository already pins for `@msm/tools`; any newer one "(verify at implementation)"), names only; the compact shape the facts would hold (name, value kind, enumeration, range) and its bytes per target against B1429's 40 KB share.
  4. **BPQ4:** which files a behaviour pack holds that MSM has no element for, counted on MSM's own exported add-ons and on public MIT or CC samples read in the scratchpad (never Mojang's `bedrock-samples`): folders, file types, text or binary, sizes; the checks a Bedrock file of your own needs (paths, identifiers, JSON).
  5. **BPQ5:** the round trip: the sample add-on exported, brought back through B1318's route into a scratch Bedrock project as elements, exported again; byte for byte or each difference named.
  6. **BPQ6:** from Microsoft's documentation and public pages (dated), the development pack folders and worlds' folder of the GDK game, of a preview game and of the old UWP game, and how to tell which the user has; each "(verify at implementation)" until the user's check. Whether `locations.ts`' existing names hold.
  7. **BPQ7:** opening Bedrock from MSM on Windows (the registered `minecraft:` link, or the shell's way of starting a GDK or Store app) and what happens when Bedrock is already running, from public pages; the call main would make (`shell.openExternal` or another) and how a test fakes it.
  8. **BPQ8:** how many starters, examples and Creator flows leave nothing out on each target today (the floor tool's per-entry list), by group; which three to five new Bedrock starters fill the largest gaps (a block set, a tool and armour set, a mob with spawn rules, a crafting set, a structure), each checked against ADR 0155 D6 for what it may use.
  9. **BPQ9:** where the two kinds go, by the plugins' lazy chunk sizes (esbuild of each candidate), confirming or moving D-d.
  10. **BPQ10:** whether `world_behavior_packs.json` and `world_resource_packs.json` with the packs' UUIDs and versions are all a world needs to load development packs: from documentation, and from step 11's server if it runs; otherwise left to the user's Windows check with the question written for `bedrock-projects-check.md`.
  11. **BPQ11 (this plan): Bedrock tooling in a Linux container.** Read the public download page and terms of Bedrock Dedicated Server for Linux (dated): whether a build pairs with 1.26.60 or newer (its version "(verify at implementation)"), whether the download needs a ticked agreement, and whether its terms allow an automated local check. Download and run it in the scratchpad **only if the main session has recorded the user's agreement to those terms in `docs/HANDOFF.md`** (an agent never accepts Mojang's terms for the user); then: does it start headless here, does it load the sample add-on's behaviour pack from a world's pack list and its development folder, does it print content errors (the content log) for a planted fault, and how long a check takes. Also: Microsoft's Creator Tools command line, if its MIT package validates an add-on offline (name, licence and version "(verify at implementation)"), and what MSM's own `tools/check-bedrock-addon` already proves. The answer names what is checked offline instead of a server, and recommends keeping B1441 or moving it to reserve B1445.
  12. **BPQ12 (this plan): what "a Bedrock project" is in the model.** Every place in the app, core and exporters that reads `project.targets`, the version picker, Upgrade project target, migrations, Play, Try it and the export doors (file and line): what each does in a Bedrock project under D-b, and whether a Bedrock project needs anything D-b does not give (for example a second namespace rule, or the loaders setting hidden). Confirm D-b or propose the change for the fold.
  13. **BPQ13 (this plan): sizes.** The bytes of the field notes' machinery (a scratch lazy chunk), the marks' JSON, the facts' new members (BPQ3) and the plugin's chunk (BPQ9), against section 3's shares.
- **Exit criteria:** `docs/reference/spikes/b1426/README.md` with each question answered (sources with dates, commands, numbers), BPQ1's table, BPQ8's list, BPQ12's list, recommendations for ADR 0160 D1, D4, D5, D6 and D10 and for B1441, and the briefs below that the answers move; result files small and free of Mojang data and Bedrock software; nothing else in the repository changed; scratch builds and any server deleted.
- **Out of scope:** writing any of the features; committing or caching Bedrock Dedicated Server.

### B1427 The edition, New project's question and Pack settings (wave P0; medium)

- **Purpose:** ADR 0160 D1 and D2's question; D-b's reader.
- **Read first:** ADR 0160 D1, D2, D11; ADR 0159 B1407's loader question (`wizard/LoaderChoice.tsx`, `loader-choice.ts`, `packages/core/src/project/loaders*.ts`) as the pattern; ADR 0155 D2; `app/CLAUDE.md`.
- **Owner files:** the B1427 row of section 4.
- **Work:** `projectEdition(settings): 'java' | 'bedrock' | 'both'` (`"java"` when absent or unknown, the warning `project.edition-unknown` for an unknown value) and `EDITION_SETTING = 'msm.edition'` in a module of its own; **Which Minecraft is it for?** in New project with **Java** (Windows, Mac and Linux computers, with mods), **Bedrock** (phones, tablets, consoles and Windows) and **Both**, one line each; a Bedrock or Both project created on the default target among those with Bedrock facts (by presence; D-b); the version words of D-b in a Bedrock or Both project; Pack settings' edition with, before a change to Bedrock or Both applies, what Bedrock will leave out (the existing `bedrockExport:plan` through the export dialog's lazy chunk) and a change to Java with nothing to confirm; no element changes; Home's search phrase "a Bedrock add-on" starting New project with Bedrock chosen; the spec `bedrock-project-path` started with New project's steps.
- **Exit criteria:** core tests (absent, each value, unknown with the warning, the setting written with keys sorted); New project and Pack settings units (the three choices, the target by presence with a made-up target without Bedrock facts, the left-out list before the change, Java unchanged); a Java project's New project and Pack settings screens unchanged (a test); the spec's first steps green three runs in a row; one golden query found first; typecheck, lint, check-deps; check-size within B1427's shares.
- **Out of scope:** what the editor shows in a Bedrock project (P3); the starters' order (B1435).

### B1428 The spike folded in (wave P0b; orchestrator)

ADR 0160 amended after the spike ("Amendment after the spike (B1426)"): each BPQ's answer in brief; D1 and D-b confirmed or changed by BPQ12; D4's storage and D-d's plugin by BPQ4 and BPQ9; D5's folders, link and world lists by BPQ6, BPQ7 and BPQ10; D6's members and the facts' shape by BPQ1 and BPQ3; D10's shares checked against BPQ2 and BPQ13; the starters B1440 makes by BPQ8; B1441 kept (with the server's version, the user's agreement recorded and the check's scope) or moved to reserve B1445 with its reason (BPQ11); the briefs below rewritten where the answers move them (files, exit criteria, shares); section 7's planning note.

### B1429 Plugin API 1.56.0 and the targets' facts (wave P1; medium)

- **Purpose:** ADR 0160 D6 and the facts D3 and D4 read.
- **Read first:** ADR 0160 D3, D4, D6 and the amendment; `packages/plugin-api/CLAUDE.md`; `bedrock.ts` (C1), `contributions.ts`, `library.ts`; `packages/targets/CLAUDE.md`; the targets' `bedrock-addon-facts/` and the test that keeps `shared.ts` the same bytes; B1426's BPQ1 and BPQ3.
- **Owner files:** the B1429 row of section 4.
- **Work:** `BedrockLeftOut.at?` (a JSON pointer into the element's data) and `section?` (a Studio section id); `at?` on `BedrockRef`'s `$msm` object, copied into the left-out part the exporter makes when the reference has no answer; `ElementKind.bedrockSupport?: 'full' | 'partial' | 'none'` with the documented default (`partial` with `lowerBedrock`, else `none`); `ProjectEdition` and `TemplateContext.edition?`, `ValidationInput.edition?`; in `BedrockAddonFacts`, `components?` (blocks, items, entities: each name's value kind, enumeration and range, from B1426's BPQ3 shape) and `behaviourFiles?` (the file types and folders of BPQ4 with their checks); each `@experimental` with "Since 1.56.0"; the minor version, changelog and API report. Both targets' `shared.ts` with the new members (the same bytes; sources and dates in `CHANGES.md`, a `VERIFY.md` line); `@msm/core`'s `edition.ts` takes `ProjectEdition` from the plugin API.
- **Exit criteria:** plugin API tests and the API report; the targets' tests (the shared bytes, a made-up target without the new members showing nothing breaks); every built-in plugin declaring `^1.0.0` builds; `pnpm typecheck`, lint, check-deps; main's growth measured (the facts' bytes in `app/out/main`) within 40 KB; first paint 0.
- **Out of scope:** filling `at` in the lowerings (B1431); the app.

### B1430 `@msm/interop`: development packs and a world's pack lists (wave P1; medium)

- **Purpose:** ADR 0160 D5's file half, as computer facts (D-c).
- **Read first:** ADR 0160 D5 and the amendment; ADR 0146 A7, D10 and ADR 0145 D10 (containment, backups); `packages/interop/CLAUDE.md`; `packages/interop/src/bedrock/locations.ts`, `level.ts`, `packs/manifest.ts`; B1426's BPQ6 and BPQ10.
- **Owner files:** the B1430 row of section 4.
- **Work:** in `locations.ts`, the development behaviour and resource pack folders of the release, preview and old Store games beside the worlds folders (each "(verify at implementation)" with its source), and which the computer has; `dev-packs.ts`: write an add-on's two packs as folders under a development folder (names from the packs' manifests, made safe; replacing only MSM's own earlier folders, found by the manifest's UUID; atomic by a temporary folder and rename; containment under the chosen folder); `world-packs.ts`: read and write a closed world's `world_behavior_packs.json` and `world_resource_packs.json` (add or update an entry by UUID and version, never remove others; a backup of both files first; a world open in Bedrock refused when its lock says so, as BPQ10 found, else said in words). Everything through the existing `InstallFileSystem` seam.
- **Exit criteria:** tests on made-up folders: each install kind found or not, folders written and replaced, another add-on's folder untouched, a path escaping the folder refused, a world's lists added to and updated with a backup, foreign entries kept, sorted keys and the files' own layout kept; typecheck, lint, check-deps.
- **Out of scope:** the app's door (B1434); opening Bedrock.

### B1431 `at`, `section` and `bedrockSupport` in every built-in kind and the exporter (wave P2; high)

- **Purpose:** ADR 0160 D6 and D3's notes' source (BPQ1).
- **Read first:** ADR 0160 D3, D6 and the amendment; ADR 0155 D4, D6, D10, A5 to A10; B1426's BPQ1 table; `packages/plugins/CLAUDE.md`, `packages/exporters/CLAUDE.md`.
- **Owner files:** the B1431 row of section 4.
- **Work:** every left-out part a built-in lowering names (41 places at planning) gives `at`, and `section` where the kind's Studio has the section; references carry `at` where the element's data holds the name; the exporter's own left-out parts (references with no answer, identifier changes and clashes) carry the reference's or the id's place; every built-in kind declares `bedrockSupport` (`full` where every value goes, `partial`, `none` for kinds without a lowering; each with its reason in the report); a library-wide test that every `at` resolves in the element's data and every part without one is on a list whose length it pins.
- **Exit criteria:** the plugins' and exporter's tests; the new `at.test.ts` over every library entry on both targets (the pinned list's length named, the goal 0); `fixtures/sample-bedrock-addon`'s goldens and the floor unchanged (`at` is not written to the files or the report); typecheck, lint, check-deps; the plugins' `bedrock` chunks measured (renderer share 0: any growth named).
- **Out of scope:** showing the notes (B1436).

### B1432 The project's plan in main (wave P2; high)

- **Purpose:** ADR 0160 D3's count and notes' data, D7 and D-e (BPQ2).
- **Read first:** ADR 0160 D3, D7 and the amendment; ADR 0155 D8, D12, D17; `app/src/main/bedrock-export/`, `components/bedrock-export/gather.ts`, `use-bedrock-export.ts`; `app/CLAUDE.md` (IPC rules); B1426's BPQ2.
- **Owner files:** the B1432 row of section 4.
- **Work:** in a Bedrock or Both project only (the store started on first use, never at a Java project's start): the renderer's per-element cache of Bedrock lowerings keyed by the element's content; `bedrockExport:projectPlan` sending what changed; main's `project-plan.ts` keeping the last plan (whole, or by element when BPQ2 said so) and answering counts (go, with changes, left out), each element's left-out parts with `at` and `section`, and identifier findings; at most one plan a second while typing and one at once after a save; the renderer's `bedrock-project/plan-store.ts` and `use-bedrock-plan.ts` for B1435 to B1438; nothing in a Java project (no request made).
- **Exit criteria:** units for the cache, the debounce and the store; main's tests (a change of one element re-plans it; counts equal the export dialog's plan for the sample); a timing test or measured numbers for the sample and a made-up 300-element project within E4's 1 s; a Java project makes no request (a test); typecheck, lint, check-deps; check-size within B1432's shares.
- **Out of scope:** the surfaces that show the plan (P3).

### B1433 `@msm/plugin-bedrock` and the assembler (wave P2; high)

- **Purpose:** ADR 0160 D4's two kinds and the export of them (D-d, BPQ4, BPQ9).
- **Read first:** ADR 0160 D4, D8 and the amendment; ADR 0155 D4, D9, D10; ADR 0151 D4 ("kept as is"); `packages/plugins/CLAUDE.md`; `tools/new-plugin`; `packages/exporters/src/bedrock-addon/assemble.ts`; B1426's BPQ4 and BPQ9.
- **Owner files:** the B1433 row of section 4.
- **Work:** `@msm/plugin-bedrock` with `msm:bedrock_extras` (`for`, `file`, `merge`; keys sorted; components checked against `components?`, an unknown name a warning) and `msm:bedrock_file` (`pack`, `path`, `text`; paths and identifiers checked against the facts' `paths` and `behaviourFiles?`); `lower` writes nothing for Java and a Java export's report lists them under **Bedrock only**; `lowerBedrock` passes them to the assembler; `bedrockSupport: 'full'`; templates (one of each), `searchData`; the assembler merges each extras element into its element's Bedrock file (a missing `for` element a finding) and writes each Bedrock file after the assembler's path and identifier checks; a binary file kept by ADR 0151's route if BPQ4 found any; the sample add-on gains one of each with goldens.
- **Exit criteria:** the plugin's tests (schemas, validation, both lowerings); the exporter's tests and goldens (the sample's two new files named, every other golden unchanged); a Java export of the sample byte for byte as before but the report's new lines; `tools/check-bedrock-addon` green; the plugin's lazy chunk measured within 14 KB and main's growth within 6 KB; typecheck, lint, check-deps.
- **Out of scope:** their Studios (B1438); bringing files in (B1439).

### B1434 Test in Bedrock (wave P4; medium)

- **Purpose:** ADR 0160 D5 in the app.
- **Read first:** ADR 0160 D5 and the amendment; ADR 0155 D1 (Open in Minecraft) and D8; ADR 0145 D10; `app/src/main/platform/test-in-minecraft.ts` and `TestInMinecraftDialog.tsx` (the Java door's pattern); `components/settings-catalogue.ts`; B1430's API; B1426's BPQ6, BPQ7 and BPQ10.
- **Owner files:** the B1434 row of section 4.
- **Work:** in a Bedrock or Both project on Windows, the toolbar's Play is **Test in Bedrock**: main builds the add-on (the export's `build`), writes both packs as folders (B1430) into the found or chosen development folder, and opens Bedrock by the link BPQ7 named; the first time, the words on switching the packs on in a world; **Put it in a Bedrock world…** lists the computer's Bedrock worlds by name (ADR 0146's reader) and writes a closed world's pack lists; **Reload** writes the folders and says "Leave the world and open it again in Bedrock"; Settings > **Bedrock** (the development folder, found or chosen); on Mac and Linux the door is **Export for Bedrock…** with the line of D5; the platform injected so Linux tests run the Windows path on made-up folders; `MSM_E2E_BEDROCK_DEV_DIR` for the spec.
- **Exit criteria:** main's tests (Windows path on made-up folders: folders written, link asked once with a fake, a world's lists written with a backup, an open world refused; Mac and Linux give Export); renderer units (the toolbar in each edition and platform; a Java project's toolbar unchanged); the spec's Test in Bedrock steps green three runs in a row; one golden query first; typecheck, lint, check-deps; check-size within B1434's shares.
- **Out of scope:** driving Bedrock; a Bedrock server (B1441).

### B1435 Works on Bedrock: marks, the Add dialog, the Creator, New project's order (wave P3; medium)

- **Purpose:** ADR 0160 D2's marks and starters' order, D3's Add dialog (D-f).
- **Read first:** ADR 0160 D2, D3 and the amendment; `tools/check-bedrock-addon/` (`run.ts`, `floor.test.ts`, README); `NewElementDialog.tsx`, `components/creator/`, `NewProjectDialog.tsx`; B1426's BPQ8.
- **Owner files:** the B1435 row of section 4.
- **Work:** `--write-marks` in the tool, writing `packages/plugins/library/src/bedrock-marks.json` (entry ids with nothing left out, and with changes, by target id); `floor.test.ts` failing when the marks differ from the measured set; the library reading the marks as data; in a Bedrock or Both project: the Add dialog's marks **Goes to Bedrock**, **Goes with changes** or **Java only** (with the kind's sentence) by `bedrockSupport` and, for a `partial` kind, the template's own lowering checked once and cached, Java-only templates folded under **Java only** at the bottom (still addable); the Creator's flows that leave nothing out first and the rest under **Java only** with the reason; New project's **Works on Bedrock** starters first; the edition read from the session's project, with no `App.tsx` change (P3's `App.tsx` is B1437's); all of it in a lazy chunk; a Java project's Add dialog, Creator and New project unchanged.
- **Exit criteria:** the floor test with the marks on both targets; units for the marks' sort and fold, the Creator's split, New project's order, a template of a `partial` kind cached once; a Java project unchanged (a test each); typecheck, lint, check-deps; check-size within B1435's shares.
- **Out of scope:** new starters (B1440).

### B1436 Field notes, Things to fix, names as you type (wave P3; high)

- **Purpose:** ADR 0160 D3's notes, warnings, errors and names.
- **Read first:** ADR 0160 D3 and the amendment; ADR 0155 A8 (identifiers); `EditorArea.tsx`, `forms/` (`context.ts`, `pointer.ts`, `SchemaForm.tsx`, `field-words.ts`, `IdInput.tsx`), `ui/MoreOptions.tsx`, `ThingsToFix.tsx`, `session/plain-problems-bedrock.ts`; the rename with references (`RenameElementDialog.tsx`, `session.renameElement`); B1432's store.
- **Owner files:** the B1436 row of section 4.
- **Work:** in a Bedrock or Both project: a short note at each field whose value Bedrock leaves out or changes ("Bedrock leaves this out: Bedrock has no <thing>"), by `at`, and once at a section's head when the whole section is left out (by `section`, or every field in it); a part without `at` noted once at the Studio's head; `bedrock.left-out` warnings in Things to fix (one per part, **Show me** to the field); identifier clashes with Bedrock's rules or a reserved namespace as `bedrock.identifier` (an error in a Bedrock project, a warning in Both), with **Fix it** through the rename with references where a Bedrock-safe id exists; the Name field keeping to Bedrock's identifier rules (from the facts) as the user types in a Bedrock project; the notes in a lazy chunk; nothing in a Java project.
- **Exit criteria:** units for the note's placement by pointer (a field, a list item, a section head, the Studio's head), Things to fix's codes and words, **Fix it** as one undo step, the Name field's rule; a field note within 300 ms of an edit on the made-up 300-element project (measured); a Java project unchanged (a test per surface); typecheck, lint, check-deps; check-size within B1436's shares.
- **Out of scope:** the status bar (B1437); the extras section (B1438).

### B1437 The status bar, the list's badge, the tabs, Try it's line (wave P3; medium)

- **Purpose:** ADR 0160 D3's count and badge, D5's Try it line, D3's first tab.
- **Read first:** ADR 0160 D3, D5 and the amendment; `StatusBar.tsx`, `ElementSidebar.tsx`, `preview/PreviewPanel.tsx`, `OnBedrockTab.tsx`; Try it's header (file named in the report); B1432's store.
- **Owner files:** the B1437 row of section 4.
- **Work:** the plan store (B1432) started in `App.tsx` when a Bedrock or Both project opens; in such a project: the status bar's "Bedrock: 41 things go, 3 with changes, 2 left out" (or "Counting…"), opening What Bedrock gets; a small badge on a Java-only element in the element list with its reason in the tooltip; **On Bedrock** as the first preview tab in a Bedrock project (second in Both); Try it's line "Try it shows Java's behaviour; Bedrock can look and act a little differently"; nothing in a Java project.
- **Exit criteria:** units for each surface in each edition; the count equal to the export dialog's for the sample; the status bar within 1 s of an edit (measured, E4); a Java project unchanged (a test per surface); typecheck, lint, check-deps; check-size within B1437's shares.
- **Out of scope:** the notes (B1436).

### B1438 The Bedrock only section and the Bedrock file Studio (wave P3; medium)

- **Purpose:** ADR 0160 D4's editing and D8's live views.
- **Read first:** ADR 0160 D4, D8 and the amendment; ADR 0119 D1; ADR 0130 (More options); `studios/blocks-items/`, `studios/entities/`, `components/json-editor/`, `components/bedrock-export/parts/`; B1433's kinds.
- **Owner files:** the B1438 row of section 4.
- **Work:** **More options > Bedrock only** in the block, item and mob Studios of a Bedrock or Both project: the element's `msm:bedrock_extras` (made on the first edit, kept with the element on rename and delete), components picked by name from the facts with their value shapes, unknown names a warning; the Bedrock file Studio (pack, path, the text; JSON with the existing JSON editor); live views: the On Bedrock tab shows the merged file (and its drawing where the tab draws one), a Bedrock file its text and, for a file type the tab draws, that view; all lazy.
- **Exit criteria:** units for the section (made, edited, renamed with its element, removed), the Studio, the merged view following an edit; the live views named for `docs/LIVE-VIEW-AUDIT.md` in the report; a Java project's Studios unchanged; typecheck, lint, check-deps; check-size within B1438's shares.
- **Out of scope:** Bring in (B1439).

### B1439 A Bedrock pack into a Bedrock project, the round trip (wave P4; high)

- **Purpose:** ADR 0160 D4's Bring in (amending R-h for Bedrock projects only) and BPQ5.
- **Read first:** ADR 0160 D4 and the amendment; ADR 0151 R4, R-h and "Close of the amendment (B1348)"; ADR 0155's amendment (B1318, the round trip); `packages/interop/src/bedrock/packs/`, `app/src/main/bring-in/bedrock.ts`, `app/src/renderer/src/bring-in/bedrock/`; B1426's BPQ4 and BPQ5.
- **Owner files:** the B1439 row of section 4.
- **Work:** when the target is a Bedrock or Both project (new or **Add to my open mod**), a behaviour pack's blocks, items, mobs, functions and other files come in as `msm:bedrock_file` elements byte for byte, listed in What this Bedrock pack is made of; its resource pack as R4 says; MSM's own `.mcaddon` comes back with its elements as made and only what is not MSM's own becomes Bedrock files; a new project from a Bedrock pack is a Bedrock project; a Java project keeps R-h (listed, not brought in).
- **Exit criteria:** interop tests (behaviour files read whole, text and binary by BPQ4); the round trip over `fixtures/sample-bedrock-addon` (exported, brought back, exported again: byte for byte or each difference named, as BPQ5 said); renderer units for the review's words in each edition; a Java project's Bring in unchanged; its golden query in the report for B1443; typecheck, lint, check-deps; check-size within B1439's shares.
- **Out of scope:** Bedrock worlds' packs (reserve B1448).

### B1440 New Bedrock starters (wave P4; medium)

- **Purpose:** ADR 0160 D2's three to five starters made for Bedrock (BPQ8).
- **Read first:** ADR 0160 D2 and the amendment; ADR 0129 D2 (an example for every starter); ADR 0155 D6 and A5 to A10; `packages/plugins/library/` (starters, examples, `UPDATE_GOLDENS=1`); B1426's BPQ8 list.
- **Owner files:** the B1440 row of section 4.
- **Work:** the starters BPQ8 named, each with its example, made only of what goes to Bedrock with nothing left out on both targets, with Blockloom pictures or placeholders as the library's rules say; the marks and the floor rewritten by the tool.
- **Exit criteria:** the library's tests and the `examples/` mirror (new files only); each new entry marked **Works on Bedrock** on both targets; `floor.json` raised by exactly the new entries; check-size within B1440's shares; typecheck, lint, check-deps.
- **Out of scope:** changing existing entries.

### B1441 A Bedrock Dedicated Server check (wave P4; high; server; only if the fold keeps it)

- **Purpose:** BPQ10 and BPQ11 on Linux: the sample add-on loaded by a real Bedrock server, as far as the user's agreement and the server allow.
- **Read first:** B1426's BPQ10 and BPQ11 and the fold; ADR 0146 A11; `tools/run-fabric-server/` and `tools/run-paper-server/` (the pattern).
- **Owner files:** the B1441 row of section 4.
- **Work:** `tools/run-bedrock-server`: with the server the user downloaded (a path given on the command line, never downloaded by the tool or CI), a scratch world whose pack lists name the sample add-on's packs in development folders, a start with a timeout, the content log read for errors and warnings about the packs, a stop; a README with the scope; never run by `pnpm test` or CI.
- **Exit criteria:** the tool's tests without the server (arguments, world lists, log parsing on made-up logs); one local run on the sample add-on with its output in the report (or the reason it could not run); nothing of the server in the repository.
- **Out of scope:** CI; clients.

### B1442 e2e `bedrock-project-path` whole (wave G; medium)

- **Purpose:** ADR 0160 D10's e2e over the whole batch.
- **Read first:** section 3; every P-wave brief's report and section 7; the spec as B1427 and B1434 left it; `app/e2e/export-bedrock-path.spec.ts` (WebGL under `xvfb-run`, ADR 0155 F12).
- **Owner files:** the B1442 row of section 4.
- **Work:** the spec walks a Bedrock project from New project: the Add dialog's marks, a block with a field note and its section head, a Things to fix warning and **Fix it**, the status bar's count, the element list's badge, **On Bedrock** first, the **Bedrock only** section, a Bedrock file of your own, Pack settings' change to Both, **Test in Bedrock** into `MSM_E2E_BEDROCK_DEV_DIR`, Bring in of the sample add-on; then a Java project showing none of it.
- **Exit criteria:** the spec green three runs in a row; 100 spec files; the other Bedrock specs (`export-bedrock-path`, `bring-in-more-path`) green.
- **Out of scope:** unit tests the briefs own.

### B1443 Guide, search words, changelog and the AI helper's line (wave G; medium)

- **Purpose:** ADR 0160 D9: the batch said where the user reads it, and findable.
- **Read first:** section 3; every brief's report and section 7; `docs/guide/export-for-bedrock.md`, `export-for-bedrock-check.md`, `bring-in-a-pack-or-mod.md`; the AI prompt's truth tests; `packages/ai/src/tools/read.ts` (`bedrock_check`).
- **Owner files:** the B1443 row of section 4.
- **Work:** `bedrock-projects.md` (which Minecraft to choose, what the marks and notes mean, Bedrock only and Bedrock files, Test in Bedrock and a world's packs, Reload, bringing in a Bedrock pack, what stays Java's and why, the reserves in one line) and `bedrock-projects-check.md` (the user's check on Windows, with BPQ10's question); lines in `export-for-bedrock.md` and `bring-in-a-pack-or-mod.md`; search words for every new sentence and ADR 0160 D9's phrases; golden queries for at least eight ("bedrock project", "make a bedrock add-on", "bedrock only", "works on bedrock", "test in bedrock", "development packs", "phone mod", "pocket edition add-on", and the briefs' three) found first; `CHANGELOG.md` `[Unreleased]`; the AI helper knows the project's edition and `bedrock_check` answers per field (with `at`), one prompt line within +300 characters with its truth test.
- **Exit criteria:** the search suite's golden first rates not lower; the guide's own tests (links, anchors) green; the AI prompt truth tests; `pnpm build` and check-size with first paint and the renderer reported against the plan's shares; `dist:dir` and `app.asar` against the plan's total.
- **Out of scope:** the spec (B1442); reserves.

### B1444 Close (wave C; orchestrator)

ADR 0160 accepted with findings ("Close (B1444)": what shipped by brief with commits, each decision as built, the spike's answers as they held, counts (the floor and marks by target, `at` coverage, e2e), timings, budgets as measured, findings and the vetoable defaults); ADR 0155 D2's edition sentence and ADR 0151's R-h narrowed for Bedrock projects; DESIGN section 29 gains a part on Bedrock projects; `docs/LIVE-VIEW-AUDIT.md` gains both kinds; ROADMAP's section ticked with a Milestone Log row; HANDOFF's "Waiting on the user" item 67 (section 2's nine questions; the checks: a Bedrock project on Windows tested in Bedrock with a world's packs, Reload, a brought-in Bedrock pack, BPQ10's question); the root `CLAUDE.md` (plugin API 1.56.0, kinds, the plugin) and the scoped `CLAUDE.md` files; this plan folded into the ADR and deleted; then the release cut; then ADR 0161's plan.

## 6. Reserves

Each on the user's word, or the main session's when its trigger is met:

- **B1445 A Bedrock server check** (BPQ11): if the fold moves B1441 here, when the user agrees to the server's terms; or in CI if a later reading of the terms allows automated use.
- **B1446 Bedrock extras for more kinds:** recipes, loot tables, spawn rules and functions' files (D4 names blocks, items and mobs only).
- **B1447 Component forms:** the **Bedrock only** section's components as forms from `@minecraft/bedrock-schemas`' shapes rather than a name and a JSON value.
- **B1448 A Bedrock world's packs into a project:** the behaviour and resource packs a `.mcworld` or a world folder holds, brought in as a Bedrock project.
- **B1449 Bedrock projects on an older target:** when ADR 0158's `mc-1.21.11` gains Bedrock add-on facts (its B1389), a Bedrock project may start or move there.

ADR 0155's reserves B1320 to B1330 (Bedrock's Script API B1323, block types that need code B1324, particles B1325, world generation B1326 and the rest) stay as they are and grow more useful in a Bedrock project. Anything a brief finds beyond its scope is a finding for the close, not a new brief, unless the user approves it.

## 7. Notes from implementation

- **Planning (orchestrator, 2026-12-16).** No network was used: every Bedrock, Bedrock Dedicated Server, Creator Tools and package version is the spike's (BPQ3, BPQ6, BPQ7, BPQ11) or "(verify at implementation)". The room was measured at `426d7f97` from an empty `app/out` (first paint 5,709,060, renderer 23,693,666); `app.asar` is ADR 0159's close's number. The shares are set from the last five plans' overruns (section 1 H), not ADR 0160 D10's first guess (+2,000, +60 KB, +30 KB), which is amended "as planned" to +5,000, +110 KB and +180 KB (the last holding the renderer's chunks, as `app.asar` does). After this plan, 53,108 bytes of first paint, 101,226 of renderer and 837,704 of `app.asar` are left for ADRs 0161 and 0162: the renderer is the tight one, so ADR 0161's plan should start by measuring and, if it needs more, ask for an ADR 0126 amendment with numbers or trim first, as ADR 0159's B1401 did for `app.asar`. Bedrock's folders on Windows go in `@msm/interop` `bedrock/locations.ts`, not the targets (ADR 0146 A7's rule; D-c), which ADR 0160 D5's "paths in the facts" is amended to say. Plugin API 1.56.0 is claimed for B1429; ADRs 0161 and 0162 take later minors.
- Briefs add their notes here through the orchestrator.
