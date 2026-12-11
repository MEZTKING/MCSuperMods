# ADR 0150: Change anything in Minecraft: start from, or change, any of Minecraft's own files, read from the user's own game when asked

Drafted by the orchestrator on 2026-12-10, while the Minecraft 26.4 plan ([ADR 0149](0149-minecraft-26-4-release.md), `PLAN-minecraft-26-4.md` (deleted at its close B1217, folded into ADR 0149)) is open and runs in parallel. The user asked the same day: "Allow importing the textures if you bought the game so you can edit them yourself and whatever else mcsupermod can do". The plan is [`docs/PLAN-change-minecraft.md`](../PLAN-change-minecraft.md) (briefs B1221 to B1233; reserves B1234 to B1236).

**Status: Proposed (2026-12-10).**

## Context

**What exists today, for textures only** (read at `78c0c876`):

- [ADR 0129](0129-home-shows-everything-varied-ideas-minecraft-textures.md) D4: **Start from a Minecraft texture** (the texture painter, the Block, Item, Mob and Particle Studios' picture fields, New texture's **Start from**) and **Change a Minecraft texture** (a Home tile under **Looks and sounds**, the palette command `changeMinecraftTexture`, search). Code: `app/src/renderer/src/components/mc-textures/` (`catalogue.ts` with six folders, block, item, entity, particle, gui and painting; `MinecraftTexturePicker.tsx`; `picture-change.ts`, which writes a change at the same path in the project's `minecraft` namespace as one undo step and MSM's own `.png.mcmeta` when the picture is still a strip), `components/home/minecraft-texture-tile.ts`; e2e `minecraft-textures-path` over a made-up `.minecraft` whose jar holds MSM's own stand-in pictures (`app/test/helpers/synthetic-jar.ts`); guide `docs/guide/pictures.md` "Start from a Minecraft texture" and "Change a Minecraft texture".
- The pictures come from the extracted-asset cache of [ADR 0011](0011-client-jar-asset-extraction.md) (`@msm/interop` `minecraft-install/`, `ASSET_CACHE_SCHEMA_VERSION` 8 since ADR 0129 added every `textures/entity/` and `textures/gui/` file). The cache keeps what the previews need: models, block states, item definitions, block and item textures with their sidecars, `en_us.json`, the placed features, the looks folders of [ADR 0121](0121-live-views-looks-and-sounds.md), the structure templates of [ADR 0122](0122-live-views-assembled-structures.md), the target's `worldgen.terrainPreview.dataFolders` and the app's `LIVE_VIEW_DATA_FOLDERS` and `LOOKS_DATA_FOLDERS`. It is not every file: no `environment/`, `misc/`, `map/`, `colormap/` or `font/` textures, no `particles/` descriptions outside the looks list, no advancements' tags beyond the views' list, and so on. Its files are "never committed, bundled, exported, written into a project or sent to the AI helper" (`app/src/shared/platform.ts`).
- Minecraft's sounds are played in place from the launcher's asset store ([ADR 0121](0121-live-views-looks-and-sounds.md) D3; `@msm/interop` `asset-index.ts`, `readAssetObject`): only the keys `minecraft/sounds.json`, `minecraft/sounds/**.ogg` and the unifont archives and includes, at most 16 MB, never cached, copied or written.
- Other readers that already serve one kind each: `readStructureTemplates` (ADR 0122), `readDataFiles` (only folders the cache keeps; ADR 0120 D11), `readWorldgenFiles` (ADR 0119), `readLangNames` (the vanilla names of search, ADR 0124 D3); the World addition Studio's **Make my own copy** of a vanilla placed feature (`studios/blocks-items/AdditionStudios.tsx`).
- The upgrade report's part **Minecraft changed these too** ([ADR 0136](0136-version-upgrades-noticed-moved-and-explained.md) D11, `components/upgrade/parts/VanillaFiles.tsx`) already lists every element whose lowered file replaces or adds to one of Minecraft's own files that the newer version changed, with both of Minecraft's versions side by side when both are set up. It reads elements only, not assets.
- Every target vendors `vendor/mcmeta/files.json`: every path of Minecraft's own resource and data files with a short hash (25,116 paths on 26.3, structure templates left out), read by `tools/diff-targets` and `tools/coverage-check`; it is not loaded by the app.
- A project can already hold an element in the `minecraft` namespace (Add with the namespace typed; the function tag and trade templates default to it), so an override at Minecraft's own path is possible by hand today, with no picker, no copy of Minecraft's content, no sign that it changes the game and no way back but deleting it.

**What the user's game holds** (counted on 2026-12-10 from the 26.3 client jar in Loom's cache and the 26.3 asset index `26.3-34.json`, paths and counts only, no content read): the jar is 41.5 MB with 34,227 entries, of which 22,258 sit below `assets/minecraft/` and `data/minecraft/` (16.0 MB inflated): 4,195 models, 1,289 block states, 1,659 item definitions, 116 particle descriptions, 93 shader files, 13 atlases, 9 fonts, 46 equipment files, 6 post effects, 5 `texts/` files (splashes, credits, end poem), 4,352 textures with 218 `.png.mcmeta` sidecars (53 of them GUI sprites' scaling), `lang/` with only `en_us.json` and `deprecated.json`; 2,044 recipes, 1,882 advancements, 1,476 loot tables, 1,710 structure templates, 929 tag files, 1,005 worldgen files, 472 villager trades and 83 trade sets, 52 damage types, 5 dimension types, 44 enchantments, 4 dialogs, 6 predicates and the other registries; no `function/`, no `item_modifier/` and no `dimension/` folder; three built-in feature packs under `data/minecraft/datapacks/` (`minecart_improvements`, `redstone_experiments`, `trade_rebalance`). The asset store adds `sounds.json`, 4,961 sounds (70 of them music, 22 music discs), 144 more languages, the title screen's six panorama pictures and overlay, the unifont files and the two built-in resource packs.

**How Minecraft takes a pack's file at its own path** (well known, each to be measured by the spike B1223; "(verify at implementation)" until then): most files are replaced whole by the highest pack; a language file is merged line by line; `sounds.json` is merged event by event, and an event with `replace: true` drops the lower packs' sounds for it; a tag is merged with the lower packs' unless it says `replace: true`; fonts and atlases are combined across packs; a data pack's `pack.mcmeta` `filter` hides files of the packs below it; a Fabric mod's own resources sit above Minecraft's and below the user's resource packs.

## Decision

### D1. One picker for every one of Minecraft's files

**Change something in Minecraft** opens one picker of every file of the user's own Minecraft that a pack can change, grouped in plain words (Pictures, with their own folders; Sounds and music; Words; Block and item looks; Particles; Fonts; Screen effects; Crafting and smelting; Drops and chests; Advancements; Lists of things (tags); Mobs' looks and sounds; Enchantments; Damage; Paintings, banners, trims, pots, horns and songs; Trades; Dialogs; Dimensions; World generation; Buildings), with a search box, names in words (from the user's own language file where the thing has a name, else from the file name, as the texture picker names textures today), small pictures where the file is a picture, and ids only under **More options**. Selecting a file shows its live view before anything is written (D7). The same picker opens from Home (a tile under **Looks and sounds**), the palette, search and each Studio's **Start from Minecraft's …**.

A path is placed in the picker by host logic over public data only: the target's folder records (`Target.folders`, and from plugin API 1.49.0 the optional `dataSince?` of ADR 0149 D4) and each registered kind's `folder` and `registry`. No folder name is written in the app. A path whose folder maps to no kind is either a picture, a sound event, a language line or a `texts/` file (handled here), or it is on a named list of files not offered, each with its reason (the built-in feature packs, `gpu_warnlist.json`, `regional_compliancies.json`, `deprecated.json`); a test holds every folder of each target's `files.json` to one of these.

### D2. Read from the user's own game at the moment the user asks

A new reader serves the picker: the client jar's central directory, read once a run and kept in memory keyed by the jar's SHA-1 (paths and sizes only), and one entry at a time, inflated on demand (`@msm/interop` `minecraft-install/jar-index.ts` over an injected range reader; no new dependency: fflate inflates). The asset store's allowed keys widen to the 144 language files and the store's textures, still read in place and never cached. Main answers three new channels (`minecraft:listFiles`, `minecraft:readFile`, `minecraft:readFiles` with at most 64 paths), each path checked: jar paths only below `assets/minecraft/` and `data/minecraft/`, at most 16 MB a file, the jar found the way `extract` finds it. The extracted-asset cache is not grown (no schema bump): it stays the previews' store, and the texture picker moves onto the reader, so it lists every texture folder without a larger cache. Without the Minecraft folder set up, the picker says so and offers the set-up, as the texture picker does.

### D3. Two ways in, for every kind

- **Start from Minecraft's …** copies one file into the user's own namespace as a new element or asset under a name the user gives (the id made from it, as **Add to your mod** does), in one undo step, and opens it in its Studio. The copy keeps naming Minecraft's own things (a model's parent and textures, a biome's features), which the game has; only a reference to the copied file itself is rewritten. Nothing marks it as Minecraft's afterwards: it is the user's own.
- **Change Minecraft's …** writes the file at Minecraft's own path in the project's `minecraft` namespace, in one undo step, opens it in the Studio MSM already has for that kind (`studioFor`, else the schema form in words), and shows the line **This changes Minecraft itself** with **Compare with Minecraft's** and **Put Minecraft's back** (D8). If the project already changes that file, the picker opens the user's change, as the texture picker does.

How a change reaches the game follows how Minecraft takes the file (the spike's answers decide the details):

- **Replaced whole** (most files): the change is the whole file, first a copy of Minecraft's.
- **Merged by key**: a language change holds only the lines the user changed (Minecraft's other lines stay the game's); a sound change holds only the changed events, with `replace: true` on an event whose sounds were replaced; a tag change holds the user's additions without `replace`, and turns `replace: true` on only when the user takes one of Minecraft's entries out, with the sentence "This also takes out what other mods add to this list"; fonts and atlases add the user's providers or sources to Minecraft's.
- **Taken out**: a recipe or an advancement (and a loot table, if the spike shows it is safe) can be taken out of the game with the data pack's `filter`, where the spike shows the route works (a data pack, and a Fabric mod jar if Fabric honours it; where it does not, the export says so in one line).

### D4. Pictures and sounds: the gaps filled

- **Pictures:** every folder of `textures/` in the jar (adding sky and weather, screen effects, maps, grass and leaf colours, letters, effect icons, armour trims, palettes and the rest) and the store's title screen pictures; mob skins, armour layers (`entity/equipment/`) and paintings stay where they are. A change copies Minecraft's own `.png.mcmeta` beside it (an animation's frame order, timing and blending; a GUI sprite's scaling and border), and MSM writes its own sidecar only when the user changes the number of frames. The texture painter is unchanged.
- **Sounds:** **Change Minecraft's sound** opens a sound event (from the store's `sounds.json`) in a Sounds Studio with each of Minecraft's files on **Play**, **Replace with my sound**, **Add my sound** and **Keep Minecraft's**, and the subtitle in words. **Start from Minecraft's sound** makes a new event in the user's namespace that names Minecraft's sound files. MSM never copies a sound file of Minecraft's into a project: it plays them in place, and the user's own sounds come from the user's files. Music and music discs are sound events like any other.

### D5. Words: change any of Minecraft's words

**Change Minecraft's words** opens the Language Studio on **Minecraft's lines**: every line of the chosen language (English from the jar, the other 144 from the store), searchable by what it says and by what it names, each with Minecraft's text and the user's. The element `minecraft:<language>` holds only the changed lines; **Put Minecraft's back** works per line. A new live view draws a changed line in the game's own font beside Minecraft's (with the font view's drawing of ADR 0121), and Try it shows the changed names, closing the language row's limit in `docs/LIVE-VIEW-AUDIT.md` ("only `en_us` is read; other languages show nowhere"). The title screen's splash lines (`texts/splashes.txt`) open as a list with the splash drawn as the title screen draws it.

### D6. Data, buildings and worlds through the Studios that exist

Every data folder opens in its kind's Studio or the schema form in words with its live view: recipes in the Recipe Studio, tags in the Tag Studio (Minecraft's entries shown with the user's added and taken out), loot tables with **Roll it**, advancements as their tree, dimension types in their Studio, biomes, features, noise settings, carvers, structures, template pools and presets with the live world map and its **Compare with vanilla**, dialogs, variants, enchantments, trades and the rest. A structure template's `.nbt` is read through the reader and turned into a `minecraft:structure_template` element by the existing importer (the target's data version), so it opens in the Structure Studio. Vanilla ships no functions, so the picker lists none. A change to world generation or a dimension type says it shapes only land not made yet.

### D7. Everything visible live

The picker shows the selected file's live view before anything is written: the file as an in-memory element of the `minecraft` namespace over the project, drawn by the kind's own view (`BundleLiveView`), a picture at its size, a sound on **Play**. After a change the Studio's view follows each edit as it does for the user's own things. **Compare with Minecraft's** draws Minecraft's file and the user's side by side in the kind's own view where it takes two subjects (two pictures, two crafting pictures, **Roll it** and **The odds** on both, two advancement trees, two structures, the map's **Compare with vanilla**, **Play** on both), and the two files' text side by side under **More options** everywhere else. Try it uses the project's changes (pictures, recipes in its crafting table, drops, names); a part that does not follow is a named limit in the guide.

### D8. A change to the game is shown as one

The element list groups changes under **Changes to Minecraft** (a tag that only adds says **Adds to Minecraft's**), the asset list marks changed pictures, My things marks them, and the exports say how many of Minecraft's own files the pack or mod changes. A change is classified against the listing of the user's jar (or, without it, by its namespace and kind). Things to fix says, in plain words: a change that is the same as Minecraft's file (nothing changed: put Minecraft's back?), a change at a path Minecraft does not have on this version (it adds a file rather than changing one), a world generation or dimension change (new land only), and a tag change that takes entries out.

### D9. What is exported, and what MSM ships

The copies are written only into the user's project, only by the user's pick, one file at a time; MSM ships none, and the cache stays the previews' only. An export holds the project's files, changes included: the resource pack, the data pack, the combined export, the Fabric mod jar (a mod's resources sit above Minecraft's), a Map, and the data half of a Paper plugin (its card says the looks and sounds need the resource pack). [ADR 0066](0066-vanilla-pack-safety.md) applies unchanged: a change that names a thing only the Fabric mod jar registers is left out of the vanilla data pack, and its warning says that Minecraft's own file then stays. The guide says that a project's copies of Minecraft's files are copies of Mojang's work, fine in the user's own worlds, servers and packs, and that Minecraft's usage guidelines apply before publishing them. Library starters, examples, templates, `examples/`, the fixtures, the community repository and the docs site never hold a copy of a Minecraft file: a test holds the library and `examples/` to it (a tag that only adds and a language element holding MSM's own lines are allowed). This amends the cache rule above ("never written into a project") for files the user picks, as ADR 0129 D4 already did for pictures, and the asset store rule of ADR 0121 D3 for the language files and the store's textures.

### D10. Moving to another Minecraft version

The upgrade report's **Minecraft changed these too** covers the project's changed pictures and sidecars as well as its elements, and offers **Start again from the new one** for a changed file: the newer Minecraft's file becomes the change, with the user's old change shown beside it, in one undo step. Structure templates stay out of the comparison (`files.json` leaves them out: they change with the data version in every release). A three-way merge of the user's change onto Minecraft's newer file is a reserve (B1234). The migrations of ADR 0136 apply to a changed file as to any element of its kind.

### D11. The AI helper

The helper knows the picker and the two ways in, and may propose **Start from** or **Change** for a file it names (a new tool that the host runs: the host reads the file from the user's game and the proposal goes through the tray with **See it** and **Undo** like any other). Once a copy is in the project it is part of the project, and the helper reads it as it reads any element when it needs to; the cache and the picker's listing are never sent. New prompt lines fit the 110,300-character budget by rewording; a raise is the close's to record in [ADR 0125](0125-ai-helper-clarity.md) D7.

### D12. Findable

Home's tile **Change something in Minecraft** (under **Looks and sounds**) takes the place of **Change a Minecraft texture**, whose palette command and search words now open the picker on Pictures. The palette gains **Change something in Minecraft…** and **Start from something in Minecraft…**. Search answers phrases such as "change how stone looks", "change the cow sound", "change the stone bricks recipe", "rename diamonds" and "change creeper drops", and lists the picker's files by name from a source built in the search worker from the user's own game (no Minecraft word goes into `@msm/search`; nothing leaves the computer). Golden queries are added by hand.

### D13. No plugin API change

The catalogue, the reader and the copies are host code over public data: `Target.folders` (and `dataSince?` once ADR 0149's B1212 lands), the kinds' `folder` and `registry`, `applyChangeset`, `importStructureFile`, `readLangNames`. Nothing is stored about where a copy came from (no new `ElementMeta` member, which would need a plugin API minor and is dropped on load today); a change is known by its path. Plugin API stays as the 26.4 plan leaves it.

### D14. Budgets

First paint at most +1,500 bytes over each brief's measured base (the tile and the palette lines; every dialog, Studio, view and the reader's client lazy), under the stop line 5,767,168; the renderer at most +200 KB, all lazy (stop line 22,858,956); `app.asar` at most +80 KB (stop line 34,603,008); the AI prompt at 110,300 characters by rewording; one new e2e spec file, `change-minecraft-path`.

### Vetoable defaults

1. One Home tile, **Change something in Minecraft**, takes the place of **Change a Minecraft texture** (D12).
2. A tag change keeps what other mods add unless the user takes one of Minecraft's entries out (D3).
3. A language change keeps only the lines the user changed (D3, D5).
4. Recipes and advancements can be taken out of the game through the pack's filter where the spike shows it works (D3).
5. MSM never copies Minecraft's sound files into a project; it plays them in place (D4).
6. Copies are made one file at a time by the user's pick; there is no "copy all of Minecraft's recipes" (D9).
7. A **Start from** copy is the user's own and is not marked as Minecraft's afterwards (D3, D13).
8. The AI helper may propose Start from and Change, and reads a copy in the project like any element (D11).
9. The guide's line on sharing copies of Minecraft's files (D9).

## Consequences

- Anything a resource pack or data pack can change in vanilla Minecraft can be started from or changed in MSM, in plain words, with a live view, Compare and Put back: the vanilla parity rule's "change vanilla's own files" row is covered (`docs/COVERAGE-AUDIT.md` section 3).
- The texture picker lists every texture folder and keeps Minecraft's sidecars; sounds and words can be changed for the first time; the language row of the live view audit loses its limit.
- Main gains a jar reader and three channels; the asset store reader allows the language files and the store's textures. The extracted cache is unchanged.
- Exports may now carry copies of Minecraft's files the user picked; the library never does.
- What stays out: blocks, items and mobs "made like Minecraft's" (their hardness, tools and behaviour are not in files; reserve B1235), the built-in feature packs and resource packs as sources (reserve B1236), a three-way merge on version moves (reserve B1234), and anything only code can change (the coverage audit's section 1.3).

## Status

Proposed (2026-12-10). The waves C0 to C4 go ahead on the user's request of 2026-12-10 and the standing words; the vetoable defaults are asked at the close with the checks (HANDOFF "Waiting on the user", the next free item). DESIGN gets its section 25 at the close.
