# ADR 0142: The client batch: screens of our own, block displays, fluid fog, held items, model variants, particle emitters, the portal overlay and scripts in the eject

Filed as **Proposed** with `docs/PLAN-client.md` (briefs B1000 to B1017, reserves B1018 and B1019) on 2026-12-07 by the orchestrator. **Amended after the spike B1000 (2026-12-07)** from [`docs/reference/spikes/b1000/README.md`](../reference/spikes/b1000/README.md) (CS1 to CS22 answered on 26.3 and 26.4-snapshot-7, facts CF1 to CF31): D2, D4 to D11 and D15, the limits CL3, CL5, CL8 and CL9, the risks, the consequences and the vetoable defaults, each decision with an "Amended after the spike" note, and the section "Amendment after the spike (B1000)" below with every answer and its evidence. No brief of the plan changes a decision here without a further amendment.

## Context

Coverage audit backlog B15 ("client side for power users") was half closed by the vehicles batch (ADRs 0088 to 0091: the runtime's first channel, key binds, the HUD, vehicles). Every batch since has pushed its client-only gaps to "the next client batch", and the list has not moved since 2026-11-22 (ROADMAP "Vanilla parity 3", ADR 0112 "Client-only rendering, for the next client batch"; HANDOFF "Next" item 6). The gaps, with the limit that names each:

| Gap | Where it is named | What a player misses today |
|---|---|---|
| Screens, layouts, backgrounds and progress bars of our own | ADR 0074 limit C3, D10; ADR 0075 D12 | Every project container and machine opens a vanilla chest, hopper, dispenser, shulker or furnace screen with vanilla's picture |
| More than three machine slots | ADR 0074 limit C4; ADR 0075 D1, D12 | A machine has input, fuel and output only: no second input (an alloy), no byproduct (a crusher's dust) |
| Block entity renderers | ADR 0074 limit C9; audit row "Block entities" | A pedestal does not show its item; no lid opens; nothing on a block moves |
| Fog colours of a project fluid | ADR 0099 D5, ADR 0108 D5, ADR 0112 limit N18 | Under a project fluid the player sees water's or lava's fog |
| Held weapons and the bow pose | ADR 0070 D9; audit row "Entities" | A project archer shoots arrows from empty hands and stands still while aiming |
| Variants that change the model | ADR 0071 D10, D4 ("Only textures vary") | A variant can repaint a mob but not give it horns or a different body |
| Client commands | ADR 0101 limit Q16; audit row "Game rules, commands" | Nothing (see D13: cut) |
| Scripts in the eject | Audit L10, ROADMAP reserve B142, DESIGN section 12 "Tier 2: eject" | An ejected project loses every script and `run_script`, and key binds, HUD elements and vehicles (ADR 0088 D10, ADR 0112 H16) |
| Trails, entity-attached and held-item particles | ADR 0080 D12, limit K8 | A thrown item leaves no trail; a mob cannot smoke like a blaze or sparkle like an allay |
| A dimension (portal) overlay of our own | ADR 0077 limit P2 | Standing in a project portal shows the Nether's purple swirl and plays the Nether's whoosh |

What exists to build on (checked at `5820bf8e`, 1.5.23):

- **Client code** in `engine-mod/src/main/java/dev/mcsupermods/runtime/client/`: `MsmRuntimeClient` (the entrypoint), `vanilla/` (the runtime's own mob renderer over `GeoModelBaker` and `GeoAnimationBaker`, ADR 0072), `particle/` (`MsmParticleProvider`, `MsmParticle`, the pure `ParticleLook`, ADR 0080), `hud/` (`MsmHudLayer`, the pure `HudLayout`, ADR 0089), `controls/`, `vehicle/` (`VehicleExhaust` already spawns client particles each tick), `fluid/FluidClient`, `boat/`, `dev/`. Two client seams in `src/mc/<mc>/java/.../client/`: `EntityRendererRegistration` and `HudRegistration`.
- **The channel** `net/MsmNetworking` (`key_v1` serverbound, `hud_v1` clientbound, `InputGuard`).
- **Containers and machines**: `registry/container/` (`MsmStorageBlockEntity`, `ContainerMenus`, double chests, per-player stores) and `registry/machine/` (`MsmMachineBlockEntity` with the furnace's four-value `ContainerData`, `MsmFurnaceMenu`, `MsmMachineResultSlot`, one recipe type a machine). Contents reach the client only through vanilla menus and the `open` and `lit` states; nothing sends a block entity update packet (audit section 2.3: "a renderer that draws contents (B15) must bring one").
- **Facts already read** (ADR 0074 F7 and F18, ADR 0090 V9 to V22, ADR 0101 F17): `Slot`'s constructor differs (26.4 adds a `Slot.Section`); `MenuScreens.register` and `BlockEntityRenderers.register` take a `Registry` first on 26.4; `AbstractContainerScreen.extractBackground` has four arguments on 26.3 and one on 26.4; Fabric's `BlockEntityRendererRegistry` is missing on 26.4; `HudElement` differs (the `HudRegistration` seam); `ClientCommandRegistrationCallback` exists on both.
- **Tests on the client**: Fabric client GameTests run headless in CI on both versions (ADR 0081 D6; nine `Msm*ClientGameTest` classes today), with `assertScreenshotContains` and `takeScreenshot`.
- **The eject** (ADR 0033, ADR 0126): 26.3 only, generated by `packages/targets/mc-26.3/src/java-project/` (loaded on first use), driven by `packages/exporters/src/java-project/`. It writes `export.scripts-not-ejected` per script and `export.not-in-eject` per key bind, HUD element and vehicle.
- **Numbers**: plugin API 1.38.0, Script API 1.8, Rules 69 triggers, 68 steps, 26 conditions, 17 values; 129 kinds, 120 with a live view (`docs/LIVE-VIEW-AUDIT.md`); `app.asar` 28.7 MB of 32, renderer 19.2 of 21, first paint about 5.4 of 6 MB (stop line 5.5).

The rules this ADR answers to: **Vanilla parity** (anything vanilla Java can make, MSM can), **Everything visible live** (each new kind, section and flow names its live view), **version facts only in `packages/targets`**, the Mixin policy (DESIGN section 10: Fabric events first, a Mixin only where no event exists, with a justification comment and a GameTest), and audit section 2.3 (anything the client draws must reach it explicitly).

## Decision

### D1 Scope: what is in, what is cut

In: screens of our own for containers and machines with backgrounds, slot layouts, labels and progress bars (D2); machines with up to four inputs and four outputs, byproducts with chances (D3); block displays: items drawn on a block and an animated model on a block (D4); a project fluid's own fog (D5); items held by mobs and the aiming pose (D6); variants that change the model and size (D7); particle emitters on mobs, held items and thrown items (D8); a project portal's own overlay and entry sound (D9); scripts, key binds and HUD elements in the eject, and this batch's features with them (D10).

Cut, each with its reason:

- **Client commands** (D13). Vanilla Java has no command a player types that runs on the client: every vanilla command runs on the server. What a client command could do locally (show a HUD element, print a line, toggle a key) the server already does through `msm:command` at permission 0 and the `hud_v1` channel, with the server's checks. A second command tree on the client would split one feature in two, with two sets of argument types, and Rules and scripts cannot reach the client (audit L2). Vanishingly rare for the projects MSM makes; closed as "not vanilla" in the audit.
- **Buttons, text fields and sliders on our screens.** A widget that acts needs a new serverbound payload, a second input surface for a modified client to abuse (ADR 0088 D7), and vanilla already has buttons and text input in data: `minecraft:dialog` and the Rules step `open_dialog` (ADR 0111). A screen of ours holds slots, pictures, labels and bars only.
- **Energy bars, fluid tanks in screens, pipes.** Not vanilla (ADR 0108 D5 already dropped pipes and tanks).
- **A custom camera, tooltips beyond `lore`, moving or hiding vanilla HUD parts** (audit row "Key binds, HUD"). Not in the list this batch was asked to close; they stay in ADR 0089 D10 for a later brief once someone asks.
- **Vehicles in the eject.** The vehicle code is the largest client package (physics, turret, renderer, sounds); reserve B1018 takes it if D10's copy route works for the smaller packages first.
- **Per-spawn options on project particle types** (ADR 0080 D12). A format change on every particle path; reserve B1019.
- **Sky textures, gravity and weather per dimension** stay dropped (audit Q27: vanilla has none in data).

### D2 Screens of our own: the kind `msm:screen`

A new definition kind, `msm:screen` (`msm/<ns>/screen/<path>.json`, format 1, closed records), in `@msm/plugin-blocks-items`, so that one layout serves several blocks (a set of crates of different woods). The definition (field names vetoable; sizes in GUI pixels, as vanilla's own screens are drawn):

```
struct Screen {
  format: 1,
  size: { width: int @ 64..256, height: int @ 64..256 },   // default 176 by 166 (a chest's)
  background: #[id="texture"] string,        // a resource pack picture, <ns>:textures/gui/container/<path>.png
  title?: { x: int, y: int, colour?: int },  // default 8, 6, vanilla's grey; the block's name or its anvil name
  player_inventory?: { x: int, y: int } | false,  // default under the slots, as vanilla lays it out; false hides it
  slots: [struct ScreenSlot {
    role: "storage" | "input" | "fuel" | "output",
    index: int @ 0..53,                      // the block entity's slot
    x: int, y: int,                          // top-left of the 16 by 16 item area
  }] @ 1..54,
  bars?: [struct ScreenBar {
    source: "progress" | "fuel",             // a machine's cooking progress or the fuel left
    x: int, y: int,
    picture: #[id="texture"] string,         // the full bar; drawn cut by the value
    direction?: "right" | "left" | "up" | "down",   // default right for progress, up for fuel
  }] @ 0..4,
  labels?: [struct ScreenLabel { text: string, x: int, y: int, colour?: int }] @ 0..8,  // a lang key or plain text
}
```

`msm:container` and `msm:machine` gain `screen?: #[id="msm:screen"] string`. Absent, today's vanilla menus open exactly as now (the default; every existing project, golden and test is unchanged). Present, the block opens the runtime's own menu:

- **One menu type** `msm_runtime:screen`, registered at init on both sides with Fabric's extended menu type (opening data: the screen's id and the block entity's slot count), so a client and server that load the same jars agree. Its `AbstractContainerMenu` builds slots from the definition through a **slot seam** (`SlotFactory`: 26.3's four-argument `Slot`, 26.4's with a `Slot.Section`; ADR 0074 F7) with the roles' rules: `input` and `storage` take anything the block entity's `canPlaceItem` takes, `fuel` only `cooking_fuel` items, `output` nothing (taking pays experience as `MsmMachineResultSlot` does). Shift-click moves follow vanilla's furnace order as observed (B1000 CS5): from the block to the player (an output fills the hotbar from its last slot first; an input or fuel goes to the first free inventory slot); from the player to the first input or storage slot that takes it, else to fuel if it burns (an item that both smelts and burns goes to the input); an item no slot takes moves between the inventory and the hotbar. `stillValid` is vanilla's distance check.
- **The screen** `client/screen/MsmScreen` (an `AbstractContainerScreen`) draws the background, the title, the labels and the bars from the definition; the slots are vanilla's. The screen and its registration go behind a **screen seam** (`ScreenRegistration`: `MenuScreens.register` with or without the `Registry`, and the background method's two shapes; ADR 0074 F18).
- **Bars** read the machine's `ContainerData` (the furnace's four values, unchanged, 16-bit, so ADR 0075's limit of 32767 ticks stays).
- **Validators**: a slot outside the background, two slots on one index, an index past the block's slots, a `fuel` slot on a machine without fuel, an `output` slot on a container, a bar on a container, a missing background picture, and a screen named by nothing (a warning).

Lowering: the definition goes to `msm/` in the Fabric mod jar; the background, bar pictures and labels' lang keys are ordinary resource pack files. Vanilla packs leave the definition out and say so (`blocks-items.screen-needs-jar`, info); the block opens its vanilla menu there.

**Amended after the spike** (B1000 CS1 to CS6). The menu type is Fabric's `ExtendedMenuType(ExtendedFactory, StreamCodec)` with `ExtendedMenuProvider.getScreenOpeningData(ServerPlayer)`, the same on both versions; `BuiltInRegistries.MENU` is a synced registry, so a client without the type is refused when it joins and never reaches an open (nothing to handle). The slot seam is `SlotFactory.create(Container, index, x, y, SlotRole)` with `SlotRole { STORAGE, INPUT, FUEL, OUTPUT, PLAYER_INVENTORY, PLAYER_HOTBAR }`, plus a form taking a `SlotMaker` for the output subclass `MsmMachineResultSlot` (its exact shape fixed at implementation); 26.3 ignores the role, 26.4 maps it to `Slot.Section`: `storage` to `CONTAINER`, `input` to `INPUT` (every input, as the crafting table's nine), `fuel` to `FUEL`, `output` to `RESULT`, the player's 27 to `INVENTORY`, the hotbar to `HOTBAR`. 26.4's `SlotWidget`s follow the sections only for the keyboard tab order and keep 26.3's positions (`slot.x + leftPos`, `slot.y + topPos`, measured for all 42 slots), so one layout serves both. The screen seam is `ScreenRegistration.register(MenuType, ScreenConstructor)`, called at client init, plus a per-version base screen `VersionedContainerScreen` over the two shapes of the background and label methods and a draw helper `ScreenDraw` (`blit`, `text`) hiding `blit`'s pipeline argument (`RenderPipelines.GUI_TEXTURED` on 26.3, `GuiPipeline.TEXTURED` on 26.4). `MenuScreens.register` is private on both and opened by Fabric's transitive access wideners, so the runtime adds no access widener. A menu of our own gets no recipe book (CL5 confirmed). The shift-click order above is corrected from CS5's table (this decision first said fuel before input for an item that burns). Bars read values that travel as signed 16-bit shorts (CS6; CL3 confirmed); ids above 255 and more than four values work, for a bar per slot later.

### D3 Machines with more slots

`msm:machine` gains `slots?: { inputs?: int @ 1..4, outputs?: int @ 1..4 }` (default 1 and 1, today's machine). More than one of either needs `screen` (validator `blocks-items.machine-slots-need-screen`, an error; the furnace menu has three slots). Slot indices: inputs first, then fuel (when `power` is `fuel`), then outputs. Hoppers keep the furnace's faces: the top fills inputs in order, the sides fuel, the bottom takes outputs.

Machine recipes gain an additive second shape, accepted beside today's `ingredient` and `result`:

```
ingredients?: [struct { ingredient: Ingredient, count?: int @ 1..64 }] @ 1..4,  // all needed, in any input slot
results?: [struct { item: ItemStackTemplate, chance?: float @ 0..1 }] @ 1..4,    // the first is the main result; chance default 1
```

A recipe uses either `ingredient` or `ingredients`, and `result` or `results` (an error otherwise). Matching is shapeless over the input slots; a result goes into the first output slot that holds it, and the machine stalls when the main result does not fit (vanilla's rule); a byproduct that does not fit is lost (vetoable). The recipe book stays furnace-only (limit CL5). Lookups keep the furnace's rule: only when the inputs changed.

### D4 Block displays: what a block shows

A new block component `msm:display` (the Studio's section is called **What it shows**), allowed on the `MsmBlock` family types (as `msm:container` is):

```
struct Display {
  items?: [struct { slot: int @ 0..53, offset: [float, float, float], rotation?: [float, float, float],
                    scale?: float @ 0.05..2, spin?: float @ -20..20, how?: "item" | "block" | "flat" }] @ 1..9,
  model?: struct {
    geometry: #[id="msm:geometry"] string,     // a Bedrock geometry file, as mobs use (ADR 0029)
    texture: #[id="texture"] string,
    animations?: #[id="msm:animation"] string,
    play?: { idle?: string, open?: string, lit?: string, powered?: string },  // animation names by state
  },
}
```

- `items` needs `msm:container` or `msm:machine` (the items are those slots' contents): a pedestal shows its item, a shelf its row, a campfire-like machine its input. `model` works on any of the family types: a lid that opens when `open` is true, a wheel that turns while `lit`, a fan while `powered`, an idle animation always. A block with `model` and no container gets a plain block entity of its own (`MsmDisplayBlockEntity`, no inventory, no ticker on the server).
- **Sync** (audit section 2.3): a block entity with `items` sends vanilla's block entity update packet (`getUpdatePacket`, `getUpdateTag` with only the shown slots) whenever a shown slot changes, at most once a tick a block; the client never reads a slot it was not sent. States drive the model, and states already reach the client.
- **Drawing**: `client/blockentity/MsmDisplayRenderer` draws the items through vanilla's item renderer and the model through ADR 0072's `GeoModelBaker` and `GeoAnimationBaker` (the same bakers as mobs and vehicles, one baked model a block type), behind a **block entity renderer seam** (`BlockEntityRendererRegistration`; on 26.4 vanilla's `BlockEntityRenderers.register(Registry, …)`, since Fabric has no registry there; ADR 0090 V20). The render-state shape of block entity renderers on each version is a spike question (CS7).
- **Animations on request**: `play_block_animation` (D12) reaches the client through one new clientbound payload, `msm_runtime:block_anim_v1` (the position and the animation's index in the display's list), sent to the players tracking that chunk; nothing new is serverbound.
- **Cost**: a block entity renderer runs for every such block in view. The spike measured 200 displays in view on both versions (CS9); the Studio warns past 200 shown items in view (amended below).

Vanilla packs: no (vanilla draws nothing on a block from data); `blocks-items.display-needs-jar`, info. The guide names the vanilla route (an `item_display` entity placed by a function) without MSM writing it.

**Amended after the spike** (B1000 CS7 to CS9). The renderer interface is the same on both versions (`BlockEntityRenderer<T, S extends BlockEntityRenderState>`: `createRenderState`, `extractRenderState(T, S, float, Vec3, CrumblingOverlay)`, `submit(S, PoseStack, SubmitNodeCollector, CameraRenderState)`), so `MsmDisplayRenderer` is shared code: items through `ItemModelResolver.updateForTopItem(…, ItemDisplayContext.FIXED, …)` in `extractRenderState` and `ItemStackRenderState.submit` in `submit`; the model through `GeoModelBaker` in a vanilla `Model` sent by `SubmitNodeCollector.submitModel`. Only registration differs, behind `BlockEntityRendererRegistration.register(type, provider)` (26.3: vanilla's widened method or Fabric's registry; 26.4: vanilla's with `BuiltInClientRegistries.BLOCK_ENTITY_RENDERER`). The update packet works as written on a dedicated server: both tracking players got the shown item and nothing else, and the update tag also travels with the chunk, so nothing more is needed. Cost on software GL: the renderer and a two-bone model cost nothing measurable; each shown item costs 0.03 ms (26.4) to 0.06 ms (26.3) a frame (200 items and models: 5.7 ms a frame on 26.4, 12.8 ms on 26.3, over none). So `ClientFacts.displays` is `maxItems` 9 a block (unchanged) and `warnItemsInView` 200: **What it shows** warns when this block's items would pass 200 in view (a block showing 9 items, about 22 of them in view); there is no hard limit. 200 pedestals on a real GPU is an in-game check (D15).

### D5 A fluid's own fog

`msm:fluid` gains `fog?: { colour: int, start?: float, end?: float }` (distances in blocks; default water's or lava's by `behaves_like`). When the camera is inside the fluid, the client uses the fog colour and distances of the definition. Today 26.3 takes the fog from the fluid's tag and 26.4 from the `fogType` copied from water or lava (ADR 0099 findings); neither has a colour of the project's own. The hook goes behind a **fog seam** (`FluidFog`), one implementation per version, and one client Mixin shared by both versions (amended below: Fabric has no fog event), read-only but for the colour and distances it returns, with its justification comment and a client GameTest (CS10 to CS12). The goal is the same look on both versions; if one version cannot do it, the fog is a 26.3 feature with `export.not-on-target`-style info on the other (vetoable, the ADR 0099 D3 pattern).

**Amended after the spike** (B1000 CS10 to CS12, CS22). Fabric API has no fog event or registry on either version; 26.3's fog environments are a private static list reachable only by reflection, 26.4's list is immutable and `FogType` is a closed enum (`Fluid.Properties.fogType` picks only vanilla's). So the fog is **one client Mixin, the same class on both versions**: `client/fog/FogRendererMixin`, `@Inject` at `RETURN` of `FogRenderer.setupFog` with a handler that takes only the `CallbackInfoReturnable<FogData>` (so it matches 26.3's five-argument and 26.4's six-argument method), changing only the returned `FogData`'s `color`, `environmentalStart`, `environmentalEnd`, `skyEnd` and `cloudEnd` while the camera is in a project fluid with `fog` (D11 names it under the Mixin policy). The version seam `FluidFog.cameraFluid(Camera)` and the shared table `FluidFogTable.fogFor(Fluid)` live in `client/fluid/`, outside the Mixin's package (a class inside a Mixin package cannot be referenced directly: the spike hit `IllegalClassLoadError` on 26.4). Measured on both versions: the returned data is what is drawn (about 340,000 pixels of the probe's colour on each). The look is the same on both targets: `ClientFacts.fluidFog` is `own` on both, and the 26.3-only fallback and its info line are dropped. For the record (CS12), a project fluid today looks exactly like the vanilla fluid it behaves like, on both versions.

### D6 Items in mobs' hands and the aiming pose

- `msm:animated_model` gains `hands?: { right?: string, left?: string }` (bone names). With a hand bone, both renderers draw the mob's main-hand and off-hand items at that bone (the runtime's own renderer through vanilla's `ItemInHandLayer`, and GeckoLib on 26.3 through GeckoLib's `ItemInHandGeoLayer`, as amended below).
- A new component `msm:held_items { main_hand?: ItemStackTemplate, off_hand?: ItemStackTemplate, drop_chance?: float @ 0..1 }` gives the items at spawn (vanilla's equipment slots and drop chances; `/item replace entity` already works on project mobs). Without it nothing changes.
- **The bow pose.** A mob with `msm:ranged_attack` whose projectile is an arrow and whose main hand holds a bow or crossbow uses the item while charging (`startUsingItem` for `charge_ticks`, as a skeleton does), so the item's own model pulls by vanilla's `using_item` property with no client code (CS16). The body: the animation named `aim` plays while charging if the definition has one; without it, the runtime's renderer raises the hand bones as vanilla's bow-and-arrow arm pose does (a fixed rotation written from this ADR, vetoable). Crossbow charging uses the same path.
- Validators: a hand bone the geometry lacks; `hands` on a mob with no arms is fine (a warning only when `msm:held_items` is set with no `hands`).

**Amended after the spike** (B1000 CS13 to CS16). No item-in-hand layer of our own: the runtime's renderer reuses vanilla's `ItemInHandLayer` by making its render state an `ArmedEntityRenderState` (filled by `ArmedEntityRenderState.extractArmedEntityRenderState`) and its model an `ArmedModel` whose `translateToHand` walks to the hand bone's pose; these classes are the same on both versions. GeckoLib on 26.3 is a go through `ItemInHandGeoLayer(renderer, rightHandBone, leftHandBone)` added with `withRenderLayer`, with the definition's `hands` bones (CL9 closes for GeckoLib mobs on 26.3; 26.4 has no GeckoLib). `startUsingItem` works on any mob, and the client's `using_item`, `use_duration` and `crossbow_pull` properties follow it for any `LivingEntity`, so the pulled bow and the charging crossbow draw by themselves; but vanilla's `BowItem.releaseUsing` shoots nothing for a non-player, so **the runtime keeps firing its own arrow at the end of the charge and then calls `stopUsingItem`**. The fixed pose, observed on vanilla's skeleton and the same on both versions, in radians: right arm x = -π/2 + head pitch, y = -0.1 + head yaw, z = 0.1; left arm x = -π/2 + head pitch, y = 0.5 + head yaw, z = -0.1 (the arms follow the head; the same aggressive or not; z is the idle sway at age 0). Crossbows use the bow's numbers unless the mob has an `aim` animation (the crossbow's charge pose could not be read in the spike; an in-game check, D15).

### D7 Variants that change the model

`msm:variants`' `Variant` gains `geometry?` (a Bedrock geometry file), `animations?` and `scale?: float @ 0.25..4`. The client builds one baked model per variant geometry (both renderers; GeckoLib through `MsmGeoModel.getModelResource` per animatable). `scale` is applied on the server through the `minecraft:scale` attribute as a permanent modifier set when the variant is picked, so the hitbox, eye height and riders follow by vanilla's own sync. A variant without `geometry` uses the mob's, as now. Validator: animations named in the definition (`walk`, `attack`, triggered ones) must exist for every variant's geometry's bones or the variant's own `animations`; a bone the variant lacks is a warning (the animation skips it).

**Amended after the spike** (B1000 CS17): holds as written, the same on both versions. A permanent `ADD_VALUE` modifier of 1.0 on `Attributes.SCALE` reads 2 at once; the hitbox and eye height follow on the next tick (a zombie 0.6 by 1.95 becomes 1.2 by 3.9); babies multiply, ADR 0071's `baby_scale` included; riders follow; permanent modifiers are saved with the mob, transient ones are not.

### D8 Particle emitters

One emitter shape, used in three places (fields vetoable):

```
struct Emitter {
  particle: ParticleOptions,           // a vanilla or project particle, with options (ADR 0080 D5)
  rate: float @ 0.05..20,              // particles a tick (0.05: one a second)
  offset?: [float, float, float],      // from the anchor
  spread?: [float, float, float],      // random box
  motion?: [float, float, float],
  when?: "always" | "moving" | "still" | "angry" | "in_water" | "burning",   // mobs only
}
```

- `msm:entity` component `msm:particles { emitters: [Emitter] @ 1..4, bone?: string }` (a blaze's smoke, an allay's sparkles; `bone` anchors to a model bone in the runtime's renderer and to the body centre otherwise).
- Item component `msm:held_particles { emitters: [Emitter] @ 1..2, hand?: "main" | "off" | "either" }`, drawn at the hand of whoever holds it (players in first and third person, mobs with `hands`).
- `msm:throwable` gains `trail?: Emitter` (a trail behind the thrown item, as vanilla's arrows leave crits).

All are spawned **on the client** each client tick for entities the client tracks (vanilla's own way for mob ambience: no packets, nothing on a dedicated server), through `ParticleEngine` with the vanilla or project provider. A per-client cap (vetoable: 250 emitter particles a tick, amended from 500 below) stops a crowd from freezing the game. Live view: the existing particle simulation in the app (`studios/blocks-items/particle-sim.ts`).

**Amended after the spike** (B1000 CS20). The per-client cap is **250 emitter particles a tick** (vetoable; it was 500): at 500 a tick from 25 sources the client held about 12,700 live particles against vanilla's ceiling of about 16,000, so emitters alone took three quarters of it and vanilla's own particles began to be dropped. Spawning is `ClientLevel.addParticle` from `ClientTickEvents.END_CLIENT_TICK`, the same on both versions. Held-item particles start at `Player.getRopeHoldPosition(partialTick)` for players (first person follows the camera, third person the body) and at the hand bone's pose for mobs; a thrown item's trail at the tracked entity's position each tick. Emitters at the cap on a real GPU are an in-game check (D15).

### D9 A portal's own overlay and entry sound

`msm:portal`'s `travel.overlay` (today a boolean: vanilla's wobble, purple overlay and whoosh) also accepts `{ picture?: texture, tint?: int, sound?: sound_event, wobble?: boolean }`. While a player stands in such a portal, the runtime's HUD layer (through the existing `HudRegistration` seam) draws the picture over the screen with the strength vanilla uses for its own overlay, and the client plays `sound` in place of `PORTAL_TRIGGER`; `wobble: false` turns the nausea-like wobble off. Whether the Nether's own overlay and sound can be held back without a Mixin is a spike question (CS18, CS19); if not, one client Mixin per version behind a seam, under the policy. `true` and `false` keep their meaning.

**Amended after the spike** (B1000 CS18, CS19): no Mixin, and no seam beyond the existing `HudRegistration`. An object `overlay` makes the runtime's portal return `Portal.Transition.NONE` from `getLocalTransition`, so vanilla raises no intensity, draws no purple, makes no wobble and plays no `PORTAL_TRIGGER`; the runtime then does all of it itself. Its HUD element draws the picture (tinted) with vanilla's strength curve as measured (up 0.0125 a tick to 0.8, down 0.05 a tick; the maximum to verify at implementation); the client plays `sound` through the sound manager when the player enters; for `wobble: true` the runtime writes the public `LocalPlayer.portalEffectIntensity` and holds vanilla's purple back for the frame by wrapping `VanillaHudElements.MISC_OVERLAYS` with `HudElementRegistry.replaceElement` (the intensity zeroed inside the wrapped element and restored after, so the vignette and the spyglass in the same element still draw). `overlay: true` keeps vanilla's CONFUSION transition with its overlay, wobble and whoosh; `false` keeps meaning none. The sound could not be heard headless (no audio device): a portal with its own sound and no vanilla whoosh is an in-game check (D15).

### D10 Scripts and client features in the eject

The eject (26.3, one-way) stops dropping scripts:

- **Scripts** (reserve brief B142, amending ADR 0033 D1 and DESIGN section 12 "Tier 2: eject"): the ejected project gets the runtime's `scripting/` sources copied under its own package (`<package>.msm.scripting`, with the package lines rewritten and the loader reading the ejected mod's own resources), Rhino nested by Loom's `include` (version from `engine-mod/gradle.properties`, never guessed), the transpiled ES5 `.js` files under `src/main/resources/msm_scripts/`, and `run_script` wired through the same event bridge the generated classes use. The copied sources ship in the app as one generated text bundle (`packages/targets/mc-26.3/src/java-project/runtime-sources.generated.ts`, loaded with the generator on first eject, so not in the first paint) made by `tools/sync-runtime-sources` and checked equal to `engine-mod` by a test.
- **Key binds, HUD elements** and **this batch's features** (screens, block displays, held items, variant models, emitters, fluid fog, the portal overlay) are ejected the same way: their runtime packages copied, with the payload ids renamed to the ejected mod's namespace so an ejected mod never claims `msm_runtime:`.
- `export.scripts-not-ejected` goes; `export.not-in-eject` stays only for vehicles (reserve B1018) and anything the copy route cannot carry (named by B1013 and B1014).
- The eject's README gains a "Code copied from MCSuperMods' runtime (MIT)" section; `LICENSE-NOTES.md` names Rhino's licence.

**Amended after the spike** (B1000 CS21; the main session's decision). Copying `scripting/` alone does not compile (javac stopped at its cap of 100 errors in 10 of the 32 files): `scripting/` names 18 runtime classes directly (`MsmRuntime`, `controls.KeyBinds`, `dev.DevFiles`, `dev.DevMode`, `events.AnimationTarget`, `EventContext`, `EventRunner`, `Motion`, `ParticleSpecs`, `TickLimiter`, `hud.HudServer`, `loader.EntityDefinition`, `loader.VehicleDefinition` and five vehicle classes), whose closure is 285 of the runtime's 363 classes, and the runtime reaches into `scripting/` from `MsmRuntime`, `commands/MsmCommands`, `events/EventRunner`, `hud/HudValues` and seven Mixins (`AdvancementMixin`, `AdvancementRewardsMixin`, `BlockItemPlaceMixin`, `ConsumeMixin`, `CraftedMixin`, `ItemPickupMixin`, `ServerExplosionMixin`). So:

- **B1013 first introduces a `ScriptServices` seam inside `engine-mod`'s `scripting/`**: an interface `scripting/ScriptServices` with the measured direct dependencies grouped by service (the mod id and logger, parsing a block state, spawning particles, launching an entity, the tick limiter, dev-mode lines, setting a HUD value, a key's state, the vehicle of an entity; names and members fixed by B1013 from the call sites, the spike's draft as the start), implemented in the runtime by a new class outside `scripting/` that `MsmRuntime` installs, and in the eject by generated code (dev lines a no-op, HUD values and keys filled by B1014, vehicles empty until B1018). Afterwards `scripting/` names no runtime class outside itself but through the seam, and the runtime's behaviour is unchanged.
- The call sites into `scripting/` (`MsmRuntime`, `MsmCommands`, `EventRunner`, `HudValues`, the seven Mixins that feed `MoreEvents`) are B1013's for its wave, so no two Gradle briefs share them. In the eject the seven Mixins are copied with `scripting/` or replaced by the seam's registration; B1013 says which, per Mixin.
- Rhino nests by Loom's `include` as in `engine-mod` (confirmed: Rhino 1.9.2 resolved in the hand-made eject).
- B1013 stays in wave C1, so the seam lands before B1008 (wave C4), whose Script API 1.9 members reach the runtime through it (a new service where a member needs one). This is the one finding that grows a brief; no separate seam brief is made.

### D11 Versions: facts and seams

- **Plugin API 1.39.0** (additive; every new member `@experimental` until the close): `TargetFacts.client?: ClientFacts` with `screens` (largest size, the slot size 18, the player inventory's size and default place, the bar sources, the most slots), `displays` (the most items, the cost cap from CS9), `fluidFog` (whether the target draws a fluid's own fog: `own` or `none`), `heldItems` (the default aim pose numbers, the item properties a pulled bow reads), `emitters` (the cap), `portalOverlay` (what can be replaced: picture, sound, wobble). Both targets fill it from the spike's measurements; nothing version-specific is written anywhere else. `ExampleProject` and starters need nothing new.
- **Runtime seams** (new, in `engine-mod/src/mc/<mc>/java/.../client/` or `registry/`): `SlotFactory`, `ScreenRegistration`, `BlockEntityRendererRegistration`, `FluidFog` (the spike found `PortalOverlay` and `HeldItemLayer` not needed). Every version implements every seam; shared code names no class that exists on one version only (`engine-mod/CLAUDE.md` "Versions").
- **Mixins**: none is planned. Each one the spike finds necessary is named in the amendment with its target, why no Fabric event serves, whether it is client-only (a client Mixin config, `msm_runtime.client.mixins.json`, so a dedicated server loads none) and its GameTest.

**Amended after the spike** (B1000; the fact table CF1 to CF31 is in the spike's README, with every signature per version):

- **`ClientFacts` values**, both targets alike: `screens`: largest 256 by 256, slot size 18, the player inventory 9 by 3 at (8, 84) and the hotbar 9 at (8, 142) in a 176 by 166 screen (vanilla's own furnace and chest places verified at implementation by reading a live menu's slots), bar sources `progress` and `fuel`, at most 54 slots, data values signed 16-bit. `displays`: `maxItems` 9, `warnItemsInView` 200. `fluidFog`: `own` on both. `heldItems`: the aim pose of D6 (right arm x -π/2 + pitch, y -0.1 + yaw, z 0.1; left arm x -π/2 + pitch, y 0.5 + yaw, z -0.1) and the item properties `using_item`, `use_duration`, `crossbow_pull`. `emitters`: `maxPerTick` 250. `portalOverlay`: `picture`, `sound` and `wobble` all replaceable, with vanilla's curve (+0.0125 and -0.05 a tick, maximum 0.8, verified at implementation).
- **Version seams: exactly four**, every one on both versions, with the signatures of the README's "Seams": `SlotFactory` (`registry/container/`), `ScreenRegistration` with `VersionedContainerScreen` and `ScreenDraw` (`client/screen/`), `BlockEntityRendererRegistration` (`client/blockentity/`) and `FluidFog` (`client/fluid/`, not `client/fog/`, which is the Mixin's package). `PortalOverlay` and `HeldItemLayer` are not needed (D6, D9); the existing `HudRegistration` serves the portal overlay. `MenuScreens.register` and `BlockEntityRenderers.register` are reached through Fabric's transitive access wideners on both versions; the runtime adds no access widener. (The `ScriptServices` seam of D10 is not a version seam: it is shared code inside `scripting/`.)
- **One Mixin, client-only: `client/fog/FogRendererMixin`** (`dev.mcsupermods.runtime.client.fog.FogRendererMixin`), the only class in a new `msm_runtime.client.mixins.json` (package `dev.mcsupermods.runtime.client.fog`, no plugin, `JAVA_25`, `defaultRequire` 1) listed in `fabric.mod.json` with `"environment": "client"`, so a dedicated server loads none of it (measured on both versions: the handler never ran on a dedicated server, while `msm_runtime.mixins.json` loaded on both sides). Target `net.minecraft.client.renderer.fog.FogRenderer.setupFog`, `@Inject` at `RETURN`, handler `(CallbackInfoReturnable<FogData>)`, writing only the returned data (D5). **Why no event serves:** Fabric API has no fog event or registry on either version; 26.3's `FOG_ENVIRONMENTS` is a private static list (reflection worked there but is fragile and fails on 26.4), 26.4's is immutable and its `FogType` a closed enum; `GameRenderer` uploads what `setupFog` returns on both versions, so changing the return value is enough. Its justification comment says this; its GameTest is a client GameTest under a project fluid with its own colour, checked by pixel count on both versions, which fails without the Mixin. The fog's helpers (`FluidFog`, `FluidFogTable`) stay outside the Mixin package. Rejected: a Mixin on `LocalPlayer.handlePortalTransitionEffect` or `Hud.extractPortalOverlay` (the NONE transition and the HUD wrapper make them unnecessary, D9), and any Mixin adding a `FogType`.

### D12 Script API 1.9 and Rules

- **Script API 1.9** (additive, "Since runtime" the release that carries it): `Entity.variant` (the variant id or `undefined`) and `Entity.setVariant(id)` (returns whether it took), `Entity.heldItem(hand)` and `setHeldItem(hand, item)` for any mob (players have them already: verify against `script-api-v1.json` and keep one name), `World.playBlockAnimation(pos, name)` (a display model's animation, once), `Container.role(slot)` (`"storage"`, `"input"`, `"fuel"`, `"output"` or `undefined`). The contract `script-api-v1.json` first; `ScriptApiContractTest` fails until the runtime matches.
- **Rules**: two steps and one condition (Rules becomes 69 triggers, 70 steps, 27 conditions, 17 values): step `set_variant` "Change how the mob looks" (to a variant, or a random one), step `play_block_animation` "Play the block's animation", condition `mob_variant` "The mob looks like". Each lowers to the matching new format action (`set_variant`, `play_block_animation`) on the Fabric jar; `rules.needs-jar` as every Rules step today.
- **Format actions**: `set_variant { variant?: string }` (random when absent) and `play_block_animation { animation: string, at?: "self" }`.

### D13 Client commands: not made

As D1. The audit's "client commands" line closes as "not in vanilla"; Q16's guide note stays and gains one sentence: commands with permission 0 are for everyone and cover what a client command would do.

### D14 Live views (the "Everything visible live" rule)

| New thing | Its live view |
|---|---|
| Kind `msm:screen` | The **Screen Studio**: the screen drawn at GUI scale 2 in MSM's own drawing (background picture, slots, title, labels, bars), slots and bars dragged into place, **Run it** filling sample items and running the bars as a recipe would, the player inventory shown or hidden; the preview panel shows the same drawing (`live_view` `screen`) |
| `screen` on a container or machine | The Block Studio's Inventory section shows a small copy of the screen beside the field; Try it opens the project's screen where it opens containers today |
| Machine slots and recipes v2 | The Screen Studio's **Run it**; the recipe picture (`RecipeStudio`'s machine recipe view) draws every input and every result with its chance |
| `msm:display` | The preview panel's 3D block draws the items at their places and plays the model's animations, with toggles **Open**, **Working** (lit) and **Powered**; Try it draws displays in the world |
| `msm:fluid` `fog` | The Fluid Studio's picture gains **Under the surface**: MSM's test scene seen through the fog colour and distances; Try it's camera inside the fluid shows the fog |
| `hands`, `msm:held_items`, the aim pose | The Mob Studio's preview draws the held items at the hand bones and plays the aim pose with **Aiming**; Try it's mobs hold their items |
| Variant `geometry` and `scale` | The Variants section's preview switches model and size per variant; Try it spawns variants |
| `msm:particles`, `msm:held_particles`, `trail` | The mob preview, the item preview and a throw path in the Item Studio emit particles live through `particle-sim.ts`; Try it shows them |
| Portal `overlay` object | The Portal section's preview draws the overlay over MSM's test picture with the tint, and **Play** beside the sound (ADR 0121's sound picker) |
| Scripts and client code in the eject | Exempt: nothing a player sees; the eject dialog lists what is copied |

After the spike (B1000): the Mob Studio's **Aiming** reads the pose from `TargetFacts.client.heldItems`, the portal preview the measured curve, and **Under the surface** has no version difference to show; **What it shows** carries the warning at `warnItemsInView`.

At the close, `docs/LIVE-VIEW-AUDIT.md` counts 130 kinds with `msm:screen` (has one 121), and its "Surfaces that are not kinds" table gains the components.

### D15 Tests and in-game checks

- **JUnit**: the Codecs over the conformance corpus; pure layout and shift-click order (`ScreenLayout`, `QuickMoveOrder`), recipe matching with several inputs and chances (seeded), emitter rates and caps, the aim pose numbers, the update tag's contents.
- **GameTests (server)**: menus open with the right slots and refuse wrong items; shift-click order; machines with two inputs and a byproduct; hoppers on the faces; update packets carry only shown slots; held items at spawn and drop chances; the bow is used while charging; variant scale changes the hitbox; `set_variant` and `play_block_animation`; script members.
- **Client GameTests (both versions, headless)**: a project screen opens and `assertScreenshotContains` finds its background; a bar grows while a machine works; a pedestal shows its item and a lid opens; a mob holds its bow; a variant draws its own model; emitters spawn within the cap; the fog colour under a project fluid (a pixel check); the portal overlay picture.
- **Parity**: a new `fixtures/sample-client` with a `SampleClientParityTest` (server-side behaviour on the content jar and on the 26.3 ejected jar, scripts included), plus the script parity of an existing sample run on its ejected jar for the first time.
- **In-game checks for the user** (`fixtures/sample-client/README.md`): open each screen and shift-click into and out of it; watch a two-input machine make a byproduct; a pedestal's item seen by a second player on a dedicated server; a chest lid of our own opening; swim in the fluid and look at the fog; the archer drawing its bow; three variants side by side; a wand sparkling in first and third person; a thrown item's trail; standing in the portal; an ejected copy of the sample built and played with its scripts, key binds and HUD.

**Amended after the spike** (B1000). Client GameTests count pixels of the project's own colours inside the test, as the spike did, and keep no committed screenshot that would show Mojang textures (`assertScreenshotContains` only against MSM's own pictures); frame cost is read as frames drawn per 100 ticks; a check reads the active Mixin configs and finds the client config on the client and not on the dedicated server. The in-game checks gain what a headless machine cannot reach: **the portal's own sound** (a portal with an object `overlay` plays only its own sound and no vanilla whoosh; one with `overlay: true` still plays vanilla's); **200 displays and emitters at the cap on a real GPU** on Windows (frame time with and without a room of 200 pedestals with items, and with a crowd of emitting mobs); **GeckoLib held items in game** (26.3: a GeckoLib mob holding its items at its hand bones); **the crossbow charge pose** (an archer with a crossbow and no `aim` animation looks right while charging).

### D16 Budgets

The Screen Studio is a lazy chunk; nothing new loads at first paint. Each app brief measures `app.asar`, the renderer and first paint from an empty `app/out` and stops above the stop lines in HANDOFF "Rules for every brief" (31 MB, 20.8 MB, 5.5 MB). The copied runtime sources (D10) load with the eject generator only. The AI prompt's character budget is ADR 0125 D7's; B1016 records any raise there.

## The spike's questions (B1000)

Answered on 2026-12-07; the answers and their evidence are in "Amendment after the spike (B1000)" below.

Each answered **go**, **go with a change** or **no-go**, on 26.3 and 26.4-snapshot-7, with the signatures read by `javap` from the Loom-cached jars and, where it says so, a throwaway client GameTest in the spike's folder:

- **CS1** Fabric's extended menu type on both versions: its class name, registration, the opening data's codec, and what a client without the menu type does on open.
- **CS2** `AbstractContainerScreen` on both versions: constructor, the background, label and tooltip methods, `imageWidth`/`imageHeight`, and drawing a picture cut to a fraction (the furnace's arrow) through `GuiGraphicsExtractor`; what differs beyond F18.
- **CS3** `Slot` on both versions: the 26.4 `Slot.Section` values and which one a machine's input, fuel and output slots should use; whether `SlotWidget` (26.4) changes how a screen positions slots.
- **CS4** `MenuScreens.register` on both: the `Registry` argument on 26.4, Fabric's access widener, and when registration must happen.
- **CS5** Shift-click and the recipe book: does a menu of our own get the recipe book on either version without `RecipeBookMenu` (expected no); what vanilla's furnace `quickMoveStack` order is, read by observation (a GameTest), not copied.
- **CS6** `ContainerData` above four values and above 16 bits on both (for a bar per slot later; this batch keeps four).
- **CS7** Block entity renderers on both: the provider and render-state shape (`BlockEntityRenderer<T, S>`, `extractRenderState`, `submit`), registration on 26.3 (Fabric or vanilla) and 26.4 (vanilla with the `Registry`), and the item renderer call for an `ItemStack` in a block entity render.
- **CS8** The update packet: `ClientboundBlockEntityDataPacket.create`, `getUpdateTag(HolderLookup.Provider)` on both; whether `setChanged` plus `sendBlockUpdated` sends it to every tracking player on a dedicated server.
- **CS9** Cost: 200 displays (items and an animated model) in view, frame time against none, on both versions under the headless client; the cap for `ClientFacts.displays`.
- **CS10** Fog on 26.3: where the camera's fluid fog colour and distances are chosen (`FogRenderer`, fog environments), whether a Fabric event or registry covers it, and the smallest hook if not.
- **CS11** Fog on 26.4: the same, with `Fluid.Properties.fogType`; whether a fog type of our own can be made or only vanilla's chosen.
- **CS12** What a project fluid looks like from inside today on each version (screenshots), so the change is measured.
- **CS13** Item-in-hand drawing for a non-humanoid model on both: `ItemStackRenderState`, `ItemModelResolver`, and whether vanilla's `ItemInHandLayer` can be fed a bone's pose or a layer of our own is needed.
- **CS14** A mob using a bow: `startUsingItem` on a non-`AbstractSkeleton` mob, the `using_item` and `use_duration` item properties seen on the client for a mob, crossbow charging (`CrossbowItem` charged state) on both.
- **CS15** GeckoLib 26.3's held-item layer: name, how it finds a bone, whether it works with `MsmGeoEntity`; go or no-go for GeckoLib held items.
- **CS16** The vanilla bow-and-arrow arm pose numbers, by observation (a client screenshot of a skeleton beside a test mob), for D6's fixed pose.
- **CS17** `minecraft:scale` as a permanent modifier on a mob: hitbox, eye height, riders and babies (ADR 0071's `baby_scale`) on both.
- **CS18** The portal overlay on both: where vanilla draws it (`Gui`, a `VanillaHudElements` entry or not), whether Fabric's `HudElementRegistry.replaceElement` can hold it back for one portal only, and the strength value vanilla uses.
- **CS19** The portal entry sound: where `LocalPlayer` plays `PORTAL_TRIGGER`, and whether it can be skipped without a Mixin.
- **CS20** Client particles from a client tick for tracked entities, held items (first and third person hand positions) and thrown items on both; the cost of 500 a tick.
- **CS21** The eject: copy `scripting/` into a generated 26.3 project by hand, nest Rhino with `include`, run the sample script's parity test on the ejected jar; what in `scripting/` names `msm_runtime` or other runtime packages, and the smallest seam between them.
- **CS22** Client Mixins, only if CS10, CS11, CS18 or CS19 need one: a client-only Mixin config loading on both versions and not on a dedicated server.

The spike also writes the fact table **CF1** onward (every signature this batch uses, per version) for the amendment, and names every Mixin it recommends with the alternative it rejected.

## Limits (to be confirmed by the spike and the close)

- **CL1** Screens hold slots, pictures, labels and bars only; no buttons, text fields or sliders (D1).
- **CL2** At most 54 slots on a screen and four bars; one screen a block.
- **CL3** Bars read the machine's four furnace values only: progress and fuel; times above 32767 ticks stay out (ADR 0075 D12). Confirmed by B1000 CS6: values are signed 16-bit on the wire.
- **CL4** A byproduct that does not fit is lost; the main result stalls the machine (D3, vetoable).
- **CL5** No recipe book in a screen of our own; machine recipes stay out of recipe viewers (ADR 0075 D12). Confirmed by B1000 CS5.
- **CL6** Displays draw what is in their slots and the block's states; no text, no maps, no entities on a block.
- **CL7** Display models use the vanilla renderer's subset of animation (ADR 0072 D3: no Molang, linear easing).
- **CL8** Emitters spawn on the client only; a dedicated server sees nothing of them and a recording made on the server has none. At most 250 emitter particles a tick a client (D8 as amended).
- **CL9** Held items need a hand bone. GeckoLib mobs on 26.3 get them through GeckoLib's `ItemInHandGeoLayer` (B1000 CS15: a go).
- **CL10** The fog is the camera's inside the fluid; fog over a whole dimension stays dimension type data.
- **CL11** Everything here needs the Fabric mod jar; nothing lowers to vanilla packs but the pictures and lang lines.
- **CL12** The eject stays 26.3-only and one-way; vehicles stay out of it (reserve B1018).

## Risks

- **Client code CI cannot see well.** Mitigation: every feature has a client GameTest with a screenshot check on both versions, pure layout classes under JUnit, and goldens tying the app's drawing to the runtime's where both draw the same thing (the screen layout, as `fixtures/hud-layout` does for the HUD).
- **A Mixin on 26.4 that breaks on the next snapshot.** Mitigation: Fabric events first; a Mixin only with the spike's evidence, behind a seam and a version-only config (`MsmMixinPlugin`), with its GameTest failing loudly. After the spike: one client Mixin, `FogRendererMixin`, whose handler takes no target arguments (so a further argument, as 26.4 added, does not break it); a renamed method fails at load (`defaultRequire` 1) and in its client GameTest.
- **B1013 touches the runtime's script call sites** (the `ScriptServices` seam, D10). Mitigation: it owns them alone in wave C1; no behaviour changes (every existing script GameTest, `ScriptApiContractTest` and `SampleScriptParityTest` on the content jar pass unchanged).
- **Block entity renderers cost frames.** Mitigation: CS9's measurement, a cap in the facts, the Studio's warning.
- **A modified client.** Our menus validate every click on the server (vanilla's menu code); the client sends nothing new (no new serverbound payload in this batch).
- **The eject copies code that later changes.** Mitigation: the copied bundle is generated and checked equal to `engine-mod` by a test, so a runtime change fails CI until the bundle is regenerated.
- **Budgets.** The Screen Studio is lazy; the copied sources load with the generator.

## Alternatives considered

- **Screens as a field inside `msm:container` and `msm:machine`.** Rejected: a layout shared by a set of blocks would be copied into each; a kind of its own gets its own Studio and live view.
- **One menu type a screen definition.** Rejected: menu types are registered at init and must match on both sides; one extended type carrying the screen id is simpler and enough.
- **Block displays through display entities placed by the server.** Rejected: entities per block cost more, survive the block if anything goes wrong, and are visible to commands as entities.
- **Emitters on the server (particle packets).** Rejected: a packet stream per mob a tick; vanilla spawns ambient mob particles on the client.
- **Client commands through Fabric's client command API.** Rejected (D13).
- **Ejecting scripts by translating them into Java.** Rejected: a second compiler with its own bugs; copying the tested runtime code keeps one behaviour.

## Consequences

- One new kind (`msm:screen`), four new components (`msm:display`, `msm:held_items`, `msm:particles`, `msm:held_particles`), new fields on `msm:container`, `msm:machine`, machine recipes, `msm:fluid`, `msm:animated_model`, `msm:variants`, `msm:throwable` and portals; two format actions.
- Plugin API 1.39.0; Script API 1.9; Rules at 69, 70, 27, 17.
- Four new version seams (`SlotFactory`, `ScreenRegistration`, `BlockEntityRendererRegistration`, `FluidFog`) and the `ScriptServices` seam inside `scripting/`; the runtime's first client Mixin (`client/fog/FogRendererMixin`, in a client-only config).
- The eject carries scripts, key binds, the HUD and this batch's features; ADR 0033 D1 and DESIGN section 12 amended at the close.
- Coverage audit: B15 closed but for vehicles in the eject; limits C3, C4, C9, P2, N18 and ADR 0080 D12's trails closed; L10 closed; "client commands" closed as not vanilla.

## Amendment after the spike (B1000)

2026-12-07, the orchestrator, from [`docs/reference/spikes/b1000/README.md`](../reference/spikes/b1000/README.md) (CS1 to CS22 measured on 26.3 and 26.4-snapshot-7: `javap` over the Loom-cached jars and Fabric API modules, a throwaway mod with server GameTests on a dedicated server and client GameTests headless under Mesa's software GL, and a hand-made eject of `fixtures/sample-script`). Folded into D2, D4 to D11, D14, D15, CL3, CL5, CL8, CL9, the risks, the consequences and the vetoable defaults above. In short:

- Every version seam D11 named is needed and enough; `PortalOverlay` and `HeldItemLayer` are not.
- A fluid's own fog needs one client Mixin, the same class on both versions; the look is the same on both targets.
- The portal overlay and sound need no Mixin: the portal returns the NONE transition and the runtime draws, wobbles and sounds itself.
- Held items reuse vanilla's `ItemInHandLayer`; GeckoLib's held-item layer is a go; a mob's bow release shoots nothing in vanilla, so the runtime keeps its own arrow.
- The emitter cap is halved to 250 a tick; displays get a Studio warning at 200 shown items in view.
- Scripts cannot be ejected by copying `scripting/` alone: B1013 grows by the `ScriptServices` seam.

### The answers

| Question | Answer | What it decides | Evidence (under `docs/reference/spikes/b1000/`) |
|---|---|---|---|
| CS1 extended menu type | Go, same on both | Fabric's `ExtendedMenuType`; the menu registry is synced, so a client without the type is refused at join | `results/26.3/cs1cs6.jsonl`, `results/26.4/cs1cs6.jsonl` |
| CS2 `AbstractContainerScreen` | Go with a change | A per-version base screen and a draw helper (background, labels and `blit`'s pipeline differ) | `results/<v>/cs2-screen.jsonl`, `results/diff/net.minecraft.client.gui.screens.inventory.AbstractContainerScreen.diff` |
| CS3 `Slot` and sections | Go with a change | `SlotFactory` and the role map; 26.4's widgets keep 26.3's positions | `results/26.4/cs3.jsonl`, `results/26.3-client2/cs2-screen.jsonl`, `results/26.4-client2/cs2-screen.jsonl` |
| CS4 `MenuScreens.register` | Go with a change | `ScreenRegistration` at client init, through Fabric's transitive access wideners | `results/evidence/registration-and-portal-26.x.txt` |
| CS5 shift-click, recipe book | As expected, same on both | D2's order corrected (input before fuel); no recipe book (CL5) | `results/<v>/cs5.jsonl` |
| CS6 `ContainerData` | Go, same on both | Signed 16-bit on the wire (CL3) | `results/<v>/cs1cs6.jsonl`, `cs6-change.jsonl` |
| CS7 block entity renderers | Go with a change | Shared renderer; `BlockEntityRendererRegistration` only | `results/diff/net.minecraft.client.renderer.blockentity.BlockEntityRenderers.diff` |
| CS8 update packet | Go, same on both | Only the shown slots reach tracking players on a dedicated server | `results/<v>/cs8.jsonl` |
| CS9 display cost | Go | `maxItems` 9, `warnItemsInView` 200; real GPU an in-game check | `results/<v>/cs9-displays.jsonl` |
| CS10 fog on 26.3 | Go with a change | No Fabric hook; the Mixin, not reflection | `results/26.3/cs12-fog.jsonl`, `results/26.3-client2/cs12-fog.jsonl` |
| CS11 fog on 26.4 | Go with a change | The same Mixin; the environment list is immutable, `FogType` closed | `results/26.4/client-init.jsonl`, `results/26.4-client2/cs12-fog.jsonl` |
| CS12 a project fluid today | Measured | Looks exactly like the vanilla fluid it behaves like | `results/<v>/cs12-fog.jsonl` |
| CS13 item in hand | Go with a change | Vanilla's `ItemInHandLayer` through `ArmedModel` and the hand bone | `results/diff/summary.txt` |
| CS14 a mob using a bow | Go with a change | `startUsingItem` works; vanilla's release shoots nothing for a mob, so the runtime shoots | `results/<v>/cs14.jsonl`, `cs14-client.jsonl`, `results/evidence/item-use-26.3.txt`, `item-use-26.4.txt` |
| CS15 GeckoLib held items | Go (26.3) | `ItemInHandGeoLayer` with the hand bones; not drawn in a game (an in-game check) | `results/evidence/geckolib-layers-26.3.txt` |
| CS16 the aim pose | Numbers, same on both | D6's fixed pose; the crossbow charge pose not read (an in-game check) | `results/<v>/cs16-aim.jsonl` |
| CS17 `minecraft:scale` | Go, same on both | D7 holds | `results/<v>/cs17.jsonl` |
| CS18 portal overlay | Go with a change | No Mixin: the NONE transition, the HUD element, the `MISC_OVERLAYS` wrapper, the measured curve | `results/<v>/cs18-cs19-portal.jsonl` |
| CS19 portal sound | Go with a change | No Mixin, by the NONE transition; not heard headless (an in-game check) | `results/<v>/cs18-cs19-portal.jsonl` |
| CS20 client particles | Go with a change | Cap 250 a tick; hand positions | `results/<v>/cs20-particles.jsonl` |
| CS21 scripts in the eject | No-go as written; go with the seam | `ScriptServices` in `scripting/`, B1013 | `results/26.3/cs21-compile.log`, `results/26.3/cs21-eject-files.txt`, `results/evidence/scripting-closure-26.3.txt` |
| CS22 client Mixins | Go, same on both | A client-only config loads on the client and not on a dedicated server | `results/<v>/cs22-server.jsonl`, `results/<v>/client-summary.jsonl` |

The fact table CF1 to CF31 stays in the spike's README: the rows that differ between the versions are CF3 and CF4 (`SlotFactory`), CF7 to CF9 (`ScreenRegistration`), CF12 (`BlockEntityRendererRegistration`), CF14 and CF17 (behind `FluidFog` and the one Mixin), CF16 and CF18 (not used), CF27 (the existing `HudRegistration`) and CF31 (GeckoLib, 26.3 only); every other row is the same on both.

### Choices the orchestrator took

1. **CS21 (the main session's decision):** the `ScriptServices` seam inside `scripting/` and its call sites go into **B1013**, which owns `scripting/`, `MsmRuntime.java`, `commands/MsmCommands.java`, `events/EventRunner.java`, `hud/HudValues.java` and the seven Mixins for wave C1; B1013 stays in C1, before B1008 (C4), which builds on the seam. No separate B1013a.
2. **The fog's helpers** sit in `client/fluid/` (`FluidFog`, `FluidFogTable`), so `client/fog/` holds the Mixin alone and is the client config's package; B1001 makes no class there.
3. **The crossbow** uses the bow's fixed pose unless an `aim` animation is given; the charge pose is an in-game check.
4. **The display cost** is a warning in **What it shows**, not a limit or a validator: how many of a block are in view is not in the project's files.
5. **Values to verify at implementation:** the portal curve's maximum (0.8 by the readings), GeckoLib's default hand bone names, the `SlotMaker` form's shape, vanilla's furnace and chest slot places.

### What only a person can check

Not reachable on a headless machine, added to D15's in-game checks and to the close B1017: the portal's own sound and no vanilla whoosh; 200 displays and emitters at the cap on a real GPU on Windows; GeckoLib held items drawn in a game; the crossbow charge pose.

## Status

**Proposed** (2026-12-07, the orchestrator). Amended after the spike B1000 (2026-12-07); the close B1017 accepts it with findings.

**Vetoable defaults** to put to the user: screens as a kind of their own (D2); vanilla menus kept when no screen is set (D2); no buttons or text fields on screens (D1, CL1); up to four inputs and four outputs (D3); a byproduct that does not fit is lost (D3, CL4); the component name `msm:display` and the section name **What it shows** (D4); the display warning at 200 shown items in view, not a limit (D4); fog the same on both versions, by one client Mixin (D5); the fixed aim pose when no `aim` animation exists, crossbows included (D6); variants change size through the `minecraft:scale` attribute (D7); emitters on the client only, with a cap of 250 a tick (D8; the spike halved 500); the portal overlay as an object on `travel.overlay` (D9); copying the runtime's sources into the eject rather than translating scripts (D10); vehicles left out of the eject for now (D1, reserve B1018); client commands not made (D13).
