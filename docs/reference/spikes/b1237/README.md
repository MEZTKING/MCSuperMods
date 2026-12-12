# B1237 The census: what real packs and mods hold

Spike of the Bring in a pack or mod plan (`docs/PLAN-import-packs-and-mods.md` (deleted at its close B1256, folded into ADR 0151), [ADR 0151](../../../adr/0151-bring-in-a-pack-or-mod.md)), run on 2026-12-10 with `tools/pack-census` (its README says how). It answers C1 to C14 against MSM's own placement (B1222's `minecraftPlaces` and `placeOf`, asked in any namespace as B1242 will), MSM's own schemas (`validateJson` with the target's registries and the pack's own ids) and MSM's own lowering, on both targets. `census.json` beside this file holds every count, by target and by sample, with one row a file: counts, slugs and licence ids only.

**How it was run.** Modrinth's public API, no key, a generic user agent naming the app, one call every 400 ms at most (about 400 calls in all; Modrinth's remaining count never dropped below 300 of 300). Each primary file was downloaded from `cdn.modrinth.com` into a new empty folder of its own under the session's scratch folder (`b1237-downloads/<target>-<type>-<slug>/`), checked against Modrinth's SHA-512 while it streamed, read only through `@msm/interop`'s pack reader (B1238; never extracted, never run) and deleted straight after. The folder was empty at the end and was removed; nothing downloaded was kept or committed. Sampled problem messages (which can name a pack's ids) stayed in the scratch folder and were deleted with it.

**The sample, per target** (the most downloaded with a version for the target's `mcVersion`): 35 data packs, 35 resource packs, 30 Fabric mods, 15 Fabric "content" mods (Modrinth's decoration, mobs, worldgen, equipment, food and adventure categories, with library, optimisation and utility mods passed over: the 30 most downloaded Fabric mods add almost no blocks or items), 20 Forge, 20 NeoForge and 20 Quilt mods (their files listed and their metadata read; C11), and once, the 10 largest packs found under 1 GB among the 300 most downloaded data and resource packs of each target. 361 files, 4.5 GB inflated (2.5 GB of it the largest packs); every one passed its SHA-512 check.

| Sample (26.3 / 26.4) | Files in them | Inflated | Placed elements | Assets | Kept as is | Junk |
|---|---|---|---|---|---|---|
| 35 data packs | 37,080 / 35,671 | 157 / 144 MB | 34,455 / 34,627 | 1,058 / 494 | 1,435 / 51 | 0 / 403 |
| 35 resource packs | 49,916 / 53,527 | 188 / 411 MB | 23,732 / 10,587 | 19,042 / 33,761 | 5,791 / 7,841 | 1,253 / 1,237 |
| 30 Fabric mods | 15,399 / 13,528 | 90 / 92 MB | 540 / 528 | 257 / 260 | 1,944 / 164 | 0 |
| 15 content mods | 18,454 / 39,946 | 184 / 135 MB | 15,091 / 34,689 | 1,858 / 2,282 | 356 / 273 | 0 |

(Mods also hold 12,309 / 12,213 classes, and 1,036 / 2,600 in the content sample; "kept as is" for a mod includes the files in its code folders, see C2.)

## C1 Packs with no file kept as is

| | 26.3 | 26.4 |
|---|---|---|
| Data packs with nothing kept as is | 10 of 35 | 17 of 35 |
| ... when root files (`LICENSE`, `README`, credits) do not count | 21 of 35 | 28 of 35 |
| Resource packs with nothing kept as is | 12 of 35 | 16 of 35 |
| ... when root files do not count | 17 of 35 | 21 of 35 |

Kept files are 3.9 % of the data packs' files on 26.3 (1,390 of the 1,435 in mods' own data folders of eleven packs) and 0.1 % on 26.4; 11.6 % and 14.6 % of the resource packs' files. **As ADR 0151 assumed**: most packs come in whole, and a pack with kept files usually has them in one or two folders read by one other program. Root files other than `pack.mcmeta` and `pack.png` are common: licence files 17 (26.3) and 10 (26.4) in the data packs, 9 and 7 in the resource packs, readmes and credits 8 to 10 in each sample.

## C2 The kept folders and whom they belong to

| Folder | 26.3 files (packs) | 26.4 files (packs) | Read by |
|---|---|---|---|
| `assets/minecraft/optifine/` | 3,153 (11) | 6,012 (11) | OptiFine |
| `assets/<ns>/optifine/` | 186 (2) | 0 | OptiFine |
| `assets/minecraft/mcpatcher/` | 112 (2) | 308 (1) | OptiFine (its older folder) |
| `assets/minecraft/optigui/` | 185 (1) | 0 | OptiGUI |
| `assets/minecraft/emf/` | 29 (2) | 0 | Entity Model Features |
| `assets/<ns>/polytone/`, `assets/minecraft/polytone/` | 23 (1) | 115 (3) | Polytone |
| Other folders below `assets/<ns>/` (not Minecraft's namespace) | 1,665 (7) | 1,224 (3) | unknown: another mod's resources |
| Other folders below `assets/minecraft/` | 317 (3) | 164 (2) | unknown |
| Folders of a mod's own below `data/<ns>/` | 1,390 (11) | 46 (7) | a mod (its own data format) |
| A file straight below `assets/<ns>/` | 121 (6) | 8 (1) | unknown (in mods: the mod's icon, in 14 of 30) |
| Folders beside `assets/` and `data/` | 43 (4) | 10 (2) | unknown |

The largest packs (C6) keep far more: 26,167 of their 70,974 files, 23,347 of them OptiFine's. **Mods:** 1,890 of the 26.3 Fabric mods' 1,944 kept files (and 112 of 164 on 26.4) are resources inside the mods' code folders (beside the classes, outside `assets/` and `data/`), which belong to the jar and no pack reads; they are the mod's, not files to keep in a project.

## C3 Placed files that fail MSM's validation

| | 26.3 failed / checked | 26.4 failed / checked | First problem "unknown field" |
|---|---|---|---|
| Data packs | 1,414 / 34,210 (4.1 %; 21 packs) | 1,506 / 32,870 (4.6 %; 13 packs) | 66 % / 50 % |
| Resource packs | 1,172 / 23,652 (5.0 %; 11 packs) | 2,445 / 10,111 (24.2 %; 17 packs) | 99.7 % / 99.9 % |
| Fabric mods | 11 / 540 | 11 / 528 | 100 % |
| Content mods | 178 / 15,091 (1.2 %) | 11,077 / 34,657 (32 %) | 14 % / 95 % |

By kind, in the data and resource packs (26.3; 26.4): models 1,454; 2,592, recipes 4; 556, predicates 227; 291, advancements 247; 19, loot tables 140; 187, placed features 178; 0, biomes 103; 2, features 70; 0, template pools 50; 0, item modifiers 28; 100. In the 26.4 content mods: models 6,315 and loot tables 3,934 (one mod: 6,182 and 3,849), template pools 270, structures 163, structure sets 145, recipes 177. By the first problem's code, both targets and the four samples together: `schema.unknown-field` 15,926, `schema.unknown-dispatch-key` 1,052, `schema.missing-discriminator` 600, `schema.no-union-match` 184, `schema.missing-field` 35, `schema.not-integer` 7, `schema.out-of-range` 6, `schema.type-mismatch` 2, `schema.invalid-enum` 2. A further 7,540 (26.3) and 5,459 (26.4) data pack files passed with warnings only (ids of other packs and mods MSM does not know).

**Ten causes, sampled** (from 2,238 kept problem messages, read by hand):

1. **A schema stricter than the game:** a model's `credit` field (Blockbench writes it; 988 of the sampled model problems), a model element's `name`, `render_type` and `shade` at the wrong level: the game ignores unknown fields in models; this is most resource pack failures.
2. **A schema stricter than the game:** a tag with a `//comment` or `description` field; `replace` written as the string `"true"` in `sounds.json`; `category` in a sound event. The game reads these files and ignores the extra keys (verify at implementation for the string `replace`).
3. **Another version:** loot conditions written with `condition` instead of `type` (291 predicates on 26.4), the format of Minecraft before the 1.20.5 drop.
4. **Another version:** loot entries with `functions` where 26.3 and 26.4 read `modifier`; recipes with a top-level `count`; trial spawner equipment by slot (`head`, `mainhand`); a biome's `effects.fog_color` and spawn costs moved since; a tree's `force_dirt`; a shader's `attributes`; an item modifier's old `equippable` component.
5. **A mod's own type:** a recipe, feature, structure, template pool element, structure processor, loot condition, advancement trigger or enchantment effect whose type is registered by a mod's code (`schema.unknown-dispatch-key`, and an unknown recipe type's fields): every dispatch failure sampled, and most of the content mods' failures but the two big ones.
6. **A mod's own field:** `fabric:load_conditions` on a dimension or advancement (the loader reads it), a library's own key in a biome parameter list.
7. **A generated mod's own extra fields:** one content mod's 6,182 models and 3,849 loot tables, each with the same unknown field, written by its data generator.
8. **The pack's own mistake:** a font provider with `height` 0.1 where the game wants a whole number; a block state file with both `variants` and `multipart`; a weighted variant with a misplaced `weight`.
9. **The pack's own mistake, or a stricter schema:** a template pool element with a `projection` the element type does not read; a processor rule's `output_nbt` where the game reads `block_entity_modifier`; a predicate list where a single predicate is wanted (verify at implementation: the game accepts a list of conditions in a predicate file).
10. **An id MSM does not accept:** one file a target whose name has a capital letter; the game skips such a file too.

**Not as ADR 0151 assumed (D6).** "Kept as is" by default would keep 12 to 32 % of a resource pack's or content mod's files uneditable for a field the game ignores (cause 1, 2, 6, 7), and the review would mostly be about Blockbench's `credit`. Unknown fields are 66 to 100 % of the first problems.

## C4 Files not strict JSON

| | 26.3 | 26.4 |
|---|---|---|
| Data packs | 0 | 0 |
| Resource packs | 9 in 2 packs (8 models read leniently, 1 language file not JSON at all) | 300 in 4 packs (290 language files and 8 models read leniently; 1 language file and 1 model not JSON at all) |
| Fabric and content mods | 0 | 2 (not JSON at all) |
| Strict JSON with a key twice in one object | 139 resource pack files, 31 mod files | 1 data pack file, 31 mod files |
| Whole numbers past 2^53 | 0 | 0 |
| `pack.mcmeta` with comments, trailing commas or a byte order mark | 0 | 0 |

As P6 found: rare, and almost all in language files. A key written twice is commoner than comments; once parsed the last one wins (as in the game, verify at implementation), so the round trip keeps the game's meaning and loses the earlier line.

## C5 Formats and overlays

| | 26.3 data | 26.3 resource | 26.4 data | 26.4 resource |
|---|---|---|---|---|
| `min_format` and `max_format` | 34 | 34 | 31 | 32 |
| `supported_formats` | 9 | 23 | 5 | 22 |
| No format read at all | 1 | 0 | 0 | 1 |
| Range covers the target's format | 33 | 29 | 18 | 32 |
| Range only below the target | 2 | 6 | 16 | 3 |
| Range above the target | 0 | 0 | 1 (26.4's next minor) | 0 |
| With overlays | 8 (7 with one for the target) | 7 (7) | 5 (3) | 10 (6) |
| Overlays in one pack, most | 15 | 40 | 8 | 54 |
| Plural folders of older versions | 4 packs, 349 files | 0 | 5 packs, 162 files | 0 |
| Pack inside one folder of its zip | 0 | 0 | 0 | 0 |

Ranges are written wide (an upper end of 999, 1000, 1024 or 2147483647 in 15 of the 35 resource packs on 26.3). **Not as assumed:** 16 of the 35 most downloaded data packs Modrinth lists for 26.4 say in their `pack.mcmeta` that they are for 26.3's format only (ten of them `121-121`); D5 brings them in on 26.3 and offers the Move, so the review should say plainly that the pack is listed for 26.4 and says 26.3. None of the 140 packs sat in a folder inside its zip, and none had a malformed `pack.mcmeta`.

## C6 The largest packs (D2's limits)

The 10 largest found under 1 GB (all resource packs): 151 to 523 MB downloaded. Largest by entries: 45,844 files, 384 MB inflated. Largest inflated: 500 MB (5,233 files). Largest single entry: 32.8 MB in a pack; 53 MB in a mod. **One of the ten (523 MB) is a Zip64 archive and the reader refuses it** ("a very large kind of zip (Zip64) that MSM does not read"), though it is under every limit of D2. Every other file of the 361 is within D2's limits: none over 100,000 entries, none over 64 MB an entry, none near 4 GB in all.

**Not as assumed:** D2's limits stand (the largest real pack uses under half of each), but Zip64 must be read: archivers write it for large files even below 4 GB and 65,535 entries.

## C7 Read time

| Pack (download, files) | Index | Every entry inflated once |
|---|---|---|
| 489 MB, 5,233 files | 35 ms | 50.6 s |
| 372 MB, 45,844 files | 215 ms | 57.2 s |
| 342 MB, 549 files | 1 ms | 15.6 s |
| 297 MB, 1,695 files | 81 ms | 10.8 s |

(The fifth largest is the Zip64 file, not read.) Indexing is fast everywhere (at most 215 ms; under 1 ms for most files). Inflating runs at about 7 to 28 MB a second, so copying a large resource pack's assets takes up to a minute. In the census's full read (place, parse, validate, lower) the median pack took 80 ms; the slowest were structure packs: 8,064 files with 5,602 structure templates took 150 to 213 s, of it 42 to 59 s reading the templates with MSM's structure reader (about 8 to 10 ms each) and 85 to 115 s writing and reading them back; validating 24,229 generated files took 48 s (2 ms each).

## C8 Licences by family (Modrinth's licence id)

| | 26.3 data | 26.3 resource | 26.3 Fabric | 26.4 data | 26.4 resource | 26.4 Fabric |
|---|---|---|---|---|---|---|
| All rights reserved | 11 | 22 | 3 | 19 | 22 | 3 |
| The author's own terms (`LicenseRef-…`) | 10 | 3 | 4 | 4 | 2 | 4 |
| GPL family | 6 | 0 | 14 | 3 | 3 | 14 |
| MIT, Apache and other permissive | 5 | 6 | 7 | 5 | 4 | 7 |
| CC BY-NC | 2 | 2 | 1 | 2 | 2 | 1 |
| CC BY, CC BY-SA | 0 | 1 | 0 | 1 | 1 | 0 |
| CC0 and public domain | 1 | 1 | 1 | 1 | 1 | 0 |
| MPL | 0 | 0 | 0 | 0 | 0 | 1 |

D13's warning on export applies to 23 to 27 of 35 data and resource packs (all rights reserved, own terms, NonCommercial) and to the GPL family's "same licence" note for half the mods. A mod's own `fabric.mod.json` names a licence Modrinth's family list does not place for about a third of mods ("other-open" in `census.json`: free words, not SPDX ids).

## C9 Mods

| | 26.3 Fabric (30) | 26.4 Fabric (30) | 26.3 content (15) | 26.4 content (15) |
|---|---|---|---|---|
| Classes | 12,309 | 12,214 | 1,036 | 2,600 |
| With Mixins (configurations) | 24 (46) | 24 (42) | 14 (16) | 12 (15) |
| Mixin classes read for names | 959 | 936 | 91 | 261 |
| Their targets: Minecraft's by Mojang's names | 913 | 894 | 91 | 254 |
| ... by number (`class_NNN`) | 0 | 0 | 0 | 0 |
| ... another mod's or a library's | 49 | 49 | 3 | 7 |
| Access widener | 14 | 15 | 3 | 4 |
| Nested jars (mods) | 111 (17) | 115 (19) | 11 (5) | 4 (2) |
| Entry points: client, main, server | 19, 8, 3 | 20, 8, 3 | 11, 3, 0 | 11, 6, 0 |
| Entry points of other mods' kinds (Mod Menu, JEI and so on) | 26 | 24 | 11 | 14 |
| JSON with `fabric:load_conditions` | 0 | 0 | 15 | 35 |
| JSON with `neoforge:conditions` | 0 | 0 | 15 | 0 |

Every Mixin class listed in a configuration was found and its `@Mixin` targets read from the annotation (the reader steps over code). Across every mod sample (Fabric, content, Forge, NeoForge and Quilt; a mod in two samples counted twice), 5,421 of 5,810 targets are Minecraft's classes by Mojang's names, 383 another mod's or a library's, and 6 (one multi-loader jar on 26.4) by number, so D10's "Changes how zombies work" can map Mojang names directly. Content mods' assets and data are large (Biomes O' Plenty: 3,098 asset and 2,378 data files; one 26.4 decoration mod: 19,905 and 4,181).

## C10 What a mod's files name

| Content mod | Block states | Language: blocks | Item definitions | Language: items | Mob pictures | Language: mobs |
|---|---|---|---|---|---|---|
| Biomes O' Plenty (26.3) | 493 | 493 | 497 | 33 | 34 | 30 |
| Farmer's Delight Refabricated (26.4) | 135 | 136 | 188 | 96 | 34 | 1 |
| Friends and Foes (26.4) | 24 | 31 | 42 | 50 | 57 | 14 |
| Rechiseled (26.4) | 3,849 | 2,566 | 3,850 | 0 | 0 | 0 |
| Snow! Real Magic! (26.4) | 11 | 5 | 0 | 0 | 0 | 0 |

The other ten of each content sample add no blocks or items (client looks, structures and land). Block states and item definitions name a mod's blocks and items at least as fully as its language file in four of five mods (an item that is a block takes the block's language key, so items' language keys undercount). **Mobs are named only by language keys and pictures** (no file names an entity type: they are registered in code), and in all three mods with mobs the pictures outnumber the language keys (a mob has several pictures). D10's "after one Play" list (B1251) is what gives mobs, and exact numbers, for every mod.

## C11 Identity files of Forge, NeoForge and Quilt mods

| Sample of 20 | 26.3 | 26.4 |
|---|---|---|
| Forge | 17 `META-INF/mods.toml` (with `pack.mcmeta`); 2 multi-loader jars with `fabric.mod.json`, `mods.toml` and `neoforge.mods.toml`; 1 with neither (a loader-neutral jar) | 14 `mods.toml`; 7 multi-loader jars (two also with `quilt.mod.json`, one with `mcmod.info`) |
| NeoForge | 11 `neoforge.mods.toml` with `pack.mcmeta`, 5 without; 3 also `mods.toml`; 1 also `fabric.mod.json` | 9 with `pack.mcmeta`, 8 without, 3 also `mods.toml` |
| Quilt | 19 with `fabric.mod.json` (Quilt runs Fabric mods; 2 of them also with Forge's or NeoForge's files); 1 `quilt.mod.json` | 20 with `fabric.mod.json` (2 also with Forge's or NeoForge's files) |

`identifyPack` names a multi-loader jar a Fabric mod (it checks `fabric.mod.json` first), which is right for Play. The Quilt category on Modrinth is nearly all Fabric mods. Three data packs of the 26.3 data pack sample are Fabric mod jars (Modrinth lists one file for both); the identity is read from the file, never from Modrinth's type.

## C12 Modrinth's API as P5 says

All as P5 says: search works without a key (200); a data pack hit reports `project_type: "mod"` with `datapack` in `all_project_types`; `GET /v2/project/{id}` gives `license` as `{ id, name, url }` and a `source_url` key; the version endpoint with `loaders=["datapack"]` or `["minecraft"]` (resource packs) and `game_versions` finds files on `cdn.modrinth.com` with `hashes.sha1`, `hashes.sha512`, `size`, `primary`; `GET /v2/version_file/{sha1}?algorithm=sha1` answers 200 for a known file and 404 for an unknown one; `x-ratelimit-limit: 300`. **What differs or P5 did not say:** a version file also has `id` and `file_type`; search hits also carry `environment`, `disclosure_types`, `organization`, `featured_gallery` and `color`; `GET /v2/versions?ids=[…]` gives many versions' files and sizes in one call (B1239 can use it for sizes); facets in one inner list are joined by OR (`categories:mobs` or `categories:food`), lists by AND; Modrinth's Quilt and Forge categories hold multi-loader jars.

## C13 The dry round trip

Each placed element was lowered in memory and compared with its file as D7 says (JSON equal once parsed, functions line for line, structure templates read back by MSM's structure reader and compared):

| | 26.3 same / checked | 26.4 same / checked |
|---|---|---|
| Data packs | 34,207 / 34,210 | 32,870 / 32,870 |
| Resource packs | 23,652 / 23,652 | 10,111 / 10,111 |
| Fabric mods | 540 / 540 | 528 / 528 |
| Content mods | 15,091 / 15,091 | 34,657 / 34,657 |
| of them structure templates | 16,949 / 16,952 | 14,287 / 14,287 |

The three differences: one data pack's three structure templates that the structure template kind's lowering refused (thrown, not written). Everything else came back equal once parsed, including the files that failed validation (lowering writes the data as it is). What the round trip does not keep, by design (D7's exceptions): key order, white space, comments in the 9 and 300 lenient files, the earlier value of a key written twice (C4).

## C14 26.4 as 26.3

Every count above is given for both. The differences: the 26.4 samples hold more resource packs with OptiFine's folder (6,012 files) and more lenient language files (300 in 4 packs); half the 26.4 data packs declare only 26.3's format (C5); the 26.4 content sample includes a generated decoration mod that fails validation on every model and loot table (C3, cause 7), so its failure rate is 32 % against 1.2 %.

## What the later briefs must do differently

- **B1238 (merged) and B1240:** read **Zip64** archives (one of the ten largest packs, under every D2 limit, is refused today). D2's numbers stand: the largest packs found use 45,844 entries, 500 MB in all and 33 MB in one entry (`limits.ts` keeps the ADR's numbers). Give the reader's copy of a large pack a progress line: inflating runs at about 7 to 28 MB a second, up to a minute for the largest.
- **B1242 (D6's default and the reasons' words):** do not keep a file as is only because of unknown fields: an element whose problems are only `schema.unknown-field` (two thirds to all of the failures) comes in editable with those fields kept and shown as "Settings Minecraft does not read" (or "Settings for another version of Minecraft" when the field is a known older form, cause 4), and Things to fix lists them as warnings. Keep as is by default only for an unknown type (cause 5: "Made for the mod <namespace>'s own <kind>"), a missing discriminator (cause 3: "Written for an older Minecraft") and the rest. Words for the kept reasons, from C2: "Read by OptiFine, not by Minecraft" (also for `mcpatcher/`), "Read by OptiGUI", "Read by Entity Model Features", "Read by Polytone", "Read by the mod that owns <namespace>" for a folder of its own below another namespace, "The mod's icon" for a picture straight below `assets/<ns>/` in a mod, "A file Minecraft does not read" for the rest. Say in the review when Modrinth lists a pack for the open mod's version but its `pack.mcmeta` names an older one (C5).
- **B1243 (kept files):** a mod's files outside `assets/` and `data/` (resources in its code folders, about 12 % of a mod's files) are part of the jar, not kept files of a project; list them with the code (D10). Root files: licence, readme and credits are common (keep them as D4 says).
- **B1246 (writing and the round trip):** the round trip holds on real packs for every JSON kind and every structure template read (99.99 %); add a case for a key written twice and for a structure template the lowering refuses. Structure-heavy packs are slow: reading 5,602 structure templates with MSM's reader took 42 to 59 s, so bring templates in as bytes (as assets would be) and read them on first open, or the 8,000-file budget of 30 s fails on the most downloaded structure pack. Validating every placed element costs about 2 to 3 ms a file (17 to 20 s for 8,064 files): run it after the mod is written, not in the review.
- **B1248 and B1251:** block states and item definitions name a mod's blocks and items; mobs only through language keys and pictures, so mobs on **What this mod does** need B1251's list after a Play (C10).
- **B1250:** Mixin targets are Minecraft's classes by Mojang's names in 5,421 of 5,810: one table of Mojang class names to words serves Fabric, Forge and NeoForge alike; about 1 in 15 names another mod's or a library's class ("Changes how <mod> works"); a target by number is rare enough to show as "a part of Minecraft".
- **B1253:** D13's warning will show for most packs (23 to 27 of 35 per sample); a mod's `fabric.mod.json` licence is often free words, so `licences.ts` needs a "the author's own words" family beside the SPDX ids.
