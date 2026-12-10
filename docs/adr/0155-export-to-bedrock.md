# ADR 0155: Export to Bedrock: a project as a Bedrock add-on where the two editions overlap, with a report of what stays Java-only

Drafted by the orchestrator on 2026-12-10, while three plans are open: the Minecraft 26.4 release ([ADR 0149](0149-minecraft-26-4-release.md), [`docs/PLAN-minecraft-26-4.md`](../PLAN-minecraft-26-4.md); M0 to M3 merged), Change anything in Minecraft ([ADR 0150](0150-change-anything-in-minecraft.md), [`docs/PLAN-change-minecraft.md`](../PLAN-change-minecraft.md); C0 and C1 merged) and Bring in a pack or mod ([ADR 0151](0151-bring-in-a-pack-or-mod.md), [`docs/PLAN-import-packs-and-mods.md`](../PLAN-import-packs-and-mods.md); I0 and part of I1 merged, its reserve B1260 "Bedrock packs as a source" approved). Another orchestrator writes ADRs 0152 to 0154 at the same time. Plan: [`docs/PLAN-export-bedrock.md`](../PLAN-export-bedrock.md), briefs B1300 to B1319, reserves B1320 to B1329, ids B1330 to B1339 unassigned.

**Status: Proposed (2026-12-10).**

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

- **The newest stable Bedrock** is **1.26.70** (marketed as 26.70; Mojang numbers both editions by year since 2026): Mojang's `bedrock-samples` repository's `version.json` lists `1.26.70.3` dated 08-12-2026, `1.26.60.5` dated 27-10-2026 and `1.26.50.4` dated 15-09-2026. minecraft.net's changelog for "Bedrock Edition 26.60" and a later hotfix 26.62 were found; the 26.70 changelog page was not read (verify at implementation).
- **Chunker 1.21.0** (pinned by ADR 0146 A1) writes up to Bedrock 1.26.60; B1215 found it still the newest release on 2026-12-10. So MSM's measured block tables are 1.26.60's.
- **`Mojang/bedrock-samples`** holds `behavior_pack/`, `resource_pack/`, `metadata/`, `documentation/` and `version.json`. **Its licence is not MIT**: `LICENSE.md` says that by downloading the files you agree to the Minecraft End User License Agreement. Its files (pictures, sounds, models, JSON, text) are Mojang's and are never committed, bundled, used in a test or fixture, or copied into an export.
- **Microsoft's Creator documentation** (`MicrosoftDocs/minecraft-creator`, published at learn.microsoft.com): licences CC BY 4.0 (documentation) and MIT (code), per the repository page. Its manifest reference (updated 2026-04-21): manifest `format_version` 2 for resource and behaviour packs, version 3 "in preview" since 1.21.110 (versions as semver strings, custom pack settings, `metadata.authors` required); `header` fields `name`, `description`, `uuid`, `version` `[a, b, c]`, `min_engine_version` `[a, b, c]` ("you should always use the highest version currently available"), `pack_scope`; module types `resources`, `data`, `world_template`, `script` (its example also shows `client_data`); `dependencies` by `uuid` and `version`, or `module_name` for script modules; `metadata` with `authors`, `license`, `url`, `generated_with` (tool names of `[a-zA-Z0-9_-]`, 32 characters at most, with semver strings) and `product_type` `"addon"`. Block components named on the reference's landing page include `minecraft:geometry`, `minecraft:material_instances` and `minecraft:flammable`.
- **Identifiers:** Microsoft's guidance for add-ons says not to use `minecraft:` for custom content and to pick a namespace unique to the add-on; Mojang's bug tracker (MCPE-53306) records that a custom block in the `minecraft` namespace is refused; MCPE-137614 lists which file types take a namespaced identifier (entities, items, recipes, spawn rules, particles) and which do not (loot tables, sound events). The exact characters allowed were not found (verify at implementation: BQ3).
- **JSON schemas for Bedrock files:** `Blockception/Minecraft-bedrock-json-schemas` covers behaviour files (blocks, entities, items, loot tables, recipes, spawn rules, animation controllers, animations and more) and resource files (attachables, blocks, client entities, models, sounds, terrain and item textures, render controllers and more); its page names BSD-3-Clause, while its README mentions Microsoft's CC BY 4.0 and MIT for parts. The licence must be confirmed before anything of it is vendored (BQ17).
- **Bedrock Dedicated Server** stays out of CI (ADR 0146 A11: the download is behind a ticked agreement that does not speak of automated use, with no stable address to pin).

## Decision

### D1. One feature: Export for Bedrock…

**Export for Bedrock…** (File > Export, the toolbar's More > Export, the palette, and Home's mod card under **Your mods**) opens one dialog: the card **What Bedrock gets** (counts by part: blocks, items, recipes, loot tables, pictures, sounds, words, mobs, functions, structures), **Left out** (each element or part with its reason in one sentence), **Save as** (one `.mcaddon` by default; two `.mcpack` files or two folders under More options), and **Export**. Beside the files MSM writes `MSM Bedrock report.txt` (plain words, sorted, the same lines as the dialog). On Windows the dialog offers **Open in Minecraft** once the `.mcaddon` is written (the system opens it with Bedrock, which imports it). Nothing about the project changes but the add-on record of D9.

### D2. Not a new target: an exporter beside the Java targets, facts paired with each Java target

- **Decision.** Bedrock is not a `Target`. A project stays a Java project; **Export for Bedrock** translates the part of it the editions share. Each Java target pairs with one Bedrock version (the one its `ConversionFacts.bedrock` already names) and gives the add-on facts of that Bedrock version through a lazy hook, `Target.loadBedrockAddonFacts?()` (D4).
- **Why not a Bedrock target.** A `Target` means every kind lowers to that game's files, every Studio, live view, Try it and Play speak of it, and `Project.targets` can name it. Bedrock shares only a part of Java's content model (blocks without Java's block types, entities without MSM's runtime, no data pack worldgen in Java's form, a different command language and no Java scripting); a Bedrock target would have most kinds refuse it, would break the rule that a target's id is `mc-<Java version>` (`packages/targets/CLAUDE.md`) and would need its own Try it, Play and migrations. The user's words are "export", and the report of what is left out is the point; that is an exporter's shape (ADR 0134's Paper route is the precedent: a second consumer of the same project, its facts in the target).
- **Why not a separate `@msm/target-bedrock-<version>` package.** It would put a Bedrock version beside the Java targets as something a project could pick, and would need a second door beside `@msm/targets`. A Java target already pairs with one Bedrock version for Convert a world; the add-on must use the **same** pair, so its block and item tables are the ones measured for that version. A future Java target can pair with a newer Bedrock while an older one keeps its own. The cost is two copies of one shared file, kept byte for byte the same by a test, exactly as `conversion-facts/shared.ts` is (ADR 0146 A9).
- **Version facts stay in `packages/targets`.** Every Bedrock version, `format_version`, `min_engine_version`, identifier rule, component name, language code, command form and name table is in the targets' `bedrock-addon-facts/` (or, for measured tables, `conversion-facts/tables/`). Exporters, plugins and the app take them as arguments.

### D3. The Bedrock version targeted: the paired version, 1.26.60 (26.60), or newer

- The add-on declares `min_engine_version` of the target's paired Bedrock version, **1.26.60** today on both targets (verify at implementation, BQ2: the array form `[1, 26, 60]` with manifest `format_version` 2). An add-on whose minimum is 1.26.60 loads in 1.26.70 and later, so the user's up-to-date Bedrock takes it.
- **Why not 1.26.70, the newest stable.** The block tables (and D7's item tables) are measured through the pinned converter, whose newest Bedrock is 1.26.60; writing 1.26.70's minimum with 1.26.60's tables would claim names nobody measured. When a Chunker release writes 1.26.70 or later, ADR 0146's pin moves (a facts change) and both features move with it. The spike B1300 counts the identifiers that differ between the `bedrock-samples` tags of 1.26.60 and 1.26.70 (BQ21); if any of MSM's covered names changed, this decision is amended before B1302.
- Each file type's `format_version` is a fact of the paired version (BQ1), never typed in code.

### D4. Plugin API: a Bedrock lowering per kind, lazy facts, and references the exporter resolves

Plugin API **1.51.0** (the next minor after B1241's 1.50.0; if another plan has taken 1.51.0 when B1302 merges, the next free minor), every member `@experimental`, additive (plugins declaring `^1.0.0` load unchanged):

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

Everything else in a project (worldgen, dimensions, biomes, advancements, predicates, item modifiers, tags beyond recipe ingredients, enchantments, trims, banners, paintings, villagers, game rules, statistics, the games kinds, rules, scripts, particles, key binds, the HUD, screens, vehicles, fluids, portals, Paper settings, changes to Minecraft's own files) is left out with one sentence per kind (`bedrockLeftOut`), counted once per element in the report. The reserves (plan section 6) name the next steps for the largest of them.

### D7. Item tables measured like the block tables

`tools/measure-bedrock-blocks` gains an item pass: the target's server places every item of the target's item registry in chests of the every-state world (one stack each, no components), the pinned converter takes the world to Bedrock, MSM's reader reads each chest slot's item name and data value, and the converter takes it back. The result is `ConversionFacts.bedrock.loadItemTables()` (Java item to Bedrock item and back, and the items that do not carry), packed and written like the block tables (`conversion-facts/tables/items.generated.ts`), with a `--check`. Convert a world's report can use it too (a named follow-up for ADR 0146). Biomes use the existing `biomeIds`; their Bedrock names and spawn-rule tags come from D5's facts.

### D8. Where the work runs

- **The renderer** gathers each element's `lowerBedrock` (the plugins live there), the project's asset list and the add-on record, and shows the dialog and the live view (D12). Its new code is lazy: the dialog's chunk, the On Bedrock tab's chunk and the plugins' `bedrock/` chunks.
- **Main** runs the **assembler**, `@msm/exporters/bedrock-addon` (a package entry loaded by `import()` only, never re-exported from `src/index.ts`): it loads the add-on facts and the block and item tables through the target's hooks, resolves every `BedrockRef`, applies the identifier rules (D10), builds the shared lists (terrain and item textures, flipbooks, sound definitions, `blocks.json`, `sounds.json`, language files), writes `.mcstructure` files through `@msm/interop`'s writer (passed in as a function, since exporters do not depend on interop), writes the manifests (D9), the pack icons, the report, and the zips (sorted entries, fixed timestamps, as every MSM archive). One channel family `bedrockExport:*` (`plan`, `build`, `previewElement`, `openInMinecraft`), paths checked as ADR 0145 D10's. Main is where the tables are already loaded for Convert a world, and keeping them there keeps the renderer within its room (D17).

### D9. Manifests, UUIDs, versions and pack icons

- **Two packs**, a behaviour pack (module `data`) and a resource pack (module `resources`), each depending on the other by UUID and version, so importing one brings the other. Manifest `format_version` and `min_engine_version` from the facts; `metadata.generated_with` `{ "mcsupermods": ["<MSM version>"] }`, `metadata.product_type` `"addon"` if BQ2 confirms it at 1.26.60, `metadata.authors` from the pack settings' **Credit** when ADR 0151's B1253 has added it, else left out.
- **Stable UUIDs per project:** four random version 4 UUIDs (each pack's header and module) made at the first Bedrock export and kept in `settings['msm.bedrock']` (`{ uuids: { behaviour, behaviourData, resources, resourcesModule }, version: [major, minor, patch] }`, keys sorted). Re-exports reuse them, so Bedrock replaces the old add-on rather than listing two. A copied project keeps them; **New UUIDs** under More options makes new ones (vetoable default 9). The record is written to the project's settings by the export and saved with it; it is not an undo step (an export is not an edit).
- **Versions:** Bedrock takes an imported pack only when its version is higher than the one it has. The record's `patch` goes up by one at each export that writes files; the dialog shows the version, and More options lets the user set it (vetoable default 6).
- **Pack icon:** `pack_icon.png` in each pack, from the project's pack picture (`assets/<ns>/pack.png`) made square on a clear background and scaled to the size BQ4 confirms; without one, MSM's own default icon (MSM's art, never Mojang's).
- **Names:** the pack's name is the project's name with " (behaviour)" and " (resources)" in words through `texts/` keys; the description is the pack settings' description.

### D10. Identifiers

- Every exported element keeps its namespace and path: `ruby_mod:ruby_block` stays `ruby_mod:ruby_block`. A Java path with `/` becomes the facts' replacement (BQ3; `_` unless the spike finds `/` allowed); the result is checked against the facts' characters and length.
- A namespace Bedrock reserves (`minecraft`, `minecon`, any the spike finds) is never written: an element in it is a change to Minecraft's own content and is left out (reserve B1321 for pictures).
- Two elements that come to the same Bedrock identifier, or one that matches a vanilla Bedrock identifier, are both left out with the reason; nothing is renamed silently.
- Picture short names in `terrain_texture.json` and `item_texture.json` are `<ns>:<path with / as _>` style names under the facts' rule (BQ14), unique per add-on.
- Language keys follow the facts' key forms (BQ12), built from the Bedrock identifier.

### D11. Blocks: components, states and geometry

- **Values:** Java hardness, blast resistance, light, friction, flammability and map colour become the matching components through the facts' formulas (BQ5); a value outside a component's range is clamped and named.
- **States:** a facing or axis block gets Bedrock states and the trait the facts name (placement direction or placement position) with permutations that turn the geometry; a slab gets its half only (no double slab: a limit). Other Java block properties are left out by name.
- **Geometry:** a cube with one picture, a column or log, a top-bottom-side block and a facing block use the built-in full-block geometry with per-face material instances. Any other Java block model made of boxes becomes a Bedrock geometry file: each element a cube in pixels with per-face UVs from the model's faces, an element's rotation as a bone's pivot and rotation (Java's 22.5 degree steps fit), parent models flattened; a model outside the facts' limits (BQ6) is left out by name. The project's own Blockbench block models (when ADR 0151 or a later batch brings them in as geometry) are used as they are.
- **Loot:** a block's drop table goes to the loot table part (D6) and the block's `minecraft:loot` names it.

### D12. The live view (ADR 0119 D1): every exported part seen before export

- **On Bedrock**, a preview tab in the Studio of every kind with a `lowerBedrock` (lazy chunk), following an edit within 300 ms through `bedrockExport:previewElement` (the element's lowering resolved by main): a status line (**Goes to Bedrock**, **Goes with changes**: the list, or **Left out**: the reason); then by kind: a block drawn from its Bedrock geometry and material instances in the existing model renderer (`geo_model`'s view, which already draws Bedrock geometry), an item's icon and its components in words, a mob's geometry with its idle and walk animations in the existing animated model view, a recipe in the existing recipe grid with Bedrock's names under each slot, a loot table's pools in words (Roll it stays on the Java table and says so when every function translated), a function's lines side by side (Java, Bedrock, each marked goes, changed or left out with the reason), a structure in the existing building view with the blocks that change named and counted, a picture with its flipbook playing at Bedrock's rate in the existing animated picture view (ADR 0147), words in each Bedrock language, a sound with **Play**.
- **The whole add-on** is seen in the dialog's **What Bedrock gets** card (counts, the left-out list, the version, the UUIDs under More options), computed by the same `plan` main runs for the export, so what the card says is what the files hold.
- What cannot be shown: how Bedrock lights and shades a block, Bedrock's own pictures and sounds that a reference names (MSM has none of them), and a mob's behaviour (Try it runs MSM's runtime model, not Bedrock's). The guide's limits say so.

### D13. Functions: a translation table, whole functions only

- A function file is parsed line by line with `@msm/schemas/mcfunction` on the project's target. A line is carried only when its command path (the literals and argument kinds) matches a row of the facts' `commands` table and every argument passes that row's rewrites: ids through `BedrockRef` (blocks with states through the block table, items through the item table), selectors whose arguments Bedrock has, coordinates as written, plain or translated chat text to `rawtext`, effects with seconds, and the like (BQ15).
- **A function with any line that does not carry is left out whole** with the first three such lines and their reasons in the report (vetoable default 3): a function with a line missing can do something different from what its maker meant.
- `#minecraft:tick` functions are listed in BP `functions/tick.json`; `#minecraft:load` has no Bedrock twin and is left out with that reason (BQ15 confirms). Macro lines (`$`) are left out.
- The translator lives in the assembler (main) with the command table: the datapack plugin's `lowerBedrock` for a function hands the lines over as a `BedrockRef` of kind `function_lines`.

### D14. Checking it without Bedrock

- **Structural checks** (`tools/check-bedrock-addon`, also run by the exporter's tests): both manifests well formed with distinct UUIDs and matching dependencies; every file in its folder; every identifier within the rules; every picture, geometry, animation, loot table, sound and language key a file names exists in the add-on or is a name in the facts; no `$msm` reference left; zips deterministic; nothing in the add-on that is not the project's or MSM's own (a list of every file's origin).
- **Schemas:** each JSON file validated against JSON schemas for its file type, vendored in each target's `vendor/bedrock-schemas/` pinned by commit and never bundled into the app, **if** BQ17 confirms a licence MSM may use (Blockception's, BSD-3-Clause per its page). If not, MSM writes its own schemas for the files it writes from Microsoft's documentation (CC BY 4.0, credited) in the same place.
- **A sample project** of MSM's own, `fixtures/sample-bedrock-addon` (blocks of each covered kind, items, recipes, loot, an animated picture, a sound, two languages, a geo-model mob with spawn rules, functions that carry and one that does not, a structure), exported on both targets with goldens; CI runs the check tool on it and on every library example, and pins the count of examples that export with nothing left out as a floor (a drop fails).
- **Formats are compared, not copied:** the spike B1300 reads `bedrock-samples` at the paired version's tag in a scratch folder and records counts (files by type and `format_version`, identifiers by character class, components used); nothing of it is committed.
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
- **`app.asar`:** at most **+150 KB**: the renderer's 95 KB, the assembler and translator 35 KB, the add-on facts and the item tables 15 KB packed, the main channels 5 KB. Stop line 34,603,008 (room about 163 KB if the other plans spend in full). The vendored schemas are never bundled.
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

## Consequences

- One project reaches Bedrock players without a second project, with every left-out part named; the report doubles as the coverage audit of the export.
- The plugin API grows by one optional hook per kind and lazy facts; third-party plugins can give their kinds a Bedrock form.
- The pair "Java target and Bedrock version" becomes the one place a Bedrock version lives; moving the converter's pin moves both features.
- `tools/measure-bedrock-blocks` measures items too; Convert a world can name item losses from the same table.
- Every new Bedrock version means re-reading the facts (the spike's method, written into `VERIFY.md` by `tools/new-target`'s checklist at B1302).
- The renderer and `app.asar` rooms are nearly spent after the four plans; the next batch after them starts with a size brief or a raised stop line.

## Vetoable defaults (questions for the user, at the close)

1. The add-on is for Bedrock 26.60 or newer (the version Convert a world uses), moving to 26.70 when the converter does. Right?
2. One `.mcaddon` file by default; two `.mcpack` files or two folders under More options. Right?
3. A function with any command Bedrock lacks is left out whole, rather than exported without that line. Right?
4. Block types that need code on Bedrock (doors, beds, signs, crops and the like) are left out, not exported as plain blocks with the same look. Right?
5. Names (never files) from Microsoft's documentation and Mojang's published Bedrock samples may be written into MSM's facts, as MSM does for Java's registries. Right?
6. The add-on's version goes up by one at each export, so Bedrock takes the new one. Right?
7. Mobs drawn with Minecraft's own bodies (no model of your own) are left out until their Bedrock names are checked. Right?
8. The AI helper can check what goes to Bedrock and explain the report, but never exports by itself. Right?
9. A copied project makes the same add-on (the same UUIDs) unless you press **New UUIDs**. Right?

## Status

Proposed (2026-12-10). The spike B1300 answers BQ1 to BQ21; its findings amend this ADR before B1302 starts. Accepted with findings at the close B1319.
