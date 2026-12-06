# ADR 0139: The World designer: one screen of plain controls over the live world map, lowered to a World Type

Filed as Proposed with `docs/PLAN-world-designer.md` (briefs B920 to B930, reserves B931 to B939) on 2026-12-06. Amended the same day from the spike B920 (`docs/reference/spikes/b920/README.md`): D2 to D5, D8, D11, D13, D14, L2, L9 and a new risk, with the section "Amendment after the spike (B920)" below.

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

**The cell cache** (B920 finding 7, orchestrator's choice (b)): for a design that is not a flow preset, MCSuperMods land wraps its land and cave terms in the target's cell cache type (the fact `cellCache`: `minecraft:interpolated` on 26.3, `minecraft:upscale` on 26.4), which the preview engine already reads (ADR 0119 F4). A flow preset writes exactly the files its flow writes today, with no cache (D8). A noise settings file writes only the fields the target lists (the fact `noiseSettingsFields`: 26.4 has no `default_block`).

### D3 Two kinds of land (and two for the flows)

- **MCSuperMods land** (the default): the five flows' recipes made into one parameterised recipe with MSM's own noises and density functions. It previews without the user's Minecraft files.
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
- L7 **Like Minecraft** and **Minecraft's land, reshaped** need the user's jar to preview, and the full biome layout one Play first.
- L8 A design is not a game's world setup; a game picks a design as **My own world type** (ADR 0132).
- L9 On **Minecraft's land, reshaped** only some controls apply (D3): the family, the sea level, fewer caves, the biome size, warmer or colder, wetter or drier and the biome mix; the rest are hidden for it and the screen says why.

## Risks

- **Controls that do not move the game's world the way they say.** The spike measures each on the real game before a control is named; a control without a stable effect is dropped.
- **Speed while dragging.** Mitigation: coarse passes, the token, Height shaded from the coarse grid; measured in B920 and B926.
- **Byte-identical flows (D8).** If a flow cannot be reproduced exactly, its examples' goldens change once.
- **Feature order cycles** with land kinds of my own (ADR 0097); the validator reports them through `vanillaFeatureOrder`.
- **26.4 moves on.** Facts per target; the parity fixture re-run on the next 26.4 pin.
- **MCSuperMods land is slower for the game to generate** (B920 S1): about 2 times vanilla's land a chunk at the terrain status (94 against 46 ms on 26.3, 66 against 30 ms on 26.4), half of it the noise caves, because the flows' recipe uses no cell cache. Mitigation (orchestrator's choice (b) of the spike's two options): designs that are not flow presets wrap their land and caves in the target's cell cache (D2); flow presets keep their bytes and so today's generation speed, and the guide says so. B928 measures the chunk time with and without the cache; reserve B936 falls back to option (a) (no cache, a guide line) if the cache changes the land or breaks parity.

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

## Status

Proposed (2026-12-06, the orchestrator, on the user's request and choice "sliders and a live map"). Amended from the spike B920 the same day; the close B930 accepts it with findings.
