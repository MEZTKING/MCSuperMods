# ADR 0151: Bring in a pack or mod: open any data pack, resource pack or mod, see all of what it does, and change it in MSM's Studios

Drafted by the orchestrator on 2026-12-10, while two plans are open: the Minecraft 26.4 release ([ADR 0149](0149-minecraft-26-4-release.md), `PLAN-minecraft-26-4.md` (deleted at its close B1217, folded into ADR 0149); M1 and B1212 merged) and Change anything in Minecraft ([ADR 0150](0150-change-anything-in-minecraft.md), `docs/PLAN-change-minecraft.md` (deleted at its close B1233, folded into ADR 0150); B1221, B1222, B1224 and B1226 merged, B1225 running). The user asked the same day: "You should be able to import any mod datapack resource pack from online and edit it however you like. You should be able to see all parts of what it does and how tweak it to what you like". The plan was `docs/PLAN-import-packs-and-mods.md` (briefs B1237 to B1256 with wave I1b's B1242b to B1242g; reserves B1257 to B1260), folded into "Close (B1256)" and deleted at the close.

**Status: Accepted with findings at close B1256 (2026-12-11).** Each decision as built, the census's and the spike's answers as they held, budgets, timings, findings F1 to F15, the reserves, the vetoable defaults and the user's questions are in "Close (B1256)" below; the plan is folded in there and deleted. [ADR 0156](0156-ids-unique-per-id-space.md) (ids unique within an id space) is accepted with it. **The amendment of 2026-12-12 (R1 to R4, the reserves B1257 to B1260) is accepted with findings at close B1348 (2026-12-12)**: R1 to R4 as built, timings, budgets and findings F16 to F29 in "Close of the amendment (B1348)" below, where the plan `PLAN-approved-reserves.md` is folded in and deleted.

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
- **The project model.** `Project.settings` is `Record<string, Json>` and is saved as written; `ElementMeta` keeps only its named members (ADR 0150 P9) but has the plugins' bag `meta.plugins` (plugin API 1.31.0, experimental). Core loads `content/` and `assets/` and ignores other folders of a project (held by B1243's `original-folder.test.ts`).
- **The runtime's dev mode** writes `<gameDir>/msm-dev/biome-lists.json` after a Play (`engine-mod` `runtime/dev/DevBiomeLists.java`), read by main like a save (`worldgen-biome-lists.ts`).
- **The Java project eject** ([ADR 0033](0033-java-project-eject-v1.md), loaded on first use by [ADR 0126](0126-java-project-generator-loaded-on-first-use.md)) is MSM's route to code; MSM writes Java, it never reads it.

**What real packs and mods hold** (counted by the orchestrator on 2026-12-10 from Modrinth, the most downloaded projects with a version for 26.3; each file downloaded into the planning session's scratch folder, its SHA-512 checked against Modrinth's, listed and discarded; counts only, nothing kept or committed; the spike B1237 measures properly, against MSM's own kinds and schemas, on both targets):

- **35 data packs:** every download matched its SHA-512. 24 of 35 hold no file outside a folder MSM has a kind or asset role for (not counting root files such as `LICENSE` and `README.md`); in all, 862 of 37,023 files sit outside, 801 of them in one pack's folder for another mod (`data/lcmt/lostcities/`), the rest a handful each (folders other mods read, optional folders not named as overlays). 8 use overlays, 4 still have the plural folder names of 1.20 and before (`functions/`, `loot_tables/`), 21 declare 26.3's data pack format 121 and 6 declare 15 (1.20.1) with a range. Every one is also listed on Modrinth as a mod (`all_project_types` holds `datapack` and `mod`): the same content ships for the mod loaders.
- **40 resource packs:** 18 of 40 hold nothing outside the known folders; about 6,100 of 52,008 files sit outside, nearly all in folders other mods read (OptiFine's `optifine/` in nine packs, and `mcpatcher/`, `emf/`, `optigui/`, `polytone/`, `celestial/`, `fabricskyboxes/`), plus `__MACOSX/` and `.DS_Store` junk in three. 8 use overlays; only 2 declare 26.3's resource pack format 97.1, 16 declare 15 and cover newer versions by a range. Two packs hold files that are not strict JSON (9 files).
- **Licences:** 11 of 35 data packs and 24 of 40 resource packs are "All rights reserved" (`LicenseRef-All-Rights-Reserved`); others name MIT, LGPL, Apache, CC BY-NC-SA, CC BY-SA, CC0 or the author's own terms (`LicenseRef-…` with a link).
- **44 Fabric mods for 26.3** (the 25 most downloaded and 20 more from content categories, one over 25 MB skipped): all but three (Fabric API, Fabric Language Kotlin, Cloth Config) have Mixin configurations; about half name an access widener. The most downloaded are client and performance mods whose files are code and language files; a content mod (Biomes O' Plenty) holds 5,476 asset and data files beside 296 classes. Class files of four mods checked name Minecraft's classes by Mojang's names (Lithium 409 classes, AppleSkin 35, Biomes O' Plenty 278, Entity Culling 33; no `class_NNN` names), so a Mixin's target can be named in words from the class file's metadata, without reading any code.
- **Modrinth's API** (read 2026-12-10, no key): `GET /v2/search` with facets `project_type:datapack|resourcepack|mod`, `versions:<mc>` and `categories:<loader>`; a data pack project reports `project_type: mod` with `datapack` in `all_project_types`; `GET /v2/project/{id}/version` filtered by `loaders` (`datapack`, `minecraft` for resource packs, `fabric`) and `game_versions`, files with `sha1`, `sha512`, `size` and `primary`; `license` an SPDX id or `LicenseRef-…` in search, `{ id, name, url }` on the project, with `source_url`; `GET /v2/version_file/{sha1}` answers 404 for a file Modrinth does not know; the rate limit header says 300 a minute. **CurseForge's API** (`api.curseforge.com`) answers 403 without a key.
- **Pack formats across versions:** mcmeta's `summary/versions/data.json` lists 474 versions with their data and resource pack versions (26.4: 129 and 104; 26.3: 121 and 97; 1.21.4: 61 and 46; 1.21: 48 and 34; 1.20.1: 15 and 15).

**How the game takes a pack over a mod** (well known when drafted; each measured by the spike B1247 on 26.3 and the 26.4 release, and four differed in detail: see "The spike's answers as they held" in "Close (B1256)"): a world's data pack sits above every mod's data, and a selected resource pack above every mod's assets, so a file at a mod's own path replaces the mod's, a tag merges with the mod's unless it says `replace`, a language file merges line by line; the order of two mods' files at one path is not something to rely on.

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

Limits, each refused in one sentence: 1 GB a file, 100,000 entries, 64 MB inflated a file, 4 GB inflated in all (held against the census's largest pack, B1237), nested archives never opened (a mod's `META-INF/jars/` are listed by name and size), no path outside the root. Junk is left out and listed: `__MACOSX/`, `.DS_Store`, `Thumbs.db`, `desktop.ini`. Nothing in the file is ever run: class files are only named (D10).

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

**Amended by [ADR 0159](0159-neoforge.md) D7 (accepted with findings at B1419, 2026-12-16):** on a Minecraft version with NeoForge facts a NeoForge mod is played like a Fabric one: brought in, it makes a mod made for NeoForge (`msm.loaders: ["neoforge"]`), so **Play**, **Play with it**, **Change this mod** and the changed copy run in `MCSuperMods Test NeoForge (<version>)`, the NeoForge runtime writes the same `registered.json`, and the card has no Play line; on a version without NeoForge it says "This is a NeoForge mod: MSM shows and changes its files; NeoForge has no build for Minecraft <version> yet, so test your changes in a NeoForge game." Quilt and Forge mods say "Play runs Fabric and NeoForge mods only". **Add to my open mod** offers **Add NeoForge to <mod> first** for a Fabric-only mod, in the same undo step.

### D11. Tweak a mod, or a pack, without copying it

**Change this mod** makes an add-on: a mod of the user's own whose base is the original jar (or a pack kept whole), read in place as ADR 0150 reads Minecraft's jar. ADR 0150's picker, copy model, banner, Compare and Put back are generalised from Minecraft to a base (Minecraft, a mod, a pack): **Change this in <mod>** writes a change at the mod's own path in its namespace, the banner says **This changes <mod> itself**, and **Put <mod>'s back** removes it. The mod's jar is never changed (reserve B1258: a changed copy of a jar for the user's own game).

An add-on's changes reach the game as a resource pack and a data pack, which sit above the mod (the spike B1247 measures it on both targets). **Play** installs the original mod into MSM's instance (a Modrinth file pinned and SHA-512 checked as a modpack's extra mod, ADR 0046 D1 and D5, or the copy in `original/`), lists the required mods Modrinth names for the user to add (ADR 0046 D6's rule: never added by themselves), and puts the add-on's packs in place. **Export** writes the two packs; the add-on's page says which mod and version they are for.

### D12. Brought-in mods are not MSM's runtime

A brought-in pack is a project like any other: the Fabric mod jar export, Paper, Map and modpack exports work on it with their usual rules (vanilla pack safety, ADR 0066; the passthrough check, ADR 0050; Paper's refusals, ADR 0134). A brought-in mod's own code never goes into an MSM export: an add-on exports packs, and the mod stays the author's.

### D13. Licences and credit

The licence is shown on every card and on **What this mod does**, in words: open licences by name with one line each (MIT, Apache, GPL, LGPL, AGPL, MPL, CC0, CC BY, BY-SA, BY-NC, BY-ND, the Unlicense), **All rights reserved** ("You may change it for your own game. Ask <author> before you share what you made from it."), the author's own terms with **Read the licence**, and **No licence found** treated as all rights reserved. Sources: Modrinth's licence, the mod's `fabric.mod.json` `license`, a `LICENSE` file at the root.

The source is credited in the project: `settings['msm.source']` holds the name, authors, link, version, licence, SHA-512 and the date brought in, shown in Pack settings under **Credit**, kept when the mod is renamed or moved, and removed only by the user. **Every export and every share** (packs, the Fabric jar, the Map, Paper, the modpack, **Share my mod**, the community repository tool) says, when the mod holds brought-in files whose licence does not allow sharing (all rights reserved, no licence, the author's own terms, NoDerivatives) or asks for credit or the same licence (CC BY, BY-SA, the GPL family), "This mod holds files from <name> by <author> (<licence>)." and what the licence asks; it warns, it never blocks the user's own game (vetoable default 7). MSM never uploads anything; the library, examples, fixtures and community repository never hold brought-in content (a test, B1253). **Amended by [ADR 0152](0152-publish-to-modrinth.md) D15 (accepted at B1270, 2026-12-11):** MSM uploads only through **Publish to Modrinth**, only on the user's press, with the user's own token, and only the mod's built files and the pictures and words the user chose; a brought-in source whose licence does not allow sharing needs the user's tick "I have <author>'s permission to share this" before Publish.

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

## Close (B1256)

Closed by the orchestrator on 2026-12-11 at `2bd2f7ee`, docs only. Waves I0 to I5 ran on 2026-12-10 and 2026-12-11 beside the Minecraft 26.4 plan (closed at B1217), Change anything in Minecraft (closed at B1233) and four other plans (Publish to Modrinth, Project history, Will it slow the game?, Export to Bedrock); the files shared with them (`ipc.ts`, `App.tsx`, `built-in-commands.ts`, `tiles.ts`, `plain-problems.ts`, `project-session.ts`, the plugin API, the specs, the golden queries, the prompt, `CHANGELOG.md`) were held in turn as the plan's section 4 said. Wave I1b ([ADR 0156](0156-ids-unique-per-id-space.md), ids unique within an id space) was added on 2026-12-10 after B1242's finding and ran before I2; ADR 0156 is accepted with this ADR. The reserves **B1257** to **B1260** were approved by the user on 2026-12-10 ("do all of them") as a wave I4b and were not run before the close (below). The page **What this mod does** never rendered in the built app until B1254 found and fixed it (F1). Releases: 1.5.33's tag (no release) and **1.5.34** (published 2026-12-11) carry the door, the review, What this mod does, What runs when, a mod's card and code and the licence lines; **1.5.35** (cut 2026-12-11) carries Change this mod; B1254's guide, search words and page fix and B1255's tool ship in the next version, not cut at this close.

### What shipped, by brief

| Brief | Wave | Commit | What |
|---|---|---|---|
| Planning | | `16d3d3de` | This ADR proposed, the plan, ROADMAP section, COVERAGE-AUDIT paragraph, HANDOFF state line |
| B1238 | I0 | `ed39cfc2` | The reader: `@msm/interop` `packs/` (archive, folder with real-path containment, root, `pack.mcmeta` read leniently, identity, mod metadata and a small TOML reader, class names from the constant pool, junk, limits) |
| B1239 | I0 | `b36ef257` | Modrinth: `modrinth/api.ts`, `search.ts`, `projects.ts`, `download.ts` (SHA-512 checked), `licences.ts` (families, no words), pure over an injected `GET`; two slow interop tests made lighter |
| B1241 | I1 | `cd419338` | The pack history: plugin API 1.50.0 (`PackHistory`, `Target.loadPackHistory?`), `tools/sync-mcmeta --only versions`, `vendor/mcmeta/versions.json` and `src/pack-history.ts` in each target (48 and 49 releases, thirteen folder renames) |
| B1237 | I0 | `adb6f6eb` | The census: `tools/pack-census/`, C1 to C14 on both targets in `docs/reference/spikes/b1237/` (361 files, counts, slugs and licence ids only) |
| B1243 | I1 | `82882ef6` | Kept as is: the `kept/<layer>/<path>` route in `@msm/exporters`' `assets.ts`, `original/` left alone by load and save, the source record `settings['msm.source']` |
| (word) | | `eee92840` | The user's word on the reserves (B1257 to B1260 approved) |
| B1242 | I1 | `7220aa74` | What becomes what: `app/src/renderer/src/bring-in/` (`places.ts`, `reasons.ts`, `lenient-json.ts`, `versions.ts`, `map.ts`, `report.ts`, `groups.ts`), `placeOf`'s `namespace` option |
| ADR 0156 | | `7b17cc41` | Ids unique within an id space planned: ADR 0156 and wave I1b |
| B1240 | I1 | `b2a7c2e3`, `c6f1830f` | Main: `app/src/main/bring-in/`, `platform/bring-in-process.ts` (main's fourth entry), `bring-in.ts`, `online-packs.ts`, eleven channels and the progress event, Zip64 read by `jar-index.ts`, the services loaded on first use |
| (fix) | | `93be108c` | Bring in's online failures narrowed to the reading codes beside B1261's publish codes |
| B1242b | I1b | `ea40b1af` | Core and the plugin API: plugin API 1.51.0 (`ElementKind.idSpaces?`, `elementKind` on problems, patches, origins and app-point changes), `model/element-ref.ts`, commands by id and kind, load and save by spaces, `idSpaces` on 96 `minecraft:*` kinds, the clash fixture, the exporters' pairwise test |
| B1242e | I1b | `655dcfcf` | Bring in: every file at its own id, `same-name` only where spaces meet |
| B1242d | I1b | `2bb55f61` | Plugins look up by kind (rules, games, expanders, `elementKind` on 356 problem sites); `@msm/sim` and `@msm/terrain` needed no change |
| B1242c | I1b | `040bbac0` | The app's session, changeset, app points, UI store and ADR 0150's copy model by id and kind |
| B1242g | I1b | `d9a33104` | MSM's own kinds hold the spaces they use (24 `msm:*` kinds; `docs/reference/spikes/b1242g/`) |
| B1242f | I1b | `62272aff` | The app's screens: rows, cards, problems, search, Studio openers and the rename dialog by id and kind; `kind-words.ts` |
| (fix) | | `740c49f0`, `661591f1` | The node project's list after B1230 and B1242f met; kind words and the world compare name the real feature kind |
| B1245 | I2 | `82856cf4` | From my game, Find online, From another site, the licence line, Where did this come from? |
| B1246 | I2 | `d985e248`, `ec8f91df` | Writing the mod, Add to my open mod (one step, settings in the same step), Make it editable, Put the original back, the round trip |
| B1244 | I2 | `5cfee39c`, `f0836c83`, `b25829cd` | The dialog, From a file or folder, the reading step, the review, Bring it in; Home's tile, File menu, palette; the AI helper names the tile; a first-time user's missing mods folder made |
| B1247 | I2 | `7513f501`, `6de49852` | The spike on the game: G1 to G10 on 26.3 and the 26.4 release (`ModOverrideProbeTest`, `ModOverrideProbeClientGameTest`, `fixtures/bring-in-probe/`, `docs/reference/spikes/b1247/`); every take-out filter anchored at both ends |
| B1251 | I3 | `c8df5a7e` | What each mod registered: `DevRegistered.java` writes `registered.json` (format 1) in dev mode; the part **What it registers in the game** |
| B1248 | I3 | `fe946bd5` | What this mod does: `whats-in-mod/` (model, page, parts by a glob), the sidebar's and My things' links, the palette |
| B1250 | I3 | `ead85659` | A mod's card and code: About this mod, Its blocks, items and mobs, Its code with Mixins in words (`mixin-words.ts`, `loaders.ts`, `mod-things.ts`) |
| B1249 | I3 | `355411a9` | What runs when: the `function_graph` lane in the live views worker over ADR 0154's reader, the part |
| B1253 | I4 | `bad76d59` | Licences in words, `import.licence-share` on the Fabric jar, Java project, Map, Paper and modpack routes, Pack settings' **Credit**, the community repository's refusal, `no-brought-in-content.test.ts` |
| B1252 | I4 | `fedabf8d` | Change this mod: the add-on, ADR 0150's catalogue, copy model, banner, Compare and Put back over a base, Play installing the mod with the add-on's packs above it |
| B1255 | I5 | `eea8ddf3` | The AI helper's read-only `whats_in_mod` (27 tools) and the element tools' optional `kind` (ADR 0156 D7) |
| B1254 | I5 | `267ac75f` | e2e `bring-in-path`, guide pages `bring-in-a-pack-or-mod.md` and `bring-in-check.md`, fifteen golden queries, palette words, CHANGELOG; What this mod does renders again (F1) |
| B1256 | I6 | this commit | This close |

### Each decision as built

- **D1 One door, four sources** as written: Home's tile **Bring in a pack or mod** (group **Start here**, after Surprise me; its sentence shortened to the card's 65 characters), File > **Bring in a pack or mod…**, the palette's **Bring in a pack or mod…** and **Bring in a pack or mod from a file…**, search, and a `.zip` or `.jar` dropped on the window. The dialog (`components/bring-in/BringInDialog.tsx`, lazy, 82,148 bytes with the sources and the writer) shows four cards; **From my game** and **Find online** open as panels on a press, so nothing is listed or sent before one.
- **D2 Read, never run** as written, in `@msm/interop` `packs/` and main's fourth entry `platform/bring-in-process.ts` (a `utilityProcess` capped at 1024 MB). The limits held against the census (the largest pack 45,844 entries, 500 MB inflated, 33 MB in one entry); one of the ten largest packs was Zip64, which `jar-index.ts` reads since B1240 (multi-disk and encrypted archives are still refused). A path outside the archive refuses the whole file; class files and nested archives are refused for `read` and copy (a mod's code is named, never handed on). Main never sends a path to the window: game sources are ids valid until the next listing, downloads are named by their SHA-512. Opening and listing a made-up pack of 10,000 entries took 61 ms.
- **D3 Online** as written: `searchModrinth`, `modrinthProject`, `modrinthVersions`, `modrinthVersionByHash` and `downloadChecked` over a `ModrinthGet` that answers status and headers (a 429's wait in words); only `api.modrinth.com` and `cdn.modrinth.com`, or a stub on this machine (`MSM_E2E_MODRINTH`); downloads into `<downloads>/bring-in/<sha512>`. **Deviation:** a card shows a drawn stand-in, not Modrinth's icon (fetching it would be a request the user did not press for), and a download shows an indeterminate bar (no progress events) (F6).
- **D4 What becomes what** as written, amended by ADR 0156: every file of a pack is an element at its own id; `same-name` keeps a file only when its kind's id spaces meet those of a kind that took the id first (zero for any pack of Minecraft's kinds). Kept reasons are the census's words; the picker's groups gain **Functions** and the pack's own settings. Files in `minecraft` are changes to Minecraft (ADR 0150's classification), files in another namespace **Changes for other mods**. **Not built:** the dead folders the spike found (1.20's plural folders and `worldgen/configured_feature/`) are kept with the generic reason, not one saying the targets do not read them (F9).
- **D5 Packs from other versions** as written: `versions.ts` chooses the newest target a pack's formats or overlays cover through the pack history; thirteen data pack folder renames (seven from format 45, the tag folders from 43, nine measured on mcmeta's trees, four from the changelogs); the review says when a newer mod could take it after ("After it is in, you can move it to Minecraft <version>, the version of your mod.") and leaves the Move to ADR 0136's door. A 26.3 pack of world generation brought into a 26.4 mod by **Add to my open mod** arrives with problems that block export, since 26.4's schemas refuse 26.3's noise settings (F5).
- **D6 Files MSM thinks are wrong**, as amended after the census: a file whose only problems are unknown fields comes in editable with them kept; a mod's own type (`schema.unknown-dispatch-key`, or an unknown `type` of another namespace) is kept; a missing discriminator is "Written for an older Minecraft"; anything else is kept with Things to fix's own sentence; warnings never keep a file. Checking and reading structure templates are optional in `mapPack` (8,000 files checked in about 23 s) and run after writing (`checkPlanElements`); a template not read comes in as its bytes and is read when first opened with **Make it editable**.
- **D7 The result** as written: `write.ts` makes main's `writeProject` plan (elements as core's save writes them; assets, kept files and unread templates as copy instructions, so bytes never reach the window; a name no computer can hold left out and listed); main writes it in a temporary folder and renames it into place, `original/<file>` up to 256 MB, and makes a missing mods folder one level deep. **Add to my open mod** is one `applyChangeset` step with the source record in `settings` (`ec8f91df`) and a history point before (ADR 0153), clashes only where spaces meet, with **Keep mine**, **Use the pack's** and **Keep both**. **Make it editable** and **Put the original back** are one step each. The round trip (`round-trip.ts`) lists every difference with a reason; Java packs do not write the pack picture (F10). Timings: 2,000 files brought in and opened in 2.4 s (budget 10 s), 8,000 in 9.8 s (budget 30 s). **Not on the page:** **Compare with the original** and **Put the original back** per file (F4).
- **D8 See all of what it does** as written: `whats-in-mod/` builds the page from the expanded project (Adds, Changes Minecraft's, Changes for other mods, recipes and drops in sentences, world generation with the map and Walk in it, pictures, sounds and words, Kept as is, credit), parts found by an eager glob in order (10 adds, 15 your add-on, 20 and 25 changes, 30 runs, 40 recipes, 50 worldgen, 60 looks, 70 kept, 79 change this mod, 80 to 84 a mod's card, things and code, 88 registered, 90 credit); every line opens its element in its Studio by id and kind; the page builds again 300 ms after an edit. 8,000 elements: the model 101 ms, the page 528 ms. The page reaches App through a thin `view.ts`; it was blank in the built app until B1254 (F1).
- **D9 What runs when** as written, in the live views worker's `function_graph` lane over ADR 0154's `@msm/sim` `perf/` reader (one reader, not two): load and tick tags (through tags naming tags), advancement rewards, enchantments, dialog buttons and text clicks, command blocks in templates, `schedule`, calls, loops marked, **Nothing starts this**, macro lines said, **Open**, **Open what made it** and **Run in Try it**. 1,000 functions read in 62.8 ms, their tree in 12.8 ms. Limits in the guide: a dialog's command built at run time is not read; command blocks only from structure templates.
- **D10 Mods** as written: **About this mod**, **Its blocks, items and mobs** (from block states, item definitions, language keys, loot tables and mob pictures) and **Its code** ("What its code does is not shown: MSM does not read or decompile Java code.", entry points by kind, Mixins in words from a table of about 170 Minecraft classes, else by suffix, the access widener, nested jars, the class count), read from the copy in `original/` through main's process. **Find on Modrinth** opens Modrinth's search in the browser. After a Play, `DevRegistered.java` writes `registered.json` (format 1; blocks' hardness, resistance and light, items' stack, durability and food, mobs' category and size, sounds; at most 8 MB, `"cut": true` past it) and the part **What it registers in the game** reads it (81,411 bytes on the GameTest server on 26.3, 883 things).
- **D11 Change this mod** as written, on the add-on's own copy of the mod: **Change this mod** makes a new mod beside the brought-in one with `settings['msm.addOn']` and its own `original/`; ADR 0150's catalogue, `changeOf`, `putBack`, `ChangeBanner` and `CompareView` take a base (Minecraft by default, byte for byte as before); **Change this in <mod>**, **Compare with <mod>'s** and **Put <mod>'s back** each one step. Play installs the mod (a Modrinth file through `cachedModrinthMod`, or the copy checked by SHA-512) and writes the add-on's files into the test world's data pack and the dev resource pack above every mod (B1247: never rely on which of two mods wins). **Not built** (F7): the sidebar group **Changes to <mod>**, **Change this mod** in the review, Test in Minecraft installing the base, a mod's recipe taken out with its advancements, a mod's structure templates, a Modrinth-pinned base from Find online, the export dialog's names for the two packs; Compare's picture captions say "Minecraft's" for the mod's picture (F3).
- **D12 Not MSM's runtime** as written: an add-on exports packs; the mod stays the author's.
- **D13 Licences and credit** as written for the families and the open licences D13 names (`bring-in/licences.ts`), with **No licence found** treated as all rights reserved and `non-commercial` warning too. `import.licence-share` warns on the Fabric jar, Java project and Map dialogs, the Paper card and the modpack's build (a warning never blocks); Pack settings' **Credit** with **Remove this credit** as one step; `tools/community-repo` refuses a project with a source that is not open; `no-brought-in-content.test.ts` holds the library, `examples/` and `fixtures/` to no source record or kept file. **Not built** (F8): the warning on the vanilla pack exports, **Share my mod** and Things to fix (its words are ready in `plain-problems-import.ts`); Publish to Modrinth's checks (ADR 0152 D13) and Export for Bedrock's card carry their own licence lines.
- **D14 Safety** as written; the AI helper reads names and words only, never a file's bytes or `original/`.
- **D15 One plugin API minor** as written: **1.50.0** (`PackHistory`, `Target.loadPackHistory?`); ADR 0156 took **1.51.0**.
- **D16 Findable** as written: fifteen golden queries ("import a data pack", "open a resource pack", "edit a mod", "find a data pack on modrinth", "mod overview", "what my mod adds and changes", "what runs every tick in my mod", "what code does this mod change", …; "what does this mod do" stays a word, not a golden query, since search drops its stop words); the read-only tool `whats_in_mod` (27 tools at B1255) and the prompt's lines (110,397 of 110,400 at B1255; 107,373 after the trim pass `0be58abb`); guide pages `bring-in-a-pack-or-mod.md` and `bring-in-check.md`. **Found:** the palette with no mod open answered "No matching commands." for "import zip", though search ranks **Bring in a pack or mod from a file…** first (F2).
- **D17 Budgets**: below.

### The census's answers as they held (B1237)

Read on 2026-12-10 from Modrinth's most downloaded projects for each target, through B1238's reader only, against `minecraftPlaces` and MSM's schemas (`docs/reference/spikes/b1237/README.md`; counts, slugs and licence ids only; nothing kept on disk): 361 files. Most packs come in whole (10 of 35 data packs and 12 of 35 resource packs on 26.3 keep nothing, 21 and 17 when root files do not count); kept files are OptiFine's and other programs' folders, mods' own data and resources beside a mod's classes (which stay with the jar). D2's limits hold; one large pack is Zip64 (read since B1240). Most validation refusals are only unknown fields (Blockbench's `credit` above all), which amended D6. 16 of the 35 most downloaded 26.4 data packs declare 26.3's format only (the review says so). Reading 5,602 structure templates took 42 to 59 s and checking a file 2 to 3 ms, so both move after writing. Mods name Minecraft's classes by Mojang's names, which makes Mixins in words possible. The dry round trip: 34,207 of 34,210 files on 26.3 data packs, every file of the others. No folder a vanilla pack can hold was found without a kind (the coverage audit gains no row).

### The spike's answers as they held (B1247)

Measured on 26.3 and the 26.4 release with two code-free mods and MSM's own packs (`docs/reference/spikes/b1247/README.md`, `measured.json`; every answer the same on both versions):

| | Answer | As ADR 0151 assumed? |
|---|---|---|
| G1 | A world's data pack replaces a mod's recipe, loot table and function at its path by `/reload` and at the start; world generation only in a world made with the pack or at the next start | Yes, with the world generation rule: Play puts the add-on's data pack in place before the world starts |
| G2 | A resource pack's picture, model and item definition replace the mod's; **a block state merges variant by variant** | Partly: B1252 writes a changed block state whole, and Put back deletes the file |
| G3 | Tags merge; `replace: true` drops the mod's entries | Yes |
| G4 | A language file merges line by line | Yes; only changed lines are written |
| G5 | `filter` hides a mod's recipe and loot table; **a pattern matches anywhere in the path; a recipe filtered without its recipe advancement fails the whole pack** | Partly: every filter MSM writes is anchored (`6de49852`, and ADR 0150's re-anchored on export, `89b50157`) |
| G6 | Two mods' files at one path: the mod whose id sorts later wins, five starts out of five | Not relied on |
| G7 | A data pack recipe or loot table with comments or trailing commas fails the whole pack; a tag is skipped; a `pack.mcmeta` with a comment is unlisted; a resource pack's language file or `sounds.json` with either is skipped whole | Partly: export must write strict JSON (F9) |
| G8 | A pack with an older `pack_format` and `supported_formats` past the last pre-minor format needs `min_format` and `max_format`, or it is not listed | Partly: export must add them (F9) |
| G9 | 1.20's plural folders and 1.21's `worldgen/configured_feature/` are ignored silently on the targets | Yes, with one more dead folder (F9) |
| G10 | OptiFine's files give no log line; the pack loads | Yes |

### Budgets as measured

Each brief measured from an empty `app/out` on its own base (the briefs' own numbers; none measured again at this close).

| Brief | First paint (share) | Renderer (share) | Notes |
|---|---|---|---|
| B1241 | **+294** (0) | +5,452 | Two hook lines in the targets' chunk; `app/out/main` +10,204 (`app.asar` about +15.7 KB, share 25 KB) |
| B1240 | 0 (0) | 0 | Main +65,131 bytes, over its 40 KB share of `app.asar` (the process entry 29,544) |
| B1242c | **+5,179** (0) | **+5,669** (5 KB) | ADR 0156: the session, changeset, Creator's plans, plain problems and UI store are first-paint modules |
| B1242f | **+5,604** (300) | **+9,069** (5 KB) | ADR 0156: `App.tsx` and the sidebar are first-paint; the kind words a 2 kB chunk |
| B1244 with B1245, B1246 | **+3,157** (1,000) | +88,258 (105 KB together) | The dialog's chunk 82,148; B1246's writer about 16.3 KB against 15 KB |
| B1248 | **+899** (500) | +38,762 (50 KB) | The page's chunk 33,584 |
| B1251 | 0 (0) | not recorded | The part loads with the page |
| B1250 | 0 (0) | **+28,733** (20 KB) | The class table and the card |
| B1249 | **+9** (0) | **+35,435** (20 KB) | About 25 KB is ADR 0154's reader now also in the live views worker |
| B1253 | **+1,065** (0) | **+7,853** (5 KB) | The dialogs load the words only when the mod holds a source record |
| B1252 | **+738** (0) | **+18,066** (15 KB) | Play's add-on call |
| B1255 | 0 (0) | +3,576 (5 KB with B1254) | `whats-in-mod-tool` 3,031, `whats-in-mod-runs` 545 |
| B1254 | **+631** (0) | +1,616 (with B1255) | The palette's words |
| **This plan** | **+6,793** over D17's +1,500 (F11); **+17,576** with ADR 0156's I1b | **+242,489** within +250 KB, I1b included | |

At B1254 (`267ac75f`, with every open plan's merged briefs): first paint 5,692,528 bytes (stop line 5,767,168); renderer 23,264,041 bytes, after the main session raised the renderer budget to 23 MB with the stop line 22.8 MB on 2026-12-11 (ADR 0126's second amendment, `2c5d1406`: 22,858,008 bytes after B1249, B1250 and ADR 0154's B1292; F12); `app.asar` 35,562,137 bytes (stop line 36,700,160, raised the same day). The AI prompt budget was raised to 110,400 at B1244 for the tile's name and brought down to 107,373 by the trim pass (ADR 0125 D7). e2e 93 spec files at this close (`bring-in-path` one of them, as D17 said). Counts: 133 kinds, 334 templates, 99 starters, 319 examples, unchanged; 27 AI tools at B1255; plugin API 1.50.0 from this plan, 1.51.0 from ADR 0156 (1.52.0 at the close, ADR 0155's).

### Findings

- **F1 What this mod does was blank in the built app.** `App.tsx` lazy-loaded `whats-in-mod/view.ts`, whose default export was itself a lazy component, which React refuses (error #306): a blank window after **Bring it in** or any door to the page. Every unit test passed (they import the page directly); B1254's e2e found it and `view.ts` now exports a plain component over the page's lazy chunk. Shipped broken in 1.5.33 to 1.5.35's builds; fixed for the next version. A rule worth keeping: a lazy door gets a test that goes through `App`'s own lazy import, or an e2e step, in the brief that adds it.
- **F2 The palette with no mod open** answered "No matching commands." for "import zip", though search ranks **Bring in a pack or mod from a file…** first: the palette's search door may not answer before a mod is open.
- **F3 Compare's captions** call an add-on's mod picture "Minecraft's" (`components/minecraft-files/banner/CompareView.tsx` does not use `base` for the picture captions).
- **F4 Compare with the original and Put the original back are not on the page.** `putOriginalBack` (B1246) works per element or file; no line of **What this mod does** offers it, nor Compare with the original (the guide's limits say so).
- **F5 26.3 world generation in a 26.4 mod.** A 26.3 pack's noise settings brought into a 26.4 mod arrive with problems that block export (26.4's schemas refuse them); a pack brought in whole comes in on 26.3 and is safe. Add to my open mod should map a pack of the other target through ADR 0136's Move, or keep such files as they are.
- **F6 Modrinth's pictures and progress.** The cards show a drawn stand-in, not the project's icon (an `onlinePacks:icon` channel answering a data address is the follow-up), and downloads show no progress.
- **F7 Change this mod's leftovers** (B1252): the sidebar group **Changes to <mod>** (it would put add-on code in the first paint), **Change this mod** in a mod's review, Test in Minecraft installing the base, a mod's recipe taken out with its advancements, a mod's structure templates, a Modrinth-pinned base from Find online, the export dialog's names for the two packs, a mod's language file opening empty.
- **F8 The licence warning's missing routes.** The vanilla pack exports and **Share my mod** report through `App.tsx` (held by ADR 0154's B1291 when B1253 ran) and Things to fix (the session's check pass, not B1253's file) do not show `import.licence-share` yet; each needs one call of `licenceShareLines(project)` or `licenceShareProblems`.
- **F9 What the spike asked of export, not built.** Brought-in JSON files kept as they are (comments, trailing commas) are exported as they came, which can drop a whole data pack or make a model missing (G7); an older pack's `pack.mcmeta` with only `supported_formats` is not given `min_format` and `max_format` (G8); the dead folders (1.20's plural folders, `worldgen/configured_feature/`) carry the generic kept reason (G9).
- **F10 The pack picture.** MSM's Java packs do not write `pack.png` (only the Bedrock export does), so the round trip lists it as a difference: a vanilla parity gap for the exporters (goldens move when fixed).
- **F11 First paint over D17.** +6,793 bytes against +1,500 for this plan's own briefs, and +10,783 more from ADR 0156's I1b, which D17 did not budget: lookups by kind land in first-paint modules (the session, the changeset, `App.tsx`, the sidebar). Each was accepted at its merge.
- **F12 The renderer within its total but over its stop line.** Four briefs over their shares (B1249 with ADR 0154's reader, B1250, B1252, B1253); with the other plans the tip passed the old stop line, and the main session raised the renderer budget to 23 MB (stop line 22.8 MB) on 2026-12-11.
- **F13 `app.asar` over its shares.** B1240's main side grew by 65,131 bytes against 40 KB (the process entry 29,544); with ADR 0152's B1263 the stop line was raised to 36,700,160 the same day. Measured at B1254: 35,562,137.
- **F14 Numbers and checks not taken.** B1242's and B1251's chunk sizes; the census not run again after B1242e (`MSM_REAL_PACKS_DIR` unset), so `same-name` on real packs is 0 by reasoning, not by count; `registered.json`'s `cut` key is dropped by the reader, so the part cannot say "only part of the list".
- **F15 Load-sensitive tests.** `ai-pictures-service` "cancels a running request", `plugins-dev-session` S10, the page test's compare wait, and the five app files B1249 met failed under load and passed alone; the main session's `4f484d97` fixed the app's at their cause.

### Named follow-ups

In ROADMAP "Bring in a pack or mod": F2's palette door; F3's captions; F4's Compare with the original and Put the original back on the page; F5's 26.3 world generation in a 26.4 mod; F6's icon channel and download progress; F7's add-on leftovers; F8's licence warning on the pack exports, Share my mod and Things to fix; F9's strict JSON, `min_format` and `max_format` and dead folders on export; F10's pack picture in the Java packs; F14's census rerun where `MSM_REAL_PACKS_DIR` is set and the `cut` key; the reserves below.

### Reserves not run

Approved by the user on 2026-12-10 ("do all of them") as wave I4b, not run before this close; each waits for the main session to schedule it: **B1257** CurseForge in the app with the user's own key (after reading CurseForge's terms for third-party keys); **B1258** a changed copy of a mod's jar for the user's own game; **B1259** a Modrinth modpack (`.mrpack`) as a source in the Modpack Studio; **B1260** Bedrock packs (`.mcpack`, `.mcaddon`) shown and copied into a Java resource pack where the paths map (ADR 0155's B1318 round trip waits for it).

### Vetoable defaults as built

All nine were built as written, none vetoed, with D6 amended by the census: (1) Bring it in makes a new mod, Add to my open mod under More options; (2) Modrinth in the app, CurseForge and Planet Minecraft in the browser; (3) files MSM thinks are wrong kept as they are with **Make it editable**, except files whose only problems are unknown fields, which come in editable; (4) a pack for one of MSM's versions on that version, the Move said after; an older pack on the newest with the renames; (5) a mod changed through an add-on, its jar and code never changed or read; (6) a copy of the original in `original/`; (7) all-rights-reserved files changeable with a warning (on the routes D13 reached, F8); (8) the AI helper reads brought-in things' names and words when asked; (9) What this mod does for every mod. Defaults added on the way: the add-on is a new mod beside the brought-in one with its own copy; the card's picture is drawn, not fetched; a structure template is read when first opened; `non-commercial` warns.

### The user's questions

The plan's nine questions were never put to the user and are asked with the checks (`docs/HANDOFF.md` "Waiting on the user" item 58), with ADR 0156's four. Built on their defaults (yes to each).

### From the plan

The plan (`docs/PLAN-import-packs-and-mods.md`, deleted at this close) held the facts P1 to P16, the nine questions, the rules, the waves and owners and the briefs; what lasts is here.

- **P1 to P16 as they ended.** P2: `jar-index.ts` reads Zip64 since B1240 and serves the pack reader. P3: `placeOf` takes `{ namespace }`; the copy model and banner take a base (B1252). P4: `modrinth/` gained `api.ts`, `search.ts`, `projects.ts`, `download.ts`, `licences.ts`. P5: Modrinth's API as read (no key, 300 requests a minute). P6, P7: as counted, superseded by the census. P8: the pack history vendored per target. P9: the `kept/` route; the pack picture still not in the Java packs (F10). P10: `original/` and any other folder left alone by load and save (tested). P12: the bring-in process is main's fourth entry. P13: `registered.json` beside the biome lists. P14: one command reader for What runs when and ADR 0154. P16: the budgets above.
- **Rules that worked:** one owner a shared file across seven plans, handed over wave by wave; MSM's own made-up packs and jars written at test time in every test, real downloads only behind `MSM_REAL_PACKS_DIR` and `MSM_MODRINTH_LIVE`, reporting counts; main never sending a path to the window; the census before the defaults it decided (D6 was amended by it, not by the user's reports).
- **Notes from implementation:** ADR 0156 came from B1242's finding that two files of different kinds share ids in every content mod; the census settled D2's limits and D6; the spike settled G1 to G10, and its filter finding (G5) also fixed ADR 0150's take-out rules; the plugin API minors were taken in the order the briefs started (1.50.0 B1241, 1.51.0 B1242b, 1.52.0 ADR 0155's B1302).

## Amendment (2026-12-12): the approved reserves B1257 to B1260 (accepted with findings at B1348)

Drafted by the orchestrator on 2026-12-12 for the plan `docs/PLAN-approved-reserves.md` (deleted at its close B1348 and folded into "Close of the amendment (B1348)" below; briefs B1257 to B1260 with B1341, B1343 and B1344; the user's word of 2026-12-10, "do all of them"). R1 to R4 below amend D2, D3, D11 and the Consequences' "What stays out"; everything else stands as built. Proposed; **accepted with findings at the plan's close (B1348)**, below.

### R1. CurseForge stays in the browser (B1257): the terms read, and the refusal in words

CurseForge's **3rd Party API Terms and Conditions** (support.curseforge.com, article 9000207405, updated 2024-08-14; read 2026-12-12 from the public page) make the Developer the one who applies (at least 18 years old), and say: an API key is issued to that Developer, "non-transferable and may not be shared with any third party" (2.2); the Developer shall not "save or cache any data obtained through the API or SDK" (3.1) nor use the API or what it gives "in order to build any product or service that competes, directly or indirectly, with CF" (3.1); Overwolf may cut access above a quota it sets (2.3). The review of an application weighs "Authors' earnings", the load on CurseForge's servers and CDN, and authors' consent to third-party distribution (article 9000208346); authors can switch third-party distribution off per project (the Project Distribution Toggle, article 9000207877).

Bringing a pack or mod in keeps what is downloaded (the project's files and the copy in `original/`, D7), which 3.1 forbids for anything obtained through the API, whoever's key it is; a key asked of each user would make every user a Developer bound by a contract MSM cannot keep for them, and MSM's own search would be a service beside CurseForge's own app. So **MSM does not use CurseForge's API with any key** (vetoable default R-a). D3 stands as built and gains words: the card **From another site** keeps **Open CurseForge** and says why there is no search ("CurseForge's rules for apps don't allow keeping files downloaded through them, and bringing a mod in keeps it. Download the file on CurseForge's site, then bring it in From a file."); the guide says the same; search finds it ("curseforge", "curseforge key"). A file downloaded from CurseForge in the browser and brought in From a file is the user's own download, as today. If CurseForge's terms change, this is read again.

### R2. A changed copy of a mod's jar, for the user's own game (B1258, after the spike B1341)

**Make a changed copy for my game** (on an add-on's page **What this mod does**, the part **Change this mod**, and the palette) writes a new jar from the add-on's base (D11: the copy in `original/` checked by its SHA-512, or the Modrinth-pinned file): every entry the add-on does not change copied as stored (its compressed bytes and CRC-32, never inflated and deflated again; class files never read beyond D10's names), and the add-on's changes put in place inside the jar at their own paths:

- a picture, sound, model, block state, item definition, recipe, loot table or any file the add-on writes whole replaces the jar's entry or is added;
- a tag the add-on adds to is written as the mod's tag with the additions (and without the entries taken out), since inside the jar it is the mod's own file and nothing below it merges;
- a language file is the mod's with the changed lines laid over;
- something taken out (ADR 0150's take-out) is removed from the jar with what the spike says must go with it (a recipe with its recipe advancement, G5);
- `fabric.mod.json`, the Mixin configurations, the access widener, nested jars under `META-INF/jars/` and every class are byte for byte (vetoable default R-c); the jar's file name says it is changed (`<original name>-changed.jar`).
- **Scope widened by [ADR 0159](0159-neoforge.md) D7 (B1419):** NeoForge jars too, with `META-INF/neoforge.mods.toml`, the access transformer and the nested jars under `META-INF/jarjar/` (with `metadata.json`) byte for byte; the writer was unchanged (`META-INF/` is never changeable), only its comment, and the sample mod's NeoForge jar's changed copy started on a NeoForge 26.4 server.

The job runs in the bring-in `utilityProcess` with D2's limits. A **signed jar** (`META-INF/*.SF`) is not changed if the spike finds Java refuses a changed signed entry; the page says so and the add-on stays the way to change it. (Settled by the spike: a signed jar's copy is made without its signature, "R2 as measured (B1341)" below.)

**Play** installs the changed copy into MSM's instance in place of the base and without the add-on's packs (the changes are inside). **Put it in my game…** writes it into a game folder MSM finds (ADR 0133's instances and the official launcher), moving the base jar aside into `mods/.msm-replaced/` so the game does not load both, with **Put the original back** (vetoable default R-b). **Save it as a file…**, Publish to Modrinth, the modpack's export and the Map refuse a changed copy unless the base's licence family is open, same-licence, credit or public domain (`bring-in/licences.ts`), and then name the author and licence (D13's words); the user's own game is never refused. The spike B1341 answers CJ1 to CJ11 on both versions before B1258 relies on them; anything it rules out is a limit in the guide.

### R2 as measured (B1341)

The spike B1341 (2026-12-12, `docs/reference/spikes/b1341/`, `fixtures/changed-jar-probe/`) measured R2's assumptions on 26.3 and the 26.4 release with MSM's own made-up mod `msm_changed_jar_probe` (a class, a Mixin, two nested mods) and nine variants written by a small writer that copies stored entries. Every answer is the same on both versions:

- **CJ1** A replaced picture, model and whole block state are what the client shows; an added picture and model load like the mod's own.
- **CJ2** A replaced recipe and loot table are what the server uses, at start.
- **CJ3** A tag written whole inside the jar is used exactly as written; nothing below merges back an entry taken out.
- **CJ4** The language file is the jar's one file: the mod's lines with the changed lines laid over and the added ones read as written.
- **CJ5** A recipe taken out with its recipe advancement: both gone, no log line. Taken out **without** it: **the server does not start** ("Failed to load datapacks, can't proceed with server load", from "Unbound values in registry ... minecraft:recipe"). A mod's pack cannot be switched off, so this is worse than B1247's G5.
- **CJ6** A `filter` in the jar's own `pack.mcmeta` hides only packs below the mod (Minecraft's files), never the jar's own files.
- **CJ7** With the add-on's packs above the changed copy, the packs win (recipe, loot table, picture, language line); a tag merges; the copy's other changes stay.
- **CJ8** Entries copied as stored (compressed bytes, CRC-32, extra fields, data descriptors of 12 or 16 bytes) under a fresh central directory, without Zip64: Java's readers, Fabric Loader and the game read every entry; the class runs and the Mixin applies. A copy with no change is the original's entries byte for byte.
- **CJ9** Fabric Loader and the game never check a mod's signature (0 signers even for the intact signed jar): a signed jar changed in one entry loads and applies. Java's verifier (`JarFile` with verification, `jarsigner -verify`) refuses the changed entry (SHA-384 digest error). With the signature files taken out it is a plain unsigned jar everywhere and loads the same.
- **CJ10** Nested jars under `META-INF/jars/`, stored or deflated, copied as stored: both nested mods load.
- **CJ11** Signed jars are rare: 3 of 105 census mods on 26.3, 1 of 106 on 26.4; none had per-entry digests without a signature.
- **Two copies.** The original and its changed copy side by side in `mods/`: the game starts with one of the two, silently, and not always the same one.
- **Timing.** A made-up 25 MB jar of 404 entries with one replaced was copied in 23 to 29 ms (budget 10 s).

Decisions (the orchestrator's fold, 2026-12-12), which amend R2 above and bind B1258:

1. **Signed jars: the copy is made, without the signature.** The changed copy of a signed jar leaves out `META-INF/*.SF` and the signature block files (`META-INF/*.RSA`, `*.DSA`, `*.EC`) and keeps `META-INF/MANIFEST.MF` as stored (its digest lines mean nothing without a signature file), so it is a plain unsigned jar. The page says "This mod was signed by its author. Your changed copy is not." Signed jars are not refused: CJ9 found that the game never checks signatures. R2's refusal is withdrawn; a mod that checks its own signature in its code would notice, which MSM cannot know (it never reads code), and the guide says so. This is the one exception to R-c's "byte for byte" (vetoable default R-i).
2. **A recipe taken out always goes with every advancement whose `rewards.recipes` names it** (CJ5: without this, the server does not start). The plan removes the recipe's entry and each such advancement's entry together, whatever the advancement's path; the guide's limits name this failure ("Taking a recipe out of a mod's jar also takes out the advancements that give it; without them, Minecraft would not start.").
3. **The jar's own files are never hidden by a `filter`; their entries are removed** (CJ6). A base mod's own `pack.mcmeta`, with any filter of its own, is copied as stored and keeps hiding what it hid below the mod.
4. **One jar at a time.** The original and the copy are never both in `mods/` (Two copies). **Put it in my game…** moves the original into `mods/.msm-replaced/` before the copy goes in; **Put the original back** takes the copy out before the original returns, a swap either way. Play and Test in Minecraft install the copy in place of the base, alone, without the add-on's packs (CJ7: an older add-on pack left above it would win).
5. **Zip64 originals are refused by name** ("This mod's jar is a large kind of zip (Zip64) that MCSuperMods does not copy. Change it with the add-on instead."), unless B1258 finds that copying their records with the Zip64 extra field's offsets rewritten is small, in which case it copies them and says so in its report. No mod in the probe or the census needed Zip64.
6. **As measured, also binding:** the writer copies each untouched entry's local record through the end of its data descriptor (with or without the descriptor's signature) and never deflates again; a changed block state lists every variant and a changed tag is the mod's entries less those taken out plus the additions, since inside the jar the changed file is the mod's only copy (CJ1, CJ3).

### R3. Modrinth modpacks (`.mrpack`) as a source (B1259, B1343)

A `.mrpack` (from a file, a dropped file, the user's game folders or Modrinth's search with the chip **Modpacks**) no longer gets D2's refusal: it opens in the **Modpack Studio** as a new MSM modpack ([ADR 0046](0046-modpacks.md)), after a review in words:

- **The index** (`modrinth.index.json`: `formatVersion` 1, `game`, `name`, `versionId`, `summary`, `files` with `path`, `hashes`, `env`, `downloads` and `fileSize`, `dependencies`; verify at implementation against Modrinth's format page) is read in the bring-in process with D2's limits.
- **Minecraft and the loader:** a pack whose `dependencies.minecraft` is one of MSM's targets' `mcVersion` and whose loader is `fabric-loader` comes in on that target; any other version or loader (Quilt, Forge, NeoForge) is refused in a sentence that names them (vetoable default R-d).
- **Mods from Modrinth** (a download on `cdn.modrinth.com`) are found by their SHA-512 in one batched Modrinth call and become the modpack's pinned extra mods (ADR 0046 D6), with their titles.
- **Files from the other hosts the format allows** (verify at implementation: `github.com`, `raw.githubusercontent.com`, `gitlab.com`) are downloaded on the user's press from those hosts only, checked by SHA-512, and kept with the modpack; any other host is refused by name (vetoable default R-e).
- **Overrides** (`overrides/`, `client-overrides/`, `server-overrides/`): configuration and other files are **kept as they are** with the modpack (a new optional `kept` list in `msm.modpack.json`, each file with its path, side and SHA-512, the bytes in the modpack folder's `kept/`), installed into the modpack's instance and written back to the same overrides folder on export; a resource pack or data pack inside is listed with **Bring this in**, which makes it a member project through D1's review (vetoable default R-f); a jar under `overrides/mods/` is kept as is.
- `env`: a file the pack marks `unsupported` on the client is kept but not installed into MSM's (client) instance; the export writes `env` back as read.

The format of `msm.modpack.json` stays 1 with the optional `kept` member; `packages/exporters/src/modpack/mrpack.ts` writes kept files and each file's `env`. Nothing in a brought-in modpack runs in MSM; its mods run in the user's game, as any modpack's extra mods.

### R4. Bedrock packs (B1260, B1344; one set of names with ADR 0155)

A Bedrock resource pack (`.mcpack`, a folder with `manifest.json`, or a `.mcaddon`, whose packs are opened one level deep as the only exception to D2's "nested archives never opened", inside the same limits counted together) no longer gets D2's refusal. It is read with the names ADR 0155 D5 writes with, through `Target.loadBedrockAddonFacts` (`paths`, `textures`, `languages`, `sounds`): **one set of Bedrock names for reading and writing**; a name the reader needs that the facts lack is added to `bedrock-addon-facts/shared.ts` in both targets (the same bytes), never written in the app.

- **Pictures** (`.png`, and `.tga`, turned into PNG by MSM's own reader in main) under the facts' block, item and entity texture folders go to the Java picture of the same name in the same group when the user's own Minecraft has one (read from ADR 0150's jar listing, nothing copied: a change to Minecraft, shown as a change), else into the new mod's namespace as its own pictures; `terrain_texture.json` and `item_texture.json` short names name them in the review; a flipbook becomes a Java `.mcmeta` animation where its fields map. Without Minecraft set up, pictures at Minecraft's names are kept with "Set up Minecraft so MCSuperMods can match these to Java's pictures."
- **Sounds:** `.ogg` files and the `sound_definitions.json` events whose names are valid Java sound events come in as the mod's sounds; `.wav` and `.fsb` files are listed and left out ("Java plays Ogg Vorbis only"), since MSM has no encoder (vetoable default R-g).
- **Words:** each `texts/<code>.lang` becomes a Java language file for the locale the facts pair with that code; `pack.name` and `pack.description` keys go to the pack settings.
- **Behaviour packs** (and a `.mcaddon`'s behaviour pack): their blocks, items, mobs, functions and scripts are Bedrock's own and are not brought in; the review lists them in words and the original stays in `original/` (vetoable default R-h; in a mod made for Bedrock or both they come in as Bedrock files of your own since [ADR 0160](0160-bedrock-projects.md) D4).
- The new mod's source record names Bedrock and the pack's UUID and version; the pack icon becomes the pack picture.

**The round trip (ADR 0155 D16, B1318):** MSM's own `fixtures/sample-bedrock-addon`, exported by `@msm/exporters/bedrock-addon` and read back by this reader, finds every picture and sound at the path the export wrote, and every word.

### Vetoable defaults of this amendment

- **R-a** No CurseForge API in MSM, with any key; CurseForge opens in the browser and the downloaded file comes in From a file.
- **R-b** A changed copy of a mod's jar goes into the user's own game (MSM's instance, or a game folder with the original moved aside); saving or sharing it as a file needs a licence that allows it.
- **R-c** The changed copy keeps the mod's id, version, metadata and classes byte for byte; only its file name says it is changed.
- **R-d** A `.mrpack` for 26.3 or 26.4 with Fabric comes in; another Minecraft version or loader is refused by name. **Narrowed by [ADR 0159](0159-neoforge.md) D7 (B1419):** a `.mrpack` with NeoForge comes in on a target with NeoForge facts, keeping the pack's own NeoForge build (`msm.modpack.json`'s `loader` and `neoforge`); Quilt and Forge, and a pack naming two loaders, are still refused by name.
- **R-e** Mods on Modrinth become pinned extra mods; files from the other hosts the format allows are downloaded on the user's press, checked and kept; other hosts are refused.
- **R-f** A modpack's overrides are kept as they are; a resource or data pack inside is brought in only on **Bring this in**.
- **R-g** Bedrock pictures go to Java's picture of the same name where the user's Minecraft has one, else into the mod; Ogg sounds come in, WAV and FSB are left out by name.
- **R-h** A Bedrock behaviour pack's blocks, items, mobs, functions and scripts are not brought in. **Narrowed by [ADR 0160](0160-bedrock-projects.md) D4 (B1439, accepted with findings at B1444, 2026-12-17):** into a mod made for Bedrock or for both (a new mod from a Bedrock pack is one), every behaviour pack file and a resource pack's own files come in whole as Bedrock files of your own (`msm:bedrock_file`, byte for byte; a `.mcstructure` by the kept route), checked by the exporter's own rules (`scripts/` and the files MSM writes left out in words); a Java mod keeps R-h.
- **R-i** A signed mod's changed copy is made without the author's signature files and says so on the page; signed jars are not refused (B1341's CJ9: the game never checks signatures).

## Close of the amendment (B1348)

Closed by the orchestrator on 2026-12-12 at `311cd4d8`, docs only. The plan `docs/PLAN-approved-reserves.md` (written 2026-12-12 at `00d2121b`, deleted at this close) carried R1 to R4 here, ADR 0155's B1318 and ADR 0149's B1220 under [ADR 0157](0157-java-project-on-every-target.md); this section is its main fold, and ADR 0155's and ADR 0157's closes point here for what the batch shared. Waves R0 to R3 ran the same day; no other plan was open. Every brief merged; nothing of the plan was left unrun, and section 6 named no reserves.

### What shipped, by brief

| Brief | Wave | Commit | What |
|---|---|---|---|
| Planning | | `36740995` | The plan; R1 to R4 (Proposed); ADR 0155's amendment; ADR 0157 (Proposed); ADR 0149's amendment; ROADMAP section, HANDOFF state line |
| B1257 | R0 | `174b74b5` | R1: the card **From another site** says why there is no CurseForge search; the guide's paragraph **Why MCSuperMods does not search CurseForge**; two golden queries |
| B1259 | R0 | `d620c3a7` | R3's pure half: `@msm/interop` `packs/mrpack.ts` (`readMrpackIndex`, `planModpackFromMrpack`), `modrinth/hashes.ts` (`modrinthFilesBySha512`, `createModrinthPost`); `@msm/core` `modpack.ts`'s optional `kept` list and a pinned mod's `env`; the `.mrpack` writer's overrides by side |
| B1340 | R0 | `2ca3cac1` | ADR 0157's spike (JQ1 to JQ12); folded at `345f72d7` |
| B1341 | R0 | `aededd93` | R2's spike (CJ1 to CJ11) on both versions, `fixtures/changed-jar-probe/`, the parity mod's `ChangedJarProbeTest` and `ChangedJarProbeClientGameTest`; folded at `be05a04d` ("R2 as measured (B1341)") |
| B1220 | R1 | `e5e2aeff` | ADR 0157 D1 to D3: the generator in `@msm/target-java-project`, 26.3 byte for byte |
| B1260 | R1 | `82ea77a6` | R4's reading half: `@msm/interop` `bedrock/packs/`, plugin API 1.53.0 (`BedrockReadingFacts`, `BedrockModuleRole`, `BedrockAddonFacts.reading?`), main's `bring-in/bedrock.ts`, the window's pure `bring-in/bedrock/` |
| B1318 | R2 | `8d5db3e4` | ADR 0155 D16: the round trip, `app/test/bring-in/bedrock-round-trip.test.ts`; no code changed |
| B1258 | R1 | `3c314555` | R2: **Make a changed copy for my game** with **Play with it**, **Put it in my game…**, **Put the original back** and **Save it as a file…**; `changed-jar-plan.ts`, main's `bring-in/changed-jar.ts`, six `changedJar:*` channels |
| B1342 | R2 | `e28601aa` | ADR 0157 D4 and D5: 26.4's seams and `loadJavaProject`, mobs drawn by the runtime's renderer copied, 26.4 goldens |
| B1343 | R2 | `e670aa50` | R3 in the app: **Bring in a modpack…** with **What this modpack is made of**, the chip **Modpacks**, main's `modpack-kept.ts` and four `modpacks:*` channels, kept files in the instance and the export |
| B1345 | R3 | `50324e7b` | ADR 0157 D6: the `engine-mod` job's eject steps on both versions |
| B1347 | R3 | `442805cd` | The AI helper's words for every new door; two truth tests |
| B1344 | R2 | `53d6bc8a` | R4 in the dialog: **What this Bedrock pack is made of**, **Bring it in** and **Add to my open mod**, the Bedrock source record, **Open it in the Modpack Studio** on a refused modpack, `.mcpack` and `.mcaddon` in the picker |
| B1346 | R3 | `311cd4d8` | e2e `bring-in-more-path` (95 spec files) and `eject-path`'s 26.4 case; the guide (four topics, `bring-in-check.md` steps 8 to 10, `modpacks.md`, `eject.md`, `targets.md` and five pages that said 26.3 only); 13 golden queries; palette words; the changelog |
| B1348 | R4 | this commit | This close |

### R1 to R4 as built

- **R1 CurseForge** as written: no key field, no setting, no request to `api.curseforge.com` anywhere (`bring-in-more-path` watches the network). The card's sentence under **Open CurseForge** and **Open Planet Minecraft**: "CurseForge’s rules for apps don’t allow keeping files downloaded through them, and bringing a mod in keeps it. Download the file on CurseForge’s site, then bring it in From a file." The guide names the terms' sections in words (the key the applying developer's and never shared, 2.2; nothing obtained through the API kept and no competing app, 3.1; the authors' own switch). Search: "curseforge key" and "curseforge api" find the paragraph first; bare "curseforge" finds the instances guide's CurseForge section first and this paragraph second. The terms were not read again at the close.
- **R2 A changed copy**, as "R2 as measured (B1341)" decided, all six decisions built: the part **A copy for my game** on an add-on's **What this mod does** (`whats-in-mod/parts/changed-jar.part.tsx`, sixteenth in the parts' order) and the palette's command; `changed-jar-plan.ts` (renderer, pure) works out what is replaced, added, merged (tags and language files over the mod's own) and removed (what the add-on's pack filter takes out, each recipe with every advancement whose `rewards.recipes` names it); `main/bring-in/changed-jar.ts` (pure, in the bring-in process) copies every untouched entry's local record as stored through its data descriptor under a fresh central directory, leaves out `META-INF/*.SF` and its signature block with `MANIFEST.MF` kept as stored ("This mod was signed by its author. Your changed copy is not."), refuses a Zip64 original by name and checks the mod's own copy by its SHA-512 first. **Put it in my game…** moves the mod's own file into `mods/.msm-replaced/` before writing the copy, recorded in `mods/.msm-replaced/.msm-replaced.json` (not `.msm-installed.json`, so MSM's own tidying never removes the user's copy or the mod's file); **Put the original back** is the swap back. Play installs the copy in place of the mod with none of the add-on's packs. **Save it as a file…** only for open, same-licence, credit and public domain families. The writer refuses a jar whose own root `pack.mcmeta` the plan would change (a changed copy changes only pictures, models, words and data). Checked against B1341's probe: the GameTest and the server starts over jars this writer made (`copied`, `changed`, `signed_changed_stripped`), "as measured before" on both versions. Built from `original/` only (F17); Test in Minecraft does not install the copy (F16).
- **R3 Modrinth modpacks** as written, with these choices: the format checked against Modrinth's own server code (its pack model, validator and safe path type, 2026-12-12), since the format page answered 403; `readMrpackIndex` takes at most 4,096 files and an 8 MB index, skips unknown fields, lists files without both hashes or at a repeated path as skipped, and refuses the whole pack for an unsafe path (absolute, a drive, `..`, a backslash, colon, control character or Windows device name); a pack naming no loader comes in, another loader is refused naming it; a Modrinth-hosted file that is not a jar in `mods/` is a download to keep, not a pinned mod; a plain-HTTP download is refused in its own sentence; `env` is kept on a pinned mod as well as on kept files, so a server-only mod keeps its `env` through the export. In the app: the bring-in process opens a modpack only when asked (`accept: 'modpack'`) and copies overrides as stored (`modpack-kept.ts`, job `modpackKept`), nested archives never opened; the mods found in one batched `version_files` call with titles and licences (`modpacks:findMods`); `modpacks:downloadFiles` downloads only HTTPS from `MRPACK_DOWNLOAD_HOSTS` (`@msm/interop` `packs/mrpack-hosts.ts`), redirects followed by hand, each file checked by SHA-512 into a cache and kept with the modpack; kept files at `kept/<side>/<path>` (`modpackKeptLocation`); a file named both as a download and an override is kept from the override, as a launcher would; a download's side follows its `env`; making a pack inside a member is a confirmation card after **Bring this in**, never automatic. Doors: the Modpack Studio's **Bring in a modpack…**, File > **Bring in a modpack…**, the palette, a dropped `.mrpack`, Find online's chip **Modpacks**, and **Open it in the Modpack Studio** on Bring in's refused step. The export writes the target's Fabric Loader, not the pack's own (F19).
- **R4 Bedrock packs** as written, through the facts (plugin API 1.53.0, `BedrockAddonFacts.reading?`: module roles, picture forms and folders, Java's key forms, the `.lang` comment, Java's animation fields, the behaviour folders, given as the same bytes in both targets' `shared.ts`). The reader (`@msm/interop` `bedrock/packs/`): manifests read as lenient JSON; TGA of types 2 and 10 at 24 and 32 bits, other forms refused by name; `.lang`, texture lists, flipbooks and `sound_definitions.json` in both forms; `openBedrockPacks` for one pack, an add-on folder or the `.mcpack` files inside a `.mcaddon`, read in memory under D2's limits counted together, a damaged nested pack refused alone. A pack MSM made itself (`generated_with` naming `mcsupermods`) is read back to the mod's own names. **As built (B1344):** the window reads only each pack's picture lists, flipbook list, sound definitions and language files (`bedrockFilesToRead`), places the files with `placeBedrockPacks` (Minecraft's pictures matched from the user's own listing when Minecraft is set up) and turns the plan into the dialog's plan (`bring-in/bedrock/bring-in-plan.ts`); a pack comes in on the default version with its namespace from its name; the open mod keeps its own pack settings on **Add to my open mod**. Two new members of the plan's asset outcome (`AssetOutcome` in `app/src/shared/bring-in.ts` and its contract): `convert: 'tga-to-png'`, done by main when writing a new mod and in the window for Add to my open mod, and `text`, a file MSM made (a flipbook's `.mcmeta` sidecar), whose plan path is the list it came from with `#` and its place. The source record has the kind `bedrock-pack` and carries the manifest's `uuid` and version. The window gets the Bedrock facts from main (`bedrockExport.facts`), since the window's bundle leaves the targets' hook out. A TGA `pack_icon` is not converted (F23).

### Timings

| What | Budget | Measured |
|---|---|---|
| A changed copy of a made-up 25 MB jar | 10 s | 23 to 29 ms with the spike's writer (B1341); "well inside" with B1258's (its report gives no figure) |
| A made-up `.mrpack` of 300 files and 300 overrides read and planned | 2 s | well inside (B1259; no figure) |
| A made-up Bedrock pack of 2,000 pictures (half TGA) opened, placed and written | 15 s | 0.82 s (B1260) |

### Budgets as measured

Each brief measured from an empty `app/out` on its own base (the briefs' own numbers; none measured again at this close). Plan totals: first paint +2,000 bytes, renderer +215 KB (raised from +170 KB at the B1340 fold), `app.asar` +370 KB (from +280 KB), the AI prompt +1,500 characters.

| Brief | First paint (share) | Renderer (share) | `app.asar` and main (share) |
|---|---|---|---|
| B1257 | 0 (0) | +363 (2 KB) | main unchanged |
| B1259 | about +2,190 by inference (0): first paint moved from 5,692,023 (B1257's base) to 5,694,215 (B1220's), and only B1259 touched code between; it measured no app build | | |
| B1220 | 0 (0) | +2,660, the `java-project` chunk 1,627,390 (5 KB) | main +2,945 (with B1342, 85 KB) |
| B1260 | 0 (0) | 0 (25 KB) | main +22,095 (25 KB) |
| B1258 | its report gives none (300) | its report gives none (15 KB) | `app.asar` **+44.6 KB** against its 35 KB with the renderer's (F24) |
| B1342 | **+1,496** (150) | **+97,349** (75 KB): the shared `src-*.js` 1,635,100 and two seams chunks, 26.3's 40,819 and 26.4's 47,324 | `app.asar` **+211,652** (with B1220, 85 KB); main's 1,927,688 with 49,446 and 57,848 |
| B1343 | **+2,632** (500): `mrpack.ts` joined the interop chunk the first paint loads | its report gives none (40 KB) | main **+40.8 KB**, `app.asar` +63 KB (10 KB) |
| B1344 | +86 (0) | +26,816 (30 KB), the dialog's chunk 46,655 to 72,792 | main +19 |
| B1347 | (250) | (with B1346, 5 KB) | the AI prompt 107,820 to 108,433 characters (+613 of 1,500) |
| B1346 | +98 (800) | +3,221 | `app.asar` 35,950,973 |
| **The batch** | **about +7,573** (5,692,005 at B1295 to 5,699,578 at B1346) against +2,000 (F24) | **+167,570** (23,269,495 to 23,437,065) within +215 KB | **about +384,100** (35,566,871 at B1295 to 35,950,973) against +370 KB (F24) |

Stop lines at the close: first paint 5,767,168 (67,590 bytes of room), renderer 23,907,532 (470,467), `app.asar` 36,700,160 (749,187), the AI prompt 110,400 (1,967).

### Findings (F16 onwards; F1 to F15 are the first close's)

- **F16 Test in Minecraft does not install a changed copy.** Play installs the copy in place of the mod (R2 decision 4); Test in Minecraft installs the add-on as before, since that needs `project-session.ts`, not B1258's file.
- **F17 A changed copy is made only from `original/`**, not from a Modrinth-pinned base, which R2 named as the other source.
- **F18 Reload with the copy in the game** writes the add-on's packs above the copy until the next Play (CJ7: they win until then). The guide's limits say so.
- **F19 A brought-in modpack's export writes the target's Fabric Loader version**, not the pack's own loader version.
- **F20 `gitlab.com` is still "(verify at implementation)".** Modrinth's server configuration lists `cdn.modrinth.com`, `github.com` and `raw.githubusercontent.com`; `gitlab.com` stays in `MRPACK_DOWNLOAD_HOSTS` from memory.
- **F21 Kept copies stay in the modpack's instance** after a kept file is removed from the modpack.
- **F22 No main-side e2e seam for `modpacks:downloadFiles`.** `bring-in-more-path` puts the made-up GitHub file into MSM's download cache under its SHA-512 before **Download them**, so the check and keeping are proven without a request leaving the machine, but the download itself goes over no stub.
- **F23 A TGA `pack_icon` is not converted**; the pack picture is left out for such a pack. Also from B1344: Bring in's refused answer could carry the path, so a modpack chosen through the dialog's own picker hands the Modpack Studio its own picker.
- **F24 Budgets over the plan.** First paint about +7,573 bytes against +2,000 (B1343's +2,632 with `mrpack.ts` in the first paint's interop chunk, which moving the planning to main would undo; B1342's +1,496 against 150; B1259's about +2,190); B1342's renderer +97 KB against 75 KB and `app.asar` +207 KB; B1258's `app.asar` +44.6 KB against 35 KB; B1343's main +40.8 KB; the batch's `app.asar` about +375 KB against +370 KB. All under the stop lines, all accepted at their merges.
- **F25 `FileSource.tsx`'s sentence** (the From a file card) does not name Bedrock packs, where the palette's says "Choose a .zip, a .jar or a Bedrock pack on your computer."; a separate brief fixes it beside this close.
- **F26 Names with `/` come back changed** (B1318, ADR 0155 F15): a Java id's `/` becomes `_` in Bedrock's identifiers and language keys, a sound event's `/` becomes `.`; read back they stay so.
- **F27 Real files not tried.** No real `.mrpack`, Bedrock pack or signed mod was brought in (`MSM_REAL_PACKS_DIR` unset everywhere); the user's check (`bring-in-check.md` steps 8 to 10) is the first. The census was not run again.
- **F28 One unidentified app test failure** in 1 of 6 runs of the search, guide, What's new and commands tests after B1346 (130 tests); to be chased at its cause with a loop of 20 logged runs.
- **F29 Search:** "change a mod's jar" was not added to the changed copy's words (it took "what my mod adds and changes" from What this mod does); "changed copy" and the other 12 golden queries are first.

### Named follow-ups

In ROADMAP "Approved reserves": F16's Test in Minecraft with the copy, F17's copy from a pinned base, F19's loader version, F20's host, F21's tidy, F22's seam, F23's icon and path, F24's first paint (the modpack planning in main), F25's sentence, F28's flake, F29's words.

### Vetoable defaults as built

All nine (R-a to R-i) were built as written, none vetoed. Added on the way: a signed jar's copy is made, not refused (R-i, from B1341); the record of a moved-aside mod is its own file in `mods/.msm-replaced/`; a pack naming no loader comes in; a server-only mod keeps its `env`; a Bedrock pack comes in on the default version and Add to my open mod keeps the mod's own pack settings.

### The user's questions

The plan's eleven questions (R-a to R-i with ADR 0157's defaults 1 to 3) were never put to the user and are asked with the checks (`docs/HANDOFF.md` "Waiting on the user" item 63). Built on their defaults (yes to each).

### From the plan

The plan (`docs/PLAN-approved-reserves.md`, deleted at this close) held the facts Q1 to Q8, the eleven questions, the rules, the waves and owners and the briefs B1340 to B1348 with the reserves' own ids; what lasts is here and in ADR 0157's close.

- **Q1 to Q8 as they ended.** Q1: CurseForge's terms as quoted in R1 (not read again). Q2: both refusals in `jobs.ts` replaced (a modpack opens when asked, a Bedrock pack opens). Q3: `msm.modpack.json` stays format 1 with `kept` and `env`. Q4: the `.mrpack` fields as checked against Modrinth's server code (F20 for `gitlab.com`). Q5: one set of Bedrock names, the reading side added as `reading`. Q6: the add-on's page gained the changed copy's part. Q7: the generator moved (ADR 0157). Q8: the room at the start, used as measured above.
- **Rules that worked:** a fold after each spike before the briefs that relied on it (B1340's answers raised B1342's share before it started; B1341's six decisions bound B1258); MSM's own made-up packs, jars, modpacks and Bedrock packs written at test time, real downloads only behind `MSM_REAL_PACKS_DIR`; one owner a shared file, handed over wave by wave (`jobs.ts` and `shared/bring-in.ts` from B1260 to B1343, `ipc.ts` from B1258 to B1343, `BringInDialog.tsx` from B1257 to B1344); at most two Gradle or server briefs at once.
- **Notes from implementation:** the B1341 probe's writer copied stored entries in milliseconds, so B1258 kept the same design; B1318 found nothing to fix; B1346's e2e needs a launch for the `.mrpack` and another for the `.mcpack`, since the e2e file picker answers the same files every time.

## Close of the follow-ups (B1361)

Closed by the orchestrator on 2026-12-15, docs only, on the main branch after `f1b10949` (the 1.5.37 release commit). The plan `docs/PLAN-follow-ups-2.md` (written 2026-12-12 at `e115dc31`, deleted at this close) carried this ADR's findings F16 to F24, F28 and F29, [ADR 0157](0157-java-project-on-every-target.md)'s F2 to F5, [ADR 0154](0154-datapack-performance-check.md)'s F7 and [ADR 0149](0149-minecraft-26-4-release.md)'s reserve B1219 (GeckoLib on 26.4, under ADR 0157's amendment); this section is its main fold, and ADR 0157's and ADR 0154's closes point here for what the batch shared. Waves F1 to F3 ran on 2026-12-12; no other plan was open. Every brief merged; B1358 needed no brief of its own; nothing of the plan was left unrun, and section 6 named no reserves.

### What shipped, by brief

| Brief | Wave | Commit | What |
|---|---|---|---|
| Planning | | `e115dc31` | The plan; ADR 0157's amendment "GeckoLib on 26.4 (B1219)" (Proposed); ROADMAP section, HANDOFF Next item |
| FX1 | before F1 | `5c5a70fb` | F25: Bring in's file card names Bedrock packs; the search and guide flake not reproduced in 30 runs |
| B1349 | F1 | `e26a3c19` | F16, F18 (D-a, D-b): Test in Minecraft installs the changed copy in place of the mod; Reload with the copy in the game sends none of the add-on's files and counts them as one restart reason |
| B1356 | F1 | `a99ea8ed` | ADR 0157 F2, F3, F5: the eject's version comments as seams (26.3 byte for byte, 15 ejects on 26.4 moved by comment lines only), each target's `src/java-project/runtime-overlay.json` for `tools/sync-runtime-sources` and `tools/new-target`, `EntityFluidMixin`'s Fabric API |
| B1353 | F1 | `dc2ea2bd` | F23 (D-f, D-g): a Bedrock pack's TGA icon becomes the pack picture; a refused modpack's path goes to the Modpack Studio |
| B1352 | F1 | `7d5da8c6` | F22: `MSM_E2E_MRPACK_FILES`, `bring-in-more-path` presses **Download them** over a local stub; F20 tried (403) |
| B1355 | F1 | `de271a27` | F28, F29 (D-i): the search host and feed tests made deterministic; "change a mod's jar" for the changed copy |
| B1357 | F1b | `07f7014d` | ADR 0154 F7: Export as a Map, Play without mods and Open this map leave out `msm_dev_measure_pause` |
| FX2 | F1b | `6a77e7f9` | App's search doors test loads the lazy search panel's modules first |
| B1354 | F1b | `47fe0801` | F24: the renderer's tree-shaking rule marks `packages/interop/src/packs/` free of side effects; first paint −2,588 bytes; Bring in a modpack… tested through App's lazy door |
| B1358 | F1b | no commit | ADR 0157 F4: CI run 48956567456 on `f1b10949` read, every 26.4 eject step green (ADR 0157's close of the follow-ups) |
| FX4 | F2 | `e6ce7a78` | The plugin inspector's copy of the stability table names the two Bedrock reading members of plugin API 1.53.0 |
| B1351 | F2 | `4737a8ba` | F19, F21 (D-d, D-e): `msm.modpack.json`'s optional `fabricLoader` kept and written on export when not older than the target's; kept files that leave the modpack taken out of its instance |
| B1350 | F2 | `9cdabdc0` | F17 (D-c): a changed copy from a Modrinth-pinned base, fetched into the download cache and checked by its SHA-512 |
| FX3 | F2 | `bd3808af` | App's search doors test moves the clock past the shortcut's 300 ms menu-echo window before Edit > Search… |
| B1219 | F2 | `ee1cf538` | GeckoLib on 26.4 (`5.6-alpha-1`), held until the user's answer of 2026-12-15 and merged by the main session after 1.5.37 (ADR 0157's close of the follow-ups) |
| B1360 | F3 | `9b3785bd` | The guide (`bring-in-a-pack-or-mod.md`, `modpacks.md`, `bring-in-check.md` steps 9 and 10, `maps.md`, `performance.md`), five golden queries, the changelog |
| Release | | `a3ea0424`, `f1b10949` | 1.5.37 cut with everything above but B1219 |
| B1361 | F4 | this commit | This close |

### Findings F16 to F29 as they ended

| Finding | Ended | By |
|---|---|---|
| F16 Test in Minecraft and the changed copy | Fixed (D-a) | B1349 `e26a3c19` |
| F17 A copy only from `original/` | Fixed (D-c) | B1350 `9cdabdc0` |
| F18 Reload over the copy | Fixed (D-b) | B1349 `e26a3c19` |
| F19 The target's loader on export | Fixed (D-d) | B1351 `4737a8ba` |
| F20 `gitlab.com` | **Still "(verify at implementation)"**: Modrinth's format page answered 403 again on B1352's one try; `mrpack-hosts.ts` unchanged | B1352 `7d5da8c6` |
| F21 Kept copies left in the instance | Fixed (D-e) | B1351 `4737a8ba` |
| F22 No e2e seam for the downloads | Fixed | B1352 `7d5da8c6` |
| F23 The TGA icon and the refused path | Fixed (D-f, D-g) | B1353 `dc2ea2bd` |
| F24 First paint over the plan | Fixed in its cause (the modpack planning out of the first paint, −2,588 bytes) | B1354 `47fe0801` |
| F25 `FileSource.tsx`'s sentence | Fixed before the plan | FX1 `5c5a70fb` |
| F26 Names with `/` | Not in scope (a new decision) | |
| F27 Real files not tried | The user's check (HANDOFF item 63) | |
| F28 The app test flake | Fixed at its causes: the host and feed tests timed by fake timers and the fastest of three runs; App's search doors test raced the lazy panel (FX2) and the shortcut's menu-echo window (FX3) | B1355 `de271a27`, FX2 `6a77e7f9`, FX3 `bd3808af` |
| F29 "change a mod's jar" | Fixed | B1355 `de271a27` |

### Each decision as built

- **D-a Test in Minecraft with a changed copy** as written: the window remakes the copy through Play's maker (`add-on-play.ts` `testChangedCopyOf`), main installs it beside the content jar recorded as `add-on-changed` (`ADD_ON_CHANGED_ID` now in `test-in-minecraft.ts`), never the mod's own file beside it; a copy of the mod that MSM did not install stops the run before anything is written ("The mods folder holds <file>, the mod your add-on changes, so the changed copy cannot go in beside it. …"). `testInMinecraft.run` gained an optional fourth argument `changed` (`TestInMinecraftChangedCopy`).
- **D-b Reload with the copy in the game** as written: Play with the copy writes `<gameDir>/msm-dev/changed-copy.json` (the mod's namespaces and the add-on's files there with their SHA-256) and removes it on any other Play; Reload, finding it, sends none of the add-on's files in those namespaces, and any change to them since the copy was made is one restart reason, `changed-copy`: "You changed what your add-on changes in its mod. Minecraft keeps the changed copy open while it runs, so these changes go into the copy the next time you press Play."
- **D-c A copy from a Modrinth-pinned base**: `ChangedJarBase` gained `{ download: { sha512, fileName } }`; the pinned file goes through the existing `onlinePacks:download` into the download cache (or is taken from it), checked by `downloadChecked` and again by the bring-in process before the writer reads it; nothing is kept in the project. Refusals: "<mod> could not be downloaded from Modrinth, so no changed copy was made." with Modrinth's own sentence after it, and "The file downloaded from Modrinth is not the one your add-on changes, so no changed copy was made." (written in the window and in main, held equal by a test). The part **A copy for my game** shows for every add-on, adding for a pinned one "MCSuperMods downloads <mod> from Modrinth first, and checks it is the file your add-on changes."; **Put it in my game…** and **Put the original back** find the mod by the pin's file name and SHA-512.
- **D-d The modpack's own loader**: `msm.modpack.json` (format 1) takes an optional `fabricLoader`, checked by `isFabricLoaderVersion` (`@msm/core`, called by main only) and written only when present, so a modpack made in MSM is written byte for byte as before; `@msm/exporters` `modpack/mrpack-loader.ts` (`compareFabricLoaderVersions`, `chooseMrpackFabricLoader`) names the pack's own loader when not older than the target's, else the target's, and the Modpack Studio adds `loaderLine` to its export message. A hand-edited odd loader is refused by the parser.
- **D-e Kept copies tidied**: the modpack's instance records the kept files it put in (`.msm-kept.json` beside `.msm-managed.json`, path and SHA-512) and, before installing, takes out those no longer in the modpack whose bytes are still the ones written; a file MSM did not write or one the player changed stays.
- **D-f The refused answer's path**: only a modpack's refusal carries `path` (the job, its protocol type, the shared answer and the channel's contract); **Open it in the Modpack Studio** hands it to the review, the picker only without one.
- **D-g A Bedrock pack's icon**: recognised in the window's `places.ts` by the facts' icon name in a picture form other than PNG (a PNG icon before a TGA one, a resource pack's before another pack's), marked `packPictureConvert`, converted with `convert: 'tga-to-png'` by main for a new mod and by the window for Add to my open mod (where the open mod keeps its own picture). `@msm/interop`'s `layout.ts` is unchanged.
- **D-h GeckoLib on 26.4**: in [ADR 0157](0157-java-project-on-every-target.md)'s close of the follow-ups (the `auto`-mob scope there).
- **D-i Deterministic tests**: the feed's 300 ms debounce on Vitest's fake timers, its fixed waits replaced by the feed's own signal; the host's limits kept (1,500, 2,500 and 500 ms) and measured as the fastest of up to three runs, stopping at the first within the limit.

### Budgets as measured

Each brief measured from an empty `app/out` on its own base; none measured again at this close. The plan's budgets: first paint at least 1,500 bytes lower, renderer at most +40 KB lazy, `app.asar` at most +90 KB, the AI prompt unchanged.

| Brief | First paint (share) | Renderer (share) | Main (share) |
|---|---|---|---|
| B1349 | **+236** (0) | +569 (6 KB) | +4,075 (5 KB) |
| B1356 | 0 (0) | +866, the lazy `java-project` chunk (none set) | +863 |
| B1353 | 0 (+250) | +558 (4 KB) | +68 (5 KB) |
| B1357 | 0 (0) | 0 (0) | +1,358 (2 KB) |
| B1354 | **−2,588** (−2,000) | −368 (3 KB) | 0 |
| B1351 | 0 (0) | +1,284 (6 KB) | +3,522 (4 KB) |
| B1350 | 0 (0) | its report gives none (8 KB) | its report gives none (10 KB) |
| B1219 | **+423** (0) | its report gives no total (3 KB) | (15 KB) |
| B1360 | 0 (+250) | (2 KB) | `app.asar` 35,969,642 |
| **The batch to 1.5.37** | **−2,335** (5,699,578 at B1346 to 5,697,243 at B1360) | **+5,402** (23,437,065 to 23,442,467) | `app.asar` **+18,669** (35,950,973 to 35,969,642) |

With B1219's +423 the plan ends about 1,912 bytes lower in first paint, inside its "at least 1,500 lower". The AI prompt is unchanged (108,433 of 110,400). Stop lines: first paint 5,767,168, renderer 23,907,532, `app.asar` 36,700,160.

### Findings (F30 onwards)

- **F30 A changed copy put in a game under another name is not recognised** (B1349): the check for the mod's own file in `mods/` goes by name; comparing every jar's SHA-512 was left out. The guide's limits say so.
- **F31 Change this mod's listing reads only `original/`** (B1350): `whats-in-mod/parts/add-on.part.tsx`' `useBase` opens only an `original/` copy, so an add-on whose base is a Modrinth pin shows no listing of the mod there; **Change this mod** itself still writes only an `original/` base (`add-on.ts`), so such an add-on comes only from a source record that names a pin.
- **F32 One unidentified app test failure** in 1 of 4 runs of `test/main`, `test/bring-in`, `main-test-in-minecraft` and `ipc-contract` (1,402 tests) under load after B1349; next time with `--reporter=verbose` to a file, so the test is named.
- **F33 Outside an owner row:** B1353 touched the bring-in job's `protocol.ts` and `bring-in-contract.ts` (the refusal's path needs the job's protocol type and the channel's contract); accepted at the merge.
- **F34 Other `@msm/interop` folders could be marked free of side effects** in the renderer as `packs/` now is (B1354), each after checking it only declares constants and functions.
- **F35 `docs/reference/search-golden-report.md` was not regenerated** after B1355's and B1360's queries (not an owner file of either).
- **F36 CI skips pushes that change only docs** (`paths-ignore`): a release commit that changes only `CHANGELOG.md` needs `workflow_dispatch` on its branch before the release script (met at the 1.5.37 cut).

### Named follow-ups

In ROADMAP "Follow-ups 2": F20's host when Modrinth's page answers; F30's check by SHA-512; F31's listing of a pinned base; F32's logged runs; F34's other folders; F35's report; and B1362, the stale texts after B1219 (ADR 0157's close of the follow-ups).

Planned 2026-12-15 (the user's "do all of them"): F31, F20, F34 and F35 as FX7, FX8, FX9 and FX10, wave 0 of the older versions plan ([ADR 0158](0158-older-minecraft-versions.md); the plan folded into it at B1385); F30 and F32 still on the user's or the main session's word.

Done on 2026-12-15 (recorded at ADR 0158's fold, B1371; **closed at B1385, 2026-12-16**, with ADR 0158's "Close (B1385)"): **F35** by FX10 `f745897c` (the search golden report at the 1.5.38 build: 670 queries, 99.2 % and 99.0 % first, every bar met; one new miss, `an animal you can ride`, left for a search brief). **F20** by FX8 `0eedaa4d` (Modrinth's server source, `WHITELISTED_MODPACK_DOMAINS` read 2026-12-15, lists `cdn.modrinth.com`, `github.com` and `raw.githubusercontent.com` only, so `gitlab.com` is out of `MRPACK_DOWNLOAD_HOSTS` and a file from it is left out like any other host's; the format page still answered 403). **F31, first half** by FX7 `fa9d606c` (an add-on over a Modrinth-pinned base lists the mod's files on **List <mod>'s files from Modrinth**, through B1350's resolver exported as `resolveAddOnBase`, its SHA-512 checked twice; nothing fetched before the press; renderer +1,898 bytes); the second half (**Change this mod** writing a pinned base) stays out of scope. **F34** by FX9 `e33b92f0` (`bedrock/`, `fabric/`, `git/`, `minecraft-install/`, `modrinth/` and `world/` marked free of side effects in the renderer, each lowering first paint on its own; first paint 5,697,728 to 5,694,164 bytes, −3,564; the other folders saved nothing or cost bytes and were left out).

### The user's questions

Section 2's three questions: (3) was answered on 2026-12-15 ("now": GeckoLib's 26.4 alpha in every 26.4 mod with a mob, ADR 0157); (1) and (2) are asked with the checks (`docs/HANDOFF.md` "Waiting on the user" item 64), built on their defaults (yes to each).

### From the plan

- **U1 to U3 and C1 to C8 as they ended.** U1: Fill read again at this close (2026-12-15): 26.4 builds up to 70, all `ALPHA`, `?channel=STABLE` empty, so B1218 waits. U2: GeckoLib `5.6-alpha-1` (version id `L2ekeT1K`) is still the only Fabric build for 26.4 B1219 found. U3: F20 above. C1: nothing to do (B1342 had moved the tables). C2 to C8: as the briefs found them.
- **Rules that worked:** one owner a shared file, handed over wave by wave (`test-in-minecraft.ts` from B1349 to B1351, `modpacks.ts` from B1352 through B1354 to B1351, `add-on-play.ts` from B1349 to B1350, the Java seams from B1356 to B1219); 26.3's ejects hashed before and after every brief that touched the generator (214 ejects identical through B1356 and B1219); time controlled by the test, never a longer limit; a held brief (B1219) kept built and green on its own branch until the user answered.
- **Notes from implementation:** the flake of F28 had three causes, two found only in `App.test.tsx` after B1355 (a race with the lazy panel's first transform, then the 300 ms menu-echo window the faster run fell inside); B1354's cause was the bundler keeping modules of a barrel with top-level constants, not an import; B1219's question came from ADR 0072 D5, which the plan's D-h had not read.

## Status

**Accepted with findings at close B1256 (2026-12-11)**: briefs B1237 to B1255 with wave I1b's B1242b to B1242g; reserves B1257 to B1260 approved by the user and not run; findings F1 to F15 and each decision as built in "Close (B1256)" above; D6 amended by the census B1237, D4 by [ADR 0156](0156-ids-unique-per-id-space.md) (accepted with findings at the same close). DESIGN section 26 "Bring in a pack or mod", and DESIGN sections 4 and 5 for ADR 0156. The plan `PLAN-import-packs-and-mods.md` is deleted; its facts, rules and notes are above. Released in part: 1.5.34 (published) and 1.5.35 (cut) carry everything but B1254's guide, search words and page fix and B1255's tool, which ship in the next version, not cut at this close. Awaiting the user's checks and answers (`docs/HANDOFF.md` "Waiting on the user" item 58).

**Amendment of 2026-12-12 (R1 to R4, the reserves B1257 to B1260): accepted with findings at close B1348 (2026-12-12)**: briefs B1257 to B1260 with the spike B1341, B1343, B1344, B1346 and B1347; R2 as measured by B1341 and folded the same day ("R2 as measured (B1341)", vetoable default R-i); R1 to R4 as built, timings, budgets and findings F16 to F29 in "Close of the amendment (B1348)" above. DESIGN section 26 gained "From another site, modpacks and Bedrock packs" and "A changed copy for the user's own game". The plan `PLAN-approved-reserves.md` is deleted. Unreleased at the close: in the next version. Awaiting the user's checks and answers (`docs/HANDOFF.md` "Waiting on the user" item 63). Earlier: Proposed (2026-12-12), for that plan.

**Follow-ups 2 (findings F16 to F24, F28 and F29): closed at B1361 (2026-12-15)**: briefs B1349 to B1357, B1360, FX1 to FX4 and B1219, B1358 read from CI; F16 to F19, F21 to F25, F28 and F29 fixed, F20 still "(verify at implementation)", F26 and F27 out of scope; each decision as built, budgets and findings F30 to F36 in "Close of the follow-ups (B1361)" above. DESIGN section 26. The plan `PLAN-follow-ups-2.md` is deleted. In **1.5.37** (cut from `f1b10949`) but for B1219, which ships in 1.5.38. Awaiting the user's checks and answers (`docs/HANDOFF.md` "Waiting on the user" item 64).

**Findings F20, F31 (first half), F34 and F35: closed at B1385 (2026-12-16)** by FX8 `0eedaa4d`, FX7 `fa9d606c`, FX9 `e33b92f0` and FX10 `f745897c`, wave 0 of [ADR 0158](0158-older-minecraft-versions.md)'s plan ("Close of the follow-ups (B1361)", "Named follow-ups" above). F31's second half (**Change this mod** writing a pinned base), F30 and F32 stay on the user's or the main session's word.

**Amended by [ADR 0159](0159-neoforge.md) (accepted with findings at B1419, 2026-12-16):** D10's NeoForge mods, R2's scope and R-d, each marked where it stands above; DESIGN section 26.

Earlier: **Proposed (2026-12-10).** The waves I0 to I6 went ahead on the user's request of 2026-12-10 and the standing words; the vetoable defaults were asked at the close with the checks.
