# ADR 0148: Plain everywhere: one mode finished, the coverage audit made true, and the open plans closed

Drafted by the orchestrator on 2026-12-10, after the Redstone follow-ups closed at B1188 and 1.5.30 was cut, when ROADMAP had no batch queued. The user's standing words are "keep going and publishing", "keep going and start the next batch after publishing" and "do all the recommended", with the golden rules of the root `CLAUDE.md` (vanilla parity; everything visible live). The plan is `docs/PLAN-plain-everywhere.md` (briefs B1192 to B1205 with the main session's B827; reserves B1206 to B1208).

**Status: Proposed (2026-12-10).**

## Context

Three plans are still open in `docs/` and two of them have nothing left but their close:

- **The Game and map Studio plan** (folded into ADR 0132 and deleted at B827): all four batches closed ([ADR 0132](0132-game-and-map-studio.md) batches 1 to 3, [ADR 0138](0138-redstone-signal-engine.md) for batch 4, B912, 2026-12-06). What is left in the file is its notes from implementation (section 11) and the approved mock-up in words (section 12), not yet folded into ADR 0132.
- **The Version upgrades plan** (folded into ADR 0136 and deleted at B827): B810 to B826 and B831 ran (DEVLOG 2026-11-25 to 2026-12-03); the close **B827** never ran, so [ADR 0136](0136-version-upgrades-noticed-moved-and-explained.md) is still Proposed and ROADMAP "Version upgrades" has every box unticked. The 26.4 re-pin waits on Minecraft 26.4's release (B826's report, `docs/reference/spikes/b826/README.md`, section 10).
- **`PLAN-one-mode-rest.md`** ([ADR 0131](0131-one-toolbar-row-and-settings-over-dialogs.md); briefs B700 to B716): B701, B702, B703, B705, B711, B713, B714 and B716 ran, with the live views briefs B641 to B645. **B704, B706, B707, B708, B709, B710 and B715 never ran** (no DEVLOG entry, no commit). The code at `38dadcd8` shows what they would have changed:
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

The main session runs **B827** (Version upgrades' own close id) in the first wave: ADR 0136 accepted with findings (what shipped by brief, B810's answers V1 to V20 as they held, B826's dry run, the 26.4 re-pin left to the release, reserves B828 to B830 not run), the Version upgrades plan folded into it and deleted, ROADMAP "Version upgrades" ticked. In the same step the Game and map Studio plan's sections 11 and 12 (notes from implementation, the approved mock-up in words) are folded into ADR 0132 and the plan deleted. (Done at B827, 2026-12-10.) At this batch's close (B1205) `PLAN-one-mode-rest.md` is folded into ADR 0131 and deleted with this plan, so no plan is open in `docs/` after it.

### D8. Search finds the page, not a deep list

Guide entries carry their heading depth, and ranking prefers a shallower heading when two guide entries match about as well (a signal in `packages/search/src/rank/`, not a case for one query); "tp" is a same-word of teleport. The four misses are first on every configuration and the golden first rate does not fall (B1202).

### D9. Budgets

First paint at most +4,000 bytes over the batch's base (measured base 5,625,148 bytes at B1187; ceiling 5,629,148; stop line 5,767,168), shared by brief in the plan; the renderer at most +40 KB, all lazy (stop line 22,858,956 bytes); `app.asar` at most +80 KB (stop line 34,603,008 bytes); the AI prompt stays at 110,300 characters by rewording, a raise only at the close and recorded in [ADR 0125](0125-ai-helper-clarity.md) D7; the search's first rate not below its base (97.92 %); one new e2e spec file.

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

Proposed (2026-12-10). The plan's waves E0 to E5 run on the user's standing word; the questions in the plan's section 2 have defaults and none blocks a wave.
