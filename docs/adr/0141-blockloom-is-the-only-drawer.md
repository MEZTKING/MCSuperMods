# ADR 0141: Blockloom is the only drawer

Filed as Proposed on 2026-12-06 by the orchestrator, with the removal briefs B960 to B964 in the plan `docs/PLAN-picture-quality.md` (section 8; the plan was deleted at the close B949 and its inventory and notes moved into the findings below). Supersedes the drawing part of [ADR 0092](0092-minecraft-style-art.md); amends [ADR 0135](0135-blockloom-block-pictures.md) and [ADR 0140](0140-block-picture-taste-loop-and-quality-report.md).

## Context

MSM draws pictures with two engines today (checked 2026-12-06 at commit `11128730`):

- **MSM's own generator** (ADR 0092 option B, called **Classic** since ADR 0135): 101 recipes in `packages/plugins/library/src/art/` (38 block, 45 item, 13 entity (worn layers, patterns, boat and villager layers), 1 icon, 4 particle), the sprite renderer, hue-shifted ramps, clustered noise, `checkArtRules`, box skins with coats (`boxSkinArtPng`, `evenCoatArtPng`), seven pictures for the community game types (`communityGameArtPng`), and the vanilla parity painter (`assets/vanilla-parity/`, built on the same primitives). It draws every item, worn, mob, icon, particle and pattern picture, and every block recipe Blockloom has no material for.
- **Blockloom** (ADR 0135): `@blockloom/core` 1.1.0, vendored unchanged; 15 block recipes (`BLOCKLOOM_RECIPE_IDS`), by default; Classic draws those 15 too when the user picks it in **Settings > Pictures > Block picture style**.

On 2026-12-06 the user was asked whether to remove MSM's own drawer only for blocks or everywhere, and chose: **"Remove your style, only use Blockloom's"** (Classic everywhere). The user accepted that what Blockloom cannot draw (items, mob skins, paintings and the like) loses **Draw** until Blockloom supports it, and that those go on the Blockloom wishlist `docs/reference/blockloom-upstream.md`. The user owns Blockloom.

## Decision

### D1 One drawer

Blockloom is the only engine that draws a picture in MSM. MSM's own generator is removed: every recipe's drawing function, the sprite renderer (`canvas.ts`, `sprites.ts`, `sprites-items.ts`), `generator.ts`, `materials.ts`, `rules.ts` (`checkArtRules` and its constants), the box-skin and even-coat drawing in `skins.ts`, `recipes/community-games*.ts`, the vanilla parity painter's ramps and noise, the Classic contact sheet (`docs/reference/art/sheet.png`, `UPDATE_ART_SHEET`) and their tests and goldens. Nothing is kept behind a setting.

### D2 What stays, and why it is not a drawer

- **The recipe table** (`ART_RECIPE_IDS`, `ART_RECIPE_INFO`, `artRecipeInfo`): the list of picture slots (id, label, kind, size, frames, finishes, the placeholder pattern it stands for). `drawn` now means "Blockloom draws it". The ids stay because project tools, the AI helper's `create_texture` and the AI pictures slots name them.
- **`artPixels`, `artLookPng`, `artFramePngs`, `artPng`** keep their signatures: Blockloom where it draws the recipe, else the recipe's placeholder pattern (the stub path that exists today).
- **The placeholder patterns** (`placeholderPng`, the 70 patterns of ADR 0020 D3), the placeholder skins (`boxSkinPng`, `mobSkinPng`, `placeholderSkinPng`) and the painting placeholder (`paintingPng`): they are flat stand-ins that tell the game and the user "a picture goes here", as they did before ADR 0092, not a style of drawing.
- **Colour maths**: `colour.ts` (OKLab), `ramp.ts` (`generateRamp`, used by Make with AI's clean-up to quantise a result, ADR 0093), `palette.ts`, `noise.ts` (`hashSeed`, `rng`; the library's seeds). They draw nothing.
- **Box geometry** (`SkinBox`, `boxFaces`, `boxesOfGeoModel`, `HUMANOID_SKIN_BOXES`): moved from `art/skins.ts` to `assets/skin-boxes.ts`; the Mob Studio and Make a skin with AI use it.
- **`art/quality/`** (ADR 0140 D10) and **`art/taste/`** (ADR 0140 D2 to D6) with Blockloom knobs only.

### D3 What a picture slot gets, in order

1. The user's own picture, when the field has one (never replaced; D9).
2. **Blockloom's drawing**, when Blockloom has a material for the slot: the 15 recipes of ADR 0135 D3, and any further match B945 proves on the report (D4).
3. The slot's **placeholder pattern** (or placeholder skin or painting), in the asked colour.

Where Blockloom cannot draw a slot, the app says so in one plain sentence ("Blockloom can't draw this yet.") and offers the routes that remain: **Make with AI** (ADR 0093), **Choose picture…** and the painter, **Picture to texture** (ADR 0048), and **Start from Minecraft's picture** where it already exists (ADR 0129; read from the user's own client jar at run time, never bundled or exported, ADR 0011). MSM never ships a Mojang pixel.

### D4 Blockloom's reach

The 15 recipes of ADR 0135 D3. B945 may map more recipes only where the report (ADR 0140 D9) shows a Blockloom material that is the same thing: the storage block (`block`: metal and gem finishes to the nearest of Blockloom's metal blocks by colour, as `nearestOre` does for ores) and the copper ageing stages of the vanilla parity pictures (`copper_block`, `exposed_copper`, `weathered_copper`, `oxidized_copper`). Anything else waits for upstream (D11).

### D5 Draw in the app

- The Draw dialog offers only recipes Blockloom draws; its **What is it?** tiles, **Describe it** and variations follow (and the eight variants of ADR 0140 D2 apply to all of them).
- **Draw…** / **Draw it for me** appears only on a field whose slot Blockloom draws. Elsewhere the button is gone and the field shows the sentence of D3 with the remaining routes.
- Removed outright: **Draw a skin** in the Mob Studio, **Draw frames…** in the Particle Studio, Draw on item, worn, pattern, effect icon and villager look slots, and **New texture… > Start from > Drawn picture** for anything but a Blockloom block face.

### D6 The library's content

Flows, starters, examples, Surprise me and the vanilla parity pictures draw by D3: Blockloom for block faces it draws, placeholders for the rest. Mob skins in flows and presets are placeholder box skins (`boxSkinPng`) and even coats become `mobSkinPng`. The vanilla parity pictures (beds, cakes, torches, lanterns, signs, job sites, buckets, liquids and the rest) keep their shapes and layouts, which the game needs to read them, but are filled with the placeholder palette (`paletteOf`'s flat shades: no ramps, no clustered noise, no outline rules) instead of the painter's. Recipes whose fallback pattern is the wrong size or shape for their slot (the boat layers, the villager robe, glider wings, banner, shield and pot patterns, trim layers) get a fitting existing pattern or a flat fill of the layout's used area; no new drawn shapes are made. The `examples/` mirror and the fixtures built from library code are regenerated (`UPDATE_GOLDENS=1`); their behaviour, and so the parity tests on the game, do not change.

### D7 The AI helper

`create_texture` keeps its schema and recipe ids, so older chats and plans still run. For a recipe Blockloom draws it draws Blockloom's picture; for any other it writes the slot's placeholder, and the tool result says "Blockloom can't draw this yet; MSM put a plain placeholder there". The system prompt's texture paragraph says this in one sentence and lists only Blockloom's recipes in words, so it shrinks; the budget stays 110,300 characters (ADR 0125 D7) and the truth tests are repinned.

### D8 Make with AI, Try it, the Showcase and Home

- Make with AI's reference picture (`input_image`, the outline check and the picture shown after a failed retry, ADR 0093) is Blockloom's drawing where it draws the slot and the placeholder otherwise.
- Try it draws Minecraft's terrain and wood faces with Blockloom where the client jar is missing (ADR 0092 D16 as amended); stripped logs and every other block are the plain-colour cubes they already are for the rest.
- The Showcase's clips and stills, Home's gallery cards and the game hub's catalogue pictures follow D3 by themselves; no card is removed. Their caches keep `blockPictureCacheKey()`, which becomes the constant `blockloom@<engine version>`.

### D9 Old projects and the PNG notes

- A picture already in a project is the user's file: never redrawn, recoloured or deleted by this change, as ADR 0092 already says of every picture.
- Classic never wrote a note into its PNGs in any released build, and B943 was told on 2026-12-06 not to add the planned Classic note `msm-art` (ADR 0140 D7 as amended). So an old Classic picture cannot be told from any other picture of the user's, and MSM does not try.
- If a picture does carry an `msm-art` note (only possible from an unreleased test build), `readArtNote` reads it and reports it in plain words ("Drawn by MSM's earlier drawer: <recipe>"); **Draw again** then opens the Draw dialog on Blockloom's matching recipe where there is one, and shows the sentence of D3 where there is not. MSM never writes `msm-art`. The `blockloom` note (ADR 0135 D8, with ADR 0140's knobs and palette) is unchanged.

### D10 Settings

**Settings > Pictures > Block picture style** goes, with its search words, after B946 has landed **My style** in the same section. A stored `blockStyle: 'classic'` in the renderer's preferences is ignored on read and dropped on the next write; no notice (there is nothing to choose any more). `ArtLook.style`, `BlockPictureStyle`, `BLOCK_PICTURE_STYLES`, `BLOCK_PICTURE_STYLE_LABELS`, `blockPictureStyle` and `setBlockPictureStyle` are removed from the library.

### D11 Upstream

Every kind of picture that loses its drawing is a line on `docs/reference/blockloom-upstream.md` (U7 onwards): what MSM needs (size, frames, outline, transparency, layout), which slots wait for it, and the order the user would want them in. When a Blockloom tag adds one, reserve B950 picks it up and the slot gets **Draw** back.

## Limits

- L1 About 86 of the 101 slots have no drawing until Blockloom supports them (all 45 items, the 13 entity layers, the effect icon, the 4 particles and 23 block recipes such as polished stone, pillars, doors, trapdoors, saplings, crops, portals, plants and pots); mob skins and the community game pictures too.
- L2 Flows and examples look plainer where they used drawn items, skins and vanilla parity pictures; the Showcase's item and mob cards show placeholders.
- L3 Make with AI's results for slots Blockloom does not draw start from a placeholder reference, which carries the silhouette but not the shading; its outline check may need loosening (measured by B962).

## Alternatives considered

- **Remove Classic only for blocks** (keep MSM's drawer for items, skins and the rest). Offered to the user and not chosen.
- **Keep Classic behind a hidden setting.** Rejected: the user asked for MSM's style to go, and a hidden engine still costs tests, goldens and bundle size.
- **Mojang's pictures from the user's jar as the default for missing slots.** Rejected: ADR 0011 forbids writing them into a project or an export; **Start from Minecraft's picture** stays a choice the user makes.

## Consequences

- One engine to measure, tune and test; the quality batch (ADR 0140) becomes Blockloom-only.
- The library loses roughly 8,000 lines of drawing code and its goldens; the app's main chunk loses the recipes (measured by B960 with `tools/check-size`).
- Library counts change: "101 art recipes" becomes "101 picture slots, 16 drawn by Blockloom" (the root `CLAUDE.md`, at the close B949).
- The user sees fewer Draw buttons; each missing one says why and offers another way.

## Findings at the close (B949, 2026-12-06)

The removal ran as briefs B960 to B964 inside the picture quality batch (ADR 0140's findings give the waves Q1 to Q7): B961 (the AI helper), B962 (Make with AI's reference, Try it, the Showcase, Home) and B963 (Draw in the app) in Q3 beside B944 and B945, so the callers stopped asking for Classic pictures first; B960 (the library) alone in Q4; B964 (the setting) in Q5 beside B947; the words in B948 (Q6) and B949a. Reserves B965 to B969 not run. B941 and B943 dropped Classic while running.

### F1 Each decision's outcome

- **D1** Built by B960: `art/canvas.ts`, `sprites.ts`, `sprites-items.ts`, `generator.ts`, `materials.ts`, `rules.ts` (`checkArtRules`), `skins.ts` and the whole `art/recipes/` folder (every drawing function and the seven community game pictures) deleted; `docs/reference/art/sheet.png` and `UPDATE_ART_SHEET` gone; 11,773 lines of TypeScript removed and 1,600 added (`src/art` 11,986 to 4,498 lines with `taste/` and `quality/`). Nothing kept behind a setting.
- **D2** Built: the 101 rows live in `art/recipes.ts` (ids, labels, kinds, sizes, frames, finishes, fallbacks); `artPixels`, `artLookPng`, `artFramePngs` and `artPng` keep their signatures; the colour maths stays (`ART_HUE_SHIFT` moved to `art/ramp.ts` for the clean-up and the trim key); box geometry in `assets/skin-boxes.ts` (`boxFaces`, `SIDE_SHADE`, `faceLean`, `boxesOfGeoModel`, `HUMANOID_SKIN_BOXES`); `assets/png.ts` gains `placeholderShade`.
- **D3** Built: the user's picture, else Blockloom, else the slot's placeholder of its own size, frames included (a test over `ART_RECIPE_INFO`). The sentence is the constant `BLOCKLOOM_CANT_DRAW` ("Blockloom can't draw this yet.", `components/art/drawable.ts`) with the routes each field has.
- **D4** Built by B945 (ADR 0140 F9): the storage block in gem and metal finishes maps to the nearest Blockloom metal block (`nearestStorageBlock`); rough stays a placeholder. The copper stages were **not** mapped: Blockloom's coppers draw 8 to 79 colours and seams of 0.40 to 0.75, past `material:metal` in every finish and grain tried, so the vanilla parity copper stages are flat mixes of the metal and its patina. Blockloom draws **16 of the 101 slots** (F2).
- **D5** Built by B963: `drawable(field)` (a 16 by 16 field whose first kind is `block`, with a Blockloom recipe in the field's finish); the Draw dialog offers only `blockloomRecipesFor`; **Draw a skin**, **Draw frames…**, Draw on the Villager look Studio and **Drawn picture** for anything but a block face removed (test ids `entity-skin-cant-draw`, `particle-cant-draw`, `villager-type-cant-draw`, `new-texture-cant-draw`, `<testId>-cant`). No search words had been declared for Draw a skin or Draw frames in app code.
- **D6** Built by B960: flows, starters, examples and Surprise me draw by D3; mob, preset and vehicle skins are placeholder box skins (`boxSkinPng`, `mobSkinPng`, no coat or seed parameter); the vanilla parity painter imports nothing from `art/` (the same shapes and layouts in flat placeholder shades, items keep their silhouettes without an outline); banner and shield masks flat in `PATTERN_MASK_GREY`, trim layers in one of the trim key's eight greys over the worn region, glider wings and villager clothes as placeholder box skins, boat bodies the planks pattern repeated. `lucky_block`'s fallback is `plain` (its old `gem` is an item pattern on a clear ground). `UPDATE_GOLDENS=1` once: 415 PNGs and 18 project files of `examples/`, 50 PNGs and 1 project file of the sample fixtures, 19 jar and Java SHA-256 pins, the six preset skins; Blockloom's bytes and the quality goldens unchanged; behaviour and the parity GameTests unchanged.
- **D7** Built by B961: `create_texture` keeps all 101 ids (an old chat's `recipe: "sword"` succeeds); a recipe Blockloom does not draw writes the slot's placeholder with `placeholder: true` and `CREATE_TEXTURE_PLACEHOLDER_NOTE`; the prompt lists Blockloom's recipes only; `systemPrompt().length` 110,210 to 106,587 (budget 110,300 unchanged), the truth test checking the prompt's recipes against `BLOCKLOOM_RECIPE_IDS`. B960 folded the executor's own placeholder choice back into `artFramePngs` with no expected byte moving. Two phrases outside the brief also changed (`app-map.ts`, `read.ts`'s `list_starters`).
- **D8** Built by B962: Make with AI's reference is Blockloom's drawing or the recipe's placeholder (`DrawnReference.by`); Try it without the client jar draws the 11 terrain and wood recipes Blockloom draws (`DRAWN_RECIPES`), stripped logs, wood, stems and hyphae plain cubes; the Showcase, Home's gallery and the game hub keep their calls; `blockPictureCacheKey()` is `blockloom@<engine version>`. 31 of the 98 flow cards' looks are Blockloom's (`flow-clips.test.ts`). The outline check was **not** loosened (L3): a round blob still fails every placeholder but the ingot's (a wide rounded bar: a blob shares 0.579 of its marks and 0.684 of its area and passes), pinned as a known limit.
- **D9** Built: no picture in a project is touched; `readArtNote` reads an `msm-art` note and the Draw dialog names it in plain words; nothing writes it. `readClassicNote` and `CLASSIC_NOTE_KEYWORD` stay exported for that reporting (decided at this close, as D9 asks).
- **D10** Built by B964: the row, its catalogue line `block-style` and its words are gone (the **Pictures** heading now shows with **My style** only); a stored `blockStyle` is read, ignored and left out of the next write (a test); `BlockPictureStyle`, `BLOCK_PICTURE_STYLES`, `BLOCK_PICTURE_STYLE_LABELS`, `blockPictureStyle`, `setBlockPictureStyle`, `ArtLook.style`, `ArtPngOptions.style` and `TasteLook.style` removed; `blockPictureCacheKey()` takes no argument. My style's catalogue line took the removed words ("art style", "blockloom", "draw it for me", "drawn blocks", "pixel art"; B948).
- **D11** Built: U7 to U16 on the wishlist from the start, U17 to U21 from the report (ADR 0140 F10).

### F2 What each slot got

- **Blockloom draws 16 slots**: `plain`, `stone`, `cobblestone`, `bricks`, `ore`, `deepslate_ore`, `dirt`, `grass_top`, `grass_side`, `sand`, `gravel`, `planks`, `bark`, `log_top`, `leaves` (the opaque `leaves` material since B945) and `block` (the storage block, gem and metal finishes only).
- **The placeholder** (with the sentence and no Draw) stands in for the other 85: all 45 item slots, the 13 entity layers, the effect icon, the 4 particles and 22 block recipes (polished stone, pillar side and top, furnace-like front, stripped logs, doors, trapdoors, saplings, the four crop stages, portal and portal frame, strand, stalk, lichen, dripleaf, pot), plus the storage block in the rough finish; mob skins (placeholder box skins); the vanilla parity shapes (the placeholder palette, coppers as flat mixes). The seven community game pictures are gone (no content used them). Paintings keep their placeholder landscape.
- **For the user's look** (B962's list): Showcase cards wood-set (10 of 14 pictures), pet, crop, machine (3 of 4), vehicle skin, portal, sparkles, trader, fluid and rules show placeholders, with about 60 Home cards and 14 of the 18 game hub types.

### F3 Limits as found

L1 holds with 85 slots, not 86 (B945's storage block). L2 holds (F2's list). L3: the outline check was kept as it was; only the ingot's placeholder lets a blob through.

### F4 The words

The guide (`pictures.md` rewritten around Blockloom by B948, with "Removed on 2026-12-06" headings for Draw a skin, Particle frames and Block picture style so old links land; `entities-and-models.md`, `particles.md`, `block-types-and-plants.md`, `templates-and-examples.md`, `getting-started.md` by B949a), the app's "MSM's drawing" (now **Use Blockloom's drawing** or **Use the placeholder**, `fallbackLine`'s `by`, `AiGuard`'s `referenceBy`) and the Creator's help for Style, Shape, Picture and the lucky block's mark (a placeholder to paint over) no longer describe the earlier drawer. Search golden queries "draw a sword" (the Weapon flow first, the Blockloom sentence third, accepted), "why can't I draw a skin" and "block picture style" land on the guide.

### F5 Sizes before and after B960

`tools/check-size` from an empty `app/out`: renderer 20,189,853 to 20,117,188 bytes (19.3 to 19.2 MB), first paint 5,730,974 to 5,658,304 bytes (5.5 to 5.4 MB), main 9,781,213 to 9,781,627 bytes. B963 before it: the Draw dialog chunk 12,356 to 10,035 bytes, `drawable` 1,265 bytes in first paint. At the close, with the World designer's and Home's briefs merged since: renderer 19.3 MB, first paint 5,744,523 bytes (ADR 0140 F11).

### F6 Open follow-ups

- The ingot's placeholder lets a blob pass Make with AI's outline check (a tighter rule, such as the bar's straight edges, or a taller placeholder).
- A later prompt pass: `effects.ts`, `decide.ts` and `villagers-fluids.ts` still say pictures are made or drawn with `create_texture` (true, now placeholders).
- Reserve B965 a clearer placeholder look of MSM's own (flat shapes only, only on the user's word); B966 a Blockloom tag that draws items (with ADR 0140's B950); B967 to B969 free.

### F7 Upstream since

Blockloom's core 1.6.0 to 1.16.0 are finished on its branch `claude/core-1.7.0` but not yet tagged on GitHub: the user pushes the tags `core-v1.6.0` (fa5733a) and `core-v1.16.0` (38f7de2); then reserve B950 with B966 re-vendors the core by tag (ADR 0135 D1), runs the report before and after, gives **Draw** back to every slot the new tag draws, regenerates the flows' pictures for those slots and marks the wishlist entries done.

### F8 The inventory (moved from the plan's section 8.1)

As planned, surveyed at commit `11128730` by grepping the art module's exports (`artPng`, `artLookPng`, `artPixels`, `artFramePngs`, `minecraftArt`, `ART_RECIPE_*`, `artRecipeInfo`, `checkArtRules`, `boxSkinArt*`, `evenCoatArt*`, `communityGameArt*`, `ART_COATS`, `BlockPictureStyle` and the style functions, `PATTERN_RECIPES`) and the relative imports of `art/` across `app/`, `packages/`, `tools/`, `examples/`, `fixtures/`, `docs/guide/`, the e2e specs, the AI prompt and its truth tests and the search golden queries. "Blockloom" below means `blockloomDrawing`; "placeholder" means the recipe's `fallback` pattern drawn by `placeholderPixels` (ADR 0020 D3), as the stub path of `artPixels` already does.

| # | Use | Where | Today | After ADR 0141 | Brief |
|---|---|---|---|---|---|
| I1 | The 101 recipes' drawing functions | `packages/plugins/library/src/art/recipes/` (`blocks*.ts`, `items.ts`, `worn.ts`, `patterns.ts`, `icons.ts`, `boats-villagers.ts`, `games.ts`) | Classic draws 86 slots, and all 101 in the Classic style | Rows kept without `draw` (id, label, kind, size, frames, finishes, fallback; exported constants other files use, such as `TRIM_KEY_GREY`, `PATTERN_MASK_GREY`, `TRIM_STYLES`, `BANNER_SHAPES`, `POT_PICTURES`, kept as data); `drawn` true only for Blockloom's recipes; the rest draw their placeholder | B960 |
| I2 | The engine | `art/canvas.ts`, `sprites.ts`, `sprites-items.ts`, `generator.ts`, `materials.ts`, `rules.ts` (`checkArtRules`, `COLOUR_CAPS`, `ALPHA_LEVELS`, `LIGHTNESS_LIMITS`, `softAlpha`), `table.ts`'s drawing lookup, `draw.ts`'s Classic branch, `info.ts`'s `style` and `DrawContext.hueShift`, `artpng.ts`'s `style` option | Classic | Deleted; `draw.ts` is "Blockloom, else placeholder" | B960 |
| I3 | Colour maths | `art/colour.ts`, `ramp.ts`, `palette.ts`, `noise.ts` | Shared by Classic, `quality/`, `taste/`, Make with AI's clean-up (`minecraftArt.generateRamp`, `ART_HUE_SHIFT`) | Kept (not a drawer, ADR 0141 D2); `minecraftArt` exports only these, `quality` and `taste` | B960 |
| I4 | Box skins and even coats | `art/skins.ts` (`boxSkinArtPng`, `boxSkinArtPixels`, `evenCoatArtPng`, `evenCoatArtPixels`, `ART_COATS`, `ART_COAT_LABELS`, `ArtCoat`); callers `content/bundle.ts` (`skinTexture`, `mobSkinTexture`), `content/mob-presets.ts`, `content/mob-skins.ts`, `assets/vehicles/pictures.ts`, `examples/entities.ts` | Coats of fur, scales, smooth, stone, slime on a model's boxes | Placeholder skins (`boxSkinPng`, `mobSkinPng`); the coat answers in flows stay as data but no longer change pixels (say so in the flow's help text); geometry (`SkinBox`, `boxFaces`, `boxesOfGeoModel`, `HUMANOID_SKIN_BOXES`) moved to `assets/skin-boxes.ts` | B960 |
| I5 | Community game pictures | `art/recipes/community-games*.ts` (7 pictures), exported only, used by their tests | Classic | Deleted with the exports `COMMUNITY_GAME_ART*` and `communityGameArt*`; no content used them | B960 |
| I6 | The vanilla parity painter | `assets/vanilla-parity/` (`painter.ts`, `blocks.ts`, `items.ts`, `batch2.ts`): aged plates, doors, trapdoors, bars and stone, torch, lantern, chain, candle, bed, cake, berry bush, sign and hanging sign screens, plain block, ten item sprites, bucket, liquids, job site faces, profession apron; used by 13 starters (`bed`, `cake`, `backpack`, `copper-set`, `stone-set`, `wood-set`, `cave-plants`, `crop`, `lights`, `creative-tab`, `fluid`, `village-job`, `villagers-and-fluids`) | Classic primitives (ramps, clustered noise, sprite renderer) | Same shapes and layouts filled with the placeholder palette (flat shades, no ramps, no noise), no import from `art/`; the copper stages by B945's Blockloom copper drawing | B960 |
| I7 | Starters drawing directly | `starters/cave-plants.ts`, `desert-plants.ts`, `flower-pot.ts`, `pattern-art.ts` (banner, shield, trim and pot patterns, glider), `villager-look.ts`, `wood-set.ts` (boats, doors, trapdoors, stripped logs) | `artLookPng` | Unchanged calls; Blockloom for its recipes (planks, bark, log end, leaves), placeholders for the rest; pattern and trim layers keep `PATTERN_MASK_GREY` and `TRIM_KEY_GREY` so the game still dyes and trims them; a fallback of the wrong size or shape (boat and chest boat layers, villager robe, glider wings, pattern layers) gets a fitting existing pattern or a flat fill of the layout's used area | B960 |
| I8 | Every flow's textures | `content/bundle.ts` `texture()` and `pictureTexture()` (`artPng`), `content/effects.ts` (`effect_icon`), `content/particle.ts` (particles) | `artPng` | Unchanged calls; Blockloom or placeholder | B960 |
| I9 | Examples | `examples/vanilla-parity.ts` (`artLookPng`), every example built from starters | Classic | As I7 and I8 | B960 |
| I10 | The style model | `art/taste/` (`ArtKnobs` Classic part, hue shift 8 to 16, `familyOf` for MSM recipes, Classic branches of `drawVariants`) | Both engines | Blockloom knobs only; a pick with `engine: 'classic'` is dropped on read without a notice (only unreleased builds wrote them) | B960 |
| I11 | Library tests and goldens | `test/art.test.ts`, `art-blocks`, `art-items`, `art-worn`, `art-patterns`, `art-plants-3`, `art-boats-villagers`, `art-games`, `art-rules`, `drawn-art.test.ts`, `particle-flow`, `vanilla-parity-flows`, `mob-presets`, `community-games*.test.ts` (art parts), `art-taste` (Classic cases); `test/fixtures/art/` (15 folders), `test/fixtures/patterns/`, `test/fixtures/mob-presets/` | Pin Classic | Classic tests and goldens deleted; tests of the stub path, the fallback sizes and placeholder skins kept or added; `art-blockloom.test.ts`, `art-quality-checks.test.ts` and B941's report test kept | B960 |
| I12 | The Classic sheet | `docs/reference/art/README.md`, `sheet.png`, `UPDATE_ART_SHEET` | Classic contact sheet | Deleted; the README points to `docs/reference/art/quality/` (B941) | B960 |
| I13 | The `examples/` mirror | 13 folders, 507 PNGs; pinned by `packages/exporters/test/library.test.ts` | Many drawn by Classic | Regenerated (`UPDATE_GOLDENS=1`) | B960 (and B945 for its moved Blockloom pictures) |
| I14 | Fixtures built from library code | `packages/exporters/test/sample-*.golden.test.ts` (sample-mobs-and-commands calls `artLookPng` for the boat, chest boat and boat layer; the others through starters) and their content jar SHA-256 pins per target | Classic pictures inside | Regenerated (`UPDATE_GOLDENS=1`), pins updated; behaviour and the parity GameTests unchanged (pictures only) | B960 |
| I15 | Community repository pictures | `tools/community-repo/picture.ts` (`artPng('leaves')`, `artPng('gem')`) | Classic | Leaves by Blockloom, the gem a placeholder | B960 |
| I16 | The AI helper | `packages/ai/src/tools/propose.ts` (`ART_RECIPE_NAMES`, `createTextureInput`'s long description), `packages/ai/src/prompt/textures.ts` (`TEXTURES`, `TEXTURE_PROMPT_RECIPES`), `prompt/modes.ts` (line 17, "which pictures MSM drew"), `packages/ai/src/index.ts`, `packages/ai/test/tools.test.ts`; `app/src/renderer/src/ai/tool-executor.ts` (`create_texture` through `artFramePngs`); `app/test/ai-tool-executor.test.ts`, `ai-art-scenario.test.ts`, `ai-patterns.test.ts`, `ai-prompt-truth.test.ts`, `ai-prompt-truth-sources.ts` | Draws any of 101 recipes | Schema and ids unchanged; Blockloom for its recipes, else the placeholder with "Blockloom can't draw this yet" in the result; the prompt lists Blockloom's recipes only and says the rest in one sentence; budget 110,300 unchanged, repinned | B961 |
| I17 | The Draw dialog | `components/art/draw-model.ts` (options by picture kind, `SKIN_DRAW_OPTION`, `ART_COATS`, `boxSkinArt*`, `describes(option, style)`), `DrawPictureDialog.tsx` (More options' style choice, coats), `DrawButton.tsx` (`MAKE_IT_WITH_AI_INSTEAD`) | Every kind of picture | Blockloom recipes only; no skin option, no coats, no style choice | B963 |
| I18 | Draw buttons | `components/creator/CreatorImageField.tsx`, `components/ai-pictures/StudioAiPictures.tsx` (the Block and Item Studios' rows and slots), `components/texture-editor/NewTextureDialog.tsx` (**Start from > Drawn picture**), `TextureEditorDialog.tsx`, `studios/blocks-items/ParticleStudio.tsx` (**Draw frames…**), `studios/entities/SkinSection.tsx` (**Draw a skin**), `studios/entities/VillagerTypeStudio.tsx` | On every picture field | Only where the slot is a Blockloom recipe; elsewhere the sentence "Blockloom can't draw this yet." with the remaining routes; Draw a skin and Draw frames removed with their search words | B963 |
| I19 | Draw tests and e2e | `app/test/components/art/draw-dialog.test.tsx`, `draw-model.test.ts`, `draw-particles.test.tsx`, `draw-studios.test.tsx`, `app/test/components/entities/skin-section.test.tsx`; `app/e2e/art-path.spec.ts` (three tests: a drawn Gear set, Draw on a Block Studio row with Undo and New texture from a drawn picture; Draw frames and Draw a skin; Draw it for me on a Creator field) | Classic everywhere | Rewritten to blocks: test 1 keeps a block row and New texture from a Blockloom block; test 2 becomes "no Draw on a skin or particle field, the sentence shown, Make with AI offered"; test 3 on a block field | B963 |
| I20 | Make with AI's reference | `components/ai-pictures/reference.ts` (`artPixels`: `input_image`, the outline check, the picture shown after a failed retry); `cleanup.ts` (ramp, kept); tests `app/test/components/ai-pictures-cleanup.test.ts`, `-exact`, `-outline`, `-places.test.tsx`; `app/e2e/ai-pictures-path.spec.ts` (a block, then a skin and a painting) | Classic drawing | Blockloom or the placeholder (through the same `artPixels`); the outline check measured on placeholder references and loosened only with a recorded reason | B962 |
| I21 | Try it's drawn terrain | `tryit/render/fallback-colours.ts` (`DRAWN_RECIPES`: 13 recipes, `fallbackTexturePng`); `app/test/components/tryit/fallback-colours.test.ts` | Classic or Blockloom by the style | Blockloom's 11 of them (`blockloomDraws`); stripped logs become the plain-colour cubes the rest already are | B962 |
| I22 | Showcase, Home and the game hub | `showcase/drawn-still.ts`, `showcase/flow-clips.ts` (looks of gear, mobs, blocks), `components/home/gallery/card-picture.ts`, `gamehub/catalogue-model.ts` (`lucky_block`, `flag`, `timer` looks); `app/test/components/showcase/flow-clips.test.ts` | Classic looks | Unchanged calls, pictures follow; every card kept; a list of the cards now showing placeholders in the report for the user's look | B962 |
| I23 | The setting | `components/SettingsDialog.tsx` (Settings > Pictures > Block picture style), `components/settings-catalogue.ts` (its search words), `store/preferences.ts` (`blockStyle`, `setBlockPictureStyle` at start-up); library `art/blockloom/style.ts` (`BlockPictureStyle`, `BLOCK_PICTURE_STYLES`, `BLOCK_PICTURE_STYLE_LABELS`, `blockPictureStyle`, `setBlockPictureStyle`, `blockPictureCacheKey(style)`) | Blockloom or Classic | Removed; a stored `classic` ignored and dropped on the next write; `blockPictureCacheKey()` takes no argument | B964 |
| I24 | Guide, search and changelog | `docs/guide/pictures.md` (Draw a skin, Block picture style, Draw it for me), `more-options.md`, `ai-pictures.md`, `creator.md`, `first-mod.md`, `blocks-and-items.md`, `try-it.md`; `app/test/search/golden-queries.json` (`guide:pictures#draw-a-picture`); `CHANGELOG.md` | Describe Classic | Rewritten for Blockloom only | B948 |
| I25 | Counts and design | root `CLAUDE.md` ("101 art recipes", the Drawn art paragraph, "Classic kept"), `docs/DESIGN.md` Pictures paragraph, ADRs 0092 and 0135 status lines | Describe Classic | Updated at the close | B949 |
| I26 | Old projects and the Classic note | Projects' PNGs; the planned `msm-art` note (B943) | Classic PNGs carry no note in any released build | Untouched; `msm-art` never written, read only if present (ADR 0141 D9) | B943 (reader) |

**What loses its picture** (placeholder plus the sentence, until Blockloom draws it): all 45 item slots (tools, weapons, armour items, food, gems, ingots, discs, spawn eggs, bows and crossbows, bottles, templates, pattern sheets, sherds, the boat item, flags and timers); the 13 entity layers (armour, horse and wolf armour, trims, banner and shield patterns, glider wings, pot patterns, boat layers, the villager robe); the effect icon; the 4 particles; 23 block recipes (polished stone, pillar side and top, storage block (unless B945 matches it), furnace-like front, stripped logs, doors, trapdoors, saplings, the four crop stages, portal and portal frame, strand, stalk, lichen, dripleaf, pot); mob skins (placeholder box skins and coats); the vanilla parity shapes (placeholder palette, copper by Blockloom); the seven community game pictures (gone). **What keeps or gains a drawing:** the 15 Blockloom recipes (plain, stone, cobblestone, bricks, ore, deepslate ore, dirt, grass top and side, sand, gravel, planks, bark, log end, leaves), plus B945's matches (storage block, copper stages) if the report accepts them. **Unchanged:** paintings (their placeholder landscape), the user's own pictures, Picture to texture, Make with AI, Start from Minecraft's picture.

As built, the "After ADR 0141" column holds but for B945's matches: the storage block draws (gem and metal), the copper stages do not (F1, D4).

## Exception: the screen pictures (B1012, recorded at the client batch's close B1017, 2026-12-07)

[ADR 0142](0142-client-batch.md) D2 gives containers and machines screens of their own (`msm:screen`), and Blockloom draws no screen pictures. So the library draws the screens' GUI pictures itself, procedurally, in `packages/plugins/library/src/assets/gui.ts` (B1012): `screenBackgroundPng` (a grey panel with a raised edge, sunken slot frames, a big frame for a machine's main output, the player's inventory and hotbar frames, the empty outlines of the arrow and the flame, on a 256 by 256 picture with the rest transparent), `progressArrowPng` (24 by 17) and `fuelFlamePng` (14 by 14), the full bars the runtime cuts. This is an exception to D1's "no new drawing in MSM's code", limited to that file and to these flat shapes in flat shades (as D2's placeholders are): they are drawn from that description, never from a Mojang picture, and a user replaces them in the Screen Studio. They are not a picture slot (no recipe id, no **Draw**). When Blockloom can draw screen panels and bars (wishlist [U29](../reference/blockloom-upstream.md#u29-screen-panels-slot-frames-and-bars)), the library takes them from the core and this exception ends.

## Status

Proposed (2026-12-06, the orchestrator, on the user's choice of the same day: "Remove your style, only use Blockloom's"). **Accepted with findings at the picture quality batch's close (B949, 2026-12-06)**: D1 to D11 are built as the findings say; D4's copper stages were not mapped (the report refused them). In 1.5.22 (being released from commit `13c55706`); awaiting the user's look at the plainer flows and examples (F2).

**Vetoable defaults the user has not yet seen:** the placeholder palette for the vanilla parity shapes, with the coppers as flat mixes (D6); `create_texture` writing placeholders rather than refusing (D7); no notice for a stored Classic preference (D10); the outline check of Make with AI kept as it was, with the ingot's known gap (F1, D8); the lucky block's placeholder `plain` (D6).
