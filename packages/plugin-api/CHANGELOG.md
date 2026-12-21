# Changelog

All changes to the `@msm/plugin-api` surface. The package follows semver; every breaking change is a major bump with a migration note.

## 1.58.0 — 2026-12-21

Bedrock recipes that clash with Minecraft's own (ADR 0160 F22, answered by fix FX15). `API_VERSION` is `1.58.0`. Additive and `@experimental`: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`. No migration note: nothing breaks.

- `BedrockRecipeFacts.cookedByMinecraft?: Readonly<Record<string, readonly string[]>>`: by furnace station tag (`furnace`, `blast_furnace`, `smoker`, `campfire`, `soul_campfire`), the Java items whose Bedrock twin one of Minecraft's own Bedrock recipes already cooks there, sorted. Bedrock keeps one furnace recipe for each input at a station, so `@msm/plugin-datapack` leaves out a project recipe that cooks one of them. Both current built-in targets give it, measured by `tools/measure-bedrock-recipes` from a Bedrock Dedicated Server's own recipes (item names only); the older target gives no Bedrock facts.

## 1.57.0 — 2026-12-20

NeoForge notes (ADR 0159 F13, answered in ADR 0163 by the user's route (b) on 2026-12-20; fix FX14). `API_VERSION` is `1.57.0`. Additive and `@experimental`: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`. No migration note: nothing breaks, and no jar's files change.

- `ElementKind.neoforgeNote?: string | ((element, facts: TargetFacts, neoforge: NeoForgeFacts) => string | undefined)`: a note in words a NeoForge jar gives on an element it still carries whole, beside `neoforgeLeftOut` (which leaves an element out). The export shows it as a note, never a refusal. `msm:fluid` sets it.
- `NeoForgeFacts.vanillaFluidLooks?: boolean`: `true` when NeoForge for the version draws a project liquid that behaves like water or lava with Minecraft's own water or lava pictures (it takes NeoForge's water or lava fluid type there). Set by the older target only; absent on the two current targets.

## 1.56.0 — 2026-12-16

Bedrock projects (ADR 0160 D6 with its amendment after the spike B1426; plan brief B1429, wave P1; the plan is folded into ADR 0160 at its close B1444). `API_VERSION` is `1.56.0`. Additive and `@experimental`: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`. No migration note: nothing breaks. No built-in kind sets `bedrockSupport`, `at` or `section` yet (B1431 does) and no host reads the edition, the components or the behaviour files yet (B1432 to B1438), so no output changes; both current built-in targets give `components` and `behaviourFiles`, the older target gives no Bedrock facts.

- `ProjectEdition` (`'java' | 'bedrock' | 'both'`): which Minecraft a project is made for, read by the host from `settings['msm.edition']` (Java when absent or not known). A Bedrock project is a setting over a Java target, never a target. `@msm/core`'s `ProjectEdition` is now this type.
- `TemplateContext.edition?` and `ValidationInput.edition?`: the open project's edition for templates and validators; absent from an older host, read as `java`.
- `BedrockSupport` (`'full' | 'partial' | 'none'`), `ElementKind.bedrockSupport?` and `bedrockSupportOf(kind)`: a kind's static answer for the Add dialog and the Creator; without it, `partial` for a kind with `lowerBedrock` and `none` for one without.
- `BedrockLeftOut.at?` (an RFC 6901 JSON pointer that resolves in the element's data) and `BedrockLeftOut.section?` (a Studio section id, or the well-known `'name'` for a part that is the element's name): where a Studio says a part is left out or changed; with neither, at the Studio's head.
- `BedrockRef`'s `$msm.at?` and `bedrockRef(ref, java, as?, at?)`: the place in the element's data a vanilla name came from, which the host copies into the left-out part's `at` when the reference has no answer. A reference without `at` is written as before.
- `BedrockAddonFacts.components?` with `BedrockComponentFacts`, `BedrockComponentShape` and `BedrockComponentValueShape`: Bedrock's block and item components with their value kinds, first-level fields and values (at most twelve), and entities' component names, all without `minecraft:` (B1426 BPQ3's shape; no ranges).
- `BedrockAddonFacts.behaviourFiles?` with `BedrockBehaviourFileFacts` and `BedrockBehaviourFolder`: the behaviour pack's folders with the endings and named files each takes (`flat`, `fromElements`), the files at its root, the paths the add-on writes itself, the folders refused (`scripts`) and the endings that are not text (B1426 BPQ4). `tools/check-bedrock-addon`'s folder rule reads them.

## 1.55.0 — 2026-12-16

NeoForge as a third host of a target (ADR 0159 D1 and D5 with its amendment after the spike B1400; plan brief B1403, wave N1; the plan is folded into ADR 0159 at its close B1419). `API_VERSION` is `1.55.0`. Additive and `@experimental`: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`. Facts only: nothing reads them yet (B1406 to B1409 do), and no kind sets `neoforgeLeftOut`, so no output changes. Both current built-in targets give the facts, from the spike's readings of 2026-12-16; 26.4's pin is NeoForge's test build (`channel: 'beta'`); the older target gives none.

- `TargetFacts.neoforge?: NeoForgeChannel`: the channel of NeoForge's pinned build for the target, the one NeoForge fact a host holds at start-up (whether the target runs on NeoForge, and "NeoForge's test build" for a `beta` one); absent when NeoForge has no build for the version. NeoForge is a host of the target, not a new target.
- `Target.loadNeoForgeFacts?(): Promise<NeoForgeFacts>`: a hook like `loadPreviewFacts` (1.47.0), set exactly when `TargetFacts.neoforge` is, its facts' `channel` equal to it; the built-in targets set it as a property that is not enumerable, in every bundle, and load the facts through a dynamic `import()`, so none of them reaches a host's start-up bundle.
- `NeoForgeFacts` (loaded by the hook): `version` (the pinned build), `channel` (`NeoForgeChannel`, `'stable' | 'beta'`; `beta` exactly when the version ends with `-beta`), `maven` (`repository`, `group`, `artifact`), `buildTool` (`pluginId`, `version`: the Gradle plugin), `modsToml` (the `minecraft` and `neoforge` dependency ranges and a content jar's `loaderVersion`, in Maven range syntax), `installer` (`url`, `sha256`, `bytes`), `launchers`, `geckolib?` and `fml` (FancyModLoader's version, for the record).
- `NeoForgeLaunchersFacts` (`checked` as `YYYY-MM-DD`, `prism`, `multimc`, `polymc`, `official`), `NeoForgeLauncherFacts` (`uid`, `offersPinned`, `newest?`: a launcher's component uid and whether its metadata offered the pinned build) and `NeoForgeOfficialLauncherFacts` (`installClientArgument`, `profileFile`: the pinned installer's client install).
- `NeoForgeGeckolibFacts` (`version`, `channel` as Modrinth's `version_type`, `modId`, `dependency` as a Maven range, `file` as `ModrinthFileFacts`): GeckoLib's NeoForge build.
- `ElementKind.neoforgeLeftOut?: string | ((element, facts: TargetFacts) => string | undefined)`: what a NeoForge jar leaves out of a kind, a sentence for the whole kind or a function giving one for an element on a target (so a part one NeoForge version lacks is said there only). Absent means nothing is left out, every kind's case today.

## 1.54.0 — 2026-12-16

Older Minecraft versions (ADR 0158 D3, D6, D7 and its amendment A2 and A4 to A8; plan brief B1373, wave D1; the plan folded into ADR 0158 at its close, B1385). `API_VERSION` is `1.54.0`. Additive and `@experimental`: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`. No migration note: nothing breaks. No built-in target is older yet and neither current target gives a new hook, so no output changes; the two current targets gain only the fifteen `folders.dataSince` entries, naming the folders `folders.data` already names.

- `TargetFacts.support?: 'older'`: an older line of Minecraft kept beside the current versions on the user's word. Its `channel` stays `release`; a host never makes it the default for new projects, lists it after the current targets, labels it as an older version and may load its facts on first use.
- `VersionedDataFolderKey` gains fifteen members, the data pack folders an older version lacks: `villager_trade`, `trade_set`, `cat_sound_variant`, `pig_sound_variant`, `cow_sound_variant`, `chicken_sound_variant`, `world_clock`, `decorated_pot_pattern`, `block_transformer`, `sulfur_cube_archetype`, `context_int_provider`, `context_float_provider`, and under the world generation folder `worldgen/block_state_provider`, `worldgen/material_condition` and `worldgen/material_rule` (each key the registry's name; a `worldgen/` key's value is the one folder name below `folders.data.worldgen`). The twelve top-level ones stay `DataFolderKey` members, so `folders.data` keeps naming them on every target; `folders.dataSince` says whether a target's game reads them.
- `TargetFacts.folders.dataRenamed?: Readonly<Record<string, string>>`: a path under `data/<namespace>/` that the current versions read, to the path an older target's game reads instead (such as a world generation folder with a `configured_` name). The host moves lowered files by it before validation and export.
- `Target.convertLowered?(files: readonly OutputFile[]): LoweredConversion` and `LoweredConversion` (`files`, `problems`): an older target's conversion of lowered files to its own formats, run by the host after every lowering on that target and after `dataRenamed`, with a problem in words for each part dropped or file refused.
- `Target.loadChanges?(readJson): Promise<TargetChangeSet>` and `TargetChangeSetFile` (`'generated' | 'curated' | 'vanillaFiles'`): a change set kept as vendored data and loaded on first use; a target has `changes` or `loadChanges`, never both.
- `Target.migrateTo?(next: Target, project: Project): MigrationReport`: an older target's move of a project up to a newer target, run before the newer target's `migrateFrom`.
- `Target.migrateFrom`'s documentation: on an older target the host also calls it for a move down from a newer target, with everything that cannot come in the report's problems and what it drops in `reverses`.

## 1.53.0 — 2026-12-12

Bring in a pack or mod, Bedrock packs (ADR 0151 amendment R4 with ADR 0155 D16; plan brief B1260 of `PLAN-approved-reserves.md`, wave R1). `API_VERSION` is `1.53.0`. Additive and `@experimental`: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`. Facts only; no output changes.

- `BedrockAddonFacts.reading?: BedrockReadingFacts`: the names a reader of Bedrock packs needs beside the ones the add-on writes, so reading and writing use one set of names: `moduleTypes` (a manifest module's `type` to `BedrockModuleRole`, `'resources' | 'behaviour' | 'other'`), `pictureForms` and `javaPictureForm`, `javaSoundForms`, `pictureFolders` (Java's folder below `textures/` for each Bedrock picture folder), `javaKeys` (Java's language key form of each thing form of `languages.keys`), `langComment`, `javaAnimation` (Java's `animation` field and the field a flipbook's `ticks_per_frame` takes) and `behaviourFolders` (`scripts`). Both built-in targets give it in `bedrock-addon-facts/shared.ts`, the same bytes in each.

## 1.52.0 — 2026-12-11

Export to Bedrock, the add-on facts and the lowering hooks (ADR 0155 D4, D5, D7 and A1 to A4; plan brief B1302 of `PLAN-export-bedrock.md`, wave X1). `API_VERSION` is `1.52.0`. Additive and `@experimental`: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`. Bedrock is not a `Target`: each Java target gives the facts of its paired Bedrock version. Nothing exports yet (the exporter's parts are stubs until B1303 to B1310), so no output changes.

- `ElementKind.lowerBedrock?(element, context: BedrockLowerContext): MaybePromise<BedrockLowering>`: the kind's own Bedrock files, pure and deterministic like `lower`. Built-in plugins implement it as a one-line `import()` of their `bedrock/` folder, so none of it reaches a host's start-up bundle. `ElementKind.bedrockLeftOut?: string`: one plain sentence why a kind without `lowerBedrock` is left out (a host's default sentence when absent).
- `BedrockLowering` (`files`, `entries`, `leftOut`), `BedrockFile` (`pack` `'behaviour' | 'resources'`, `path`, `contents`: JSON, text, bytes, a function's lines as a reference, or a `BedrockStructureJob`), `BedrockSharedEntry` (a picture for `terrain_texture.json` or `item_texture.json`, a flipbook, a sound, a block's sound group, an entity's sound event, a language line), `BedrockLeftOut` (`element`, `part?`: absent when the whole element is left out, `reason` from the closed list `BedrockLeftOutReason`, `words`).
- `BedrockRef` (`{ "$msm": { "ref", "java", "as"? } }`, kinds `BedrockRefKind`, forms `BedrockRefForm`) with the helpers `bedrockRef(ref, java, as?)` and `isBedrockRef(value)`: a lowering names a vanilla block, item, biome, tag, picture, sound, entity, effect, enchantment or a function's lines by its Java name, and the host resolves it with the measured tables; a reference with no answer removes the part that holds it.
- `BedrockLowerContext`: the add-on facts, the target's facts, the element's Bedrock identifier (`bedrockId`), `pictureOf(javaPath)` and `projectElement(kind, id)`.
- `Target.loadBedrockAddonFacts?(): Promise<BedrockAddonFacts>`: a hook like `loadConversionFacts` (1.46.0), a property that is not enumerable, loaded through a dynamic `import()`. `BedrockAddonFacts` and its parts: `version`, `minEngineVersion`, `manifest` (`BedrockManifestFacts`), `formatVersions` by `BedrockFileType`, `identifiers` (`BedrockIdentifierFacts`), `paths` (`BedrockPathFacts`, with `addonLayout` `'mcpacks' | 'folders'`), `blocks` (`BedrockBlockFacts`, `BedrockValueRule`), `items` (`BedrockItemFacts`), `entities` (`BedrockEntityFacts`, `BedrockGoalFacts`), `spawnRules`, `recipes`, `loot`, `languages`, `sounds`, `textures`, `structures`, `commands` (`BedrockCommandFacts`, `BedrockCommandRow`), `names` (`BedrockNameFacts`) and `notInPairedVersion` (`BedrockNotInPairedVersion`: the blocks and items of the Java target that the paired Bedrock version lacks and a newer one has).
- `BedrockFacts.loadItemTables?(): Promise<BedrockItemTables>` beside `loadBlockTables`: `toBedrock` (Java item to `BedrockItem` `{ name, data }`), `toJava` (keyed by `name` or `name:data`), `back` and `notCarried`.

## 1.51.0 — 2026-12-10

Ids unique within an id space (ADR 0156 D1 to D6; plan brief B1242b of `PLAN-import-packs-and-mods.md`, wave I1b). `API_VERSION` is `1.51.0`. Additive and `@experimental`: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`. A kind that says nothing keeps the rule before 1.51.0 (its ids are unique across the whole project), so every project whose ids are unique loads, saves, lowers and exports byte for byte as before.

- `ElementKind.idSpaces?: readonly string[]`: the id spaces a kind's elements hold, named by registry as `ElementKind.registry` writes them (`item`, `tag/block`, `worldgen/placed_feature`, `block_definition`). Two elements clash when they have the same id and their kinds' spaces meet; `*` is the whole project and meets every space; omitted means `['*']`; two elements of one kind always clash. Minecraft's own file kinds of the built-in resource pack, data pack, structures and worldgen plugins now hold their registry, so a block state and an item definition, a block tag and an item tag, a configured and a placed feature, or a loot table and a recipe may share an id, as in Minecraft. MSM's own `msm:*` kinds still hold `*`.
- `Problem.elementKind?`: the kind of the element a problem concerns. The host fills it on its own problems (load, lowering, expansion); a validator may set it.
- `ElementPatch.elementKind?` and `ElementPatchOrigin.elementKind?`: a project expander's patch on an id two elements share must name the kind (else the host reports `core.expansion-invalid-patch`, "names a name two things share; say which kind", and does not apply it); an origin's kind says which element a problem on the patched place is reported on.
- The app points: `elementKind?` on `SetValueChange`, `UnsetValueChange`, `RenameElementChange` and `RemoveElementChange` (a change without a kind on a shared id refuses the changeset), and `PluginSelection.openElementKind?` and `elementKinds?` (parallel to `elementIds`).
- **What a third-party plugin sees:** `ValidationInput.elements` and `ExpansionInput.elements` may now hold two elements of Minecraft's kinds with one id (still sorted by id, then by kind). A validator or expander that finds an element by id alone should also match the kind it means, or the registry of a typed reference.

## 1.50.0 — 2026-12-10

Bring in a pack or mod, the pack history (ADR 0151 D5 and D15; plan brief B1241 of `PLAN-import-packs-and-mods.md`). `API_VERSION` is `1.50.0`. Additive and `@experimental`: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`. Facts only: nothing reads them yet (B1242 does), so no output changes. Both built-in targets give them, from mcmeta's version list (`versions/data.json` of each target's `<version>-summary` tag, vendored by `tools/sync-mcmeta --only versions`).

- `Target.loadPackHistory?(): Promise<PackHistory>`: a hook like `loadPreviewFacts` (1.47.0), so a host loads the history on first use and keeps it out of its start-up bundle. Not part of `TargetFacts`. The built-in targets set it as a property that is not enumerable, in every bundle, and load the history through a dynamic `import()`.
- `PackHistory`: `releases` (`PackHistoryRelease`: `name`, `data` and `resource` as `PackFormat`, `released` as `YYYY-MM-DD`), every release from the oldest with a data pack format to the target's own, newest first; `renames` (`PackFolderRename`: `from`, `to`, `since`), the data pack folders Minecraft renamed, with the first data pack format that reads the new name.

## 1.49.0 — 2026-12-10

Minecraft 26.4, the release: dispense behaviours (ADR 0149 D4; plan brief B1212 of `PLAN-minecraft-26-4.md`). `API_VERSION` is `1.49.0`. Additive and `@experimental`: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`. The newer built-in target gives the facts, read from the release's data (mcmeta `26.4-summary` and `26.4-data`, 2026-12-10); the older one has no such registry and gives none.

- `VersionedDataFolderKey` (`'dispense_behavior'`) and `TargetFacts.folders.dataSince?`: the data pack folders only some targets have. A `DataFolderKey` must name a folder on every target, so a folder the game added later is keyed here and asked for with `folders.dataSince?.[key]`; `undefined` means the target's game has no such folder.
- `ItemFacts.dispenseBehaviours?` (`DispenseBehaviourFacts`): the item component's name (`component`), every behaviour type with the names of its settings (`DispenseBehaviourTypeFacts`: `id`, `settings`, `optional`), every vanilla behaviour with the types of its entries and the vanilla items that name it (`VanillaDispenseBehaviourFacts`: `id`, `types`, `items` as ids or `*`-endings over the item registry, `itemCount`), the behaviour of every other item (`fallback`) and the dropper's (`dropper`).

## 1.48.0 — 2026-12-09

Redstone follow-ups, the facts (ADR 0138 D23 as amended after the probe B1184; plan brief B1185 of `PLAN-redstone-follow-ups.md`). `API_VERSION` is `1.48.0`. Additive and `@experimental`: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`. Facts only: no engine reads them yet (B1091 and B1089 do), so no output changes. Both built-in targets give them, from the probe's results (`docs/reference/spikes/b1184/results/`).

- `VibrationEventName` (a string, not a union: the events are data) and `RedstoneVibrationEventFacts` (`name` without `minecraft:`, `frequency`, `radius`, `heard`, `silencedBySneaking`).
- `RedstoneVibrationFacts` gains `events?` (the 61 game events of R46, sorted by name), `causeEvents?` (each `RedstoneChangeCause` to its event, a `RedstoneCauseEventPair` of `on` and `off` for a change that goes both ways, or `null`; R47; `player` left out, since a player's change sends the event of what it is; where it differs from `heard` and `notHeard` it stands: an empty dispenser fired sends `block_activate`), `occluders?` (the 16 wools), `dampeners?` (`RedstoneVibrationDampenerFacts`: 64 blocks and 64 items), `comparatorReads?` (`RedstoneComparatorSensorReading`, `from` 2 and `until` 2, R53), `resonance?` (`RedstoneResonanceFacts`, R55) and `stepCadence?` (`RedstoneStepCadenceFacts`: `walk`, `sprint`, `swim` and `mob`, R48 and R49, "about right"). `RedstoneChangeCause` is not widened.
- `PreviewFacts.solidFlips?`: the blocks whose "counts as solid" answer is flipped against the bounds test (R41), namespaced as `blockStates.blocks` keys them; lazy with the rest of the preview facts.
- `PreviewFacts.frames?` (`RedstoneItemFrameHandFacts`), item frames by hand: R41's hanging rule's numbers (`solidBoundsAverage`, `solidIfWholeHeight`, `sideOnly`), the frame's `box` and `offset`, `rotationSteps` (R45), `firstCheck` and `period` (R43), each `RedstoneItemFrameAction`'s events and sounds (`RedstoneItemFrameActionFacts`, R44; a frame falling at its check sends `block_change` alone) and `takeDownDieSource`. In the lazy preview facts, not in `RedstoneFacts`: the rule and the check need the preview facts' collision shapes anyway.
- `RedstoneButtonFacts.releaseAfterArrowGone` is `@deprecated` (ADR 0138 Part 2's F2): no engine reads it; `RedstoneThingFacts.buttonArrowRecheckTicks` is the measured release. It stays until 2.0.

## 1.47.0 — 2026-12-09

Try it follow-ups, the preview facts (ADR 0147 D16 as amended after the spikes B1156 and B1157, A18; plan brief B1158 of `PLAN-try-it-follow-ups.md`). `API_VERSION` is `1.47.0`. Additive and `@experimental`: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`. Facts only: nothing reads them yet, so no output changes. Both built-in targets give them, read on each target's own game by the parity GameTest `BlockStateSweepParityTest` and packed by `tools/measure-block-states`.

- `Target.loadPreviewFacts?(): Promise<PreviewFacts>`: a hook like `loadConversionFacts` (1.46.0), so a host loads the facts on first use and keeps them out of its start-up bundle. Not part of `TargetFacts`. The built-in targets set it as a property that is not enumerable, in every bundle (the Try it preview runs in the window), and load the facts through a dynamic `import()`.
- `PreviewFacts`: `blockStates`, `surfaces`, `offsets`, `soundTypes`, `mobLife`, `fuel` and `light`.
- `BlockStateTable` (`shapes`, `blocks`), `BlockStateRows` and `StateField<T>`: every state of every block, with its properties in the game's order and the index of its default state; a field is one value or a table over only the properties it depends on (`by`, the last property counting fastest). Fields: `collision`, `outline` and `faceOcclusion` (indexes into `shapes`, each a list of `ShapeBox` in pixels), `lightEmission`, `lightBlock` (0, 1 or 15), `flags` (sky light down, can occlude, solid render, can be replaced, replaced by a click on it, placeable beneath, sturdy on top, air), `soundType`, `fluid` (`id#amount`), `collisionByEntity` and `blockEntity`. Occlusion shapes are left out, so the table holds 941 shapes where the B1156 spike counted 966.
- `SurfaceFacts` (`friction`, `speedFactor`, `jumpFactor`, only where a block differs from the default).
- `PlantOffsetFacts` (`xz`, `y`, `collision`, and `outline`, which the plan's shape did not have: of the 39 offset blocks, 22 move their outline with the offset and 17 do not, so the shapes in `blockStates` are the unmoved ones and the flag says which move).
- `SoundTypeFacts` (`break`, `step`, `place`, `hit`, `fall`, `volume`, `pitch`): keyed by the target's own sound type names (`BlockFacts.soundTypes`, or `soundSetEvents` where blocks name sound sets).
- `MobLifeFacts` (`hand`, `hurtTicks`, `removeAfterDeathTicks`, `cooldownFloor`, `items` of `ItemCombatFacts` where an item differs from the hand), `FuelFacts` (`ticks`, `remainder`) and `LightFacts` (`max`, `skyFull`).

## 1.46.0 — 2026-12-09

Convert a world, the facts (ADR 0146 D4 as amended by A9; plan brief B1140 of `PLAN-world-converter.md`). `API_VERSION` is `1.46.0`. Additive and `@experimental`: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`. Facts only: nothing reads them yet, so no output changes. Both built-in targets give them, from the measurements of the spikes B1138 and B1139 (`docs/reference/spikes/`).

- `Target.loadConversionFacts?(): Promise<ConversionFacts>`: a hook like `loadBuildingFacts` (1.44.0), so a host loads the facts on first use and keeps them out of its start-up bundle. Not part of `TargetFacts`. The built-in targets set it as a property that is not enumerable and leave it out of a bundle built for a browser window, where it is `undefined`.
- `ConversionFacts`: `chunker`, `formats`, `run`, `save`, `standIns`, `bedrock` and `leftOut`. No Bedrock version, Chunker format name or console pattern lives outside a target: a host passes these on as arguments, and `tools/check-deps` fails such a literal in other sources (tests are free).
- `ChunkerReleaseFacts`: the pinned release of the converter (`tag`, `commit`, `asset`, `url`, the `hosts` a download touches, `size`, `sha256`, `licence`, `copyright`, `minJava`, `mainClass`). The hash is the one measured on the downloaded asset; the release page's own digest is read once before a release ships it (verify at implementation).
- `ConversionFormatFacts` and `ConversionFormat` (`format`, the name Chunker's `-f` takes, and `name`, the one a dialog shows): `java` (the format the target's worlds are read and written as), `javaIsOwn`, `copyFixes` (`ConversionCopyFix`: `prune_unfinished_chunks`, `stand_in_blocks`), `upgradeAfterWrite`, the paired `bedrock`, `olderJava` (65) and `olderBedrock` (57) oldest first, and `input`. On the newer built-in target the format is the release before it: its worlds are read with both fixes and a result is opened once by its own game.
- `ChunkerRunFacts`: `settings` (every `-c` key with its value), `clearedEnvironment`, `settingsFileSuffix`, `catchAll` and `everyState` (the words of a block mapping), `skippedStatuses` (the nine chunk statuses Chunker does not convert), `console` (`ChunkerConsoleFacts`: each line as the source of a regular expression: `firstLine`, `progress`, `compactionStart`, `compactionEnd`, the four `missing` forms, `lastLine`, `failed`, `outOfMemory`, `ignored`), `exit` (`done`, `failed`, `stopped`), `heap` (megabytes by the world's size and the computer's memory), `freeSpaceFactor`, `everyChunkLimit` and `sampleSize`.
- `ConversionSaveFacts`, the handover facts for any feature that hands a world from one target to another: `statusKey`, `biomeStorage` (`cells` or `blocks`), `remakesOlderBiomes`, `chunkerDataVersion` and `dataVersion`. The two built-in targets differ in the first three.
- `ConversionStandInFacts`: `blocks` (`ConversionBlockStandIn`: `to` and the `states` that pass through by name; the 25 blocks the newer built-in target has and the format's release lacks, none on the other), `unknownBlock` and `unknownItem` for a mod the host does not know.
- `BedrockFacts`: the paired `version`, `storageVersions`, the names in `level.dat` (`level`), `dimensions`, `sections`, the record `tags`, `chunkVersions`, the `subChunk` layout, the text `keys`, `paletteVersions` and `paletteVersion`, `biomeIds` (62 pairs), `biomesWithoutId`, `fallbackBiome` and `loadBlockTables()`.
- `BedrockBlockTables`, `BedrockBlockState` and `BedrockBlockEntityKind`: the shape of the measured tables for single structures (`toBedrock`: a Java state to a Bedrock name with typed states and an optional second layer; `toJava`: a Bedrock state key to the Java state that came back; `blockEntityKinds`). Both built-in targets give empty tables until they are measured (plan brief B1143).
- `ConversionLeftOutFacts`: `player` (`ConversionPlayerLoss`), `blockEntity` (`ConversionBlockEntityLoss`), `never` (`ConversionNeverCarried`), `carriedEntities`, `countedAsAir` and `becomeAir`.

## 1.45.0 — 2026-12-09

Copy a building, the place facts where a lowering can read them (ADR 0145 A3; plan brief B1121 of `PLAN-copy-a-building.md`). `API_VERSION` is `1.45.0`. Additive and `@experimental`: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `TargetFacts.placeTemplate?: PlaceTemplateFacts`: the facts of 1.44.0's `BuildingFacts.placeTemplate` (`maxChunksPerForceload`, `entriesPerPart`, `needsLoadedChunks`, `rotations`, `mirrors`), given as plain target facts. A kind's `lower(element, target)` sees `TargetFacts` only, a host may hand it a copy without hooks, and the built-in targets leave `Target.loadBuildingFacts` out of a bundle built for a browser window, so a building's functions could not be written from the hook. Both built-in targets set the member to the values their building facts hold (a target test pins the two together); `msm:building`'s lowering in `@msm/plugin-structures` reads it and has no fallback, so a target without it cannot lower a building. No new type.
- Convert a world's plan (`PLAN-world-converter.md`) named 1.45.0 for its own facts; it now takes the next free version.

## 1.44.0 — 2026-12-09

Copy a building, the facts (ADR 0145 D8 as amended by A1, A3 and A4; plan brief B1115 of `PLAN-copy-a-building.md`). `API_VERSION` is `1.44.0`. Additive and `@experimental`: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`. Facts only: nothing reads them yet, so no output changes. Both built-in targets give them, measured on each target's own dedicated server by `tools/measure-building-facts` (the folder layouts, the fields a write changes and `place template` by the B1112 spike, `docs/reference/spikes/b1112/`).

- `Target.loadBuildingFacts?(): Promise<BuildingFacts>`: a hook like `loadJavaProject` (1.24.0), so a host loads the tables on first use and keeps them out of its start-up bundle. Not part of `TargetFacts`. The built-in targets set it as a property that is not enumerable (a copy of a target's facts does not carry it) and leave it out of a bundle built for a browser window, where it is `undefined`.
- `BuildingFacts`: `legacyBlocks`, `legacyNamedStates`, `renames`, `save`, `placeTemplate` and `buildingBlocks`. A block state is written `minecraft:name[key=value,...]` with every property of the block, sorted by key; a block without properties is its bare name.
- `LegacyBlockFacts`: `table` (`"<id>:<data>"` to a state for all 4,096 pairs; 4,032 give a block, 1,581 distinct states, a pair the game has no block for is `minecraft:air`; `84:1`, a jukebox with a record, is the one pair the two built-in targets differ at), `blockEntityCases` (a list of `LegacyBlockEntityCase`: `ids`, the deciding `fields`, `states` keyed `<data>|<values>` or `*|<values>`, and `properties?` for a number that becomes a property; six cases: the bed by `color`, the skull by `SkullType` with `Rot` as its `rotation`, the flower pot by `Item` and `Data` (the 21 pairs that hold something), the standing and the wall banner by `Base`, the note block by `note` and `powered`) and `blockEntityIds` (48 old ids, with and without a namespace, each a `LegacyBlockEntityFacts`: today's `id` or `null`, `fields?` (old field names to today's, `null` for one that went into the block's state) and `forms` (every field asked about as a `LegacyBlockEntityField`: `from` and `to` as SNBT, `state?` when the field changed the block)). The shapes of `table`, `blockEntityCases`, `id` and `fields` are the ones `@msm/plugin-structures/formats` reads a legacy schematic through.
- `legacyNamedStates`: the 5,485 named states of the last release before the flattening to the target's states.
- `renames` (`BlockRename`: `from`, `to` or `null`, `lastDataVersion`): the names of every release since the flattening that the target's game takes for another block. Six on both targets: `sign`, `wall_sign` and `stone_slab` (last 1631), `grass_path` (2586), `grass` (3578) and `chain` (4440).
- `BuildingSaveFacts`: `folders` (`current`, `older` and `bukkit`, each a `SaveFolderLayout` of `SaveDimensionFolders` by dimension id: `region`, `entities`, `poi` and `worldSuffix?`; the `bukkit` layout is not measured, verify at implementation), `oldestDataVersion` (2844), `statusKey` (the two built-in targets differ), `fullStatus`, `heightmaps` and `write` (`SaveWriteFacts`: the keys removed from every section and from the chunk, the bytes set in the chunk and in a points of interest section, the lists replaced, and what the game writes in every block entity).
- `PlaceTemplateFacts`: `maxChunksPerForceload` (256), `entriesPerPart` (50,000), `needsLoadedChunks` (true), `rotations` and `mirrors` as `HorizontalMap`s about the template's origin.
- `BuildingBlockFacts`: `blocks` (the full blocks a building made by colour may use) and `leftOut` (every other full block with its `BuildingBlockLeftOutReason`: `block_entity`, `glows`, `falls`, `needs_support`, `burns_out` or `not_obtainable`).

## 1.43.0 — 2026-12-08

Rules on Paper, the command forms of the Rules' function route (ADR 0144 D2 and D12; plan brief B1098 of `PLAN-rules-on-paper.md`). `API_VERSION` is `1.43.0`. Additive and `@experimental`: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`. Every form is filled on both built-in targets, walked down each target's vendored command tree and accepted by the offline function checker; none has yet been run on a server (verify at implementation: the B1096 spike and B1105's parity run them). Facts only: no lowering reads them yet, so no output changes; by the user's word of 2026-12-08 ("for now use paper for whatever fabric cant do") they are for the Paper host and vanilla-only exports, and Fabric keeps today's event route for Rules.

- `CommandFormName` gains thirteen forms, also named together as the new `FunctionRouteCommandFormName` (`@experimental`): `damage` (one entity, by half hearts), `xp_add_points` and `xp_add_levels` (a negative amount takes away), `weather` and `weather_for` (seconds written with `s`), `playsound` (a sound category as `<source>`, volume and pitch optional), `particle` (position, spread, speed and count), `ride_mount` and `ride_dismount`, `setblock_destroy` (a block removed with its drops), `if_block_run` (in the running dimension), and `if_predicate_run` and `unless_predicate_run` (a predicate, inline or a file, checked with no entity: a chance, the weather, the time of day; `unless` for a condition's "not").
- The other steps and conditions of D2's function table use earlier forms (`give`, `clear`, `tellraw`, `title_title`, `actionbar`, `effect_give`, `effect_clear`, `setblock`, `summon`, `summon_item`, `loot_*`, `place_*`, `set_fire`, the `bossbar_*`, `score_*`, `team_*` and `worldborder_*` forms, `random_value` with `store_result_score_run`, `as_run`, `at_run`, `as_at_run`, `as_at_if_predicate_run`, `if_entity_run`, `if_items_run`, `if_score_run` and `unless_score_run`). On both targets an inline predicate is keyed by `type`, and a `minecraft:time_check` names its world clock (`clock`); without it the checker refuses the line.

## 1.42.0 — 2026-12-08

Redstone part 2, the facts part 2: the B1076 spike's push sweep and numbers as structured facts (ADR 0138 Part 2; plan brief B1083 of `PLAN-redstone-2.md` (folded into ADR 0138 Part 2 and deleted at B1088); `docs/reference/spikes/b1076/`). `API_VERSION` is `1.42.0`. Additive and `@experimental`: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`. Ids and measured values only; every id is found in each target's vendored block registry by its test.

- `RedstonePistonFacts.sweep?: RedstonePushSweepFacts`: how a piston treats every block of the registry, measured on the game (R30): `tried` (1286 on 26.3, 1311 on 26.4), `notTried`, `breaks` and `stays` (a block not named moves), `notPulled`, `notSticky`, `pops` (`RedstoneSweepPops`: `pull`, `slimePull`) and `project` (by MSM block type, plus `container` and `machine`, a `RedstoneProjectPushFacts` of `push`, `pull` and `slimePull`); `RedstonePushOutcome` (`moves`, `breaks`, `stays`), `RedstonePullOutcome` (`moves`, `stays`, `pops`). The lists differ between the targets where the game does: 26.4's new blocks, and brown and red mushrooms popping on a pull only on 26.3.
- `RedstonePriorityFacts.rules?` (`RedstonePriorityRule`: `part?`, `when` as `RedstonePriorityCondition` `facing_diode`, `turning_on` or `otherwise`, `priority`): the diodes' tick priorities as rules (R34); `note` corrected.
- `RedstoneTorchBurnoutFacts.windowTicks?` (60) and `relightsBySelf?` (true); `recovery` corrected: a burnt-out torch lights again by itself 160 ticks after the off that burnt it out, if its block is unpowered, and neighbour changes do not light it earlier (R33).
- `RedstoneStickingFacts`: `immovableInTheWayStopsPush?`, `structureCountsTowardLimit?`, `breakingBlocksCount?`, `blockedByMovingBlockRetries?`, `pullDragsRetractedPistons?` (R27 to R29).
- `RedstoneQuasiConnectivityFacts`: `parts` now `dispenser`, `dropper` and `piston` (R26); `wokenBy?` and `notWokenBy?` (`RedstoneQuasiWakeCause`, eight causes) and `headPassesUpdates?` (R25).
- `RedstoneAttachedFacts.outcomes?` (by `RedstoneAttachedKind`, fifteen kinds, a `RedstoneAttachedKindFacts` of `blocks` and `places`: by `RedstoneAttachedPlace` `top`, `side`, `bottom`, `front` or `hanging_below`, by `RedstoneAttachedCarrier` `block`, `slime_block` or `honey_block`, a `RedstoneAttachedOutcome` `drops`, `breaks`, `moves`, `stays` or `stops_push`) and `honeyHoldsParts?` (false on 26.3, true on 26.4), from the `attached` traces (R31).
- `RedstoneFacts.fluidFlow?: RedstoneFluidFlowFacts` (`water` and `lava` as `RedstoneFluidSpreadFacts`, `phase`, `after`, `infiniteWater`, `waterloggedAreSources`, `washesAway`, `stops`; R36), `things?: RedstoneThingFacts` (items, arrows, mobs, TNT and lightning timings and `itemsPress`; R37) and `vibrations?: RedstoneVibrationFacts` (`range` 8, `calibratedRange` 16, `powerByDistance`, the active and cooldown ticks, `heard` and `notHeard` as `RedstoneChangeCause`; R38). Declared for B1082 and B1084, which run them.

## 1.41.0 — 2026-12-08

Redstone part 2, the facts part 1: the sticking and quasi-connectivity facts the B900 spike measured, as structured facts for the engine (ADR 0138 Part 2 D7, D8, D10 and D16; plan brief B1078 of `PLAN-redstone-2.md` (folded into ADR 0138 Part 2 and deleted at B1088)). `API_VERSION` is `1.41.0`. Additive and `@experimental`: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`. Ids and measured values only; the same on both built-in targets (B900 found no difference here). Part 2 (B1083) adds the B1076 spike's sweep and numbers.

- `RedstonePistonFacts.sticking?: RedstoneStickingFacts`: `blocks` (`honey_block`, `slime_block`), `notTogether` (`[['honey_block', 'slime_block']]`), `immovableNeighbourStopsPush` (false) and `pullsGroundBelow` (true), R8's words (`piston_sticking`, `piston_sticking_air`) made structured.
- `RedstonePistonFacts.sticky` (the words) stays, marked `@deprecated` in its JSDoc: use `sticking`.
- `RedstoneQuasiConnectivityFacts.parts?` (the part families that have it: `piston`; droppers, dispensers and the crafter left out until measured) and `wakesOn?` (`RedstoneQuasiConnectivityWake`: `neighbour_update`, from the `piston_qc` and `order_bud` traces).
- `RedstoneFacts.attached?: RedstoneAttachedFacts` (`parts`, by part family a `RedstoneAttachedPartFacts`: `faces` as `RedstoneAttachedFace` `top`, `side` or `bottom`, `drops`, `dropsAfterTicks`), declared with what the `conductors_lever` trace of `fixtures/redstone-parity/` shows on both targets: a lever on a piston's side and dust on its top drop in the tick the piston starts moving (0 ticks). The other families come with the B1076 spike's R31.

## 1.40.0 — 2026-12-07

The World designer's Nether, End and sea facts (ADR 0139 D23 as amended after the spike; plan brief B1032, from the B1030 spike's "The drafted facts"). `API_VERSION` is `1.40.0`. Additive and `@experimental`: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`. Ids and measured numbers only, no vanilla file; every id is found in each target's vendored registries by its test; the values are the same on both built-in targets.

- `WorldDesignerFacts.minecraftLand.seaThresholds: DesignerSeaThresholds` (`deepOcean` -0.455, `ocean` -0.19, `coast` -0.11): the continentalness where vanilla's overworld lays deep ocean, ocean and coast (B1030 S29). A member of the already experimental `minecraftLand`, required: a target that fills `designer` fills it.
- `WorldDesignerFacts.nether?: NetherDesignerFacts`: `noiseSettings` (`minecraft:nether`), `dimensionType` (`minecraft:the_nether`), `biomeParameterList` (`minecraft:nether`), `biomes` (the five Nether biomes, sorted by id, with plain names), `carvers` (`minecraft:nether_cave`) and `climate` (`temperature` and `vegetation`, each a `DesignerClimateTable`: vanilla's Nether climate as the share below each value from -1 to 1 by 0.05, 41 pairs, B1030 S16).
- `WorldDesignerFacts.end?: EndDesignerFacts`: `noiseSettings` (`minecraft:end`), `dimensionType` (`minecraft:the_end`), `materialRule` (`minecraft:end`), `middleBiome` (`minecraft:the_end`), `outerBiomes` (the four outer End biomes, sorted by id, with plain names), `islands` (`minecraft:end/islands`), `slopedCheese` (`minecraft:end/sloped_cheese`), `middleRadius` 1024 (the middle biome stays inside it, observed in S20), `outerFrom` 1100 and `outerFull` 1500 (where the outer island term starts and reaches full weight).
- `DesignerSeaThresholds`, `DesignerNamedBiome` (`id`, `name`), `DesignerClimateTable`, `NetherDesignerFacts`, `EndDesignerFacts`.
- Not facts: the outer End biomes' `erosion` thresholds and MSM's own Nether climate table are constants of the lowering's recipe (B1034).

## 1.39.0 — 2026-12-07

The client facts (ADR 0142 D11 as amended after the spike; plan brief B1002, from the B1000 spike's "ClientFacts numbers"). `API_VERSION` is `1.39.0`. Additive and `@experimental`: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`. Numbers only, no vanilla file; filled alike on both built-in targets.

- `TargetFacts.client?: ClientFacts` with `screens`, `displays`, `fluidFog`, `heldItems`, `emitters` and `portalOverlay`.
- `ClientScreenFacts`: `maxSize` (256 by 256), `defaultSize` (176 by 166), `slotSize` 18, `playerInventory` (9 by 3 at (8, 84)) and `hotbar` (9 by 1 at (8, 142)) as `ClientSlotGridFacts`, `barSources` (`ClientScreenBarSource`: `progress`, `fuel`), `maxSlots` 54, `dataValues` (signed 16-bit, -32768 to 32767); `ClientScreenSize`.
- `ClientDisplayFacts`: `maxItems` 9 a block, `warnItemsInView` 200 (a Studio warning, not a limit).
- `ClientFluidFog`: `own` or `none`; `own` on both built-in targets.
- `ClientHeldItemFacts`: `aimPose` (`right` and `left` as `ClientArmRotation`, offsets in radians on the head's pitch and yaw: right x -π/2, y -0.1, z 0.1; left x -π/2, y 0.5, z -0.1) and `itemProperties` (`minecraft:using_item`, `minecraft:use_duration`, `minecraft:crossbow/pull`).
- `ClientEmitterFacts`: `maxPerTick` 250.
- `ClientPortalOverlayFacts`: `picture`, `sound` and `wobble` replaceable, and `curve` (`ClientPortalCurve`: up 0.0125 a tick, down 0.05 a tick, maximum 0.8).
- `JavaProjectInput.screens?` (added within 1.39.0, B1014b): the project's `msm:screen` definitions, so the eject's containers and machines open their own screens (ADR 0142 D2, D10).

## 1.38.0 — 2026-12-06

The World designer's facts (ADR 0139 D11; plan brief B921, from the B920 spike's S12). `API_VERSION` is `1.38.0`. Additive and `@experimental`: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`. Ids, classes and booleans only, no vanilla file; every id is found in each target's vendored registries by its test.

- `WorldgenFacts.designer?: WorldDesignerFacts`: `routerFields` (the noise router's eight fields), `cellCache` (`{ type }` or `null`: `minecraft:interpolated` on 26.3, `minecraft:upscale` on 26.4), `noiseSettingsFields` (the noise settings' top-level fields a design may write: no `default_block` on 26.4), `minecraftLand` (`noiseSettings`, `materialRule`, `families` `normal`, `large_biomes` and `amplified`, `climateNoises`, `shift`, `biomeParameterList`), `aquiferNoises` (`barrier`, `floodedness`, `spread`, `lava`), `oreVeinRules`, `bedrockFloorRule`, `carvers`, `biomes`, `structures` (`{ id, biomeTag }`, the biome tag a `has_structure` reference such as `#minecraft:has_structure/woodland_mansion`) and `ores` (by `DesignerOre`, each placed feature in vanilla's order with the configured feature it places).
- `MinecraftLandFamily`: the density function ids a family's router names (`finalDensity`, `preliminarySurfaceLevel`, `chunkSurfaceLevel`, `depth`, `continents`, `erosion`, `ridges`, `temperature`, `vegetation`; amplified shares the overworld's climate and ridges, large biomes the overworld's ridges).
- `DesignerBiome`: `id`, `kind` (`land`, `mountain`, `ocean`, `river`, `beach`, `cave`, from vanilla's biome tags), `climate` (`frozen` at a temperature of 0 or less, `cold` below 0.3, `temperate` below 0.95, `warm` above) and `dry` (no precipitation).
- `DesignerOre`: `coal`, `iron`, `copper`, `gold`, `redstone`, `lapis`, `diamond`, `emerald`.
- Filled on both built-in targets: 56 overworld biomes on 26.3 and 57 on 26.4 (`minecraft:ice_caves`, cave, frozen), 47 overworld structures (the Nether's and the End's five left out), the overworld ores (Nether ores left out).

## 1.37.0 — 2026-12-06

Paper as a second host of a target (ADR 0134 D1; Plan C's brief B782). `API_VERSION` is `1.37.0`. Version 1.28.0 was reserved for this brief while Plan C waited and was never used: the API had reached 1.36.0 by then, and a lower version cannot be published after a higher one, so the brief took the next free minor. Additive and `@experimental`: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `PaperFacts`: `api` (the Maven version of `io.papermc.paper:paper-api` the Paper runtime is compiled against, which names the server build and ends with `build.<minBuild>-stable`), `apiVersion` (the `api-version` of an exported `paper-plugin.yml`), `minBuild` (the pinned build: compiled against, downloaded by the host and by CI, the oldest the runtime accepts) and `sha256` (that build's server jar, compared before it is first run).
- `Target.paper?: PaperFacts`, beside `Target.fabric`: Paper is the same Minecraft version on another host, not a new target. Set on mc-26.3 (build 273, read from PaperMC's Fill service on 2026-12-06); mc-26.4 has none, because PaperMC builds no snapshots. Paper supports only the newest version, so a pinned build stays downloadable but gets no fixes a few weeks after the next release.

## 1.36.0 — 2026-12-06

Batch 4 of the Game and map Studio, redstone: B909's measured comparator readings (ADR 0138, accepted with findings at B912; plan brief B912, from the RL9 findings in `fixtures/redstone-parity/README.md`). `API_VERSION` is `1.36.0`; 1.28.0 stays reserved for Plan C's brief B782. Additive and `@experimental`: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `RedstoneComparatorFacts.shelf?: RedstoneShelfReading`: a shelf is read from its back only (`readFrom` `back`), one value a filled slot (`slotValues` `[1, 2, 4]`, summed), the stack's size changing nothing (`stackSizeCounts` `false`), with the readings measured (`measured`: 1, 3 and 7). Filled on both built-in targets.
- `RedstoneComparatorFacts.itemFrame?: RedstoneItemFrameReading`: an item frame is read only through a solid block (`where` `through_solid_block`) and only when it faces the comparator's own way (`frameFacing` `facing_comparator_way`); rotation 0 to 7 gives 1 to 8 (`byRotation`), an empty frame 0 (`empty`). Filled on both built-in targets.
- Both built-in targets drop the `stone` line of `comparator.otherBlocks` (the B900 spike's chest read through stone, not a reading of stone) and the shelf and item frame lines of `comparator.notRead` (now the two members above).

## 1.35.0 — 2026-12-06

Batch 4 of the Game and map Studio, redstone (ADR 0138, accepted with findings at B912; plan brief B901, from the B900 spike). `API_VERSION` is `1.35.0`; 1.28.0 stays reserved for Plan C's brief B782. Additive and `@experimental`: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `TargetFacts.redstone?: RedstoneFacts`: every number and block state property a signal engine reads, as the B900 spike measured them on a dedicated server of each built-in target (`docs/reference/spikes/b900/facts.json`, taken as it is but for what it did not measure): `phases` (`RedstonePhaseName`, the eleven phases of a game tick in order), `updateOrder` (`RedstoneUpdateOrderName`, `tick_state`), `timing` (`RedstoneTimingFacts`: delays and durations in game ticks), `priorities`, `torchBurnout`, `dust`, `strongPower`, `buttons`, `pistons` (push limit 12; `moves`, `breaks`, `willNotMove`, `sticky`), `quasiConnectivity`, `comparator` (`fillRule`, `fillMeasured` as `RedstoneFillMeasurement`s, `otherBlocks` as `RedstoneComparatorReading`s, `copperGolemStatue`, `notRead`), `plates`, `target`, `daylightDetector`, `parts` (34 `RedstonePartFamily`s, each `RedstonePartFacts`: block ids and the properties the engine reads) and `honeySupports` (`true` on 26.4 only). Block ids are without `minecraft:`. Left out, unmeasured (verify at implementation): the torch burnout window, quasi-connectivity of droppers and dispensers, the full list of conductors and the strong power of comparators, observers, buttons, plates and hooks.
- `GameRuleFacts.defaults?`: each vanilla game rule's value on a new world (`boolean` or a whole number), by its id, for every name of `vanillaNames`; measured on a fresh dedicated server of each built-in target (the vendored data holds no defaults).
- `ExampleProject.showroom?: ShowroomEntry`: makes an example of `minecraft:structure_template` a contraption of the host's Redstone showroom: `group` (`ShowroomGroupName`, seven), `sentence`, `parts` (`ShowroomPart`: `pos`, `name`, `explanation`), `steps` (`ShowroomStep`: `use`, `step_on`, `step_off`, `wait` with `ticks`, `set_time` with `time`), `expect?` (`ShowroomExpectation`: block state properties at a tick, for tests) and `startsAt?` (`ShowroomCamera`: `eye`, `yaw`, `pitch`); `ShowroomPos` is `[x, y, z]` in the template.

## 1.34.0 — 2026-12-05

Batch 3 of the Game and map Studio's facts (ADR 0132's amendment for batch 3; plan brief B881, from the B880 spike's K35 to K48). `API_VERSION` is `1.34.0`; 1.28.0 stays reserved for Plan C's brief B782. Additive: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`. Every name below is filled on both built-in targets and tied to each target's vendored command tree, mcdoc and the offline function checker.

- `CommandFormName` gains nine forms: `fill_replace`, `clear_all` (no count: takes every match), `effect_give_infinite`, `return_run`, `return_value`, `forceload_add_chunk`, `forceload_remove_chunk` (one chunk), `as_unless_items_run` and `storage_remove`. The spike's other lines use earlier forms: `place_template` (with and without its optional rotation, mirror, integrity and seed), `store_result_score_run`, `store_result_storage_run` and `score_number_format` with a `fixed` format.
- `CommandFragmentName` gains `flag_banner` (a dye colour's banner with the vanishing curse), `menu_item` (a carrot on a stick drawn as a compass, marked by a `custom_data` key) and `menu_item_predicate`.
- `DataFormName` gains the dialog parts `dialog_command_button` (`minecraft:run_command`), `dialog_choice_input` (`minecraft:single_option`), `dialog_choice_option` and `dialog_template_button` (`minecraft:dynamic/run_command`).
- `GameRuleFacts.forGames` lists `max_block_modifications` on both targets (its type is unchanged).

## 1.33.0 — 2026-12-04

Batch 2 of the Game and map Studio's facts (ADR 0132; plan brief B741, from the B740 spike's K22 to K32). `API_VERSION` is `1.33.0`; 1.28.0 stays reserved for Plan C's brief B782. Additive: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`. Every name below is filled on both built-in targets and tied to each target's vendored command tree, mcdoc and the offline function checker.

- `CommandFormName` gains fifteen forms: `data_merge_block`, `if_loaded_run`, `schedule_function`, `advancement_grant_only` (with an optional `[criterion]`), `advancement_revoke_from`, `worldborder_damage_amount`, `worldborder_damage_buffer`, `worldborder_warning_time` (seconds with the `s` suffix, as `worldborder_set_over_seconds`), `on_target_run`, `fill_outline`, `title_title`, `title_subtitle`, `summon_with_data`, `as_unless_entity_run` and `as_at_positioned_if_block_align_run`. `dialog_show` is unchanged: its `<dialog>` takes an inline dialog as well as an id.
- `CommandFragmentName` gains `command_block_entity`, `command_block_item` and `command_block_item_conditional` (K29: `id` is `minecraft:command_block` for all three blocks; `conditional` goes in `minecraft:block_state`).
- `DataFormName` gains `player_has_advancement` (`minecraft:type_specific/player`), `player_hurt_by_team`, `player_killed_by_projectile` (`#minecraft:is_projectile`, with `#`), `player_interacted_with_tagged` and `player_in_box`.
- `GameRuleFacts.forGames` lists four more rules on both targets: `command_blocks_work`, `max_command_sequence_length`, `max_entity_cramming` and `show_advancement_messages` (its type is unchanged).

## 1.32.0 — 2026-12-03

Dev mode's state handover (ADR 0137 D11; Plan E briefs B859 and B860). `API_VERSION` is `1.32.0`. Additive and `@experimental`: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `AppContributions.devState?: DevStateContribution` (`save(): Json`, `restore(value: Json): void`): what a plugin keeps in its own memory across a restart in dev mode (**Load a plugin I am building…**). The host calls `save` in the worker about to stop and `restore` in the one replacing it, each with a one-second deadline, and ignores a failure. Only dev mode calls them. It is not an app point: `AppPointName` and `APP_POINT_NAMES` are unchanged, it needs no capability or permission, and the worker's description says whether a plugin has it.
- Protocol 2: `AppSandboxMethod` gains `devState`, with `AppSandboxArgs.devState` (`[op: 'save' | 'restore', value: Json]`, no context) and `AppSandboxResults.devState` (`Json`).

## 1.31.0 — 2026-12-03

The app surface (ADR 0137 D2 to D5 and D13; Plan E brief B841, shaped by the B840 spike's S1, S5, S12 and T3). `API_VERSION` is `1.31.0`; 1.28.0 stays reserved for Plan C's brief B782. Types only, in new files under `src/app/`, plus four small helpers and some constants; no host code. Additive: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`. Every new member is `@experimental` (it may change in any minor until ADR 0137's close makes it stable); a third-party plugin that uses an app point lists it in its manifest's `experimental`.

**Stability tags (ADR 0137 D13).** Every exported declaration now carries `@stable` or `@experimental`; a member inside a declaration has its declaration's tag unless it carries its own (the members 1.31.0 adds to stable declarations are `@experimental`). The declarations of `target.ts` are not tagged in this release, since no brief of Plan E edits that file; they are stable. A stable member is not removed or narrowed before 2.0; a deprecated member keeps working, is marked `@deprecated` with its replacement and is reported as `plugin.deprecated-api`. This replaces "at least one minor" (ADR 0036 D1) for third-party-facing members.

The fifteen app points, all optional members of `PluginContributions` (which now extends `AppContributions`):

- `commands` (the existing point, grown): `Command.description?`, `words?`, `placement?` (`CommandPlacement`: `palette`, `menu:<name>`, `toolbar-more`, `element-menu`), `kinds?`; `run(context?: CommandContext)` may return a `CommandResult` (`changeset?`, `openView?`). The context is optional in the type so that commands written for earlier versions keep fitting; hosts pass it from 1.31.0.
- `shortcuts`: `ShortcutContribution` (`command`, `keys` such as `Mod+Shift+H`).
- `homeRows`: `HomeRow` (`title?`, `cards`), `HomeCard` (`title`, `sentence?`, `opens`, `picture?`), `HomeCardOpens` (`starter`, `example` or `command` and an id).
- `settingsPages`: `SettingsPage` (`id`, `title`, `sentence?`, `fields?` or `schema?` with `labels?` and `defaults?`), `SettingsField` and `SettingsFieldBase` (`boolean`, `number`, `string`, `choice`, `colour`).
- `studioLayouts`: `StudioLayout` (`kind`, `sections`), `LayoutSection`, `LayoutItem` (`LayoutField`, `LayoutGroup`, `LayoutNote`, `LayoutList`, `LayoutOneOf` with `LayoutShape`, `LayoutOptional`), `LayoutPartBase` (`help?`, `moreOptions?`, `shownWhen?`), `LayoutWidget` (`text`, `number`, `slider`, `toggle`, `choice`, `colour`, `thing`, `texture`), and the seven additions of spike S12: `LayoutCondition` (shown when: `equals`, `oneOf`, `present`, `all`, `any`, `not`), `LayoutChoices` and `LayoutChoice` (from a `list`, the target's `facts`, the project's `elements` of a kind or the element's own `data`), `LayoutOneOf` (one of several shapes), `LayoutList` (`newItem`, `min`, `max`, `rowLabel`), `LayoutDisplay` (`offset`, `ticks`, `unit`, `defaultLeftOut`, `emptyRemoves`), `LayoutOptional` (`template`) and `LayoutText` (`{id}`, `{namespace}`, `{name}`, `{/pointer}`).
- `studioSections`: `StudioSectionContribution` (`id`, `kind`, `title`, `help?`, `where?` `data` or `meta`, `items?` or `view?`).
- `views`: `ViewContribution` (`id`, `place`, `kind?`, `title`, `initialState?`, `render(input, context)`, `onEvent?(input, context)`), `ViewPlace` (`studio`, `section`, `panel`, `dialog`, `liveView`), `ViewRenderInput` (with `canvas(nodeId)`), `ViewEventInput`, `ViewEventResult`, `PluginCanvas`; the kit, version `VIEW_KIT_VERSION` 1: `ViewNode`, a tagged union of the 23 nodes (`ColumnNode`, `RowNode`, `SectionNode`, `HeadingNode`, `TextNode`, `NoticeNode`, `ButtonNode`, `ToggleNode`, `TextFieldNode`, `NumberFieldNode`, `SliderNode`, `SelectNode`, `ColourFieldNode`, `ThingPickerNode`, `TexturePickerNode`, `ListNode`, `TableNode`, `TabsNode`, `PictureNode`, `CanvasNode`, `LiveViewNode`, `MoreOptionsNode`, `LinkNode`), `VIEW_NODE_TYPES`, `ViewNodeType`, `ViewNodeBase`, `ViewFieldBase`, `ViewChoice`, `ViewListRow`, `ViewTableColumn`, `ViewTableRow`, `ViewTab`, `ViewTone`, `ViewGap`, `ViewEvent` (`click`, `change`), `ViewPatch` (`set`, `insert`, `remove` by path) and `ViewUpdate` (a whole tree or patches on a base revision). A tree is plain data with no functions; field values are held by the host.
- `liveViews`: `LiveViewContribution` (`kind`, `mode`, `view?`, `reason?`, `width?`, `height?`, `draw?`), `LiveViewMode` (`fromFiles`, `canvas`, `view`, `none`), `LiveViewDrawInput`.
- `fixes`: `FixContribution` (`code`, `sentence`, `button`, `fix(problem, context)`).
- `aiTools`: `AiToolContribution` (`name`, `description`, `input`, `run(input, context)`), `AiToolResult` (`data` or `changeset`).
- `themes`: `ThemeContribution` (`id`, `name`, `light`, `dark`), `ThemeColours`, `ThemeTokenName` and `THEME_TOKEN_NAMES` (the eight tokens).
- `tryItTools`: `TryItToolContribution` (`id`, `name`, `picture?`, `use(hit, context)`), `TryItHit`, `TryItPosition`, `TryItAction` (`place_block`, `break_block`, `summon`, `run_function`, `lightning`, `say`; the list is verified against `@msm/sim` by B856).
- `exportSteps`: `ExportStepContribution` (`id`, `kinds`, `step(input, context)`), `ExportStepInput`, `ExportStepResult` (`add?`, `replace?`, `problems?`).
- `hooks`: `HookContribution` (`id`, `on`, `kinds?`, `run(event, context)`), `HookName`, `HookEvent`, `HookResult` (`problems?`, `suggestions?`), `HookSuggestion`.
- `text`: `PluginLocale` (`language`, `strings`), `PluginLocaleFile`.
- `AppContributions`, `AppPointName`, `APP_POINT_NAMES`, `EXPERIMENTAL_POINTS` (all fifteen for now), `PluginDataFile` (the Tier 1 points a manifest's `data` file may hold).

What the app functions receive, and changes:

- `PluginContext` (`pluginId`, `target`, `settings`, `language`, `selection?`, `project`, `assets`, `storage`, `fetch`, `pickFile`, `saveFile`, `copyText`, `text`), each part documented with its permission; `CommandContext` (`elementId?`); `PluginSelection`; `ProjectReader` (`info`, `list`, `get`, `problems`) with `ProjectInfo`, `ElementSummary`, `ElementQuery`; `AssetReader` (`list`, `read`) with `AssetSummary`; `PluginStorage` (`get`, `set`, `remove`, `keys`) with `StorageScope` (`app`, `project`); `PluginFetchRequest`, `PluginFetchResponse`; `PickFileOptions`, `SaveFileOptions`; paging by `PageRequest` (`after?`, `limit?` up to 100) and `Page<T>` (`items`, `next`, `total`), never the whole project in one message (S5).
- `Changeset` (`title`, `changes`) and `ChangeSetChange`: `AddElementChange`, `SetValueChange`, `UnsetValueChange`, `RenameElementChange`, `RemoveElementChange`, `WriteAssetChange`, `RemoveAssetChange`; `ChangePath`, `ChangeWhere` (`data` or the plugin's own `meta` bag).
- `ElementMeta.plugins?: Record<string, JsonObject>`: plugins' own bags on an element.

Permissions, the manifest and the protocol:

- `PluginPermissionCode` and `PLUGIN_PERMISSION_CODES` (the nine of D4), `NetworkPermission` (`code`, `hosts`), `PluginPermission`, `POINT_PERMISSIONS` (`aiTools` needs `ai:tools`, `exportSteps` `game:hooks`), `PluginCallErrorCode` (`plugin.permission-denied`, `plugin.change-not-asked`, `plugin.timeout`, `plugin.too-large`, `plugin.bad-request`, `plugin.unavailable`, `plugin.deprecated-api`, `plugin.experimental-not-declared`), `APP_PLUGIN_LIMITS` and `APP_PLUGIN_DEADLINES_MS` (D3, D4, D7 and the briefs' numbers).
- `PluginManifestV1`, `PluginManifestV2` (`permissions?`, `experimental?`, `viewKit?`, `locales?`, `data?`), `PluginManifest`, `PluginManifestBase`, `PluginCapabilityName`, `ContentCapability`, `CONTENT_CAPABILITIES`, `MANIFEST_VERSION` (2), `MANIFEST_LIMITS`, `RESERVED_PLUGIN_NAMESPACES`, `ManifestProblem`, `ManifestValidation`, and two helpers without dependencies: `validateManifest(json)` (either version; version 1 exactly as the app's schema, refusing unknown fields and normalising `name`, `apiVersion` and `schemas` the same way) and `isPermittedHost(host)`.
- Protocol 2 (`SANDBOX_PROTOCOL_VERSION` 2): `AppSandboxMethod` (`command`, `render`, `viewEvent`, `fix`, `aiTool`, `tryItTool`, `exportStep`, `hook`, `liveViewDraw`), `AppSandboxArgs`, `AppSandboxResults`, `AppSandboxRequest`, `AppSandboxResponse`, `CallContextData` (with the user action's `action` token), `ViewRenderData`; worker-to-host calls `HostCallName` (`project.*`, `assets.*`, `storage.*`, `network.fetch`, `files.pick`, `files.save`, `clipboard.copyText`), `HostCallArgs`, `HostCallResults`, `HostCall`, `HostCallAnswer`, `HOST_CALL_PERMISSIONS`; `CanvasHandover`; `HeartbeatPing` and `HeartbeatPong`; `AppHostMessage`, `AppWorkerMessage`. The content methods of protocol 1 are unchanged.

### Migration from 1.30.0

None for plugins: every new member is optional, and a `Command` written for 1.30.0 (no argument, returning nothing) still fits. A host that calls `Command.run` passes the context when it has one. A host that reads `PluginContributions` sees fifteen more optional fields.

## 1.30.0 — 2026-11-25

The vanilla files that changed (ADR 0136 D11; Plan D brief B823). `API_VERSION` is `1.30.0`. 1.28.0 stays reserved for Plan C's brief B782. Additive: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `TargetChangeSet.vanillaFiles?: VanillaFileChanges` (`from`, `to`, `refs` with the Minecraft version of each end, `leftOut`, `added`, `removed`, `moved` from the older path to the newer, `changed`): Minecraft's own data and resource pack files that changed since the previous target, paths and the kind of change only, never contents. Structure templates are left out (`leftOut`), since every one changes with the data version in every release. A host compares a mod's lowered `OutputFile.path`s with the lists to say "Minecraft changed this one too".
- `mc-26.4`'s change set carries the list from `mc-26.3` (written by `tools/diff-targets` from the file indexes `tools/sync-mcmeta` now vendors as `vendor/mcmeta/files.json`).

### Migration from 1.29.0

None for plugins: the new member is optional.

## 1.29.0 — 2026-11-25

Change sets and migration detail (ADR 0136 D2, D3 and D7; Plan D brief B812), shaped by the B810 spike (`docs/reference/spikes/b810/README.md`, "Shapes for B811 and B812", V11, V13 and V19). `API_VERSION` is `1.29.0`. **1.28.0 is skipped here**: it is reserved for Plan C's brief B782, which has not run; B782 takes the next free minor when it runs. Additive: plugins declaring `^1.0.0` load unchanged, built-in plugins keep declaring `^1.0.0`, and the `Target.migrateFrom` contract is unchanged.

- `Target.previous?: string`: the id of the target this one follows. A built-in target's `previous` names a built-in target, and following it never loops (`packages/targets/all/test/targets.test.ts`).
- `TargetFacts.changes?: TargetChangeSet` (`from`, `to`, `refs` with `TargetChangeRefs` `mcdoc` and `mcmeta` for both ends, `changes`, `additions` as counts by kind and registry). `TargetChange`: `id` (`${area}:${subject}`, `#${field}` for a field), `area` (`TargetChangeArea`), `what` (`TargetChangeWhat`), `registry?`, `subject`, `field?`, `from?`, `to?`, `stillIn?`, `handling` (`TargetChangeHandling`: `auto`, `manual`, `none`), `source` (`TargetChangeSource`), `candidate?` (`TargetChangeCandidate`: `kind`, `to`, `name`, `shape`, `ambiguous?`), and the curated `sentence?`, `hint?` and `inGameCheck?`.
- `MigrationChange.details?: MigrationDetail[]`: what a step did inside the element (`op`, `MigrationDetailOp`: `rename-id`, `drop`, `move`, `set`; `path` as an RFC 6901 pointer; `from?`, the pointer before a `move`; `before?`; `after?`; `changeId`; `sentence?`). A host maps problem paths through them, so a moved value is not reported as new.
- `MigrationReport.inGameChecks?: MigrationInGameCheck[]` (`changeId`, `check`, `elementIds?`) and `MigrationReport.reverses?: MigrationReverse[]` (`elementId`, `path`, `value`, `afterHash`): every dropped value, kept so moving back can put it again.
- Both built-in targets: `mc-26.4` sets `previous: 'mc-26.3'`; no target sets `changes` yet (the shared migration engine, B813, writes them).

### Migration from 1.27.0

None for plugins: every new member is optional. A hook may keep returning reports without `details`, `inGameChecks` or `reverses`.

## 1.27.0 — 2026-11-23

The community game types' facts (ADR 0132, Plan A brief B723), every value measured on a dedicated server of both built-in targets by the B720 spike (`docs/reference/spikes/b720/README.md`). `API_VERSION` is `1.27.0`. Additive: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `ProjectStarter.game?: StarterGameInfo` (`category: GameCategory`, `players: [min, max]`) lists a starter in the host's catalogue of game types. `GameCategory` is `survival`, `battle`, `team`, `minigame`, `party`, `chase`, `creative`, `course` or `economy`.
- `ScoreboardFacts.teamCriteria?` (`killedByTeam`, `teamkill`, each followed by `.<colour>`) and `customStatCriteria?` (the four custom statistics whose timing is known); both built-in targets' `criteria` grow by `deathCount`, `totalKillCount` and `trigger`.
- `GameRuleFacts.forGames?`: the vanilla game rules the game types set (`block_drops`, `immediate_respawn`, `keep_inventory`, `natural_health_regeneration`, `pvp`, `show_death_messages`, `spawn_mobs`, `spawn_monsters`).
- `CommandFormName` gains 37 names (`attribute_base_set` to `summon_trader`, listed on the type) and `CommandFacts.fragments?: Readonly<Record<CommandFragmentName, string>>` (`trade_offer`, `trade_offer_two`, `lodestone_tracker_modifier`), the text a game type puts into a form's placeholder.
- `TargetFacts.dataForms?: Readonly<Record<DataFormName, Json>>`: the JSON forms the game types write (`entity_is_type`, `player_killed_entity`, `consume_item_with_data`, `player_head_of_this`); a JSON string whose whole text is `<name>` is a placeholder.

### Migration from 1.26.0

None for plugins: every new member is optional. A target typed against 1.27.0 that lists `forms` lists the new names too.

## 1.26.0 — 2026-11-23

Every command line of the game kits and of Rules for games as a target fact (ADR 0113 D8, the follow-up its findings named). `API_VERSION` is `1.26.0`. Additive: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `CommandFormName` gains 31 names. Five are the forms Rules wrote from its own fallbacks: `if_entity`, `if_score_run`, `set_world_spawn`, `spawn_point` and `set_fire`. The rest are the lines the game kits wrote as plain text: `run_function`, `tag_add`, `tag_remove`, `kill`, `in_run`, `as_run`, `as_at_if_predicate_run`, `unless_storage_run`, `storage_set_value`, `unless_score_run`, `if_score_if_score_run`, `in_if_block_run`, `store_result_score_run`, `score_remove`, `setblock`, `summon`, `teleport`, `game_mode`, `default_game_mode`, `difficulty`, `game_rule`, `give`, `item_replace_entity`, `effect_give`, `tellraw` and `dialog_show`.
- Both built-in targets list every name in `CommandFacts.forms`, with the same text on both.

### Migration from 1.25.0

None for plugins: `forms` stays optional and a plugin that reads a form handles its absence. A target typed against 1.26.0 that lists `forms` lists the new names too.

## 1.25.0 — 2026-11-23

The dye colour values (ADR 0121 D5, measured by the B619 spike). `API_VERSION` is `1.25.0`. Additive: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `TargetFacts.dyes?: Readonly<Record<string, string>>`: the sixteen dyes, name (`white` ... `black`, the names of `BlockFacts.dyeColours`) to `#rrggbb` in lower case, the colour a banner or shield pattern layer is multiplied by. Measured on screen on both built-in targets, which draw the same values; the snapshot target has no accessor for them in the game's code, so the values are a fact rather than something read from the jar.

### Migration from 1.24.0

None. A plugin that reads `dyes` should declare `^1.25.0` or handle its absence.

## 1.24.0 — 2026-11-23

The Java project generator loaded on first use (ADR 0126). `API_VERSION` is `1.24.0`. Additive: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `Target.loadJavaProject?(): Promise<JavaProjectGenerator>`: loads a target's Java generator when an eject needs it, so a host can keep the generator's code out of its start-up bundle (the built-in release target provides it through a dynamic `import()`). A host that ejects uses `Target.javaProject` when present and calls `loadJavaProject` otherwise; a target that sets both resolves to the same generator. A rejected promise is reported as `export.java-generation-failed` and nothing is written.
- `JavaProjectGenerator.generate` keeps its synchronous signature; `Target.javaProject` stays (not deprecated). `TargetFacts` has neither hook, so a plugin-facing function and a sandboxed third-party exporter never see them.

### Migration from 1.23.0

None for plugins. A host or test that reads `target.javaProject` to find or call the generator also reads `target.loadJavaProject` (the built-in release target now sets only `loadJavaProject`), and a host that strips a target's hooks before cloning its facts strips `loadJavaProject` too.

## 1.23.0 — 2026-11-23

Search data (ADR 0124 D5, D7, D13; the interface as corrected by the B650 spike). `API_VERSION` is `1.23.0`. Additive: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `PluginContributions.searchData?(): MaybePromise<PluginSearchData>`: a plugin's search data, called once when the host builds its search index rather than at start, so a built-in plugin keeps it in its own lazily loaded module (`searchData: () => import('./search').then((m) => m.SEARCH)`). Data only; a third-party plugin's call resolves through its sandbox.
- `PluginSearchData { vocabulary?; behaviours?; entries?; keywords?; questions? }`: `keywords` gives extra words for the plugin's own templates, starters and kinds by id, and `questions` gives `SearchQuestionHint`s for its own starters' questions by starter id and question id.
- `SearchVocabulary { words?; colours? }`, `SearchWordGroup { idea; same; near?; slang?; phrases?; misspellings?; vanillaIds? }`, `SearchColour { names; colour }` (`#rrggbb`, lower case).
- `SearchBehaviour { id; phrases; sentence; appliesTo; flows?; answers?; rule?; beside? }` with `SearchBehaviourSubject` (`'item' | 'block' | 'mob' | 'vehicle'`): what a made thing does, made by the flow itself, its answers, one Rules rule (`$thing` is the made thing) or one companion flow.
- `SearchEntryContribution { id; title; sentence; words?; opens }` with `SearchEntryOpensType` (`'starter' | 'template' | 'example' | 'kind' | 'command'`): an extra door to one of the plugin's own things. It has no `supports` function: its availability follows the thing it opens.
- `SearchQuestionHint { role?; words?; after?; never?; sameAs?; appliesWhen?; choiceWords? }`: how a flow's question may be answered from a query's words.
- `validateSearchContributions(input, own, limits?)`, `searchOwnThingsOf(contributions)`, `SearchOwnThings`, `SearchLimits`, `SearchValidation`: a pure check, never throwing, that the host and the sandbox both run. It returns a plain-data copy of the lines that pass and one `search.<check>` problem (RFC 6901 `path` into the search data) per dropped line: malformed, over a length or count limit, not plain JSON, a duplicate id, or naming something other than the plugin's own things (entries, keywords and hints always; behaviours for third-party plugins). Unknown fields are left out with a warning.
- `BUILT_IN_SEARCH_LIMITS` (3,000 lines, 300 behaviours, 300 entries) and `THIRD_PARTY_SEARCH_LIMITS` (500, 50, 50; behaviours name only the plugin's own starters); both: 64 strings in a list, 64 characters a word, phrase, title or id, 200 a sentence, 4,096 characters of JSON a value. A line is one word group, colour, keywords list or question hint.

### Migration from 1.22.0

None. A plugin that contributes search data should declare `^1.23.0`; a host older than 1.23.0 ignores `searchData`.

## 1.22.0 — 2026-11-23

The game kits' Creator group and target facts (ADR 0113 D8, measured by the B547 spike). `API_VERSION` is `1.22.0`. Additive: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `CreatorGroup` gains `'games'` (game kits such as a Skyblock, a one-block world or an arena). A host or plugin that switches over every group without a default case adds it.
- `TargetFacts.worlds?: WorldFacts { structurePlacements; voidBiome; floatingIslandsSettings; endLikeSettings?; fixedPlacementShape; firstJoinCriterion }` with `FixedPlacementShapeFacts { type; minPositions }`: the structure placement types (`minecraft:dimension_origin` among them), the void biome, the floating-island noise settings, how `minecraft:fixed_placement` lists its positions (at least one on the snapshot target, none needed on the release target) and the first-join advancement trigger (`minecraft:tick`). `endLikeSettings` is absent on both built-in targets until it is measured.
- `TargetFacts.scoreboard?: ScoreboardFacts { criteria; statTypes; displaySlots; renderTypes; numberFormats; teamColours; nameTagVisibility; collisionRules; deathMessageVisibility }`: what the team and objective kinds check against, the display slots including the 16 team-coloured sidebars.
- `CommandFacts.forms?: Readonly<Record<CommandFormName, string>>` with `CommandFormName` (49 names): the exact `team`, `scoreboard`, `bossbar`, `title` action bar, `worldborder`, `place`, `forceload`, `loot` and `random` lines the game kits write, as templates of literal words, `<required>` and `[optional]` placeholders.

### Migration from 1.21.0

None. A plugin that reads the new facts should declare `^1.22.0` and treat an absent value as "no facts to check against" (or, for `forms`, "cannot lower the game kits on this target"). A test that compares `CreatorGroup` with an exact union adds `'games'`.

## 1.21.0 — 2026-11-22

The live world generation preview's target fact (ADR 0119 D16). `API_VERSION` is `1.21.0`. Additive: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `WorldgenFacts.terrainPreview?: TerrainPreviewFacts { dataFolders; approximate }`: the `data/minecraft/` folders of the client jar whose JSON files the host caches locally for the preview (23 folders on both built-in targets: the worldgen registries the terrain, features, carvers and structures read, `dimension_type` and the five `tags/worldgen/` folders; no `dimension` folder, since vanilla's dimensions are inline in its world presets), and the parts the preview labels as approximate on the target.
- `TerrainPreviewApproximatePart` (`'biome_layout' | 'end'`): the End on both built-in targets, and the biome layout on the snapshot target, whose game code places biomes in a way its data files do not describe.

### Migration from 1.20.0

None. A plugin that reads `terrainPreview` should declare `^1.21.0` and treat an absent value as "no live map of vanilla files". The folders name where vanilla's files are in the user's own jar; a plugin never receives the files.

## 1.20.0 — 2026-11-22

Villager type, cauldron, command argument, game rule and statistic facts, and the vanilla block rules input of the Java project generator (ADR 0107 D6, ADR 0108 D6, ADR 0111 D2, D8, ADR 0112 D3). `API_VERSION` is `1.20.0`. Additive: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `EntityFacts.villagerTypes?: readonly string[]`: vanilla's villager type ids, bare and sorted (seven on both built-in targets).
- `BlockFacts.cauldrons?: readonly string[]`: vanilla's cauldron block ids, namespaced and sorted (the empty cauldron and its three filled forms), so a fluid's cauldron companion cannot take one.
- `CommandFacts.argumentTypes` gains 32 entries after the twelve of 1.17.0, in this order: `dimension`, `time`, `team_colour`, `hex_colour`, `rotation`, `angle`, `uuid`, `objective`, `score_holder`, `score_holders`, `item_predicate`, `block_predicate`, `effect`, `enchantment`, `biome`, `biome_or_tag`, `structure`, `structure_or_tag`, `entity_type`, `particle`, `game_mode`, `text_component`, `int_range`, `identifier`, `team`, `slot`, `nbt`, `message`, `dialog`, `loot_table`, `advancement`, `recipe`. A plugin that maps every argument type name to its own code must handle them or refuse them by name.
- `CommandArgumentFacts.keyOnly?: boolean`: true for the key types (`structure`, `structure_or_tag`, `advancement`, `recipe`), whose registries the game never sends to players, so the id is checked only when the command runs.
- `TargetFacts.gameRules?: GameRuleFacts { kinds; categories; vanillaNames }` with `GameRuleKindName` (`'boolean' | 'integer'`): the kinds and categories a project game rule may take and vanilla's own rule ids.
- `TargetFacts.stats?: StatFacts { formats; criterionPrefix; vanillaCustomStats }` with `StatFormatName` (`'default' | 'distance' | 'time'`): a statistic's formatters, its scoreboard criterion prefix (`minecraft.custom:`) and vanilla's own custom statistics.
- `JavaProjectInput.vanillaBlockRules?: DefinitionInput[]`: the project's `msm/<namespace>/vanilla_block_rules/*.json` definitions, in a stable order, for generators that register the pairs on vanilla blocks. Absent means the same as an empty array.
- `JavaProjectInput.villagerProfessions?`, `fluids?`, `villagerTypes?`, `gameRules?` and `stats?: DefinitionInput[]` (added 2026-11-22 within 1.20.0, B537): the project's `villager_profession`, `fluid`, `villager_type`, `game_rule` and `stat` definitions, in a stable order, for generators that eject them (ADR 0112 D3). Absent means the same as an empty array.

### Migration from 1.19.0

None for plugins that only read target facts. A plugin that reads the new facts should declare `^1.20.0` and treat an absent value as "no facts to check against". A plugin that switches over `CommandFacts.argumentTypes` names without a default case adds the 32 new names. A test that compares `JavaProjectInput` with an exact type adds `vanillaBlockRules?`, `villagerProfessions?`, `fluids?`, `villagerTypes?`, `gameRules?` and `stats?`.

## 1.19.0 — 2026-11-22

Block sound, vanilla pair and plant soil facts, and the data folder keys of the data kinds sweep 2 (ADR 0105 D5, ADR 0103 D5, ADR 0106 D1). `API_VERSION` is `1.19.0`. Additive: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `DataFolderKey` gains seven members (ADR 0106 D1; added with the kinds in B504): `decorated_pot_pattern`, `block_transformer`, `test_environment`, `test_instance`, `sulfur_cube_archetype`, `context_int_provider` and `context_float_provider` (`wolf_sound_variant` was already a key). Each built-in target maps them to the folder of the same name. A plugin that builds a `Record<DataFolderKey, string>` of its own (a test fixture, say) must add them.
- `BlockFacts` gains four optional fields: `soundTypes?: readonly string[]` (every vanilla block sound name of the target, bare and sorted; the names differ between targets), `soundModel?: 'sound_type' | 'block_sound_set'` (whether a block holds a fixed sound object or names an entry of the `block_sound_set` world registry, so a block's own sounds are built by the runtime or written as a data file by lowering), `vanillaPairs?: VanillaPairFacts` and `plantSoils?: PlantSoilFacts`.
- `BlockFacts.soundSetEvents?: Readonly<Record<string, SoundSetFacts>>` (added 2026-11-22 within 1.19.0) with `SoundSetFacts { break?; step?; place?; hit?; fall?; volume: number; pitch: number }`: each vanilla sound set's own namespaced sound event ids (an event the set leaves out is silent in vanilla too), volume and pitch, keyed by the bare names of `soundTypes`. Where the game reads only a block's own `block_sound_set` entry, lowering fills the events, volume and pitch a block's own sounds leave out from its `sound_type`'s set.
- `VanillaPairFacts { strip; flatten; till; wax; age }`, each a `Readonly<Record<string, string>>` from the namespaced id of the vanilla block used on to the block it turns into: what an axe strips, a shovel flattens, a hoe tills, honeycomb waxes and what ages into the next copper stage (an axe's wax-off and scrape are the reverse of `wax` and `age`). The validators warn when a project pair on a vanilla block replaces one.
- `PlantSoilFacts { cane; caneWater; cactus; cactusFlower; bamboo; bigDripleaf; smallDripleaf; notKelp; caveVines }`, each a namespaced block tag id without `#`: the tags vanilla's growing and climbing plants survive on (the default `soil` of a `column_plant` or `dripleaf`), the tag of blocks that count as water beside a cane, the cactus flower's support override, the blocks kelp may not stand on, and the tag naming vanilla's cave vine blocks.

### Migration from 1.18.0

None for plugins that only read target facts. A plugin that reads the new block facts should declare `^1.19.0` and treat an absent value as "no facts to check against". A plugin or test that writes a complete `Record<DataFolderKey, string>` adds the seven new keys.

## 1.18.0 — 2026-11-15

Dimension type, trader, profession and fluid facts, and the command and creative tab inputs of the Java project generator (ADR 0100 D5, ADR 0098 D5, ADR 0099 D4, ADR 0096 D6). `API_VERSION` is `1.18.0`. Additive: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `WorldgenFacts.dimensionHeight?: DimensionHeightFacts` with `DimensionHeightFacts { minY: number; maxY: number; step: number }`: the lowest `min_y` of a dimension type, its highest block y (`min_y + height - 1` may not pass it) and the step `min_y` and `height` are multiples of. The worldgen validators `worldgen.dimension-height-multiple` and `worldgen.dimension-height-range` read it.
- `WorldgenFacts.environmentAttributes?: readonly string[]`: every namespaced id of the game's `environment_attribute` registry, sorted, from the vendored registries. The Dimension Type Studio shows only these, and `worldgen.dimension-attribute-unknown` reports any other key of a dimension type's `attributes`.
- `EntityFacts` gains three optional fields (ADR 0098 D1, D2, D5): `tradeSounds?: TradeSoundFacts` with `TradeSoundFacts { yes: string; no: string; trading: string }` (vanilla's merchant sounds; `yes` is an `msm:trader`'s default `trade_sound`); `vanillaJobSites?: Readonly<Record<string, readonly string[]>>` (every vanilla block that already has a point of interest type, by point of interest type id, for the `entities.job-site-taken` refusal of a profession's `job_site`); `vanillaTradeSets?: Readonly<Record<string, VanillaTradeSetFacts>>` with `VanillaTradeSetFacts { trades: number; villagerOnlyTrades: number; villagerOnly: boolean }` (every vanilla trade set; `villagerOnly` marks sets with trades that carry a `merchant_predicate` on the villager's variant, which give a project trader no offer).
- `BlockFacts` gains two optional fields (ADR 0099 D4): `fluidModel?: 'two_fluids' | 'one_fluid'` (whether the game registers a liquid as a source and a flowing fluid or as one fluid; informational, for lowering's `flowing_` tag ids and the Fluid Studio's wording) and `fluidTags?: FluidTagFacts` with `FluidTagFacts { water: readonly string[]; lava: readonly string[] }` (the vanilla fluid tags a project fluid joins by `behaves_like`).
- `JavaProjectInput` gains two optional fields (ADR 0096 D6, added 2026-11-21 within 1.18.0): `commands?: DefinitionInput[]` (the `msm/<namespace>/command/*.json` definitions) and `creativeTabs?: DefinitionInput[]` (the `msm/<namespace>/creative_tab/*.json` definitions), each in a stable order and absent when the project has none. The `java-project` exporter has passed both since the vanilla parity batch (B457) as undeclared extra fields; they are now part of the contract, so a third-party generator can read them without a cast.

### Migration from 1.17.0

None. A plugin that reads `dimensionHeight`, `environmentAttributes`, the new entity facts or the fluid facts should declare `^1.18.0` and treat an absent value as "no facts to check against"; plugins written earlier ignore them. A Java project generator that reads `commands` or `creativeTabs` treats an absent value as an empty array.

## 1.17.0 — 2026-11-15

Vanilla's feature order, block type facts and command facts (ADR 0097 D1, ADR 0094 D12, ADR 0096 D6). `API_VERSION` is `1.17.0`. Additive: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `WorldgenFacts.vanillaFeatureOrder?: Readonly<Record<string, readonly string[]>>`: per decoration step name (a `featureSteps` entry), the namespaced ids of the vanilla placed features that step runs, in the order the game's feature sorter puts them. Ids only, vendored per target by `tools/sync-feature-order`. The worldgen validators warn when a project biome lists two of them against this order (`worldgen.vanilla-feature-order`), and the blocks-items validators when a biome addition adds one (`blocks-items.addition-vanilla-feature`).

- `BlockFacts` gains five optional fields: `bedRules?: Readonly<Record<string, string>>` (a bed's MSM rule name, `bed` or `straw_bed`, to the namespaced environment attribute id that rules it), `dyeColours?: readonly string[]` (the sixteen dye colour names in the game's order), `stemTags?: { soil: string; fruitSoil: string }` (the default block tags a stem grows on and its fruit grows onto), `modelTemplates?: readonly string[]` (the namespaced vanilla block model ids the block type lowerings name as parents) and `defaultTorchParticle?: string` (the particle type a torch shows when it names none).
- `CreatorGroup` gains `vehicles` (ADR 0091 D4): the Creator lists the vehicle flows under their own heading.
- `TargetFacts.commands?: CommandFacts` with `CommandFacts { vanillaNames: readonly string[]; argumentTypes: Readonly<Record<string, CommandArgumentFacts>> }` and `CommandArgumentFacts { parser: string; properties?: Readonly<Record<string, string>> }`: every vanilla root command literal (for the clash check of project commands), and the game's parser and fixed properties behind each of MSM's twelve command argument types (`integer`, `number`, `word`, `text`, `boolean`, `player`, `players`, `entity`, `position`, `block_position`, `item`, `block`).

### Migration from 1.16.0

None. A plugin that reads `vanillaFeatureOrder`, the new block facts or `commands` should declare `^1.17.0` and treat an absent value as "no facts to check against"; plugins written earlier ignore them.

## 1.16.0 — 2026-11-15

Control and vehicle facts (ADR 0088 D9, ADR 0090 D13). `API_VERSION` is `1.16.0`. Additive: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `TargetFacts.controls?: ControlFacts` with `ControlFacts { keyNames: readonly string[]; unboundKey: string; vanillaKeys: Readonly<Record<string, string>>; vanillaCombinations: readonly string[]; keyboardNamesByCode: readonly string[]; mouseNamesByCode: readonly string[]; runtimeKeys: RuntimeKeyFacts }` and `RuntimeKeyFacts { fire; second; horn; descend }`: the valid key names, the name of "no key", each vanilla control's default key, the vanilla controls pressed with a modifier (the debug combinations, which clash with no plain key), the key name of each keyboard code (USB HID usage ids) and mouse button code, and the default keys of the runtime's own vehicle controls.
- `TargetFacts.vehicles?: VehicleFacts` with `VehicleFacts { modes: readonly string[]; maxSpeed: number }`: the movement modes a vehicle may use and the highest `max_speed`, in blocks a tick.

### Migration from 1.15.0

None. A plugin that reads `controls` or `vehicles` should declare `^1.16.0` and treat an absent value as "no facts to check against"; plugins written earlier ignore them.

## 1.15.0 — 2026-11-14

Project expanders and test-in-game facts (ADR 0082 D9, ADR 0084 D10). `API_VERSION` is `1.15.0`. Additive: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `PluginContributions.projectExpanders?: ProjectExpander[]` with `ProjectExpander { id; kinds: readonly string[]; expand(input: ExpansionInput): MaybePromise<ExpansionResult> }`, `ExpansionInput { elements: readonly Element[]; target: TargetFacts }`, `ExpansionResult { patches: ElementPatch[]; problems: Problem[] }` and `ElementPatch { elementId; path: readonly (string | number)[]; value: Json; origin: ElementPatchOrigin }` (`ElementPatchOrigin { elementId; pointer }`): changes a plugin makes to copies of elements before lowering, validation, export and eject, never to the saved project.
- `TargetFacts.dev?: DevFacts` with `DevFacts { gameRules: DevGameRuleFacts; worldDataFolders: readonly string[] }` and `DevGameRuleFacts { advanceTime; advanceWeather; spawnMobs; keepInventory }`: the game rule ids a test world sets (without a namespace, as `/gamerule` takes them) and the data folders whose registries load with the world rather than on `/reload`.

### Migration from 1.14.0

None. A plugin that contributes expanders or reads `dev` should declare `^1.15.0`; a host older than 1.15.0 ignores `projectExpanders`, and an absent `dev` means "no facts to test with".

## 1.14.0 — 2026-11-14

Custom particle types (ADR 0080 D9). `API_VERSION` is `1.14.0`. Additive: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `TargetFacts.particles?: ParticleFacts` with `ParticleFacts { withOptions: readonly string[]; descriptionFolder: string; textureFolder: string }`: the namespaced vanilla particle types that take options (such as `minecraft:dust` or `minecraft:block`), the folder under `assets/<namespace>/` that holds particle description files, and the folder under the textures folder that holds particle pictures.
- `JavaProjectInput.particles?: DefinitionInput[]`: the project's particle definitions (`msm/<namespace>/particle/*.json`) for Java generators (ADR 0080 D11).

### Migration from 1.13.0

None. A plugin that reads the field should declare `^1.14.0` and treat an absent value as "no facts to check against"; plugins written earlier ignore it.

## 1.13.0 — 2026-11-14

Custom portal blocks (ADR 0077 D7). `API_VERSION` is `1.13.0`. Additive: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `BlockFacts.portal?: { ambientSound: string; travelSound: string; triggerSound: string; particle: string }`: the namespaced sound event ids a portal block plays while idle, when an entity travels and when an entity steps in, and the namespaced (option-less) particle type id it shows by default.

### Migration from 1.12.0

None. A plugin that reads the field should declare `^1.13.0` and treat an absent value as "no facts to check against"; plugins written earlier ignore it.

## 1.12.0 — 2026-11-14

Containers and machines (ADR 0074 D7, ADR 0075 D7). `API_VERSION` is `1.12.0`. Additive: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `BlockFacts.containerSounds?: { open: string; close: string }`: the namespaced sound event ids a container block plays by default when it opens and closes.
- `BlockFacts.machineRecipeTypes?: readonly string[]`: the namespaced vanilla recipe type ids a machine block may take in its `recipe_types`.

### Migration from 1.11.0

None. A plugin that reads either field should declare `^1.12.0` and treat an absent value as "no facts to check against"; plugins written earlier ignore them.

## 1.11.0 — 2026-11-14

Mob bodies, ranged attacks and mounts (ADR 0070 D7, ADR 0071 D4). `API_VERSION` is `1.11.0`. Additive: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `EntityFacts { projectileItems: readonly string[]; saddleTag: string }`: the namespaced vanilla item ids a ranged mob may fire as its projectile, and the namespaced entity type tag the vanilla saddle equips.
- `TargetFacts.entities?: EntityFacts` (and so `Target.entities?`). Optional; a target without it skips the checks that need it.

### Migration from 1.10.0

None. A plugin that reads `entities` should declare `^1.11.0` and treat an absent value as "no names to check against"; plugins written earlier ignore it.

## 1.10.0 — 2026-11-14

Block types and families (ADR 0067 D2, D9). `API_VERSION` is `1.10.0`. Additive: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `BlockFacts { setTypes: readonly string[]; woodTypes: readonly string[] }`: the block set type names a door, trapdoor, button or pressure plate takes (`set_type`) and the wood type names a fence gate takes (`wood_type`), in lower case. The names are MSM's; how each maps to a game constant is the runtime's concern.
- `TargetFacts.blocks?: BlockFacts`. Optional; a target without it skips the checks that need it.

### Migration from 1.9.0

None. A plugin that reads `blocks` should declare `^1.10.0` and treat an absent value as "no names to check against"; plugins written earlier ignore it.

## 1.9.0 — 2026-11-14

Potions and the data kinds sweep (ADRs 0063 D7 and 0064 D5). `API_VERSION` is `1.9.0`. Additive: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `DataFolderKey` gains seventeen keys: `'wolf_variant'`, `'cat_variant'`, `'pig_variant'`, `'cow_variant'`, `'chicken_variant'`, `'frog_variant'`, `'zombie_nautilus_variant'`, `'wolf_sound_variant'`, `'cat_sound_variant'`, `'pig_sound_variant'`, `'cow_sound_variant'`, `'chicken_sound_variant'`, `'instrument'`, `'enchantment_provider'`, `'trial_spawner'`, `'timeline'` and `'world_clock'`, so `Target.folders.data` has seventeen more required entries. `ResourceFolderKey` is unchanged.
- `JavaProjectInput.potions?: DefinitionInput[]`: the project's `msm/<namespace>/potion/*.json` definitions, in a stable order, for generators that register potions. Optional; absent means none.

### Migration from 1.8.0

A target (or a test fixture building a `Target`) must add the seventeen keys to `folders.data`, because `Record<DataFolderKey, string>` is exhaustive; each maps to the folder of the same name. A generator that reads `potions` should declare `^1.9.0` and treat an absent value as empty; generators written earlier ignore it.

## 1.8.0 — 2026-11-13

Additions to vanilla content (ADR 0060). `API_VERSION` is `1.8.0`. Additive: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `DataFolderKey` gains `'villager_trade'` and `'trade_set'`, so `Target.folders.data` has two more required entries.
- `JavaProjectInput.biomeAdditions?` and `lootAdditions?: DefinitionInput[]`: the project's `msm/<namespace>/biome_addition/*.json` and `loot_addition/*.json` definitions, in a stable order, for generators that emit the `BiomeModifications` calls and the loot table listener. Optional; absent means none.
- `ItemFacts.compostProviders?: Record<string, string>`: the compost chance as the editor shows it (`30%`) mapped to the vanilla `context_int_provider` id for the `minecraft:compostable` component. Optional.

### Migration from 1.7.0

A target (or a test fixture building a `Target`) must add `villager_trade` and `trade_set` to `folders.data`, because `Record<DataFolderKey, string>` is exhaustive; the vanilla names are `villager_trade` and `trade_set`. A generator that reads the new input fields should declare `^1.8.0` and treat absent values as empty; generators written earlier ignore them.

## 1.7.0 — 2026-11-13

Project sound events (ADR 0057). `API_VERSION` is `1.7.0`. Additive: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `JavaProjectInput.soundEvents?: string[]`: the namespaced sound event keys of the project's `assets/<namespace>/sounds.json` files, sorted, without the `minecraft` namespace, for generators that register sound events. Optional; absent means none.

### Migration from 1.6.0

None. A generator that reads `soundEvents` should declare `^1.7.0` and treat an absent value as empty; generators written earlier ignore the field.

## 1.6.0 — 2026-11-13

Status effects and throwables (ADRs 0055 and 0056). `API_VERSION` is `1.6.0`. Additive: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `JavaProjectInput.effects?: DefinitionInput[]`: the project's status effect definitions (`msm/<namespace>/effect/*.json`), in a stable order, for generators that emit mob effect classes. Optional; absent means none.
- `CreatorGroup` gains `'magic'`: the Creator lists the Status effect flow under "Magic".

### Migration from 1.5.0

None. A generator that reads `effects` should declare `^1.6.0` and treat an absent value as empty; generators written earlier ignore the field. A host older than 1.6.0 does not know the `magic` group: a plugin whose flow uses it should declare `^1.6.0`.

## 1.5.0 — 2026-11-07

Worlds in the Creator (ADR 0051). `API_VERSION` is `1.5.0`. Additive.

- `CreatorGroup` gains `'worlds'`: the Creator lists dimension flows under "Worlds".

### Migration from 1.4.0

None. A host older than 1.5.0 does not know the `worlds` group: a plugin whose flow uses it should declare `^1.5.0`.

## 1.4.0 — 2026-11-07

Sound files in starters (ADR 0049). `API_VERSION` is `1.4.0`. Additive: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `ItemFacts.vanillaTools?` with `VanillaToolStats` (`attackDamage`, `attackSpeed`, `durability`, `miningSpeed?`, `enchantability`): each vanilla tool's tooltip numbers by tier and type, for the Creator's Stats.
- `ItemFacts.dataPackComponents?: readonly string[]`: the data components whose value names a data pack registry entry (ADR 0050), for the `msm:components` validator.
- `AudioStarterParameter` (`type: 'audio'`, `default: null`, `maxBytes?` (absent means 8 388 608 bytes)): a sound the user picks, passed to `build` as an Ogg Vorbis `data:` URL string (`data:audio/ogg;base64,...`) or `null`. The host checks the Ogg signature, the Vorbis identification header and the size before passing it. A member of the `StarterParameter` union; the built-in Music disc flow reads it.

### Migration from 1.3.0

None. A host older than 1.4.0 does not know `audio` parameters: plugins that declare one should declare `^1.4.0`.

## 1.3.0 — 2026-11-06

Modpacks (ADR 0046). `API_VERSION` is `1.3.0`. Additive: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `ItemFacts.rangedPull?: RangedPullFacts` (`usingItem`, `bow` `{ useDuration, scale, thresholds }`, `crossbow` `{ pull, thresholds, chargeType, arrow, rocket }`): how vanilla's bow and crossbow item definitions show the pull, so custom ones animate the same way scaled by their draw speed.
- `FabricFacts.apiModrinth?: ModrinthFileFacts` (`versionId`, `fileName`, `url`, `sha1`, `sha512`, `size`): the target's Fabric API jar on Modrinth, which a modpack export lists as a download (ADR 0046 D7).

### Migration from 1.2.0

None.

## 1.2.0 — 2026-11-06

Gear, weapons and consumables (ADR 0044). `API_VERSION` is `1.2.0`. Additive: plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `ImageStarterParameter` (`type: 'image'`, `default: null`, `maxBytes?` (absent means 1 048 576 bytes), `maxSize?` (largest width and height in pixels)): a picture the user picks, passed to `build` as a PNG `data:` URL string or `null` in `BundleContext.values` (already a `Json`, so the `values` type is unchanged). The host checks the PNG signature, size and dimensions before passing it (ADR 0044 D7). It is a member of the `StarterParameter` union: the host's wizard renders it as a file picker (PNG only) with a thumbnail, and the built-in Painting flow reads it.

### Migration from 1.1.0

None. Hosts that switch over `StarterParameter['type']` must handle `'image'`; a starter declaring an image parameter must build a placeholder for `null`.

## 1.1.0 — 2026-11-06

Armour facts and the Creator (ADRs 0042, 0043). `API_VERSION` is `1.1.0`. Additive: every change is an optional field or a new type, so plugins declaring `^1.0.0` load unchanged and built-in plugins keep declaring `^1.0.0`.

- `TargetFacts.items?: ItemFacts` with `armorMaterials: readonly string[]`: the vanilla armour material names of the target (ADR 0042 D4). A target without it skips the checks that need it.
- `ProjectStarter.creator?: StarterCreatorInfo` (`group: CreatorGroup`, `blurb: string`; `CreatorGroup` is `'gear' | 'blocks' | 'food' | 'mobs' | 'scripts'`): lists the starter in the host's Creator as a guided flow (ADR 0043 D1).
- `SetStarterParameter` (`type: 'set'`, `choices`, `default: string[]`, `min?`): a parameter whose value is a subset of a fixed list, passed to `build` as a `string[]` in `BundleContext.values` (already a `Json`, so the `values` type is unchanged). It is a member of the `StarterParameter` union; the host's wizard renders it as a list of checkboxes.
- `ElementMeta.creator?: ElementCreatorMeta` (`flowId`, `setId`, `values`, `generatedId`): written by the host on elements the Creator made, kept through load and save by `@msm/core` (ADR 0043 D4).

### Migration from 1.0.0

None. Hosts that switch over `CreatorGroup` or over `StarterParameter['type']` must handle every member (`'set'` is new).

## 1.0.0 — 2026-11-06

The first stable API (ADR 0036). `API_VERSION` is `1.0.0`. Built-in plugins and `tools/new-plugin` declare `^1.0.0`. The package gains a publishable build (`tsup`: `dist/index.js` ES module, `dist/index.cjs`, `dist/index.d.ts`) and a tarball attached to every release.

### Compatibility policy

From 1.0.0 the package follows semver as plugin authors expect:

- 1.x releases only add optional fields and new contribution points. A plugin written for 1.0 keeps loading in every 1.x host.
- A change that removes or narrows anything (a member, a union, a parameter type, a return type a host relies on) is 2.0.0, with a migration note here.
- A deprecated member stays for at least one minor release and is marked `@deprecated` with its replacement.
- The host keeps the semver check: `registerPlugin` refuses a plugin whose `apiVersion` range excludes `API_VERSION` (`Plugin <id> requires plugin API <range>, but this build provides <version>`); for external plugins the manifest's `apiVersion` is checked before any plugin code runs (ADR 0035).

### Changes

- `MaybePromise<T>` (`T | Promise<T>`). `ElementKind.lower`, `ElementTemplate.data`, `ProjectStarter.build`, `ExampleProject.build` and `ProjectValidator.validate` return a `MaybePromise`, so a sandboxed plugin whose functions resolve through a worker can return a Promise. Built-ins keep returning values; hosts await every result. `@msm/core` adds `lowerProjectAsync`; the synchronous `lowerProject` reports a Promise result as `lowering.async-not-supported`.
- `TargetFacts`: the data fields of a target (`id`, `mcVersion`, `channel`, `java`, `packFormats`, `mcdocRef`, `mcmetaRef`, `folders`, `dataVersion`, `worldgen`, `fabric?`, `geckolib?`). `Target extends TargetFacts` adds the hooks `javaProject?` and `migrateFrom?`. Plugin-facing functions receive a `TargetFacts`: `ElementKind.lower(element, target)`, `ValidationInput.target`, `TemplateContext.target`, `BundleContext.target`. `ExporterInput.target` stays a full `Target`.
- `TargetFacts.channel: TargetChannel` (`'release' | 'snapshot'`, required): snapshot targets are shown with a badge and are never the default for new projects.
- `TemplateContext.target` and `BundleContext.target` (required): templates, starters and examples read target facts (for example `target.worldgen` or `target.geckolib`) instead of hard-coding a version.
- `supports?(target: TargetFacts): boolean` on `ElementTemplate`, `ProjectStarter` and `ExampleProject`: the host hides an entry that returns `false` for the project's target; an entry without it must work on every target.
- `ProjectStarter.parameters?: StarterParameter[]` and `BundleContext.values: Readonly<Record<string, Json>>` (required; every declared parameter present, defaults filled in by the host; empty for starters without parameters and for examples). `StarterParameter` is a union of `StringStarterParameter` (`pattern?`, `maxLength?`), `NumberStarterParameter` (`min?`, `max?`, `step?`), `BooleanStarterParameter`, `ColourStarterParameter` (`#rrggbb`) and `ChoiceStarterParameter` (`choices`), each with `id`, `label`, `description?`, `default` and `group?` (the wizard step, ADR 0040). `build` must be pure in `values` as it is in `namespace`.
- `ElementKind.defaultDataFor?: (target: TargetFacts) => MaybePromise<Json>` (optional, ADR 0036 D8): per-target starting data for kinds whose valid data differs between targets. When present the host uses it instead of `defaultData` for new elements, for `TemplateContext.kindDefault` and for starters.
- `WorldgenFacts.noiseSettingsDefaultBlock?: boolean` (optional, ADR 0036 D8): whether noise settings have the required `default_block` field; absent means `true`. The first target fact a `defaultDataFor` reads, so per-target data comes from facts and never from a version literal.
- `MigrationChange.data?: Json` (the element's new data; absent means informational) and `MigrationChange.kind?: 'update' | 'remove'`. `Target.migrateFrom` stays pure: it returns the report and never mutates the project; the host applies the changes as one undo step.
- Packaging: `exports` keeps pointing at `src/` inside the workspace (TypeScript project references and Vitest resolve the source); `publishConfig` points the packed package at `dist/` (`exports` with `import` and `require` conditions, `main`, `module`, `types`), with `files`, `repository`, `homepage` and `publishConfig.access: public`. `pnpm --filter @msm/plugin-api build` writes `dist/`; `pnpm --filter @msm/plugin-api pack:tarball` writes `dist/msm-plugin-api-<version>.tgz`.

### Migration from 0.8.0

- Declare `^1.0.0`. Plugins declaring `^0.8.0` no longer load, because `1.0.0` is outside a `^0.8.0` range.
- Code that calls `lower`, `data`, `build` or `validate` must await the result (or, where only built-ins can reach the call, handle a Promise explicitly). Implementations need no change: returning a value is still valid.
- A target must set `channel`.
- A function typed against `Target` that only reads data can take a `TargetFacts`; a `Target` is assignable to `TargetFacts`, so callers need no change.
- Hosts that build a `TemplateContext` or a `BundleContext` (the app, library tests, the `examples/` mirror) must pass `target`, and bundles must pass `values` (`{}` for starters without parameters and for examples).

## 0.8.0 — 2026-11-05

Gradle fact, Java project generator and the `typescript` output language (ADR 0034). `API_VERSION` is `0.8.0`. Built-in plugins and `tools/new-plugin` declare `^0.8.0`.

- `FabricFacts.gradle: string` (required): the Gradle version the ejected Java project's wrapper uses.
- `Target.javaProject?: JavaProjectGenerator` with `JavaProjectInput` (`modId`, `javaPackage`, `modClassName`, `blocks`, `items`, `entities`, `geckolib`), `DefinitionInput` (`id`, `path`, `definition`) and `GeneratedFile` (`path`, `contents`): the version-specific Java generator the `java-project` exporter calls. `generate` is pure and deterministic and may throw an `Error` naming the definition, which the exporter reports as `export.java-generation-failed`.
- `OutputFile.language` documents the value `typescript` (script sources the host checks and the content jar exporter transpiles) alongside `mcfunction`. No type change.

### Migration from 0.7.0

- Plugins only need the range change: declare `^0.8.0`. Plugins declaring `^0.7.0` no longer load, because `0.8.0` is outside a `^0.7.0` range (0.x minors are breaking under semver).
- A target that sets `fabric` must add `gradle`. `javaProject` is optional.

## 0.7.0 — 2026-11-05

GeckoLib target facts (ADR 0030). `API_VERSION` is `0.7.0`. Built-in plugins and `tools/new-plugin` declare `^0.7.0`.

- `GeckolibFacts` (`version`, `modId`, `dependency`, `fileName`, `url`, `sha512`, optional `modrinthVersionId`) and `Target.geckolib?: GeckolibFacts`, replacing the placeholder `geckolib?: string`. The content jar exporter writes `modId` and `dependency` into `fabric.mod.json` `depends` and nests the jar as `META-INF/jars/<fileName>` when a project has entities; the host downloads it from `url` and checks `sha512`. Still optional on the type: a target may lack a GeckoLib build.

### Migration from 0.6.0

- Plugins only need the range change: declare `^0.7.0`. Plugins declaring `^0.6.0` no longer load, because `0.7.0` is outside a `^0.6.0` range (0.x minors are breaking under semver).
- Code that reads `Target.geckolib` gets a `GeckolibFacts` object instead of a version string; read `target.geckolib?.version` for the old value.
- A target that sets `geckolib` must supply the whole object.

## 0.6.0 — 2026-11-05

Mergeable outputs, exporter options and Fabric target facts (ADR 0027). `API_VERSION` is `0.6.0`. Built-in plugins declare `^0.6.0`.

- `OutputFile.merge?: OutputMergeMode` (`'tag' | 'object'`): outputs at the same layer and path merge instead of conflicting when every one of them declares the same mode and the same `schema`. `tag` merges tag files (union of `values` in first-seen order; a string and an `{ id }` entry with the same id count once; `replace: true` when any input says so). `object` merges flat JSON objects such as language files; the same key with different values is a `lowering.merge-conflict` error naming both elements. A file without `merge` meeting any other file at its path, mixed modes and differing schemas stay conflicts. The host merges (`@msm/core` `mergeOutputFiles`), so exporters receive merged files. The `minecraft:lang` and `minecraft:tag/<registry>` kinds of the built-in plugins declare `merge`.
- `ExporterOption` (`{ id, label, description?, type: 'boolean', default: boolean }`) and `Exporter.options?: ExporterOption[]`: options the export dialog renders. Only booleans in 0.6.0.
- `ExporterInput.options: Record<string, Json>`: the value of every declared option, with defaults filled in by the host; empty when the exporter declares none.
- `FabricFacts` and `Target.fabric?: FabricFacts`: `loader`, `api`, `loom` and the new `minecraftDependency` (the `minecraft` range written into `fabric.mod.json`). Still optional on the type.

### Migration from 0.5.0

- Plugins only need the range change: declare `^0.6.0`. Plugins declaring `^0.5.0` no longer load, because `0.6.0` is outside a `^0.5.0` range (0.x minors are breaking under semver).
- Code that builds an `ExporterInput` itself (tests, hosts) must pass `options` (`{}` when the exporter declares none).
- A target that sets `fabric` must add `minecraftDependency`.

## 0.5.0 — 2026-11-04

Structures and worldgen surface (ADR 0022). `API_VERSION` is `0.5.0`. Built-in plugins declare `^0.5.0`.

- `ElementKind.registry?: string`: the registry the ids of a kind's elements belong to (without `minecraft:`), for example `structure` for structure templates. Defaults to the kind id without `minecraft:`; set it only when the two differ.
- `ProjectValidator`, `ValidationInput` and `ValidationRegistry`: cross-element checks a plugin runs over the whole project (`id`, `kinds`, pure `validate(input)` returning `Problem[]`). The input holds every element, the target and a registry lookup (`has`, `ids`) over vanilla and project ids; no Node or DOM types.
- `PluginContributions.validators?: ProjectValidator[]`: host-run; their problems join the project's problems, so errors block export.
- `DataFolderKey` gains `structure` (structure template `.nbt` files), `dimension` and `worldgen` (the parent of the world generation registry folders, to which worldgen kinds append `/<registry>`, as tag kinds do with `tags`).
- `Target.dataVersion: number`: the game's data version, written as `DataVersion` into structure and schematic files.
- `Target.worldgen: WorldgenFacts` with `featureSteps`: the biome feature decoration step names in game order.
- Later within 0.5.0 (additive, no version change): optional `WorldgenFacts.biomeAttributes` (`BiomeAttributeFacts`: `colours`, `skyColour`, `naturalMobSpawns`), the biome environment attribute ids the host's Biome Studio and climate map read. Targets without it get no attribute-based colours or spawn lists.

### Migration from 0.4.0

- `Target.dataVersion` and `Target.worldgen` are required, and `Target.folders.data` must supply the three new keys. Every target must add them; MSM's own targets do. There are no third-party targets yet.
- `ElementKind.registry` and `PluginContributions.validators` are optional; existing plugins need no change for them.
- Plugins declaring `^0.4.0` no longer load, because `0.5.0` is outside a `^0.4.0` range (0.x minors are breaking under semver); declare `^0.5.0`.

## 0.4.0 — 2026-11-04

Templates and samples library surface (ADR 0020). `API_VERSION` is `0.4.0`. Built-in plugins declare `^0.4.0`.

- `ElementTemplate` and `TemplateContext` (`src/library.ts`): an entry of the host's "New element" picker (`id`, `kind`, `title`, `description`, `category`, optional `prefix`, `defaultName`, `fixedName`, `defaultNamespace`) whose pure `data(context)` builds the starting data from the new element's id, namespace and path, the project namespace, every project namespace and the kind's `defaultData`.
- `ProjectStarter`, `ExampleProject`, `ContentBundle` (`ContentBundleElement`, `ContentBundleAsset`) and `BundleContext`: starters for the host's "New project" dialog and entries of its Examples gallery. Each builds a self-contained bundle of elements (with optional `notes` and `tags`, which become `meta.notes` and `meta.tags`) and generated assets (`Uint8Array` bytes under `assets/<namespace>/`) for a namespace. `requiresKinds` lets the host hide entries whose kinds are not registered.
- `PluginContributions.elementTemplates`, `projectStarters` and `examples`: optional, host-interpreted. A template's `kind` must be one of the contributing plugin's own kinds; starters and examples may use any registered kind.

### Migration from 0.3.0

- No interface changed incompatibly; the new fields are optional.
- Plugins declaring `^0.3.0` no longer load, because `0.4.0` is outside a `^0.3.0` range (0.x minors are breaking under semver); declare `^0.4.0`.

## 0.3.0 — 2026-11-04

Phase 2 (Data Pack Studio) surface. `API_VERSION` is `0.3.0`. Built-in plugins declare `^0.3.0`.

- `OutputFile.language?: string`: a text language id the export validation gate may check, such as `mcfunction`; omitted for JSON and binary files. Text files carry their contents as UTF-8 bytes.
- `Problem.range?: { start: number; end: number }`: UTF-16 code unit offsets (start inclusive, end exclusive) within the string at `path`, or within `file` for problems in text output files.
- `DataFolderKey` and `Target.folders.data`: vanilla folder names under `data/<namespace>/` for `recipe`, `loot_table`, `advancement`, `predicate`, `item_modifier`, `function`, `tags` (the parent of the per-registry tag folders, to which tag kinds append `/<registry>`), `enchantment`, `damage_type`, `dimension_type`, `chat_type`, `jukebox_song`, `banner_pattern`, `painting_variant`, `trim_material`, `trim_pattern` and `dialog`. Every value is a single path segment.

### Migration from 0.2.0

- `Target.folders.data` is required. Every target must supply all seventeen `DataFolderKey` entries alongside `folders.resource`.
- Plugins declaring `^0.2.0` no longer load, because `0.3.0` is outside a `^0.2.0` range; declare `^0.3.0`.
- `OutputFile.language` and `Problem.range` are optional; existing plugins and hosts need no change for them.

## 0.2.0 — 2026-11-04

Phase 1 (Resource Pack Studio) surface. `API_VERSION` is `0.2.0`. Built-in plugins declare `^0.2.0`.

- `OutputFile.schema?: string`: the mcdoc type path (for example `::java::assets::model::Model`) or `resource:<category>` dispatcher reference the export validation gate checks the file against; omitted for binary files.
- `ElementKind.defaultData?: D`: data for newly created elements.
- `ElementKind.hiddenPaths?: string[]`: RFC 6901 pointers into `data` that the schema-driven form hides because lowering owns them.
- `ElementKind.previewKind?: string`: a host-interpreted preview hint (`model`, `block_definition`, `item_definition`).
- `Problem.file?: string`: a project-relative or export-relative file path, for load and export problems.
- `ExporterInput.meta: { msmVersion: string; plugins: string[] }`: facts for export metadata such as `msm.export.json`.
- `ResourceFolderKey` and `Target.folders.resource`: vanilla folder names under `assets/<namespace>/` (`sounds_file` is a file name). Data pack folders arrive in Phase 2.
- `isProjectRelativePath(path)` and `assertProjectRelativePath(path)`: shared project-relative POSIX path validation (empty paths, a leading `/`, backslashes and empty, `.` or `..` segments are rejected).

### Migration from 0.1.0

- `Target.folders` is required. Every target must supply `folders.resource` with all eight `ResourceFolderKey` entries.
- `ExporterInput.meta` is required. Hosts that call exporters must pass it; exporters may ignore it.
- `assertProjectRelativePath` now also lives in `@msm/plugin-api`. `@msm/core` keeps its copy for now and will re-export this one; new code should import it from `@msm/plugin-api`.
- Plugins declaring `^0.1.0` no longer load, because `0.2.0` is outside a `^0.1.0` range; declare `^0.2.0`.

## 0.1.0 — 2026-11-04

Initial surface. `API_VERSION` is `0.1.0`.

- JSON: `Json`, `JsonObject`, `ResourceLocation`.
- IR types (behaviour lives in `@msm/core`, ADR 0008): `ElementMeta`, `Element`, `Asset`, `Namespace`, `Project`.
- Output: `OutputLayer`, `OutputFile`, `OutputSink`.
- Problems: `ProblemSeverity`, `Problem`, `ProblemReporter`.
- Targets: `PackFormat`, `MigrationChange`, `MigrationReport`, `Target` (`fabric` and `geckolib` optional until Phases 4 and 5).
- Contributions: `ElementKind`, `EditorContribution`, `ExporterInput`, `Exporter`, `ImportedFile`, `ImportResult`, `Importer`, `Command`, `PluginContributions`.
- Plugins: `Plugin`, `PluginDefinitionError`, `definePlugin` (validates the id and a non-empty `apiVersion`, then shallow-freezes the plugin; semver ranges are evaluated by `@msm/core`).
- `API_VERSION`.
