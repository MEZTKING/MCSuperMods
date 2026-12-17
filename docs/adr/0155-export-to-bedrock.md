# ADR 0155: Export to Bedrock: a project as a Bedrock add-on where the two editions overlap, with a report of what stays Java-only

Drafted by the orchestrator on 2026-12-10, while three plans are open: the Minecraft 26.4 release ([ADR 0149](0149-minecraft-26-4-release.md), `PLAN-minecraft-26-4.md` (deleted at its close B1217, folded into ADR 0149); M0 to M3 merged), Change anything in Minecraft ([ADR 0150](0150-change-anything-in-minecraft.md), `docs/PLAN-change-minecraft.md` (deleted at its close B1233, folded into ADR 0150); C0 and C1 merged) and Bring in a pack or mod ([ADR 0151](0151-bring-in-a-pack-or-mod.md), `docs/PLAN-import-packs-and-mods.md` (deleted at its close B1256, folded into ADR 0151); I0 and part of I1 merged, its reserve B1260 "Bedrock packs as a source" approved). Another orchestrator writes ADRs 0152 to 0154 at the same time. Plan: `docs/PLAN-export-bedrock.md`, briefs B1300 to B1319, reserves B1320 to B1329, ids B1330 to B1339 unassigned; folded into "Close (B1319)" below and deleted at the close.

**Status: Accepted with findings at close B1319 (2026-12-12); its amendment of 2026-12-12 (B1318, the round trip) accepted with findings at close B1348 (2026-12-12), findings F15 and F16.** Each decision as built, the spike's answers and A1 to A14 as they held, the library's counts, timings, budgets, findings F1 to F14, the eleven vetoable defaults and the user's questions are in "Close (B1319)" below; the plan is folded in there and deleted. Earlier: Proposed (2026-12-10), amended the same day after the spike B1300 and the item tables B1301 ("Amended after B1300 and B1301", A1 to A14, below the Consequences); where an amendment and a decision differ, the amendment wins, and each changed decision carries a pointer.

## Context

**The request** (the user, 2026-12-10, "do all" of a list that includes): **Export to Bedrock**: turn an MSM project into a Bedrock add-on (a behaviour pack and a resource pack, `.mcaddon` or `.mcpack`) where the two editions overlap: blocks with Bedrock's block components and geometry, items, recipes, loot tables, textures (`terrain_texture.json`, `item_texture.json`, flipbooks), sounds (`sound_definitions.json`), language files, simple mobs (behaviour and client entity files, geometry from the project's Blockbench models where they exist, spawn rules), functions where the commands exist on Bedrock, structures as `.mcstructure`; and a plain report of what is Java-only and left out, each with a reason.

**What MSM has today** (read at `eee92840`):

- **Projects are Java-first.** `Project.targets` names Java versions only (`mc-26.3`, `mc-26.4`); every kind lowers by `lower(element, target) -> OutputFile[]` to Java files (`packages/plugin-api/src/contributions.ts`). Exporters write vanilla packs, a Fabric content jar, a Java project and a Paper plugin (`@msm/exporters`, the Paper one a separate entry `@msm/exporters/paper-plugin` loaded by `import()` only, ADR 0134).
- **Bedrock is known to MSM only as worlds and structures** (ADR 0146): `@msm/interop` `bedrock/` reads little-endian NBT, LevelDB, `level.dat`, `.mcworld` and writes `.mcstructure` (`bedrock/mcstructure.ts`); each target's `ConversionFacts.bedrock` (plugin API 1.46.0) names the **paired Bedrock version**, 1.26.60, Chunker 1.21.0's newest, on both targets, with the block tables between the target's Java states and Bedrock's, measured on the target's own server and the pinned converter by `tools/measure-bedrock-blocks` (re-measured on the 26.4 release by B1215: the same bytes) and biome numbers (`biomeIds`, `biomesWithoutId`, `fallbackBiome`). `tools/check-deps` already fails a Bedrock version literal outside `packages/targets` (ADR 0146 D4).
- **Models are already Bedrock-shaped.** `msm:geo_model` stores a `minecraft:geometry` document and `msm:animation` an animation document in the format GeckoLib takes from Bedrock (`packages/plugins/models-anim/src/kinds/index.ts`, `GEOMETRY_FORMAT_VERSION`, `ANIMATION_FORMAT_VERSION`); Blockbench import (`@msm/interop` `blockbench/`) writes them.
- **Commands are parsed** by `@msm/schemas/mcfunction` (offline Spyglass over each target's vendored command tree); `CommandFacts.forms` names the forms MSM's own lowerings write (`CommandFormName`, about 140).
- **The pack picture** is `assets/<ns>/pack.png` (`studios/PackSettings.tsx`, `packPicturePath`). `Project.settings` is `Record<string, Json>`, saved as written. No project has a stable id.
- **Exports run in the renderer** (`session/project-session.ts` imports `@msm/exporters/paper-plugin` lazily); the Paper route's card **What your server gets** (`components/ExportPaperDialog.tsx`, `export-paper-model.ts`) is the pattern for a "what goes" card.
- **Budgets** (B1205's close and the three open plans): first paint 5,601,147 bytes against a stop line of 5,767,168; renderer 22,271,869 against 22,858,956 (the open plans' shares: 26.4 +40 KB, ADR 0150 +200 KB, ADR 0151 +250 KB, which leave about 97 KB if all are spent); `app.asar` 34,089,628 against 34,603,008 (shares +150 KB, +80 KB, +120 KB, which leave about 163 KB); AI prompt 110,296 of 110,300 after B1215b. ADR 0152 (Publish to Modrinth, written beside this ADR) takes +1,000 bytes of first paint, +30 KB of renderer and +45 KB of `app.asar`; ADRs 0153 and 0154 were not read. The renderer measured 22,390,537 at the last brief that reported it.

**What was checked outside MSM** (2026-12-10, public pages only; nothing downloaded into the repository):

- **The newest stable Bedrock** is **1.26.70** (marketed as 26.70; Mojang numbers both editions by year since 2026): Mojang's `bedrock-samples` repository's `version.json` lists `1.26.70.3` dated 08-12-2026, `1.26.60.5` dated 27-10-2026 and `1.26.50.4` dated 15-09-2026. minecraft.net's changelog for "Bedrock Edition 26.60" and a later hotfix 26.62 were found; the 26.70 changelog page was not read (left at the close: 1.26.60 stands, A2).
- **Chunker 1.21.0** (pinned by ADR 0146 A1) writes up to Bedrock 1.26.60; B1215 found it still the newest release on 2026-12-10. So MSM's measured block tables are 1.26.60's.
- **`Mojang/bedrock-samples`** holds `behavior_pack/`, `resource_pack/`, `metadata/`, `documentation/` and `version.json`. **Its licence is not MIT**: `LICENSE.md` says that by downloading the files you agree to the Minecraft End User License Agreement. Its files (pictures, sounds, models, JSON, text) are Mojang's and are never committed, bundled, used in a test or fixture, or copied into an export.
- **Microsoft's Creator documentation** (`MicrosoftDocs/minecraft-creator`, published at learn.microsoft.com): licences CC BY 4.0 (documentation) and MIT (code), per the repository page. Its manifest reference (updated 2026-04-21): manifest `format_version` 2 for resource and behaviour packs, version 3 "in preview" since 1.21.110 (versions as semver strings, custom pack settings, `metadata.authors` required); `header` fields `name`, `description`, `uuid`, `version` `[a, b, c]`, `min_engine_version` `[a, b, c]` ("you should always use the highest version currently available"), `pack_scope`; module types `resources`, `data`, `world_template`, `script` (its example also shows `client_data`); `dependencies` by `uuid` and `version`, or `module_name` for script modules; `metadata` with `authors`, `license`, `url`, `generated_with` (tool names of `[a-zA-Z0-9_-]`, 32 characters at most, with semver strings) and `product_type` `"addon"`. Block components named on the reference's landing page include `minecraft:geometry`, `minecraft:material_instances` and `minecraft:flammable`.
- **Identifiers:** Microsoft's guidance for add-ons says not to use `minecraft:` for custom content and to pick a namespace unique to the add-on; Mojang's bug tracker (MCPE-53306) records that a custom block in the `minecraft` namespace is refused; MCPE-137614 lists which file types take a namespaced identifier (entities, items, recipes, spawn rules, particles) and which do not (loot tables, sound events). The exact characters allowed were not found (settled by A8: lower case letters, digits and underscores).
- **JSON schemas for Bedrock files:** `Blockception/Minecraft-bedrock-json-schemas` covers behaviour files (blocks, entities, items, loot tables, recipes, spawn rules, animation controllers, animations and more) and resource files (attachables, blocks, client entities, models, sounds, terrain and item textures, render controllers and more); its page names BSD-3-Clause, while its README mentions Microsoft's CC BY 4.0 and MIT for parts. The licence must be confirmed before anything of it is vendored (BQ17).
- **Bedrock Dedicated Server** stays out of CI (ADR 0146 A11: the download is behind a ticked agreement that does not speak of automated use, with no stable address to pin).

## Decision

### D1. One feature: Export for Bedrock…

**Export for Bedrock…** (File > Export, the toolbar's More > Export, the palette, and Home's mod card under **Your mods**) opens one dialog: the card **What Bedrock gets** (counts by part: blocks, items, recipes, loot tables, pictures, sounds, words, mobs, functions, structures), **Left out** (each element or part with its reason in one sentence), **Save as** (one `.mcaddon` by default; two `.mcpack` files or two folders under More options), and **Export**. Beside the files MSM writes `MSM Bedrock report.txt` (plain words, sorted, the same lines as the dialog). On Windows the dialog offers **Open in Minecraft** once the `.mcaddon` is written (the system opens it with Bedrock, which imports it). Nothing about the project changes but the add-on record of D9.

### D2. Not a new target: an exporter beside the Java targets, facts paired with each Java target

- **Decision.** Bedrock is not a `Target`. A project stays a Java project; **Export for Bedrock** translates the part of it the editions share. Each Java target pairs with one Bedrock version (the one its `ConversionFacts.bedrock` already names) and gives the add-on facts of that Bedrock version through a lazy hook, `Target.loadBedrockAddonFacts?()` (D4). **Amended by [ADR 0160](0160-bedrock-projects.md) D1 (accepted with findings at B1444, 2026-12-17):** a project may be **made for** Bedrock or for both (`settings['msm.edition']`, Java when absent), which changes what the editor offers and says first (marks, field notes, Things to fix, the status bar's count, **Test in Bedrock**), never what the project is: it keeps its Java target and that target's pairing, and Bedrock is still not a `Target`.
- **Why not a Bedrock target.** A `Target` means every kind lowers to that game's files, every Studio, live view, Try it and Play speak of it, and `Project.targets` can name it. Bedrock shares only a part of Java's content model (blocks without Java's block types, entities without MSM's runtime, no data pack worldgen in Java's form, a different command language and no Java scripting); a Bedrock target would have most kinds refuse it, would break the rule that a target's id is `mc-<Java version>` (`packages/targets/CLAUDE.md`) and would need its own Try it, Play and migrations. The user's words are "export", and the report of what is left out is the point; that is an exporter's shape (ADR 0134's Paper route is the precedent: a second consumer of the same project, its facts in the target).
- **Why not a separate `@msm/target-bedrock-<version>` package.** It would put a Bedrock version beside the Java targets as something a project could pick, and would need a second door beside `@msm/targets`. A Java target already pairs with one Bedrock version for Convert a world; the add-on must use the **same** pair, so its block and item tables are the ones measured for that version. A future Java target can pair with a newer Bedrock while an older one keeps its own. The cost is two copies of one shared file, kept byte for byte the same by a test, exactly as `conversion-facts/shared.ts` is (ADR 0146 A9).
- **Version facts stay in `packages/targets`.** Every Bedrock version, `format_version`, `min_engine_version`, identifier rule, component name, language code, command form and name table is in the targets' `bedrock-addon-facts/` (or, for measured tables, `conversion-facts/tables/`). Exporters, plugins and the app take them as arguments.

### D3. The Bedrock version targeted: the paired version, 1.26.60 (26.60), or newer

- The add-on declares `min_engine_version` of the target's paired Bedrock version, **1.26.60** today on both targets (settled by B1300, A2: the array form `[1, 26, 60]` with manifest `format_version` 2). An add-on whose minimum is 1.26.60 loads in 1.26.70 and later, so the user's up-to-date Bedrock takes it.
- **Why not 1.26.70, the newest stable.** The block tables (and D7's item tables) are measured through the pinned converter, whose newest Bedrock is 1.26.60; writing 1.26.70's minimum with 1.26.60's tables would claim names nobody measured. When a Chunker release writes 1.26.70 or later, ADR 0146's pin moves (a facts change) and both features move with it. The spike B1300 counts the identifiers that differ between the `bedrock-samples` tags of 1.26.60 and 1.26.70 (BQ21); if any of MSM's covered names changed, this decision is amended before B1302.
- **Amended (A2):** 1.26.60 stands; on mc-26.4 the 23 blocks and 24 items Bedrock has only from 1.26.70 are left out by name (never stood in for); block and item files declare at least 1.26.0.
- Each file type's `format_version` is a fact of the paired version (BQ1), never typed in code.

### D4. Plugin API: a Bedrock lowering per kind, lazy facts, and references the exporter resolves

Plugin API **1.52.0** (A1: ADR 0156's B1242b takes 1.51.0, the next minor after B1241's 1.50.0; if another plan has taken 1.52.0 when B1302 merges, the next free minor), every member `@experimental`, additive (plugins declaring `^1.0.0` load unchanged):

- **`ElementKind.lowerBedrock?(element, ctx: BedrockLowerContext): MaybePromise<BedrockLowering>`**: the kind's own Bedrock files. Pure and deterministic like `lower`. Built-in plugins implement it as a one-line `import()` of the plugin's `bedrock/` folder, so nothing of it reaches first paint (ADR 0126 D4). A kind without it is left out with **`ElementKind.bedrockLeftOut?`** (one plain sentence why; a default sentence when absent).
- **`BedrockLowering`**: `files` (`BedrockFile`: `pack` `'behaviour' | 'resources'`, `path`, `contents` as JSON, text or bytes, or a `BedrockStructureJob` for a `.mcstructure`); `entries` (`BedrockSharedEntry`: a picture for `terrain_texture.json` or `item_texture.json`, a flipbook, a sound definition, a block's sound group for `blocks.json`, a language line, an entity's sound event); `leftOut` (`BedrockLeftOut`: the element, the part, a reason code from a closed list, and words).
- **References, not tables, in a lowering.** Where a Bedrock file names a vanilla block, item, biome, tag, sound or picture, a lowering writes a **`BedrockRef`** object (`{ "$msm": { "ref": "item" | "block_state" | "biome" | "item_tag" | "picture" | "sound" | "function_lines", "java": … } }`) and the exporter resolves it with the measured tables (`function_lines` through D13's translator). A reference with no answer removes the part that holds it (named in `leftOut` by the exporter, with the reason "Bedrock has no <thing> called <name>"). So the large tables never enter the renderer, and every plugin shares one resolver.
- **`BedrockLowerContext`**: the add-on facts (D5), the target's facts, the element's project-wide Bedrock identifier (D10) and a `pictureOf(javaPath)` that names the project picture's Bedrock short name.
- **`Target.loadBedrockAddonFacts?(): Promise<BedrockAddonFacts>`**, set as a non-enumerable property like `loadConversionFacts` (ADR 0146 A9), and **`BedrockFacts.loadItemTables?(): Promise<BedrockItemTables>`** beside the existing `loadBlockTables`.

### D5. The add-on facts (`bedrock-addon-facts/` in each Java target)

`shared.ts` the same file in both targets (a test compares them and checks that `bedrock.version` equals `ConversionFacts.bedrock.version`), `index.ts` with anything a target needs of its own. Contents, each from the spike's answers (BQ1 to BQ21) with its source and date in `CHANGES.md`:

- `version` (five numbers) and `minEngineVersion`; `manifest` (`format_version`, module types, `generated_with` name `mcsupermods`, `product_type`);
- `formatVersions` per file type (block, item, entity, spawn rules, recipe, client entity, geometry, animation, animation controller, sound definitions, item texture, terrain texture, flipbook, blocks list);
- `identifiers` (allowed characters and lengths of namespace and name, reserved namespaces `minecraft` and `minecon` and any BQ3 finds, the rule for a Java path's `/`);
- `paths` (every folder and file name the exporter writes, which B1260's Bedrock pack reader reads from the same facts);
- `blocks` (component names; the built-in full-block geometry id; render methods; traits for facing, axis and slab half; the meaning of hardness, friction and light; geometry limits; Java sound type to Bedrock block sound group; Java creative tab to Bedrock menu category);
- `items` (component names; creative categories and groups; food, digger, wearable, durability, enchantable slots; tool tiers);
- `entities` (component names; each MSM goal to a Bedrock behaviour with its parameter map, or `null`; the vanilla render controller and materials used by reference; families; spawn rule conditions and the Java biome to Bedrock biome name or tag map);
- `recipes` (each Java recipe type to a Bedrock recipe type and its `tags`; Java item tags with a Bedrock tag of the same members, and those without);
- `loot` (each Java loot function and condition with a Bedrock one and its parameter map);
- `languages` (Bedrock's language codes and each Java locale to one, or none; the key forms for a block, an item, an entity, a spawn egg and the pack's name and description);
- `sounds` (Java sound source to Bedrock category; the file forms Bedrock plays);
- `textures` (folders, the terrain and item texture lists' shapes, the flipbook's fields and Java's `animation` mapped to them, size limits);
- `commands` (D13's table: each Java command form with a Bedrock form, its argument rewrites, or `null` with a reason code);
- `structures` (the folder, the name rule for `/structure load`, the size limit).

**Names, never files.** Identifiers, component names, format versions and the names of Bedrock's own pictures, sounds and geometries are facts and may be written into the targets' facts with their source (as MSM writes Java's registries from mcmeta); no file content of Mojang's (a picture, a sound, a model, a JSON body, a sentence) is ever copied. The sources, in order of preference: MSM's own measurement through the pinned converter (D7), Microsoft's Creator documentation (CC BY 4.0, credited in `CHANGES.md`), and names read from `bedrock-samples` at the paired version's tag in a scratch folder (BQ answers record counts; the facts brief writes only names). This is vetoable default 5.

**Amended (A3):** `@minecraft/vanilla-data` (MIT, npm) at the paired version is the first source of Bedrock's own names after MSM's measurement, with `@minecraft/bedrock-schemas` for field names and enumerations; both are devDependencies of `@msm/tools` only. B1300's formulas, the language mapping and the loot twins are fixed in A3.

### D6. What goes, by part

| Part | MSM source | Bedrock files | Covered at first | Left out (each named in the report) |
|---|---|---|---|---|
| Blocks | `msm:block` with its behaviours | BP `blocks/<ns>/<id>.json` (`minecraft:block`: identifier, menu category, states and traits, components: destructible by mining and by explosion, light emission and dampening, friction, flammable, map colour, loot, geometry, material instances, collision and selection boxes), RP `blocks.json` (sound group), RP `models/blocks/` for non-cube shapes | plain cubes, columns and logs (axis), facing blocks, slabs (half only), and any block whose Java model is made of boxes (D11) | block types that need code on Bedrock (doors, beds, signs, fluids, portals, containers, machines, crops and saplings that grow, redstone parts, weathering): left out, not made plain (vetoable default 4); behaviours with no component (on-tick events, scripts) |
| Items | `msm:item` | BP `items/<ns>/<id>.json` (`minecraft:item`: icon, display name, max stack size, durability, damage, digger, food with use modifiers, wearable, enchantable, fuel, hand equipped, glint, rarity, block placer for block items, menu category) | tools, weapons, food, plain items, block items, armour as wearable (no worn look) | throwables with MSM's runtime events, bags, bundles of the project's, worn armour looks (reserve B1322), item events |
| Recipes | `minecraft:recipe` | BP `recipes/<ns>/<id>.json` | shaped, shapeless, smelting, blasting, smoking, campfire, stonecutting, smithing transform | smithing trim, special recipes, recipes naming an item or tag Bedrock lacks |
| Loot tables | `minecraft:loot_table` | BP `loot_tables/<ns>/<path>.json` | pools, item, empty and table entries, the functions and conditions with a Bedrock twin (D5) | any pool with a function or condition without one (the pool is left out, not changed) |
| Pictures | project textures and their `.mcmeta` | RP `textures/blocks/<ns>/…`, `textures/items/<ns>/…`, `textures/entity/<ns>/…`, `terrain_texture.json`, `item_texture.json`, `flipbook_textures.json` | every picture an exported element uses; Java's frame animation as a flipbook | pictures no exported element uses; Minecraft's own pictures changed by the project (reserve B1321) |
| Sounds | project sound events and `.ogg` files | RP `sounds/<ns>/…`, `sounds/sound_definitions.json`, `sounds.json` for block and entity sound hooks | the project's own sound events, block sound groups, mob sounds | sound events that only name Minecraft's sound files (they play Bedrock's own where the facts name a twin, else are left out) |
| Words | `minecraft:lang` and names | RP `texts/<code>.lang`, `texts/languages.json`; BP `texts/` for the pack's name and description | every language Bedrock has; blocks, items, mobs, spawn eggs | languages Bedrock lacks; formatting beyond `§` codes |
| Mobs | `msm:entity` with `msm:geo_model` and `msm:animation` | BP `entities/<ns>/<id>.json`, `spawn_rules/<ns>/<id>.json`; RP `entity/<ns>/<id>.entity.json`, `models/entity/`, `animations/`, `animation_controllers/` | health, movement, navigation, physics, collision box, attack, loot, families, the goals with a twin, breedable, tameable, rideable where the facts say so, idle and walk animations, spawn egg colours, spawn rules | mobs drawn with Minecraft's own bodies (vetoable default 7; reserve B1329), MSM runtime events and scripts, traders, vehicles, shoulder riding, boss bars, goals without a twin |
| Functions | `minecraft:function` | BP `functions/<ns>/<path>.mcfunction`, `functions/tick.json` | lines whose every command has a Bedrock form (D13) | a function with any line without one is left out whole (vetoable default 3); `load` tags; macros |
| Structures | `minecraft:structure`, `msm:building` | BP `structures/<ns>/<name>.mcstructure` | every block with a measured Bedrock state, block entities ADR 0146 carries | blocks that become air on Bedrock (WL21), entities in a template |
| Pack | the project | both manifests, `pack_icon.png` from the pack picture (else MSM's own icon), `texts/` with the pack's name | always | |

**Amended (A5, A6):** blocks that weather go as plain blocks of each stage with the ageing named (vetoable default 10); a `survives_explosion` condition is dropped and named, the pool kept (vetoable default 11).

Everything else in a project (worldgen, dimensions, biomes, advancements, predicates, item modifiers, tags beyond recipe ingredients, enchantments, trims, banners, paintings, villagers, game rules, statistics, the games kinds, rules, scripts, particles, key binds, the HUD, screens, vehicles, fluids, portals, Paper settings, changes to Minecraft's own files) is left out with one sentence per kind (`bedrockLeftOut`), counted once per element in the report. The reserves (plan section 6) name the next steps for the largest of them.

### D7. Item tables measured like the block tables

`tools/measure-bedrock-blocks` gains an item pass: the target's server places every item of the target's item registry in chests of the every-state world (one stack each, no components), the pinned converter takes the world to Bedrock, MSM's reader reads each chest slot's item name and data value, and the converter takes it back. The result is `ConversionFacts.bedrock.loadItemTables()` (Java item to Bedrock item and back, and the items that do not carry), packed and written like the block tables (`conversion-facts/tables/items.generated.ts`), with a `--check`. Convert a world's report can use it too (a named follow-up for ADR 0146). Biomes use the existing `biomeIds`; their Bedrock names and spawn-rule tags come from D5's facts.

**Amended (A4):** measured by B1301: 1,657 items on 26.3, 97 renamed, 47 with a data value, 2 become air, 4 come back as another item, 94 come back with a component; 26.4 derived, 1,685 items, 4 reach Bedrock as nothing. The tables are read together with the block tables; a Bedrock item is a name and a data value.

### D8. Where the work runs

- **The renderer** gathers each element's `lowerBedrock` (the plugins live there), the project's asset list and the add-on record, and shows the dialog and the live view (D12). Its new code is lazy: the dialog's chunk, the On Bedrock tab's chunk and the plugins' `bedrock/` chunks.
- **Main** runs the **assembler**, `@msm/exporters/bedrock-addon` (a package entry loaded by `import()` only, never re-exported from `src/index.ts`): it loads the add-on facts and the block and item tables through the target's hooks, resolves every `BedrockRef`, applies the identifier rules (D10), builds the shared lists (terrain and item textures, flipbooks, sound definitions, `blocks.json`, `sounds.json`, language files), writes `.mcstructure` files through `@msm/interop`'s writer (passed in as a function, since exporters do not depend on interop), writes the manifests (D9), the pack icons, the report, and the zips (sorted entries, fixed timestamps, as every MSM archive). One channel family `bedrockExport:*` (`plan`, `build`, `previewElement`, `openInMinecraft`), paths checked as ADR 0145 D10's. Main is where the tables are already loaded for Convert a world, and keeping them there keeps the renderer within its room (D17).

### D9. Manifests, UUIDs, versions and pack icons

- **Two packs**, a behaviour pack (module `data`) and a resource pack (module `resources`), the behaviour pack depending on the resource pack by UUID and version, never both ways (A7: every Microsoft example; a two-way dependency is not documented), so turning the behaviour pack on brings the other. Manifest `format_version` and `min_engine_version` from the facts; `metadata.generated_with` `{ "mcsupermods": ["<MSM version>"] }`, `metadata.product_type` `"addon"` (documented, optional; A7), `metadata.authors` from the pack settings' **Credit** when ADR 0151's B1253 has added it, else left out.
- **Stable UUIDs per project:** four random version 4 UUIDs (each pack's header and module) made at the first Bedrock export and kept in `settings['msm.bedrock']` (`{ uuids: { behaviour, behaviourData, resources, resourcesModule }, version: [major, minor, patch] }`, keys sorted). Re-exports reuse them, so Bedrock replaces the old add-on rather than listing two. A copied project keeps them; **New UUIDs** under More options makes new ones (vetoable default 9). The record is written to the project's settings by the export and saved with it; it is not an undo step (an export is not an edit).
- **Versions:** Bedrock takes an imported pack only when its version is higher than the one it has. The record's `patch` goes up by one at each export that writes files; the dialog shows the version, and More options lets the user set it (vetoable default 6).
- **Pack icon:** `pack_icon.png` in each pack, from the project's pack picture (`assets/<ns>/pack.png`) made square on a clear background and scaled to at most 256 pixels a side (A7: no size is documented; the user's check confirms); without one, MSM's own default icon (MSM's art, never Mojang's).
- **Names:** the pack's name is the project's name with " (behaviour)" and " (resources)" in words through `texts/` keys; the description is the pack settings' description.

### D10. Identifiers

- Every exported element keeps its namespace and path: `ruby_mod:ruby_block` stays `ruby_mod:ruby_block`. A Java path with `/` becomes the facts' replacement (BQ3; `_` unless the spike finds `/` allowed); the result is checked against the facts' characters and length. **Amended (A8):** lower case letters, digits and underscores only; `/`, `-` and `.` become `_`, each change named; no length was found.
- A namespace Bedrock reserves (`minecraft`, `minecon`, any the spike finds) is never written: an element in it is a change to Minecraft's own content and is left out (reserve B1321 for pictures).
- Two elements that come to the same Bedrock identifier, or one that matches a vanilla Bedrock identifier, are both left out with the reason; nothing is renamed silently.
- Picture short names in `terrain_texture.json` and `item_texture.json` are `<ns>:<path with / as _>` style names under the facts' rule (BQ14), unique per add-on.
- Language keys follow the facts' key forms (BQ12), built from the Bedrock identifier.

### D11. Blocks: components, states and geometry

- **Values:** Java hardness, blast resistance, light, friction, flammability and map colour become the matching components through the facts' formulas (BQ5); a value outside a component's range is clamped and named.
- **States:** a facing or axis block gets Bedrock states and the trait the facts name (placement direction or placement position) with permutations that turn the geometry; a slab gets its half only (no double slab: a limit). Other Java block properties are left out by name.
- **Geometry:** a cube with one picture, a column or log, a top-bottom-side block and a facing block use the built-in full-block geometry with per-face material instances. Any other Java block model made of boxes becomes a Bedrock geometry file: each element a cube in pixels with per-face UVs from the model's faces, an element's rotation as a bone's pivot and rotation (Java's 22.5 degree steps fit), parent models flattened; a model outside the facts' limits (BQ6) is left out by name. The project's own Blockbench block models (when ADR 0151 or a later batch brings them in as geometry) are used as they are.
- **Amended (A9):** the geometry limit is 30 by 30 by 30 pixels with one pixel inside the base block on each axis; geometry and material instances always together; facing by `minecraft:placement_direction`, a slab's half by `minecraft:placement_position` (`vertical_half`), a log's axis by its `block_face`.
- **Loot:** a block's drop table goes to the loot table part (D6) and the block's `minecraft:loot` names it.

### D12. The live view (ADR 0119 D1): every exported part seen before export

- **On Bedrock**, a preview tab in the Studio of every kind with a `lowerBedrock` (lazy chunk), following an edit within 300 ms through `bedrockExport:previewElement` (the element's lowering resolved by main): a status line (**Goes to Bedrock**, **Goes with changes**: the list, or **Left out**: the reason); then by kind: a block drawn from its Bedrock geometry and material instances in the existing model renderer (`geo_model`'s view, which already draws Bedrock geometry), an item's icon and its components in words, a mob's geometry with its idle and walk animations in the existing animated model view, a recipe in the existing recipe grid with Bedrock's names under each slot, a loot table's pools in words (Roll it stays on the Java table and says so when every function translated), a function's lines side by side (Java, Bedrock, each marked goes, changed or left out with the reason), a structure in the existing building view with the blocks that change named and counted, a picture with its flipbook playing at Bedrock's rate in the existing animated picture view (ADR 0147), words in each Bedrock language, a sound with **Play**.
- **The whole add-on** is seen in the dialog's **What Bedrock gets** card (counts, the left-out list, the version, the UUIDs under More options), computed by the same `plan` main runs for the export, so what the card says is what the files hold.
- What cannot be shown: how Bedrock lights and shades a block, Bedrock's own pictures and sounds that a reference names (MSM has none of them), and a mob's behaviour (Try it runs MSM's runtime model, not Bedrock's). The guide's limits say so.

### D13. Functions: a translation table, whole functions only

- A function file is parsed line by line with `@msm/schemas/mcfunction` on the project's target. A line is carried only when its command path (the literals and argument kinds) matches a row of the facts' `commands` table and every argument passes that row's rewrites: ids through `BedrockRef` (blocks with states through the block table, items through the item table), selectors whose arguments Bedrock has, coordinates as written, plain or translated chat text to `rawtext`, effects with seconds, and the like (BQ15).
- **A function with any line that does not carry is left out whole** with the first three such lines and their reasons in the report (vetoable default 3): a function with a line missing can do something different from what its maker meant.
- `#minecraft:tick` functions are listed in BP `functions/tick.json`; `#minecraft:load` has no Bedrock twin and is left out with that reason (BQ15 confirms). Macro lines (`$`) are left out.
- **Amended (A10):** no load list on Bedrock (confirmed); 47 of 94 Java roots and 94 of 154 MSM forms have a Bedrock root of the same name, a necessary condition only; the folder name (`functions`, one page `function`) is B1309's to settle.
- The translator lives in the assembler (main) with the command table: the datapack plugin's `lowerBedrock` for a function hands the lines over as a `BedrockRef` of kind `function_lines`.

### D14. Checking it without Bedrock

- **Structural checks** (`tools/check-bedrock-addon`, also run by the exporter's tests): both manifests well formed with distinct UUIDs and matching dependencies; every file in its folder; every identifier within the rules; every picture, geometry, animation, loot table, sound and language key a file names exists in the add-on or is a name in the facts; no `$msm` reference left; zips deterministic; nothing in the add-on that is not the project's or MSM's own (a list of every file's origin).
- **Schemas:** each JSON file validated against JSON schemas for its file type (**amended (A11)**; first drafted as Blockception's schemas vendored in each target's `vendor/bedrock-schemas/`): from `@minecraft/bedrock-schemas` (MIT, Microsoft) at the paired version, a devDependency of `@msm/tools` used only by `tools/check-bedrock-addon` and its tests, never bundled into the app; MSM's own schemas, from Microsoft's documentation (CC BY 4.0, credited), only for shaped, shapeless and furnace recipes, `sounds.json` and `.lang` files, in each target's `bedrock-schemas/`.
- **A sample project** of MSM's own, `fixtures/sample-bedrock-addon` (blocks of each covered kind, items, recipes, loot, an animated picture, a sound, two languages, a geo-model mob with spawn rules, functions that carry and one that does not, a structure), exported on both targets with goldens; CI runs the check tool on it and on every library example, and pins the count of examples that export with nothing left out as a floor (a drop fails).
- **Formats are compared, not copied:** the spike B1300 reads `bedrock-samples` at the paired version's tag in a scratch folder and records counts (files by type and `format_version`, identifiers by character class, components used); nothing of it is committed. **Amended (A13):** B1300 could not read it; the counts and names it would give are B1330's.
- **The user's check on Windows** (`docs/guide/export-for-bedrock-check.md`): the sample's `.mcaddon` opened from the dialog, both packs imported, a world made with both packs on, each block placed and broken (drops), each item in the creative menu with its icon, a recipe crafted, the mob spawned by its egg and by its spawn rule, its walk animation, a function run with `/function`, the structure loaded with `/structure load`, the words in a second language, the flipbook animating, the sound heard; then exporting again with a change and seeing Bedrock take the new version.
- **A person's Bedrock server check** is reserve B1320 (a script a person runs against a Bedrock Dedicated Server they downloaded themselves, on the user's word only).

### D15. The door, search and the AI helper

- **Doors:** File > Export > **Export for Bedrock…**; the toolbar's More > Export; the palette ("Export for Bedrock"); Home's mod card under **Your mods** (**Export for Bedrock…** in its menu). No Home tile.
- **Search** (ADR 0124 D15): the command, the dialog, the guide pages and the On Bedrock tab, with the words "bedrock", "bedrock edition", "add-on", "addon", "mcaddon", "mcpack", "behaviour pack", "behavior pack", "resource pack for bedrock", "pocket edition", "phone", "tablet", "xbox", "playstation", "switch", "windows 10 edition", "export to bedrock", "make it work on bedrock", "will my mod work on bedrock"; golden queries for at least ten of them.
- **The AI helper:** words for the door and the limits, fitted within 110,300 characters by rewording; a read-only tool `bedrock_check` (the plan's counts, the left-out list and the reasons for the open project, or for one element); the helper never exports by itself (vetoable default 8).

### D16. The coordination with Bring in a pack or mod's reserve B1260

B1260 reads Bedrock packs in (pictures and sounds shown, copied into a Java resource pack where the paths map); this batch writes them out. One set of names serves both: the folder and file names, the texture list shapes and the language key forms are in D5's `paths`, `textures` and `languages` facts, and B1260 reads them through `Target.loadBedrockAddonFacts` once B1302 has merged (if B1260 starts first, its constants move into the facts at B1302, which names the move in its report). When both have merged, brief B1318 reads the sample's exported add-on back with B1260's reader and checks that every picture and sound is found at the path the export wrote (a round trip of MSM's own files only).

### D17. Budgets

- **First paint:** at most **+2,200 bytes** for the batch (the menu, toolbar and palette entries and Home's card action 900; the On Bedrock tab's registration 200; each plugin's one-line `lowerBedrock` hook about 150, six plugins 900; 200 spare). Stop line 5,767,168.
- **Renderer (lazy only):** at most **+95 KB**: the dialog and report view 35 KB, the On Bedrock tab 20 KB, the plugins' `bedrock/` chunks 40 KB together (block model to geometry 12 KB of that). The command translator, the tables and the assembler are in main. Stop line 22,858,956. With the three open plans' shares spent in full, the room left is about 97 KB; each app brief measures the real total from an empty `app/out` and stops if its share no longer fits (the user's call then: raise the stop line, or the close moves the On Bedrock tab's chunk behind a click).
- **`app.asar`:** at most **+150 KB**: the renderer's 95 KB, the assembler and translator 35 KB, the add-on facts and the item tables 15 KB packed, the main channels 5 KB. **Amended (A12):** at most **+185 KB**, the add-on facts and the item tables about 50 KB (the item tables 11,148 bytes as B1301 wrote them). Stop line 34,603,008 (room about 163 KB if the other plans spend in full). The vendored schemas are never bundled.
- **The AI prompt:** within 110,300 characters by rewording; a raise is the close's to record in ADR 0125 D7.
- **e2e:** one spec file, `export-bedrock-path` (91 spec files after the three earlier plans', one more for each spec ADRs 0152 to 0154 add).
- **Time:** the plan and the build of the sample within 3 s on CI; a 300-element project within 10 s; the On Bedrock tab within 300 ms of an edit.

### D18. What does not change

Projects, targets, every Java export, Play, Try it and Convert a world are unchanged. No Bedrock file is ever read from the user's Bedrock install. No Mojang file is ever copied into an add-on: an add-on holds the project's own pictures, sounds, models and words and MSM's own icon, and only **names** Bedrock's built-in content.

## The spike's questions (BQ1 to BQ21; B1300)

- **BQ1** Each file type's `format_version` at the paired version (block, item, entity, spawn rules, recipe, client entity, geometry, animation, animation controller, sound definitions, blocks list, item and terrain texture lists, flipbooks), from Microsoft's documentation and counted over `bedrock-samples` at the 1.26.60 tag.
- **BQ2** Manifest version 2 or 3 at 1.26.60; `min_engine_version`'s form; `product_type`; whether a behaviour pack must depend on its resource pack, or both ways.
- **BQ3** The characters and lengths allowed in a namespace and a name, per file type; whether `/` may appear; reserved namespaces.
- **BQ4** `.mcaddon` and `.mcpack` layouts Bedrock imports on Windows (pack folders at the root of the zip, or `.mcpack` files inside it); `pack_icon.png`'s size.
- **BQ5** The block components at 1.26.60, their ranges and the formulas from Java's hardness, blast resistance, friction, light and flammability; traits and permutations for facing, axis and slab half; menu categories.
- **BQ6** Custom block geometry limits (size, bones, per-face UV, rotation steps); how many of the library's block models fit.
- **BQ7** Item components (icon, food and use modifiers, digger, wearable, enchantable, durability, damage, fuel, glint, rarity, block placer), creative categories and groups.
- **BQ8** Entity components and, for each of MSM's goals, the Bedrock behaviour with its parameters; breedable, tameable, rideable; the vanilla render controller and materials an add-on may name; whether MSM's stored geometry and animation documents load as they are.
- **BQ9** Spawn rules: biome filters by name or tag, the conditions, and how MSM's spawn data fits.
- **BQ10** Recipe types, `tags`, ingredient tags, `unlock` and `priority`.
- **BQ11** Loot functions and conditions with a Java twin.
- **BQ12** Bedrock's language codes and key forms.
- **BQ13** `sound_definitions.json` and `sounds.json` shapes, categories, the `.ogg` forms Bedrock plays.
- **BQ14** Texture folders, the two texture lists' shapes, short-name rules, the flipbook's fields and how Java's `animation` maps to them, size limits.
- **BQ15** For each Java command root and each of MSM's command forms: a Bedrock form, its syntax differences, or none (Microsoft's command reference); `tick.json` and the absence of a load list.
- **BQ16** `.mcstructure` in a behaviour pack: folder, name rule for `/structure load`, size limit; whether the existing writer's files load.
- **BQ17** Which JSON schemas MSM may vendor (licence) and how many of the file types MSM writes they cover at 1.26.60.
- **BQ18** The library: a throwaway classifier over the 318 examples and 99 starters: how many would export whole, partly, or not at all, and the ten most common reasons, counted.
- **BQ19** The renderer's and `app.asar`'s room at the time; the packed size of the add-on facts and the item tables.
- **BQ20** Names of Bedrock's own content the covered parts need (block sound groups, mob geometry names, render controllers, Bedrock picture names for Minecraft's pictures a project block uses): how many of the library's uses each table would answer, and whether documentation gives them.
- **BQ21** Identifiers MSM's covered parts would name that differ between the 1.26.60 and 1.26.70 tags of `bedrock-samples` (counts).

## Limits (said in the guide and the dialog; EL1 to EL14, as proposed)

- **EL1** Bedrock gets no MSM runtime: rules, scripts, MSM's events on blocks, items and mobs, key binds, the HUD, screens and vehicles are left out (a Script API route is reserve B1323).
- **EL2** Block types that need code on Bedrock are left out, not made plain (vetoable default 4; reserve B1324).
- **EL3** Slabs have no double form; stairs, walls, fences and panes are block types and are left out at first.
- **EL4** Worn armour looks are left out; armour is wearable with its protection (reserve B1322).
- **EL5** Mobs drawn with Minecraft's own bodies are left out until a name table is checked (reserve B1329).
- **EL6** A mob's goals without a Bedrock twin are left out by name; Bedrock's own behaviour decides details (it will not move exactly as in Java).
- **EL7** A function with any line Bedrock lacks is left out whole; load functions have no twin.
- **EL8** World generation, dimensions, biomes, advancements, predicates, item modifiers, enchantments, trims, banners, paintings, villagers and trades, game rules, statistics and the games kinds are Java-only here (reserves B1326 to B1328 for some).
- **EL9** Particles are left out (Bedrock's particles are a different system; reserve B1325).
- **EL10** Changes to Minecraft's own files are left out (reserve B1321 for pictures).
- **EL11** What Bedrock draws and plays for a name MSM only references (its own pictures, sounds and bodies) cannot be shown in MSM.
- **EL12** The add-on is checked by MSM's tools and the user's game; no Bedrock runs in CI.
- **EL13** The add-on targets the paired Bedrock version (1.26.60 or newer) only; older Bedrock versions are not offered.
- **EL14** Structure files carry what ADR 0146's tables carry: a block with no Bedrock state becomes its nearest or air, and is named (ADR 0146 WL21).
- **EL15** (A5) A block that weathers goes as a plain block of each stage; ageing, waxing and scraping do not happen on Bedrock (vetoable default 10).
- **EL16** (A13) Names MSM has not yet checked are left out by name until B1330: Minecraft's own pictures drawn by a project block or item, block sound groups other than those the facts confirm (the block goes with Bedrock's default group), Java biome tags in spawn rules.
- **EL17** (A2) On mc-26.4, the 23 blocks and 24 items Bedrock has only from 26.70 are left out by name while the add-on is for 26.60.
- **EL18** (A6) Loot pools that use Fortune (`apply_bonus`), `table_bonus`, `block_state_property` or `entity_properties` are left out pool by pool: Bedrock documents no twin.

## Consequences

- One project reaches Bedrock players without a second project, with every left-out part named; the report doubles as the coverage audit of the export.
- The plugin API grows by one optional hook per kind and lazy facts; third-party plugins can give their kinds a Bedrock form.
- The pair "Java target and Bedrock version" becomes the one place a Bedrock version lives; moving the converter's pin moves both features.
- `tools/measure-bedrock-blocks` measures items too; Convert a world can name item losses from the same table.
- Every new Bedrock version means re-reading the facts (the spike's method, written into `VERIFY.md` by `tools/new-target`'s checklist at B1302).
- The renderer and `app.asar` rooms are nearly spent after the four plans; the next batch after them starts with a size brief or a raised stop line.

## Amended after B1300 and B1301 (2026-12-10)

The spike B1300 (`24852f57`; [`docs/reference/spikes/b1300/`](../reference/spikes/b1300/README.md), `counts.json` beside it) answered BQ1 to BQ21 from Microsoft's Creator documentation (each page's date in its README), the npm packages `@minecraft/vanilla-data` and `@minecraft/bedrock-schemas` at 1.26.60 and 1.26.70 (both MIT; read in scratch folders, counted, never copied) and MSM's own library, targets and build. It could not read `Mojang/bedrock-samples` or Blockception's schemas: the session's rules allowed no GitHub repository but MSM's own (A13). B1301 (`0cc7f3e4`) measured the item tables (D7). This section is the plan's gate X1 ("B1300 folded into ADR 0155 and this plan; B1301 merged"). Where it and a decision above differ, this section wins.

### A1. Plugin API 1.52.0

ADR 0156's B1242b takes **1.51.0** (wave I1b of ADR 0151's plan, running at the fold). B1302 starts after B1242b has merged and takes **1.52.0**; if another minor lands first, the next free one, recorded in both plans. Nothing else in D4 changes.

### A2. D3, the version: 1.26.60 stands, with the names only 1.26.70 has left out on mc-26.4

- **mc-26.3:** none of the Java names the covered parts can name (items, blocks, entities, biomes, effects, enchantments) changes between 1.26.60 and 1.26.70 (`@minecraft/vanilla-data`: 1.26.70 adds 28 blocks and 24 items and removes `minecraft:disc_press`, none a Java name of 26.3).
- **mc-26.4:** 23 blocks and 24 items exist by the same name only in 1.26.70 (the brittle ice, calcite, packed ice brick, polished calcite and snow brick sets, `chiseled_packed_ice`, `chiseled_soulshale`, and the item `music_disc_flurry`; `counts.json` `names.mc26_4BlocksOnlyIn1_26_70` and `names.mc26_4ItemsOnlyIn1_26_70`); `ice_crystal` and `icicle` are in neither. Convert a world stands in for them (ADR 0146 A4; B1301's derived 26.4 item rows hand 24 of 28 new items their stand-in block's item). **The add-on never does:** mc-26.4's add-on facts list them (`notInPairedVersion`, blocks and items, sorted, with the version that has them), the resolver reads that list before the measured tables, and a reference to one is left out with "Bedrock 26.60 has no block (or item) called <name>". Moving the pair to 1.26.70 (ADR 0146's pin) empties the list with no other change.
- **Format versions:** the manifest's `format_version` is **2** (3 is a preview since 1.21.110); `min_engine_version` `[1, 26, 60]`. Block and item files declare **at least 1.26.0** (`minecraft:geometry.full_block` turns its down face as Java does only from 1.26.0; Microsoft documents a `v1.26.0` item schema); the facts give the version: the paired one or the highest the facts brief confirms in the pages or the schemas package. The other file types take the newest version Microsoft's examples show (entity 1.12.0, client entity 1.10.0, spawn rules 1.8.0, geometry 1.12.0 and 1.16.0, animation and render controller 1.8.0, animation controller 1.10.0, recipe 1.20, `blocks.json` 1.19.30, sound definitions 1.14.0 per the schema's default; texture lists have none), each checked against the schemas package by B1314 (settled: `tools/check-bedrock-addon`). MSM's stored geometry (1.12.0) and animations (1.8.0) are in formats Microsoft's examples use, and go as they are.

### A3. D5, the add-on facts: sources and the contents B1300 fixed

**Sources, in order:** (1) MSM's own measurement (the block and item tables); (2) **`@minecraft/vanilla-data`** at the paired version (MIT, Mojang and Microsoft contributors, npm, versioned by Bedrock release): Bedrock's own identifiers of blocks, items, entities, biomes, effects and enchantments, the first source for Bedrock names, ahead of `bedrock-samples`; (3) **`@minecraft/bedrock-schemas`** at the paired version (MIT, Microsoft): field names and the enumerations its schemas hold (sound categories and `blocks.json` sound groups where it lists them); (4) Microsoft's Creator documentation (CC BY 4.0, credited in `CHANGES.md`); (5) names from `bedrock-samples` (B1330, A13). Both npm packages are **devDependencies of `@msm/tools` only**, pinned to the exact paired version in the workspace catalog (the lockfile's integrity hash is the pin). A small tool, `tools/bedrock-names` (B1302), checks that every Bedrock name in the facts is in the package at that version and that the package's version equals each target's `ConversionFacts.bedrock.version`; nothing of either package reaches the app, a package's runtime code, a fixture or an add-on (names only, as D5 says; vetoable default 5 amended).

**Contents fixed by B1300** (the rest of D5's list as written):

- **Blocks (BQ5):** hardness to `minecraft:destructible_by_mining` `seconds_to_destroy` unchanged; blast resistance to `minecraft:destructible_by_explosion` `explosion_resistance` unchanged; friction is **1 minus Java's slipperiness** (Bedrock's range 0 to 0.9, default 0.4; outside it clamped and named); `light_emission` and `light_dampening` unchanged (0 to 15); Java's fire odds to `catch_chance_modifier` and `destroy_chance_modifier` unchanged, `lava_flammable` from 1.26.30; menu categories `construction`, `nature`, `equipment`, `items`, `none`, a group a language key; 39 documented components.
- **Items (BQ7):** 45 documented components; the same five menu categories; tool tiers are the item tags `minecraft:wooden_tier` to `minecraft:netherite_tier`.
- **Entities (BQ8):** MSM's goals to Bedrock behaviours: `wander` to `behavior.random_stroll`, `look_around` to `behavior.random_look_around`, `look_at_player`, `melee_attack`, `panic`, `ranged_attack`, `leap_at_target`, `tempt`, `play_dead` and `barter` to the behaviour of the same name, `flee` to `behavior.avoid_mob_type`, `collect_items` to `behavior.pickup_items`; `roost` has none; `minecraft:breedable`, `tameable`, `rideable`; render controller `controller.render.default`, materials `entity`, `entity_alphatest`, `entity_alphablend`.
- **Spawn rules (BQ9):** format 1.8.0; population `animal`, `water_animal`, `monster`; `minecraft:biome_filter` by `has_biome_tag`, `brightness_filter`, `spawns_on_surface`, `weight`, `herd`, `density_limit`, `height_filter`, `difficulty_filter`. 41 of 67 (26.3) and 42 of 68 (26.4) Java biomes have a Bedrock biome of the same name; Bedrock's biome tags are B1330's.
- **Recipes (BQ10):** seven definitions (`recipe_shaped`, `recipe_shapeless`, `recipe_furnace`, `recipe_brewing_container`, `recipe_brewing_mix`, `recipe_smithing_transform`, `recipe_smithing_trim`); station tags `crafting_table`, `stonecutter` (a shapeless recipe), `furnace`, `blast_furnace`, `smoker`, `campfire`, `soul_campfire`, `smithing_table`; `priority`; `unlock` by `context` or `item`; 51 vanilla ingredient tags (the list "as of 1.19.50") plus a project item's own `minecraft:tags`; recipes ignore an item's `data` from format 1.20.0 (A4).
- **Loot (BQ11):** twins: functions `set_count`, `set_damage`, `set_name`, `set_lore`, `enchant_randomly`, `enchant_with_levels`, `explosion_decay`, `furnace_smelt`, `set_potion`, and Java's `enchanted_count_increase` to `looting_enchant`; conditions `random_chance`, `random_chance_with_looting`, `killed_by_player`, `killed_by_entity`, `match_tool`. **No twin:** `survives_explosion` (A6), `apply_bonus` (Fortune), `table_bonus`, `block_state_property`, `entity_properties`.
- **Languages (BQ12):** 29 codes (`en_US` to `uk_UA`), `texts/languages.json` a plain array; 28 Java locales map by the same code and Norwegian by hand (`no_no` to `nb_NO`); the others (115 of 144 on 26.3, 117 of 146 on 26.4) are left out by name. Key forms `tile.<id>.name`, `entity.<id>.name`, `item.spawn_egg.entity.<id>.name`; an item's form and the pack's name and description keys were not found (B1302 settles them from the item pages and the schemas package, else leaves them to the user's check, which covers them).
- **Sounds (BQ13):** `sound_definitions.json` (`category`, `min_distance`, `max_distance`, `sounds` with `name`, `volume`, `pitch`, `load_on_low_memory`, `stream`); `sounds.json` sections `block_sounds`, `entity_sounds`, `individual_event_sounds`, `interactive_sounds`, `individual_named_sounds`; files `.ogg`, `.wav`, `.fsb`; 32 sounds at once. The categories from the schemas package's enumeration if it has one, else B1330.
- **Pictures (BQ14):** `textures/blocks/`, `textures/items/`, `textures/entity/`; the texture lists' fields `resource_pack_name`, `texture_name` (`atlas.terrain`, `atlas.items`), `padding`, `num_mip_levels`, `texture_data`; a flipbook's `flipbook_texture`, `atlas_tile`, `ticks_per_frame` (Java's `frametime`); Java's frame order and `interpolate` have no field in the schema (B1304 verifies `frames` and `blend_frames`; until then such an animation goes with changes, named).
- **Structures (BQ16):** the behaviour pack's `structures/`, loaded by `<namespace>:<name>` with `/structure load`, at most 64 by 384 by 64 blocks.
- **Commands (BQ15):** A10.

### A4. D7, the item tables as measured (B1301)

- **mc-26.3, measured:** 1,657 Java items (every item of the registry but the empty slot) become 1,651 Bedrock items; **97** under another name (`cobweb` to `web`, `bricks` to `brick_block` and the like); **47** with a data value other than 0 (15 banners and 15 beds by colour, 16 explorer maps as `filled_map`, `tipped_arrow` as `arrow` 1); **2** become air (`test_block`, `test_instance_block`); **4** come back as another item (`debug_stick`, `furnace_minecart`, `knowledge_book`, `spectral_arrow`); **94** come back with a component the game gives back (88 spawn eggs' `entity_data`, three potions, the goat horn, the ominous bottle, the stew); no stack size changed; no Bedrock item has two answers.
- **mc-26.4, derived** (`derive.ts`): 1,685 items; 24 of its 28 new items take their stand-in block's item (Convert a world's rule, not the add-on's: A2); **4** reach Bedrock as nothing (`brittle_ice`, `frostbite_spawn_egg`, `ice_ball`, `music_disc_flurry`).
- **Form:** `tables/items.generated.ts` and `items-unpack.ts` (the same bytes in both targets) name the items through the block tables, so they are read **with** the block pack: `unpackItemTables(items, blocks)` gives `toBedrock`, `toJava` (keyed `name` or `name:data`), `back` and `notCarried`. The modules are 5,330 and 5,818 bytes (payloads 4,919 and 5,247; within D17's amended share, A12).
- **A Bedrock item is a name and a data value.** Wherever the add-on names a vanilla item (recipes, loot entries, a block item's placer, repair items, food's leftovers, commands' `give` and `clear`), it writes both, keyed by `bedrockItemKey`; where a field takes only a name, an item with a data value other than 0 is left out of that field by name. Recipes ignore `data` from format 1.20.0 (BQ10): a recipe whose ingredient or result has a data value other than 0 is left out unless B1307 confirms a form that carries it (settled by B1307: shaped and shapeless recipes take a name only, a furnace's input `name:data`). The add-on goes one way (`toBedrock`); the items that come back as another item still go. `notCarried`, the two test blocks and A2's list are left out by name. Convert a world's report naming item losses from these tables stays a named follow-up of ADR 0146.

### A5. D6, blocks that weather (vetoable default 10)

D6 leaves out every block that weathers: 64 library blocks, the classifier's second most common reason. **Proposed default:** each stage goes as a plain block (its look, drops, values and states as any block), the ageing, waxing and scraping left out and named under **Goes with changes**, as D6 already treats behaviours with no component. If the user vetoes it, D6 as first written holds. This is a behaviour left out, not a block type made plain, so vetoable default 4 is unchanged.

### A6. D6, `survives_explosion` (vetoable default 11)

**Proposed default:** a `survives_explosion` condition is dropped and named (the pool goes with changes; Bedrock's own rule decides what an explosion drops), rather than the whole pool left out. It keeps 1 more of the 9 library tables that lost every pool; the other 8 also use Fortune (`apply_bonus`), which has no documented Bedrock function, and stay left out pool by pool (EL18). With A5 and A6, 25 fewer library elements are left out (955 instead of 980 on 26.3, 956 instead of 981 on 26.4); no entry's verdict changes, since those entries hold other Java-only parts.

### A7. D9, manifests and the add-on's layout

- The **behaviour pack depends on the resource pack**, not both ways (every Microsoft example; a two-way dependency is not documented).
- `metadata.product_type` `"addon"` is documented (optional, "does not change how the pack functions") and is written; `generated_with` names `[a-zA-Z0-9_-]`, 32 characters at most, versions semver strings.
- The **`.mcaddon` layout** and **`pack_icon.png`'s size** are not documented. B1303 writes the two packs as `.mcpack` files inside the `.mcaddon` (the only layout a found guide describes) through a fact (`paths.addonLayout`), so the user's Windows check can move it to pack folders by a facts change; the icon is square, at most 256 pixels a side.

### A8. D10, identifiers

Lower case letters, digits and underscores, a namespace and a name joined by a colon (Microsoft's entity tutorial); no page allows `/`. So `/`, and the `-` and `.` Java paths may hold, become `_`; each change is named under **Goes with changes** (the identifier under More options), and D10's collision rule applies after it. No length limit was found (none is checked; the user's check, F7). `minecraft` is reserved (documented); `minecon` was not found and stays reserved. Picture short names may carry a namespace (`demo:goo` in Microsoft's example), so D10's short-name rule stands.

### A9. D11, blocks: limits and traits

- **Geometry:** at most 30 by 30 by 30 pixels, within 30 pixels of the bottom centre in every direction, at least one pixel inside the base block on each axis; at most 64 material instances; `minecraft:geometry` and `minecraft:material_instances` always together (from 1.21.80). Built-in `minecraft:geometry.full_block` (Java's orientation from 1.26.0, A2) and `minecraft:geometry.cross` (for a Java model whose parent is `cross`); `minecraft:geometry.full_cube` is reserved. Bone and rotation limits were not found: the schema check and the user's check decide.
- **Traits:** facing blocks by `minecraft:placement_direction` (`cardinal_direction` or `facing_direction`, `y_rotation_offset`); a slab's half by `minecraft:placement_position` (`vertical_half`); a log's axis by `placement_position`'s `block_face`. A permutation's condition uses only `query.block_state`; a world warns over 65,536 permutations, so a block writes only the permutations its states need. `minecraft:connection` (1.21.130, behind an experimental toggle) and `minecraft:multi_block` are not used: fences, walls, panes and doors stay left out (EL2, EL3).
- **The library:** 57 block models with a cube parent take the full block; 3 of 3 models made of boxes fit, none rotated. Typed blocks drawn from vanilla model templates are MSM's to write.

### A10. D13, functions

No load list on Bedrock (confirmed); `functions/tick.json` lists function names under `values`, runs each tick and adds up across packs. The folder is `functions` on every page but one, which says `function`: B1309 settles it from the schemas package and the pages, the facts hold it (`paths`), and the user's check runs `/function`. 47 of Java's 94 roots and 94 of MSM's 154 forms have a Bedrock root of the same name; the 13 MSM roots without one are `advancement`, `attribute`, `bossbar`, `data`, `defaultgamemode`, `dialog`, `forceload`, `item`, `random`, `return`, `team`, `trigger`, `worldborder`. A root of the same name is necessary, not enough: `execute` lacks `store`, `on`, `summon`, `if data`, `if predicate`; item and block arguments take no components or NBT; `tellraw` and `titleraw` take `rawtext`; `place` places features and jigsaws, not templates (a `place template` of a structure the add-on exports may become `/structure load` by a row of B1309's, else it is left out). B1300's classifier leaves out 23 of the library's 91 functions (10 for NBT or components, 7 for an `execute` part, 5 for a root, 1 macro), an upper bound.

### A11. D14, schemas from `@minecraft/bedrock-schemas`, never in the app

- **`@minecraft/bedrock-schemas`** (MIT, "Copyright (c) Microsoft Corporation", npm, by Bedrock release) replaces Blockception's, which B1300 could not read and which is not on npm. At 1.26.60: 3,789 files, 745 JSON schemas (draft-07), 43 document types; the subset for the file types MSM writes is 580 schema files, about 2.0 MB. It pins no `format_version`.
- **Not copied into `vendor/`.** `vendor/README.md` keeps a third-party package unchanged by tag, and 3,789 files a version would be repository weight with nothing gained over the lockfile's pin. It is a **devDependency of `@msm/tools`** at the exact paired version (A3; B1302 adds it), used only by `tools/check-bedrock-addon` and its tests; `tools/check-deps` refuses it in the app and in every package's runtime code, so it never reaches `app.asar`. Its `LICENSE` stays in the installed package; the tool's README names it and its licence.
- **MSM's own schemas** only for what the package lacks: shaped, shapeless and furnace recipes (its recipe schema has only `recipe_brewing_mix`, at 1.26.60 and 1.26.70), `sounds.json` (a form, no schema) and `.lang` files (a line rule), written from Microsoft's pages (CC BY 4.0, credited) in each target's `bedrock-schemas/` (outside `src/`, never imported by runtime code, the same bytes in both targets, compared by a test), so a format's version stays in `packages/targets`. `.mcstructure` is binary and is checked with MSM's reader.
- **The library floor at first** (B1300's classifier, D6 as first written): 33 entries (10 starters, 23 examples) with nothing changed and nothing left out, 86 with nothing left out, on both targets. B1314 pins the floor the real exporter measures, which may differ; the report names the difference.

### A12. D17, `app.asar`

The add-on facts and the item tables take **about 50 KB** of `app.asar`, not 15 KB: the item tables are 11,148 bytes as B1301 wrote them (both targets; the facts are bundled per target), and the add-on facts with the command rows are likely 10 to 20 KB a target (B1300's name catalogue with a 95-row command table is 15,625 bytes of compact JSON a target, 4,237 gzipped); B1302 packs them like the tables if they pass 40 KB together. The batch's share becomes **+185 KB** (the renderer's 95, the assembler and translator 35, the facts and tables 50, the channels 5). At B1300's measure (empty `app/out` at the branch point) `app.asar` was 34,317,026 bytes (room 285,982), the renderer 22,437,889 (room 421,067) and first paint 5,631,593 (room 135,575). If the other plans spend their shares in full, `app.asar`'s room is about 163 KB, 22 KB short of this share: every brief still measures first and stops before crossing a stop line (the user's call then: raise the stop line, or the close moves the On Bedrock tab's chunk behind a click). The renderer's and first paint's shares are unchanged.

### A13. What B1300 could not measure

- **`Mojang/bedrock-samples`** at `v1.26.60.5` and `v1.26.70.3`: BQ1's counts by file type and `format_version`; BQ20's Bedrock block sound group names (10 Java sound types on 287 library blocks; the pages name only `stone`) and Bedrock's short names for Minecraft's pictures (13 pictures, 16 uses in the library); Bedrock's biome tags (7 Java biome tags in the library's spawn rules) and whether a biome's own name is a tag; the full list of sound categories. These become **B1330**, a names check (counts and names only, from a shallow clone of both tags in a scratch folder, in a session whose rules allow it; ADR 0155 D5's rules), outside the waves: its names reach the facts by a facts change. Until then each such reference is left out by name (EL16): a block sound type the facts do not confirm leaves the block with Bedrock's default group, named; a project block or item that draws Minecraft's own picture is left out; a spawn rule's biome condition naming a Java biome tag is left out.
- **Blockception's schemas:** dropped (A11).
- **The `.mcaddon` layout, the icon's size, whether the `.mcstructure` writer's files and MSM's geometry and animations load:** the user's Windows check (D14), as before.
- **Not found in the pages:** bone and rotation limits, identifier lengths, an item's language key form, the pack's name and description keys: the user's check (F7).

### A14. Named follow-ups from the fold

- Jukebox songs: Bedrock has the item component `minecraft:record`; D6 leaves them out, a named follow-up (not a reserve).
- Fortune (`apply_bonus`) and `table_bonus` if Microsoft documents a twin.
- Convert a world's report naming item losses from B1301's tables (ADR 0146's named follow-up).

## Vetoable defaults (questions for the user, at the close)

1. The add-on is for Bedrock 26.60 or newer (the version Convert a world uses), moving to 26.70 when the converter does; on Minecraft 26.4, the 23 blocks and 24 items Bedrock has only from 26.70 are left out by name until then (A2). Right?
2. One `.mcaddon` file by default; two `.mcpack` files or two folders under More options. Right?
3. A function with any command Bedrock lacks is left out whole, rather than exported without that line. Right?
4. Block types that need code on Bedrock (doors, beds, signs, crops and the like) are left out, not exported as plain blocks with the same look. Right?
5. Names (never files) from Mojang's and Microsoft's published packages (`@minecraft/vanilla-data`, `@minecraft/bedrock-schemas`, both MIT, used only by MSM's tools), Microsoft's documentation and Mojang's published Bedrock samples may be written into MSM's facts, as MSM does for Java's registries (A3). Right?
6. The add-on's version goes up by one at each export, so Bedrock takes the new one. Right?
7. Mobs drawn with Minecraft's own bodies (no model of your own) are left out until their Bedrock names are checked. Right?
8. The AI helper can check what goes to Bedrock and explain the report, but never exports by itself. Right?
9. A copied project makes the same add-on (the same UUIDs) unless you press **New UUIDs**. Right?
10. Blocks that weather (copper and the like) go to Bedrock as plain blocks of each stage, without the ageing, which is named, rather than being left out (A5). Right?
11. A loot pool whose only Bedrock-less part is "survives the explosion" goes without that condition, which is named, rather than the pool being left out (A6). Right?

## Close (B1319)

Closed by the orchestrator on 2026-12-12 at `2bd2f7ee`, docs only. Waves X0 to X5 ran on 2026-12-10 and 2026-12-11 beside the other open plans; the files shared with them (`ipc.ts`, `ipc-channels.ts`, the preload, `App.tsx`, `main/menu.ts`, `built-in-commands.ts`, `Toolbar.tsx`, `plain-problems.ts`, the specs, the golden queries, the prompt, `CHANGELOG.md`) were held in turn as the plan's section 4 said. Every brief up to B1317 merged; **B1318** (the round trip with ADR 0151's reserve B1260) was not run, because B1260 has not run; the reserves **B1320** to **B1329** and the names check **B1330** were not run. **B1331** was taken from the unassigned ids for four follow-ups of X2 and X3; **B1332** to **B1339** stay unassigned.

### What shipped, by brief

| Brief | Wave | Commit | What |
|---|---|---|---|
| Planning | | `8b161a8f` | This ADR proposed, the plan, ROADMAP section, HANDOFF state line |
| B1300 | X0 | `24852f57` | The spike: BQ1 to BQ21 answered in `docs/reference/spikes/b1300/` from Microsoft's pages, `@minecraft/vanilla-data` and `@minecraft/bedrock-schemas` (MIT) and MSM's library; a classifier over the library |
| B1301 | X0 | `0cc7f3e4` | Items measured: the item pass of `tools/measure-bedrock-blocks`; the item tables of both targets |
| (fold) | | `26a21c71` | B1300 and B1301 folded in as "Amended after B1300 and B1301" (A1 to A14); B1330 assigned |
| B1302 | X1 | `8ce83336`, `59b9b529` | Plugin API 1.52.0 (`src/bedrock.ts`, `ElementKind.lowerBedrock?` and `bedrockLeftOut?`, `Target.loadBedrockAddonFacts?`, `BedrockFacts.loadItemTables?`); both targets' `bedrock-addon-facts/`; `tools/bedrock-names`; the six plugins' hooks; the exporter's skeleton |
| B1303 | X2 | `0527184e` | `@msm/exporters/bedrock-addon`: `plan` and `build`, references, identifiers, lists, manifests, the record, icons, layouts, `MSM Bedrock report.txt`; six `bedrock.*` problem codes |
| B1305 | X2 | `682eb625` | Blocks: block files, states, geometry, what is left out |
| B1306 | X2 | `53dff79a` | Items: item files, icons, tools, food, armour as wearable, what is left out |
| B1308 | X2 | `689cd5ba` | Mobs: behaviour and client entity files, goals by the facts' table, the generated controller, spawn rules, spawn eggs; geometry and animations from the models plugin |
| B1304 | X2 | `694f42e4` | Pictures, words and sounds: the texture lists and flipbooks, mob pictures by path, both packs' language files, `sound_definitions.json` and `sounds.json` |
| B1309 | X2 | `eac7f55e`, `a5d64617` | Functions: the command translator and the command table's 78 form rows, proved against both targets' command trees |
| B1307 | X2 | `0a42aaaf` | Recipes and loot tables |
| B1310 | X2 | `d3c92b46` | Structures: templates and buildings as `.mcstructure` jobs |
| B1314 | X3 | `0d736e6d` | `tools/check-bedrock-addon` (structure, `@minecraft/bedrock-schemas` and MSM's own schemas), `fixtures/sample-bedrock-addon` with goldens on both targets, the library floor in CI, `export-for-bedrock-check.md` |
| B1311 | X3 | `9fa08ba9` | Main: six `bedrockExport:*` channels (`facts`, `plan`, `build`, `previewElement`, `openInMinecraft`, `showInFolder`), `app/src/main/bedrock-export/`, the lazy minified chunks |
| B1331 | | `e12c9117`, `4a414e56` | Follow-ups: sound references by `bedrockSoundEvent`, `/playsound` translated (79 rows), `tick.json` naming only functions that go, the report's singular, the mob lines; load-sensitive Bedrock tests fixed at their cause |
| B1312 | X4 | `d2d99f1d` | The dialog and its doors: **What Bedrock gets**, **Left out** with **Show**, **Save as**, More options (layout, version, **New UUIDs**), the record as one undo step; File > Export, the toolbar, the palette, Home's mod card |
| B1313 | X4 | `5edbb619` | The **On Bedrock** tab beside **In Java** in every Studio's preview for a kind with a Bedrock lowering |
| B1317 | X4 | `8d80e955` | Problems and left-out reasons in plain words (`session/plain-problems-bedrock.ts`) |
| B1316 | X5 | `d4c09493` | The AI helper's read-only `bedrock_check` and its words |
| B1315 | X5 | `7b138189` | e2e `export-bedrock-path`, guide `export-for-bedrock.md` and its pointers, palette words, twenty golden queries, the changelog |
| (fix) | | `ed875800` | The On Bedrock tab's pictures from `data:` addresses (F1), with Publish to Modrinth's B1268 follow-up |
| B1319 | X7 | this commit | This close |

### Each decision as built

- **D1 One feature** as written: **Export for Bedrock…** from File > Export, the toolbar's More > Export, the palette and Home's mod card (the mod opened first); the card **What Bedrock gets** (counts by part, a summary line, the version line), **Left out** (each thing left out whole, then each part left out of a thing that goes with changes, with its sentence and **Show**), **Save as**, More options (one `.mcaddon`, two `.mcpack` files or two folders; the version; **New UUIDs**), **Export…**, then the files written with their sizes, **Show in folder**, **Open in Minecraft** (Windows only, main's call), the problems, the report and **Export again**. The card asks main again 300 ms after an edit or a choice, the latest answer winning.
- **D2 Not a new target** as written: `@msm/exporters/bedrock-addon` is its own package entry loaded by `import()`; the facts live in each Java target's `src/bedrock-addon-facts/` (`shared.ts` and `commands.ts` the same bytes in both); the exporters still do not depend on `@msm/interop`, so the `.mcstructure` writer is passed in by the host and the icon has its own small PNG reader and writer (`icon.ts`).
- **D3 The version** as amended (A2): Bedrock 1.26.60; on mc-26.4 the 23 blocks and 24 items Bedrock has only from 26.70 are left out by name through `notInPairedVersion`, read before the tables, never stood in for. Manifest `format_version` 2, `min_engine_version` `[1, 26, 60]`, block and item files at least 1.26.0.
- **D4 Plugin API** as amended (A1): 1.52.0, every member `@experimental`; the six built-in plugins carry `lowerBedrock` on the kinds of D6 and a `bedrockLeftOut` sentence on the others (one sentence a factory for the generic kinds); Minecraft's model, block definition and item definition files lower to nothing of their own (they go with what uses them). A third-party plugin's kind is sent with no lowering and left out by name (`java-only`); no sandbox proxy was built.
- **D5 The add-on facts** as amended (A3): MSM's measurement first, then `@minecraft/vanilla-data`, then Microsoft's pages; `tools/bedrock-names --check` holds every Bedrock name in both targets' facts to the installed package at `ConversionFacts.bedrock.version`. The facts hook is set on the main and test bundles only; the window gets the facts through `bedrockExport:facts`. Names B1300 could not measure are not written (B1330, F4). Some Bedrock forms were written as constants in the plugins and the exporter instead (F6).
- **D6 What goes, by part** as amended (A5, A6): blocks (full block, cross or a geometry of their own; pillar, horizontal, directional and slab states; the 38 other block types, containers and machines left out), items (plain items, tools, food, drinks, armour as wearable; throwing items, bags, bundles, boats, bows, crossbows, shields, horse and wolf armour left out), mobs with a model of their own (Minecraft's own bodies left out, EL5), recipes (shaped, shapeless, the four cooking kinds, stonecutting, smithing transform), loot tables pool by pool, pictures, words, sounds, functions whole, structures. The library's counts are below.
- **D7 The item tables** as measured (A4): read with the block tables through `unpackItemTables`; `BedrockFacts.loadItemTables` shares one inflated block pack with `loadBlockTables`.
- **D8 Where the work runs** as written: each plugin's lowering in the window (lazy `bedrock/` chunks) and the gathering (`components/bedrock-export/gather.ts`, shared with the On Bedrock tab and the AI helper's check); the assembler, its parts and the translator in main (`app/src/main/bedrock-export/`, loaded on first use as the minified `bedrock-export-*.js`, 76,259 bytes, with `@msm/interop`'s states as `bedrock-states-*.js`, shared with Copy a building's worker). Main reads the named pictures and sounds itself from the open project (with each picture's `.mcmeta`), so no bytes cross; no answer carries a path (a written add-on is named `bedrock-<n>`). Added beside the four channels the plan named: `facts` and `showInFolder`.
- **D9 Manifests, UUIDs, versions and icons** as written, with one change: the record (`settings['msm.bedrock']`, made at 1.0.0, the patch raised each export, the user's own version, **New UUIDs**) is written as one undo step ("Note the Bedrock export") on the orchestrator's word, where D9 said it is not one; it is saved at once only when the mod had nothing else unsaved. On a first export or **New UUIDs** the card's UUIDs go back with the build, so the card and the add-on agree. The icon is the pack picture squared on a clear background and scaled to at most 256 pixels, else MSM's own drawn icon. A folder export replaces only an earlier export of the same add-on, known by its manifest UUID.
- **D10 Identifiers** as amended (A8): `/`, `-` and `.` become `_`, each change named; one Bedrock identifier for two things of one kind, or one file for two things, leaves both out (`identifier-clash`); a thing in a reserved namespace is left out unless it writes nothing under it. Sound events are not namespaced on Bedrock, so `bedrockSoundEvent` writes `ns:a/b` as `ns.a.b` for the sounds part, references and `/playsound` alike (B1304, B1331).
- **D11 Blocks** as amended (A9): Java's model, parents flattened through the project's models, to `minecraft:geometry.full_block`, the built-in cross or a geometry file of its own (a root bone, a bone a turned box, per-face UVs, material instances by texture variable), checked against the 30-pixel limits; states by `placement_position` and `placement_direction` (a facing value the Java facing's opposite), one permutation per distinct look. Hardness, blast resistance, light and fire odds unchanged; friction never written (`msm:block` has no slipperiness). The pairing of Minecraft's model templates with faces is a table in `geometry.ts` (F6).
- **D12 The live view** as written: **In Java** and **On Bedrock** over the Studio's preview for every kind with a `lowerBedrock` (two lazy chunks, the tabs 3.5 KB and the view 23.3 KB), the view asking main's `previewElement` 120 ms after each edit with a stale answer dropped; a status line (**Goes to Bedrock**, **Goes with changes**, **Left out**, **Goes with the things that use it**); one part view a kind (a block in the geo model view, an item's icon and components in words, a mob playing its walk or idle, a recipe grid with Bedrock's names, loot pools in words, a function's lines side by side, a structure over the building view, a language's words, a sound file's events with **Play**, other files as text). A geometry of a block's own is drawn with one picture (F11).
- **D13 Functions** as amended (A10): 79 form rows after B1331 (`playsound` the 79th), each a path of both targets' command trees by test; a line without a row, a macro line or an NBT argument leaves the function out whole, its first three lines named, and so does a function that runs one left out; text to `rawtext` with named colours and section codes; `tick.json` names only functions that go (B1331); no load list; the folder `functions`, a function named `<ns>/<path>`.
- **D14 Checking it without Bedrock** as amended (A11): `tools/check-bedrock-addon` (manifests, UUIDs, the one-way dependency, every reference, formats, sorted zips with fixed times, `.mcstructure` read back by `@msm/interop`, then every JSON file against `@minecraft/bedrock-schemas` with Ajv 8.20.0 and named corrections for the package's own defects, counted by a test, and MSM's own schemas for three recipe types, `sounds.json` and `.lang`); `fixtures/sample-bedrock-addon` exported twice a target against goldens; `--library` against `floor.json` in CI after the app's tests; the user's check page. No Bedrock runs anywhere (EL12).
- **D15 The door, search and the AI helper** as written: the palette's `exportForBedrock` with every word of D15 and a sentence; twenty golden queries; the AI helper's read-only `bedrock_check` (26 tools; what Export for Bedrock would make of the mod or one thing, from main's plan only, nothing written) with `BEDROCK_EXPORT_LABELS`; problems and the 23 left-out reasons in plain words (B1317, whose merge also passes the dialog's `problemWords` from `App.tsx`).
- **D16 The coordination with B1260** not run: B1318's round trip waits for ADR 0151's reserve B1260 (approved, not run); the names stay one set in the facts.
- **D17 Budgets**: below (F2).
- **D18 What does not change** as written: no Java export, Play, Try it or Convert a world changed (Copy a building's worker now loads `@msm/interop`'s states from the shared `bedrock-states-*.js` chunk; B1311's smoke run checked it); no Bedrock file read from the user's install; no Mojang file in an add-on (a test holds that no app or package source imports the schemas package).

### The spike's answers and the amendments as they held

B1300's answers (`docs/reference/spikes/b1300/README.md`) and A1 to A14 held as built, with these differences: the library's floor is far lower than the classifier's (F3); B1309 counted 58 of MSM's 154 command forms carried where B1300's upper bound was 94, and 51 of the library's 91 functions left out where its count of command roots alone gave 23; the flipbook schema at 1.26.60 has only `flipbook_texture`, `atlas_tile` and `ticks_per_frame`, so a frame order of its own, frames with their own times and blending go with changes (B1304); the texture lists write `textures` as a one-path array, the schemas package's form. A13's open checks (`bedrock-samples`' counts and names) are still B1330's; the `.mcaddon` layout, the icon's size and whether the add-on's files load are still the user's Windows check (F7).

### The library on Bedrock

| Part | Count | Goes whole | Goes with changes | Left out | Most named |
|---|---|---|---|---|---|
| Blocks (B1305) | 292 | 0 | 101 | 191 (186 block types that need code; 5 drawn with Minecraft's own models) | sounds 101 (B1330), tool 93, double slab 22, ageing, scraping and waxing 20 each |
| Items (B1306) | 80 | 28 | 35 | 17 (7 throwing, 5 Minecraft's own models, 5 needing code) | the look when worn 9, mining speed 8, toughness 8 |
| Mobs (B1308) | 39 | 3 | 36 | 0 | 131 parts not yet (attack, sit, shoot, swim and fly animations, fighting back, flying or swimming) |
| Models and animation sets | 49 and 39 | all | | 0 | |
| Recipes (B1307) | 269 | 231 | 11 | 27 (8 results with components, 9 vanilla tags not checked, 1 smithing trim, 9 naming a vehicle's or entity's item) | cooking times 8 |
| Loot tables (B1307) | 30 | 23 | 1 (`survives_explosion` dropped) | 6 lose every pool (5 Fortune, 1 `entity_properties`) | |
| Functions (B1309) | 91 | 40 go, translated line for line | | 51 (12 by `minecraft:item`, B1330) | |
| Whole entries (B1314, both targets) | every starter and example | 5 | 73 with nothing left out | | |

The item tables (B1301): on 26.3, 1,657 Java items become 1,651 Bedrock items, 97 under another name, 47 with a data value, 2 become air, 4 come back as another item, 94 come back with a component; 26.4 derived (1,685 items, 4 reach Bedrock as nothing).

### Timings (ADR 0155 D17)

| What | Budget | Measured |
|---|---|---|
| A made-up 300-element project, plan and build | 10 s | 19 ms and 107 ms, the tables' loading not counted (B1303) |
| A 40-element project | | 1 ms and 13 ms (B1303) |
| The On Bedrock tab after an edit | 300 ms | 10 to 46 ms warm from the ask to the answer, so about 170 ms with the 120 ms wait; the first ask on a target 14 to 220 ms (B1313) |
| The sample's plan and build on CI | 3 s | not measured on CI; the e2e path 1.2 to 1.4 min a run (B1315) |

### Budgets (ADR 0155 D17)

Each brief measured from an empty `app/out` on its own base, or by esbuild for a plugin's chunk where it said so (the briefs' own numbers; none measured again at this close).

| Brief | First paint (share) | Renderer (share) | `app.asar` and main |
|---|---|---|---|
| B1302 | **+1,981** (900) | under 1 KB of stubs | +64,498 (the add-on facts 41,020, the item tables 16,517) |
| B1305 with B1306 | 0 | **+30,108** (21 KB), the `blocks-items` `bedrock` chunk | |
| B1308 | 0 | **+15,052** by esbuild (8 KB), entities 12,842 and models 2,210 | |
| B1304 | 0 | **+4,917** by esbuild (4 KB) | the assembler +11,305 with the parts (3 KB) |
| B1307 | 0 | **+11,374** by esbuild (6 KB) | |
| B1309 | 0 | | the translator 17,876 minified (10 KB) |
| B1310 | 0 | **+3,215** by esbuild (1 KB) | the part 2,127 |
| B1311 | 0 | 0 | **+95,409** (`bedrock-export-*.js` 76,259, `bedrock-states-*.js` 6,603, main's `index.js` +16,609; 5 KB) |
| B1312 | **+1,614** (900) | +21,318 (32 KB), the dialog 19,704 | +170 |
| B1313 | **+443** (200) | **+27,328** (20 KB) | |
| B1317 | about +110 (0) | +934 (3 KB) | |
| B1316 | | a lazy chunk (not measured) | AI prompt 110,390 of 110,400 |
| B1315 | +274 (0) | +274 | `app.asar` 35,483,689 |
| **The batch** | **about +4,420** over D17's +2,200 (F2) | **about +115 KB** over +95 KB (F2) | **about +275 KB** with the renderer's chunks, over +185 KB (F2) |

At B1315 (`7b138189`, with every open plan's merged briefs): first paint 5,685,230 bytes (stop line 5,767,168); renderer 23,192,186 (stop line 23,907,532 since ADR 0126's second amendment of 2026-12-11, `2c5d1406`); `app.asar` 35,483,689 (stop line 36,700,160). The AI prompt was 110,390 of 110,400 at B1316; the main session's trim pass brought it to 107,373.

### Findings

- **F1 The On Bedrock tab's pictures were blank in the built app.** The tab drew a block's faces and pictures from `blob:` addresses, which the window's content security policy refuses (`img-src 'self' data:`); happy-dom does not enforce it. Publish to Modrinth's B1268 found the same fault and `ed875800` moved the tab's `parts/shared.tsx` to `data:` addresses, with the guard `no-blob-pictures.test.ts`. 1.5.34 and 1.5.35 carry the blank pictures; the next version carries the fix.
- **F2 Budgets over D17**: first paint about +4,420 against +2,200 (B1302's left-out sentences, B1312's doors and words, B1313's tabs); renderer about +115 KB against +95 KB (every plugin chunk over its share, mostly the left-out sentences, and the On Bedrock view); `app.asar` about +275 KB against +185 KB (B1311's chunk and the facts). All under the stop lines of the day, the renderer's raised to 23 MB by ADR 0126's second amendment.
- **F3 The library's floor is far below the classifier's.** 73 entries with nothing left out and 5 whole on both targets, where B1300's classifier said 86 and 33: every block that goes names its sound type until B1330, and 186 of the library's 292 blocks are block types that need code (EL2, reserve B1324).
- **F4 Names waiting for B1330** (not run): block sound groups (every block goes with Bedrock's default group, named), Minecraft's own pictures drawn by a project block or item, Java biome tags in spawn rules, `minecraft:item` in the entity names (12 library functions left out), Minecraft's own sound names (a function playing one left out), and the vanilla ingredient tags (`planks` and `wool` cost 9 library recipes).
- **F5 B1318 not run**: the round trip with ADR 0151's reserve B1260 waits for B1260.
- **F6 Bedrock forms kept outside the targets.** Against the rule that version-specific facts live only in `packages/targets`: the pairing of Minecraft's model templates with faces (`blocks-items/src/bedrock/geometry.ts`), Bedrock's state values and face keys (`blocks.ts`), the enchanting and wearable slot names and the stack range (`items.ts`), `set_data` and the loot entry types (`datapack/src/bedrock/loot.ts`); the briefs named them for the facts. Also missing from the facts: block tags for `minecraft:digger` (a tool's mining speed is named, not written), the menu groups, vanilla armour numbers, Bedrock's potion names, and mob facts for fighting back, shooting, follow range, swimming and flying navigation, babies and spawning under water.
- **F7 Forms only the user's Bedrock check can settle**: the `.mcaddon` layout (`.mcpack` files inside, by a fact) and the icon's size; the geometry's reversed x axis and up and down faces (as Blockbench writes Bedrock models); damage as Java's attack damage above the hand's (a diamond sword 6); `match_tool`'s `item` at the condition's top level; `/function <ns>/<path>`; `/playsound` with no position (each player on Bedrock, the function's position on Java); `ride` modes, `weather`'s duration and `rawtext` colours.
- **F8 Mobs go as walkers** with idle and walk animations only: flying, swimming, hovering and phasing mobs walk; fighting back and ranged attacks are named as not yet (131 such parts across the library's 39 mobs).
- **F9 Structures**: a block of the project's own is written as air (the writer takes Java states) and block-entity contents are not carried, each named.
- **F10 Project item tags are expanded** into one recipe a choice (up to 16) rather than written as tags, since item files do not declare `minecraft:tags`.
- **F11 One picture for a geometry of a block's own** in the On Bedrock tab (the geo model view takes one picture a model); a full block's six faces are drawn through one strip.
- **F12 The On Bedrock geometry draws only with software WebGL** under `xvfb-run`; the default e2e launch has none and the tab then says WebGL is off.
- **F13 Load-sensitive tests** met by the briefs (the check tool's `beforeAll`, the block measure's "pack again", six Bedrock files' first test, the library's command count) were fixed at their cause (`e12c9117`, `4a414e56`).
- **F14 The AI prompt was full** at B1316 (110,390 of 110,400, paid for by rewording seven places); the main session's trim pass brought it to 107,373.

### Named follow-ups

In ROADMAP "Export to Bedrock": B1330's names (F4); the forms of F6 moved into the facts; F7's forms settled by the user's check; A14's jukebox songs, Fortune and `table_bonus`, and Convert a world's report naming item losses from B1301's tables; F11's picture per face; the reserves below.

### Reserves not run

On the user's word (none given at the close): **B1318** the round trip (after B1260); **B1320** a person's Bedrock Dedicated Server check; **B1321** Minecraft's own pictures changed by a project; **B1322** worn armour looks as attachables; **B1323** rules and scripts through Bedrock's Script API (a spike and an ADR first); **B1324** more block types; **B1325** particles; **B1326** world generation; **B1327** villager trades and the games kinds' loot; **B1328** a world template; **B1329** mobs with Minecraft's own bodies; **B1330** Bedrock's own names from `bedrock-samples` (in a session whose rules allow the clone).

### Vetoable defaults as built

All eleven were built as written, none vetoed: (1) Bedrock 1.26.60, mc-26.4's 26.70-only names left out; (2) one `.mcaddon` by default, two `.mcpack` files or two folders under More options; (3) a function left out whole; (4) block types that need code left out; (5) names, never files, from the MIT packages, Microsoft's pages and (after B1330) Mojang's samples; (6) the version raised by one at each export (B1315's e2e: 1.0.1, then 1.0.2); (7) mobs with Minecraft's own bodies left out; (8) the AI helper checks and explains, never exports; (9) a copied project makes the same add-on until **New UUIDs**; (10) weathering blocks as plain stages, the ageing named; (11) `survives_explosion` dropped and named, the pool kept.

### The user's questions

The plan's eleven questions (the vetoable defaults above) were never put to the user and are asked with the checks (`docs/HANDOFF.md` "Waiting on the user" item 61). Built on their defaults (yes to each).

### From the plan

The plan (`docs/PLAN-export-bedrock.md`, deleted at this close) held the facts E1 to E15, the eleven questions, the rules, the waves and owners and the briefs B1300 to B1319; what lasts is here.

- **E1 to E15 as they ended.** E1 and E2: the exporter is a lazy package entry like the Paper plugin's, and never depends on `@msm/interop` (`tools/check-deps`). E3 and E7: `ConversionFacts.bedrock` gained `loadItemTables`; the record lives in `Project.settings`. E5 and E6: the kinds covered are D6's; MSM's 154 command forms, 58 carried at B1309 and `playsound` after B1331. E8: the export runs in main, not in the renderer as the Paper plugin's does. E9 to E13: Bedrock 1.26.60 held; `bedrock-samples` (the Minecraft EULA) was not read; Microsoft's pages (CC BY 4.0) and the two MIT packages are the sources; Blockception's schemas were dropped. E14 and E15: the budgets above.
- **Rules that worked:** nothing of Mojang's in a test, fixture or add-on; references, never tables, in a plugin, resolved only by the assembler in main; every part not written a `BedrockLeftOut` with a reason from the closed list and a sentence, nothing dropped, renamed or changed silently; no version literal outside `packages/targets`; the same project and target give the same bytes, proven by exporting the sample twice; the command table's rows proved against both command trees.
- **Notes from implementation:** the plan's section 7 recorded the fold (A1 to A14, plugin API 1.52.0 after ADR 0156's 1.51.0) and B1330's assignment. The left-out sentences cost more size than the lowerings (F2), and a reason table shared by the plugins would be smaller; the `blob:` fault (F1) is the window's policy, which only an e2e in the built app meets.

## Amendment (2026-12-12): B1318 planned (accepted with findings at B1348)

B1318 (the round trip of D16) is planned in `docs/PLAN-approved-reserves.md` (deleted at its close B1348, folded into [ADR 0151](0151-bring-in-a-pack-or-mod.md) "Close of the amendment (B1348)") after ADR 0151's reserve B1260, which the same plan carries (ADR 0151 "Amendment (2026-12-12)" R4). Two things change from D16 as written: the round trip is an app test (`app/test/bring-in/bedrock-round-trip.test.ts`), because the reader is in `@msm/interop` and the mapping in the app, and `@msm/exporters` may not depend on either (`tools/check-deps/layers.json`); and it checks the words (each `.lang` line back as the Java line it came from) as well as every picture and sound. A difference is fixed on the side that broke the facts' names, or reported. Names B1330 would bring (Bedrock's own names from `bedrock-samples`) stay out of scope: B1330 is not approved. Proposed; **accepted with findings at that plan's close (B1348)**, below.

### As built (B1318, `8d5db3e4`; close B1348)

`app/test/bring-in/bedrock-round-trip.test.ts` exports `fixtures/sample-bedrock-addon` as a `.mcaddon` on mc-26.3 and mc-26.4 (gathered as `tools/check-bedrock-addon` gathers it), opens and reads it through the bring-in jobs (ADR 0151 R4's reader, B1260) and places it with the window's `bring-in/bedrock/places.ts` with no listing of Minecraft's. On both targets: all 15 pictures come back at the sample's own picture paths with equal pixels and none elsewhere; the animated picture's frame time as its Java sidecar; the sound at its path with equal bytes and its sound event under its own name with its files; every language line (12 in `en_us`, and 12 in `de_de` with English filling in as Bedrock shows it) equal to the Java lowering's line; the pack's name and description. Nothing in the sample's names broke the trip, so no code changed and the facts' names needed no addition. It runs with the app's tests (not a CI job of its own).

**Findings** (continuing F1 to F14 of "Close (B1319)"):

- **F15 Two names cannot make the trip, pinned in the test, not fixed.** A Java id's `/` (written `.` in Java's language keys) becomes `_` in Bedrock's identifiers (A8: Bedrock takes only lower case letters, digits and `_`), so `block.ns.gems.ruby` comes back as `block.ns.gems_ruby`, which the reader cannot tell from a name that always had `_`. A sound event `ns:a/b` is written `ns.a.b` (D10), the name `ns:a.b` also gets, so it comes back as `ns:a.b`, a valid Java event with the same files; keeping `/` in a Bedrock sound event name is not documented (BQ13), so the export is not changed. The guide's limits say so (`bring-in-a-pack-or-mod.md`, `export-for-bedrock.md`).
- **F16 The round trip covers MSM's own add-on only.** A Bedrock pack made elsewhere names Minecraft's pictures by Bedrock's own names, which are matched only against the user's jar listing until B1330 (not approved) brings Bedrock's names; ADR 0151 F27 (no real pack tried).

D16 is closed: one set of names reads and writes (ADR 0151 R4, plugin API 1.53.0's `BedrockAddonFacts.reading`), and the round trip holds on both targets but for F15.

## Status

**Accepted with findings at close B1319 (2026-12-12)**: briefs B1300 to B1317 with B1331; B1318 not run at that close (it waited for ADR 0151's reserve B1260; run as `8d5db3e4` and its amendment accepted with findings at close B1348, 2026-12-12, findings F15 and F16 above); reserves B1320 to B1329 and the names check B1330 not run, on the user's word; findings F1 to F14 and each decision as built in "Close (B1319)" above. Plugin API 1.52.0. DESIGN section 29 "Export to Bedrock". The plan `PLAN-export-bedrock.md` is deleted; its facts, rules and notes are above. Released in part: 1.5.32 (published) carries the facts, the assembler and the blocks', items' and mobs' lowerings with no door; 1.5.34 (published; the v1.5.33 tag has no release) brings the dialog and its doors, the On Bedrock tab, pictures, words, sounds, functions, recipes, loot and structures; 1.5.35 (cut) adds the AI helper's check and the plain words; the e2e, guide and search words and the On Bedrock pictures' fix (F1) ship in the next version.

Earlier: **Proposed (2026-12-10).** The spike B1300 answered BQ1 to BQ21 and B1301 measured the item tables; both were folded in as "Amended after B1300 and B1301" (A1 to A14, 2026-12-10), which opened wave X1; the vetoable defaults were asked at the close with the checks.
