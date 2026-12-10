# ADR 0148: Plain everywhere: one mode finished, the coverage audit made true, and the open plans closed

Drafted by the orchestrator on 2026-12-10, after the Redstone follow-ups closed at B1188 and 1.5.30 was cut, when ROADMAP had no batch queued. The user's standing words are "keep going and publishing", "keep going and start the next batch after publishing" and "do all the recommended", with the golden rules of the root `CLAUDE.md` (vanilla parity; everything visible live). The plan (briefs B1192 to B1205 with the main session's B827; reserves B1206 to B1208) was folded into "Close (B1205)" below and deleted at the close.

**Status: Accepted with findings at close B1205 (2026-12-10).** See "Close (B1205)" at the end.

## Context

Three plans are still open in `docs/` and two of them have nothing left but their close:

- **The Game and map Studio plan** (folded into ADR 0132 and deleted at B827): all four batches closed ([ADR 0132](0132-game-and-map-studio.md) batches 1 to 3, [ADR 0138](0138-redstone-signal-engine.md) for batch 4, B912, 2026-12-06). What is left in the file is its notes from implementation (section 11) and the approved mock-up in words (section 12), not yet folded into ADR 0132.
- **The Version upgrades plan** (folded into ADR 0136 and deleted at B827): B810 to B826 and B831 ran (DEVLOG 2026-11-25 to 2026-12-03); the close **B827** never ran, so [ADR 0136](0136-version-upgrades-noticed-moved-and-explained.md) is still Proposed and ROADMAP "Version upgrades" has every box unticked. The 26.4 re-pin waits on Minecraft 26.4's release (B826's report, `docs/reference/spikes/b826/README.md`, section 10).
- **The one-mode plan** (the fixes after 1.5.8; folded into [ADR 0130](0130-one-mode-more-options.md) "From the plan" and deleted at B1205; [ADR 0131](0131-one-toolbar-row-and-settings-over-dialogs.md); briefs B700 to B716): B701, B702, B703, B705, B711, B713, B714 and B716 ran, with the live views briefs B641 to B645. **B704, B706, B707, B708, B709, B710 and B715 never ran** (no DEVLOG entry, no commit). The code at `38dadcd8` shows what they would have changed:
  - The worldgen Studios (`app/src/renderer/src/studios/worldgen/studios.tsx`) and the structures Studios (`studios/structures/studios.tsx`) give no `common` list (`StudioEntry.common`, `studios/types.ts` line 85), so every section's every field is in the main area.
  - **The schema form labels every field with its raw key** (`forms/StructEditor.tsx` line 135, `label={field.key}`): every kind without a Studio (advancements, loot tables, predicates, item modifiers, damage types, enchantments, fonts, dialogs and 30 more data kinds) shows `min_inclusive`, `asset_id`, `message_id` to a beginner. It is the largest surface ADR 0130 left unswept.
  - The Recipe, Structure and Template pool Studios keep their own **Every setting** switches (`RecipeStudio.tsx` line 70, `StructureStudio.tsx` line 178, `TemplatePoolStudio.tsx` line 77) beside the shared one; Pack settings shows the target id in code (`PackSettings.tsx` line 21).
  - **Add** (`components/NewElementDialog.tsx`) asks for an id: the name field's placeholder is `ruby_block` (line 383) and its hint "Lower-case letters, digits, "_", "-", "." and "/"." (line 386); the namespace and the id line are already under More options. Its `Modal` has two widths (`wide` 560, else 380; ADR 0143 F3), not ADR 0143 D17's three.
  - Rule book, Script and Function frames were never swept (`docs/ONE-MODE-AUDIT.md` "Not split yet").
  - Search's four misses remain (`docs/reference/search-golden-report.md` lines 186 to 190: "how do rules work", "how do I make a game", "how do I make a machine", "tp to spawn").
  - Leftovers named by the briefs that ran: the Vanilla block rules' live view names sounds, drops and Try it's blocks by id (`app/test/components/studios/blocks-items/plain-split.test.tsx` line 282, `KNOWN_LEAKS`); messages after an export show a path and "Fabric API" (`App.tsx` line 1531); and ADR 0143's named follow-up **B1073** (eleven small targets, five ids and four cut names without a `title`, listed in `docs/reference/ui-polish/AUDIT.md` "After U3") with its F5 (Set up Minecraft folder opens Settings at Game locations, not Vanilla assets) and F7 ("Loading the test area…" with no ground of its own, `tryit/render/TryItCanvas.tsx` line 1225).
- **`docs/COVERAGE-AUDIT.md` section 1 is stale.** Its table still says "No kind" for mob variants, instruments and trial spawners, "No" for atlases, fonts, particle definitions, potions and particle types, "Not registered" for sound events, "Covered by plan" for throwables and effects, and "26.3 only, no scripts" for the eject; each was closed by an ADR (0063, 0064, 0080, 0056, 0055, 0142) whose note sits in section 3 while the table was never rewritten. A future orchestrator reading the table plans gaps that are not there. A walk of each target's vendored file list (`packages/targets/mc-26.3/vendor/mcmeta/files.json`) against the built-in plugins' kinds at `38dadcd8` finds **one** data folder without a kind, `wolf_sound_variant`, and nothing that stops the next target's new folders from going unnoticed (B826 found 26.4's `dispense_behavior` by hand).
- **Two real vanilla gaps, both small:**
  - `wolf_sound_variant` is left out (`packages/plugins/datapack/src/kinds/generic.ts` line 41; ADR 0064 D5): the vendored vanilla-mcdoc (`vendor/vanilla-mcdoc/SOURCE.json` ref `0ca060a4`, fetched 2026-11-04) has no `step_sound` in `WolfSounds`, which the 26.3 server requires, and `@msm/schemas`' merge lets vanilla win every clash (`packages/schemas/src/msm/symbols.ts` lines 284 to 302), so MSM's own mcdoc cannot add a field to a vanilla struct.
  - **A project fluid's cauldron is drawn untinted** (ADR 0112 limit N17, ADR 0108 D2): `MsmRuntimeClient` registers tints only for tinted leaves (`engine-mod/src/main/java/dev/mcsupermods/runtime/client/MsmRuntimeClient.java` line 56); `MsmCauldronBlock` gets none, so a red syrup cauldron shows the still picture's own colours. The 26.3 eject's client entry (`packages/targets/mc-26.3/src/java-project/client.ts`) mirrors the same gap.

Not taken here, each for a reason: the 26.4 re-pin (Minecraft 26.4 is at release candidate stage on minecraft.net, release date not confirmed (verify at implementation); it is its own batch when it ships, plan question 3); NeoForge (ROADMAP "Other loaders and servers": its own plan with a spike); brain code, custom attributes and new enchantment effect types (not makeable from vanilla's data, so not parity gaps); the reserves of closed batches (on the user's word).

## Decision

### D1. One mode is finished in this batch

Every Studio that has sections gets a `common` list and its default view passes `expectPlain` (`app/test/components/plain-sweep.ts`): Biome, Placed feature, Tree and Dimension type (B1193); Recipe, Tag, Names and translations and Pack settings (B1194); Structure and Template pool (B1197). The Recipe, Structure and Template pool Studios lose their own **Every setting** switch for the shared one ([ADR 0130](0130-one-mode-more-options.md) D3). Rule book, Script and Function have their frames swept; Script and Function stay as their editors (ADR 0130 D4) and move to a "by decision" table in `docs/ONE-MODE-AUDIT.md` (B1199). After the close the audit's "Not split yet" table holds only kinds without a Studio, which D2 makes plain without a common list.

### D2. The schema form speaks in words where the view is plain

Where `usePlain()` is true (the main area of a kind without a Studio), a field's label is words made from its key by one function (`forms/field-words.ts`: `min_inclusive` reads "Min inclusive", with a short table of the schema's common abbreviations and Minecraft terms), its help is the mcdoc's own description where it has one, enum values show as words, and id fields show names through the Studios' plain id path with the id in the field's More options. Inside an open **More options** and in **Every setting** the labels stay as the schema writes them, so experts still search by key. Pointers, test ids and the form's behaviour do not change (B1195).

### D3. Add asks for a name

**Add** asks what to add and its **name** in words ("Ruby block"); the id is made from the name (lower case, spaces to `_`, other characters dropped, a number added on a clash) and shown with its editable field only under More options, beside the namespace, which is already there. The old test ids (`new-element-name`, `new-element-namespace`, `new-element-id`) keep their meaning: `new-element-name` is the name, and a new `new-element-id-field` is the id field. The display name goes into the element's language entry where the template has one, as the Creator's flows do. `Modal` gains ADR 0143 D17's medium width and the three export dialogs that use it take it (B1198).

### D4. The coverage audit is checked, not remembered

A tool, `tools/coverage-check/`, lists for each target every folder under `data/minecraft/` and `assets/minecraft/` of its vendored `files.json` and every data-driven registry of its `registries.json`, and matches them to the kinds the built-in plugins contribute (`app/src/renderer/src/plugins/built-in.ts`, as `tools/check-project` loads them). Each unmatched one needs a line in `tools/coverage-check/reasons.json` saying why (`cut` with the ADR, `waits` with what it waits on, `code-only` for a registry vanilla fills only from code, `covered-by` naming the kind that writes it). It runs in `@msm/tools`' tests, so a new target (`tools/new-target`) or a re-pin whose game has a new folder fails until a kind or a reason is added. `docs/COVERAGE-AUDIT.md` section 1 is rewritten from its output and the ADRs, and the section says it is checked by the tool (B1192).

### D5. Vanilla-mcdoc's lag is corrected by a named table, not a fork

`@msm/schemas` applies a short table of field corrections to the vanilla symbols after parsing (`packages/schemas/src/msm/vanilla-corrections.ts`): each entry names the struct path, the field and its type, the evidence (the game's own files fail without it on a named target) and a version gate written as vanilla-mcdoc writes its own (`since`), so no version fact is added outside `packages/targets`. A test fails when the vendored symbols already have the field, so the entry is removed at the next mcdoc sync. The first entry is `step_sound` in `WolfSounds` and `OptionalWolfSounds` (verify at implementation which target needs it; 26.3 does, ADR 0064 D5), and **`wolf_sound_variant` returns as a generic data kind** with the cat's sound variant live view (Play per sound, grown-up and baby), a template, an example and its search words (B1201).

### D6. A project cauldron is drawn in its fluid's colour

The runtime's client entry registers each project cauldron block with Fabric's `BlockColorRegistry` as a constant tint of its fluid's `tint` (full alpha, as tinted leaves are), and the 26.3 eject's client entry does the same. The lowered cauldron models keep vanilla's templates when their content face carries a tint index (verify at implementation against the user's jar on both targets); if a template does not, the lowering writes the content face with `tintindex: 0` itself. A client GameTest reads the content's pixel colour on both targets (B1196). Limit N17 is closed.

### D7. The open plans are closed

The main session runs **B827** (Version upgrades' own close id) in the first wave: ADR 0136 accepted with findings (what shipped by brief, B810's answers V1 to V20 as they held, B826's dry run, the 26.4 re-pin left to the release, reserves B828 to B830 not run), the Version upgrades plan folded into it and deleted, ROADMAP "Version upgrades" ticked. In the same step the Game and map Studio plan's sections 11 and 12 (notes from implementation, the approved mock-up in words) are folded into ADR 0132 and the plan deleted. (Done at B827, 2026-12-10.) At this batch's close (B1205) the one-mode plan is folded into ADR 0131 and deleted with this plan, so no plan is open in `docs/` after it. (As built: its record went into ADR 0130 "From the plan", the ADR its own close step named, with a pointer from ADR 0131.)

### D8. Search finds the page, not a deep list

Guide entries carry their heading depth, and ranking prefers a shallower heading when two guide entries match about as well (a signal in `packages/search/src/rank/`, not a case for one query); "tp" is a same-word of teleport. The four misses are first on every configuration and the golden first rate does not fall (B1202).

### D9. Budgets

First paint at most +4,000 bytes over the batch's base (measured base 5,625,148 bytes at B1187; ceiling 5,629,148; stop line 5,767,168), shared by brief (the shares are in "Close (B1205)"); the renderer at most +40 KB, all lazy (stop line 22,858,956 bytes); `app.asar` at most +80 KB (stop line 34,603,008 bytes); the AI prompt stays at 110,300 characters by rewording, a raise only at the close and recorded in [ADR 0125](0125-ai-helper-clarity.md) D7; the search's first rate not below its base (97.92 %); one new e2e spec file.

### Vetoable defaults

1. Add asks only for a name; the id is made from it and edited under More options (D3).
2. Every setting keeps the schema's own keys inside More options (D2).
3. Words from keys come from one function with a short table, not a hand-written label for every field of every kind (D2); a kind that needs better words gets a Studio later.
4. Script and Function stay editors; only their frames are plain (D1, ADR 0130 D4).
5. A field correction to vanilla-mcdoc is allowed only with the game's own files as evidence and a test that removes it at the next sync (D5).
6. The coverage tool fails the tools' tests on an unexplained folder rather than warning (D4).
7. "Fabric API" in messages reads "Fabric's mod library", as the instance card already says (`components/instances/words.ts` line 88).

## Consequences

- The default view of every Studio and of every kind without one is plain; `docs/ONE-MODE-AUDIT.md` loses its "Not split yet" table but for the "by decision" rows, and its "Surfaces not swept yet" list is checked again at the close (the asset list and Problems were made plain by B703 and B1066).
- New kinds after this batch either have a Studio with a `common` list or inherit D2's words; a brief adding a kind says which.
- `docs/COVERAGE-AUDIT.md` section 1 can be trusted as a list of gaps; the next target's new folders are found by a failing test, not by a dry run read by hand.
- 132 kinds after B1201; library examples 318.
- Plans in `docs/` after the close: none.

## Status

Proposed (2026-12-10); the waves E0 to E5 ran on the user's standing word. **Accepted with findings at close B1205 (2026-12-10)**, below. The user's four questions are recorded as vetoable defaults, not answers.

## Close (B1205)

Closed by the orchestrator on 2026-12-10 at `56d03b23`, docs only. Waves E0 to E4 ran the same day; the reserves **B1206** (What happened in plain words, ADR 0143 F8), **B1207** (the game type sentences in one place, ADR 0143 F1) and **B1208** (plugins' settings pages listed by name in Settings, ADR 0143 F10) were not run and wait on the user's or the main session's word. Everything below is unreleased: it goes into **1.5.31**, which the main session cuts after this close.

### What shipped, by brief

| Brief | Wave | Commit | What |
|---|---|---|---|
| Planning | | `deeb505b` | This ADR proposed, the plan, ROADMAP section, HANDOFF state line |
| B827 | E0 | `c147732a` | Version upgrades closed ([ADR 0136](0136-version-upgrades-noticed-moved-and-explained.md) accepted with findings); the Game and map Studio plan folded into [ADR 0132](0132-game-and-map-studio.md) and deleted |
| B1192 | E1 | `0338489a` | `tools/coverage-check` (folders and registries of each target matched to kinds, `reasons.json`, a test in `@msm/tools`); `docs/COVERAGE-AUDIT.md` section 1 rewritten from its output (D4) |
| B1196 | E1 | `51898ad2` | A project cauldron in its fluid's colour in the mod and the 26.3 eject; a client GameTest at each level on both versions (D6) |
| B1195 | E1 | `603bcb5a` | The schema form in words where the view is plain (`forms/field-words.ts`; D2) |
| B1194 | E1 | `7e848c59` | Recipe, Tag, Names and translations and Pack settings split; Recipe's own Every setting switch gone; the language, pack and tag Studios lazy (D1) |
| B1193 | E1 | `f6619d33` | Biome, Placed feature, Tree and Dimension type split with an **On the map** section each; the first three lazy (D1) |
| 1.5.30 | | `f8e69030` | The release commit between the waves (the building test's column check) |
| B1197 | E2 | `cffd7c3e` | Structure and Template pool split; their own Every setting switches gone (D1) |
| B1198 | E2 | `346aeeab` | **Add to your mod** asks for a name; the id made from it under More options; `Modal`'s three widths (D3) |
| B1200 | E2 | `5cb0947b` | ADR 0143's named follow-up B1073: small targets at 24 px, the texture warning in words, My things' names with a `title` |
| B1199 | E2 | `6607f89f` | The Rule book's commands in words; the Script Studio's frame plain; sweeps over every library book, script and function (D1) |
| B1201 | E2 | `d21bb895`, `0e8ff23f` | `wolf_sound_variant` back as a generic data kind over `packages/schemas/src/msm/vanilla-corrections.ts`; the AI words at merge (D5) |
| B1203 | E3 | `9e14ad52` | The Vanilla block rules view by name; messages after an export, install, Test in Minecraft and modpack test without paths and with **Show in folder**; every Set up Minecraft folder at Vanilla assets (ADR 0143 F5); the loading line on a scrim (F7) |
| map-rc | E3 | `7e3233c2` | The live map's edit budget: Home's land stills made only while someone waits for them (finding F3) |
| B1202 | E3 | `0910d9f9`, `f0949bab` | Search's four misses (D8); "trigger" a near word of a rule, measured by B1202 and applied at merge |
| e2e at merge | E3 | `ff85be6a` | `live-views-data-path` and `plugins-path` find the schema form's fields by their plain labels (finding F4) |
| B1204 | E4 | `56d03b23` | e2e `plain-everywhere-path`, the guide, four golden queries, the changelog's `[Unreleased]`, the AI words |
| B1205 | E5 | this commit | This close |

### Each decision as built

- **D1 One mode finished.** Split, with a `common` list and a sweep test each: Biome (Climate, Colours, Features, Spawns, On the map; Carvers in More options), Placed feature (Feature, Placement modifiers, Used in, On the map), Tree (Trunk, Leaves, Below the trunk, On the map; Decorators in More options), Dimension type (Sky, Light, Time, Rules, Height, On the map; Spawning in More options) by B1193; Recipe (the grid, ingredients or cooking, and Result common; Recipe book in More options), Tag (**What is in it** by name with pictures, Everything in it), Names and translations (**Names in English (US)**, by thing), Pack settings (**About the pack**, **Made for**) by B1194; Structure (Chests and containers, Command blocks, Redstone in this building, Try a processor list on it) and Template pool (See it assembled first) by B1197. The Recipe, Structure and Template pool Studios lost their own Every setting switches for the shared one. The Rule book has no sections, so it has no `common` list: its default view passes the sweep over all 16 library books with a Run a command step said in words ("run a command that moves …") and the command line under the card's More options (B1199). Script's frame is plain (its name as heading, "When: …", "Action: …", the id and typings under More options); Function's frame already passed over every library function. Both are "by decision" in `docs/ONE-MODE-AUDIT.md` (ADR 0130 D4). A kind without a Studio also gets `PlainThingsContext`, so its id fields pick by name (B1194). The worldgen, language, pack and tag Studios went lazy to stay inside their shares (finding F1).
- **D2 The schema form in words** as written, with three choices of B1195: `min` and `max` read "Minimum" and "Maximum" (so `min_inclusive` reads "Minimum inclusive", not the example "Min inclusive"); `aria-label`s read the words in the plain view; a plain string the schema does not mark as an id stays a text field. The help line is the mcdoc description's first paragraph, left out while it still holds a key or code; a raw JSON part says "This part is changed as raw text, under More options." Inside More options and in Every setting the keys are unchanged.
- **D3 Add asks for a name** as written, titled **Add to your mod**, placeholder "Ruby block", no rule line. A clash is any element of the open mod with the same id, of any kind (the session refuses duplicate ids across kinds); a template's own default name (`en_us`, `tick`, `sounds`) is never numbered. The shown name is written where the template's data has a `display_name` (as the Creator's flows write it), not into a language entry. `Modal` takes `size` small, medium or wide (440, 640, 1,200 px through `DialogContent`); dialogs that passed no width now open at 440 px (was 380) and the old `wide` at 640 (was 560); the three export dialogs take medium.
- **D4 The coverage check** as written. A folder counts as matched when a `minecraft:` kind lowered once with its new-element data on that target writes a file in it; a registry when any kind names it. The registries checked are those with a data folder, those a tag registry tags and those a kind names; the other code-only registries stay in section 1.3. After B1201: 26.3 has 7 entries with a reason (5 `covered-by`, 2 `code-only`), 26.4 has 11 (7 `covered-by`, 2 `code-only`, 2 `waits`: the block sound set tag folder and registry for the re-pin); no `cut`.
- **D5 The named correction** as written. The table is applied in `mergeMsmSymbols` before the merge, so forms, the export gate and the AI helper all see it; its two entries add `step_sound` (`#[since="26.1"]`; 1.21.11 has none, every 26.3 and 26.4-snapshot-7 file has it) to `WolfSounds` (required) and `OptionalWolfSounds`. Upstream vanilla-mcdoc's `main` still lacked the field on 2026-12-10. With it, `tools/diff-targets` adds two `field-madeOptional` lines to 26.4's change set. The 7 vanilla files of each jar pass `validateJson`; the example's data pack loads on both servers, and the same pack without `step_sound` stops 26.3 with `Errors in registry minecraft:wolf_sound_variant`. Template **Wolf sounds**, example **Wolf sound variant**, the sidebar group **Wolf sounds**, search words and the sound variant live view.
- **D6 The cauldron's colour** as written, without a lowering change: vanilla's `template_cauldron_level1`, `_level2` and `_full` already carry `tintindex: 0` on the content face on both targets. `MsmCauldrons.tintedCauldrons()` feeds `MsmRuntimeClient`'s `BlockColorRegistry` line; the 26.3 eject looks each cauldron up by id in `context.clientInit` (a taken id leaves it unregistered). The check rides in `MsmFluidClientGameTest` with a test fluid `tinted_pot` at levels 1 to 3. ADR 0112 limit N17 is lifted for single fluids (still no mixtures).
- **D7 The open plans closed**: B827 for two; this close folds the one-mode plan into ADR 0130 "From the plan" (ADR 0131 points there) and this plan into this section. No plan is open in `docs/`.
- **D8 Search finds the page**, as built: guide entries carry their heading level as `depth` (`SearchEntry.depth`), and `shallowFirst` (`rank/signals.ts`, `DEPTH_STEP` 0.88 in `weights.ts`) decides **only between guide entries**: the shallower of two is put first, among the places guide entries already hold, while it scores at least 0.88 of the deeper one per level, so no other result moves (as a factor on every entry, 0.95 a level, it moved "my style" below a flow). Besides depth: a question's intent word counts in title bonuses where the title says it ("Make a game"); a vocabulary phrase is read whole ("send to" no longer reaches every "sends"); a slang word's meaning gives the exact title bonus to a title that is wholly its meaning ("tp", already slang in the Rules vocabulary, finds the step Teleport); and "trigger" and "triggers" moved from same to near words of a rule (`packages/plugins/rules/src/search/words.ts`), which put "how do rules work" first. Before: 4th, outside the top five, 2nd and 3rd on all eight configurations; after: all four first on all eight. Golden-set time not slower.
- **D9 Budgets**, measured below.

### Budgets as measured

| Budget | Base | After B1204 | Limit | |
|---|---|---|---|---|
| First paint | 5,625,148 bytes | **5,601,147** (-24,001) | ceiling 5,629,148; stop line 5,767,168 | Met |
| Renderer (lazy) | 22,239,557 | **22,271,869** (+32,312) | +40 KB; stop line 22,858,956 | Met |
| `app.asar` | 34,053,802 | **34,089,628** (+35,826) | +80 KB; stop line 34,603,008 | Met |
| AI prompt | 110,300 of 110,300 | **110,298** of 110,300 | no raise | Met; nothing recorded in ADR 0125 D7 |
| Search golden first rate | 97.92 % (empty mod), 97.83 % (sample mod) | **98.69 %** (527 of 534), **98.56 %** (549 of 557) | not below the base | Met; no other query moved |
| e2e | 86 spec files | **87** (`plain-everywhere-path`); the whole suite 168 of 168 on B1204's run | one new file | Met |

First paint by brief (share in brackets), each measured on its own base from an empty `app/out`: B1195 +145 (1,500); B1194 -7,059 (300); B1193 -22,500 (300; the Biome, Placed feature and Tree Studios made lazy, their plain parts alone about 7 KB over the share while eager); wave 2 from 5,595,583: B1197 +187 (300), B1198 +566 (600), B1199 +182 (200), **B1200 +669 (200)**, **B1201 +3,754 (0)**; B1203 +175 (300); map-rc +48; B1202 0; B1204 +19 (200). B1192 and B1196 build no app. The splits made the Biome, Placed feature, Tree, language, pack and tag Studios lazy, about -29.5 KB in wave 1 and about -24 KB over the batch.

Counts after the batch: **132 kinds** (`minecraft:wolf_sound_variant`, 36 generic data kinds), **327 templates** (data pack 74), **318 examples** (128 per-kind), plugin API unchanged at 1.48.0, `docs/LIVE-VIEW-AUDIT.md` 132 kinds with 123 with a live view, 0 needing one, 9 exempt.

### Findings

- **F1 Two briefs over their first-paint share, accepted at merge.** B1201 took +3,754 bytes against a share of 0 (the kind, its default, template, search words and example sit in the eagerly loaded built-in plugins, and the correction table in `@msm/schemas`); B1200 took +669 against 200 (size classes and the texture warning's words; a lazy chunk for the warning measured the same). Both were accepted because wave 1 had freed about 29.5 KB by making six Studios lazy, and the batch ends 24,001 bytes under its base. A share of 0 for a new kind was wrong: a generic data kind costs about 3.7 KB of first paint while built-in plugins load eagerly.
- **F2 A test wait raised after measuring.** B1203 found `App.test.tsx`'s "creates a set… Edit in Creator" case overrunning the one-second default under the full suite: choosing the Food flow runs and lowers its set (about 0.46 to 0.5 s) before the tabs show. Its waits now allow 5 s (`CREATOR_FLOW_MS`). The cause is measured and no cold import was in the way, but a faster flow (lowering off the click's path) would be the better fix than a longer wait.
- **F3 map-rc: the live map's edit was delayed by Home's stills.** e2e `worldgen-live-path`'s "an edit redraws within the budget" failed the 1.5.30 release's CI twice (565 and 501 ms against 250 after the debounce). The cause: Home's Showcase gallery kept making land stills (lowering the example, the clip's ground on its own worker, the software drawing and PNG on the main thread) for about 4 s after the gallery unmounted, delaying the debounce timer, the vanilla answer over IPC and the coarse pass. Fixed at `7e3233c2` by a `signal` on `landStill`: a still nobody waits for is not started or stops at its next step (+48 bytes); five runs in a row then took 176 to 195 ms. The same queue was named on 2026-11-23 (B713's DEVLOG and the one-mode plan's notes: "`showcase/land-still.ts` keeps queueing after Home unmounts") and never became a ROADMAP line: a note naming another brief's file must become a ROADMAP follow-up at merge.
- **F4 A label change broke specs its brief did not run.** B1195's words broke `live-views-data-path` and `plugins-path` (fixed at merge, `ff85be6a`) and `worldgen-live-path`'s `setSeaLevel` (fixed by map-rc), all finding fields by key; B1195 ran only the two specs the plan named. A brief that changes labels shared by every form should run the specs that `grep` finds using those labels, not only its named ones.
- **F5 Template lines still name ids.** Sixteen lines of the Add list read an id or "element" (`function_tick`, `function_load`, three tag templates, `block_transformer`, the two number providers, three placed features, two dimensions, the lit portal block, the monster, and the generic line of a kind without a template in `studios/templates.ts`); `app/test/components/add-plain.test.tsx` names them (`KNOWN_LEAKS`, `GENERIC_LINE`) and fails when one no longer leaks.
- **F6 The tag live view still shows ids.** **Everything in it** (`liveviews/data/tag/TagMembers.tsx`) names each member's id under its name and "comes from your #…" in the default view; happy-dom does not run its worker, so neither B1193's nor B1194's sweep sees it.
- **F7 Strings named in tests rather than changed:** Redstone in this building's "Only in Minecraft: …" and "Works differently by place in Minecraft: …" (a colon the sweep reads as an id); the Command builder's line beside its sentence (`components/command-builder/CommandBuilder.tsx`); a pool's Connections and Used by name pools and buildings by id inside their More options.
- **F8 Messages left with a path:** the Java project export's message (`javaProjectWrittenMessage` with **Reveal**, `ExportJavaProjectDialog.tsx`, matched by e2e `eject-path` lines 179, 182, 283 and 362) and "New project: <path>" after **Use a folder of my own**. The Fabric jar dialog's More options still names Fabric API (B716's expert view); default 7 covers the messages.
- **F9 The palette's titles** still say "New project…", "New element…" and "Rename element…" where the toolbar says "New mod…" and "Add from the full list…"; the query "change the id" misses the rename command.
- **F10 Stale counts in the guide:** `docs/guide/templates-and-examples.md` opens with 309 templates, 82 starters and 265 examples (now 327, 99 and 318).
- **F11 Comments naming deleted plans:** about 92 code and test comments (one of them in `app/test/search/golden-queries.json`) and `fixtures/sample-community-games/README.md` still name the deleted Game and map Studio plan file; `MsmMobs2ClientGameTest.batchTwoLooks` still says cauldrons are untinted; `packages/exporters` `library.test.ts` (about line 2202) has a stale comment after B1201.
- **F12 The sweep's blind spots:** `forbiddenIn` does not flag snake_case keys or `<option>` text (B1193); a live view whose content comes from a worker is not swept in happy-dom (F6).
- **F13 Dialog widths grew** for dialogs passing no width (Welcome, the world picker and others: 380 to 440 px) and the old `wide` (560 to 640); not re-shot with `ui-shots`.
- **F14 The Script Studio is not lazy** (B1199 kept the raw names out of its More options to save about 400 bytes); e2e `scripting-path`'s first test takes 25 to 31 s against Playwright's 30 s default under load.
- **F15 Smaller leftovers:** an import loop between `forms/` and `studios/plain-things.tsx`, and `ProblemList` messages not reworded (B1195); the pack picture is shown but cannot be chosen (no Studio writes `pack.png`, B1194); one shared 24-pixel checkbox class (B1200); the upgrade report's rows name things by id under More options (B716's leftover); `docs/reference/search-golden-report.md` has no section for this batch; e2e `showcase-path` failed once under load (a hovered world card drew no colours within 20 s) and passed twice alone: watch it on CI.

### Named follow-ups

In ROADMAP "Plain everywhere": the reserves B1206 to B1208; F2's faster flow; F5's sixteen lines and the generic line; F6's tag view by name; F7; F8's two messages; F9's palette titles and the rename query; F10's counts; F11's comment sweep; F12's sweep checks; F13's re-shots; F14's lazy Script Studio; F15's items; the library's `KINDS` table naming `wolf_sound_variant` (B1201 used the literal id).

### Vetoable defaults as built

All seven were built as written, none vetoed: (1) Add asks only for a name, the id under More options; (2) Every setting keeps the schema's keys; (3) words from keys by one function and a short table; (4) Script and Function stay editors, their frames plain; (5) a vanilla-mcdoc correction only with the game's files as evidence and a test that removes it; (6) the coverage tool fails on an unexplained folder; (7) "Fabric's mod library" in messages. One more default came from B1197 and is the user's to veto: **a template pool's main area shows only See it assembled**, with **When nothing fits**, **Pieces**, **Connections** and **Used by** each as a title, its why and a More options, and **a structure's What it is made of** (size, counts, the palette by name) is under More options too. Putting `pool-pieces` or `structure-made-of` on the common lists is one line each in `studios/structures/studios.tsx`.

### The user's questions

Never answered; work went ahead on their defaults, recorded here as vetoable defaults (HANDOFF "Waiting on the user"):

1. **Add asks only for a name** ("Ruby block"); the id is made from it and edited under More options. Default: yes (built).
2. **Every setting keeps the schema's keys** inside More options while the main area speaks in words. Default: yes (built).
3. **When Minecraft 26.4 is released**, the re-pin from ADR 0136 "Close (B827)"'s seven steps is the next batch, with its own plan. Default: yes.
4. **Mods save by themselves?** (ADR 0131's open question since 2026-11-23.) Default: no; keep the Save button, accented while there are unsaved changes.

### From the plan

The plan's facts P1 to P14 were taken at `38dadcd8` and held, with these outcomes: P1's `common` mechanism carried every split; P2 and P3's missing lists and own switches are gone; P4's `label={field.key}` reads words in the plain view; P5's id-first Add is name-first; P6's frames are swept; P7's `KNOWN_LEAKS` is empty; P8's messages are in words but for F8; P9's `wolf_sound_variant` is back; P10's cauldron is tinted (the templates already had the tint index the plan could not check); P11's walk is now a test; P12's four misses are first; P13's budgets are above; P14's two plans were closed by B827. Owner rules that worked: one owner per shared file a wave (`App.tsx` with `App.test.tsx`, `fixtures.ts`, `golden-queries.json`, the AI prompt and the guide), `section-why.ts` and `plain.ts` read-only so the three split briefs never shared a file (each passed its whys inline), at most two Gradle briefs at once (B1196, B1201). The plan's one note from planning (the search ranks not run there) was settled by B1202 measuring first.
