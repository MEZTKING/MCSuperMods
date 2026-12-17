# B1426: Bedrock projects, the spike

The spike of [ADR 0160](../../../adr/0160-bedrock-projects.md) (Bedrock projects), wave P0 of
`docs/PLAN-bedrock-projects.md` (deleted at the close B1444 and folded into the ADR's "From the plan"). It answers BPQ1 to BPQ13 before any brief past B1427 is written in code. Run on
2026-12-16 in a worktree at `2ca2e91f` on the cloud machine (Ubuntu 24.04, x86_64, Node 22), offline from MSM's own
code and exports, the targets' Bedrock facts, the MIT package `@minecraft/bedrock-schemas` 1.26.60 the repository
already pins for `@msm/tools`, and public pages read on the day. No Bedrock software was downloaded or run: Bedrock
Dedicated Server and Minecraft Creator Tools both need the user's agreement to Mojang's terms (BPQ11). Nothing here is
a file of Mojang's or Microsoft's: names, counts, timings and sizes only.

Files:

- [`measured.json`](measured.json): BPQ2's timings, BPQ5's file table, BPQ4's counts over the library's exports,
  BPQ3's shape sizes and BPQ13's sizes.
- [`library-fit.json`](library-fit.json): every starter and example exported by the real exporter, its fit and its
  group (BPQ8).
- [`left-out-parts.json`](left-out-parts.json): every left-out part the library names on both targets, grouped, with
  the place it could point at and its class (BPQ1).
- `spike-src/`: the throwaway scripts. `scan.ts`, `roundtrip.ts`, `files.ts` and `cold.ts` ran from a scratch folder
  `tools/_b1426/` (deleted) through `run.ts`, which registers `tools/shared/workspace-hooks.ts` as
  `tools/check-bedrock-addon/index.ts` does; they reuse that tool's `gather`, `libraryEntries`, `fitOf` and
  `readProject`. `shapes.py` reads the package's forms (`python3 -I spike-src/shapes.py <package folder> <out>`);
  `classify.js` classifies the parts; `skeleton/` and `notes/` are the scratch chunks BPQ9 and BPQ13 measured with
  esbuild 0.28.2 (`--bundle --minify --format=esm`, `@msm/*` and React external). Not built, linted or shipped.

## Sources

| Source | Read | What it gave |
|---|---|---|
| Microsoft Learn, "GDK Migration on Windows (from Minecraft version 1.21.120)", `learn.microsoft.com/en-us/minecraft/creator/documents/gdkpcprojectfolder` (page updated 2025-11-11) | 2026-12-16 | The GDK, Preview and UWP folders; the content log folder |
| Microsoft Learn, "Getting Started with Minecraft Add-Ons", `.../documents/gettingstarted` (updated 2026-01-28) | 2026-12-16 | `%appdata%\Minecraft Bedrock\users\shared\games\com.mojang`; "Development pack folders are updated each time Minecraft is launched" |
| Microsoft Learn, "Minecraft Bedrock Editor Installation", `.../documents/editorinstallation` (updated 2026-11-06) | 2026-12-16 | The registered links `minecraft://` (retail) and `minecraft-preview://` (Preview); a launch argument is applied at start-up, not to a running game |
| Microsoft Learn, "Comprehensive List of Pack Contents", `.../documents/comprehensivepackcontents` (updated 2025-08-19) | 2026-12-16 | A behaviour pack's folders and file endings |
| Microsoft Learn, "Create an Angry Cow: An Introduction To Behavior Packs", `.../documents/behaviorpack` (updated 2025-07-22) | 2026-12-16 | Creator Tools as Microsoft's suggested route; nothing on world pack lists |
| `@minecraft/bedrock-schemas` 1.26.60 (MIT, "Copyright (c) Microsoft Corporation"), installed for `@msm/tools` | 2026-12-16 | The catalogue's 43 document types, the forms' component names and value kinds, the "World Packs" document (`world_behavior_packs.json`, `world_resource_packs.json`) |
| npm registry (`npm view`) | 2026-12-16 | `@minecraft/bedrock-schemas` and `@minecraft/vanilla-data` latest 1.26.70 (beta and preview 1.27.0); `@minecraft/creator-tools` 0.23.1, MIT, command `mct`, unpacked 125,719,217 bytes, modified 2026-12-09, its README |
| minecraft.net, "Minecraft Bedrock Dedicated Server Download" (`/en-us/download/server/bedrock`) and its download component's consent text; Mojang's public download list `net-secondary.web.minecraft-services.net/api/v1.0/download/links` | 2026-12-16 | Linux needs Ubuntu 22.04 or later; the current builds' names; the tick box "I agree to the Minecraft End User License Agreement and Privacy Policy" |
| minecraft.net, "Minecraft End(er)-User License Agreement" (`/en-us/eula`) | 2026-12-16 | No clause on automated local checks; no distribution of Mojang's software |
| Hosting providers' guides found by search (BisectHosting, Sparked Host, ZAP-Hosting and others) | 2026-12-16 | `world_behavior_packs.json` entries take the manifest header's UUID and its exact version; not Microsoft's word |
| `microsoft/minecraft-samples` (MIT) | **Not read** | GitHub access to it is not enabled for this session (HTTP 403), so BPQ4's count of public samples was not made; Mojang's `bedrock-samples` is excluded by the brief |

## The answers

### BPQ1 Can every left-out part name its place (`at`)?

**No part gives one today** (C2). Every left-out part the library names was collected from the real exporter's plan on
both targets ([`left-out-parts.json`](left-out-parts.json)): 4,313 parts, of which 1,375 are kinds without a Bedrock
lowering (the whole element, the Studio's head) and 934 whole elements of the 16 lowering kinds (also the head). The
other **2,004 parts** of lowering kinds fall into six classes:

| Class | Parts | Share | What `at` would be | Change |
|---|---|---|---|---|
| literal | 1,090 | 54 % | a fixed pointer the site knows: `/components/msm:weathering`, `/type`, `/sound_type`, `/item/creative_tab`, `/components/msm:animated_model/<role>`, `/spawn`, `/cookingtime` | one literal at the site; in `blocks.ts` and `items.ts` a column in the `BEHAVIOUR_NOTES`, `WHOLE` and `PARTS` tables |
| name | 548 | 27 % | none: "its name on Bedrock" (`identifier-changed`) is the element's id, not its data | a well-known `section` (`name`) and no `at`; the Name field shows it (B1436's names as you type) |
| ref | 176 | 9 % | `/lines/<n>` for a function line, the ingredient for a recipe (`/key/A`, `/ingredients/0`, `/result/id`), the entry for a loot pool | `at` on the `BedrockRef`'s `$msm` object where the lowering makes it, copied by `assemble.ts` (lines 514, 531, 539, 545, 594) into the part |
| loop | 90 | 4 % | `/pools/<i>`, `/components/msm:ai_goals/goals/<i>`, `/spawn/biomes/<i>` | the loop index threaded into the note (`loot.ts` 301, `mobs.ts` 135, `spawn-rules.ts` 60) |
| binary | 60 | 3 % | inside a structure template's NBT ("what its blocks hold", "its blocks of ...", "its entities") | point at the field naming the template's file; the part stays at the head |
| split | 40 | 2 % | "its settings knockback, knockback resistance, fire immune" names several fields in one part (`mobs.ts` 299) | one part a field, each with its own pointer |

The sites by file (line numbers at `2ca2e91f`; "L" literal, "I" loop index, "R" a reference, "N" the name, "W" whole
element, "O" a place in another element):

| File | Lines | Parts | Class | Estimate |
|---|---|---|---|---|
| `blocks-items/src/bedrock/blocks.ts` | 182–215 (`BEHAVIOUR_NOTES`, 15 rows), 436 (drops), 459 (clamped values), 515–587 (tool, sounds, own sounds, item, item's name, stack, rarity, item settings), 609 (tab), 742 (double slab), 815 (outline) | behaviours, values, item | L | half a day |
| `blocks-items/src/bedrock/blocks.ts` | 333, 339 (pictures), 672–706 (types that need code), 732 (model) | whole | W (head; `/type` for a type) | an hour |
| `blocks-items/src/bedrock/geometry.ts` | 252–306 (model whole), 511, 518, 564 (tint, stretched boxes, turned pictures) | the block model | O: the place is in the model element; point at the block's `/model` | an hour; none in the library |
| `blocks-items/src/bedrock/items.ts` | 43 (`WHOLE`), 56 (`PARTS`), 161–176 (icon), 188, 252, 281–424 (tier, attack speed, enchanting, armour, stack, components) | item components | L (the tables' component names) | half a day |
| `entities/src/bedrock/mobs.ts` | 102–182 (goals, filters, items), 206–238 (breeding, taming, saddle), 267 (movement), 275–282 (drops), 299 (settings), 307–311 (events, other components), 326–328 (animations), 469–477 (egg), 513 (sounds) | mob parts | L, I (goals), split (299) | a day |
| `entities/src/bedrock/spawn-rules.ts` | 44–92 | spawn rule | L, I (biomes) | an hour |
| `datapack/src/bedrock/recipes.ts` | 61–67 (whole), 113–227 (`bedrockRef` sites), 236–262 | recipe | R for the refs; L for cooking time and choices | half a day |
| `datapack/src/bedrock/loot.ts` | 301–318 | pools | I | an hour |
| `datapack/src/bedrock/functions.ts` | 70 (tag whole), 106 (a tag's value) | function tags | W; I for a value | an hour |
| `resourcepack/src/bedrock/words.ts` | 97, 123, 131, 142 | language lines | L (`/<key>`) | an hour |
| `resourcepack/src/bedrock/sounds.ts` | 52, 80, 103, 112, 119, 126, 133, 146 | sound events | L (`/<event>`, `/<event>/sounds/<i>`) | an hour |
| `structures/src/bedrock/structures.ts` | 144, 158, 166 (whole), 189, 197 | template contents | binary | an hour |
| `models-anim/src/bedrock/animations.ts`, `geometry.ts` | 17–27, 26–36 | whole | W | none |
| each plugin's `bedrock/not-yet.ts` | 15 | whole | W | none |
| `exporters/src/bedrock-addon/assemble.ts` | 158, 279, 310, 322, 342 (whole), 332, 359 (name), 384–411 (clashes), 514–545, 594 (references and lines), 631–638, 708 (structures), 775 (tick list) | exporter | N, R, W | half a day with the refs |
| `exporters/src/bedrock-addon/parts/` | `pictures.ts` 110, `sounds.ts` 87, `structures.ts` 132–139, `commands/index.ts` 96–107, 179 | parts | R (the picture or sound path names the element's field), binary | an hour each |

So B1431 can give `at` to 1,180 parts (literal and loop) by literals and indexes, 176 by `$msm.at` on references, 40 by
splitting one part, and the 60 structure-internal parts and the geometry notes go on E3's named list. A lowering can put
the place on a `BedrockRef`: the ref is made where the data is read (`recipes.ts` 113–227), so `bedrockRef(ref, java,
as, at?)` or a fourth `$msm` member costs nothing at run time.

### BPQ2 The cost of planning the whole project

Measured in Node (the exporter's `plan` as main runs it; the gather as the renderer runs it, without Electron), ten warm
runs each:

| Project | Elements | Gather (all lowerings) | First plan | Warm plan (median, max) | Sent (structured clone) |
|---|---|---|---|---|---|
| `fixtures/sample-bedrock-addon` | 33 | 1.5–2.5 ms | 1.4–6.1 ms | 1.1–2.0 ms | |
| Made-up: 17 starters in 17 namespaces (18 kinds; 54 go, 52 with changes, 112 left out) | 300 | 5.1–8.7 ms | 3.3–4.8 ms | 2.4–3.9 ms, 5.8 ms | 176,275 bytes, 0.5–0.8 ms |

Cold, in a fresh process: the ground (facts, block and item tables, default states) loads in 300 to 319 ms, the first
gather of the sample in 30 to 36 ms, its first plan in 17 to 23 ms. The project's pictures and sounds (23,735 bytes in
the made-up project) are read from disk by main for every request (`readAssets`, `app/src/main/bedrock-export/plan.ts`).

**Answer:** a whole plan is far inside 1 s and 300 ms; main need not re-plan only the changed elements (D-e's fallback
is not needed), and the renderer's per-element cache is not needed for time (it may stay as a simple keyed memo if
B1432's in-app timing asks for it). What spends the second is the wait: a trailing debounce of 1 s cannot meet "within
1 s of an edit". Recommended: plan at once on the first edit, then at most once a second while typing (a throttle with a
trailing run), at once after a save; load the ground when a Bedrock or Both project opens, not on the first edit; cache
the asset reads in main by path, size and modified time.

### BPQ3 Bedrock's component names and value shapes

From the package's forms (`forms/block/components`, `forms/item/item_components`,
`forms/entity/entity_component_definitions`; the block and entity forms' `dataVersion` is 1.26.60, the item form's
1.26.50, so the item shapes are "(verify at implementation)" for 1.26.60): blocks 53 components (30 objects with 69 first-level fields, 13
enumerations), items 44 (43 with 91 fields, 4 enumerations; the item schema itself only says `components: object`, so
the forms are the only source), entities 411 (181 of them goals, 384 with 2,051 fields, 221 enumerations). Ranges are
almost never given (12 entity fields, none for blocks and items), so ranges stay MSM's own `values` facts. The
schema files agree with the forms for blocks (48 in `block_components_components.schema.json`).

| Compact shape a target | Bytes (JSON) | Gzip |
|---|---|---|
| Everything one level deep | 294,261 | 24,832 |
| Names only, three groups | 15,275 | |
| Blocks and items: kinds, first-level fields, enumerations of at most 12 | 11,286 | 2,396 |
| Entities: names only | 12,736 | 2,841 |
| **Recommended** (the two rows above, `minecraft:` dropped) | **23,064** | 5,125 |

The recommended shape is about 46 KB in `app.asar` for two targets (the facts are bundled once a target), over B1429's
40 KB share. Either the share becomes 50 KB (the plan's `app.asar` total 190 KB, leaving 827,704 bytes) or the entity
names wait for B1438's mob section behind their own loader. Unknown names are a warning (D4), so names-only for
entities is enough for the first version.

### BPQ4 Behaviour-pack files MSM has no element for

Microsoft's list and the package's catalogue name these behaviour-pack folders: MSM writes `blocks`, `entities`,
`functions` (with `tick.json`), `items`, `loot_tables`, `recipes`, `spawn_rules`, `structures`, `texts`,
`manifest.json` and `pack_icon.png`; it has **no element for** `animation_controllers` and `animations` (behaviour),
`biomes`, `cameras/presets`, `dialogue`, `feature_rules`, `features`, `item_catalog` (`crafting_item_catalog.json`),
`trading`, `voxel_shapes` and `scripts` (the Script API, reserve B1323). Every one of them is text (JSON, `.mcfunction`,
`.lang`, `.js`) but `structures/*.mcstructure` (NBT) and the pack icon. So a Bedrock file of your own is text in every
case but one, which D-d's kept route takes.

MSM's own exports, counted over the 418 library entries on mc-26.4 (`measured.json`, `libraryFilesMc264`): behaviour
`blocks` 105 files (largest 3,535 bytes), `entities` 39, `items` 64, `recipes` 144, `loot_tables` 40, `spawn_rules` 6,
`functions` 40 `.mcfunction` and 2 `.json`, `structures` 90 `.mcstructure` (2,195,186 bytes, largest 119,182), `texts`
418 and 418; resources `models` 76, `animations` 39, `animation_controllers` 39, `entity` 39, `textures` 112 JSON and
227 PNG. Public MIT samples were not counted (see Sources).

The checks a Bedrock file of your own needs: its path inside a folder its pack takes, with an ending that folder takes
(`tools/check-bedrock-addon`'s `folder` rule, which must move into the exporter or the facts as `behaviourFiles?`);
names of letters, digits, `_`, `-` and `.` only, no `..`, no leading `/`; never a path MSM writes itself
(`manifest.json`, `pack_icon.png`, `texts/*.lang`, `texts/languages.json`, the shared lists: the assembler already
refuses that as `identifier-clash`, "It writes a file the add-on keeps for its own lists", `assemble.ts` 398); `scripts/`
refused until B1323 (it needs a script module in the manifest); JSON that parses; identifiers it declares within the
facts' pattern and outside the reserved namespaces; a size cap. The JSON schema check stays in `tools/` (the package is a
devDependency of `@msm/tools` only).

### BPQ5 The round trip

The sample exported on each target writes 59 files: 58 with an origin plus the report. 25 of its 33 elements go (17 as
they are, 8 with changes) and 16 parts are left out.

| Files | Count | Today (B1318's route into a Java project) | As Bedrock files of your own (D4) |
|---|---|---|---|
| Behaviour files made by elements (blocks 7, items 3, entities 1, spawn rules 1, recipes 3, loot tables 2, functions 3) | 20 text | listed, not brought in | back byte for byte: all 20 decode as UTF-8 and encode to the same bytes |
| Structure | 1 binary | listed | back byte for byte by the kept route |
| Resource files made by elements (models 3, entity 1, animations 1, animation controllers 1) | 6 text | not brought in | back byte for byte |
| Pictures and the sound | 15 + 1 binary | back, equal pixels and bytes | the same |
| Shared lists (`terrain_texture`, `item_texture`, `flipbook_textures`, `sound_definitions`, `sounds.json`) | 5 text | read to place pictures and sounds | made again by the assembler from the elements, which are gone: they must come back as own files merged with MSM's, or differ |
| `texts` (pack name and every element's name) | 6 text | back as Java language lines | made again from the lines |
| Manifests, icons | 2 text, 2 binary | name and description read | equal only when the record (UUIDs, version) is taken from the incoming manifests and MSM's version is the same (`metadata.generated_with` names it) |

**Answer:** MSM's own add-on cannot come back "with its elements as they were made": the lowering is lossy (16 parts
left out of the sample, and a Bedrock block file does not say which MSM block type or behaviours made it). It can come
back **byte for byte as Bedrock files of your own** with its pictures, sounds and words as today, provided (a) the
record is read from the incoming manifests, (b) the shared list files of the add-on merge with the lists the assembler
writes (by key, MSM's entries first, a clash a warning), and (c) the differences named are the manifests'
`generated_with` when MSM's version differs and the report. E8 should say this.

### BPQ6 Bedrock's folders on Windows

From Microsoft's GDK page (updated 2025-11-11) and Getting started (2026-01-28): since 1.21.120 the game keeps creator
content in `%appdata%\Minecraft Bedrock\users\shared\games\com.mojang`, with `development_behavior_packs`,
`development_resource_packs`, `development_skin_packs`, `behavior_packs` and `resource_packs`; Preview in
`%appdata%\Minecraft Bedrock Preview\users\shared\games\com.mojang`; the old UWP game in
`%localappdata%\Packages\Microsoft.MinecraftUWP_8wekyb3d8bbwe\LocalState\games\com.mojang`. Content errors go to
`%appdata%\Minecraft Bedrock\logs\` (Preview: `...\Minecraft Bedrock Preview\logs\`) when logging is on in the game's
Creator settings. Worlds are per user (`Users\<user>\games\com.mojang\minecraftWorlds`), as `locations.ts` already reads.

`locations.ts`' names hold (`Minecraft Bedrock`, `Minecraft Bedrock Preview`, `Users` matched without case,
`games/com.mojang`, the UWP path). New names for B1430, each "(verify at implementation)": the user folder `Shared`
(written `shared` by Microsoft; matched without case), `development_behavior_packs`, `development_resource_packs`, and
the `logs` folder for the check page. **How to tell which:** the folder that exists; both release and Preview when both
exist (release first); the UWP folder alone means a game older than 1.21.120, which cannot load packs whose
`min_engine_version` is 1.26.60, so MSM does not write there and says to update Bedrock.

### BPQ7 Opening Bedrock

Microsoft's Editor page (updated 2026-11-06) gives the registered links `minecraft://` for the retail game and
`minecraft-preview://` for Preview (with `creator/?Editor=true` for the Editor), opened by Windows' protocol
associations, and says a launch argument "is applied during startup; it doesn't switch an already initialized game".
So the call is main's own `shell.openExternal('minecraft://')` (or `minecraft-preview://`), through an injected
`openExternal` dependency as `bedrock-export.ts` injects `openPath` (line 375), which a test replaces; never a link in
the window (`window.ts` 87 lets the window open `https://` only). With Bedrock already running the link at most brings
it forward (verify at implementation). Since "development pack folders are updated each time Minecraft is launched", a
**new** pack folder may not be seen by a running game: Reload's words need a second line ("If it does not change, close
Bedrock and open it again"), and the check page asks it. The existing **Open in Minecraft** (opening the `.mcaddon`,
which imports it) stays for Export.

### BPQ8 The library on Bedrock

Every starter (99: 27 plus 72 Creator flows) and example (318 on mc-26.3, 319 on mc-26.4, which adds
`example_dispense_behaviour`, left out) exported by the real exporter; the counts are the same on both targets:

| Group | Entries | Nothing left out | Whole | With changes | Partly | None or empty |
|---|---|---|---|---|---|---|
| Starters (not flows) | 27 | 1 (`custom-sword`) | 1 | 0 | 21 | 5 |
| Creator flows | 72 | 11 | 1 (`food`) | 10 | 36 | 25 |
| Examples | 318 / 319 | 61 | 3 | 58 | 90 | 167 / 168 |
| All | 417 / 418 | **73** | **5** | 68 | 147 | 197 / 198 |

By group, the flows that leave nothing out: blocks 1 of 19 (`simple-block`), gear 2 of 9 (`weapon`, `totem`), food 2 of
3, mobs 6 of 9 (`pet`, `farm-animal`, `mount`, `flying-mob`, `water-mob`, `boss`); magic, worlds, vehicles, scripts and
games none. The examples: Redstone 29 of 29 (structures), Entities 17 of 22, Items 5 of 14, Blocks 3 of 37, Popular
ideas 2 of 17, and one each of Text, Loot tables, Structures, Entity models and Entity animations. Per entry:
[`library-fit.json`](library-fit.json).

Of the 68 that go with changes, **28 change only names** (Bedrock's identifier rule on `/`, `-` and `.`); in a Bedrock
project, where names keep to Bedrock's rule, they go whole. For D-f: **Works on Bedrock** is the 73 (as planned), and
**Goes with changes** belongs on the 40 whose changes are more than a name; "whole" is too strict to mark.

The largest gaps: block types that need code (stairs 22 elements, blocks that hold items 18, buttons 12, doors, pressure
plates and walls 11 each, fences, gates and trapdoors 10 each, panes and rods 8 each; reserve B1324), recipes left out
because what they need is left out (131), functions with a line without a Bedrock form (47), function tags other than
tick (27 entries), and the Java-only kinds (games, world setup, worldgen). In a Bedrock project the Creator would fold
61 of 72 flows under **Java only**, and New project would show 12 starters first.

New Bedrock starters (B1440), each within ADR 0155 D6:

1. **Building blocks** (a block set): plain cubes, a pillar with its axis, a facing block, and optionally a slab (goes
   with changes: "its double slab"); sound groups from the facts' `soundGroups` only (else "its sounds" is noted); no
   tool requirement ("its tool"); shaped and stonecutting recipes; loot tables dropping the block. No stairs, walls,
   fences or doors (B1324).
2. **A tool set**: pickaxe, axe, shovel, hoe and sword with durability, damage and digger; recipes over the mod's own
   material. Goes with changes until the digger's speeds are checked ("its mining speed", 16 parts in the library);
   armour waits for worn looks (reserve B1322; "its look when worn").
3. **A creature with spawn rules**: its own model, idle and walk animations only (others are "not yet"), a loot table,
   category `creature`, on the ground, rule `mob`, biomes by Bedrock names rather than tags (tags are "not checked"),
   no growing up or taming.
4. **A crafting set**: two or three items with shaped and shapeless recipes over the mod's items and Minecraft items the
   item tables carry; no result components and no item tags without a Bedrock twin; a furnace recipe goes with changes
   ("its cooking time and experience").
5. **A structure**: a template of plain blocks named without `/`, no block entities and no entities.

### BPQ9 Where the two kinds go

Every built-in plugin's index is imported statically by `app/src/renderer/src/plugins/built-in.ts`, so a kind's
declaration is first paint wherever it lives; only its lowering, validators and search words can be lazy. esbuild
(minified, `@msm/*` external): the plugins' indexes are 13 KB (models-anim) to 322 KB (blocks-items), their `bedrock/`
chunks 2.2 KB to 70.3 KB (blocks-items). A scratch `@msm/plugin-bedrock` index with both kinds, two templates, a lazy
validator and lazy search words is **1,392 bytes** (668 gzip); its scratch lowering 610 bytes. In `blocks-items` and
`resourcepack` the kinds would cost about the same first paint (about 600 bytes a kind) and add the merge to the 70 KB
block chunk the On Bedrock tab loads.

**Answer:** D-d holds, one new plugin, but B1433 needs a **first-paint share of about 1,500 bytes** (the plan gives 0)
and owns files the plan does not name: the kinds' schemas in `packages/schemas/mcdoc/msm/` (a new `bedrock.mcdoc`, the
element dispatch, `symbols.json`) and `packages/schemas/src/msm/symbols.ts`, and the registration in `built-in.ts`.

### BPQ10 What a world needs to load development packs

The package's "World Packs" document (MIT) describes `world_behavior_packs.json` and `world_resource_packs.json` in the
root of a world folder, each entry with `pack_id` and `version` (sampled as `[1,0,0]`); hosting providers' guides add
that `pack_id` is the manifest header's UUID (not the module's) and that the version must equal the header's. No
Microsoft page read says more. MSM's formats need no experiment. Not answerable here, left to the user's Windows check
(questions for `bedrock-projects-check.md`):

1. With the two packs in the development folders and only the two lists written, does the world open with both packs
   on (Settings of the world, Behaviour packs and Resource packs, Active)?
2. After **Reload** with the world open, then left and opened again: does a changed block show? If not, after closing
   and opening Bedrock?
3. Does Bedrock write a file of its own beside the lists (such as a pack history), and does it change the lists?
4. Does the content log (`%appdata%\Minecraft Bedrock\logs\`, with logging on) show any error for the sample add-on?

### BPQ11 Bedrock tooling in a Linux container

- **Bedrock Dedicated Server for Linux** exists (Ubuntu 22.04 or later; this machine is Ubuntu 24.04 x86_64). Mojang's
  public download list names `bin-linux/bedrock-server-1.26.71.1.zip` (release) and `bin-linux-preview/
  bedrock-server-1.27.0.22.zip` (Preview) on 2026-12-16; a 1.26.60 build's address is "(verify at implementation)".
  The release build is newer than the paired 1.26.60, which a pack's `min_engine_version` of 1.26.60 allows. Its size
  could not be read (the server did not answer a header request); the page says 180 MB to 1 GB of disk.
- **Terms:** the download page's button sits under the tick box "I agree to the Minecraft End User License Agreement
  and Privacy Policy". The EULA says nothing about automated local checks and forbids giving copies of Mojang's
  software to anyone, so the server may live in the scratchpad only, never in the repository, a cache or CI (D-h). The
  agreement is the user's; it is not recorded in `docs/HANDOFF.md`, so nothing was downloaded or run. **The server check
  waits for the user's agreement.**
- **How a check would run** (from public pages, each "(verify at implementation)"): unzip into an empty scratch folder,
  `LD_LIBRARY_PATH=. ./bedrock_server` headless with the console on stdin; the add-on's packs in the server's
  `development_behavior_packs` and `development_resource_packs` (or `behavior_packs`), a world under `worlds/<name>/` with
  the two lists, `content-log-file-enabled=true` in `server.properties`, a planted fault (an unknown component) to see
  the content log name it, `stop` on stdin; time and size measured then.
- **Minecraft Creator Tools** (`@minecraft/creator-tools` 0.23.1, MIT) has `mct validate`, which checks a project
  "against Minecraft rules", but its own quick start begins with `mct eula` ("Accept the Minecraft EULA (one time)"), and
  its `dedicatedserve` fetches the server. So it too waits for the user's agreement; it was not installed (125 MB) or run.
- **Checked offline instead:** `tools/check-bedrock-addon` already proves, on the sample and on every library entry on
  both targets, in CI: manifests, UUIDs, the dependency, folders and endings, identifiers, references, no `$msm`
  leftovers, format versions, JSON, structures read back, icons, origins, zips, determinism and every JSON file against
  the package's schemas with MSM's corrections. What only Bedrock shows: components the game refuses at load, the
  content log, the world lists, the development folders.

**Recommendation:** move B1441 to **reserve B1445**, run on the user's word once they agree to the EULA and privacy
policy (the main session records it in `docs/HANDOFF.md`); until then the offline checks above and the user's Windows
check (BPQ10's questions) stand in. If the user agrees before wave P4, B1441 may run as planned, on the server's
release build, in the scratchpad.

### BPQ12 What "a Bedrock project" is in the model

D-b holds: every place below keeps reading `project.targets[0]` as the Java target, and the edition changes what it
offers or says, never the target. 147 lines in `app/src`, `packages/core/src` and `packages/exporters/src` read
`.targets`; nearly all read the target's facts and need nothing. The ones that decide something:

| Place (at `2ca2e91f`) | Today | In a Bedrock or Both project |
|---|---|---|
| `renderer/src/components/NewProjectDialog.tsx` 188–202, `wizard/wizard-model.ts` 529–545 | the versions offered; "Export for Bedrock: not yet for this version" by `measured(facts)` (`placeTemplate`) or `loadBedrockAddonFacts` | the default target among those with `loadBedrockAddonFacts`; use the hook (`own(...)`), not `measured()`, which tests another fact |
| New project's namespace (`NewProjectDialog.tsx` 370–371: the folder's name) | Java's rule (`-` and `.` allowed) | **not given by D-b:** a Bedrock project needs Bedrock's rule for the namespace too (no `-` or `.`, not reserved), or every element's name changes on export |
| `components/Toolbar.tsx` 375–430 (install target and loader) | Play's launcher instance | Bedrock: Test in Bedrock instead (B1434); Both: both; the loader's words hidden in a Bedrock project, `msm.loaders` untouched |
| `components/UpgradeTargetDialog.tsx` 628, `session/upgrade/dry-run.ts` 501–513, `session/project-session.ts` 1962–2121, 2268–2302, 2505–2508 | move, move back, an older version | offer only targets with Bedrock facts; `madeDown` to `mc-1.21.11` refused in words; the migrations unchanged (Java data); the status bar's count planned again after a move |
| `session/project-session.ts` 2584, 5556, 4895 | open and load the target | unchanged |
| `preview/PreviewPanel.tsx` 205 | the preview's target | unchanged; **On Bedrock** first (B1437) |
| `components/home/YourMods.tsx` 137–139 (`madeForWords`) | "Minecraft 26.4" on Home's card | the Bedrock words of D-b ("For Bedrock 1.26.60"); **not in B1427's owner files** |
| Try it (`tryit/`) | Java's preview | unchanged, with the line (B1437) |
| `main/menu.ts` 193–210, the toolbar's Export | every export | unchanged (D11); **Export for Bedrock…** first in the toolbar in a Bedrock project |
| `ai/project-context.ts`, `search/sources/index.ts` | the target in the helper's context and search's filters | the edition beside the target (B1443, B1435) |

**Answer:** confirm D-b, with two additions for the fold: a Bedrock or Both project keeps its **namespace** to Bedrock's
identifier rule from New project on (B1427, or B1436's names as you type extended to the namespace), and Home's
**made for** words follow the edition (`YourMods.tsx`, a file to name in B1427's or B1437's row).

### BPQ13 Sizes against the shares

| Thing | Measured | Share | Fits |
|---|---|---|---|
| The field notes' machinery (scratch: pointer resolve, notes by field and section, the note and head components) | 1,303 bytes minified; a real one with the form's hooks likely 4 to 8 KB | B1436: 16 KB renderer, 1,300 first paint for the hook | yes |
| The marks' JSON (73 entries a target, both targets, with or without changes) | 4,647 bytes compact, 5,729 pretty, 710 gzip | B1435: 10 KB renderer | yes, if it is lazy: `@msm/plugin-library`'s index is first paint (`built-in.ts`), so an import there would cost 4.6 KB of first paint |
| The facts' new members (BPQ3's recommended shape and the behaviour file types) | 23,064 bytes a target plus about 1 KB, about 48 KB for two | B1429: 40 KB `app.asar` | **no**: 50 KB, or the entity names later |
| `@msm/plugin-bedrock` (BPQ9) | index 1,392 bytes; lowering 610 bytes, a real one with checks and the merge likely 4 to 10 KB | B1433: 0 first paint, 14 KB renderer | **first paint no**: about 1,500 bytes |

## What it changes

For the fold (B1428), ADR 0160 and the plan:

- **D1 / D-b:** confirmed; add the Bedrock namespace rule from New project on and Home's made-for words (BPQ12).
- **D3 / D-e:** drop "re-plan only the changed elements": a whole plan is 2 to 6 ms for 300 elements; plan at once then
  at most once a second, load the ground when the project opens, cache asset reads (BPQ2).
- **D4 / D-d:** one new plugin confirmed; a Bedrock file of your own never takes a path MSM writes, `scripts/` refused,
  `.mcstructure` by the kept route; the add-on's shared lists merge with MSM's; the round trip of MSM's own add-on is
  Bedrock files of your own byte for byte (with the record read from its manifests), not its elements (BPQ4, BPQ5).
  E8 amended.
- **D5:** the GDK folders, `Shared`, the two development folders; no UWP writes; `minecraft://` and
  `minecraft-preview://` through main's injected `openExternal`; Reload's second line; the logs folder on the check
  page (BPQ6, BPQ7, BPQ10).
- **D6:** `at` for 1,180 parts by literals and indexes, 176 through `$msm.at` on references, 40 by splitting the mob's
  settings part; the name parts as `section: 'name'` without `at`; E3's named list holds the structure-internal parts
  and the geometry notes; `components?` in the recommended shape (BPQ1, BPQ3).
- **D10:** B1433 first paint about +1,500 (the plan's total +5,000 still fits the 58,108 of room if the fold moves it
  from another share or raises the total to +6,500); B1429 `app.asar` 50 KB (total +190 KB); the marks lazy (BPQ13).
- **D-f:** Works on Bedrock = the 73; **Goes with changes** on the 40 whose changes are more than a name (BPQ8).
- **B1441:** to reserve B1445 until the user agrees to the EULA and privacy policy (BPQ11).

Briefs the answers move: **B1427** (namespace rule; made-for words if it takes `YourMods.tsx`), **B1429** (share;
shapes from the forms; `behaviourFiles?` with the folder rule), **B1430** (the new folder names; UWP not written),
**B1431** (the classes above; `$msm.at`; split the settings part), **B1432** (no delta re-plan; throttle; ground preload;
asset cache), **B1433** (first-paint share; the schemas' files; own-file paths; list merge), **B1434** (the links; Reload's
words), **B1435** (lazy marks; the mark mapping), **B1439** (the round trip as Bedrock files), **B1440** (the five starters
above), **B1441** (reserve).

## Not measured, and what a later check needs

- Public MIT behaviour-pack samples (`microsoft/minecraft-samples`): GitHub access to it was not enabled here.
- Electron's own timings for B1432 (the measurements above are Node's; module loading here was TypeScript through the
  workspace hooks, 1.3 to 1.4 s, which a bundled main does not pay).
- Bedrock Dedicated Server, Creator Tools' `mct validate` and the server's size: wait for the user's agreement.
- Everything about the game on Windows (folders, links, a running game, world lists, the content log): the user's check.
