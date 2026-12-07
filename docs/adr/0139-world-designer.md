# ADR 0139: The World designer: one screen of plain controls over the live world map, lowered to a World Type

Filed as Proposed with `docs/PLAN-world-designer.md` (briefs B920 to B930, reserves B931 to B939) on 2026-12-06. Amended the same day from the spike B920 (`docs/reference/spikes/b920/README.md`): D2 to D5, D8, D11, D13, D14, L2, L9 and a new risk, with the section "Amendment after the spike (B920)" below. **Accepted with findings at the close B930 (2026-12-06)**: D2 amended for option (a) (no cell cache, B936), D3 amended for the seven Minecraft ids a design of its own names; each decision's outcome, the spike's answers, the limits as found, the measured budgets, the parity rates, the findings and the plan's notes are in "Close (B930)" at the end; `docs/PLAN-world-designer.md` is deleted. **Part 2 proposed** on 2026-12-07 with `docs/PLAN-world-designer-2.md` (briefs B1030 to B1044): the Nether and the End in a design, carvers on the map, a Showcase card and other world types opened at the nearest preset, in "Part 2 (proposed)" before the Status. **Part 2 amended from the spike B1030** the same day (`docs/reference/spikes/b1030/README.md`): D16 to D20, D23, D24, L12, L13 and a new limit L17, with the answers S13 to S29 in "Spike answers (B1030)"; part 2's decisions stand for implementation from wave V1.

## Context

The user (2026-12-06): "add a world designer option". Asked how, the user chose **sliders and a live map**: one screen with plain controls (land against sea, continent size, mountain height, biome mix, caves, ores, structures and anything else vanilla data supports that a person would want), the live world map redrawing as they drag, and the result a real World Type that players pick when they create a world: infinite, vanilla data only, lowered to files like everything else.

What exists (checked 2026-12-06 at commit `6d15a0c2`, 1.5.21):

- **Make a world** (ADR 0119 D11): five Creator flows in `packages/plugins/library/src/starters/custom-world.ts` (1,316 lines; `WORLD_FLOW_IDS`: `world-islands`, `world-mountains`, `world-one-biome`, `world-caves`, `world-empty-sky`), Home's tile **Make a world** (`app/src/renderer/src/components/home/tiles.ts`), five examples (Coral Isles, Frost Peaks, Endless Blossom, Ember Caverns, Cloud Realm in `examples/worlds.ts`). Each flow asks two to four questions and writes loose elements of the existing worldgen kinds: a `world_preset` listed through `#minecraft:normal`, its own noises, density functions, noise settings with the surface rule inline and, for caves, a dimension type. The land is MSM's own recipe, so it previews without the user's jar. Once made, the answers are gone: changing the world means editing density functions in the detailed Studios.
- **The detailed worldgen Studios** (`app/src/renderer/src/studios/worldgen/`: Biome, Placed feature, Tree feature, Dimension type; every other worldgen kind on the schema form) and the live world map on every worldgen kind (ADR 0119 D7, `previewKind: 'worldgen_map'`, `app/src/renderer/src/terrain/`).
- **`@msm/terrain`** (ADR 0119): deepslate's worldgen module behind MSM's fronts, one world a Web Worker. Node speeds: coarse biome map 49 to 54 ms, full 642 to 744 ms, side cut 156 to 161 ms, ground of 9 chunks 121 to 321 ms; the Height map misses its 2 s (15 to 16 s full; shaded from a coarse grid first). Parity on `fixtures/worldgen-parity` (26.3): biomes 100 %, cells 99.93 %, heights 99.94 %; 26.4-snapshot-7's biome layout is approximate (about 67 % in the spike, 97.7 % on the fixture), the End approximate on both.
- **Project expanders** (plugin API 1.15.0, `ProjectExpander`) patch copies of existing elements only (`ElementPatch`); they cannot add elements. A kind's own `lower()` may return any number of files (the games kinds do).
- Plugin API 1.37.0 (B782). 128 kinds; `docs/LIVE-VIEW-AUDIT.md`: 119 with a live view.
- Budgets after B792: `app.asar` 28.7 MB of 32, renderer 19.2 of 21, first paint 5.4 MB of 6 with the stop line 5.5; the AI prompt 110,216 of 110,300 characters.

## Decision

### D1 A new kind, `msm:world_design`, lowered by its own `lower()`

A World design is one element of a new kind `msm:world_design`, owned by `@msm/plugin-worldgen`, whose data is plain values: the controls of D4 as numbers and named steps, never raw density function JSON. It lowers itself to every file the World Type needs (D2). Not an expander: an expander can only patch elements that exist, and a design must add files. Not a Studio over loose elements: the controls need a home that survives a save, and reading slider positions back out of arbitrary density functions is not well defined. Kinds: 128 to 129.

### D2 What a design lowers to

Vanilla data only; never a Mixin, never the runtime; the same files in the content jar and in a vanilla data pack:

- `worldgen/world_preset/<id>.json` with the overworld inline (a `minecraft:noise` generator naming the design's noise settings and a `minecraft:multi_noise` biome source with its points inline, or the vanilla preset for **Like Minecraft**, D5), and the Nether and the End as vanilla's, by id;
- the tag `tags/worldgen/world_preset/normal.json` entry (`replace: false`), so the type is listed under **More > World Type**, and its English name, as the flows do;
- `worldgen/noise_settings/<id>/terrain.json`, `worldgen/density_function/<id>/*.json`, `worldgen/noise/<id>/*.json`: the land of D3;
- `dimension_type/<id>_type.json` only when the height, the roof or the daylight differ from the overworld's. The own type names the overworld's `default_clock` and `timelines` by id and carries its own `attributes` (the bed rule, sky and fog colour, cloud height) as the overworld's do (B920 S6), so day and night, the sky and beds follow the overworld's rules by reference; the world preset keeps the key `minecraft:overworld`, so Nether portals link as before;
- `worldgen/biome/<id>/<land>.json` for each **land kind of my own** (D6), and tag entries under `tags/worldgen/biome/has_structure/` for the structures a land kind allows;
- placed features of its own (`worldgen/placed_feature/<id>/*.json`) only for "more of an ore" in a land kind of its own, referencing vanilla configured features by id.

Everything is under the design's own folder `<ns>:<id>/`; nothing replaces a vanilla file.

**Fixed noise ids** (B920 S1): a design's noises keep fixed ids (`<ns>:<id>/noise/<name>`) whatever its controls say. A noise's random field comes from its id, so an id that followed a control's value would draw a new random world at every drag; with fixed ids moving a control reshapes the same world. The game builds each octave from its absolute octave number, so a changed octave count keeps the octaves the two settings share.

**The cell cache** (B920 finding 7). **Amended at the close: option (a), designs carry no cell cache** (B936). The orchestrator first chose option (b): a design that is not a flow preset wrapped its land and cave terms in the target's cell cache type (the fact `cellCache`: `minecraft:interpolated` on 26.3, `minecraft:upscale` on 26.4). B928 measured on the real game that the cache changes Blank's land against the same design without it (surface heights exact in 82.06 % of columns, within one block in 93.81 %, at most 27 blocks apart; biomes 100 %; no floor broken), so reserve B936 ran and no design writes the cache: what the map shows is what the game makes. The price is generation speed. B928's chunk times at the `terrain` status, mean / median: on 26.3 a design of its own without the cache 73.4 / 67.0 ms against vanilla's overworld 53.1 / 20.8 ms; on 26.4 71.2 / 59.9 ms against 54.9 / 20.1 ms; about 1.4 times vanilla's on average and 3 times at the median. A flow preset never had the cache, so the flows' worlds are as fast as before (Islands 29.8 / 19.5 ms on 26.3, 33.9 / 18.3 ms on 26.4). The fact `designer.cellCache` stays in the targets and the plugin API (`@experimental`), unused by the lowering. A noise settings file writes only the fields the target lists (the fact `noiseSettingsFields`: 26.4 has no `default_block`).

### D3 Two kinds of land (and two for the flows)

- **MCSuperMods land** (the default): the five flows' recipes made into one parameterised recipe with MSM's own noises and density functions. A flow preset previews without the user's Minecraft files. **Amended at the close (B929's finding):** a design of its own (any design with one of B920 S1's terms, Blank included) names seven Minecraft ids: the bedrock floor rule (`designer.bedrockFloorRule`), the two ore vein rules (`oreVeinRules`) and the four aquifer noises (`aquiferNoises`), so its map needs the user's Minecraft folder and shows the set-up banner without it; the designer's words (`words.ts` `LAND_WORDS.msm`) and the guide say so, and the example Four Climes has the same need. Reserve **B937** would give the preview MCSuperMods-made stand-ins for those seven ids.
  **Amended 2026-12-06 (B937):** the designer's map draws a design of its own without the Minecraft folder. When the user's Minecraft files are absent and a design's lowered files name any of the seven ids, the map reads MCSuperMods' own stand-ins for exactly those ids, chosen by MSM and never Minecraft's data (`app/src/renderer/src/terrain/stand-ins.ts` since B938, first in `studios/world-designer/`: the bedrock floor a vertical gradient over the bottom five layers, the four aquifer noises one octave each, the two ore vein rules ridges of the barrier stand-in in a band of heights), and says under the map that the bedrock, ore veins and underground water are approximate without the folder. With the folder the real files are read exactly as before. What a design lowers to is unchanged (the byte goldens and the parity readings of `fixtures/world-designer-parity` stand), as are the preview panel's live map and Try it's **My world generation** (Walk in it), which read the project's files without the stand-ins and still ask for the folder for such a design. `LAND_WORDS.msm` and the guide say so.
  **Amended 2026-12-06 (B938):** the same stand-ins now serve the preview panel's world map and Try it's **My world generation** (Walk in it), which read the project's files through `app/src/renderer/src/terrain/files.ts`. When vanilla's files are absent and the project's lowered files name any of the seven ids (found by value, as B937 does), `TerrainFiles` hands on the stand-ins in vanilla's place (`TerrainFilesState.standIns`, worker key `stand-ins:<target>`), and both views show the same note ("Approximate without your Minecraft folder: ...", `terrain/stand-in-note.ts`) and `data-stand-ins`. Anything else of Minecraft's a world names still shows the set-up banner, and **Compare with vanilla** still asks for the folder. With vanilla's files nothing changes (the same files, key and hash). The stand-ins module moved to `terrain/stand-ins.ts` (one source for the designer and `files.ts`) and is loaded only when needed, so first paint is unchanged.
- **Minecraft's land, reshaped**: the overworld's own named density functions referenced by id (for example the continents, erosion and ridges inputs) and wrapped with offsets and scales of the design's own; no vanilla file is copied. Its preview needs the jar, as **Like the overworld** does today.

A control a land cannot honour is hidden for it, never left without effect; set by hand in the file, the validator says "Minecraft's land does not honour <control>". Measured in B920 (S1, S2):

- **MCSuperMods land** honours every control of D4 as amended.
- **Minecraft's land, reshaped** honours: the family (normal, large biomes, amplified: the router's inputs from `overworld`, `overworld_large_biomes` or `overworld_amplified`) as steps; the sea level, which is its only sound "How much land"; "fewer caves" (a floor under vanilla's density, `max(final_density, k * (preliminary_surface_level - 8 - y))`); the biome size (an own climate noise over vanilla's climate noise ids with `xz_scale` and vanilla's shift functions); warmer or colder and wetter or drier (offsets on the router's `temperature` and `vegetation`); and the biome mix by the allocator. Hidden for it: Coastline, How jagged, How flat are the lowlands, Rivers, more caves, cave scale, aquifers other than vanilla's, How deep the deepslate starts and World height (the overworld's functions are built for -64 to 320). Never offered: an offset on `final_density` (±0.02 moves caves more than land; +0.1 fills the world to the build limit, -0.1 opens it to the void) and offsets on the router's `continents`, `erosion`, `ridges` or `depth` (they move the biomes off their land: ocean biomes over land).
- **Two land kinds for the flows** (B920 S7): **Caves only** (a roof, rock, lakes of water, lava or none, a glow block, an own dimension type) and **Empty** (air everywhere, the sea level at the bottom, `default_fluid` air; the start island stays Skyblock's). The preset strip offers them through the Caves only and Empty sky presets; they show only the controls their recipe has.

### D4 The controls, in plain words

Groups and their first controls (names final at B926, wording per ADR 0130):

- **Land and sea:** How much land (mostly sea to mostly land), How big are the continents, Coastline (smooth to ragged), Sea level.
- **Hills and mountains:** How tall are the mountains, How jagged (the ridges' weight up to about 3, wider than the spike's 0 to 1.2, which moved the roughness only 14 %), How flat are the lowlands (re-specified in blocks: hills up to 40 blocks high; measured again in B928 and dropped if it still does not move the world), Rivers (none, few, many).
- **Biomes:** Which biomes and how much of each, How big are the biomes, Warmer or colder, Wetter or drier.
- **Underground:** How many caves (with the carvers switch of a land kind of my own beside it, D6), Underground water and lava (aquifers: **None**, **Normal**, **Wet**; no "more lava", which the game decides by depth), Big ore veins, How deep the deepslate starts. **How big are the caves** is not a plain control: it changes the caves' shape and spacing, not their amount, so it is "cave scale" in More options.

Measured on the real game on both targets at three seeds (B920 S1): every kept control moves its measure in its stated direction on MCSuperMods land; the file and field each writes is in the spike's control table and in each control's **Where it goes**.
- **Ores** and **Structures:** per land kind of my own (D6).
- **Surface:** the rock, the top block of a land kind of my own.
- **World height:** lowest and highest block, within the target's `dimensionHeight` facts.

**More options** holds the ids, the exact numbers behind each control (the slope's base and scale, the continents' rise, each noise's octave and amplitudes, the detail and hill weights, the mountains' valley depth, cave scale), the preview seed, the legacy random source and the per-ore counts. Every control says in **Where it goes** which file and field it changes. A preset strip on top starts from **Blank**, the five Make a world answers, or **Like Minecraft**.

### D5 Biomes

A biome mix is a list of vanilla biome ids with shares; MSM's own allocator turns the shares and the biome size into `multi_noise` parameter points (no vanilla parameter list is copied; the overworld's is not data in the jar, ADR 0119 D4). The allocator (B920 S3) slices the climate into rows by temperature and each row into cells by humidity, about the square root of the number of biomes in rows, each slice at a quantile of MSM's own climate noise taken from a table measured once (`docs/reference/spikes/b920/results/cdf-26.3.json`; a constant of the recipe, since it is a property of MSM's noise, not a target fact). Measured on the game: within 0.7 points for five or twenty biomes, 4.3 at most for five big biomes (whose seeds themselves spread by 18 points), one biome exact, on both targets.

Three layouts: `mix` (the allocator), `fixed` (one biome, One biome everywhere and Empty sky) and `bands` (even temperature bands, with deep ocean, ocean and beach by continentalness on Islands; what Islands and Tall mountains write). The flow presets keep `fixed` or `bands`. **Like Minecraft** uses the `minecraft:overworld` preset; its preview needs the lists the runtime's dev mode writes after one Play (B592) and says so until then.

### D6 Ores and structures act on land kinds of my own

A world type cannot change the ores or structures of a vanilla biome without changing them in every world that loads the mod: features and structures belong to biomes and structure sets, which are global, and Fabric loads a mod's data in every world. So:

- **Vanilla biomes keep their own ores and structures**, and the designer says so beside the controls.
- **A land kind of my own** is a biome MSM writes itself (as the Custom biome flow does: its own colours, grass and water, spawns by vanilla mob id, features by vanilla placed feature id, never a copied biome file). Its **Ores** (none, fewer, as normal, more, per ore) and **Structures** (which vanilla structures may start in it) act in this world type only. **Make it a land kind of my own** on a vanilla biome of the mix starts one with that biome's plain look chosen from MSM's own presets.
- Ore veins and aquifers act per world type (B920 S5): 26.x has no vein flag, so a design turns **Big ore veins** on by naming vanilla's two vein material rules by id in its own surface rule and off by leaving them out; aquifers are the noise settings' `aquifers` object (absent for None, vanilla's aquifer noises by id for Normal, an offset on floodedness for Wet). Carvers belong to biomes, so they are an on or off switch of a land kind of my own (vanilla biomes keep theirs).
- Ores of a land kind of my own (B920 S4): none, normal or more per ore work on both targets, in vanilla's feature order (a wrong order is the game's "Feature order cycle", which the validator catches first); a structure starts in an own biome through its `has_structure` tag entry (64 of 64 village spots, none without the entry).
- Changing vanilla structure spacing or vanilla placed features for every world is not offered (reserve B932, with a warning, only on the user's word).

### D7 The screen

The kind's Studio is the World designer: the controls in a column on the left, the live world map large on the right with its tabs **Biomes**, **Height** and **Side cut** (ADR 0119 D7), the preset strip, **Walk in it** (Try it's My world generation at the map's place), **Compare with vanilla** and the seed. While a control is dragged the map redraws its coarse pass for each change (throttled to one request per 100 ms, older work cancelled by the worker's token, ADR 0119 D5); on release the full map follows. The screen is its own lazy chunk.

### D8 Make a world writes designs

From this batch the five flows write one `msm:world_design` with their answers mapped onto controls. A design made by a flow lowers to the **same bytes** the flow writes today (a golden test over every answer of every flow); where the spike finds that impossible for a flow, the difference is listed and the five examples' goldens change once, with a CHANGELOG line. Worlds made by the flows before this batch open in the designer when a recogniser finds the flow answers that produce exactly their files; otherwise they stay with the detailed Studios.

Measured (B920 S7, S8): every one of the 4,689 answers of the five flows lowers to the same elements through one recipe on both targets, when the design carries the More options numbers (base, scale, rise, octaves, amplitudes, weights, valley depth), the layouts `fixed` and `bands` (D5) and the land kinds **Caves only** and **Empty** (D3); each term of the recipe is written only when its control is on. So no example's golden is expected to change. Nine pairs of Islands answers give the same files; the recogniser reports the first. The recogniser parses a project's world preset and noise settings structurally to a candidate design, lowers it once and compares bytes (well under 1 ms); it ships no fingerprint table, and builds one lazily in a worker (about 1.6 s) only when the parse finds nothing.

**The caves dimension type presets** (orchestrator's choice): `@msm/plugin-worldgen` gets its own copy of the dimension type presets the caves flow takes from the library's `ownDimensionType` (`packages/plugins/library/src/starters/dimension.ts`), in `src/design/dimension-type.ts`, because a built-in plugin uses only the public plugin API and cannot import another plugin. The library keeps its function for the Dimension flow; B924's byte-equality test over every Caves only answer keeps the two the same.

### D9 Handing off to the detailed Studios

- **See the files** shows the lowered files in the detailed Studios read-only, each saying "Made by the world design <name>".
- **Make them my own files** turns the design into real elements of the existing worldgen kinds, as one undo step, and removes the design; the detailed Studios then edit them. It is one way, because edits to density functions cannot be read back as slider positions; the button says so before it acts.

### D10 Where people find it

Home's **Make a world** gets **Design my own world** first; the Creator's Worlds group a flow **World designer** (a design from a preset, opened at once); the palette **Open the World designer**; search words and questions ("design a world", "bigger continents", "more caves"); the detailed Studios of a design's files link back; Try it's My world generation lists designs (they are World Types); **Walk in it** from the designer. A Showcase card is reserve B933.

### D11 Both targets; facts in `packages/targets`

`TargetFacts.worldgen.designer?: WorldDesignerFacts`, **plugin API 1.38.0**, every member `@experimental`: the noise router fields the land writes, the vanilla density function ids **Minecraft's land, reshaped** wraps, the vanilla biome ids the mix offers with a plain name and a climate class, the structure ids and their `has_structure` tag ids, the ore placed and configured feature ids by ore, and whatever else the spike finds version-specific. Lowering per target uses existing facts too (`noiseSettingsDefaultBlock`, `dimensionHeight`, `vanillaFeatureOrder`).

The interface as drafted by B920 (S12; values for both targets in `docs/reference/spikes/b920/results/facts-mc-26.3.json` and `facts-mc-26.4.json`, ids from each target's vendored registries, links and climate from that version's client jar): `routerFields` (the eight router fields, the same on both); `cellCache` (`{ type }` or null: `minecraft:interpolated` on 26.3, `minecraft:upscale` on 26.4); `noiseSettingsFields` (26.4 without `default_block`); `minecraftLand` (the overworld's noise settings and material rule ids, three `families` (`normal`, `large_biomes`, `amplified`) each with its router inputs by field, the climate noises and shift functions, the `minecraft:overworld` parameter list for **Like Minecraft**); `aquiferNoises` (barrier, floodedness, spread, lava); `oreVeinRules` (the copper and iron vein rules); `bedrockFloorRule`; `carvers` (the three overworld carvers); `biomes` (the overworld biomes, each with a kind `land | mountain | ocean | river | beach | cave` from vanilla's biome tags and a climate class `frozen | cold | temperate | warm` by the rule: frozen at a temperature of 0 or below, cold below 0.3, temperate below 0.95, warm above; 56 on 26.3, 57 on 26.4 with `minecraft:ice_caves`); `structures` (52, each with its `has_structure` tag); `ores` (eight ores, each its placed features in vanilla's order and the configured feature each places). Nether ores and Nether and End structures are left out. Every id resolves in that target's vendored registries (a test). The plugin reads no temperature: the climate class is a fact. A target without the fact has no World designer and says so. A design is values, so Upgrade project target moves it without a migration unless a fact's ids change.

### D12 Live view

The designer is the kind's live view (the map follows every edit); the preview panel shows the same `worldgen_map` for the element; `docs/LIVE-VIEW-AUDIT.md` gains the line (129 kinds, 120 with a live view).

### D13 Keeping it honest

- `fixtures/world-designer-parity/`: the 16 designs of B920 S11 (Blank; How much land at both ends; bigger continents; tallest mountains; many rivers; caves none and many; aquifers None; ore veins off; a tall world with its own type; a five-biome mix; the Islands preset at its default answers; Minecraft's land with large biomes and sea level 90; Like Minecraft, warmer; a land kind of my own with ores more and a village tag), lowered per target by the worldgen plugin, three seeds. A parity GameTest generates them on the real server on both versions through the `WorldgenLevels` seam of ADR 0119 and records `expectations.json`; a Vitest test plays the same file through `@msm/terrain` at ADR 0119 D13's floors (biome cells 99.5 %, cells of the same class 99 %, surface height exact in 95 % of columns) on 26.3.
- **Sampling** (B920 S11): terrain chunks in clusters of 3 x 3 (36 chunks a seed in four clusters, since the terrain status first makes every chunk within 8 of a sample), a 16 x 16 biome grid, two transects; a fresh server or level storage every five designs, because a closed level keeps its chunk holders on the heap (about 480 MB a level in the spike; B928 fixes this in the seam or batches around it). Estimated at about 2.5 minutes a target on the cloud machine and about 14 minutes a target on CI; B928 records the measured time.
- **Per-target biome floors** (B920 S10, a finding, not blocking): the same design gives the same land on both targets (every sampled column's height identical) but 7 to 22 % of its biome grid differs on 26.4 on MCSuperMods land (1 to 6 % on Minecraft's land, 22 to 49 % for **Like Minecraft**), cause not found. The fixture measures it per target, and the biome floors are per target: gated on 26.3, reported on 26.4-snapshot-7.
- **No dead control:** a test moves every control from end to end and checks that the lowered files change; the parity run checks that each control moves the real world in its stated direction with B920 S1's measures (land columns, coast crossings a km, the 95th percentile of surface height, land roughness and relief, river share, biome changes a km, warm and wet shares, cave air and water, the top of the deepslate, vein blocks a column), measured on the game.
- **An own dimension type in play** (B920 S6 checked format and generation only): beds, the sky and Nether portals in a world of a design with its own type are B928's in-game check on both targets.

### D14 Budgets

- After a control moves: the coarse map within 250 ms of the throttle; the full biome map within 2 s of release; Height as ADR 0119 (coarse first). Measured in an Electron worker (B920 S9): on MCSuperMods land the coarse map takes 199 ms (26.3) and 254 ms (26.4) at the median, nine tenths of it the coarse Height; the full biome map 150 to 190 ms. So while a control is held the coarse Height is drawn at step 32 (a quarter of the samples), at step 16 on release, then the full pass. On Minecraft's land the coarse map takes about 0.8 s (the coarse Height over vanilla's functions): while dragging only the biomes (and the sea from them) are drawn, with Height shaded from the last full pass, and Height follows on release. The worker keeps random states by noise id between drags (ADR 0119 WS14), which the fixed noise ids of D2 keep valid.
- `app.asar` at most 0.25 MB more for the batch; first paint unchanged (the designer and its lowering code load on first open); the stop lines of ADR 0126 D4 hold.
- The AI helper's lines go in one topic file paid for by trims, or a raise line in ADR 0125 D7.

### D15 One mode

Plain words by default, **More options** at the bottom of every group (ADR 0130); every control is found by search (the findable rule).

## Limits

- L1 Features and structure markers on the map are "about there" (ADR 0119 D6); carvers and structure pieces are not drawn.
- L2 On 26.4-snapshot-7 biome borders are about right only; the map says so. The game itself gives the same design slightly different biomes on 26.4 than on 26.3 over the same land (B920 S10).
- L3 Vanilla biomes keep their own ores and structures (D6).
- L4 **Make them my own files** is one way (D9).
- L5 A World Type applies to new worlds only; an existing world keeps its land.
- L6 The Nether and the End are vanilla's (reserve B931 for designing them).
- L7 **Like Minecraft** and **Minecraft's land, reshaped** need the user's jar to preview, and the full biome layout one Play first. As found (B929): a design of its own needs the jar too (D3 as amended); only the flow presets draw without it.
- L8 A design is not a game's world setup; a game picks a design as **My own world type** (ADR 0132).
- L9 On **Minecraft's land, reshaped** only some controls apply (D3): the family, the sea level, fewer caves, the biome size, warmer or colder, wetter or drier and the biome mix; the rest are hidden for it and the screen says why.
- L10 (found by B928) A world of a design of its own generates its land about 1.4 times as slowly as vanilla's on average and 3 times at the median, because it carries no cell cache (D2 as amended); the flows' worlds are as fast as before.

## Risks

- **Controls that do not move the game's world the way they say.** The spike measures each on the real game before a control is named; a control without a stable effect is dropped.
- **Speed while dragging.** Mitigation: coarse passes, the token, Height shaded from the coarse grid; measured in B920 and B926.
- **Byte-identical flows (D8).** If a flow cannot be reproduced exactly, its examples' goldens change once.
- **Feature order cycles** with land kinds of my own (ADR 0097); the validator reports them through `vanillaFeatureOrder`.
- **26.4 moves on.** Facts per target; the parity fixture re-run on the next 26.4 pin.
- **MCSuperMods land is slower for the game to generate** (B920 S1): about 2 times vanilla's land a chunk at the terrain status (94 against 46 ms on 26.3, 66 against 30 ms on 26.4), half of it the noise caves, because the flows' recipe uses no cell cache. Mitigation (orchestrator's choice (b) of the spike's two options): designs that are not flow presets wrap their land and caves in the target's cell cache (D2); flow presets keep their bytes and so today's generation speed, and the guide says so. B928 measures the chunk time with and without the cache; reserve B936 falls back to option (a) (no cache, a guide line) if the cache changes the land or breaks parity. **As found:** the cache changed the land, so B936 took option (a); a design of its own generates about 1.4 times as slowly as vanilla's land on average and 3 times at the median (D2), the flows' worlds as before, and the guide says so.

## Alternatives considered

- **A Studio over the loose elements the flows write.** Rejected: no place to keep slider positions, and reading them back from density functions is guesswork.
- **A project expander** (as `msm:rules`). Rejected: expanders patch existing elements only.
- **Overriding vanilla placed features and structure sets for ores and structures.** Rejected as a default: it changes every world that loads the mod (D6).
- **A two-way designer** that keeps detail edits. Rejected for the first version (D9).

## Consequences

- One element holds a whole world type and its answers; the five flows become presets of it.
- Plugin API 1.38.0; one new kind; one new lazy chunk.
- The parity fixture and its GameTest join the `engine-mod` job's parity steps.

## Amendment after the spike (B920)

2026-12-06, the orchestrator, from `docs/reference/spikes/b920/README.md` (S1 to S12 measured on 26.3 and 26.4-snapshot-7 at three seeds, and in an Electron worker). Folded into D2 to D6, D8, D11, D13, D14, L2, L9 and the risks above. In short:

- Every control of D4 moves the real world in its stated direction on MCSuperMods land on both targets but four: How flat are the lowlands (re-specified in blocks), How big are the caves (to More options), "more lava" (dropped), How jagged (a wider range).
- Minecraft's land honours few controls soundly (D3, L9).
- The allocator meets its target (D5); land kinds of my own work as D6 says; the five flows are one recipe with two more layouts and two more land kinds (D3, D5, D8).
- MCSuperMods land meets the 250 ms coarse map at the median; Minecraft's land does not, so it draws biomes while dragging (D14).
- 26.3 and 26.4 make the same land; the biomes differ by 7 to 22 % on MCSuperMods land (a finding; per-target floors, D13).

Choices the orchestrator took (the user's standing word: take the recommended options):

1. **The cell cache:** option (b), the target's cell cache for designs that are not flow presets (D2, the new risk); the fact `cellCache` is B921's, its use B923's.
2. **The 26.4 biome difference** is not blocking: recorded as a finding, measured per target by B928's fixture, biome floors per target (D13).
3. **Beds, sky and portals** in an own dimension type are B928's in-game check (D13).
4. **The `WorldgenLevels` heap leak** (about 480 MB a closed level): B928 fixes it in the seam or batches around it (D13).
5. **The caves dimension type presets** are copied into `@msm/plugin-worldgen` (D8).

## Close (B930)

2026-12-06, the orchestrator. Briefs B920 to B929 and the reserve B936 merged; the plan `docs/PLAN-world-designer.md` is deleted and its notes are below. Sources: the briefs' DEVLOG entries, `docs/reference/spikes/b920/README.md` and `fixtures/world-designer-parity/README.md`.

### Each decision's outcome

| Decision | Outcome |
|---|---|
| D1 the kind | Done (B922): `msm:world_design` in `@msm/plugin-worldgen` (`worldDesignKind`, folder `world_design`, `previewKind: 'worldgen_map'`, default data the Blank preset), schema `packages/schemas/mcdoc/msm/world_design.mcdoc`; 129 kinds. |
| D2 what a design lowers to | Done (B923), amended at the close: option (a), no cell cache (B936). Fixed noise ids hold (64 controls moved end to end, every noise id the same at both ends). Noise settings write only `designer.noiseSettingsFields` (no `default_block` on 26.4). The tall or low world's own type carries the overworld's sky (`#78a7ff`), fog and cloud colour (`#ccffffff`) since B936. Lowering Blank: median 0.15 ms (26.3) and 0.12 ms (26.4). |
| D3 kinds of land | Done (B923), amended at the close: a design of its own names seven Minecraft ids and so needed the Minecraft folder to preview; since B937 (the designer's map) and B938 (the preview panel's map and Try it's My world generation) MCSuperMods' stand-ins for those ids draw it without the folder, approximately, with a note. Minecraft's land always lays its oceans at B920 S2's continentalness (-0.455, -0.19, -0.11), constants of the recipe. |
| D4 the controls | Done (B922, B926): every control moves the game's world in its stated direction on both targets (B928); two are weak (findings F3). How flat are the lowlands, re-specified in blocks, moves land relief by +123 % and is kept. |
| D5 biomes | Done (B923): the allocator over MSM's own climate table, layouts `mix`, `bands`, `fixed`; the five-biome mix (40, 25, 15, 10, 10 %) measured on the game at 42.2, 24.0, 13.2, 11.1, 9.4 (26.3) and 40.6, 23.0, 16.3, 10.6, 9.5 (26.4). |
| D6 ores and structures | Done (B923): land kinds of my own with ten look presets of MSM's own, features in the target's vanilla order, own ore placed features, carvers switch, `has_structure` entries. On the game: diamond ore in 16 chunks 373 to 452 (26.3) and 373 to 453 (26.4) with "more"; a plains village tag gives 57 to 58 (26.3) and 55 to 60 (26.4) of 64 spots a village biome and 4 of 4 starts. |
| D7 the screen | Done (B926): `app/src/renderer/src/studios/world-designer/`, its own lazy chunk (64 kB) and its own terrain worker (the session's files wait 150 ms, which a 100 ms drag cannot). |
| D8 Make a world writes designs | Done (B924, B925 part 2): all 4,689 answers of the five flows lower to the flows' old bytes on both targets (`app/test/world-flows-design.test.ts`, hashes frozen from eb797c76); the five examples' lowered bytes unchanged, their element mirror one design each; a sixth example, Four Climes, is Blank. The recogniser parses first and builds its table (4,680 entries) lazily, all in a Web Worker (163 kB through the library's subpath `@msm/plugin-library/world-recognise`). |
| D9 hand-off | Done (B925): **See the files** (a read-only text view per file under "Made by the world design <name>", not the detailed Studio), **Make them my own files** (core `commands.expandWorldDesign`, one undo step, "This is one way."), and its reverse for old flow worlds, **Open in the World designer** (core `commands.collapseIntoWorldDesign`). |
| D10 entry points | Done (B924, B927): Home's **Make a world** > **Design my own world** (2 clicks), the Creator flow **World designer** (`world_designer`), the palette's **Open the World designer** (2 clicks), 23 search doors and eight golden queries, Try it's My world generation listing designs by name. The Showcase card is reserve B933, not run. |
| D11 facts | Done (B921): plugin API 1.38.0, `WorldgenFacts.designer?`, every member `@experimental`; 56 biomes on 26.3, 57 on 26.4; **47** overworld structures, not 52 (52 counts the `has_structure` tags; five are the Nether's and the End's); `biomeTag` keeps its `#`; four structures are tagged under other names (`jungle_temple`, `woodland_mansion`, `ocean_monument`, `ruined_portal_standard`); a biome's climate class follows the spike's rule, so most oceans read `temperate` (never the water's temperature). |
| D12 live view | Done (B922, B926): the designer is the live view; the preview panel's world map draws a design through `terrain/hosts.ts` (`designHostKey`). Audit: 129 kinds, 120 with a live view. |
| D13 keeping it honest | Done (B928, re-measured after B936): `fixtures/world-designer-parity/` with 30 designs in two groups a target, `WorldDesignerParityTest` on both versions in CI, `packages/terrain/test/design-parity.test.ts`. Rates below. Beds and portals checked by the GameTest; the sky only in its colours (findings F4, the in-game checks). |
| D14 budgets | Met but for the designer's first open (below). |
| D15 one mode | Done: More options at the bottom of each group, every control, button and preset with search words (`words.ts`, copied into the worldgen plugin's search and held in step by `entry-search.test.ts`). |

### The spike's answers (B920, folded on 2026-12-06)

| # | Answer |
|---|---|
| S1 | Every D4 control moves its measure on MCSuperMods land on both targets but four: How flat are the lowlands (none: re-specified in blocks), How big are the caves (shape, not amount: cave scale in More options), "more lava" (none: dropped), How jagged (weak, 14 %: wider range). |
| S2 | Minecraft's land honours the family, the sea level, fewer caves, the biome size, warmer or colder and wetter or drier; an offset on `final_density` or the router's `continents`, `erosion`, `ridges` or `depth` is unsound. |
| S3 | The allocator is within 0.7 points for five or twenty biomes and 4.3 at most for five big ones; one biome exact. |
| S4 | Ores none, normal and more, the feature order check and a village through a `has_structure` entry (64 of 64 spots) work on both targets. |
| S5 | 26.x has no vein flag: veins are two named material rules; aquifers are the noise settings' `aquifers` object; carvers belong to biomes. |
| S6 | An own dimension type within `dimensionHeight` names the overworld's clock and timelines; format and generation only (the play checks went to B928). |
| S7 | All 4,689 flow answers through one recipe, with two more layouts and two more land kinds. |
| S8 | The recogniser by a structural parse and one lowering, well under 1 ms; the table lazily in about 1.6 s. |
| S9 | Coarse map 199 ms (26.3) and 254 ms (26.4) at the median on MCSuperMods land, about 0.8 s on Minecraft's land; full biome map 150 to 190 ms. |
| S10 | The same land on both targets; 26.4 drops `default_block`, uses `upscale` and gives 7 to 22 % different biomes on MCSuperMods land. |
| S11 | 16 designs, clustered sampling; the CI estimate was 14 minutes a target with a factor of 5.7 (measured later at 0.62). |
| S12 | The drafted `WorldDesignerFacts`, every id from the targets' vendored registries. |

### Limits as found

- L1 to L6 and L8 hold as written.
- L2 as found: on 26.4-snapshot-7 the engine's biome cells match the game's for 86.4 to 98.6 % of a design's cells (reported, not gated).
- L7 widened, then narrowed: at the close every design of its own needed the Minecraft folder to preview (D3 as amended), not only **Like Minecraft** and **Minecraft's land, reshaped**. Since B937 and B938 a design of its own draws without it on the designer's map, the preview panel's map and Try it's My world generation, with MCSuperMods' stand-ins for the seven ids and a note that the bedrock floor, the ore veins and the underground water are approximate; **Like Minecraft**, **Minecraft's land, reshaped** and **Compare with vanilla** still need the folder.
- L9 holds: Minecraft's land shows exactly the family, the sea level, fewer caves, the biome size, warmer or colder, wetter or drier and the mix (`design-model.ts` tests).
- L10 (new): a world of a design of its own generates about 1.4 times as slowly as vanilla's land on average and 3 times at the median (D2); the guide says so with the numbers.

### Measured budgets

- **The drag:** the coarse map while **How much land** is dragged, median 39 to 81 ms over four e2e runs (budget 250 ms; `world-designer-path`, 13 coarse pictures a drag); a control change on a new seed to the coarse map, median 108 ms (26.3) and 133 ms (26.4) in the built app (B926).
- **The Home path:** 2 clicks (Make a world, Design my own world); the designer shown 1.5 to 3.3 s after the first click under `xvfb-run` (the first open loads its chunk), the map's first answer 0.1 to 1.0 s later. The palette path is 2 clicks too.
- **Sizes:** the designer's chunk 64 kB, the recogniser's worker 163 kB; first paint grew 1,177 (B926), 1,388 (B927) and 2,009 bytes (B925 part 2) through the batch, with no designer or recogniser module in it. The final first paint and `app.asar` are **remeasured after B954**, which is bringing first paint back under its 5.5 MB stop line after Blockloom 1.17.0 (B950 measured 5,820,616 bytes) and takes `world-recognise` out of the library index's re-exports (B925 part 2's note).
- **The AI prompt:** 106,654 to 106,643 characters (the worlds topic's World designer line paid for by trims; sibling truth test `app/test/ai-prompt-truth.worlds.test.ts`).
- **Search:** eight golden queries, all first; first rate 97.6 % on an empty mod and 97.5 % with the sample mod.

### Parity rates (B928, re-measured after B936)

- **Biome cells:** at least 99.84 % on 26.3 for every design but Like Minecraft (its biomes come from the `minecraft:overworld` preset, drawn only with the runtime's lists, WS9); 86.4 to 98.6 % on 26.4, recorded under `reported`. Cells of the same class at least 99.59 %.
- **Heights and the top four** are scored against the game's base column (the engine draws no carvers, reserve B593). Below D13's floors, the same on both targets and held at their readings in the test's `BELOW_FLOOR`: Blank's heights exact 93.75 %, within one 95.83 %; the mountains 94.27 % and 95.83 %; Blank's aquifers 94.27 %, 95.31 %, top four 91.86 %; the lowlands at hills 0 94.79 %, 97.40 %, top four 92.94 % (its reading after the re-measure); How much land 0.35 top four 92.73 %; caves top four 94.24 % and 94.17 %. The causes: shore aquifers (the engine fills water where the game keeps solid or dry, or the reverse; Underground water None meets every floor) and beach sand at biome borders (ADR 0119's WL18).
- **The re-measure after B936** (both targets, both groups, `-PupdateWorldDesignerParity`): Blank and its twin read the same, `READ_WITH_CACHE` is empty, and every floor and direction above holds without the cache.
- **Run time:** 249 s (26.3) and 498 s (26.4) on the cloud machine; CI's factor measured at 0.62, not the spike's 5.7, so the CI step `World designer parity GameTest` has `timeout-minutes: 25`.

### Findings

- F1 **The cell cache changed the land** (B928): heights exact 82.06 %, within one 93.81 %, at most 27 blocks; D2 amended to option (a) by B936. Cave air was 0.0485 with the cache against 0.0643 without.
- F2 **A design of its own needs the Minecraft folder** to preview (B929): seven Minecraft ids; D3 amended, the words changed. Answered by B937 (the designer's map) and B938 (the preview panel's map and Try it's My world generation): MCSuperMods' stand-ins for the seven ids when the folder is absent, with a note; the e2e `world-designer-path` now drags and walks in on Blank itself.
- F3 **Two weak controls:** Tallest mountains moves the 95th percentile of surface height only +1.3 % (76 to 77) and How jagged the land roughness only +5.4 % (3.32 to 3.50) on both targets. Their direction holds, so they stay; a wider range for both is a follow-up.
- F4 **The tall type's sky and clouds:** B923's own type wrote `#78a8ff` for the overworld's `#78a7ff` and no cloud colour (clear clouds); fixed in B936 from the plugin's one copy of the overworld's attributes. Beds (sleep at night and midnight, not by day) and Nether portals (frames at y -110 and 330 light and link) were checked by the GameTest on both targets; a real player sleeping, a portal round trip and the sky, fog and clouds as drawn are the user's in-game checks.
- F5 **The levels leak fixed** (B928): `GameTestServer`'s queue of `TickTask`s held every closed level; `WorldgenLevels.close` now runs the queue before and after closing (heap 317 to 569 MB over 12 levels before, 240 to 256 MB flat after); `WorldgenParityTest` stays green.
- F6 **CI factor 0.62**, not 5.7 (B928), so the parity step costs about 2.6 (26.3) and 5.1 (26.4) minutes on CI.
- F7 **The flows map onto designs exactly** (B923, B924): a design is a flow preset when it uses none of S1's terms (`ownDesignTerms`); One biome everywhere's hills are `lowland_hills: 19.2`, scale 32; Tall mountains sets `valley_depth: 40`; the flows' surface rule ends in stone; nine pairs of Islands answers give the same files.
- F8 **Two map workers** while a design is open (the preview panel's and the designer's own; B926). A follow-up.
- F9 **The designer's first open** takes up to 3.3 s under `xvfb-run` on the cloud machine (its chunk loads); later opens are quicker.
- F10 The validator `msm.worldgen.world-design` has twelve codes (`WORLD_DESIGN_PROBLEM_CODES`, not yet exported from the package index). The inland mask ramp (4 a unit from shore plus 0.05) and the ore "more" and "fewer" numbers are MSM's own (diamond "more" measured above).

### Notes from implementation (from the plan)

- B921: the API stability table rewrites cleanly when `UPDATE_API_STABILITY=1` runs inside `packages/plugin-kit` (at the root it prints a pnpm error).
- B922 to B926: the designer is discovered through `studios/world-designer/studios.tsx`, not `studio-registry.ts`; `terrain/files.ts` lowers `world_design` elements and `terrain/client.ts` has `SampleQuery.once`; the kind folder constant is `WORLD_DESIGN_KIND_FOLDER`; HandOff saves with `{coalesce: 'world-designer'}`; drop the controls a land kind leaves alone when the kind changes, or the validator warns for each.
- B925: the app maps files to elements (`world-designer/hand-off-files.ts`: `elementOfFile`, `designFiles`, `planMakeOwn`), core knows no kinds; the banner file is `studios/worldgen/MadeByDesign.tsx` (`MadeByDesignBanner`, `DesignFileView`, `FlowWorldBanner`), loaded lazily by `ElementForm.tsx`; `world-designer/host.ts` is a small context in first paint; `planFlowWorld` checks the whole project's lowering, because the World Type list's order can change when an entry is taken out.
- B927: the worldgen plugin's search words are a copy of the app's `words.ts` (the plugin cannot import the app), held in step by a test; e2e ids `home-tile-world` > `make-choice-blank` and `command-openWorldDesigner`.
- B929: the e2e draws Islands, not Blank (Blank needs the Minecraft folder, F2); the e2e ids are in B925's, B927's and B929's DEVLOG entries. Since B937 and B938 it drags and walks in on Blank itself (`data-stand-ins` on the designer's readout and on Try it's `tryit-generated-state`).

### Reserves and open follow-ups

- Not run: B931 the Nether and the End in a design; B932 global structure spacing and vanilla ore changes (with a warning, only on the user's word); B933 a Showcase card for a design; B934 carvers drawn on the map; B935 world types not made by the flows opened as designs (nearest preset); B939 free.
- Run after the close: B937 MCSuperMods-made stand-ins for the seven Minecraft ids on the designer's map (F2); B938 the same stand-ins for the preview panel's world map and Try it's My world generation (D3's two amendment lines).
- Follow-ups: wider ranges for Tallest mountains and How jagged (F3); one map worker while a design is open (F8); `WORLD_DESIGN_PROBLEM_CODES` exported; Minecraft's land's sea thresholds as target facts; the shore aquifer and beach border shortfalls (`BELOW_FLOOR`) with ADR 0119's WL18; the in-game checks of F4 on both targets.

## Part 2 (proposed)

2026-12-07, the orchestrator, with the plan `docs/PLAN-world-designer-2.md` (briefs B1030 to B1044, reserves B1045 to B1049). Scope: the reserves the user accepted by the standing word "do all the recommended" (2026-12-07): **B931** the Nether and the End in a design (L6), **B933** a Showcase card for a design, **B934** carvers drawn on the map, **B935** world types not made by the flows opened as designs, at the nearest preset; and the open findings that fit (D24). **B932** (global structure spacing and vanilla ore changes) is not in it: it changes every world that loads the mod and waits for the user's own word (D6). The decisions below were proposals; the spike **B1030** answered S13 to S29 on both targets (2026-12-07) and its answers amend this section decision by decision (each amended decision ends with a paragraph **As amended (B1030)**, and "Spike answers (B1030)" below lists the answers). The amended decisions stand for implementation from wave V1. No brief changes a decision here without a further amendment. The reserve ids B931 to B935 are kept as names (the plan says which new brief carries each); B939 stays free.

What exists (checked 2026-12-07 at commit `395b137c`, 1.5.25): the design's world preset names the Nether and the End by id (`VANILLA_NETHER`, `VANILLA_END` in `packages/plugins/worldgen/src/design/context.ts`, written by `preset.ts`); `WorldDesignData` (`design/types.ts`) and `world_design.mcdoc` have no field for either; `WorldDesignerFacts` leaves out Nether ores and Nether and End structures (D11); the designer's map and the preview panel draw only the design's overworld (`terrain/hosts.ts` `DESIGN_DIMENSION`, `designHostKey`); `@msm/terrain` has the stages `terrain`, `surface` and `features` and no carvers (ADR 0119 WF5, WL4; its reserve B593 never ran), draws the Nether's land exactly but its cells at 96.8 % for want of its cave carver, and the End approximately (WL16); the Showcase list (`app/src/renderer/src/showcase/showcases.ts`, 13 cards) and the gallery's flow clips (`showcase/flow-clips.ts`) are in the first paint through `App.tsx`, and a generated ground's files carry no stand-ins (`clip-player.ts`, `standIns: []`); the recogniser (`packages/plugins/library/src/starters/world-recognise.ts`) and `planFlowWorld` (`studios/world-designer/flow-world.ts`) open a world only when its bytes equal a flow's. Numbers: plugin API 1.39.0; 130 kinds, 121 with a live view; first paint 5,764,575 bytes, 2,593 under the stop line 5,767,168 (B1016: plugin message strings and search words sit in first-paint plugin chunks); renderer 20.3 MB (stop line 20.8); the AI prompt 110,064 of 110,300 characters.

### D16 The Nether in a design (B931)

A design gains a group **The Nether** with one choice, **What the Nether is**:

- **Minecraft's Nether** (the default, and what every design written before part 2 means): the stem by id, as today; no new file.
- **Minecraft's Nether, my own biomes**: vanilla's `minecraft:nether` noise settings by id (its land unchanged) with a biome source of the design's own: `fixed` (one Nether biome everywhere) or `multi_noise` points from a Nether biome mix with shares, laid by MSM's allocator (D5) over the distribution of vanilla's Nether climate noises. That distribution is a property of vanilla's data, so it is a target fact (D23), measured by the spike (S16); if the spike finds the allocator cannot meet D5's accuracy over it, this choice offers only one biome everywhere.
- **MCSuperMods Nether**: noise settings, noises and density functions of the design's own (fixed ids under `<ns>:<id>/nether/`, as D2), with plain controls: **How open** (cavern share), **The lava sea** (its level), **The roof** (how high the bedrock ceiling is, within the Nether's own height), **The rock** (netherrack by default), **How big are the biomes**, and the Nether biome mix; laid by MSM's allocator over MSM's own Nether climate noise (a table measured once by the spike, a constant of the recipe like D5's). Each control is kept only if the spike measures that it moves the real Nether in its stated direction on both targets (S15); one that does not is dropped, never left without effect.

Rules for every choice: the stem keeps the key `minecraft:the_nether` and the dimension type `minecraft:the_nether` by id, so portals link at vanilla's coordinate scale and the Nether's rules (beds explode, water evaporates, piglins are safe) stay vanilla's. A Nether dimension type of the design's own (another height or roof) is offered only if the spike shows portals link and the rules hold with it (S14); otherwise the roof moves within the vanilla type's height and the limit says so. The Nether's biomes are vanilla's five and keep their own features and structures (fortresses and bastions start where vanilla's structure sets allow); there are no Nether land kinds of my own (L11, reserve B1046). The design's Nether files are its own (`<ns>:<id>/nether/...`); nothing replaces a vanilla file.

**As amended (B1030; S13 to S17, S22):** all three choices are offered on both targets. A Nether stem of the design's own loads, portals link both ways at the coordinate scale 8, fortresses and bastions start where the design's biomes allow, and the Nether's rules hold (S13). **Minecraft's Nether, my own biomes** offers a mix as well as one biome: the allocator over vanilla's Nether climate is within D5's 4.3 points for big biomes at every seed (worst 3.4, mean at most 1.3), and that climate table is the target fact `nether.climate` (D23), the same values on both targets; laid over the wrong table a five-biome mix misses by up to 5.2 points, so the table is required (S16). **MCSuperMods Nether** keeps all five controls, each moving its measure in its stated direction at every seed on both targets (S15), with these ranges: **How open** -0.25 to 0.25 (an offset on the cavern noise), **The lava sea** 16 to 48 (the noise settings' `sea_level`, `default_fluid` lava, no aquifers), **The roof** 96 to 320 (the noise settings' height; the roof's bedrock rule follows), **The rock** a solid block (netherrack by default; blackstone and basalt offered; the validator rejects a non-solid block), **How big are the biomes** -7 to -11 (the climate noises' first octave). Its recipe is the spike's `msm_nether` (`spike-src/make_designs.py`): its own noises, density functions, bedrock floor and roof rules and climate; it names no Minecraft data id, only blocks, biomes and the dimension type `minecraft:the_nether` (S22). MSM's own Nether climate table is a constant of the recipe, measured once (`b1030_n_msm`). Its chunk time is no slower than Minecraft's Nether (S17).

The dimension type: up to a roof of 256 (the Nether's own height) the stem keeps `minecraft:the_nether` by id and The roof moves the noise settings' height inside it. **A roof above 256 writes a Nether dimension type of the design's own** (S14: height 320, logical height 192, coordinate scale 8, `has_ceiling`, `timelines` `#minecraft:in_nether`), which must state every Nether rule as an attribute of its own (water evaporates, beds are destroyed on use, piglins do not zombify, respawn anchors work, fast lava, the Nether's light), because a type cannot inherit them by id; its logical height decides how high a portal may be made (the spike's portal was made at y 146). The format holds The roof at 320 at most.

### D17 The End in a design (B931)

A design gains a group **The End** with one choice, **What the End is**; **Minecraft's End** is the default and today's meaning. What else is offered is the spike's to decide, because the dragon fight (the dragon's first spawn, the obsidian pillars, the exit portal at the middle and the gateways to the outer islands) must keep working in a designed End, and how much of it rests on the `the_end` biome source and the `end` noise settings is not known (S18 to S21). The proposals, each offered only on a "go":

- **Minecraft's End, my own outer biomes**: the `end` noise settings by id, with the End biomes outside the middle island laid by the design (one or a mix of `end_highlands`, `end_midlands`, `small_end_islands`, `end_barrens`), the middle island `the_end` as vanilla's (S20: whether a biome source of data can keep the middle island's biome where the dragon fight needs it).
- **Fewer, more or bigger outer islands**: a term of the design's own over vanilla's island density (S19), the middle island untouched.

If neither is a go, the End stays Minecraft's in part 2, the group says so in one sentence, and reserve B1045 holds what the spike found. Leaving the Nether or the End out of a World Type is not offered (S21 records what the game does; a world type without a Nether would leave every portal dead).

**As amended (B1030; S18 to S21):** the End offers **Minecraft's End** (the default) and **An End of my own**, on both targets. "Minecraft's End, my own outer biomes" as vanilla's `end` noise settings by id with a data biome source is **not offered**: those settings give a multi-noise source nothing that marks the middle, so the middle loses `the_end`, and without `the_end` the dragon spawns but the pillars and their crystals are never built (S18). **An End of my own** writes noise settings of the design's own (`<ns>:<id>/end/terrain`: vanilla's End shape, height 128, `default_fluid` air, the material rule `minecraft:end` by id) whose final density names vanilla's `minecraft:end/sloped_cheese` and `minecraft:end/islands` by id, with the router's `continents` a distance mask so that `the_end` covers the middle inside 1,024 blocks exactly where vanilla has it (S20); the dragon, the 10 pillars with obsidian and 10 crystals, the exit portal after the kill, the gateways and End cities all work (S18). The final density is wrapped in the target's cell cache type, as vanilla's End is (`interpolated` on 26.3, `upscale` on 26.4); D2's "no cell cache" governs the overworld land of a design, and no flow writes an End. Its controls: **How much outer island land**, -0.1 to 0.1 on the outer density (bigger and fewer moved the outer land share +17 % and -17 % with every middle column unchanged, S19), masked to 0 inside 1,100 blocks and full from 1,500; and **the outer biomes**, one or a mix of the four (`end_highlands`, `end_midlands`, `small_end_islands`, `end_barrens`), laid by the router's `erosion` (thresholds 0.25, -0.0625 and -0.21875, constants of the recipe). The outer biomes do not change the land. "More islands" (an own noise adding islands) is **dropped**: it moved the share only +6 % and adds nothing the term does not. The End is never left without `the_end` in the middle. Leaving out the Nether or the End stays not offered (S21: the server starts with one level and a Nether portal has no destination).

### D18 The map shows the design's three dimensions

The designer's map gains **Overworld**, **The Nether** and **The End** above its tabs (**Biomes**, **Height**, **Side cut**). Choosing one opens that dimension's group in the control column and draws that stem of the design's World Type (host key `preset:<id>:minecraft:the_nether`, `…:minecraft:the_end`); moving a Nether or End control redraws as D7 and D14 say for the overworld. The preview panel's world map offers the same three. Try it's **My world generation** lists a design's Nether and End where they are the design's own, and **Walk in it** walks in the dimension the map shows. What needs the Minecraft folder: **Minecraft's Nether, my own biomes** and every End choice (vanilla's noise settings by id; the End drawn about right, WL16); **MCSuperMods Nether** draws without it if the spike finds it names no Minecraft id, else with B937's stand-ins extended to whatever ids it names (S22).

**As amended (B1030; S22):** **MCSuperMods Nether** names no Minecraft data id, so it draws without the Minecraft folder and B937's stand-ins do not grow. **Minecraft's Nether, my own biomes** (`minecraft:nether` settings by id) and **An End of my own** (vanilla's `end/islands`, `end/sloped_cheese` and the `end` material rule by id) need the folder (L16).

### D19 Carvers in the preview engine (B934)

`@msm/terrain` gains a carver stage after the surface, as the game orders it: the carver types `cave` and `canyon` (ADR 0119 WF6, both targets) read from each biome's configured carvers (the project's files over the user's jar), with the configured fields (probability, heights, radii, lava level, what may be replaced) as the data format gives them, and the interplay with the aquifer and lava below the lava level as the spike observes it (S26). Clean room: written from the data format and from observation of generated chunks (S24, S25); no Mojang method body is read. The stage is an option of the engine's requests (`carve`), off by default inside the package so ADR 0119's and D13's parity gates keep their meaning until B1041 adds carved scoring. This closes ADR 0119's reserve B593 and limit WL4 for the two types; any other carver type stays named by the walker.

How exact it must be is the spike's (S25): if a carver written this way reaches the game's carved cells for at least 95 % of carved cells (cells carved in both over cells carved in either) on 26.3, carvers are drawn as exact and gated there; if not, they are drawn **about right**, labelled as ADR 0119 D6's features are, and gated on each chunk's carved share (within the spike's measured spread), with the cell match reported.

**As amended (B1030; S24 to S26): about right.** A prototype written from the data format and S24's observations matches the game's carved share (overworld means within 1 to 25 %, the Nether within 7 %) but only 0.4 to 2.4 % of the cells (S25); the order and kind of the random draws are not in the data format, and no clean-room source for them is known. Carvers are therefore drawn **about right**, labelled as ADR 0119 D6 labels features, and gated on every source of B1030's datasets by: the per-chunk carved share's **mean within 25 %** and **90th percentile within 40 %** of the game's, the **fill agreement of shared cells at 85 % or more**, and the **cell match reported** (not gated). What the stage does, as observed: carving in a chunk is decided per **source chunk** within 8 chunks, by the **source chunk's biome's** carver list (every biome the source lays, vanilla's river biome included, not only the design's own), a pure function of the world seed, the chunk and the carver files; carvers replace **only solid cells**; a carved cell takes what the noise settings' fluid rules give there: the engine's aquifer, with lava at or below min_y + 9 in the overworld (the lava line at min_y + 10) and lava below the Nether's sea level of `default_fluid` lava (S26). 26.x carver files have no `lava_level` field and none is read. The game carves the same cells on 26.3 and 26.4 (99.9 % on every overworld source), so **one stage serves both targets** (S24).

### D20 Carvers on the map (B934)

- **Side cut** draws carved caves and ravines (the same air, water and lava colours as noise caves; the notes say which caves are carved where the engine knows).
- **Height** draws a ravine where it breaks the surface, on the full pass only; the coarse pass never carves (D14's drag budget holds). Whether the full Height pass can afford carving is S27's; if not, Height keeps today's picture and says so.

**As amended (B1030; S27):** the full Height pass **does not carve** (the prototype cost +225 % on 0.55 s); Height keeps today's picture and its notes say carved caves are not drawn there. The Side cut carves (+10 to 12 %, within D27's 1.5 times) [As built (B1037): in the built app the Side cut's worker time with carving is 2.6 times today's on a project where every biome carves (median 39 ms against 15 ms). The relative 1.5 times is replaced by an absolute bound: a carved Side cut answers within 150 ms of worker time at zoom 4; the **Carved caves** switch turns it off. Recorded, not a blocker.] and Try it's ground carves its window (+1.3 to 1.5 %, within 1.3 times). A ravine-only Height pass was not measured and is not part of part 2.
- Try it's ground (**My world generation**, **Walk in it**) carves its window.
- A switch **Carved caves** (on) under the map; the notes lose "Carved caves show only in the game" where carvers are drawn.
- The live view this gives: a land kind of my own's carvers switch (D6) now changes the Side cut and the ground, and the kind `minecraft:worldgen/carver` gets a Side cut of a world that uses it in place of its one line (`docs/LIVE-VIEW-AUDIT.md`).

### D21 A Showcase card for a design (B933)

Card 14, **Design your own world**: a slow look round the land of the example Four Climes (the Blank preset; ADR 0139 D8) as the three world cards do (ADR 0118, B588), with the captions "Continents and seas from a few sliders" and "Drag a slider and the map draws it again"; **Make this** opens the Creator flow **World designer** (`world_designer`), whose default answers make exactly Four Climes, and then the designer; **See the example** as every card. The gallery's `world_designer` card reuses the clip. Without the Minecraft folder the clip's land is drawn with B937's stand-ins (`terrain/stand-ins.ts`, loaded only with the clip), which change only the bedrock, the ore veins and the underground water, none of which a look round from above shows; the card says nothing more. No new clip kind (a map that redraws while a slider moves is reserve B1048).

**First paint first.** The card must add nothing eager. The showcase list and the gallery's flow clips are eager today, so a brief before the card (B1031) moves the clips' scripts (grounds, set-ups, steps, cameras, captions) into the showcase's lazy chunk and keeps only each card's index line eager (id, title, sentence, example, **Make this**, mod name); it must win at least 8 kB of first paint, with no visible change, before the card is added. If it cannot, the card waits and the orchestrator is told.

### D22 World types not made by the flows open as designs (B935)

A World Type in the project that the recogniser does not match byte for byte (hand-made, a flow's files edited since, or brought in from a data pack) shows on its banner **Open in the World designer (nearest)**. In a Web Worker, as the recogniser runs:

1. **Read what can be read**: the land by its noise settings (vanilla's overworld settings and its large biomes and amplified forms by id: **Minecraft's land, reshaped** with that family; the overworld preset: **Like Minecraft**; settings of the project's own: **MCSuperMods land**), the sea level, the height from its dimension type, the biome source (`fixed`: one biome; `multi_noise` points: a mix whose shares are each biome's share of the old world's coarse biome map on the engine; vanilla's preset: Like Minecraft).
2. **Pick the nearest preset**: of Blank, the five Make a world presets and Like Minecraft, each with what step 1 read laid over it, the one whose map is most like the old world's: the share of a coarse grid (the D14 coarse pass, three seeds) with the same biome and a surface within 4 blocks.
3. **Show it before acting**: a card with the old world's map and the design's side by side (the live view; `CompareView`'s compare slot), "About N % of the map stays the same", what changes in plain words, and the elements the design replaces. **Open as a design** replaces those elements with one design as one undo step (core `commands.collapseIntoWorldDesign`, with the card's consent in place of `planFlowWorld`'s equal-bytes check); **Keep my files** changes nothing. Below 50 % the card says first "This will look quite different."

Not offered, with a sentence on the banner: a flat or debug generator (no land of the designer's makes them), and a World Type whose Nether or End is not vanilla's by id (the nearest design would lose it). Without the Minecraft folder a world on vanilla's settings cannot be drawn: the nearest preset is picked from step 1 alone and the card says so.

### D23 Facts: plugin API 1.40.0

`WorldDesignerFacts` gains, every member `@experimental`: `nether?` (the Nether's noise settings and dimension type ids; its five biomes with plain names; the quantile table of vanilla's Nether climate noises for **Minecraft's Nether, my own biomes** if S16 says the allocator holds over it; the Nether's configured carver ids), `end?` (whatever the spike's "go" offers name: the `end` noise settings id, the End biomes, the middle island's biome; absent if D17 offers nothing), and `minecraftLand.seaThresholds` (the continentalness where vanilla's overworld lays deep ocean, ocean and coast: B920 S2's -0.455, -0.19 and -0.11 on 26.3, read again on both targets by S29; today constants of `land-minecraft.ts`). A target without `nether` offers only Minecraft's Nether; without `end`, only Minecraft's End. Every id resolves in that target's vendored registries (the existing test, extended). Upgrade project target moves the new groups without a migration unless an id changes.

**As amended (B1030; S16, S18 to S20, S29):** the facts are as the spike drafted them (`docs/reference/spikes/b1030/README.md` "The drafted facts", `results/<target>/facts-draft.json`), with the same values on both targets and 19 ids checked against both targets' vendored registries: `minecraftLand.seaThresholds` `{ deepOcean: -0.455, ocean: -0.19, coast: -0.11 }` (S29: exact on both targets; today's constants of `land-minecraft.ts`, so its bytes stay); `nether?: NetherDesignerFacts` (`noiseSettings`, `dimensionType`, `biomeParameterList`, the five `biomes` with plain names, `carvers` (`minecraft:nether_cave`), and `climate`: vanilla's Nether climate as two 41-value tables, the share below each value from -1 to 1 by 0.05, for temperature and vegetation); `end?: EndDesignerFacts` (`noiseSettings`, `dimensionType`, `materialRule`, `middleBiome`, the four `outerBiomes` with plain names, `islands`, `slopedCheese`, `middleRadius` 1024, `outerFrom` 1100, `outerFull` 1500). The outer biomes' `erosion` thresholds and MSM's own Nether climate table are constants of the recipe, not facts.

### D24 The open findings folded in, and those left out

Folded in:

- **F3, the two weak controls**: wider ranges for **How tall are the mountains** and **How jagged**, to values the spike measures (S28) so each moves its measure by at least 10 % end to end without reaching the build limit or breaking a parity floor; old values keep their bytes (the flows' 4,689 answers and the examples unchanged).
- **F8, two map workers**: while a design is open, the preview panel's map is served by the designer's own worker, so one worker samples (B1039).
- **F10**: `WORLD_DESIGN_PROBLEM_CODES` exported from `@msm/plugin-worldgen`'s index, with the new codes of D16 and D17.
- **Minecraft's land's sea thresholds as target facts** (D23).

Left out, with reasons:

- **The shore aquifer and beach border shortfalls** (`BELOW_FLOOR`, ADR 0119 WL18): their cause is not found, they need their own root-cause work on the engine's aquifer, and carvers (D19) change the same readings; B1041 re-measures them after carving and they stay a follow-up (reserve B1047).
- **F9, the designer's first open** (up to 3.3 s under `xvfb-run`): the lazy chunk loading, by design; not a defect.
- **F4's in-game sky checks** and every other in-game check: the user's, carried into part 2's list.
- **B932**: the user's own word (above).

**As amended (B1030; S28, S29):** F3 was the parity fixture's sampling, not the controls: on B920's grid of 100 chunks today's **How tall are the mountains** (110 to 290) already moves h95 by +81 % on Blank; the fixture's four clusters of 3 x 3 chunks hold almost no mountains. The ranges become **How tall are the mountains 60 to 290** (h95 81 to 171 on Blank, +110 %; the high end stays 290, since 350 reaches the build limit on Blank at one seed) and **How jagged 0 to 16** (+24 % land roughness on both lands; a step of 0.1 above 3 is enough). Old values keep their bytes. The validator warns (a suggestion, not an error) that the peaks may reach the build limit when How much land is high and the top is above 200; on a mountain world 290 already reaches it at one seed, as it does today. B1041 samples the mountains on B920's grid, not on four clusters. The sea thresholds are facts as D23 says.

### D25 Live views (the "Everything visible live" rule)

| What part 2 adds | Its live view |
|---|---|
| The Nether and The End groups of a design | The designer's map on **The Nether** or **The End**, redrawing while a control is dragged (D18); the preview panel's map with the same three choices; Try it's My world generation and **Walk in it** there |
| Carvers | The Side cut and Try it's ground (D20 as amended: the full Height pass does not carve); a land kind's carvers switch; the carver kind's own Side cut |
| A world type opened at the nearest preset | The card's two maps side by side (D22) |
| The Showcase card | The clip itself (D21) |

`docs/LIVE-VIEW-AUDIT.md`: `msm:world_design`'s row gains the Nether and the End; `minecraft:worldgen/carver` moves from "a line" to a drawn view; the count stays 130 kinds.

### D26 Tests and parity

- `fixtures/world-designer-parity/` gains the spike's Nether and End designs (a group of their own: each MCSuperMods Nether control at both ends, a Nether biome mix and one biome, each End "go") and, for every terrain design, the game's carved cells; `WorldDesignerParityTest` generates a World Type's Nether and End stems through the `WorldgenLevels` seam (S23) on both targets. `fixtures/worldgen-parity/` records carved cells too, so the engine's carvers are scored on vanilla's own biomes.
- Vitest gates as D13 for the Nether designs on 26.3 (reported on 26.4); the End as WL16 says (reported); carvers as D19 decides; each Nether control's direction on the game on both targets.
- A golden over every flow answer stays unchanged (`app/test/world-flows-design.test.ts`); designs written before part 2 lower to the same bytes (no `nether` or `end` field means Minecraft's).
- CI: the parity step's time is measured and its `timeout-minutes` set from it (B928 measured 2.6 and 5.1 minutes); the cloud run is recorded in the fixture's README.
- The in-game checks of the plan's section 7.

### D27 Budgets

- **First paint:** B1031 must lower it by at least 8 kB. The figure after B1031 is the batch's ceiling: no later brief may add more than 500 bytes, and the batch ends at or below the figure B1031 measured plus 1,000 bytes, never above the stop line. Every new screen part, worker code and the stand-ins stay lazy; plugin words (validator messages, search words) are measured, since they sit in first-paint plugin chunks.
- **Renderer:** at most 0.3 MB more for the batch (the carvers in the terrain worker included); stop at 20.8 MB.
- **`app.asar`:** at most 0.25 MB more.
- **Drag and maps:** D14 holds on every dimension: the coarse map within 250 ms of the throttle and the full biome map within 2 s of release on **MCSuperMods Nether**; the Side cut with carvers within 1.5 times today's; Try it's ground with carvers within 1.3 times today's (the spike measures today's, S27).
- **The AI prompt:** part 2's lines go in the worlds topic paid for by trims, or a raise line in ADR 0125 D7.

### Spike answers (B1030)

2026-12-07, measured on 26.3 and 26.4-snapshot-7 at three seeds, on the game through the `WorldgenLevels` seam and on dedicated servers, and in an Electron worker; evidence and the drafted facts in [`docs/reference/spikes/b1030/README.md`](../reference/spikes/b1030/README.md) and its `results/<target>/`.

| # | Question | Verdict | Answer |
|---|---|---|---|
| S13 | A Nether stem of the design's own | go | Loads on both targets; portals link both ways at scale 8; fortresses and bastions start where the biomes allow; the Nether's rules hold. |
| S14 | A Nether dimension type of the design's own | go with a change | Works when it states every Nether rule as its own attribute; its logical height decides portal height. Offered only for a roof above 256 (D16). |
| S15 | MCSuperMods Nether's five controls | go | All five move their measure in their stated direction at every seed on both targets; ranges in D16. |
| S16 | The allocator over a Nether climate | go | Within D5's accuracy over MSM's own table and over vanilla's; vanilla's table is a fact (`nether.climate`), the same on both targets; the wrong table misses by up to 5.2 points. |
| S17 | The Nether's chunk time | go | MCSuperMods Nether no slower than Minecraft's. |
| S18 | The End of a design and the dragon fight | go with a change | Vanilla's `end` settings with a data biome source lose `the_end` and with it the pillars and crystals; an End of its own settings with a distance mask keeps the whole fight (D17). |
| S19 | Outer island terms | go for one | **How much outer island land** (-0.1 to 0.1, ±17 %); "more islands" (+6 %) dropped. |
| S20 | `the_end` kept in the middle | go | With the own settings of S18; the fight needs it. Middle radius 1,024, outer term 1,100 to 1,500 (facts). |
| S21 | A World Type without the Nether or the End | recorded | One level; portals lead nowhere. Not offered. |
| S22 | Minecraft ids named | go | MCSuperMods Nether names none (draws without the Minecraft folder, stand-ins unchanged); Minecraft's Nether with own biomes and the End of my own need the folder. |
| S23 | The parity seam and the fight in a GameTest | go | `WorldgenLevels` makes both stems on both versions; a GameTest sees the middle's biome, the pillars' obsidian and the crystals; the dragon, exit portal and gateways stay in-game checks. |
| S24 | The game's carved cells | go | Datasets `results/<target>/carvers-*.json`; the same cells on both targets (99.9 % overworld); a river biome carves. |
| S25 | Exact or about right | about right | Carved share matched, cells 0.4 to 2.4 %; seeded per source chunk within 8 chunks by the source chunk's biome; the gate in D19. |
| S26 | Lava, water and air in carved cells | go | Only solid cells carved; fill from the aquifer, lava at or below min_y + 9 in the overworld and below the Nether's sea level. |
| S27 | Speed in an Electron worker | go with a change | Side cut 1.11 times, ground 1.02 times: go; the full Height pass 3.2 times: no carving there (D20). |
| S28 | Wider ranges for the weak controls | go with a change | How tall are the mountains 60 to 290; How jagged 0 to 16; F3 was the fixture's sampling (D24). |
| S29 | Minecraft's land's sea thresholds | go | -0.455, -0.19, -0.11, exact and the same on both targets; facts (D23). |

### Limits (part 2)

- L11 The Nether's biomes are vanilla's five, with their own features and structures; there are no Nether land kinds of my own (reserve B1046). The End's biomes are vanilla's.
- L12 The End offers only an End of the design's own settings that keeps `the_end` in the middle (B1030 S18, S20); the middle island, its pillars and crystals, the exit portal and the gateways stay Minecraft's, as observed on both targets. Vanilla's `end` settings with a data biome source are never written.
- L13 Carvers are drawn about right, not exact (B1030 S25), and labelled; the coarse pass and the full Height pass never carve; Try it carves only its window.
- L14 A world type the flows did not make opens at the nearest preset, not exactly; the card shows what changes. Flat and debug world types, and those with a Nether or End of their own, are not offered.
- L15 The Showcase card's land without the Minecraft folder uses B937's stand-ins (bedrock, ore veins and underground water approximate, unseen from above).
- L16 **Minecraft's Nether, my own biomes** and every End choice need the Minecraft folder to preview.
- L17 On 26.4-snapshot-7 an End of my own lays its outer biomes about 80 % like Minecraft's End (80.4 % of the biome grid, the shares within 2.2 points; 99.95 % on 26.3); the middle island and the fight are the same on both. The cause is not known (B1030 S18); reported, not gated, and a follow-up (reserve B1045).

### Risks (part 2)

- **Portals and the dragon fight.** A Nether or End of the design's own could break portal linking or the dragon fight. Mitigation: the spike checked both on both targets (S13, S14, S18: portals linked, the fight completed in an End of my own), only what passed is offered, the parity GameTest re-checks the middle's biome, the pillars and the crystals (S23), and the user checks a round trip, a roof above 256 and a dragon fight in game.
- **Carvers that cannot be matched by observation.** Mitigation: D19's two outcomes, decided by S25; "about right" with a label is acceptable, silence is not.
- **First paint** has 2,593 bytes left. Mitigation: B1031 wins room first (D27); a brief that would cross its ceiling stops and reports.
- **Renderer size** (0.5 MB to its stop line) and **the AI prompt** (236 characters). Mitigation: D27.
- **Parity time on CI** grows with the Nether and End designs and the carved cells. Mitigation: measured in B1041; fewer seeds for the Nether group if the step passes 25 minutes.
- **26.4 moves on.** Facts per target, as before.

### Vetoable defaults (part 2)

Work goes ahead on the user's standing word; these are put to the user at the close:

1. The Nether's three choices, with **Minecraft's Nether** the default; its biomes vanilla's, no Nether land kinds of my own; a Nether dimension type of the design's own only for a roof above 256 (D16, L11).
2. The End offers **An End of my own** (own settings naming vanilla's island density by id, `the_end` kept in the middle) with **How much outer island land** and its outer biomes, needing the Minecraft folder to preview and about 80 % like vanilla's outer layout on 26.4 (D17, L12, L17).
3. Leaving out the Nether or the End is not offered (D17).
4. Carvers are drawn by default, with a **Carved caves** switch, about right and labelled (B1030 S25), on the Side cut and Try it's ground but not the full Height pass (D19, D20).
5. The Showcase card is a look round Four Climes, and **Make this** opens the World designer flow at Blank (D21); no map-clip kind (reserve B1048).
6. A world type not made by the flows opens at the nearest preset after a card with both maps and the share kept, replacing its elements as one undo step; not offered for flat, debug or own-Nether or own-End world types (D22).
7. The wider ranges: **How tall are the mountains** 60 to 290 and **How jagged** 0 to 16 (D24).
8. One map worker while a design is open: the designer's serves the preview panel (D24).

## Status

**Part 2 proposed** (2026-12-07, the orchestrator): decisions D16 to D27, limits L11 to L16 and the part 2 risks and vetoable defaults above, with `docs/PLAN-world-designer-2.md` (briefs B1030 to B1044, reserves B1045 to B1049). **Amended from the spike B1030** the same day: D16 to D20, D23, D24, D25's carvers row, L12, L13, the new L17, a risk and vetoable defaults 1, 2, 4 and 7; the answers in "Spike answers (B1030)". Part 2 stands for implementation from wave V1 and is accepted at its close (B1044). D1 to D15 and the close below stand.

**Accepted with findings** (B930, 2026-12-06, the orchestrator). Proposed the same day on the user's request and choice "sliders and a live map"; amended from the spike B920; amended at the close in D2 (no cell cache) and D3 (the seven Minecraft ids). Briefs B920 to B929 and the reserve B936 ran, and after the close the reserves B937 and B938 (D3's stand-ins); reserves B931 to B935 and B939 did not.

**Vetoable defaults** to put to the user (work went ahead on the standing word "take the recommended options"): **Make them my own files** is one way (D9); vanilla biomes keep their own ores and structures, and nothing global changes (D6, reserve B932 only on the user's word); the five Make a world flows are presets of the designer and write designs (D8); designs of their own carry no cell cache, so what the map shows is what the game makes, at about 1.4 times vanilla's generation time on average (D2 as amended).
