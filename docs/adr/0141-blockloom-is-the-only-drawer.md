# ADR 0141: Blockloom is the only drawer

Filed as Proposed on 2026-12-06 by the orchestrator, with the removal briefs B960 to B964 in `docs/PLAN-picture-quality.md` (section 8). Supersedes the drawing part of [ADR 0092](0092-minecraft-style-art.md); amends [ADR 0135](0135-blockloom-block-pictures.md) and [ADR 0140](0140-block-picture-taste-loop-and-quality-report.md).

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
- Library counts change: "101 art recipes" becomes "101 picture slots, 15 or more drawn by Blockloom" (the close B949 updates the root `CLAUDE.md`).
- The user sees fewer Draw buttons; each missing one says why and offers another way.

## Status

Proposed (2026-12-06, the orchestrator, on the user's choice of the same day: "Remove your style, only use Blockloom's"). Accepted with findings at the picture quality batch's close (B949).
