# ADR 0156: Ids unique within an id space: two things of different kinds may share a name, as in Minecraft

Drafted by the orchestrator on 2026-12-10, after B1242 (ADR 0151's "what becomes what", merged at `7220aa74`) found that real packs routinely hold two files of different kinds with one resource location, and that MSM cannot hold both. Plan: wave **I1b** of `docs/PLAN-import-packs-and-mods.md` (briefs B1242b to B1242g; the plan was deleted at ADR 0151's close B1256 and folded into ADR 0151 and this ADR's "Close (B1256)"). Amends [ADR 0151](0151-bring-in-a-pack-or-mod.md) D4 and [ADR 0016](0016-reference-index-and-rename.md) (renames), and fixes a lookup in [ADR 0150](0150-change-anything-in-minecraft.md)'s copy model.

**Status: Accepted with findings at ADR 0151's close B1256 (2026-12-11).** Each decision as built and findings F1 to F6 are in "Close (B1256)" below.

## Context

**The rule today.** DESIGN section 3 says an element's `id` is "unique across all kinds of a project (so linked worldgen elements such as a configured and a placed feature carry distinct ids)". The plugins' guide repeats it ("Element ids are unique across kinds, so linked elements need distinct ids (`x` and `x_placed`, `hamlet` and `hamlets`)").

**Minecraft's rule.** The game keys a pack's files by folder (registry) and id, never by id alone. In every content mod and resource pack a block has `assets/<ns>/blockstates/<x>.json` and `assets/<ns>/items/<x>.json`; data packs routinely have a block tag and an item tag of one name (`c:ores`), a configured and a placed feature of one name (vanilla's own `minecraft:monster_room` is both), a loot table and a recipe of one name, and vanilla itself has the item `minecraft:oak_planks` and the recipe `minecraft:oak_planks`. MSM's rule makes such a project impossible, which breaks the golden rule **Vanilla parity** (anything that can be made in vanilla must be possible through MSM) and ADR 0151 D4 ("an element of that kind at its own id").

**What B1242 does today** (`app/src/renderer/src/bring-in/map.ts`, lines 446 to 480): the first file by path with an id becomes an element; any later file with the same id, of any kind, is kept as is with the reason `same-name` ("Another file of the pack has the same name, and a mod holds one thing a name: this one is kept as it is."), so a brought-in mod's item definitions are mostly kept files, not editable things.

**What ADR 0150's copy model does** (`app/src/renderer/src/minecraft-files/copy-model.ts`): `changeOf` asks `findElement(project, id)` (line 134, used at 424 and 428) and, when an element of *any* kind has the id, opens it instead of making the change. A user who has changed `minecraft:stone`'s block state and then asks to change `minecraft:stone`'s item definition is shown the block state. `putBack` (line 485) and `classify.ts` (line 63) look up by id alone the same way. Under today's rule this case cannot be made from the picker without failing; under this ADR it must work.

**Where ids are used** (read at `7220aa74`):

- **On disk** (`packages/core/src/io/layout.ts`, `elementFilePath`): `content/<ns>/<kind-folder>/<path>.json`. The kind folder is part of the path, and `ElementKindRegistry.register` refuses a second kind with the same folder (`DuplicateKindError`). Over the 132 built-in kinds no folder is a prefix of another (checked 2026-12-10 by listing every kind's `folder`). Two elements of different kinds with one id therefore already have two different files: **the format needs no change**.
- **Load** (`packages/core/src/io/load.ts`, lines 236 to 256): one `seen` set of ids across the project; a second file with a seen id is skipped with the error `element.duplicate-id` and is not put in the save manifest, so save never deletes it. Elements are sorted by id alone.
- **Commands** (`packages/core/src/commands/commands.ts`): `locate` (line 51) finds by id; `addElement` (line 326), `renameElement` (line 549), `expandWorldDesign` (line 622, already comparing kinds) and `collapseIntoWorldDesign` (line 726) refuse an id used by any element; `removeElement`, `setElementData`, `setElementValue`, `setElementPluginValue` and `setElementNotes` take an id only. `findElement(project, id)` (`model/project.ts`, line 76) returns the first element with the id.
- **References** (`packages/core/src/refs/reference-index.ts`): every schema reference already carries its `registry` (`item`, `tag/block`, `worldgen/placed_feature`); text references in function lines carry the empty registry. `Reference.from` is an id only. The app's `referencesForRename` (`session/references.ts`, line 76) already keeps only the references of the renamed element's registry plus text ones, "so a recipe `demo:ruby` and an item `demo:ruby` written elsewhere are not confused": the reference side was written for ids per registry.
- **Lowering and expansion** (`packages/core/src/lowering/`): elements are lowered in id order; two elements writing one output path are already the error `lowering.conflict` (the safety net below); `expand-project.ts` keys elements, copies and patch origins by id (`expansionOriginKey(elementId, pointer)`), and `ElementPatch` names its element by `elementId` only.
- **The plugin API**: `ElementKind.registry` (the registry of the kind's ids; defaults to the kind id without `minecraft:`); `Problem.elementId`; `ElementPatch.elementId` and `ElementPatchOrigin.elementId`; the app points' `SetValueChange`, `UnsetValueChange`, `RenameElementChange` and `RemoveElementChange` (`elementId`), `AddElementChange` (`id` and `kind`), and `PluginSelection` (`openElementId`, `elementIds`). Plugin API package 1.50.0 (B1241); ADR 0155's B1302 takes 1.51.0.
- **The app**: the selection is an id (`store/ui-store.ts` `selectedId`); `project-session.ts` keys schema problems and its element maps by id (`#schemaProblems`, `elementsById`); the changeset (`changeset/changeset.ts`) carries `elementId` and `kind` on every item but looks up by id; about 500 comparisons of `.id` in the renderer, most of them inside a Studio that has already filtered by kind; `ElementSidebar.tsx`, `ProblemsPanel.tsx`, `ThingsToFix.tsx`, `RenameElementDialog.tsx`, `NewElementDialog.tsx`, the search sources and the AI helper's `tool-executor.ts` find by id.
- **Plugins and the preview packages**: about 107 comparisons in `packages/plugins/*/src`, 59 in `@msm/sim`, 10 in `@msm/terrain`; validators receive `elements` of all kinds and some find a referenced element by id.
- **Kinds that share a registry today**: `msm:entity` and `msm:vehicle` (both `entity_type`). They must keep clashing: two entity types with one id crash the game.

## Decision

### D1. An id is unique within its id space

Each element kind holds one or more **id spaces**. Two elements **clash** when they have the same id and their kinds' spaces meet. The space `*` (the whole project) meets every space. A project may hold any number of elements with one id as long as no two of them clash.

Today's rule is the case where every kind holds `*`: nothing a project could hold before is refused now, and nothing it could not hold before becomes possible unless a kind declares narrower spaces (D2).

### D2. Who declares the spaces

- **The plugin API gains `ElementKind.idSpaces?: readonly string[]`** (additive, `@experimental`, the next free minor when B1242b merges: 1.52.0 if ADR 0155's B1302 has taken 1.51.0, else 1.51.0 and B1302 moves up; the orchestrator records it in both plans). A space is a registry name as `ElementKind.registry` writes it (`item`, `tag/block`, `worldgen/placed_feature`, `block_definition`). **Omitted means `['*']`**: a kind that says nothing keeps today's rule, so every third-party plugin behaves as before.
- **Minecraft's own file kinds** (every `minecraft:*` kind of `@msm/plugin-resourcepack`, `@msm/plugin-datapack`, `@msm/plugin-structures` and `@msm/plugin-worldgen`: one file at a folder named by the id) declare one space, their registry (`registry ?? id without minecraft:`). This alone covers every case B1242 met: block state and item definition, block and item tags, configured and placed features, loot table and recipe, model and anything else.
- **MSM's own kinds** (`msm:*`) hold `*` until D9 measures them.
- **An element of an unregistered kind** (kept losslessly under `_unknown/`) is always loaded, whatever its id, as it is today; a new element may not take its id (it counts as `*` for adds and renames).

Spaces are named by registry, not by output folder and not by kind alone, because: folders differ between targets (ADR 0149's `dataSince`) and live only in `packages/targets`, which core may not read; the registry is already the key of every typed reference and of rename's filter; and keying by kind alone would let `msm:entity` and `msm:vehicle` share an id, which the game refuses.

**The safety net:** a pair of kinds whose spaces do not meet must never write a file at the same output path for the same id. A test lowers one element of every built-in kind at one id on both targets and fails when two kinds whose spaces do not meet share an output path (B1242b for the Minecraft kinds, B1242g for MSM's own). In a project, two such files are still the error `lowering.conflict`, as today.

### D3. On disk: nothing changes

The element file stays `content/<ns>/<kind-folder>/<path>.json`; two elements with one id are two files in two kind folders. No migration, no `formatVersion` change, no file is renamed or moved. `msm.project.json` lists no elements. Save gains one check: two elements that would be written at one path (possible only if a third-party plugin's folder is a prefix of another's) are an error problem and neither file is overwritten.

- **An existing project** loads, saves and exports byte for byte as before: its ids are unique today, so no new rule applies (the core goldens, the exporters' goldens, the `examples/` mirror and every e2e spec stay unchanged).
- **A project that had a file skipped** with `element.duplicate-id` because two kinds held one id now loads both when their spaces do not meet. That file was never deleted (it was outside the manifest), so nothing is lost; the problem goes away.
- **An older MSM opening a project with a shared id** skips the second file with `element.duplicate-id` and leaves it on disk at save (the manifest rule), so a downgrade hides it but never loses it.

### D4. Core addresses an element by its id and kind

- `@msm/core` gains `ElementRef` (`{ id, kind }`), `elementKey(ref)` (a string key for maps, the kind and the id joined by a space, never persisted), `idSpacesOf(registry, kindId)`, `spacesMeet(a, b)`, `clashes(project, element, spacesOf)`, `sharedIds(project)` and `AmbiguousElementError`.
- `findElement(project, id, kind?)`: with a kind, that element; without one, the element when the id is held once, and when it is shared, the first by kind order. Reads stay simple; writes are strict:
- Every command that takes an id takes an optional kind (`removeElement(id, { kind })`, `setElementData(id, data, { kind })`, `setElementValue`, `setElementPluginValue`, `setElementNotes`, `renameElement(oldId, newId, references, { kind, spaces })`). **A command given only an id for a shared id throws `AmbiguousElementError`**: no edit ever lands on the wrong element silently.
- `addElement(element, { spaces })`, `renameElement`, `expandWorldDesign` and `collapseIntoWorldDesign` check clashes through the injected `spaces` lookup; **without it they keep today's rule** (any element with the id refuses), so a host that has not moved yet stays safe.
- `loadProject` checks clashes through the registry it already receives; `element.duplicate-id` is reported only for a clash, and its sentence names both kinds.
- Elements are sorted by id, then by kind; lowering, expansion and saving follow that order. For a project with unique ids the order is unchanged.
- Internal keys that are never persisted (the command stack's `coalesce` keys, `expansionOriginKey`, the reference index's maps) include the kind.

### D5. References and renames

- **A typed reference** (`registry` set) names the one element whose spaces hold that registry: D1 makes it unique, so schema references never need a kind written into the project's data. Nothing in any element's data changes.
- **`Reference` gains `fromKind`** (core), so a rename rewrites the right referencing element when two referencing elements share an id; `referencesFrom(id, kind?)`.
- **A rename** checks the new id against clashing spaces only (`refs.rename-conflict` as today). It rewrites the renamed element's registry's references and, when the old id is held once, the text references in function lines as today. **When the old id is shared**, text references are untyped and may mean the other element: the rename dialog lists them unticked under the sentence "These function lines name <name>, which is also the name of <other thing>. Tick the ones that mean this <thing>."
- ADR 0016's one-step rename is unchanged otherwise.

### D6. Problems, expanders and plugins

- **`Problem.elementKind?: string`** (plugin API, additive, `@experimental`): the host fills it on its own problems (schema checks, lowering, load). A plugin validator's problem with only an id: the element whose kind is in the validator's `kinds` when exactly one is, else the first by kind order, with the id in the sentence as today.
- **`ElementPatch.elementKind?` and `ElementPatchOrigin.elementKind?`** (plugin API, additive, `@experimental`): an expander's patch on a shared id without a kind is `core.expansion-invalid-patch` with the sentence "names a name two things share; say which kind". The built-in expanders (rules, potted plants) name kinds.
- **App points** (all `@experimental` already): `elementKind?` on `SetValueChange`, `UnsetValueChange`, `RenameElementChange` and `RemoveElementChange`; `PluginSelection.openElementKind?` and `elementKinds?` (parallel to `elementIds`); `PluginContext`'s reads return `kind` with every element as they do now. A change without a kind on a shared id refuses the changeset with one sentence, as a taken id does today.
- **Built-in plugins, `@msm/sim` and `@msm/terrain`**: every lookup of a project element by id that does not already filter by kind or registry gains one (B1242d).
- **Exporters** key per element, never by id alone. The Java project eject's class fields are named per registry (checked in B1242g). ADR 0155's Bedrock exporter follows the same rule (a line for its plan).

### D7. The app

- **The selection is an element**: `selectedId` gains `selectedKind`; opening, tabs, Studios, the preview, Things to fix, the problems panel, search results, **Changes to Minecraft**, Compare and Put back pass the kind. Any id-only UI state that is kept across a restart gains the kind and reads an old entry without one leniently (the first by kind order).
- **The element list**: two rows with one name show their kinds in words ("Ruby: how the block looks", "Ruby: how the item looks"), and only then; ids stay under More options (ADR 0148).
- **New element, Add to your mod and Rename**: a name used only by a thing whose space does not meet is allowed and the dialog says nothing; a clash says what it says today.
- **The changeset** looks up each item by its `elementId` and `kind` (it carries both already) and passes `spaces` to `addElement`.
- **ADR 0150's copy model**: `changeOf`, `startFrom`'s taken ids, `putBack` and `classify.ts` match the entry's kind. Changing Minecraft's block state and then its item definition makes two changes. `putBack` without a kind on a shared id does nothing and says so, until the banner passes its element's kind (a one-line change for the brief that next holds `components/minecraft-files/`, as ADR 0150's plan section 7 records).
- **The AI helper**: its tools that read or change an element take an optional `kind`; given a shared id without one, the tool answers with the kinds that hold it instead of guessing (folded into ADR 0151's B1255, which holds `packages/ai/`).

### D8. Bring in: every file at its own id

ADR 0151 D4 holds for every file: B1242's `map.ts` keeps a file as `same-name` only when its kind's spaces meet a kind that already took the id (which a single pack can no longer produce: each folder is one kind), and the report's count of such files is zero for every pack in B1237's census. ADR 0151 D7's **Add to my open mod** offers **Keep mine**, **Use the pack's** and **Keep both** only for clashes. The writer (B1246) writes both files of a pair; the round trip holds them.

### D9. MSM's own kinds hold the spaces they use

To let a recipe or a loot table share its block's name, as vanilla's do, each `msm:*` kind declares the spaces it really holds: the registries the runtime registers its id in, and the Minecraft file kinds whose files it writes at its own id (for `msm:block`: `block`, `item`, `block_definition`, `item_definition`, and whatever B1242g's measurement adds; verify at implementation). B1242g measures each kind by lowering it on both targets and reading what the runtime registers, and the pairwise test of D2 holds the table. A kind whose spaces cannot be stated holds `*`. Until B1242g merges, MSM's own kinds keep today's rule.

### D10. What DESIGN will say

At acceptance, DESIGN section 3's sentence becomes: "`id` is a `ResourceLocation` (`namespace:path`), unique within its id space: each kind holds the registries its elements are named in (`ElementKind.idSpaces`), so a block's block state and its item definition, a block tag and an item tag, or a configured and a placed feature may share an id as they do in Minecraft, while a kind that declares no spaces holds its id across the whole project ([ADR 0156](adr/0156-ids-unique-per-id-space.md))". Section 4's "References and renames" gains one sentence (a typed reference names the element of its registry; a rename of a shared id asks about function lines), and section 5 one (two elements with one id are two files in two kind folders). The plugins' guide (`packages/plugins/CLAUDE.md`) drops "Element ids are unique across kinds"; `packages/core/CLAUDE.md` names the new helpers.

### Vetoable defaults

1. Minecraft's own file kinds share names freely when they are of different kinds (D2).
2. MSM's own blocks, items and mobs may share a name with a recipe, a loot table or a tag once B1242g has measured them (D9).
3. When two things share a name, the list shows what each is in words; nothing else changes (D7).
4. Function lines that name a shared name are not renamed by themselves; the rename asks (D5).

## Consequences

- Every pack and mod B1237 counted comes in with every file as an editable element at its own id; ADR 0150's Change can change a block's block state and its item definition in one mod; vanilla's own naming (an item and its recipe of one name) becomes possible for the user's own things after B1242g.
- Nothing on disk changes, and a project whose ids are unique behaves byte for byte as before; the risk is confined to code that looks up by id alone once a shared id exists, which `AmbiguousElementError` turns into a refused edit rather than a wrong one, and which B1242c to B1242f remove from every path the user can reach, held by a clash fixture in the tests.
- Third-party plugins see shared ids of Minecraft's kinds in `ValidationInput.elements` and `ExpansionInput.elements`; the CHANGELOG says so, and their own kinds keep today's rule until they declare spaces.
- The plugin API grows by four optional members (`ElementKind.idSpaces`, `Problem.elementKind`, `ElementPatch.elementKind`, `ElementPatchOrigin.elementKind`) and the app points' optional kinds; nothing is removed or changed.

## Close (B1256)

Accepted with [ADR 0151](0151-bring-in-a-pack-or-mod.md) at its close on 2026-12-11, docs only. Wave I1b ran on 2026-12-10 and 2026-12-11 before ADR 0151's wave I2: **B1242b** `ea40b1af`, **B1242e** `655dcfcf`, **B1242d** `2bb55f61`, **B1242c** `040bbac0`, **B1242g** `d9a33104`, **B1242f** `62272aff`, with the fixes `740c49f0` (the node project's list) and `661591f1` (kind words and the world compare name `minecraft:worldgen/feature`). No golden, `examples/` file, fixture or e2e screenshot moved.

### Each decision as built

- **D1 and D2** as written: `ElementKind.idSpaces?` (plugin API **1.51.0**, `@experimental`; omitted means `['*']`); `idSpaces: [<registry>]` on the 96 `minecraft:*` kinds of the resource pack, data pack, structures and worldgen plugins.
- **D3** as written: nothing on disk changed; load checks clashes by spaces and names both kinds; save names both elements when two would be written at one path, before anything is written.
- **D4** as written in `@msm/core` `model/element-ref.ts` (`ElementRef`, `elementKey`, `idSpacesOf`, `spacesMeet`, `refsClash`, `clashes`, `sharedIds`, `compareElements`, `AmbiguousElementError`, `WHOLE_PROJECT_SPACE`), `findElement(project, id, kind?)`, an optional `kind` on every id-taking command and `{ spaces }` on those that add or rename; elements sorted by id, then kind. **Deviation:** `MigrationChange` has no element kind (its `kind` is the verb), so the upgrade applies changes by id and a shared id refuses with `AmbiguousElementError` (F1).
- **D5** as written: `Reference.fromKind`, `referencesFrom(id, kind?)`; the app's rename sets a shared name's function lines apart (`textApart`) and the rename dialog lists them unticked (`RenameSharedLines.tsx`). The rename still rewrites only references of the element's own `registry`, not every registry of its spaces (F2).
- **D6** as written: `elementKind` on core's, the session's and 356 plugin problem sites; patches and origins name a kind only on a shared id, so the rules compiler's 140 patch goldens held; plugins (rules, games, the expanders) find subjects within their kinds; `@msm/sim` and `@msm/terrain` needed no change (they read lowered files by folder and id).
- **D7** as written: the session, changeset, app points, UI store (`selectedKind`; `select` takes an id or `{ id, kind }`) and every screen by id and kind; rows and cards say "<Name>: <kind words>" only where names repeat; New element and Add to your mod refuse a name only within meeting spaces; ADR 0150's copy model by kind. The AI helper's element tools take an optional `kind` and answer `ambiguous` without one (ADR 0151's B1255).
- **D8** as written (B1242e): `same-name` only where spaces meet.
- **D9** as measured by B1242g on both targets (`docs/reference/spikes/b1242g/README.md`): `idSpaces` on 24 `msm:*` kinds (`msm:block` eight registries, `msm:item` four with `recipe` for the boat's recipe, `msm:fluid` and `msm:entity` with the space `msm:bucket`, `msm:vehicle`, `msm:particle`, `msm:villager_profession` and the rest); `msm:rules`, the ten games kinds, `msm:building` and `msm:world_design` keep `*`. The pairwise test lowers every built-in kind at one id on both targets and in the Java eject.
- **D10** applied at this close: DESIGN section 4's element sentence and its "References and renames", section 5's layout note (D10 named them "sections 3 to 5"; the element model is section 4), `packages/plugins/CLAUDE.md` without "Element ids are unique across kinds".

### Budgets

First paint +10,783 bytes from B1242c (+5,179) and B1242f (+5,604) against shares of 0 and 300 (ADR 0151 F11): the lookups by kind land in first-paint modules. Renderer +14,738 against 10 KB.

### Findings

- **F1** `MigrationChange.elementKind?` is missing from `@msm/plugin-api`'s `target.ts`: a version move cannot change one of two things that share a name; it refuses rather than guess.
- **F2** The rename rewrites only the element's own registry's references; a block's `item` references (a recipe's result) are not rewritten, before and after. With `idSpaces` it could rewrite every reference in its spaces.
- **F3** `msm:item` holds `recipe` because a boat writes its recipe at the item's id, so an item and a recipe cannot share a name; checking the boat's case by a validator instead is the main session's choice (moving the boat's recipe moves the `willow_boats` golden).
- **F4** `msm:building` and `msm:world_design` still hold `*`.
- **F5** Paths still by id only (B1242f's list): the Studio openers of `msm:*` kinds (Rules sections, Rule book, events editor, Made by design, Screen, Entity, Template pool links), ADR 0150's `App.tsx` `onShow`, `askAiAbout` and `showMeTarget`, the upgrade report's Show, the sandbox's `editsOpenElementOnly`, `CallContextData.elementKind` in the plugin API, `definitionOf`'s registry guess, import results selected by id. Each is safe while `msm:*` kinds hold `*` or the id is not shared.
- **F6** The guide still says ids are unique across kinds (`docs/guide/structures.md` "Ids are unique across kinds", `docs/guide/worldgen.md`): true for MSM's own kinds that hold `*`, no longer for Minecraft's file kinds.

### Vetoable defaults

The four were built as written, none vetoed; they are asked with ADR 0151's questions (`docs/HANDOFF.md` "Waiting on the user" item 58).

## Status

**Accepted with findings at ADR 0151's close B1256 (2026-12-11)**: briefs B1242b to B1242g; DESIGN sections 4 and 5 changed as D10 says; findings F1 to F6 above. Released in 1.5.34 (published) with ADR 0151's first part.

Earlier: **Proposed (2026-12-10).** Wave I1b of ADR 0151's plan carried it before wave I2 wrote a brought-in mod.
