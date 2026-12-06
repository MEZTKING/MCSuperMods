# ADR 0139: The World designer: one screen of plain controls over the live world map, lowered to a World Type

Filed as Proposed with `docs/PLAN-world-designer.md` (briefs B920 to B930, reserves B931 to B939) on 2026-12-06. The spike B920 amends it before wave W1.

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
- `dimension_type/<id>_type.json` only when the height, the roof or the daylight differ from the overworld's;
- `worldgen/biome/<id>/<land>.json` for each **land kind of my own** (D6), and tag entries under `tags/worldgen/biome/has_structure/` for the structures a land kind allows;
- placed features of its own (`worldgen/placed_feature/<id>/*.json`) only for "more of an ore" in a land kind of its own, referencing vanilla configured features by id.

Everything is under the design's own folder `<ns>:<id>/`; nothing replaces a vanilla file.

### D3 Two kinds of land

- **MCSuperMods land** (the default): the five flows' recipes made into one parameterised recipe with MSM's own noises and density functions. It previews without the user's Minecraft files.
- **Minecraft's land, reshaped**: the overworld's own named density functions referenced by id (for example the continents, erosion and ridges inputs) and wrapped with offsets and scales of the design's own; no vanilla file is copied. Its preview needs the jar, as **Like the overworld** does today.

The spike (B920) decides which controls each kind of land honours and records it in the plan's fact table; a control a land cannot honour is hidden for it, never left without effect.

### D4 The controls, in plain words

Groups and their first controls (names final at B926, wording per ADR 0130):

- **Land and sea:** How much land (mostly sea to mostly land), How big are the continents, Coastline (smooth to ragged), Sea level.
- **Hills and mountains:** How tall are the mountains, How jagged, How flat are the lowlands, Rivers (none, few, many).
- **Biomes:** Which biomes and how much of each, How big are the biomes, Warmer or colder, Wetter or drier.
- **Underground:** How many caves, How big are the caves, Underground water and lava (aquifers), Big ore veins, How deep the deepslate starts.
- **Ores** and **Structures:** per land kind of my own (D6).
- **Surface:** the rock, the top block of a land kind of my own.
- **World height:** lowest and highest block, within the target's `dimensionHeight` facts.

**More options** holds the ids, the exact numbers behind each control, the preview seed, the legacy random source and the per-ore counts. Every control says in **Where it goes** which file and field it changes. A preset strip on top starts from **Blank**, the five Make a world answers, or **Like Minecraft**.

### D5 Biomes

A biome mix is a list of vanilla biome ids with shares; MSM's own allocator turns the shares and the biome size into `multi_noise` parameter points (no vanilla parameter list is copied; the overworld's is not data in the jar, ADR 0119 D4). **Like Minecraft** uses the `minecraft:overworld` preset; its preview needs the lists the runtime's dev mode writes after one Play (B592) and says so until then.

### D6 Ores and structures act on land kinds of my own

A world type cannot change the ores or structures of a vanilla biome without changing them in every world that loads the mod: features and structures belong to biomes and structure sets, which are global, and Fabric loads a mod's data in every world. So:

- **Vanilla biomes keep their own ores and structures**, and the designer says so beside the controls.
- **A land kind of my own** is a biome MSM writes itself (as the Custom biome flow does: its own colours, grass and water, spawns by vanilla mob id, features by vanilla placed feature id, never a copied biome file). Its **Ores** (none, fewer, as normal, more, per ore) and **Structures** (which vanilla structures may start in it) act in this world type only. **Make it a land kind of my own** on a vanilla biome of the mix starts one with that biome's plain look chosen from MSM's own presets.
- Ore veins and aquifers are noise settings flags and act per world type.
- Changing vanilla structure spacing or vanilla placed features for every world is not offered (reserve B932, with a warning, only on the user's word).

### D7 The screen

The kind's Studio is the World designer: the controls in a column on the left, the live world map large on the right with its tabs **Biomes**, **Height** and **Side cut** (ADR 0119 D7), the preset strip, **Walk in it** (Try it's My world generation at the map's place), **Compare with vanilla** and the seed. While a control is dragged the map redraws its coarse pass for each change (throttled to one request per 100 ms, older work cancelled by the worker's token, ADR 0119 D5); on release the full map follows. The screen is its own lazy chunk.

### D8 Make a world writes designs

From this batch the five flows write one `msm:world_design` with their answers mapped onto controls. A design made by a flow lowers to the **same bytes** the flow writes today (a golden test over every answer of every flow); where the spike finds that impossible for a flow, the difference is listed and the five examples' goldens change once, with a CHANGELOG line. Worlds made by the flows before this batch open in the designer when a recogniser finds the flow answers that produce exactly their files; otherwise they stay with the detailed Studios.

### D9 Handing off to the detailed Studios

- **See the files** shows the lowered files in the detailed Studios read-only, each saying "Made by the world design <name>".
- **Make them my own files** turns the design into real elements of the existing worldgen kinds, as one undo step, and removes the design; the detailed Studios then edit them. It is one way, because edits to density functions cannot be read back as slider positions; the button says so before it acts.

### D10 Where people find it

Home's **Make a world** gets **Design my own world** first; the Creator's Worlds group a flow **World designer** (a design from a preset, opened at once); the palette **Open the World designer**; search words and questions ("design a world", "bigger continents", "more caves"); the detailed Studios of a design's files link back; Try it's My world generation lists designs (they are World Types); **Walk in it** from the designer. A Showcase card is reserve B933.

### D11 Both targets; facts in `packages/targets`

`TargetFacts.worldgen.designer?: WorldDesignerFacts`, **plugin API 1.38.0**, every member `@experimental`: the noise router fields the land writes, the vanilla density function ids **Minecraft's land, reshaped** wraps, the vanilla biome ids the mix offers with a plain name and a climate class, the structure ids and their `has_structure` tag ids, the ore placed and configured feature ids by ore, and whatever else the spike finds version-specific. Lowering per target uses existing facts too (`noiseSettingsDefaultBlock`, no `interpolated` on 26.4, `dimensionHeight`). A target without the fact has no World designer and says so. A design is values, so Upgrade project target moves it without a migration unless a fact's ids change.

### D12 Live view

The designer is the kind's live view (the map follows every edit); the preview panel shows the same `worldgen_map` for the element; `docs/LIVE-VIEW-AUDIT.md` gains the line (129 kinds, 120 with a live view).

### D13 Keeping it honest

- `fixtures/world-designer-parity/`: 12 to 16 designs at the ends and the middle of each control group, lowered per target. A parity GameTest generates them on the real server on both versions through the `WorldgenLevels` seam of ADR 0119 and records `expectations.json`; a Vitest test plays the same file through `@msm/terrain` at ADR 0119 D13's floors (biome cells 99.5 %, cells of the same class 99 %, surface height exact in 95 % of columns). On 26.4-snapshot-7 the `multi_noise` biome cells are reported, not gated.
- **No dead control:** a test moves every control from end to end and checks that the lowered files change; the parity run checks that each control moves the real world in its stated direction (more land gives more land columns, taller mountains a higher 95th percentile of surface height, more caves more air below sea level), measured on the game.

### D14 Budgets

- After a control moves: the coarse map within 250 ms of the throttle; the full biome map within 2 s of release; Height as ADR 0119 (coarse first).
- `app.asar` at most 0.25 MB more for the batch; first paint unchanged (the designer and its lowering code load on first open); the stop lines of ADR 0126 D4 hold.
- The AI helper's lines go in one topic file paid for by trims, or a raise line in ADR 0125 D7.

### D15 One mode

Plain words by default, **More options** at the bottom of every group (ADR 0130); every control is found by search (the findable rule).

## Limits

- L1 Features and structure markers on the map are "about there" (ADR 0119 D6); carvers and structure pieces are not drawn.
- L2 On 26.4-snapshot-7 biome borders are about right only; the map says so.
- L3 Vanilla biomes keep their own ores and structures (D6).
- L4 **Make them my own files** is one way (D9).
- L5 A World Type applies to new worlds only; an existing world keeps its land.
- L6 The Nether and the End are vanilla's (reserve B931 for designing them).
- L7 **Like Minecraft** and **Minecraft's land, reshaped** need the user's jar to preview, and the full biome layout one Play first.
- L8 A design is not a game's world setup; a game picks a design as **My own world type** (ADR 0132).

## Risks

- **Controls that do not move the game's world the way they say.** The spike measures each on the real game before a control is named; a control without a stable effect is dropped.
- **Speed while dragging.** Mitigation: coarse passes, the token, Height shaded from the coarse grid; measured in B920 and B926.
- **Byte-identical flows (D8).** If a flow cannot be reproduced exactly, its examples' goldens change once.
- **Feature order cycles** with land kinds of my own (ADR 0097); the validator reports them through `vanillaFeatureOrder`.
- **26.4 moves on.** Facts per target; the parity fixture re-run on the next 26.4 pin.

## Alternatives considered

- **A Studio over the loose elements the flows write.** Rejected: no place to keep slider positions, and reading them back from density functions is guesswork.
- **A project expander** (as `msm:rules`). Rejected: expanders patch existing elements only.
- **Overriding vanilla placed features and structure sets for ores and structures.** Rejected as a default: it changes every world that loads the mod (D6).
- **A two-way designer** that keeps detail edits. Rejected for the first version (D9).

## Consequences

- One element holds a whole world type and its answers; the five flows become presets of it.
- Plugin API 1.38.0; one new kind; one new lazy chunk.
- The parity fixture and its GameTest join the `engine-mod` job's parity steps.

## Status

Proposed (2026-12-06, the orchestrator, on the user's request and choice "sliders and a live map"). The spike B920 amends it; the close B930 accepts it with findings.
