# ADR 0136: Version upgrades: the app notices a newer Minecraft, moves the mod and says what changed

## Context

The user (2026-11-25): "also make a system to automatically upgrade a mods version for the next minecraft, it should tell you what has changed and what needs to change. etc"

What exists today ([ADR 0037](0037-second-target-mc-26.4-and-target-upgrade.md), [ADR 0038](0038-per-version-runtime-builds.md)):

- Two targets, `mc-26.3` (release) and `mc-26.4` (pinned to `26.4-snapshot-7`). `mc-26.4` has a `migrateFrom` hook, written by hand in `packages/targets/mc-26.4/src/migrate.ts`: a removed-id table tied by a test to the diff of both vendored `registries.json` files, one known rename (reported, not applied, because the shape differs) and one reshape (`default_block` dropped from noise settings by a target fact).
- **File > Move to another Minecraft version** (`UpgradeTargetDialog`, command `upgradeTarget`): the user picks a target, sees "n changes, n problems" and presses Upgrade; the project's target and every changed element move as one undo step (`ProjectSession.upgradeTargetPreview` and `upgradeTarget`).
- `tools/check-project` opens a project in memory, upgrades it the same way and validates and exports it on each target.
- A runtime jar per version (`msm_runtime-mc-<mc>.jar`, `engine-mod/versions/<mc>.properties`), pack formats and `fabric.mod.json` from the target.

What is missing, measured against the user's sentence:

- **Nothing notices.** The status bar says "For Minecraft 26.3" and no more; Home and Things to fix never mention a newer version.
- **The report is thin.** It lists what the hook did and the removed ids it found. It does not say what changed in Minecraft, what does not touch this mod, what the new version needs from the players (loader, Fabric API, runtime, GeckoLib), or what will stop validating or exporting after the move; those show only after the move, mixed with every other problem.
- **The list is lost.** What the migration could not do is shown once in the dialog. After Upgrade, only what the validators happen to report again is in Things to fix.
- **One direction.** Moving back runs the older target's hook, which does not exist; the field the upgrade dropped is not put back (ADR 0037's amendment records the gap).
- **One hop.** `migrateFrom(previous, …)` knows only the target directly before it.
- **Functions' text, scripts and pictures are not read** by the id walk (it visits strings in element data that are whole ids); whether that misses real cases is not measured.
- **Modpacks and ejected Java projects** get no advice at all.
- **The developer side is manual.** A new target is made by copying a folder, running two sync scripts, reading diffs by eye and writing `removed-ids.ts`, `migrate.ts` and `CHANGES.md` by hand. ADR 0037's amendment shows the cost: the `default_block` change was found by CI three weeks after the target was added. Today's case: Mojang's manifest lists `26.4-pre-1` (2026-11-24, read 2026-11-25) while the target is still at snapshot 7, three snapshots behind.

The accuracy of what the user is told can be no better than the data the target carries, so the developer side and the user side are one decision.

## Decision

**D1. What "automatic" means.** Four things, and one limit.

1. The app notices by itself that a newer Minecraft version is ready for the open mod and has already worked out what the move would do.
2. One action moves the mod: every change a machine can make safely is made, as one undo step.
3. The app says, from data and not from guesses, what changed in Minecraft that touches this mod, what it changed for the user, and what the user must change by hand, each item with **Show me**.
4. MSM itself gets a new version's facts from a tool that diffs the two versions, so items 1 to 3 are true.

The limit: the app never moves a mod without a click, never on open and never in the background. A project is the user's work; a move is offered, prepared and explained, then pressed.

**D2. Every target carries a change record against the target before it.** A target gains `previous` (the id of the target it follows) and `changes: TargetChangeSet`, in `packages/targets` and nowhere else, exposed through `TargetFacts` (plugin API: the next free minor when the brief runs). A change set has two parts:

- **Generated** (`mc-<v>/src/changes/generated.json`), written only by `tools/diff-targets` (D11) from the vendored data of both targets: registries added, removed and moved; members added and removed in each registry; fields added, removed and retyped in each data format (mcdoc diffed both ways: one tree resolved at both versions through its `since` and `until` gates for a step between release lines, which cannot see a snapshot-to-snapshot change, and two refs of the tree for a re-pin within one line, the refs recorded in the change set; registries matched one to one by member overlap, a same-name pair winning ties, because a registry name can be reused for another registry; the command report normalised to one shape before diffing, so a change of report format is one entry); command tree changes (root commands, sub-commands, argument parsers); block state properties and defaults; pack formats, data version, data and resource folder names. A test recomputes it from the vendored files, as `removed-ids.test.ts` does today, so it cannot drift.
- **Curated** (`mc-<v>/src/changes/curated.ts`), written by a person: which removed id is renamed to which, which field moved where, the plain sentence for a change that needs one, what to check in game, and the changes that are not in any data file (behaviour, loader, Java). Every curated step that rewrites data names the generated change it answers, and a test proves it against the mcdoc of the newer target (the `sameShape` rule of ADR 0037 D3, kept).

Each change has an id, an area (ids, formats, commands, block states, packs, what players need, Java, new things), what happened, whether a migration step does it (`auto`), needs the user (`manual`) or is only news (`none`), and its source. A change with no curated sentence gets one from a template for its kind; ids and paths show under More options ([ADR 0130](0130-one-mode-more-options.md)).

**D3. One migration engine, fed by the change set.** The walkers move out of `mc-26.4/src/migrate.ts` into a small shared package under `packages/targets/` (general, with no version fact in it), and each target's `migrateFrom` becomes that engine over the target's own change set. Step types: rename an id, drop a field, rename or move a field, set a field a version newly requires when one right value exists, rename a block state property or value. Renaming a command word in a function's text is left out until a change needs it (B810 V6: no 26.4 change does). Rules:

- A step runs only when its result is proved the same shape; otherwise it is reported with a hint (ADR 0037 D3, unchanged).
- One `update` change per element, with the element's whole new data (unchanged), and now also the list of what was done inside it: the path, the value before and after, and the change's id. The contract of `Target.migrateFrom` stays; the new fields are optional additions.
- **Chains.** Moving across more than one version runs each target's migration in order on an in-memory copy and merges the reports; it is still one undo step in the project.
- **Moving back.** A step declares its inverse when it has an exact one (a rename). A dropped field has none; D7 puts its value back from the saved report.
- The walk keeps to whole strings in element data and skips plain-text kinds (`minecraft:lang`). Beyond that, a token search for removed ids in function text and script text reports and never rewrites (the checker already warns on function text; nothing covers scripts). Rules, the `msm:components` passthrough and asset paths are searched and reported the same way.

**D4. The upgrade report is computed by a dry run, before anything changes.** *(As built, F1 and F2: in the renderer, cancellable and cached, not in a worker, and with no exporter run, so part 3 holds no export problem.)* The app makes an in-memory copy of the project, runs the migration chain on it, loads the newer target's schema context, validates the copy with every validator and runs the exports' lowering on it, exactly as `tools/check-project` already does, then compares with the same pass on the project as it is. The report has six parts:

1. **What changed in Minecraft for this mod**: the change-set entries that match something in the project, each with the elements it touches.
2. **What MCSuperMods changes for you**: the migration's changes, by thing, with before and after.
3. **What you need to change**: what the migration found and could not do, plus every problem the copy has on the new version that the project does not have today (validation and export, warnings counted as well as errors, because removed ids in functions are warnings), each with its element and field. A problem's identity is its code, element and path, with paths mapped through the migration's `details`; messages carry the version string and are not part of it.
4. **What your players need**: Minecraft version, pack formats, Fabric Loader and Fabric API, the runtime jar for that version, GeckoLib, whether the Java project export and other exports exist there; from the two targets' facts.
5. **New in this version**: additions the mod could use (new blocks, items, options, formats), counted, listed under More options.
6. **What to check in the game**: the curated checks that apply, and the standing ones (D12).

A seventh line says how much of Minecraft's change does not touch the mod at all. "Does not touch" is a statement about the data MSM holds; the report says so and never says "nothing else changed".

**D5. The app notices.** *(As built, F1: the dry run starts when idle after first paint in the renderer; **Not now** puts off the note, and the status bar's mark stays.)* When a project is open and a newer target exists, the dry run of D4 runs once in the background (a worker, after first paint, cancelled by edits and rerun when idle). Then:

- the status bar's "For Minecraft 26.3" gains a small "26.4 is ready" mark that opens the report;
- Things to fix shows one note, never an error: "Minecraft 26.4 is ready for this mod: 3 things change by themselves, 1 needs you." with **See what changes** and **Not now** (remembered for that mod and that version);
- Home's Your mods shows "Made for Minecraft 26.3" on each card and "can move to 26.4" where a newer release exists (from the project file's target alone; no dry run for closed projects).

Only **release** targets are noticed by default. Snapshot and pre-release targets are offered in the dialog as today and noticed only when the setting **Tell me about test versions of Minecraft** is on (off by default). A new target reaches the user with an app update; the update's notes name it.

**D6. One action.** The dialog becomes the report: the six parts of D4, the button **Move my mod to Minecraft 26.4** and **Not now**. Pressing it:

- saves a copy of the project's `msm.project.json` and `content/` as it was (a move never changes `assets/`, which can be large; `.msm/upgrades/<from>-to-<to>-<date>/`, the three newest kept), because undo does not outlive the session;
- applies the target and every change as one undo step (as today);
- saves the report beside the copy, so **What changed when I moved** can be opened again later;
- puts part 3 into Things to fix under **After moving to Minecraft 26.4**. Each item carries its own check (the removed id is still at that path; the problem code is still reported for that field), so it goes away by itself when fixed, and has **Show me**, **Fix it** where one step fixes it, and **Ask the helper**.

The project file format does not change: only `targets` and element data move, as today.

**D7. Both directions.** **Check on other versions** (in the report and in More options of the export dialogs) shows one row per target MSM builds for: works as it is, works after a move (n changes), or n things would break, from the same dry run. Moving back to an older target uses the inverse steps and puts back, from the saved report, each value the move up dropped (the report holds, per dropped value, the element id, the RFC 6901 pointer, the value and a hash of the element's data after the move; a value is put back when the element exists, its parent object exists and the key is absent, else it is listed as "element gone" or "place taken"; the inverse runs from the newer target's change set, since the older target has nothing to say), where its element still exists; whatever cannot be put back is listed before the user presses. This closes the gap recorded in ADR 0037's amendment. A project stays on one target at a time ([ADR 0037](0037-second-target-mc-26.4-and-target-upgrade.md)); making one project export for two versions at once is not part of this decision.

**D8. Ejected Java projects are advised, never rewritten.** MSM does not own an ejected project's Java. For one, the app writes **upgrade notes** (a Markdown file the user saves into the Java project): the `gradle.properties` lines that change (from both targets' Fabric facts), the removed and renamed ids found in that folder's data and resource files (a read-only scan with file and line), the curated Java notes of the change set, and whether MSM can eject for the new version at all (`javaProject` is a target fact; 26.4 has none today). Where the user has not edited the Java by hand, the advice is to eject again from the moved project into a new folder.

**D9. Modpacks.** For a modpack project the report adds **Mods in this pack**: for each Modrinth mod, whether a build exists for the new version. The check uses the network (Modrinth, as **Update mods** already does, but as one batched `POST /v2/version_files/update` with the pinned files' SHA-1s instead of two requests per mod) and so runs only when the user presses **Check my mods**. Mods with a build are re-pinned in the same undo step; mods without one are listed in part 3 with the choices (wait, remove, keep the pack on the old version). Managed instances ([ADR 0133](0133-instances-for-anything.md)) are per version already: the next Play makes the new version's instance and leaves the old one alone.

**D10. The runtime jar and the other per-version parts are stated, from facts.** *(As built, F2: from the two targets' facts alone; the dry run produces no export problem.)* Part 4 of the report is built only from the two targets' facts and from the dry run's export problems (`export.no-geckolib-target`, `export.no-java-project-target` and their kin), so a version on which a kind cannot be exported is said before the move, with the kinds it concerns. If the app holds no runtime jar for a target, the move is still offered for pack-only mods and refused, with the reason, for the Fabric mod jar.

**D11. The developer side: two tools and a checklist.**

- `tools/diff-targets <older> <newer>`: pure, offline (Mojang's notes reach it only as stored candidate evidence, below), over two targets' vendored folders. Writes the generated change set (D2), a readable `CHANGES-draft.md`, and **candidates**: likely renames (one member removed and one added in the same registry with the same mcdoc shape or a near name), likely field moves, facts whose derived value changed. `new-target` (which may fetch) may store rename pairs read from Mojang's patch notes (ids only, never text) as evidence beside a candidate; the notes are sometimes wrong (snapshot 3 states the speleothem rename the wrong way round), so a pair is evidence and never a step. A candidate is never applied by a migration until a person confirms it in the curated file and the shape test passes.
- `tools/new-target`: makes `mc-<next>` from the newest target, or re-pins an existing one (`--repin <version>`): runs `sync-mcmeta`, `sync-mcdoc` and `sync-feature-order`, runs `diff-targets`, recomputes every fact that is derived from vendored data, drafts `engine-mod/versions/<mc>.properties` from Fabric's meta service (values marked "(verify at implementation)" until a person records them in `CHANGES.md`), and writes `VERIFY.md`: every hand-verified fact of the previous target with its date and source, to be re-read on the new version, and every test and golden to rerun.
- A list of **vanilla files that changed** between the two versions (paths and the kind of change only, from mcmeta's data and assets summaries; never file contents; structure `.nbt` files are left out, since all of them change every version with the data version) becomes a target fact, so a mod that replaces or adds to one of Minecraft's own files is told "Minecraft changed this one too".
- **The proof:** run on 26.3 against `26.4-snapshot-7`, the differ must find again, unaided, everything ADR 0037, its amendment and `mc-26.4/CHANGES.md` "What changed from 26.3" found by hand (the removed-id table to the member, the moved `rule_test` registry, `default_block`, `LargeSpeleothemConfig.base_block`; not the 26.4 key names, which no data holds). It must also find what the hand list missed: the 12 format changes, the `effect` and `test` command changes, `jukebox` `playlist_mode`, and the tag and sprite renames as candidates (`interpolated` to `upscale` as an ambiguous one). That is a test, kept.

**What stays manual, by design:** behaviour that changed in the game's code and not in its data; the runtime port (`engine-mod/src/mc/<mc>/` seams, Mixins, Fabric API changes), its GameTests and the parity fixtures; the Java project generator; Try it's and the terrain preview's agreement with the real game; GeckoLib and loader availability; every fact that was read with `javap` or measured on a server; the curated sentences and the confirmation of each rename. The tools list this work; they do not do it. No scheduled CI job watches for new versions (the user's rule: GitHub Actions sparingly): the main session runs `new-target --check` at each release cut.

**D12. What the user must check in the game is said, not implied.** Every report ends with a short list: start the game once on the new version with the mod; open or make a world (an old world is upgraded by Minecraft itself and cannot go back: the app's world backup of [ADR 0102](0102-world-backups-and-rename-warnings.md) is offered first); look at each thing named in part 2 and part 3; and each curated check that applies. The dry run proves that the files are valid for the new version, not that the game behaves the same; the report says that in one sentence.

**D13. Live view (the rule "Everything visible live", [ADR 0119](0119-live-worldgen-preview.md) D1).** This adds no kind. Its live views are:

- the report itself, which follows edits: the notice's counts before a move and the **After moving** list after it are recomputed as the project changes;
- **Before and after**: for each thing in part 2, its own live view drawn twice, from the project's lowered files on the old version and from the dry run's on the new one, side by side, with the lowered files' text difference under More options; worldgen things use the live world map's compare view with "before the move" in the place of vanilla.

Minecraft's own pictures and sounds in those views come from the user's installed jar of each version, as everywhere; where the newer jar is not installed the view uses its stand-ins and says so.

**D14. Old targets leave, their change sets stay.** When MSM stops building for a version, its target package shrinks to a migration-only record (id, version, change set; no vendored schemas), so a project made for it still opens to "This mod was made for Minecraft X, which this MCSuperMods no longer builds for" with the move offered through the chain of D3. How many versions are built for at once is the user's question 4 in the plan; nothing is dropped by this ADR.

**D15. Words.** "Move to Minecraft 26.4", "what changed", "what MCSuperMods changed for you", "what you need to change", "what your players need". Not "target", "migration" or "upgrade path" outside More options. "update", "upgrade", "new version", "port" and "26.4" find the action in search ([ADR 0124](0124-search-everything.md)). The AI helper reads the report through a tool and explains or fixes items; it never states a Minecraft change that is not in the report ([ADR 0125](0125-ai-helper-clarity.md)).

## Consequences

- Plugin API grows by one minor: `Target.previous`, `TargetFacts.changes`, optional detail on `MigrationChange`, the changed-files fact. Additive; plugins and the `migrateFrom` contract are unaffected. `packages/plugin-api/src/target.ts` and both `target.ts` files are single-owner files shared with Plans A and C; the waves are ordered around them.
- `packages/targets` gains a shared package with general code, which its guide forbade ("data only, plus small hooks"). The guide is reworded: version facts only in target packages, the migration engine beside them with no version fact in it, checked by `tools/check-deps`.
- The dry run loads a second schema context and validates and lowers a whole copy. B810 measured it: a cold worker answers in 3.0 to 4.0 s, a warm one in a median 0.12 s, so the 5 s budget holds (go); the worker stays alive once started. Memory: about 60 MB in the main process for a second Spyglass service (needed for the function checks; 0.4 s to start) and about 8 MB of heap in the renderer for the second schema context. The notice simply appears later on a slow machine.
- The checker treats `since="26.4"` fields as unknown on `26.4-snapshot-7` while MSM's schema index admits them, so the dry run reports false news there (`Unknown key "equip_sound"`); Spyglass must be given the release a snapshot belongs to before the report is trusted on a snapshot target.
- `tools/check-deps` changes (B813): the engine `@msm/target-migrate` gets its own exact entry in `layers.json` and its name joins `@msm/target-*`'s allowed list; the version-fact check takes the engine's folder back in (`isVersionCheckedPath` exempts all of `packages/targets/` today); its pattern matches `26.x` only and is widened beyond it.
- mcmeta's command report changed format in `26.4-snapshot-8` and the vendored Spyglass cannot read it; a `sync-mcmeta` adapter or a Spyglass update is needed before B826 re-pins 26.4.
- The change sets add vendored-derived data to the asar (27.2 of 32 MB today); B810 measured it (a change set is 2.5 to 9 KB gzipped for 26.3 to 26.4, 23 to 45 KB for a format-change step such as 26.2 to 26.3, negligible beside the 32 MB asar) and the generated file is gzipped as the other target data is (ADR 0123).
- Accuracy is bounded by upstream: mcmeta and vanilla-mcdoc describe data, not behaviour, and vanilla-mcdoc can lag a snapshot. The report's wording (D4, D12) carries that limit, and a target whose mcdoc is behind says so in its curated file.
- The saved copy and report live in the project's hidden `.msm/` folder: local to the machine, not shared with a team, skipped by exports and by `tools/check-project`'s content rules but counted by its size cap. The three-copies limit keeps it small.
- The 26.4 release re-pin (ROADMAP, was reserve B163) becomes the first real run of the tools and the system's proof.
- DESIGN §9 gains the upgrade system at acceptance; `docs/guide/targets.md` is rewritten around "Move to Minecraft …".

## Close (B827)

Closed by the orchestrator on 2026-12-10 (brief B827 of the batch Plain everywhere, [ADR 0148](0148-plain-everywhere.md) D7), checked against the DEVLOG entries of B810 to B826 and B831 and the commits on GitHub (the session's clone is shallow from 2026-12-03). The Version upgrades plan (briefs B810 to B839) is deleted; what it held that still matters is below, and its waves, owner rules and brief texts are history in the DEVLOG entries of 2026-11-25 and 2026-12-03. Everything but B826 shipped in **1.5.12** (published 2026-12-03); B826 changed only the tools and a spike folder. The guide is [Moving to a newer Minecraft](../guide/targets.md).

### What shipped, by brief

| Brief | What | Commit |
|---|---|---|
| (plan) | This ADR (Proposed) and the plan, B810 to B839 | `fb02d22e` |
| B810 | Spike: V1 to V20 measured (`docs/reference/spikes/b810/`); its sixteen changes folded into this ADR | `0ef50409`, `93950b7a` |
| B812 | Plugin API **1.29.0**: `Target.previous?`, `TargetFacts.changes?` (`TargetChangeSet`, `TargetChange` and its unions), `MigrationChange.details?` (`MigrationDetail`), `MigrationReport.inGameChecks?` and `reverses?`; `mc-26.4` sets `previous: 'mc-26.3'`; a chain test over every built-in target | `892b06d5` |
| B811 | `tools/diff-targets`: the generated change set from two targets' vendored data (registries by member overlap, mcdoc gated or by refs, commands normalised, block states, packs, rename candidates); 26.3 to 26.4-snapshot-7: 124 changes and 945 additions in 0.9 s, 3.5 KB gzipped | `df6808ef` |
| B815 | `@msm/core` `upgrade/`: `migrationChain`, `runChain`, `applyMigration`, `invert`, `problemKey`, `newProblems`, `matchChanges`, `buildUpgradeReport`, `openItems` (pure; no target imported) | `0710e588` |
| B814 | `tools/new-target` (`--from`, `--repin`, `--check`, `--dry-run`): copy, vendor, derived-fact diff, change set, Fabric drafts in `drafts/`, `VERIFY.md` | `b3226320` |
| B813 | `@msm/target-migrate` (steps `rename-id`, `drop`, `move`, `set`, `block-state`; the whole-string walk; the report-only token search; `inversePlan`), 26.4's `src/changes/` (generated and curated), `removed-ids.ts` a view of the merged set, `check-deps` entries and the version grep widened | `08addde6`, `805ead0f` |
| B816 | The dry run (`session/upgrade/dry-run.ts`), the kept copy and reports in `.msm/upgrades/` (`saved-report.ts`), moves through the chain, `check-project` on the same path | `d6446482` |
| B823 | The vanilla file index (`vendor/mcmeta/files.json`, blobless tree reads), the changed vanilla files list, plugin API **1.30.0** `TargetChangeSet.vanillaFiles?`, the part **Minecraft changed these too** | `d485086f` |
| B818 | The dialog as the report: six parts, **Move my mod to Minecraft X**, **Not now**, **What changed when I moved**; Things to fix's **After moving to Minecraft X** group; `sentences.ts` | `91d73bb2`, `56b4d7bf` |
| B822 | Upgrade notes for ejected Java projects (`@msm/exporters` `upgrade-notes.ts`), main's read-only scan `exports:scanJavaProject`, the part **If you exported a Java project** | `91d98f2d` |
| B817 | The notice: the status bar's mark, the Things to fix note with **See what changes** and **Not now**, Home's "Made for Minecraft X", the setting **Tell me about test versions of Minecraft** | `4af00835` |
| B819 | **See it before and after** (`components/upgrade/BeforeAfter.tsx`), the world map's compare slot (`compareWith`), `session.loweredElements`, B823's and B822's parts wired | `42ba64bf`, `0067423c` |
| B824 | `check-project --upgrade-report [--json] [--target]` and the community repository's line | `344f90e1` |
| B821 | **Mods in this pack**: one batched Modrinth call on **Check my mods** (`checkModrinthUpdates`, channel `msm:v1:modpacks:checkMods`), re-pins as the move's undo effect | `43b4b8db` |
| B820 | **Check on other versions** (and in the export dialogs' More options), moving back over saved moves one after another, the honest list without a record; B821 wired | `382fdc49`, `183587c9` |
| B831 | `sync-mcmeta`'s command report adapter (mcmeta's nested-argument format from `26.4-snapshot-8` back to the format the pinned Spyglass reads); the checker gates a snapshot target as its release (`releaseOfGameVersion`) | `3d30cc44`, `55124e99` |
| B825 | e2e `upgrade-path` and `targets-path`, the guide's **Moving to a newer Minecraft**, search words, the AI tool `upgrade_report` and topic `upgrade.ts` (prompt budget to 105,000, ADR 0125 D7), CHANGELOG | `eb7414b5` |
| B826 | Before the release only: `new-target` writes the vanilla files list on a re-pin; `--repin mc-26.4 --version 26.4-pre-3 --dry-run` reported in `docs/reference/spikes/b826/`; the coverage audit's 26.4 gaps | `79674d41`, `49308004`, `50bbcfac` |
| B827 | This close | |

Reserves **B828** (a migration-only record for a dropped target, D14), **B829** (Check all my mods on Home) and **B830** (a quick fix for projects moved before a migration was corrected, U13 below) did not run; B832 to B839 were never used. B828 waits for question 4 to drop a target; B829 and B830 run on the user's or the main session's word.

### Each decision as built

| Decision | Outcome | Briefs |
|---|---|---|
| D1 Automatic | As decided: noticed, prepared, one click, explained, fed by the tools; nothing moves without the button. | B816 to B818 |
| D2 Change sets | As decided: `previous` and `changes` on the target (plugin API 1.29.0), generated (`generated.json`, `generated.additions.json`, not bundled) and curated (`curated.ts`); `diff-targets --check` in the target's tests; Biome leaves the generated files alone. | B811 to B813 |
| D3 One engine | As decided, as `@msm/target-migrate` under `packages/targets/migrate/`. No 26.4 rename is applied: none is the same shape, so every confirmed rename is reported with its hint (F4). Field steps run before the id walk. | B813 |
| D4 The dry run | Amended as built: it runs in the renderer, not in a worker, and runs no exporter, so part 3 holds validation problems and the migration's own, not export problems (F1, F2). Problem identity is code, element, path and file. | B815, B816 |
| D5 The notice | As decided, with one addition: **Not now** puts off the note only; the status bar's mark stays, one click from the report. The dry run starts 400 ms after first paint when idle, not in a worker (F1). | B817 |
| D6 One action | As decided. The kept move is `.msm/upgrades/<from>-to-<to>-<date>/` with `project/` (only `msm.project.json` and `content/`), `migration.json`, `report.json` and `upgrade.json` (written last, with a sequence); three newest kept; the undo label "Move to Minecraft X". | B816, B818, B825 |
| D7 Both directions | As decided, and more: moving back runs over every saved move, newest first, so two moves saved one at a time are undone one after the other; without a record, confirmed `auto` renames are renamed back and every other change is listed, never invented back. | B815, B820 |
| D8 Ejected Java | As decided. Whether the Java was edited by hand is asked (nothing records it); main's scan mirrors the exporters' path rules, proved equal by a test (main imports no `@msm/*` code at run time, ADR 0007). | B822 |
| D9 Modpacks | As decided. A modpack is not a project (ADR 0046): the part finds the remembered packs that list the open project's folder; the re-pins ride on the move's undo step as a command effect (ADR 0045's mechanism). | B821 |
| D10 What players need | Amended as built: part 4 comes from the two targets' facts alone (nine rows); the export problems it was to read are not produced by the dry run (F2), so GeckoLib and the Java project are fact rows. | B815, B816 |
| D11 Developer tools | As decided; the proof test is kept (`tools/diff-targets` on the repository's own targets). The changed-files list is a fact on the change set (paths and kinds only). | B811, B814, B823, B826 |
| D12 In-game checks | As decided: the curated checks plus the standing `start-game`, `open-world` and `look-at-changes`, worded by the app. | B815, B818 |
| D13 Live view | As decided, with no seam: the after view is the same live view given the moved copy and the new version's reader; one pair at a time; worldgen through the map's **Before the move**. | B819 |
| D14 Old targets | Not exercised: no target has been dropped (reserve B828). | |
| D15 Words | As decided. "update my mod", "upgrade my mod", "newer minecraft", "move to minecraft", "move back" and each target's version find the move; bare "update" still finds the app's updater first and bare "upgrade" the smithing table (F15). | B825 |

### B810's answers as they held (V1 to V20)

The full answers and evidence are in [`docs/reference/spikes/b810/README.md`](../reference/spikes/b810/README.md).

| # | The spike said | As it held |
|---|---|---|
| V1 | A differ finds again every hand-found change, plus 12 format changes and 3 renames | Held: `diff-targets` gives the removed members of `REMOVED_IDS`, `MOVED_REGISTRIES` and `STILL_REGISTERED_ELSEWHERE` exactly, `default_block` and `base_block`; the speleothem, freeze tag and GUI sprite renames as candidates (B811). |
| V2 | Upstream follows a snapshot within hours; GeckoLib never builds snapshots | Held on 2026-12-03 (B826): Fabric Loader 0.20.1 and Fabric API `0.168.1+26.4` for `26.4-pre-3`, no Fabric GeckoLib build for any 26.4 test version. |
| V3 | One gated tree sees release steps; a re-pin needs the two-ref diff | Held, with a finding: `gated` and `refs` agree on snapshot-7 (B811), but vanilla-mcdoc edits four formats in place without a gate, which only the refs diff shows (F10). |
| V4 | 5 command nodes changed; the report's format changes at snapshot 8 | Held: B831's adapter reads the new format (all 2,474 nodes of `26.4-pre-1` equal but the 13 merged key types). |
| V5 | One block state property (`jukebox` `playlist_mode`) | Held (B811). |
| V6 | 97 % of ids are whole strings; one removed id in all 168 projects | Held: moving every example and fixture gives 31 elements updated and one problem (`interpolated` in `fixtures/worldgen-parity/mc-26.3`, B813); ids inside text are warned, never rewritten. |
| V7 | Name-and-shape candidates find most renames | Held for same-namespace renames; renames across namespaces, splits and merges (the 8 `command_argument_type` members on pre-3) are invisible to it (F9). |
| V8 | A changed-files list is cheap | Held: blobless tree reads in about a second a tag; 823 added, 26 removed, 5 moved, 319 changed on snapshot-7 (V8's 1,182 counted the root files and each move twice) (B823). |
| V9 | Go on 5 s: 3.0 to 4.0 s cold in a worker | Held without a worker: 629 ms cold and 103 ms warm for `all-kinds` (194 elements) in the app's session with the real Spyglass broker (B816, F1). |
| V10 | 8 MB for a second schema context, 60 MB for a second Spyglass; no lowered-set seam | Held (B816, B819). |
| V11 | Code, element and path are the key | Held; core adds the file (B815). |
| V12 | Validation problems and removed ids have their own checks; script ids, curated checks, modpack and Java items do not | Held: those items carry **Done** (B818). |
| V13 | Only renames invert exactly; `default_block` needs the saved value | Held: up and back equals the original; an element edited since keeps the user's value and is listed (B820). |
| V14 | A chain equals two moves | Held over stand-in targets (B815, B820). |
| V15 | A copy of `msm.project.json` and `content/` is enough | Held (B816). |
| V16 | Nothing records an eject | Held: the question is asked (B822). |
| V17 | One batched Modrinth call | Held (B821); **Update mods** still makes two calls a mod (F14). |
| V18 | `packages/targets/migrate/` with its own `layers.json` entry | Held (B813). |
| V19 | A change set is 2.5 to 9 KB gzipped | Held for the asar; in first paint the 26.4 change set costs 31.8 kB and the vanilla files list 63 kB as static imports (F3). |
| V20 | 106 facts: 30 derived, 49 by hand | Held as `VERIFY.md`'s classes; `blocks.soundTypes` is classed by hand though a test derives it (F11). |

### B826's dry run on 26.4-pre-3, and what the release re-pin still needs

`tools/new-target --repin mc-26.4 --version 26.4-pre-3 --dry-run` on 2026-12-03 (13 s, exit 0; [`docs/reference/spikes/b826/README.md`](../reference/spikes/b826/README.md)): six derived facts change (version, data version 5127 to 5133, data pack 126.0 to 128.2, resource pack 102.0 to 104.0, both refs); the change set from 26.3 grows from 124 to 162 changes (44 manual), the additions from 945 to 1,028, the vanilla files list to 866 added, 28 removed, 4 moved, 333 changed; the target tests 13 of 168 and the aggregator's 5 of 88 fail as a re-pin without `target.ts` edits expects; every plugin and exporter suite passes but one test. The report a 26.3 project gets is the same on pre-3 as on snapshot-7 for all 167 moves; all 146 examples need nothing. `packages/targets/mc-26.4` was not re-pinned: 26.4 is not released (plan question 6).

At the release, as the README's section 10 lists (the re-pin is its own batch, [ADR 0148](0148-plain-everywhere.md) question 3):

1. `--check`, then `--repin mc-26.4 --version 26.4`; `channel: 'release'` set in `target.ts` by hand and the range drafted as `~26.4`.
2. In `target.ts`: the identity facts, `particles.withOptions` (22 to 24), `blocks.soundTypes` (137 to 138), `commands.argumentTypes` mapped to the new registry names, with `packages/targets/all`'s test reading the tree through the adapter's inverse and the `keyOnly` test rewritten.
3. In `curated.ts`: the eight `command_argument_type` removals as `none`, `context_key_set/command` with a sentence and hint, the text component changes folded into one `Keybind` entry, sentences for `current_down.radius` and `EquipmentPredicateSlot`.
4. The tests typed to snapshot-7 (`mcmeta`, `target`, `changes`, `migrate`, `validate-loot`, `games.test.ts`'s `minecraft:command` loot table, `java-upgrade-notes.test.ts`'s planted id).
5. `drafts/engine-mod.properties` to `engine-mod/versions/26.4.properties` after reading Fabric API's release build on Modrinth; the runtime's key-only command arguments; both Gradle variants, the GameTests, `run-fabric-server` and the parity fixtures (`worldgen-parity` for the seven changed vanilla noise settings).
6. Goldens where the pack formats appear, the `examples/` mirror, and `check-project --upgrade-report` again.
7. Coverage: `dispense_behavior` and `command_suggestion_type` (in `docs/COVERAGE-AUDIT.md`).

### The plan's facts about the code before it (U1 to U14), as they ended

U1 (`MigrationChange` with no detail) is answered by 1.29.0's optional fields; U2 (the hand-written 26.4 migration) by the engine over the change set; U3 and U4 (one hop, a thin dialog) by B816 and B818; U5 (nothing notices) by B817; U6 (`check-project` the only dry run) by the shared path; U7 (no differ) by B811 and B814; U8 (one mcdoc tree) held with V3's finding; U9 (hand facts with no checklist) by `VERIFY.md`; U10 (the runtime per version) unchanged; U11 (per-version gaps shown only at export) partly: part 4 states them from facts; U12 (modpacks) by B821; **U13** (a project moved before a migration fix keeps the old field) stays open as reserve B830; U14 (sizes) is superseded by the budgets in the root `CLAUDE.md`.

### Limits, as found (the plan's section 7)

All seven are said in the guide's **Moving to a newer Minecraft** (five under "What the report cannot know", the world under "Moving back", test versions under "The versions MCSuperMods knows"):

1. The report is about files and formats; behaviour needs one play on the new version. Held.
2. "Does not touch your mod" is about the data MCSuperMods holds. Held: the report's last line counts by area.
3. A world opened in a newer Minecraft cannot go back; the mod can. Held.
4. Scripts are searched for ids that went away and are not rewritten. Held (`target.removed-id-in-text`, a warning).
5. An ejected Java project is the user's: notes, no changes. Held (the scan reads only; the hash is the same after).
6. A test version can change every week. Held: the notice for a test version waits for **Tell me about test versions of Minecraft**; a 26.3 mod is told nothing about 26.4 while 26.4 is a snapshot target and the setting is off.
7. Minecraft's own pictures and sounds in Before and after need that version installed. Held: stand-ins are said on the side that is not set up.

Found beside them: export-only problems show after the move, not in the report (F2); a modpack mod Modrinth leaves out of its answer counts as "no build"; a move made before MSM kept records moves back with a list, not in full; `.msm/upgrades/` is local to the machine, not shared with a team.

### Notes from implementation worth keeping

- **Hashes.** The engine's `dataHash` (canonical JSON, cyrb53, 14 hex digits) differs from core's `elementDataHash`; `runChain` rewrites every `afterHash` with core's, so core's is the one saved and checked.
- **Order.** Field steps run before the id walk, forward and inverse, so a removed id is reported where it stands after a move and nothing inside a dropped value is reported. A change that both moves a field and renames an id inside it would need the order revisited.
- **No worker, no new channel** (B816): a worker would carry its own session, plugins, exporters and targets (about 5 MB) and could not reach the vendored data and the function checker without relaying them; `.msm/upgrades/` is read and written through the project file system, as `.msm/exported-ids.json` is.
- **The seams.** `session.upgradeReport(targetId, { signal })` gives `UpgradeDryRun` (cached per target and project state; an edit rejects a running one with `DryRunCancelled('stale')`); apply with `session.upgradeTarget(id, dry.migration, { upgradeReport, effects })`; `savedUpgradeReports()`, `openUpgradeItems()` (synchronous, live), `setUpgradeItemTicked()`; the dialog's `extras(targetId, move, { choose })` (`lead`, `after`, `doneExtra`) and `shownReport`; `session.loweredElements(project, targetId)`.
- **Third-party targets.** `toTargetFacts` carries `changes` and `previous`; the AI helper's `target_facts` leaves `changes` out.
- **Layers.** The app and exporters may not import `@msm/target-migrate`; the Java notes use `@msm/core`'s `matchChanges` with the engine's token pattern.
- **The command report adapter** (B831), not a Spyglass update: `@spyglassmc/java-edition` 0.3.71 and later read the new format but gate their own migration by data pack format through mcmeta's version list, which the offline service does not load, and the update would move four pinned packages (ADR 0017). The vendored data stays in one format; `SOURCE.json` records `commands` when a report was converted.
- **Patch releases** (main session, 2026-11-25): a patch release `x.y.z` re-pins its line's target rather than making a new target; `--check` does not suggest `--repin` for one yet (F16).
- **Drafts** live in the target's `drafts/`, never in `engine-mod/versions/`, so a re-pin cannot overwrite verified values that Gradle and `check-deps` read.

### Findings

- **F1** The dry run runs in the renderer, cancellable and cached, not in a worker (D4, D5 amended). Within budget: 75 to 629 ms cold and 12 to 138 ms warm over the largest examples (B816).
- **F2** The dry run validates and lowers but runs no exporter, so part 3 lists no export problem and part 4 no export row; a kind that cannot be exported on the new version shows after the move. Running the exporters needs the runtime and GeckoLib jars (D4, D10 amended).
- **F3** The 26.4 change set (31.8 kB) and its vanilla files list (63 kB) are static imports in first paint, since `migrateFrom` needs the set synchronously; a lazy `Target.loadVanillaFiles?()` is the fallback if first paint nears its stop line.
- **F4** No rename of 26.4 is applied: the speleothem, `interpolated`, the freeze tag and four GUI sprites are confirmed but none is the same shape, so each is reported with its hint.
- **F5** The only projects that need anything on 26.4 are `fixtures/worldgen-parity/mc-26.3` (`interpolated`) and `fixtures/sim-parity/project`; all 146 examples need nothing since B831.
- **F6** The checker treated `since="26.4"` fields as unknown on a snapshot target; B831 gives Spyglass the release a snapshot belongs to, and the games tests' excuses for it are gone.
- **F7** `new-target` drafts the newest `+<line>` Fabric API build, right only for the newest test version; it should read the build's own Minecraft version.
- **F8** One nested enum change (`Keybind`) is reported as seven manual changes, once at every type that reaches it; the differ should report it once.
- **F9** Renames across namespaces, splits and merges (the 8 `command_argument_type` members) are invisible to the candidate finder; B831's tables know them.
- **F10** vanilla-mcdoc edits some formats in place without a version gate; the gated step sees the new shape on both sides, and only the refs diff from the old pin shows them.
- **F11** `VERIFY.md` flags rows by short words (`tag`, `type`, `version`); `blocks.soundTypes` is classed by hand; `fixtures/sample-plugin` is listed as a parity fixture; `@msm/terrain` and `@msm/sim` are not listed when noise settings change.
- **F12** On the release the `commands.argumentTypes` fact and the `keyOnly` test break; what the runtime and the Java generator do with the merged key argument types is (verify at implementation).
- **F13** `26.4-pre-3` removes the loot context set `command`; a games test writes it, and `@msm/sim` uses `minecraft:command` as its own predicate context name.
- **F14** **Update mods** in the Modpacks dialog still makes two requests a mod; it could use `checkMods`.
- **F15** Search: bare "update" finds the app's updater first and bare "upgrade" the smithing table; a whole phrase of a command's words could count like a whole title.
- **F16** `new-target --check` should suggest `--repin` for a patch release.
- **F17** The six questions of the plan were never put to the user; work went ahead on their defaults (below).

### Vetoable defaults (the plan's questions, on their defaults)

1. Only releases are announced; **Tell me about test versions of Minecraft** (off) turns on test versions.
2. A copy of the mod is kept in `.msm/upgrades/` at each move, the three newest.
3. Never by itself: no "always move my mods" setting.
4. When 26.4 is released: the newest release, the release before it and the next version's test builds. **Applied 2026-12-11** ([ADR 0149](0149-minecraft-26-4-release.md), close B1217): 26.4 and 26.3 are both release targets, with no 26.5 test build yet; ADR 0037 D1 is marked applied.
5. Modrinth is asked only on **Check my mods**.
6. 26.4 is re-pinned with the new tool at its release, then becomes the version new mods start on; before it, only reports (B826). **Applied 2026-12-11** ([ADR 0149](0149-minecraft-26-4-release.md), close B1217): `--repin mc-26.4 --version 26.4` by B1210 after B1209 fixed F7 to F11, F13 and F16; F12 by B1210 and B1211, F14 by B1213, F15 by B1216; new mods start on 26.4, and every 26.3 mod gets the upgrade notice.

## Status

**Accepted with findings at close B827 (2026-12-10)**: briefs B810 to B826 and B831 (B826 its before-the-release half only); reserves B828 to B830 not run, B832 to B839 never used; findings F1 to F17 and each decision as built in "Close (B827)" above. D4, D5 and D10 are amended as built (F1, F2). The Version upgrades plan is deleted; its facts U1 to U14, limits, notes and the spike's answers as they held are above. The six questions of the plan are vetoable defaults (above). Shipped in 1.5.12; awaiting the user's checks and answers (`docs/HANDOFF.md` "Waiting on the user"). The 26.4 release re-pin is the system's first real run, a batch of its own when Minecraft 26.4 is released ([ADR 0148](0148-plain-everywhere.md) question 3).

Earlier: **findings (2026-11-25):** the B810 spike's answers V1 to V20 and its 16 requested changes were folded in above; evidence in [`docs/reference/spikes/b810/README.md`](../reference/spikes/b810/README.md). ADR 0037's "the 26.3 data formats are unchanged" was wrong (12 format changes, finding added there). **Proposed (2026-11-25)** with the plan (B810 to B839, spike B810 first) and six questions for the user, with defaults; the spike and wave V1 did not wait for them.
