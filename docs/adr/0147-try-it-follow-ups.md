# ADR 0147: Try it follow-ups: closer to the game and to the user's own project

Drafted by the orchestrator on 2026-12-09, from the user's standing order of batches (Rules on Paper, Copy a building, Convert a world, **the Try it follow-ups**, then the Redstone follow-ups B1091 and B1089) and their words "do all the recommended" and "keep going and publishing". The plan was `docs/PLAN-try-it-follow-ups.md` (briefs B1156 to B1178, reserves B1179 to B1183), deleted at the close (B1178). It amends [ADR 0085](0085-try-it-in-app-test-area.md) (Try it) and [ADR 0087](0087-try-it-worlds.md) (its grounds); where this ADR and those differ, this one stands once accepted.

**Status: Accepted with findings at close B1178 (2026-12-09); the spikes folded in on 2026-12-09; the plan deleted.** What shipped, the answers as they held, budgets, parity counts, frame rates, open findings and the named follow-ups are in "Close (B1178)" at the end. The spikes B1156 (on the game, `docs/reference/spikes/b1156/`) and B1157 (in the app, `docs/reference/spikes/b1157/`) answered TQ1 to TQ18; their answers and what they change are the section "Amendment after the spikes (B1156 and B1157)" (A1 to A20), which stands wherever it and D1 to D20 differ. D18 is a no-go (A12): B1176 does not run.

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

Read D1 to D20 with the "Amendment after the spikes (B1156 and B1157)" below; where they differ, the amendment stands.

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

## Limits (TL1 to TL17, said in the guide)

| # | Limit | Why |
|---|---|---|
| TL1 | A pass in Try it is still not a pass in the game. | MSM's own simulation (ADR 0085 L1). |
| TL2 | You have no health, hunger or damage; a mob's blow is a chip. | ADR 0085 D6 for the player. |
| TL3 | A mob's damage taken ignores armour, enchantments, critical hits and knock-back (the hurt window and the attack cooldown are the game's, A6). | Combat beyond health is the game's. |
| TL4 | Goals and paths are about right: MSM's own path search on the area's grid; no doors opened, no swimming paths, no group behaviour; the habits stay in the game. | Mob AI is vanilla's (ADR 0070). |
| TL5 | Light levels are the game's; how bright they look is not: smooth light is MSM's own average of the four cells at a corner, with no shading by face and no entity shadows (A4). | The brightness curve, smooth lighting and ambient occlusion are the client's. |
| TL6 | Minecraft's sounds need the Minecraft folder and are heard flat; footsteps are timed by distance, about right. | ADR 0121 D2. |
| TL7 | Portals take you to a window of the destination after the game's survival wait (A8); one area is kept to come back to; vanilla's dimensions need the Minecraft folder. | The area is one window (ADR 0119 WL8). |
| TL8 | Special recipes, recipe unlocking and the recipe book are only in the game. | Built in the game's code. |
| TL9 | Trees from saplings are about right; huge mushrooms and huge fungi are said, not grown; mangrove roots and pale moss are left out (A17). | `@msm/terrain` places features about right (ADR 0119 WL3). |
| TL10 | From my world: 48 by 48 by 32; other mods' blocks are left out; mobs other than the project's are counted, not placed; **Where I last stood** only for a single-player save (a server's save names no single player, A10); Bedrock worlds are not read (reserve B1179). | ADR 0087; Copy a building's reader. |
| TL11 | Animated pictures play by the area's clock; there are no mipmaps. | Try it's own atlas. |
| TL12 | Software drawing is slower; it is used only when asked. | SwiftShader. |
| TL13 | Sprinting, sneaking and swimming are about right; no elytra, riptide or boats' physics beyond ADR 0109's. | MSM's own movement code (ADR 0085 L2). |
| TL14 | Held and worn events tick by the area's clock; the off hand and four armour slots are all there is. | Creative-like hotbar. |
| TL15 | The facts are measured for the two targets' vanilla states; a third-party plugin's block keeps a full cube unless it lowers to a known type. | D16, ADR 0085 D16. |
| TL16 | Edits re-lower the whole project (about 30 ms on a 300-element project, B1157). | D18 a no-go (A12). |
| TL17 | Flowers, grasses and the other offset plants sit at offsets of MSM's own, in the game's sixteen steps but not at the game's spot for that position. | The game's formula is not observable from outside (A1). |

ADR 0085's L2, L3, L7, L9, L11, L12, L13, L14, L20 and L23 are narrowed by TL2 to TL14 and TL17; L1, L4, L5, L6, L8, L10 (narrowed by D2 and D3 for shapes and screens), L15 to L19, L21, L22 and L24 stand.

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

Mobs have health and die in Try it, with drops listed, not given (D4), and the attack cooldown scales a hit (A6); mob blows are chips (D5); light drawn on by default with a **Light** switch (D7); Minecraft's sounds on by default with a **Sounds** switch (D8); one area kept to come back to from a portal (D9); **Where I last stood** offered beside the spawn, the spawn still the default (D10); vanilla recipes read from the user's jar (D3); **Use software drawing** offered, never automatic (D15); the off hand on `F` and four worn slots (D6); the picker's search instead of a longer list (D14); sprint on double-tapping forward and the sprint key (D2); portal travel after the survival wait, 82 ticks by default (A8); offset plants by MSM's own hash (A1); vanilla recipes read once into the asset cache, which re-extracts itself once (A7); a bigger area not in this batch.

## Amendment after the spikes (B1156 and B1157)

Folded by the orchestrator on 2026-12-09 from `docs/reference/spikes/b1156/README.md` (TQ1 to TQ10, on both targets' real servers: a probe mod on Fabric dedicated servers, a client GameTest for TQ9; results per target in `results/mc-26.3/` and `results/mc-26.4/`) and `docs/reference/spikes/b1157/README.md` (TQ11 to TQ18, throwaway prototypes in the built app under SwiftShader at 640 by 360 on a loaded 4-core machine; frame rates are the median of three interleaved runs with their range), and their DEVLOG entries. Each item gives the answer, then what changes. The plan's briefs are rewritten to match (`docs/PLAN-try-it-follow-ups.md`, "Folded on 2026-12-09").

### A1. Shapes (TQ1: go with a change; D2, D16)

- **Answer.** 35,723 states on 26.3 and 37,840 on 26.4 (1,286 and 1,311 blocks) share 966 distinct shapes (collision, outline, face and occlusion shapes together); at most 15 boxes in one shape; 33 shapes, on 83 blocks (pressure plates, wall signs and banners, wall torches, chains, tripwire, the lily pad, the lectern and the offset plants), are not on a sixteenth of a block. Every shape is a function of the state alone (fences, walls, panes and stairs included, as their connections are properties) except: **39 offset plants** (flowers, grasses, ferns, roots, sprouts, bamboo, pointed dripstone, the sulfur spike, small dripleaf, tall seagrass and the like), moved by x and z in 16 steps an axis (plus or minus 0.25 of a block; 0.125 for pointed dripstone and the sulfur spike) and for short grass, the fern and short and tall dry grass down by up to 0.2 (0.1 for small dripleaf), with bamboo, pointed dripstone and the sulfur spike moving their collision too; and **scaffolding**, the only collision that depends on who collides (standing above: its top; sneaking above: nothing, or its two-pixel floor for a bottom piece; below or inside: nothing). B910's shapes by eye are right for 86.8 % of the redstone parts' 8,725 states and wrong for piston heads (the arm reaches 20 pixels, 16 when `short`; the sim has 16 and 12), levers on a wall (`[5, 4, 10, 11, 12, 16]`), the hopper's outline (the hollow bowl, as its collision), hung bells (three boxes) and shelves and copper golem statues (full cubes in the sim). A packed table (shapes in pixels, de-duplicated; per block its properties, default state and, per field, one value or a table over only the properties that field depends on) is 639,911 bytes plain and **40,560 deflated** for 26.3; 26.4 as differences is 40,841 plain and **4,324 deflated** (25 new blocks, 24 changed, no new shape); the round trip gives back every state of both sweeps.
- **Change.** Every vanilla shape comes from the committed sweep (B1158) and B910's eyeballed part shapes go (B1161), with the redstone tests' expected boxes for the parts above corrected to the sweep's, never loosened. Offset plants are drawn and, for the three solid ones, collided at an offset from **a hash of MSM's own** over the game's 16 steps, because the game's formula for x and z cannot be observed from outside without reading its code (TL17). Scaffolding's collision by entity belongs to the real-shapes brief (B1161), not the smaller fixes (B1174 keeps only its falling). Powder snow's collision for a player in leather boots was not measured (verify at implementation; Try it's player wears no boots unless D6's slots hold some).

### A2. Sound types (TQ2: go; D8)

- **Answer.** 26.3 has 131 `SoundType` constants (130 used), equal to `packages/targets/mc-26.3/src/sound-types.ts`; volume or pitch other than 1 only for `anvil` (volume 0.3), `metal` (pitch 1.5) and `twisting_vines` (pitch 0.5). 26.4 has no `SoundType`: a state names a `minecraft:block_sound_set` entry, and the 137 entries equal `packages/targets/mc-26.4/src/sound-sets.ts` (`BlockFacts.soundSetEvents`) in every event, volume and pitch. Only the decorated pot changes its type by state (cracked). Water, lava and bubble columns have no set on 26.4 (`empty` on 26.3); an event a 26.4 set leaves out is absent, where 26.3 names `minecraft:intentionally_empty`.
- **Change.** `PreviewFacts.soundTypes` is measured for 26.3 only; 26.4's is built by its loader from `blocks.soundSetEvents` (no second copy), and a target test checks the two agree with the sweep. `minecraft:intentionally_empty`, an absent event and a block with no set are silent. The state's sound type is a per-state field (for the pot).

### A3. Light levels (TQ3: go with a change; D7, D17)

- **Answer.** 109 blocks emit light on 26.3 (110 on 26.4), 60 of them by state. Light blocking takes only the values 0 (19,148 states), 1 (13,712: water and waterlogged states, leaves, ice, cobweb and the like) and 15 (2,863); 9,598 states block by their **face shapes** instead (`faceOcclusion`, six shapes a state). The twelve layouts behave as a flood fill: a level drops by one a block and by the next block's blocking; light does not cross between two cells whose touching face shapes together cover the face (a bottom slab passes block light sideways and stops sky light going down; bottom stairs pass light only where their full face is not); sky light goes straight down at 15 through cells that let it pass down (glass does; leaves and water take one level off each block; farmland, dirt paths and one snow layer stop sky light downwards but pass block light; eight layers, soul sand and tinted glass stop both); two sources meeting give each cell the higher. A light change is seen **one or two ticks after** the block changes (a lamp's light one tick after `lit` on 26.3 run A and 26.4, two on 26.3 run B), not at a fixed tick.
- **Change.** B1162's engine is that flood fill with the face rule and the "sky passes down" flag, from the measured emission, blocking, face shapes and flags (A18), and a project block's own `luminance`. Try it applies a light change at the end of the tick in which the block changed. Light checks in scenarios (B1175) read only after a **settle**: two ticks in which nothing changed. The twelve layouts are B1162's tests on both targets.

### A4. Light drawn (TQ12: go, as vertex colours, smooth; D7)

- **Answer.** Multiplying each vertex colour of deepslate's chunk mesh by the light of the cell the face looks into (flat), or by the average of the four cells around the vertex on that side (smooth), costs 0.1 to 0.3 ms a chunk in a build and needs no shader change (deepslate's shader already multiplies the texture by the vertex colour). A light change touched 7 of 144 chunks on the From my world area (21,844 blocks), rebuilt in 6 to 12 ms. The frame rate with light could not be told apart from without it (vertex smooth 21.8, range 19.6 to 44.8; no light 31.2, range 24.4 to 48). The light-texture route was not better (20.6 with everything on, dipping to 15) and needs a shader of its own. The prototype flooded the whole area on each change (5 to 65 ms), too slow for a tick. Night with 16 torches drew a mean brightness of 89.5 against 155.8 by day.
- **Change.** D7 is drawn as **smooth vertex colours** (B1163); flat is not offered. The light field is updated **incrementally** from the changed cell (removal and re-spread; B1162), and only the chunks whose light changed are rebuilt, within 16 ms (ADR 0085 D11). TL5 says smooth light is MSM's own average.

### A5. Surfaces and replacing (TQ4: go with a change; D2)

- **Answer.** Friction, speed factor and jump factor belong to the block, not the state; only seven blocks on 26.3 and eight on 26.4 differ from 0.6, 1 and 1 (ice, packed ice and frosted ice 0.98 friction, and 26.4's brittle ice; blue ice 0.989; the slime block 0.8; the honey block speed 0.4 and jump 0.5; soul sand speed 0.4). Thirty blocks are replaceable in every state (air, cave and void air, water, lava, bubble column, fire, soul fire, light, structure void, grasses, ferns, dry grass, bushes, roots, sprouts, seagrass, vines, glow lichen, hanging roots, leaf litter, resin clump, snow). Placing by clicking the block or the one beneath differs for snow (only one layer is replaced), vines (all but the state with every face), sculk veins (always replaced) and rails (16 of 24 states, read on the reshaped placed state: verify at implementation).
- **Change.** `PreviewFacts.surfaces` is a per-block table of the blocks that differ, not a per-state field. Placing into a block uses the placement answers (`replaceableClicked`, `replaceableBeside`), not the plain flag.

### A6. Mobs' health (TQ5: go; D4)

- **Answer.** The bare hand deals 1, a project sword (`ruby_sword`) 6 and an iron sword 6 to a 20-health mob without armour. For 10 ticks after a hit (`hurtTime` 10 counting down) a weaker or equal hit does nothing and a **stronger hit deals the difference** (hand, then iron sword 5 ticks later: 0.576 more). The attack cooldown scales a player's damage as `damage * (0.2 + 0.8 * s * s)`, with `s = min(1, (ticks since the last swing + 0.5) / (20 / attack speed))`; the hand (speed 4) is charged after 5 ticks. A mob at 0 health is removed 20 ticks after the killing hit, and its drops appear at the killing hit. 42 vanilla items (swords, axes, pickaxes, shovels, hoes, spears, the mace, the trident) and three project items differ from the hand's damage 1 and speed 4; armour reduces the damage (a zombie with armour 2 took 0.94 from the hand), which Try it does not run.
- **Change.** D4 runs the hurt window as measured (a hit while hurt deals only what it exceeds the last one by) and **the attack cooldown** by the formula above, with each item's damage and attack speed (a project item's from its lowered `attribute_modifiers`, a vanilla item's from the measured table, A18). The mob is removed 20 ticks after 0 health; "Would drop ..." is listed at the killing hit. TL3 loses the cooldown; armour, enchantments, critical hits and knock-back stay said.

### A7. Screens and recipes (TQ6 and TQ18: go, with a change; D3)

- **Answer, TQ18.** Section 1's P6 of the plan was wrong: `minecraft:dataFiles` serves only the folders the asset cache keeps (`LIVE_VIEW_DATA_FOLDERS` and `LOOKS_DATA_FOLDERS` in `app/src/shared/platform.ts`, and the target's terrain folders), and `recipe` is not among them, so the renderer gets no recipes today. With `recipe` added to a kept list the cache re-extracts itself once per target (11.9 s on 26.3, 14.2 s on 26.4; ADR 0119 D4), then `readDataFiles` of the 2,042 (26.3) or 2,107 (26.4) files takes 168 or 280 ms median. Recipe types: `crafting_shaped`, `crafting_shapeless`, `stonecutting`, `brewing` (data on 26.x), `smelting`, `crafting_transmute`, `blasting`, `smithing_trim`, `crafting_special_*`, `smithing_transform`, `campfire_cooking`, `smoking`, `crafting_dye`, `crafting_decorated_pot` and `crafting_imbue`. `DATA_FILES_MAX` (20,000) holds.
- **Answer, TQ6.** The game's lookup matches shaped recipes anywhere in the grid and mirrored, tags with mixed items, shapeless in any order; an extra item gives nothing; remainders come back (buckets, bottles). **A project recipe with vanilla's pattern wins**: 2 by 2 stone gave the sample mod's `ruby_bricks`, not stone bricks (why is not observable). A furnace takes 200 ticks an item, a smoker and a blast furnace 100 (each recipe's `cookingtime`); coal lasts 1,600 ticks, planks 300; a lava bucket leaves its bucket; a blast furnace never lights for food and keeps the fuel. Project machines (ADR 0075) run at their own times and stay lit until their fuel is spent. Clicks through real menus: shift-click from a chest goes into the hotbar from its last slot and moves only what fits; from the inventory into the chest's first empty slot; a furnace's shift-click sends ore to the input and coal to the fuel; a right-click takes half rounded up and places one on an empty slot; the crafting result gives one craft a click and crafts until the ingredients run out on shift-click. 26.3 and 26.4 agree.
- **Change.** B1165 adds `recipe` to `LIVE_VIEW_DATA_FOLDERS` (the one re-extract, 12 to 14 s a target, shows whatever the app already shows while the cache extracts; the first working screen waits for it) and corrects the `DATA_FILES_MAX` comment (about 7,600 files). Recipe matching runs `crafting_shaped`, `crafting_shapeless`, `crafting_transmute`, `crafting_dye` and `crafting_imbue` (their fields read from the jar's files; a field the matcher does not know makes that recipe said by name), and `smelting`, `blasting` and `smoking` in their blocks; `crafting_special_*` and `crafting_decorated_pot` (built in the game's code), `stonecutting`, `smithing_*`, `campfire_cooking` and `brewing` (no working screen for their blocks in this batch) are said. **Project recipes are matched before vanilla's**, as observed, and a scenario pins the 2 by 2 stone case (B1175). Fuel times are measured (A18: no data file holds them); cooking times come from each recipe. The clicks follow the measured orders for the slots Try it has (a hotbar, no main inventory).

### A8. Portals (TQ7: go; D9)

- **Answer.** A project frame (`fixtures/sample-portals`) fills from 2 by 3 to 21 by 21 inside, corners optional, fire inside allowed; anything else (1 by 3, 2 by 2, 22 by 3, 2 by 22, a block inside, the wrong frame block or igniter) is refused, and then the igniter's own use happens instead (flint and steel lights a fire). An igniter fills every frame of its tag; `light_portal` fills a frame beside the block, not two blocks away. A player standing in a portal travels after the portal's delay plus 2 ticks (82 ticks in survival by the game rule's default 80, 2 in creative), arrives with a 10-tick portal cooldown and the same yaw; `arrival: "portal"` builds a 2 by 3 exit portal of the frame block on the ground, `"surface"` puts the player on the surface; a portal into the Nether arrives near an eighth of the position (the coordinate scale). Both targets give the same results.
- **Change.** B1169 follows these numbers, from the runtime's own code (`PortalFrame`, `PortalLighting`, `PortalTravel`, `ExitPortals`) and the game rule defaults already in `TargetFacts`; `PreviewFacts` gets no portal member. Travel waits the **survival** delay (the portal's `delay_ticks`, else the game rule's default plus 2), because that is what a player of the mod meets; the travel bar says "In creative it is at once." (vetoable). The destination window is centred on the position scaled by the two dimension types' coordinate scales. The igniter is not worn down (the hotbar stays creative-like).

### A9. LZ4 chunks (TQ8: go; D10)

- **Answer.** A type 4 chunk is an lz4-java block stream: frames of a 21-byte header (the magic `LZ4Block`; a token with the method in the high nibble, `0x10` raw or `0x20` LZ4, and the block size in the low, 6 for 64 KiB; compressed and decompressed lengths, little-endian; a checksum, the XXH32 of the decompressed bytes with seed `0x9747B28C` masked to 28 bits) and a raw LZ4 block, ending with an empty frame; chunks over 64 KiB take two data frames. A decoder of about 120 lines decoded all 12,850 (26.3) and 12,903 (26.4) chunks of 84 region files with every one of 26,996 frame checksums matching. An external chunk (type 4 + 128, `.mcc`) was not seen.
- **Change.** B1170's `world/lz4.ts` reads that framing, checks each frame's checksum (an XXH32 of MSM's own, a few dozen lines; no new dependency), and reads an external `.mcc` chunk of type 4 the same way.

### A10. `level.dat` and the player (TQ9: go with a change; D10)

- **Answer.** `Data.spawn` is `{pos: int[3], dimension, yaw, pitch}` (no `SpawnX`) on both targets, as `packages/interop/src/world/level.ts` already reads it. A 26.x single-player save has **no `Data.Player`**: `Data.singleplayer_uuid` (four ints) names `players/data/<uuid>.dat`, which holds `Pos`, `Dimension`, `Rotation` and `respawn`; a dedicated server's save has `players/data/` but no `singleplayer_uuid`. Every dimension, the Overworld too, lives under `dimensions/<namespace>/<path>/`.
- **Change.** D10's **Where I last stood** reads `players/data/<singleplayer_uuid>.dat` (`@msm/interop`'s convert code already pairs the two, `convert/copy.ts`), taking that file's dimension as the default dimension; it is offered only when the save names a single player (TL10). `level.ts` keeps its spawn reader; its "verify at implementation" comment is settled.

### A11. Held and worn (TQ10: go; D6)

- **Answer.** `while_held` fires in the main hand and the off hand, never in another hotbar slot or the inventory; `while_worn` fires only in the item's own armour slot (`MsmItem` compares the slot with the armour's); both on the ticks where `(gameTime + entity id) mod interval == 0`, so the first firing comes up to one interval after the item is put there. Both targets agree.
- **Change.** B1166 uses the same phase with the area's clock and the sim player's id; **Wear** puts an item only into its own slot. Scenarios compare the count of firings in a window and their phase, not the absolute tick (B1175).

### A12. Lowering (TQ11: D18 no-go)

- **Answer.** In the renderer, as Try it runs it: `fixtures/sample-mod` (94 elements) 4.0 ms median, worst 41.4; `game-night` (33 elements, 323 files) 48.9 ms, worst 57.1; a made project of 297 elements and 1,107 files **30.7 ms median**, worst 275.2; the cold path (the edit, the expansion and the lowering at once) 101.8 ms median. On the large project the expansion (83.9 ms after an edit) costs more than the lowering (22.5 ms).
- **Change.** **D18 is a no-go** against its 150 ms bar: per-element lowering is not built, B1176 does not run, and the close records these numbers. TL16 says edits re-lower the whole project. A named follow-up, outside this batch: if edits ever need to be faster, cache each project expander's output by its inputs.

### A13. Pictures (TQ13: go; D11)

- **Answer.** deepslate's chunk builder takes any rectangle's UVs (16, 32 and 64 pixel tiles drew at full size); copying an animation frame with `texSubImage2D` took 0.1 ms median (worst 3.7 ms for 23 tiles of 32 pixels); one frame a tile in the atlas is 64 KiB for 23 tiles of 16 pixels, 256 KiB at 32 and 1 MiB at 64, with the strips on the CPU 16 times that; frame rates with animated tiles stayed within the plain scene's spread.
- **Change.** None: D11 as written (B1171).

### A14. Software drawing (TQ14: go with a change; D15)

- **Answer.** In the packaged Linux build (Electron 45.2.2, no GPU), `app.getGPUFeatureStatus().webgl` reads `disabled_off` at `ready` in every case and is right only after the first `gpu-info-update` (30 to 150 ms later): blocked `disabled_off`, the software fallback `unavailable_software`, SwiftShader as ANGLE's backend `enabled`. Either switch gives WebGL; `libvk_swiftshader.so` ships in `dist/linux-unpacked`. `--enable-unsafe-swiftshader` alone only allows the fallback when the GPU is blocked or missing; `--use-angle=swiftshader` makes SwiftShader the backend even when a GPU works (read from the table: there was no GPU to try).
- **Change.** **Draw without the graphics card** relaunches with **`--use-angle=swiftshader --enable-unsafe-swiftshader`** (software always, which is what the setting says and why it is never automatic), appended in main before `ready`. Main reads the WebGL status only after `gpu-info-update`, never at `ready`; the renderer keeps learning of a blocked GPU from `getContext('webgl')` returning `null`. Whether a Windows build ships the same library and behaves the same with a working GPU is on the user's check list (verify at implementation).

### A15. Frame rate and the mob draw (TQ15: go with conditions; D13, D19)

- **Answer.** On a loaded 4-core machine (load 6.5 to 8.3; the same scene read 1 to 2 times faster across runs): full cubes 28.6 (22.4 to 39.4), the jar's real shapes 31.2 (24.4 to 48.0), 24 mobs with an A* each 27.2 (25.2 to 33.4) at 0.5 ms a tick (worst 9.2), everything with vertex light and today's mob draw 35.0 (16.6 to 38.6), with a batched mob draw 45.4 (23.0 to 47.4) but 25.2 against today's 27.2 with mobs alone. The batched draw shows no gain: under SwiftShader the cost is filling pixels, not draw calls.
- **Change.** **D13 keeps today's mob draw**; no batched pass is built (B1173). Every frame-rate check in the batch is the median of three interleaved runs with the range, on the grid, a Flat world and a From my world area of a server-made world (seed 3141592, the method of `docs/reference/spikes/b1157/scratch/server-run.sh`, remade in a scratch folder and deleted after); the bar is 20 frames a second at the median. **Smaller picture** stays on under software drawing.

### A16. A bigger area (TQ16: go for reserve B1180 only)

- **Answer.** 64 by 64 by 48 (68,919 blocks, 384 chunks): 26.2 frames a second with everything and vertex light, 16.4 with light as a texture; a full build of 0.3 to 0.5 s.
- **Change.** None in this batch. Reserve B1180 stays a question for the user; if taken, it uses vertex light, Smaller picture under software drawing and a loading message for the build.

### A17. Trees (TQ17: go with a change; D12)

- **Answer.** `@msm/terrain`'s own feature code (`placeConfigured` over a `FeatureLevel` window with a `FeatureRandom` seeded by the spot) placed 13 vanilla trees and the sample mod's maple on both targets in 0.12 to 1.83 ms median each (worst 9.9 ms, a mega spruce); building the level over a 48 by 32 by 48 window took about 50 ms once. A spot with no soil is refused. `huge_red_mushroom`, `huge_brown_mushroom` and `huge_fungus` are not among the engine's types; mangrove roots and the pale oak's pale moss are left out and noted. The package exports only `placeFeatures` today.
- **Change.** B1172 adds an exported "one configured feature at a spot" entry to `@msm/terrain` and a worker message for it; the window is built from the area's blocks on the first Grow and kept in step; huge mushrooms and fungi are said (TL9).

### A18. `PreviewFacts` as measured (D16)

- **Answer.** From A1 to A8: the shape table is shared by every field; each field depends on few properties; surfaces are per block; light needs face shapes and flags; the sound sets of 26.4 already live in `packages/targets`; portals and cooking times need no facts (the runtime's code, the game rules and the recipes hold them); fuel times and items' attack speeds are not data on either target.
- **Change.** Plugin API 1.47.0's `PreviewFacts` (the plan's B1158 gives the exact types) holds: `blockStates` (the shape table in pixels; per block its properties, default state and fields `collision`, `outline`, `lightEmission`, `lightBlock` (0, 1 or 15), `faceOcclusion` (six shape indices, where the state blocks by shape), `flags` (sky light passes down, can occlude, solid render, replaceable, replaceable when clicked, replaceable beside, sturdy top, air), `soundType` and `fluid`, each one value or a table over only the properties it depends on), `surfaces` (per block), `offsets` (the 39 offset plants' ranges), `soundTypes`, `mobLife` (the hand's damage and speed, the hurt window, the removal delay, the cooldown's floor 0.2, and each item's damage and attack speed) and `fuel` (each item's burn ticks and its remainder). The sweep (`BlockStateSweepParityTest`) also sweeps items for their attack damage, attack speed and fuel ticks through the game's public methods. 26.4's tables are differences, applied by its loader, so callers see full tables. The tables are stored as deflate-raw base64 and inflated with `DecompressionStream`, as `loadBuildingFacts` does (no new dependency). Expected size of the facts chunks: about 54 KB for 26.3 and 6 KB for 26.4 as base64, with the item and fuel tables a few KB more; ceiling **120 KB** for both targets together (the draft's 200 KB). `light` keeps `max` and `skyFull` only.

### A19. Budgets measured at the fold (D19)

- First paint, from an empty `app/out` on 2026-12-09 (commit `2ac45121`): **5,621,230 bytes** in 135 files. The ceiling is **5,622,230 bytes** (the draft's "about 5,625,000" is replaced); shares B1159 300 and B1177 600; stop line 5,767,168.
- Renderer: 21,909,911 bytes in 516 files, against the stop line of 21.8 MiB (22,858,957 bytes; `tools/check-size` counts in MiB): room about 949 KB for the batch's 200 KB of Try it chunks (B1176's 10 KB gone) and the facts chunks (A18).
- `app.asar`: 33,587,501 bytes at Copy a building's close (B1132, after Convert a world's code merged; not rebuilt at the fold), against the stop line of 33 MiB (34,603,008 bytes): room 1,015,507 bytes, so the batch's 550 KB fits and the plan's question to the user before wave T2 is not needed.

### A20. What else moves

- The table "What moves between levels" gains: the attack cooldown and the stronger hit while hurt, first level (scenarios); portal travel's wait, first level (a scenario), its destination still approximate; offset plants' positions approximate (TL17).
- Wave T5 holds only B1177; B1176's owner files return to no one (a brief that needs `session-source.ts` after B1160 asks the orchestrator).
- Findings for the close, not for a brief: why the project recipe wins the 2 by 2 stone lookup (B1175's scenario pins the behaviour, not the reason); powder snow with leather boots (A1); rails' placement replacement (A5); the Windows behaviour of the SwiftShader switches (A14); the cost of the expansion on a big project (A12).

## Close (B1178)

Closed by the orchestrator on 2026-12-09. Every brief merged on the session branch `ccr-d077e76e-4gnbx2`; `docs/PLAN-try-it-follow-ups.md` is deleted and what it held that still matters is below (its rules, waves and owner table are history in the DEVLOG entries of 2026-12-09). The guide's [Try it](../guide/try-it.md) page, rewritten by B1177 and B1181, says all of this in plain words.

### What shipped, by brief

| Brief | What | Commit |
|---|---|---|
| B1156 | Spike on the game: TQ1 to TQ10 on both targets (`docs/reference/spikes/b1156/`) | `2ac45121` |
| B1157 | Spike in the app: TQ11 to TQ18 (`docs/reference/spikes/b1157/`); D18 a no-go | `1fc05f48` |
| B1158 | Plugin API **1.47.0** (`Target.loadPreviewFacts?`, `PreviewFacts` and its parts, `@experimental`); `BlockStateSweepParityTest` in `engine-mod/parity` (every state, the hand, items and fuels; `-PupdateBlockStates`; green twice on each target); `tools/measure-block-states` (`--check` byte for byte); 941 shapes (the spike's 966 counted occlusion shapes); `PlantOffsetFacts.outline` (22 of 39 offset blocks move their outline) | `353d4728` |
| B1159 | **Draw without the graphics card** (Settings > Looks, main-only `softwareDrawing`, `main/drawing.ts` appends `--use-angle=swiftshader --enable-unsafe-swiftshader` before `ready`, the status read after `gpu-info-update`), **Use software drawing** under every no-WebGL message, channels `msm:v1:app:drawing` and `msm:v1:app:setSoftwareDrawing`; checked in the packaged Linux build | `e7dcbce9` |
| B1160 | The scaffold: `blocks/state-facts.ts` and the seams for light, sounds, screens, held items, travel, ground extras, mob life, goals and trees; the four empty panels; the skipped `tryit-2-path`; Turbo inputs for `@msm/sim#test` | `8ae576f8` |
| B1161 | Measured collision and outlines for vanilla states (B910's part shapes corrected to the sweep and kept only for an area without facts), offset plants at MSM's own hash, scaffolding by who meets it, placing by `replaceableClicked` and `replaceableBeside`, surfaces, sprinting, sneaking stopping at an edge, swimming | `530f9dcb` |
| B1162 | The light engine (`packages/sim/src/light/`): the flood fill with the face rule and the "sky passes down" flag, incremental at the end of the tick; all 65 layouts of TQ3 on both targets | `724f1197`, `2de9b198` |
| B1163 | Light drawn as smooth vertex colours through deepslate's `finishChunkMesh`, night by the area's clock, a Sky's ambient light; **Light and night** and "Light here: N from blocks, M from the sky"; relit in place, not rebuilt | `12b2d820` |
| B1164 | Minecraft's sounds by the measured sound types, doors and levers by their flips, containers on open and close, footsteps and landings, mob ambient sounds; the **Sounds** switch and the line when the Minecraft folder is not set up | `cb300d20` |
| B1165, B1165b | Working screens for project containers, machines and bags and for vanilla chests, barrels, shulker boxes, hoppers, dispensers, droppers, furnaces, smokers, blast furnaces and the crafting table; recipes by the measured clicks, project recipes first; `recipe` in the asset cache (one re-extract); the wiring of wave T2 (the sprint key R, `block.place` at the replaced block, the machine triggers fired) | `6b7796c5`, `1b46bad8`, `4e4e3ea2` |
| B1166 | `msm:while_held` and `msm:while_worn` on the game's phase, the off hand on F, four worn slots and **Wear**; `key.*` and `vehicle.*` events to scripts; `TriggerEngine.dispose()` | `3fa7b141`, `3e88549f` |
| B1167 | Mobs with health, the hurt window's difference, the attack cooldown, death with the events in order, the loot roll listed ("Would drop ..."), removal 20 ticks after; `entity.hurt`, `entity.damaged`, `msm:on_hurt` fired | `21e9490c` |
| B1168 | Goals by priority (panic, flee, melee and leap, ranged, tempt, follow, wander, looks) over MSM's own A* on the measured shapes within 1,024 nodes a tick; blows and shots as chips; the habits said | `db1ae0ec` |
| B1169, B1169b | Portal frames light and refuse as the runtime does, `light_portal` runs, travel after the wait to a window of the destination, the exit portal or the surface, **Back**; the wiring of wave T3 (mob life hooks, goals, the igniter in the hand, travel's land maker, From my world's extras before the redstone settles) | `ee889570`, `82a5afbd` |
| B1170 | LZ4 chunks (`@msm/interop` `world/lz4.ts` with its XXH32; external `.mcc`), the single player of a save (`world/player.ts`), From my world in any dimension through `readWorldBox` with block entities, frames and the project's mobs, **Dimension** and **Where I last stood** | `68378325`, `c1afa3b4`, `62d5be67` |
| B1171 | Try it's own atlas: pictures at their size, animated by their `.png.mcmeta` with interpolation, only changed tiles uploaded, paused with the clock | `b9ad7dd7` |
| B1172 | Saplings grow into trees: `placeFeatureAt` in `@msm/terrain`, a `featureAt` worker message, the tree grower over the area's window; huge mushrooms and fungi said | `890dee86` |
| B1173 | Practice players drawn, held items at the hand bones with the aim pose, `msm:display` items, trails, light and hurt tints, plates with health and the goal, chips over the mob; the geo renderer's `CULL_FACE` restored and real opacity in the structure preview | `4066993e`, `9d37729c`, `37462bfb` |
| B1174 | Doors age together; support by type for twenty types and vanilla families; scaffolding falls at 7; `knows item` reads berries; door lines in What happened; the click's own look; the look kept after a Studio; the picker's search over every vanilla block; vanilla double chests open with six rows; slot pictures | `e73a9867`, `ab7b5e03` |
| B1175 | `fixtures/sim-parity` from 110 to 163 scenarios (53 played in Try it's own `LocalWorldSource` with the facts), recorded on both targets; the required GameTests from 918 to 971 a version; the `known` list | `676845e1`, `31265ee6` |
| B1176 | Not run (D18 a no-go, below) | |
| B1177 | e2e `tryit-2-path` (green three times), the guide (Limits as TL1 to TL17 and ADR 0085's that stand, new sections), search words and 27 golden queries (509 of 520 first, 97.9 %), CHANGELOG `[Unreleased]`, the AI prompt's Try it lines (110,295 of 110,300 characters) | `bc5827e8`, `d61ed9ec` |
| B1179 (reserve) | Ten of the eleven known parity gaps closed: props' properties from the measured rows (the light block's level, stairs' facing, a furnace's `lit`), the wall hanging sign's facing, travel on the 81st tick, block items named differently, candles by flint and steel, the potted plant taken out, the cooldown from the hotbar's main hand, a vanilla double chest's halves 27 each | `543f9955`, `f0bb36bf` |
| B1180 (reserve) | Particles lit, a fixed time drawn at its time, offset plants drawn at their offset (the outline only where `outline` is set), the mobs' boxes, plates, practice players and items in one batched draw after the mobs (A15's one draw a bone for mobs kept) | `449f6250` |
| B1181 (reserve) | Sky light follows the ground's dimension (a save's Nether reads 0 from the sky), portal igniters in the picker, the worn slots in a column above the hotbar, the e2e's loose ends | `9cd498e7` |
| B1178 | This close | |

### The spikes' answers as they held

- **A1 shapes:** held. 941 shapes in `PreviewFacts` (occlusion shapes left out); the round trip and the sweep are green on both targets. Offset plants at MSM's own hash (TL17), drawn there since B1180. Powder snow with leather boots stays unmeasured (said once in What happened).
- **A2 sound types:** held; 26.4's types come from `soundSetEvents` (no second copy). The set and wood types' use events are found by the game's naming in the user's `sounds.json` (`tryit/sounds/names.ts`), about right.
- **A3 light levels:** held; every cell of the 65 layouts matches on both targets, applied at the end of the tick, read after a settle. The light block's level and the stairs' face rule matched only after B1179 gave props their measured properties.
- **A4 light drawn:** held, relit in place (9 to 27 ms for a lamp touching 29 chunks under load 11, median about 18 against the 16 ms bar; rebuilding meshes cost 39 to 79 ms).
- **A5 surfaces and replacing:** held. Rails' placement replacement (16 of 24 states read on the reshaped state) is applied from the facts as measured, not checked again.
- **A6 mobs' health:** held; every reading of TQ5 is a test, and the cooldown follows the item seen in the main hand a tick before (B1179).
- **A7 screens and recipes:** held. Project recipes are matched first; why the game's lookup prefers them stays unobservable (a scenario pins it with the fixture's own `sim_parity:bricks`).
- **A8 portals:** held but for the wait: the game travels on the **81st** tick standing in a portal (the scenario `portal_travel_after_the_wait`), so Try it waits the delay plus 1 (B1179), not plus 2.
- **A9 LZ4:** held; 529 chunks of a server-made LZ4 world decoded with every checksum matching.
- **A10 `level.dat` and the player:** held (`world/player.ts`).
- **A11 held and worn:** held; `SIM_PLAYER_ID` is 7, scenarios compare counts and phase.
- **A12 lowering:** held; B1176 not run (below).
- **A13 pictures:** held (B1171's numbers are in its DEVLOG entry).
- **A14 software drawing:** held on Linux; Windows is on the user's check list.
- **A15 frame rate and the mob draw:** one draw a bone for mobs is kept; B1180 batched everything else drawn after the mobs into the particles' batch. The frame rates are below.
- **A16 a bigger area:** not built. The reserve id B1180 that A16 named went to drawing and frame rate, so the bigger area is a named follow-up without an id (the user's question 3).
- **A17 trees:** held (`placeFeatureAt`, 0.16 to 0.93 ms median a vanilla tree).
- **A18 `PreviewFacts`:** held. The facts chunks are 47,560 (26.3) and 50,933 bytes (26.4), 98,493 together (ceiling 120 KB); 26.4's base is a copy of 26.3's (46 KB), since targets may not import each other.
- **A19 budgets:** below.
- **A20:** its findings are below.

### B1176 not run

D18's bar was 150 ms median for a whole-project lowering on a large project. B1157 measured in the renderer, as Try it runs it: `fixtures/sample-mod` (94 elements) 4.0 ms median, worst 41.4; `game-night` (33 elements, 323 files) 48.9 ms, worst 57.1; a made project of 297 elements and 1,107 files 30.7 ms median, worst 275.2; the cold path 101.8 ms median. On the large project the expansion (83.9 ms after an edit) costs more than the lowering (22.5 ms). Per-element lowering is not built and TL16 stands. **Follow-up** (outside this batch): if edits ever need to be faster, cache each project expander's output by its inputs.

### Limits as found (TL1 to TL17)

TL1 to TL17 stand as written above, with these readings: TL7's wait is the game's (81 ticks standing in a vanilla portal, A8 as corrected); TL10's Bedrock worlds are a named follow-up, not reserve B1179 (that id went to the parity fixes); TL13's sprint is R held or W twice (Ctrl is passed on by the view); TL14's worn slots stand in one column above the hotbar. The guide's Limits table says them in plain words, beside ADR 0085's limits that stand (L1, L4 to L6, L8, L10 narrowed, L15 to L19, L21, L22, L24).

### Budgets

- **First paint:** 5,622,072 bytes in 135 files at the close (from an empty `app/out` at `9cd498e7`), against the ceiling of 5,622,230 (158 bytes left) and the stop line of 5,767,168. Shares as used: B1158 +336 (the two loader lines), B1159 +299, B1160 +73, B1164 +22, B1177 +112; every other brief 0.
- **Renderer:** 22,206,048 bytes in 519 files, +296,137 since the fold (21,909,911), against the stop line of 21.8 MiB (22,858,957 bytes): 652,909 bytes left. The batch's allowance was the facts chunks (at most 120 KB; 98,493 used) and 200 KB of Try it's chunks (197,644 bytes used, with B1159's offer and the terrain worker's `placeFeatureAt`). Briefs over their share, accepted: B1160 (the sim chunk +6.8 KB of 5), B1164 (+12.1 of 10), B1169 (+24.8 of 15), B1172 (+8.1 of 6), B1173 (+16.2 of 15), B1174 (+12.9 of 8); the shared sim chunk counts in Try it's share.
- **`app.asar`:** 34,008,580 bytes (32.4 MiB, from `dist:dir` at `9cd498e7`), +421,079 since the fold's 33,587,501 (the batch's allowance 550 KB: the facts, Try it's chunks and B1170's interop code), against the stop line of 33 MiB (34,603,008 bytes): 594,428 bytes left.
- **Frame rate:** below.

### Parity counts

- `fixtures/sim-parity`: 163 scenarios (110 before), 53 of them played in Try it's own `LocalWorldSource` with the facts; recorded on 26.3 and 26.4 with the same values; required GameTests 971 a version (918 before). **One** scenario is still `known`: `type_stem_needs_farmland` (Try it plants a stem on any block; the soil tag's members only the jar gives).
- `BlockStateSweepParityTest`: green twice on each target; a changed line fails it.
- The light layouts: 65 of 65 on both targets. TQ5's mob readings, TQ6's grids, cook times and clicks, TQ7's frames and TQ10's phases: every reading a test in `packages/sim/test/`.
- e2e: `tryit-2-path` green three times; `tryit-path`, `redstone-path` and `redstone-2-path` green.

### Frame rates

Measured at the close on a quieter machine, B1173's and B1180's method: `fixtures/sample-client` with 24 camp archers holding bows and 7 practice players placed ahead of the player, 640 by 360 under SwiftShader (`--use-angle=swiftshader --enable-unsafe-swiftshader`, `xvfb-run -a`), **Smaller picture** off, everything of the batch on (light, real shapes, the atlas, held items, plates, the batched draw), the built app at `9cd498e7`, three runs, frames a second as the median with the range:

| Ground | Median | Range |
|---|---|---|
| Grid | 38.3 | 37.6 to 41.7 |
| Flat world | 38.7 | 36.2 to 39.2 |
| From my world (a vanilla 26.3 server world of seed 3141592, made in the scratch folder for B1163 and never committed) | 45.5 | 39.2 to 46.0 |

The 1-minute load average was 2.09 when the runs started (it had been 4 to 6 for the hour before; the runs waited until it fell under 3) and 5.05 when they ended, the runs' own load included, on 4 cores. Every median is about twice ADR 0085 D11's bar of 20. Under the load of the briefs' own runs the same scene had read below the bar: B1173 grid 15.7, Flat 12.1, From my world 13.5 (load 3 to 14); B1180 before grid 19.8, Flat 16.2, From my world 19.4, and after 18.7 (15.9 to 22.9), 21.0 (18.3 to 21.9) and 23.4 (16.6 to 34.0) (load 5.8 to 13.2). The shortfall was the shared machine, not the drawing, and B1173's fallback (the practice players' and items' quads batched, hand bones read only for a mob holding something) is already B1180's. Only the after state was run at the close. B1161's and B1171's before and after runs (every median at or above 20) and B1163's (Light on equal to Light off within noise) are in their DEVLOG entries; a hardware GPU's frame rate is on the user's check list.

### Open findings

- **F1** Why a project recipe wins vanilla's 2 by 2 stone lookup is not observable; the scenario pins the behaviour (A7).
- **F2** Powder snow with leather boots is not measured (A1); said once.
- **F3** Rails' placement replacement is applied from the sweep's reading on the reshaped state, unchecked by a scenario (A5).
- **F4** The SwiftShader switches on Windows, with and without a working GPU, and whether Windows ships the library (A14): the user's check.
- **F5** The expansion's cost on a big project (A12): the follow-up to cache each expander's output.
- **F6** `type_stem_needs_farmland` stays known: a target fact with the stem soil tag's members, or the scenario marked `vanilla_data`.
- **F7** A vanilla double chest shows its right half's 27 items first, as the game's compound container orders them: unmeasured, on the user's check list. Project double chests (`storage.double`) still keep 54 slots in the half opened.
- **F8** The player's chips (`Chips.tsx`, `bottom-16`) can cover the worn row while it shows (visual only).
- **F9** A From my world ground's corner is (0, 0, 0), so scaled portal travel ignores where the area sits in the save.
- **F10** When a ground changes, the light floods once with the old Sky setting a microtask before the right one (B1181).
- **F11** `realBlockFlags` (the structure preview's opacity) reads deepslate's private fields by a cast: check it at every deepslate upgrade.
- **F12** [ADR 0142](0142-client-batch.md) CL14 is partly superseded: Try it now draws held items at the hand bones, `msm:display` items and trails.
- **F13** `on_trade` and vehicles' events have no scenario yet (each needs a trader or a ridden vehicle driven by the mock player).
- **F14** On a portal trip: no `on_travel` events, no travel sound, portals do not link across trips, one area is kept; signs' text and banners' patterns from a save are not drawn.
- **F15** Facts that belong in `packages/targets`: the smoker's and blast furnace's double speed, vanilla stack sizes and crafting remainders (in `screens/cooking.ts`), and the set and wood types' sound events (`tryit/sounds/names.ts`).
- **F16** 26.4's facts carry a copy of 26.3's base module (46 KB): a shared base needs a rule for targets importing each other.
- **F17** A vanilla tree's logs and leaves each say once that they are props (`quietProps` could take them).
- **F18** Tests that cram many cases into one `it` time out under load (redstone `flow`, `frames`, `spike-traces`): split one test a case. The engine-mod fluid GameTests failed once in an update run: watch them.
- **F19** First paint is 158 bytes under the ceiling: the next app batch measures its own.

### Named follow-ups

The stem soil tag fact (F6); the double chest order checked in the game (F7); the chips over the worn row (F8); the From my world corner in scaled travel (F9); `on_trade` and vehicles' events scenarios (F13); a bigger area (64 by 64 by 48, A16; no reserve id); Bedrock worlds in From my world (no reserve id; beside ADR 0146's B1155); **Play here** from From my world (the plan's B1181 idea; no id); Minecraft's mobs in the picker with stand-in bodies and the story's person to talk to with a scenario (the plan's reserves B1182 and B1183, not run, on the user's word); deepslate's private fields in `realBlockFlags` (F11); ADR 0142 CL14 (F12); a re-measure on a hardware GPU (the user's check list); Surprise me's items (ADR 0085's follow-up: My things cards for sets without a block, item or mob, `applyChangeset` changing an element made earlier in the same change set, recipes for the later batches' flows); the expander cache (F5); the facts of F15 and F16.

### From the plan

- **Waves:** T0 the spikes (B1156, B1157); the fold (A1 to A20); T1 B1158 to B1160; T2 B1161 to B1165; T3 B1166 to B1170; T4 B1171 to B1175; T5 B1177 with the reserves; T6 this close. A scaffold brief (B1160) wrote every seam in the hot files (`local-source.ts`, `TryItView.tsx`, `session-source.ts`, `TryItCanvas.tsx`) first, and the later briefs left the lines those files needed in their reports for the main session's wiring briefs (B1165b, B1169b) and merges: no two executors touched one file.
- **Rules that held and are worth keeping:** every first-level behaviour names its scenario or the sweep, everything else says "about right" where the user sees it; `@msm/sim` takes version facts as arguments; frame rates are the median of three interleaved runs with the range (one scene read one to two times faster across runs on a shared machine); first paint is measured before and after on each brief's own base from an empty `app/out`, and a new Tailwind utility class, even in lazy code, grows `index.css` (first paint), so briefs reuse the classes in use; a test that times things on a loaded machine reads each tick's quickest of three runs, and one that crams many cases into one `it` is split, never given a longer timeout alone.
- **Reserves as the plan named them:** B1179 Bedrock worlds in From my world, B1180 a bigger area, B1181 Play here, B1182 Minecraft's mobs in the picker, B1183 the story's person to talk to. The first three ids were taken by the main session for the parity gaps, drawing and the e2e's loose ends; their plan items are named follow-ups without an id.

### Vetoable defaults as built

All built as written, none vetoed: mobs have health and die with drops listed, not given, and the cooldown scales a hit; mob blows are chips; **Light and night** on by default; **Sounds** on by default; one area kept to come back to; **Where I last stood** beside the spawn, the spawn still the default; vanilla recipes from the user's jar, read once into the asset cache (one re-extract); **Use software drawing** offered, never automatic; the off hand on F and four worn slots; the picker lists 60 with nothing typed and searches all; sprint on W twice or R held (not the game's Ctrl, which the view passes on); travel after the survival wait (81 ticks standing, A8 as corrected); offset plants by MSM's own hash; no bigger area.

### The user's questions

1. Mobs in Try it now have health, get hurt and die, with their drops listed rather than given (ADR 0085 D6 said no damage at all). Is that right, or should a hit still only remove a mob?
2. When a PC's graphics card is blocked, Try it and the previews offer **Use software drawing** (slower) rather than turning it on by themselves. Is the offer enough? (HANDOFF question 6.)
3. Should Try it's area grow to 64 by 64 by 48? The spike drew it at 26.2 frames a second with light and a full build of 0.3 to 0.5 s (A16). It has no brief id now.

The in-game checks are in `docs/HANDOFF.md` "Waiting on the user", item 52.

## Status

**Accepted with findings at close B1178 (2026-12-09)**: briefs B1156 to B1175 and B1177, with the main session's wiring briefs B1165b and B1169b and the reserves B1179, B1180 and B1181 used for other work than the plan named (see "Close (B1178)"); B1176 not run; reserves B1182 and B1183 not run. `docs/PLAN-try-it-follow-ups.md` is deleted. Amends [ADR 0085](0085-try-it-in-app-test-area.md) D6 (for mobs) and its limits L2, L3, L7, L9, L11, L12, L13, L14, L20 and L23, and [ADR 0087](0087-try-it-worlds.md) D1 and D3 to D5. Unreleased; awaiting the user's checks and answers. Earlier: proposed (2026-12-09). Work goes ahead on the user's word "do all the recommended". The spikes' answers were folded in on 2026-12-09 as "Amendment after the spikes (B1156 and B1157)" (A1 to A20); wave T1 may start.
