# ADR 0147: Try it follow-ups: closer to the game and to the user's own project

Drafted by the orchestrator on 2026-12-09, from the user's standing order of batches (Rules on Paper, Copy a building, Convert a world, **the Try it follow-ups**, then the Redstone follow-ups B1091 and B1089) and their words "do all the recommended" and "keep going and publishing". The plan is `docs/PLAN-try-it-follow-ups.md` (briefs B1156 to B1178, reserves B1179 to B1183). It amends [ADR 0085](0085-try-it-in-app-test-area.md) (Try it) and [ADR 0087](0087-try-it-worlds.md) (its grounds); where this ADR and those differ, this one stands once accepted.

**Status: Proposed (2026-12-09).** The spikes B1156 (on the game) and B1157 (in the app) answer TQ1 to TQ18; the orchestrator folds their answers into an "Amendment after the spikes" section before wave 1.

## Context

Try it ([ADR 0085](0085-try-it-in-app-test-area.md), accepted with findings at B403) is MSM's own simulation of a project, drawn inside the app: the user walks among their blocks, spawns their mobs and watches their rules run, with **Play in Minecraft** one click away. Since B403 it has grown in every batch (functions and the game's own commands, ADR 0120; games and practice players, ADRs 0117 and 0132; the redstone signal engine measured tick for tick, ADR 0138; the client batch's screens, displays and emitters, ADR 0142; the generated ground and walking into assemblies, ADRs 0119 and 0122). What it still does not do, from ADR 0085's open follow-ups and limits (L1 to L24), ADR 0087's follow-ups, the later ADRs' Try it lines (0101, 0112, 0117, 0119, 0122, 0132, 0138, 0142), `docs/HANDOFF.md` ("thin vanilla blocks' shapes in Try it") and the guide's limits table (`docs/guide/try-it.md#limits`), checked against the code on 2026-12-09:

- **Minecraft's own blocks are full cubes.** Every vanilla block that is not a redstone part is a prop with a whole-block box (`packages/sim/src/blocks/catalogue.ts`, `shapes()`): stairs, slabs, carpets, snow layers, flowers, tall grass, rails, fences and beds stop the player as cubes. On a Flat world this is a curiosity; on **From my world**, **My world generation** and a copied building (ADR 0145) it is what the user walks on. Redstone parts already have shapes, by eye (B910; ADR 0138 "Plain rails and thin vanilla blocks ... need a shape source in `TargetFacts` first").
- **Screens are mock-ups.** Containers, machines, bags and merchants open MSM-drawn windows marked **Mock-up**; no item moves, nothing is smelted or crafted (L11). A container's items already live in the world's block entity data (`commands/containers.ts`) and comparators read them (ADR 0138), so the data is there but the hand cannot move it.
- **Mobs only wander and a hit removes them** (L3, D6). `entity.hurt` and `entity.damaged` never reach scripts; `msm:on_hurt` never fires; a mob's goals (`wander`, `look_at_player`, `look_around`, `melee_attack`, `flee`, `follow`, `ranged_attack`, `tempt`, `panic`, `leap_at_target`, and the habits of ADR 0109) are not run.
- **Items' held and worn events never fire.** `msm:while_held` and `msm:while_worn` are in the trigger table (`events/definitions.ts`) but nothing ticks them; Try it has no armour slots. The Script API's `key.*` and `vehicle.*` events are said, not sent.
- **No light.** deepslate draws no light (T3); light levels are said, not drawn (L7); night does not darken the area; a lamp or a glowing block looks the same in the dark.
- **Minecraft's sounds are captions** (L13), although since Live views 3 ([ADR 0121](0121-live-views-looks-and-sounds.md) D1) the app plays them from the user's own asset store (`app/src/renderer/src/audio/`). Try it still shows "Minecraft sound: it plays only in the game." (`tryit/effects.ts`).
- **Portals do not take you anywhere** (L12); `light_portal` is "Only in Minecraft"; frames are not checked. Yet the generated ground can now draw any project dimension, and the Nether and the End since ADR 0139 Part 2.
- **From my world reads only the Overworld**, no block entities and no entities, refuses LZ4 chunks, and centres on the spawn or typed coordinates (ADR 0087 D3, D4). Copy a building's reader (`packages/interop/src/world/box.ts`, `readWorldBox`, ADR 0145 D4) now reads any box of any dimension with block entities and entities.
- **Pictures**: animated textures show their first frame and pictures over 16 by 16 are cut down (L23).
- **Saplings never become trees** (L9), though `@msm/terrain` places tree features for the generated ground.
- **Not drawn in the 3D view**: practice players (reserve B914), held items at a mob's hand, thrown trails and `msm:display` items (ADR 0142 CL14); chips about a mob sit at the top of the picture, not above the mob.
- **Smaller gaps**: doors age half by half; scaffolding neither holds a standing player nor falls; nothing checks support (torches, vines and pods float); `knows item` misreads berry-style block items; the hanging sign's wall facing is unchecked against the runtime; opening a door logs nothing; container sounds are captions; the look resets after a Studio; placement uses the last tick's look; the picker lists at most 60 vanilla props (`PROP_LIST_LIMIT`); `TriggerEngine` never unsubscribes from `world.onChange`; Turbo has no `inputs` for `@msm/sim#test`; the geo renderer leaks `CULL_FACE` (Try it resets it, the structure preview does not mark real opacity).
- **No WebGL on a PC whose GPU is blocked** (T9, HANDOFF question 6): the app sets no SwiftShader flag, so such a PC sees "WebGL is not available" in Try it and every preview.
- **Honesty gaps** (D10 of ADR 0085): no sim-parity scenarios for the twenty block types of ADR 0094 (110 scenarios today, none for beds, cakes, candles, ladders, torches, lanterns, signs, hanging signs, sea pickles, vines, carpets, layers, rods, stems, cocoa or scaffolding), weathering, `on_trade`, `on_entity_inside` and vehicles' events.
- **Edits re-lower the whole project** 300 ms after each change (`tryit/session-source.ts`, `LOWER_DEBOUNCE_MS`), not the element (D4 of ADR 0085 promised the element). Whether this is slow enough to matter is not measured.

Facts the batch needs and does not have: the collision and outline shape, light emission, light blocking, sound type, friction, speed and jump factors and "can be replaced" of every block state of each target; light levels the game gives in known layouts; the damage a hand and each vanilla weapon deal to a mob and the time a mob stays hurt; how the game crafts and smelts a set of inputs; how a project portal's frame lights and fills; the LZ4 framing of a region chunk; the field names of `Data.spawn` and of a single-player player's position in a 26.x `level.dat`; the cost of drawing light, animated atlases and real shapes under SwiftShader; the cost of lowering a large project.

## Decision

### D1. What this batch is, and what does not change

Try it gets closer to the game where a mod maker looks, in this order of value: the ground they walk on, the screens of their blocks, their mobs, their items, light and sound, their portals and worlds, their pictures and trees, and what is drawn. It stays a **preview** (ADR 0085 D1): the strip **"Preview, not the real game."** with **Play in Minecraft** stays on every ground (D7), the player still has no health, hunger, damage or loot of their own (D6 for the player stands), the area stays 48 by 48 by 32 and unsaved (L15), and mirroring a real server stays deferred (D15). Every behaviour this ADR adds belongs to one of ADR 0085 D5's levels, said in the table "What moves between levels" below, and anything not run is still said as "Only in Minecraft" once.

### D2. Minecraft's blocks take their real shapes

Every vanilla block state stops, holds and outlines as it does in the game: stairs and slabs are steps, carpets and snow layers are thin, flowers, grass, torches, rails and buttons let the player through, fences and walls are 1.5 blocks tall to the player, beds are 9/16 high. The shapes come from a sweep of every block state on each target's real server (D16), not by eye; the redstone parts' shapes read by eye in `blocks/shapes.ts` (B910) are replaced by the measured ones. A placed block replaces what the game lets it replace (grass, snow layers of one, water) from the same sweep. Walking surfaces follow the measured friction, speed and jump factors: ice slides, slime and honey slow or stick, soul sand slows. The player gains **sprinting** (double tap forward or the sprint key), **sneaking stops at an edge**, and **swimming** in water and lava (sinking, rising with jump, the game's slower speed), all labelled approximate. Project blocks keep their own shapes (`msm:shape`, the block types).

### D3. Screens that work

Containers, bags, machines and a vanilla crafting table, furnace, smoker, blast furnace, chest, barrel, hopper, dispenser and dropper open working screens: items move between the hotbar and the screen by click and shift-click (a right-click takes half a stack), and stay in the block (the same block entity data comparators and hoppers already read). A machine (`msm:machine`, ADR 0075) and a furnace run their recipes with fuel over the recipe's time, the arrow and the flame drawn as they fill, the output ready to take; a crafting table crafts by the project's recipes and vanilla's (read from the user's jar through the existing `minecraft:dataFiles` channel, never bundled), taking one of each input. `item.crafted` and the crafting Rules trigger fire. The screen is the shared drawing of the Screen Studio (ADR 0142) where the block names one, else MSM's mock-up layout; the **Mock-up** label goes from screens that work and stays on merchants (traders still pay nothing, L22). Special recipes the game builds in code (fireworks, banner copying, map cloning, dyeing armour, and the like) are said, not run.

### D4. Mobs that live (amends ADR 0085 D6 for mobs only)

A mob has its health from its definition. A hit deals the damage of what the player holds (the bare hand, a project item's attack damage from its lowered `attribute_modifiers`, a vanilla weapon's from the measured facts), the mob flashes red and is hurt for the measured time (a hit while hurt does nothing), `msm:on_hurt`, `entity.hurt` and `entity.damaged` fire, and at 0 it dies: `msm:on_death` and `entity.death` fire, its loot table is rolled by `@msm/sim` `loot/` and listed in **What happened** ("Would drop 2 Ruby"), not given. Its health shows on its name plate while hurt ("12 of 20"). **Shift and hit** still removes a mob at once, as today. Armour, enchantments, the attack cooldown, critical hits, knock-back and effects on damage are said, not run. The player's own health stays out (D1).

### D5. Mobs follow their goals, about right

A mob runs the goals its definition lists, by priority: `wander` (as today), `look_at_player`, `look_around`, `tempt` (follows you holding a listed item), `follow` (its owner or kind), `flee` and `panic` (runs from you, or when hurt), `melee_attack` and `leap_at_target` (chases you; a blow is a chip "Would hit you for 3", no health of yours changes), `ranged_attack` (keeps its distance and shoots its projectile's look; a hit is a chip), and the movement modes of ADR 0071 (`hover`, `phase`, swimmers in water). Paths are found on the area's grid by MSM's own search, with the mob's width and height, steps up of one block and falls of three. Swooping, roosting, collecting, digging, playing dead, bartering, the dash, breeding, taming by use and riding stay "Only in Minecraft". The name plate's "wanders only in the preview" becomes "moves about right in the preview".

### D6. What you hold and wear runs; keys and vehicles reach scripts

`msm:while_held` fires for the item in the hand (and the off hand, which gains a slot: `F` swaps, as in the game) every `interval_ticks`; `msm:while_worn` fires for armour worn in four new slots beside the hotbar (**Wear** on an armour item, or the use key, puts it on; a click takes it off). The Script API events `key.pressed`, `key.released` and the `vehicle.*` events reach scripts in the worker, as the key and vehicle engines already fire their format events. `TriggerEngine` unsubscribes when its source is replaced.

### D7. Light is drawn, and night falls

`@msm/sim` keeps block light and sky light for every cell of the area by the game's rules (a source's level spreading and dropping by one a block and by what each block blocks; sky light 15 from the open sky down, dropping under blocks that block it), from the measured emission and blocking of each state (D16) and a project block's own `luminance`. The area is drawn darker where light is low and darker still at night by the area's clock, with the project dimension's ambient light and fixed time when one is chosen as **Sky**. The side panel reads "Light here: 12 from blocks, 15 from the sky". A **Light** switch in the side panel turns the drawing off (today's look). Light levels are first-level ("shown as in the game") where scenarios check them (D17); how bright a level is drawn is approximate (the game's own brightness curve, smooth lighting and shading are the client's).

### D8. Minecraft's sounds play

With the Minecraft folder set up, Try it plays Minecraft's own sounds from the user's asset store through the app's player (`audio/`, ADR 0121): placing, breaking and stepping on any block by its measured sound type (project blocks by their `sound_type` or own sounds, ADR 0105), doors, trapdoors, gates, buttons, levers and containers opening and closing, a mob's own events, and `playsound` of a vanilla event. Footsteps follow the distance walked. Without the folder they stay captions, as today. Sounds are heard flat, as everywhere in the app (ADR 0121 D2). A **Sounds** switch in the side panel mutes them.

### D9. Portals take you there

A project portal frame lights as the runtime lights it (the igniter, or the `light_portal` action), filling the frame's inside with the portal block when the frame is whole and the size the runtime accepts, and saying why not otherwise. Standing in a portal for its travel time takes the player to its destination: the area becomes a window of that dimension's land (the generated ground of ADR 0119, project dimensions and, with the Minecraft folder, vanilla's Nether and End), with an exit portal built where the runtime would build one (`arrival: "portal"`) or the player on the surface (`"surface"`). **Back** (or stepping into the exit portal) returns to the area left, as it was. One area is kept to come back to. A vanilla Nether portal of obsidian travels to vanilla's Nether the same way.

### D10. From my world reads the whole save

**From my world** asks which dimension (the Overworld, the Nether, the End and the save's own dimensions under `dimensions/`) and where (the spawn, **Where I last stood** from the single-player player in `level.dat`, or typed coordinates), and reads the area through Copy a building's `readWorldBox` instead of ADR 0087's area reader. It brings the block entities (chests' and furnaces' items into D3's screens, signs' text, banners, command blocks' commands, which run as command blocks run in Try it), item frames and armour stands (frames as the redstone engine's things), and the project's own mobs in the area (other mobs are counted in one line). LZ4 chunks (`region-file-compression=lz4`) are read by a small decoder of MSM's own in `@msm/interop` (no new dependency). `Data.spawn` is read with the field names a real 26.x save has (TQ9). The save is still never written (ADR 0087 D2).

### D11. Pictures as the game draws them

Animated textures play by their `.mcmeta` (frame time, frame order, `interpolate`) in Try it, and pictures larger than 16 by 16 (and non-square animation strips) keep their size, through an atlas of Try it's own (`tryit/render/atlas.ts`) rather than deepslate's 16-by-16 tiles. Animation runs on the clock, so pausing Try it pauses it.

### D12. Saplings grow into trees

**Grow** on a sapling whose definition names a tree feature (ADR 0069), or on a vanilla sapling with the Minecraft folder, places the tree through `@msm/terrain`'s feature placement in the terrain worker, as My world generation places trees, seeded by the spot, and says it is about right. A sapling with no room says so.

### D13. More is drawn in the 3D view

Practice players are drawn as players (MSM's own body, the team's colour; reserve B914 of ADR 0132), mobs hold their held items at the hand bones and aim as in the preview panel (ADR 0142 D5), thrown things draw their trails, `msm:display` blocks draw their items, and chips about a mob are drawn above that mob through the camera's projection. Mobs are drawn in one batched pass when the spike shows a gain (TQ15).

### D14. The smaller fixes

Doors age both halves together; scaffolding holds a player standing on it and falls when nothing holds it within its distance, as the runtime's does; blocks that need support (torches, lanterns, vines, cocoa, carpets, plants, rails, buttons and levers on their face) drop when it goes, by a support rule per block type of ADR 0067 and 0094 and the measured "replaceable" and shapes for vanilla's; `knows item` reads berry-style block items; the hanging sign's wall facing matches the runtime (a scenario); opening and closing a door, trapdoor or gate is one line in **What happened**; the look stays after a Studio; placing uses the look of the frame the click was made in; the picker lists every vanilla block with a search box instead of 60; `@msm/sim#test` gains Turbo inputs; the geo renderer restores `CULL_FACE` and the structure preview marks real opacity.

### D15. Software drawing when the GPU is blocked

When WebGL is not available, the message in Try it and every preview offers **Use software drawing**, which restarts the app with Chromium's software renderer (SwiftShader; the switches verify at implementation) and is remembered in Settings > **Looks** as **Draw without the graphics card**. It is never turned on by itself, because it is slower and the user should know why. **Smaller picture** is on under software drawing, as today.

### D16. Facts measured on the game, loaded lazily

- A parity sweep, `BlockStateSweepParityTest` in `engine-mod/parity` (the pattern of `PistonSweepParityTest`), places every block state of each target on its own server and reads, through the game's own methods (no method body read; ADR clean room), its collision and outline shapes, light emission, light blocking, sound type with its five events, volume and pitch, friction, speed and jump factors, and whether it can be replaced; it fails when the committed facts differ from the game, and `-PupdateBlockStates` rewrites the JSON a tool packs into the targets.
- Plugin API **1.47.0** (additive, `@experimental`; the next free minor if another plan takes it first): `Target.loadPreviewFacts?(): Promise<PreviewFacts>`, loaded on first use like `loadBuildingFacts` (ADR 0145), so first paint does not carry the tables. `PreviewFacts` holds `blockStates` (a shape table and per-block rows of shapes, light, sound type and surface factors), `soundTypes` (each type's event ids, volume and pitch), `mobLife` (the hand's damage, each vanilla weapon's, the hurt time), `light` (what the sim's light needs beyond the rows) and `portal` and `cooking` numbers where the spike finds them version-shaped. 26.4's tables are differences from 26.3's.
- Version facts stay only in `packages/targets`; `@msm/sim` takes them as arguments (its rule).

### D17. Keeping it honest

ADR 0085 D10 holds: a first-level behaviour needs a sim-parity scenario played by `MsmSimParityGameTest` on both targets and by `packages/sim/test/sim-parity.test.ts`. The scenario format gains steps and checks for light levels at a position, a mob's health after hits and its death, a crafting grid's result, a furnace's and a machine's output after a number of ticks, a portal frame lit and filled, items moved into and out of a container, and held and worn events' ticks. The batch adds scenarios for the twenty block types of ADR 0094, weathering, `on_trade`, `on_entity_inside` and vehicles' events (ADR 0085's open follow-ups), the hanging sign's wall facing, doors ageing, and scaffolding. The shapes, light emission, sounds and surfaces are checked by the sweep itself (D16). What cannot be put in a scenario (goals, paths, the brightness drawn, footsteps, trees, travel) is labelled "about right".

### D18. Edits show faster, if the spike says they are slow

When the spike measures a whole-project lowering above **150 ms** median on a large project (TQ11), Try it lowers only the elements an edit touched and those that depend on them (core's lowering already tags each output file with its `elementId`; expanders such as the Rules compiler run again whole when any of their inputs change), keeping the rest of the file map; a test compares the result with a whole lowering after a run of random edits. Below the bar, nothing changes and the follow-up is closed with the numbers.

### D19. Budgets and dependencies

No new dependency (the LZ4 decoder is MSM's own, about 100 lines; the light engine, path search and recipe matching are MSM's own). New renderer code is lazy and inside Try it's chunks; the facts tables are a lazy chunk of the targets. First paint: +0 for every brief but D15's setting line and the findable words (the plan's shares), under the ceiling the fold writes (about 5,625,000 bytes; stop line 5,767,168). The renderer stays under its stop line (21.8 MB); `app.asar` under its stop line (33 MB), measured at the fold. Try it's frame rate under SwiftShader at 640 by 360 stays at or above ADR 0085 D11's bar (20 frames a second) with light, real shapes and animated pictures all on, on the grid, a Flat world and a From my world area.

### D20. Everything visible live and findable

No kind is added (130 stay). The live view audit's surface row for Try it gains the batch's lines at the close. Every new thing a user can open or switch (Use software drawing, the Light and Sounds switches, Back from a portal, the dimension and Where I last stood in From my world, worn slots) gets search words and a golden query (ADR 0124 D15).

## What moves between levels (ADR 0085 D5)

| Behaviour | Before | After |
|---|---|---|
| Vanilla blocks' shapes, surfaces, "can be replaced" | Not simulated (full-cube props) | Shown as in the game (the sweep) |
| Items moved in screens; crafting results; furnace and machine output and times | Not simulated (mock-ups) | Shown as in the game (scenarios) |
| Special crafting recipes; hoppers' and droppers' item rules beyond the redstone engine's | Not simulated | Still said |
| A mob's health, hurt time, death and loot roll | Not simulated (a hit removes) | Shown as in the game for health, hurt time and death (scenarios); the roll is MSM's own (ADR 0120's loot) |
| A mob's goals and paths | Not simulated | Approximate, labelled |
| `while_held`, `while_worn`, key and vehicle script events | Not fired | Shown as in the game for the ticks (scenarios) |
| Light levels | Said | Shown as in the game (scenarios); the brightness drawn approximate |
| Minecraft's sounds | Captions | Played; footstep timing approximate |
| Portal frames lighting | Not simulated | Shown as in the game (scenarios) |
| Travel | Not simulated | Approximate (a window of the destination) |
| Animated and large pictures | First frame, cut to 16 | Drawn as in the game's atlas (looks are checked as "something drew", L17) |
| Trees from saplings | Not simulated | Approximate (the terrain engine's features) |
| The player's health, hunger, damage | Not simulated | Not simulated (D1) |

## Alternatives considered

- **Mirror a headless server (ADR 0085 D15).** It would give real shapes, light, crafting and mob AI at once, but needs Java, the server jar, the EULA flow, a restart per new block and a client to draw it; its verdict in ADR 0085 stands. This batch takes the server's truth as **measured facts** (D16) and scenarios (D17) instead, which keeps Try it instant and offline.
- **Shapes by eye or from the models.** A block model's elements are its looks, not its shapes (a fence's model is a post, its collision 1.5 tall; a carpet's model is thin and so is its shape, but a bed's is not its collision). Reading the game's own shapes through a sweep is exact and costs one GameTest; by eye is how B910 did the redstone parts and is what this replaces.
- **Keeping mobs without health (ADR 0085 D6 as is).** D6's reason was that balance cannot be judged in a simulation that does not run the game's combat. That stays true for the player; but `on_hurt`, `entity.hurt` and death are behaviour a mod maker writes rules and scripts for, and without health they could only be said. Health, hurt time and death are measured (D17); the rest of combat is said.
- **Drawing light with deepslate's own pipeline.** deepslate has no light (T3); Try it already builds its chunks through the renderer's internals (B385), so light is applied there as vertex colour, not by changing deepslate (never forked or patched in `node_modules`).
- **A bigger area.** Several follow-ups ask for it (ADR 0119 reserve B594). The spike measures 64 by 64 by 48 with the batch's drawing (TQ16); the change itself touches every part of `@msm/sim` that reads `AREA_SIZE_*`, so it is reserve B1180, not part of this batch.
- **Bedrock worlds in From my world.** Convert a world's reader (`@msm/interop` `bedrock/`, ADR 0146) could feed it through its measured state tables; it is reserve B1179, beside Convert a world's own reserve B1155.

## Consequences

- A mod maker walks their own world on its real shapes, in its real light, hears it, opens their machines and sees them work, hits their mobs and watches them chase, flee, hurt and die, wears their armour, steps through their portal into their dimension, and sees their animated textures, before pressing Play.
- `@msm/sim` gains `light/`, `screens/`, `sounds/`, `travel/`, `entities/life.ts`, `entities/goals/` and a recipe matcher; each says what it does not run. The sim's restating of the runtime grows; D16's sweep and D17's scenarios bound it.
- Plugin API 1.47.0 (`PreviewFacts`), a new parity sweep in `engine-mod/parity`, a packing tool in `tools/`, more scenarios in `fixtures/sim-parity/`.
- ADR 0085: D6 amended for mobs (D4 here); limits L2, L3, L7, L9, L11, L12, L13, L14, L20, L23 narrowed (see "Limits" below); D5's levels moved as the table says. ADR 0087: D1 and D3 to D5 widened (D10 here; the area reader stays for anything else that uses it).
- The guide's limits table (`docs/guide/try-it.md#limits`) is rewritten at the end of the batch; the AI helper's Try it lines change with it.
- DESIGN §8 "Try it" and the ROADMAP's Try it section change at the close.

## Limits (TL1 to TL16, said in the guide)

| # | Limit | Why |
|---|---|---|
| TL1 | A pass in Try it is still not a pass in the game. | MSM's own simulation (ADR 0085 L1). |
| TL2 | You have no health, hunger or damage; a mob's blow is a chip. | ADR 0085 D6 for the player. |
| TL3 | A mob's damage taken ignores armour, enchantments, the attack cooldown, critical hits and knock-back. | Combat beyond health is the game's. |
| TL4 | Goals and paths are about right: MSM's own path search on the area's grid; no doors opened, no swimming paths, no group behaviour; the habits stay in the game. | Mob AI is vanilla's (ADR 0070). |
| TL5 | Light levels are the game's; how bright they look is not (no smooth lighting, no shading by face, no entity shadows). | The brightness curve and smooth lighting are the client's. |
| TL6 | Minecraft's sounds need the Minecraft folder and are heard flat; footsteps are timed by distance, about right. | ADR 0121 D2. |
| TL7 | Portals take you to a window of the destination; one area is kept to come back to; vanilla's dimensions need the Minecraft folder. | The area is one window (ADR 0119 WL8). |
| TL8 | Special recipes, recipe unlocking and the recipe book are only in the game. | Built in the game's code. |
| TL9 | Trees from saplings are about right. | `@msm/terrain` places features about right (ADR 0119 WL3). |
| TL10 | From my world: 48 by 48 by 32; other mods' blocks are left out; mobs other than the project's are counted, not placed; Bedrock worlds are not read (reserve B1179). | ADR 0087; Copy a building's reader. |
| TL11 | Animated pictures play by the area's clock; there are no mipmaps. | Try it's own atlas. |
| TL12 | Software drawing is slower; it is used only when asked. | SwiftShader. |
| TL13 | Sprinting, sneaking and swimming are about right; no elytra, riptide or boats' physics beyond ADR 0109's. | MSM's own movement code (ADR 0085 L2). |
| TL14 | Held and worn events tick by the area's clock; the off hand and four armour slots are all there is. | Creative-like hotbar. |
| TL15 | The facts are measured for the two targets' vanilla states; a third-party plugin's block keeps a full cube unless it lowers to a known type. | D16, ADR 0085 D16. |
| TL16 | Edits re-lower the whole project unless D18 is a go. | D18. |

ADR 0085's L2, L3, L7, L9, L11, L12, L13, L14, L20 and L23 are narrowed by TL2 to TL14; L1, L4, L5, L6, L8, L10 (narrowed by D2 and D3 for shapes and screens), L15 to L19, L21, L22 and L24 stand.

## Questions the spikes must answer (TQ1 to TQ18)

**B1156, on the game (both targets, a GameTest server; Gradle):**

- **TQ1 Shapes.** For every block state: collision and outline boxes; how many distinct shapes; the size of a compact encoding (shape table plus per-state indices, 26.4 as differences); which states' shapes depend on neighbours or position (fences, walls, panes and stairs by their state only; offset plants such as flowers and bamboo by position: how the offset is computed and whether to apply it, verify at implementation); the sizes B910 read by eye compared.
- **TQ2 Sound types.** Each state's sound type, each type's five events, volume and pitch; states whose type differs from their block's.
- **TQ3 Light.** Each state's emission and light blocking; and the block and sky light levels the game gives in twelve layouts (a torch in the open, in a closed room, under glass, under leaves, beside slabs and stairs, under water, a glowing project block, a lamp switched, a light block, two sources meeting, a column under a roof, after a block is broken), on both targets.
- **TQ4 Surfaces.** Friction, speed factor and jump factor of each state; "can be replaced" of each state when placing a stone block into it.
- **TQ5 Mobs.** A project mob of 20 health hit by a mock player with the bare hand, a project sword and a vanilla iron sword: health after each hit, the ticks during which a second hit does nothing, whether the attack cooldown changes the damage of a mock player, the ticks from 0 health to removal; each vanilla item's attack damage.
- **TQ6 Screens.** A crafting grid's results for a set of shaped, shapeless and tagged recipes (project and vanilla) through the game's recipe lookup; a furnace's and a smoker's output and times with coal; a project machine's (ADR 0075) output and times; how many items a shift-click moves.
- **TQ7 Portals.** A project portal frame (from `fixtures/sample-portals`) lit by its igniter and by the action: which sizes fill, which are refused, the ticks a player stands before travel, where the exit portal is built (runtime's own code, read freely).
- **TQ8 LZ4.** A region written by the target's server with `region-file-compression=lz4`: the chunk's framing (a block stream's magic, method, lengths and checksum, verify at implementation) and a decoded chunk equal to the zlib one.
- **TQ9 `level.dat`.** The field names of `Data.spawn` and of the single-player player's position and dimension in a 26.x `level.dat` written by an integrated server (a client GameTest), on both targets.
- **TQ10 Held and worn.** The ticks `msm:while_held` and `msm:while_worn` fire for a held and a worn project item in the runtime.

**B1157, in the app (no Gradle):**

- **TQ11 Lowering.** Median and worst whole-project lowering (`lowerExpandedProject`) for `fixtures/sample-mod`, `fixtures/sample-community-games` and a made 300-element project, in the renderer as Try it runs it; D18's go if the median on the 300-element project is above 150 ms.
- **TQ12 Light drawing.** The cost of colouring each face of a chunk's mesh by the light beside it (flat, and smooth by averaging the four cells at a vertex) in Try it's own chunk building; the cost of rebuilding the chunks a light change touches; the frame rate under SwiftShader.
- **TQ13 Atlas.** An atlas of Try it's own with 16, 32 and 64 pixel tiles and animation strips: whether deepslate's chunk builder takes its UVs, the cost of updating frames with `texSubImage2D` each tick, the memory.
- **TQ14 Software drawing.** How the main process learns that WebGL is blocked (`app.getGPUFeatureStatus()`, verify at implementation); that a relaunch with the SwiftShader switches gives WebGL in a packaged Linux build; whether the switches change anything when a GPU works.
- **TQ15 Frame rate.** 640 by 360 under SwiftShader with real shapes (TQ1's mix on a From my world area of a server-made world in a scratch folder), 24 mobs with a path search each at 20 ticks a second, and a batched mob shader against today's.
- **TQ16 A bigger area.** 64 by 64 by 48 with the above: frame rate and rebuild time (for reserve B1180 only).
- **TQ17 Trees.** Whether the terrain worker can place one configured feature at a spot on demand, and its cost.
- **TQ18 Vanilla recipes.** The size and read time of the jar's `recipe` folder through `minecraft:dataFiles`, and the recipe types it holds on each target.

## Vetoable defaults

Mobs have health and die in Try it, with drops listed, not given (D4); mob blows are chips (D5); light drawn on by default with a **Light** switch (D7); Minecraft's sounds on by default with a **Sounds** switch (D8); one area kept to come back to from a portal (D9); **Where I last stood** offered beside the spawn, the spawn still the default (D10); vanilla recipes read from the user's jar (D3); **Use software drawing** offered, never automatic (D15); the off hand on `F` and four worn slots (D6); the picker's search instead of a longer list (D14); sprint on double-tapping forward and the sprint key (D2); a bigger area not in this batch.

## Status

Proposed (2026-12-09). Work goes ahead on the user's word "do all the recommended". The fold writes the spikes' answers and any change to D2 to D18 into an "Amendment after the spikes" section before wave 1.
