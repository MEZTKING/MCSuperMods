# ADR 0151: Bring in a pack or mod: open any data pack, resource pack or mod, see all of what it does, and change it in MSM's Studios

Drafted by the orchestrator on 2026-12-10, while two plans are open: the Minecraft 26.4 release ([ADR 0149](0149-minecraft-26-4-release.md), `PLAN-minecraft-26-4.md` (deleted at its close B1217, folded into ADR 0149); M1 and B1212 merged) and Change anything in Minecraft ([ADR 0150](0150-change-anything-in-minecraft.md), `docs/PLAN-change-minecraft.md` (deleted at its close B1233, folded into ADR 0150); B1221, B1222, B1224 and B1226 merged, B1225 running). The user asked the same day: "You should be able to import any mod datapack resource pack from online and edit it however you like. You should be able to see all parts of what it does and how tweak it to what you like". The plan is [`docs/PLAN-import-packs-and-mods.md`](../PLAN-import-packs-and-mods.md) (briefs B1237 to B1256; reserves B1257 to B1260).

**Status: Proposed (2026-12-10).**

## Context

**What MSM can bring in today** (read at `53822c51` and `81fd89c4`): a structure or building file (Import Structure…, Copy a building: `.nbt`, `.schem`, `.schematic`, `.litematic`, `.mcstructure`, [ADR 0145](0145-copy-a-building.md)), a Blockbench model (Import Blockbench Model…, Phase 5), pictures and sounds one at a time (Import assets), a world (Convert a world, [ADR 0146](0146-convert-a-world.md)), and, once ADR 0150's plan is done, any one of Minecraft's own files at a time. There is no way to open a whole data pack, resource pack or mod: a pack someone made, or one of the user's own from before MSM, can only be rebuilt by hand, element by element.

**What exists to build on:**

- **Reading a zip in place.** `@msm/interop` `minecraft-install/jar-index.ts` (B1221): `readJarIndex` and `readJarEntry` over an injected range reader, the central directory read once, entries inflated on demand with the size and CRC-32 checked, Zip64, encryption and hostile paths refused. Written for Minecraft's jar, it reads any zip.
- **Placing a file by its path.** `app/src/renderer/src/minecraft-files/catalogue.ts` (B1222): `minecraftPlaces` learns each kind's folder by lowering a probe element against the target (no folder name in the app), `placeOf` places a pack path as a kind, a picture, a sidecar, a language file, the sound events, a `texts/` file or a shader source; `copy-model.ts` `changeOf` turns a file's bytes into an element of its kind (JSON parsed, structure templates through an injected importer, tags and languages by their merge rules); `classify.ts` says whether a project file replaces, adds to or changes by key one of Minecraft's. Both are bound to the `minecraft` namespace today.
- **Changes shown as changes** (ADR 0150 D7, D8; B1225 running): the banner, Compare with Minecraft's, Put Minecraft's back, the sidebar group **Changes to Minecraft**.
- **Modrinth.** `@msm/interop` `modrinth/resolve.ts` ([ADR 0046](0046-modpacks.md) D6: a slug or URL to the newest Fabric version, pinned with SHA-1, SHA-512 and size; the app's generic user agent; an injected downloader) and `modrinth/updates.ts` ([ADR 0136](0136-version-upgrades-noticed-moved-and-explained.md) D9: one batched `version_files/update`). Modpacks pin extra mods and install them SHA-512 checked into the test instance (ADR 0046 D5).
- **The game folders.** `@msm/interop` `launchers/` and `instances/` find the official launcher, Prism, MultiMC, PolyMC and CurseForge folders and instances; `app/src/main/platform/try-it-worlds.ts` and `copy-building/world-files.ts` list worlds with their names.
- **Jobs on untrusted files** in an Electron `utilityProcess` (Copy a building, Convert a world: `app/src/main/copy-building/`, `convert-world/`), answers in parts, a process that ends without an answer refuses its job in one sentence.
- **Exports.** `@msm/exporters` `assets.ts` copies project assets under `textures/`, `sounds/`, `font/`, `texts/` and `shaders/` only (`EXPORTED_ASSET_FOLDERS`); anything else is `export.asset-skipped`. Vanilla pack safety ([ADR 0066](0066-vanilla-pack-safety.md)) and the passthrough check ([ADR 0050](0050-passthrough-data-pack-check.md)) act on elements at export.
- **Moving versions.** ADR 0136's Move to another Minecraft version (the target's `migrateFrom` over its change set) moves a project between MSM's targets only (26.3 and 26.4); nothing knows older pack formats.
- **The project model.** `Project.settings` is `Record<string, Json>` and is saved as written; `ElementMeta` keeps only its named members (ADR 0150 P9) but has the plugins' bag `meta.plugins` (plugin API 1.31.0, experimental). Core loads `content/` and `assets/` and ignores other folders of a project (verify at implementation: B1243's test).
- **The runtime's dev mode** writes `<gameDir>/msm-dev/biome-lists.json` after a Play (`engine-mod` `runtime/dev/DevBiomeLists.java`), read by main like a save (`worldgen-biome-lists.ts`).
- **The Java project eject** ([ADR 0033](0033-java-project-eject-v1.md), loaded on first use by [ADR 0126](0126-java-project-generator-loaded-on-first-use.md)) is MSM's route to code; MSM writes Java, it never reads it.

**What real packs and mods hold** (counted by the orchestrator on 2026-12-10 from Modrinth, the most downloaded projects with a version for 26.3; each file downloaded into the planning session's scratch folder, its SHA-512 checked against Modrinth's, listed and discarded; counts only, nothing kept or committed; the spike B1237 measures properly, against MSM's own kinds and schemas, on both targets):

- **35 data packs:** every download matched its SHA-512. 24 of 35 hold no file outside a folder MSM has a kind or asset role for (not counting root files such as `LICENSE` and `README.md`); in all, 862 of 37,023 files sit outside, 801 of them in one pack's folder for another mod (`data/lcmt/lostcities/`), the rest a handful each (folders other mods read, optional folders not named as overlays). 8 use overlays, 4 still have the plural folder names of 1.20 and before (`functions/`, `loot_tables/`), 21 declare 26.3's data pack format 121 and 6 declare 15 (1.20.1) with a range. Every one is also listed on Modrinth as a mod (`all_project_types` holds `datapack` and `mod`): the same content ships for the mod loaders.
- **40 resource packs:** 18 of 40 hold nothing outside the known folders; about 6,100 of 52,008 files sit outside, nearly all in folders other mods read (OptiFine's `optifine/` in nine packs, and `mcpatcher/`, `emf/`, `optigui/`, `polytone/`, `celestial/`, `fabricskyboxes/`), plus `__MACOSX/` and `.DS_Store` junk in three. 8 use overlays; only 2 declare 26.3's resource pack format 97.1, 16 declare 15 and cover newer versions by a range. Two packs hold files that are not strict JSON (9 files).
- **Licences:** 11 of 35 data packs and 24 of 40 resource packs are "All rights reserved" (`LicenseRef-All-Rights-Reserved`); others name MIT, LGPL, Apache, CC BY-NC-SA, CC BY-SA, CC0 or the author's own terms (`LicenseRef-…` with a link).
- **44 Fabric mods for 26.3** (the 25 most downloaded and 20 more from content categories, one over 25 MB skipped): all but three (Fabric API, Fabric Language Kotlin, Cloth Config) have Mixin configurations; about half name an access widener. The most downloaded are client and performance mods whose files are code and language files; a content mod (Biomes O' Plenty) holds 5,476 asset and data files beside 296 classes. Class files of four mods checked name Minecraft's classes by Mojang's names (Lithium 409 classes, AppleSkin 35, Biomes O' Plenty 278, Entity Culling 33; no `class_NNN` names), so a Mixin's target can be named in words from the class file's metadata, without reading any code.
- **Modrinth's API** (read 2026-12-10, no key): `GET /v2/search` with facets `project_type:datapack|resourcepack|mod`, `versions:<mc>` and `categories:<loader>`; a data pack project reports `project_type: mod` with `datapack` in `all_project_types`; `GET /v2/project/{id}/version` filtered by `loaders` (`datapack`, `minecraft` for resource packs, `fabric`) and `game_versions`, files with `sha1`, `sha512`, `size` and `primary`; `license` an SPDX id or `LicenseRef-…` in search, `{ id, name, url }` on the project, with `source_url`; `GET /v2/version_file/{sha1}` answers 404 for a file Modrinth does not know; the rate limit header says 300 a minute. **CurseForge's API** (`api.curseforge.com`) answers 403 without a key.
- **Pack formats across versions:** mcmeta's `summary/versions/data.json` lists 474 versions with their data and resource pack versions (26.4: 129 and 104; 26.3: 121 and 97; 1.21.4: 61 and 46; 1.21: 48 and 34; 1.20.1: 15 and 15).

**How the game takes a pack over a mod** (well known, each to be measured by the spike B1247 on both targets; "(verify at implementation)" until then): a world's data pack sits above every mod's data, and a selected resource pack above every mod's assets, so a file at a mod's own path replaces the mod's, a tag merges with the mod's unless it says `replace`, a language file merges line by line; the order of two mods' files at one path is not something to rely on.

## Decision

### D1. One door, four sources

**Bring in a pack or mod…** (File menu, a Home tile under **Start here**, the palette, search, and a pack or jar dropped on the window) opens one dialog with four source cards:

- **From a file or folder:** a `.zip`, a `.jar` or a folder (a pack's folder or one that holds it).
- **From my game:** the resource packs, worlds' data packs and mods of every game folder MSM finds (the official launcher's, each Prism, MultiMC, PolyMC and CurseForge instance, MSM's own instances), by world and instance name.
- **Find online:** Modrinth (D3).
- **From another site:** one sentence ("Download it in your browser, then bring it in From a file."), with **Open CurseForge** and **Open Planet Minecraft** in the browser.

Whatever the source, the next step is the same review (D6) before anything is written.

### D2. Read, never run

Main reads the chosen file in an Electron `utilityProcess` (the Copy a building pattern): a zip or jar through B1221's `readJarIndex` and `readJarEntry` (any zip, not only Minecraft's), a folder by a walk with real-path containment. The reader finds the pack's root (a zip that holds one folder with the pack inside is common), reads `pack.mcmeta` (leniently, D4), its overlays and filter, and names what the thing is: a data pack, a resource pack, both in one, a Fabric mod (`fabric.mod.json`), a Quilt mod (`quilt.mod.json`), a Forge or NeoForge mod (`META-INF/mods.toml`, `neoforge.mods.toml`). A Modrinth modpack (`.mrpack`), a Bedrock pack (`.mcpack`) and a world are refused with the sentence that points to the Modpack Studio, to nothing (Bedrock packs are not read; reserve B1260) and to Convert a world or Copy a building.

Limits, each refused in one sentence: 1 GB a file, 100,000 entries, 64 MB inflated a file, 4 GB inflated in all (verify at implementation against the census's largest pack), nested archives never opened (a mod's `META-INF/jars/` are listed by name and size), no path outside the root. Junk is left out and listed: `__MACOSX/`, `.DS_Store`, `Thumbs.db`, `desktop.ini`. Nothing in the file is ever run: class files are only named (D10).

### D3. Online: Modrinth in the app, every other site in the browser

**Find online** searches Modrinth's public API, no key: chips **Data packs**, **Resource packs** and **Mods**, filtered by the open mod's Minecraft version (`mcVersion` of its target; none open: the default target's) and, for mods, by Fabric; sorted by relevance with **Most downloaded** and **Newest**. A card shows the picture, name, author, downloads, the last update, the licence in words (D13) and **Open on Modrinth**. **Bring it in** fetches the project's newest version for that Minecraft version and loader, downloads its primary file into MSM's download cache, checks its SHA-512 against Modrinth's (a mismatch is refused and the file deleted), and goes on to the review. The only things sent are the words typed, the filters and the file asked for, with the app's generic user agent; nothing about the user's mod. Nothing is sent until the user presses Search. Requests stay under Modrinth's limit (300 a minute) by debouncing and one page at a time.

**Where did this come from?** on a file brought in from the computer or the game asks Modrinth for its SHA-1 (`/v2/version_file/{sha1}`) on the user's press, and fills the credit and licence (D13) when Modrinth knows it.

**CurseForge** needs an API key issued to an application, and authors can forbid downloads through the API; MSM does not search it: **Open CurseForge** opens the site, and the downloaded file comes in From a file (vetoable default 2; reserve B1257 for the user's own key, if the user asks). Planet Minecraft and other sites are the same.

### D4. What becomes what

Every file of a pack is placed by the kinds' own folders, as ADR 0150 places Minecraft's files, in any namespace (B1242 gives B1222's `placeOf` a namespace option):

- **A JSON file in a kind's folder** becomes an element of that kind at its own id (recipes, loot tables, advancements, predicates, item modifiers, tags, every data registry kind, world generation, dimensions, models, block states, item definitions, particles, fonts, atlases, equipment, post effects, waypoint styles, shader programs, `sounds.json`, language files). JSON is read leniently (a byte order mark, comments and trailing commas), and the review says how many files had comments that will not be kept.
- **A function** (`.mcfunction`) becomes a function element; **a structure template** (`.nbt`) becomes a structure template through `importStructureFile` with the target's data version.
- **Pictures, their sidecars, sounds, font files, shader sources and `texts/` files** become assets at their paths; `pack.mcmeta` becomes the pack settings element (its filter, overlays and features kept); `pack.png` becomes the pack picture.
- **Anything else** is **kept as is**: an asset below a reserved `kept/` folder that the exporters write byte for byte at its own path in its own layer (D7), shown with its text or picture and a reason ("Read by OptiFine, not by Minecraft"; "Read by the mod Lost Cities"; "A file Minecraft does not read"). Root files such as `LICENSE`, `README` and `CREDITS` are kept as is at the pack's root, so a licence notice travels with the pack.

Namespaces are kept as they are: each namespace of the pack becomes a namespace of the project, and none is renamed. Files in `minecraft` are changes to Minecraft and are shown as changes (ADR 0150 D8's banner, Compare and Put Minecraft's back; the classification is `classify.ts`'s). Files in another mod's namespace are listed as **Changes for other mods** (a tag that adds to `c:ores`, a recipe for another mod's machine).

The review's report **What this pack is made of** says it in plain words, grouped as the picker groups Minecraft's files (pictures, sounds, words, block and item looks, recipes, drops, advancements, lists of things, world generation, buildings, functions and the rest), with counts, then **Kept as is** with reasons and **Left out** (junk). No id appears outside More options.

### D5. Packs from other Minecraft versions

A pack says which versions it is for (`pack_format`, `supported_formats`, `min_format` and `max_format`, overlays' formats). MSM names that version in words from a new target fact, the **pack history** (D15): every release's data and resource pack versions and the data pack folder renames of 1.21 (`functions/` to `function/`, `loot_tables/` to `loot_table/`, `tags/blocks/` to `tags/block/` and the rest), vendored from mcmeta by `tools/sync-mcmeta`.

- **A pack for one of MSM's targets** (its format, or a range that covers one) comes in on that target, the newest it covers. A pack for 26.3 brought into a 26.4 mod is brought in on 26.3 and then offered **Move to Minecraft 26.4** through ADR 0136's Move, with its report.
- **A pack for an older version** comes in on the default target with the folder renames applied; each file is then checked (D6), and those that do not fit are kept as is with the sentence "Made for Minecraft 1.20.1: N files may not work on 26.3 and are kept as they are."
- **Overlays:** the overlay for the target's format is laid over the base files (that is what the game reads); the other overlays are kept as is with their entries in `pack.mcmeta`, so the exported pack still works on the versions it named.

### D6. Files MSM thinks are wrong

Each placed element is validated as MSM validates any element. A file that fails (MSM's schema is stricter than the game, the pack has a mistake the game shrugs off, or it is from another version) is **kept as is** by default, not made an element that would block every export (vetoable default 3). The review counts them; each one has **Make it editable**, which makes it an element whose problems then show in Things to fix like any other.

**Amended after the census (B1237, 2026-12-10).** Most refusals are only `schema.unknown-field` (66 to 100 % by sample; Blockbench's `credit` alone 988 of the sampled problems), and keeping those files as they are would leave about a quarter of a resource pack and a third of a content mod uneditable. So a file whose only problems are unknown fields **comes in editable**, with those fields kept byte for byte in the element and written back on export; **kept as is** stays the default for files of a type a mod's code registers (every `unknown-dispatch-key` sampled) and for older formats the target no longer reads (such as loot conditions under `condition`). The reasons' words are the census's ten causes in `docs/reference/spikes/b1237/README.md`.

### D7. The result: a mod of the user's own

**Bring it in** makes a new mod (vetoable default 1): a project folder named after the pack in the folder the user picks, on the target D5 chose, with the pack's namespaces, the elements written by core's save, the assets and kept files copied by main straight from the archive (bytes never cross to the renderer), a source record in `settings['msm.source']` (D13), and a copy of the original file in the project's `original/` folder (never exported, never sent to the AI helper; left out above 256 MB, or when the user unticks **Keep a copy of the original**), which powers **Compare with the original** and **Put the original back** for each file (vetoable default 6). **Add to my open mod** (under More options) brings the files into the open mod as one undo step and asks, for each id the mod already has, **Keep mine**, **Use the pack's** or **Keep both** (the pack's renamed).

**The round trip:** exporting a pack brought in and not changed gives every file back with the same content (JSON equal once parsed, structure templates equal once read, everything else byte for byte), with the exceptions listed (comments, key order, `__MACOSX`). A test holds it on MSM's own made-up packs.

The exporters gain the kept route: a project asset at `kept/<layer>/<path>` is written at `<path>` of `<layer>` (the resource pack, the data pack, and both inside the Fabric mod jar), byte for byte, with no schema. No plugin API change.

### D8. See all of what it does

Every mod, brought in or made in MSM, gets a page **What this mod does** (from the top of the sidebar, Home's mod card and the palette): what it adds and what it changes, in plain words, in groups:

- **Adds:** blocks, items, mobs, biomes, structures, dimensions, enchantments, paintings, songs and the rest, each by its name from the pack's own language file, else from its id in words, with its picture where it has one.
- **Changes Minecraft's:** the files in `minecraft`, as changes (ADR 0150 D8), with **Compare with Minecraft's** when Minecraft is set up.
- **Changes for other mods** and **Kept as is**, with their reasons.
- **What runs when** (D9).
- **Recipes and drops** in words ("4 Amber Planks from 1 Amber Log"; "A zombie drops 0 to 2 rotten flesh"), through the recipe pictures and the loot views' **Roll it** and **The odds**.
- **World generation** on the live world map (ADR 0119), with **Walk in it** in Try it.
- **Pictures, sounds and words**, with Play.
- **Credit and licence** (D13).

Each line opens its element in its Studio, where its live view already follows every edit (ADR 0119 D1; ADR 0120, 0121, 0122): nothing brought in lacks the view MSM gives its kind. A kept file shows its text or picture. **Try it** opens with the mod as it is.

### D9. What runs when

Functions are shown by what starts them, not as a list of files: **When the world loads** and **Every tick** (the `#minecraft:load` and `#minecraft:tick` function tags), **When a player earns** an advancement (its `rewards.function`), **Later** (`schedule function`), what an enchantment, a dialog or another function runs (`run_function` effects, `run_command` actions, `function` and `execute … run function` lines), and **Nothing starts this** for the rest. Each function opens in the Function editor with its plain frame (ADR 0148) and its marks (ADR 0120), and **Run in Try it** as today. The graph is built from the lowered files by `@msm/sim`'s command reader (the one Try it runs), in the live views worker, and follows edits.

### D10. Mods: everything their files show, their code named, never read

A Fabric mod brought in shows its card (name, version, authors, licence, links, the Minecraft and loader versions it needs, its required and optional mods with **Find on Modrinth**) and, in full, its assets and data as D4 places them: the blocks, items and mobs its files name (block states, item definitions, models, language keys `block.<ns>.*`, `item.<ns>.*`, `entity.<ns>.*`, loot tables, entity pictures), its recipes, tags, advancements and world generation.

Its code is listed, not read: the entry points by kind (main, client, server and others) with their class names, each Mixin configuration with the Minecraft classes its Mixins change, named in words where MSM knows the class ("Changes how zombies work"; the target read from the class file's `@Mixin` annotation, which is metadata, never a method body), the access widener's name, nested jars by name. Hardness, behaviour and anything else set in code are not in files; the page says so in one line ("What its code does is not shown: MSM does not read or decompile Java code."), with **See its source code** when the mod names a source link, in the browser. MSM ships no decompiler and never decompiles, whatever the licence (vetoable default 5).

**After one Play** with the mod installed, the runtime's dev mode lists what each namespace registered (blocks with hardness, blast resistance and light, items with stack size, durability and food, mobs with their category and size, sounds), written to `<gameDir>/msm-dev/registered.json` and read like the biome lists; the mod's page then shows those numbers as read from the running game, with the date. This is the game's own answer, not a reading of the mod's code.

**Quilt, Forge and NeoForge mods:** their data and assets are read and shown the same way; the card says "This is a NeoForge mod: MSM shows and changes its files; Play runs Fabric mods only, so test your changes in a NeoForge game." Their code is listed by name only.

### D11. Tweak a mod, or a pack, without copying it

**Change this mod** makes an add-on: a mod of the user's own whose base is the original jar (or a pack kept whole), read in place as ADR 0150 reads Minecraft's jar. ADR 0150's picker, copy model, banner, Compare and Put back are generalised from Minecraft to a base (Minecraft, a mod, a pack): **Change this in <mod>** writes a change at the mod's own path in its namespace, the banner says **This changes <mod> itself**, and **Put <mod>'s back** removes it. The mod's jar is never changed (reserve B1258: a changed copy of a jar for the user's own game).

An add-on's changes reach the game as a resource pack and a data pack, which sit above the mod (the spike B1247 measures it on both targets). **Play** installs the original mod into MSM's instance (a Modrinth file pinned and SHA-512 checked as a modpack's extra mod, ADR 0046 D1 and D5, or the copy in `original/`), lists the required mods Modrinth names for the user to add (ADR 0046 D6's rule: never added by themselves), and puts the add-on's packs in place. **Export** writes the two packs; the add-on's page says which mod and version they are for.

### D12. Brought-in mods are not MSM's runtime

A brought-in pack is a project like any other: the Fabric mod jar export, Paper, Map and modpack exports work on it with their usual rules (vanilla pack safety, ADR 0066; the passthrough check, ADR 0050; Paper's refusals, ADR 0134). A brought-in mod's own code never goes into an MSM export: an add-on exports packs, and the mod stays the author's.

### D13. Licences and credit

The licence is shown on every card and on **What this mod does**, in words: open licences by name with one line each (MIT, Apache, GPL, LGPL, AGPL, MPL, CC0, CC BY, BY-SA, BY-NC, BY-ND, the Unlicense), **All rights reserved** ("You may change it for your own game. Ask <author> before you share what you made from it."), the author's own terms with **Read the licence**, and **No licence found** treated as all rights reserved. Sources: Modrinth's licence, the mod's `fabric.mod.json` `license`, a `LICENSE` file at the root.

The source is credited in the project: `settings['msm.source']` holds the name, authors, link, version, licence, SHA-512 and the date brought in, shown in Pack settings under **Credit**, kept when the mod is renamed or moved, and removed only by the user. **Every export and every share** (packs, the Fabric jar, the Map, Paper, the modpack, **Share my mod**, the community repository tool) says, when the mod holds brought-in files whose licence does not allow sharing (all rights reserved, no licence, the author's own terms, NoDerivatives) or asks for credit or the same licence (CC BY, BY-SA, the GPL family), "This mod holds files from <name> by <author> (<licence>)." and what the licence asks; it warns, it never blocks the user's own game (vetoable default 7). MSM never uploads anything; the library, examples, fixtures and community repository never hold brought-in content (a test, B1253).

### D14. Safety

Brought-in files are untrusted data: read in a `utilityProcess` with the limits of D2, every path checked, nested archives not opened, nothing run. Scripts and functions run only as MSM runs anything (Try it's sandboxed worker, ADR 0085; the game). The AI helper reads brought-in elements only when the user asks it something about the mod, like any element (vetoable default 8), and never the `original/` copy.

### D15. One plugin API minor

**1.50.0** (after ADR 0149's 1.49.0, merged with B1212) adds `Target.loadPackHistory?(): Promise<PackHistory>`, a lazy hook beside `loadConversionFacts` (`PackHistory`: each release's name with its data and resource pack versions, and the data pack folder renames with the format they start at), `@experimental`. Everything else is host code: the kept route in the exporters, the placement in the app, the source record in the existing `settings`.

### D16. Findable and explained

Search finds **Bring in a pack or mod**, its sources and words ("import a data pack", "open a resource pack", "edit a mod", "modrinth", "change a mod's texture", "what does this mod do"); the brought-in mod's own things are in search through the project layer as any element. The AI helper knows the door and the page by words in its prompt (fitted into 110,300 characters by rewording) and gets one read-only tool, `whats_in_mod` (the page's model for the open mod: groups, counts, names, what runs when), useful for any mod. The guide gains `bring-in-a-pack-or-mod.md` and a check page.

### D17. Budgets

- **First paint:** at most +1,500 bytes for this plan (the File menu item, the Home tile, the palette lines and the sidebar's link); every dialog, page and view lazy. Stop line 5,767,168 bytes.
- **Renderer:** at most +250 KB, all in lazy chunks. With the 26.4 plan's +40 KB and ADR 0150's +200 KB on a base of 22,271,869 bytes, about 97 KB stays under the stop line 22,858,956.
- **`app.asar`:** at most +120 KB (the reader, the jobs' entry, Modrinth's client, the pack history compacted). With the other plans' +150 KB and +80 KB on 34,089,628 bytes, about 163 KB stays under the stop line 34,603,008.
- **The AI prompt:** 110,300 characters, by rewording.
- **Time:** a pack of 2,000 files brought in within 10 seconds and one of 8,000 within 30 on the CI machine; the page **What this mod does** within 2 seconds for 8,000 elements (B1246 and B1248 measure; a miss is a finding, not a stop).

### Vetoable defaults

1. **Bring it in** makes a new mod; **Add to my open mod** is under More options (D7).
2. Online search is Modrinth's, in the app; CurseForge and other sites open in the browser, and the file comes in From a file (D3).
3. Files MSM thinks are wrong are kept as they are, with **Make it editable** for each (D6).
4. A pack for one of MSM's versions comes in on that version and is then offered the Move; one for an older version comes in on the default with the folders renamed and what does not fit kept as is (D5).
5. A mod is changed through an add-on of packs; MSM never changes a mod's jar and never reads or decompiles its code (D10, D11).
6. A copy of the original is kept in the mod's `original/` folder, never exported (D7).
7. All-rights-reserved files may be changed for the user's own game; every export and share warns and names the licence and author, and never blocks (D13).
8. The AI helper reads brought-in files like the rest of the mod, only when asked (D14).
9. The page **What this mod does** is for every mod, not only brought-in ones (D8).

## Consequences

- Any data pack, resource pack or Fabric mod, from a file, the user's game or Modrinth, can be opened, seen in full in plain words, changed in MSM's Studios with their live views, tried and exported again; a mod is changed through an add-on that leaves its jar alone.
- Files MSM has no kind for are kept and exported unchanged instead of lost, and the census names which folders they are: the coverage audit gains rows for any that a vanilla pack can hold (`docs/COVERAGE-AUDIT.md` section 3).
- The page **What this mod does** helps every mod, including the user's own.
- MSM reads Modrinth's search and downloads on the user's press; it still sends nothing about the user's project, and still uploads nothing.
- What stays out: reading or decompiling mod code, changing a mod's jar (reserve B1258), CurseForge in the app (reserve B1257), modpacks as a source (reserve B1259), Bedrock packs (reserve B1260), playing Forge, NeoForge or Quilt mods.

## Status

Proposed (2026-12-10). The waves I0 to I6 go ahead on the user's request of 2026-12-10 and the standing words; the vetoable defaults are asked at the close with the checks (HANDOFF "Waiting on the user", the next free item). DESIGN gets its section 26 at the close (section 25 is ADR 0150's).
