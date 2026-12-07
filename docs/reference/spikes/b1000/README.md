# B1000 spike: what the client APIs allow, on both targets

Answers CS1 to CS22 of draft [ADR 0142](../../../adr/0142-client-batch.md) for the client batch's plan (`docs/PLAN-client.md`, brief B1000; the plan was deleted at the close B1017 and folded into the ADR), measured on 2026-12-07 on this cloud machine (4 cores, 15 GB shared with other workers, no GPU: Mesa llvmpipe under Xvfb) for the targets 26.3 and 26.4-snapshot-7. Nothing here is built, linted or shipped; no real build names `spike-src/`.

Clean room: vanilla behaviour was learned by observation (server and client GameTests that call vanilla and record what it does) and signatures by `javap` over the Loom-cached merged jars and the Fabric API module jars. No Mojang source was read or copied (`javap -c` was used only to list which methods and type checks a few methods make, trimmed to those lines: `results/evidence/item-use-*.txt`); `results/` holds signatures, numbers and logs, no Mojang file. Screenshots were taken of every visual check but are **not committed** (they show Mojang textures); each is described below by its mean colour or a pixel count measured in the GameTest itself.

## What was run

- **Signatures** (`spike-src/tools/javap-facts.sh`, `spike-src/tools/cp.sh`): the public members of 58 classes on each version (`results/<target>/javap/`) and a per-class diff (`results/diff/`, `summary.txt` says `same` or `differs`). Private members that matter (registration methods, the portal overlay, the fog list) were read with `javap -p`; Fabric's access wideners were read from the module jars (`results/evidence/registration-and-portal-26.x.txt`).
- **A throwaway mod** (`spike-src/java/`, `spike-src/gametest/`, `spike-src/resources/`): a display block with a block entity, one Fabric extended menu type with a screen, a fog environment, one client-only Mixin probe on `FogRenderer.setupFog`, a HUD layer, client-tick emitters, and version overlays for the three seams that differ (`java/mc-26.3/`, `java/mc-26.4/`: `B1000Seams` for the slot, `B1000ClientSeams` for screen, renderer and HUD registration, `B1000Screen` for the background method). `spike-src/sync.sh` copies it into a **scratch copy** of `engine-mod` (it refuses a real `engine-mod`), where it rides the GameTest source set (mod id `msm_runtime_gametest`, so it reuses the runtime's `msm_test` fixtures: project fluids, `rg_archer`, `tb_farm`).
- **Server GameTests** (`B1000ServerGameTest`, dedicated server, `./gradlew runGameTest -Pmc=<v>`): CS1, CS3, CS5, CS6, CS8, CS14, CS17 and CS22's server half, with a recording fake connection for the packets (`B1000Players`).
- **Client GameTests** (`B1000ClientGameTest`, `./gradlew runClientGameTest -Pmc=<v>` under `xvfb-run` with Mesa's software GL): CS2, CS3's widgets, CS9, CS12, CS14's client half, CS16, CS18 to CS20, CS22's client half. Fabric's client GameTests pace the game at 50 ms a tick, so frame cost is read as **frames drawn per 100 ticks** (a counter in the HUD layer), turned into milliseconds a frame; llvmpipe is slow and the machine was shared, so the numbers are a weak machine's, good for ratios, not for absolute budgets.
- **CS21**: `fixtures/sample-script` ejected for 26.3 by the real exporter (a vitest driver kept as `spike-src/eject/b1000-eject-sample-script.test.ts`, copied into `packages/exporters/test/` for the run and removed after), then `engine-mod`'s `scripting/` copied in by hand with Rhino nested by `include`, and compiled with Gradle (`results/26.3/cs21-*`). The class closure of `scripting/` was measured over the compiled runtime (`results/evidence/scripting-closure-26.3.txt`).
- Runs: both versions server and client ("All 8 required tests passed" on the dedicated server each time) (`results/26.3/`, `results/26.4/`), then a second client run on both after two fixes (the Mixin probe's colour override, and 26.4's slot widgets nested in groups): `results/26.3-client2/`, `results/26.4-client2/`. Exit codes in each `exit.txt`.

## Findings that change the plan

1. **Every seam ADR 0142 names is needed and enough; no `PortalOverlay` or `HeldItemLayer` seam is needed.** Slot, screen, renderer registration and the HUD element differ by signature between the versions; the block entity renderer interface, item rendering, the update packet, container data, the item properties, the armed-model layer, the scale attribute, the portal API and the particle engine are the same (fact table).
2. **A project fluid's own fog needs one client Mixin, the same class on both versions.** Fabric API has no fog hook on either version. On 26.3 a `FogEnvironment` of our own can be pushed into vanilla's private list by reflection and works; on 26.4 that list is immutable (`ImmutableCollections$ListN`, insertion throws) and `Fluid.Properties.fogType` picks only vanilla's `FogType` enum values. A Mixin `@Inject` at `RETURN` of `FogRenderer.setupFog` that changes the returned `FogData` works on both (its handler takes only the `CallbackInfoReturnable`, so one class matches 26.3's five-argument and 26.4's six-argument method). D5's "same look on both versions" holds; `fluidFog` is `own` on both.
3. **The portal overlay and entry sound need no Mixin**, by a different route than D9 assumed: a project portal returns `Portal.Transition.NONE` from `getLocalTransition`, so vanilla raises no intensity, draws no purple, plays no `PORTAL_TRIGGER` and makes no wobble; the runtime's HUD layer draws the picture with its own intensity (vanilla's curve, measured: up 1/80 a tick, down 0.05 a tick), plays `sound` itself and, for `wobble: true`, writes the public `LocalPlayer.portalEffectIntensity` while holding vanilla's purple back through `HudElementRegistry.replaceElement(MISC_OVERLAYS, …)` (measured: purple gone, own overlay drawn). Keeping vanilla's CONFUSION transition and skipping only its sound would need a Mixin; the NONE route makes that unnecessary.
4. **Bow release by a mob shoots nothing**: `BowItem.releaseUsing` returns early for anything but a `Player` (bytecode, both versions). `startUsingItem` on any mob works and the client's `using_item`, `use_duration` and `crossbow_pull` properties follow it, so the pulled bow draws by itself; the runtime must keep shooting its own arrow at the end of the charge and call `stopUsingItem` (D6 holds with this sentence added).
5. **GeckoLib's held-item layer is a go on 26.3** (`ItemInHandGeoLayer`, bones named in its constructor); the runtime's own renderer reuses vanilla's `ItemInHandLayer` if its render state extends `ArmedEntityRenderState` and its model implements `ArmedModel` through the hand bone, so no layer of our own is written (simpler than D6's "an item-in-hand layer of its own").
6. **Container data is 16-bit on the wire** (signed short; 70000 arrives as 4464) on both, as ADR 0075 D12 says; more than four values and ids above 255 work, so a later bar per slot is possible.
7. **Scripts cannot be ejected by copying `scripting/` alone** (CS21): its classes reach 18 runtime classes directly (events, HUD, keys, dev mode, vehicles) and 285 of the runtime's 363 classes transitively; the runtime reaches back into it from `MsmRuntime`, `MsmCommands`, `EventRunner`, `HudValues` and seven Mixins. B1013 needs a narrow seam (proposed below) or a much larger copy; this is the one finding that grows a brief.
8. **Emitters: D8's 500 a tick is at the edge.** At 500 a tick from 25 sources the client holds about 12,700 live particles, against vanilla's ceiling of about 16,000 (2,000 a tick saturates at 15,000); vanilla's own particles start being dropped. A cap of 250 a tick is recommended.
9. **Displays cost little but items cost more than models**: 200 displays each drawing an item and a two-bone model cost 5.7 ms a frame on 26.4 and 12.8 ms on 26.3 over none, on software GL; models alone cost nothing measurable. A Studio warning past 200 shown items in view is recommended.

## CS1 Fabric's extended menu type

**Go, same on both.** `net.fabricmc.fabric.api.menu.v1.ExtendedMenuType<T extends AbstractContainerMenu, D>(ExtendedFactory<T, D>, StreamCodec<? super RegistryFriendlyByteBuf, D>)` and `ExtendedMenuProvider<D>.getScreenOpeningData(ServerPlayer)` are identical on both versions (`results/diff/summary.txt`). Registered in `BuiltInRegistries.MENU` at init; the opening data (a record of the screen id and slot count, `StreamCodec.composite`) reached the client (`results/<v>/cs2-screen.jsonl`: `Opening[screen=b1000:screen, slots=6]`). Opening sent `minecraft:custom_payload`, `container_set_content`, `container_set_data` (`cs1cs6.jsonl`). The menu registry is a synced registry (`RegistryAttributeHolder` SYNCED: `menuRegistrySynced: true`; raw id 25 on 26.3, 26 on 26.4), so **a client without the menu type is refused at registry sync when it joins**, before any menu can open: the "client without the type" case cannot reach an open. Evidence: `results/26.3/cs1cs6.jsonl`, `results/26.4/cs1cs6.jsonl`.

## CS2 `AbstractContainerScreen`

**Go with a change (the screen seam).** Same on both: the constructor `(T menu, Inventory, Component title)`, `imageWidth`/`imageHeight`, `leftPos`/`topPos`, `titleLabelX/Y`, `inventoryLabelX/Y`. Differs: the background method (`extractBackground(GuiGraphicsExtractor, int, int, float)` on 26.3, `extractBackground(GuiGraphicsExtractor)` on 26.4), `extractLabels`, `extractTooltip` (26.3 only), `extractSlot` (26.3; slot widgets on 26.4), `hasClickedOutside` and `slotClicked` shapes, and the pipeline argument of `GuiGraphicsExtractor.blit` (`RenderPipelines.GUI_TEXTURED` on 26.3, `GuiPipeline.TEXTURED` on 26.4; `results/diff/net.minecraft.client.gui.GuiGraphicsExtractor.diff`). The spike's screen drew a 176 by 166 panel of its own and a bar cut to the machine's value through one shared drawing class (`B1000Draw.blit(id, x0, y0, x1, y1, u0, u1, v0, v1)`) and a per-version `B1000Screen`:

| | 26.3 | 26.4 |
|---|---|---|
| GUI scale, left, top | 2, 125, 37 | 2, 125, 37 |
| Panel pixels (own teal picture) | 112,700 | 113,724 |
| Bar pixels at a half, then full after the server changed the value | 768, 1,536 | 768, 1,536 |
| Background calls in the check | 15 | 15 |

The bar follows the server's `ContainerData` with no code on the client beyond reading `menu` data (`fractionAfterServerChange: 1.0`). Evidence: `results/<v>/cs2-screen.jsonl`, `results/diff/net.minecraft.client.gui.screens.inventory.AbstractContainerScreen.diff`; screenshots `b1000_screen_half` and `b1000_screen_full` (not committed: the spike's teal panel and orange bar over the world, with the player inventory's items).

## CS3 `Slot`, `Slot.Section` and `SlotWidget`

**Go with a change (the slot seam).** 26.3: `Slot(Container, int index, int x, int y)`. 26.4: `Slot(Container, int, int, int, Slot.Section)` and `getSection()`; the values are `EQUIPMENT, CONTAINER, BEFORE_INPUT, INPUT, SECOND_INPUT, FUEL, BETWEEN_INPUT_OUTPUT, RESULT, INVENTORY, HOTBAR` (`results/26.4/javap/net.minecraft.world.inventory.Slot$Section.txt`). Vanilla's own menus on 26.4, read from live menus (`results/26.4/cs3.jsonl`):

| Menu | Sections |
|---|---|
| Furnace | INPUT 1, FUEL 1, RESULT 1, INVENTORY 27, HOTBAR 9 |
| Chest (3 rows) | CONTAINER 27, INVENTORY 27, HOTBAR 9 |
| Hopper | CONTAINER 5, INVENTORY 27, HOTBAR 9 |
| Brewing stand | RESULT 3, INPUT 1, FUEL 1, INVENTORY 27, HOTBAR 9 |
| Crafting table | RESULT 1, INPUT 9, INVENTORY 27, HOTBAR 9 |

So for `msm:screen` roles: `input` → `INPUT` (every input, as the crafting table's nine), `fuel` → `FUEL`, `output` → `RESULT`, `storage` → `CONTAINER`, the player's 27 → `INVENTORY`, the hotbar → `HOTBAR`. On 26.4 the section decides the **keyboard tab order** (`AbstractContainerScreen.INPUT_TAB_GROUP` … `HOTBAR_TAB_GROUP`, `getTabOrderGroup(Slot.Section)`): the screen builds `SlotWidget`s grouped by section (`SlotGroup`), and the measured positions are the same as 26.3's `slot.x + leftPos`, `slot.y + topPos` for all 42 slots (`results/26.3-client2/cs2-screen.jsonl` against `results/26.4-client2/cs2-screen.jsonl`), so **`SlotWidget` does not change how a screen positions slots**; only the order of widgets follows the sections (CONTAINER, INPUT, SECOND_INPUT, FUEL, RESULT, INVENTORY, HOTBAR in the spike's menu). 26.3 has no sections (`- x42`).

## CS4 `MenuScreens.register`

**Go with a change (the screen seam).** In the jars both registration methods are private: 26.3 `register(MenuType<? extends M>, ScreenConstructor<M, U>)`, 26.4 `register(Registry<ScreenConstructor<?, ?>>, MenuType<? extends M>, ScreenConstructor<M, U>)`, and 26.4 adds `bootstrap(Registry)` with the client registry `BuiltInClientRegistries.MENU_SCREEN`. Both are opened by Fabric's **transitive access wideners** (`fabric-transitive-access-wideners-v1` 8.1.17 on 26.3, 9.0.3 on 26.4; also `fabric-menu-api-v1`'s own), as is `ScreenConstructor` (package-private on 26.3, public on 26.4). The runtime needs no access widener of its own. Registration in the client entrypoint (`onInitializeClient`) worked on both (the screen opened in the client GameTest), so "when" is: at client init, as the runtime's other client registrations. Evidence: `results/evidence/registration-and-portal-26.x.txt`, `spike-src/java/mc-26.3/B1000ClientSeams.java`, `spike-src/java/mc-26.4/B1000ClientSeams.java`.

## CS5 Shift-click and the recipe book

**As expected, same on both.** The furnace's menu is a `RecipeBookMenu`; a menu of our own extending `AbstractContainerMenu` is not, and gets no recipe book (CL5 confirmed). Vanilla's furnace `quickMoveStack`, observed on a live `FurnaceMenu` (slots 0 input, 1 fuel, 2 result, 3 to 29 inventory, 30 to 38 hotbar), identical on both versions (`results/<v>/cs5.jsonl`):

| Moved | From | Lands in |
|---|---|---|
| raw iron (smeltable) | inventory 3 | input 0 |
| coal (fuel) | inventory 3 | fuel 1 |
| oak log (smeltable and fuel) | inventory 3 | input 0 (smelting wins) |
| dirt (neither) | inventory 3 | hotbar 30 |
| dirt (neither) | hotbar 30 | inventory 3 |
| raw iron | hotbar 30 | input 0 |
| iron ingot | result 2 | hotbar 38 (the last hotbar slot first) |
| raw iron | input 0 | inventory 3 |
| coal | fuel 1 | inventory 3 |

So D2's order needs one correction: an item that both smelts and burns goes to the **input** first (D2 says fuel if it burns); an item that fits neither moves between the inventory and the hotbar; a result fills the hotbar from its end. B1003 writes this order from the table, not from vanilla's code.

## CS6 `ContainerData`

**Go, same on both, with the 16-bit limit confirmed.** Eight values were sent (`results/<v>/cs1cs6.jsonl`); `ClientboundContainerSetDataPacket(int containerId, int id, int value)` carries the value as a **signed 16-bit short**: 70000 → 4464, 32767 → 32767, 32768 → -32768, 65535 → -1, 65536 → 0, 123456789 → -13035, -5 → -5; each packet is 5 bytes. Id 300 is fine (no 255 limit). After one value changed, only that value was sent again (`cs6-change.jsonl`: `[0=5]`). The client's screen saw the same truncated values (`cs2-screen.jsonl` `clientData`). CL3 stands; a bar per slot later can use more values, each below 32768.

## CS7 Block entity renderers

**Go with a change (the renderer registration seam only).** The interface is the same on both: `BlockEntityRenderer<T extends BlockEntity, S extends BlockEntityRenderState>` with `S createRenderState()`, `default void extractRenderState(T, S, float partialTick, Vec3 camera, ModelFeatureRenderer.CrumblingOverlay)`, `void submit(S, PoseStack, SubmitNodeCollector, CameraRenderState)`, `shouldRenderOffScreen()`, `getViewDistance()`, `shouldRender(T, Vec3)`; `BlockEntityRendererProvider.Context.itemModelResolver()`, `BlockEntityRenderState.extractBase(BlockEntity, BlockEntityRenderState, CrumblingOverlay)`. The item call, the same on both: in `extractRenderState`, `ItemModelResolver.updateForTopItem(ItemStackRenderState, ItemStack, ItemDisplayContext.FIXED, Level, ItemOwner (null), int seed)`; in `submit`, `ItemStackRenderState.submit(PoseStack, SubmitNodeCollector, int light, int overlay, int outline)`. The model: the runtime's `GeoModelBaker.bake(GeoMeshReader.read(...))` root in a vanilla `Model<Float>` sent by `SubmitNodeCollector.submitModel(...)` (`spike-src/java/shared/B1000DisplayRenderer.java`, the same class compiled for both versions). Registration differs: 26.3 vanilla `BlockEntityRenderers.register(BlockEntityType, Provider)` (private, opened by Fabric's transitive wideners) or Fabric's `BlockEntityRendererRegistry.register` (26.3 only); 26.4 `BlockEntityRenderers.register(Registry<BlockEntityRendererProvider<?, ?>>, BlockEntityType, Provider)` with `BuiltInClientRegistries.BLOCK_ENTITY_RENDERER` (also widened). Evidence: `results/diff/net.minecraft.client.renderer.blockentity.BlockEntityRenderers.diff`, `results/evidence/registration-and-portal-26.x.txt`.

## CS8 The update packet

**Go, same on both, on a dedicated server.** `BlockEntity.getUpdatePacket()` returning `ClientboundBlockEntityDataPacket.create(this)` and `getUpdateTag(HolderLookup.Provider)` with only the shown item: after `setChanged()` and `level.sendBlockUpdated(pos, state, state, 3)` both players tracking the chunk got the packet with `{item:{count:1,id:"minecraft:diamond_sword"}}`, and the block entity's other field ("secret") was never sent (`secretSent: false`). The update tag is also used when the chunk is sent (`updateTagsAtChunkSend: 2`). On the client all 200 displays of CS9 had their item. Evidence: `results/<v>/cs8.jsonl`.

## CS9 The cost of displays

**Go; the cap is a warning, not a limit.** 200 display blocks in view at 854 by 480, render distance as the GameTest's default, llvmpipe; milliseconds a frame from frames drawn over 100 ticks (`results/<v>/cs9-displays.jsonl`):

| Case | 26.3 | 26.4 |
|---|---|---|
| No displays | 14.0 | 15.4 |
| 200 displays drawing nothing | 13.8 | 15.2 |
| 200 items (spinning) | 19.9 | 21.8 |
| 200 two-bone models | 13.9 | 15.3 |
| 200 items and models | 26.8 | 21.1 |
| 50 items and models | 23.8 | 13.9 |
| 100 items and models | 27.4 | 18.7 |
| 400 items and models | 45.6 | 34.6 |

The renderer itself and a small model are free at this scale; each shown item costs about 0.03 ms (26.4) to 0.06 ms (26.3) a frame on software GL. The 26.3 rows at 50 and 100 are noisier than their neighbours (the machine was shared). **For `ClientFacts.displays`: `maxItems` 9 (D4's per-block limit, unchanged) and `warnItemsInView` 200** (the Studio warns when a project's displays could put more than 200 items in view, e.g. a block showing 9 items placed in rows). A real GPU will be much cheaper; **a person should check** a 200-pedestal room on a real Windows machine at the close (frame time with and without).

## CS10 Fog on 26.3

**Go with a change: one client Mixin (see CS22), or reflection.** `GameRenderer` calls `FogRenderer.setupFog(Camera, int, DeltaTracker, float, ClientLevel)`, which walks the private static list `FOG_ENVIRONMENTS` (an `ArrayList` of six on 26.3), asks each `FogEnvironment.isApplicable(FogType, Entity)`, lets the first applicable one `setupFog(FogData, Camera, ClientLevel, float, DeltaTracker)` and supply `getBaseColor(...)` when `providesColor()`, then returns the `FogData` that `updateBuffer(FogData)` uploads. The camera's `FogType` comes from `Camera.getFluidInCamera()`, which for a project fluid is WATER or LAVA by its tag. **Fabric API has no fog event or registry** (no non-Mixin class named for fog in any module, both versions: `results/evidence/registration-and-portal-26.x.txt`). Two routes worked on 26.3:

- A `FogEnvironment` of our own inserted at the front of `FOG_ENVIRONMENTS` by reflection: applicable while the camera is in the chosen project fluid (vanilla handed it `FogType` WATER), it gave magenta (1, 0, 1) ending at 5 blocks: 329,650 magenta pixels, mean (216, 10, 218) (`results/26.3/cs12-fog.jsonl`, last pool).
- The Mixin probe at `RETURN` of `setupFog` changing the returned data to cyan (0, 1, 1) ending at 3 blocks: applied on 18 frames, 337,954 cyan pixels, mean (5, 220, 223); it runs after the environments, so it wins over the inserted one (`results/26.3-client2/cs12-fog.jsonl`, last pool).

Reflection into a private static final field of a renderer class is more fragile than a Mixin with a named target and fails on 26.4 anyway, so the recommendation is the Mixin on both (one code path; CS22).

## CS11 Fog on 26.4

**Go with a change: the same client Mixin.** `setupFog` gains a trailing `boolean`; `Camera.getFluidInCamera()` becomes `getFogType()`; `FogData` gains `shouldCreateBossFog`; `Fluid` takes `Fluid.Properties` with `fogType(FogType)` (`results/diff/`). `FogType` is an enum (`LAVA`, `WATER`, `POWDER_SNOW`, `ATMOSPHERIC`, `NONE` on both: `results/<v>/javap/net.minecraft.world.level.material.FogType.txt`), so a fog type of our own cannot be made, only vanilla's chosen. `FOG_ENVIRONMENTS` is an immutable `ImmutableCollections$ListN` of six: insertion throws `UnsupportedOperationException` (`results/26.4/client-init.jsonl`), and the environment of our own was never asked (`typeHandedToEnvironment: none`, 0 magenta pixels). The Mixin probe at `RETURN` changing the returned data to cyan (0, 1, 1) ending at 3 blocks: applied on 18 frames, 342,340 cyan pixels, mean (5, 221, 223), the same as on 26.3 (`results/26.4-client2/cs12-fog.jsonl`, last pool). `GameRenderer` uploads what `setupFog` returns (`updateBuffer(FogData)`) on both versions, so changing the return value is enough. So `ClientFacts.fluidFog` is `own` on both targets and no `export.not-on-target` line is needed.

## CS12 A project fluid from inside, today

Measured before any change; fog numbers are vanilla's `FogData` after `setupFog`, colours 0 to 1, distances in blocks; the mean is of the 854 by 480 screenshot (not committed: under the fluid looking at a test platform):

| Pool | Version | Camera fog type | Fog colour | Environment start, end | Sky and cloud end | Screenshot mean |
|---|---|---|---|---|---|---|
| Project fluid like water | 26.3 | WATER | 0.032, 0.032, 0.325 | -8, 24 | 24 | 40, 43, 70 |
| Vanilla water | 26.3 | WATER | 0.029, 0.029, 0.301 | -8, 24 | 24 | 40, 41, 68 |
| Project fluid like lava | 26.3 | LAVA | 0.600, 0.098, 0 | 0, 5 | 5 | 157, 44, 2 |
| Vanilla lava | 26.3 | LAVA | 0.600, 0.098, 0 | 0, 5 | 5 | 159, 49, 2 |
| Project fluid like water | 26.4 | WATER | 0.033, 0.033, 0.334 | -8, 24 | 24 | 40, 43, 71 |
| Vanilla water | 26.4 | WATER | 0.029, 0.029, 0.296 | -8, 24 | 24 | 40, 41, 68 |
| Project fluid like lava | 26.4 | LAVA | 0.600, 0.098, 0 | 0, 5 | 5 | 153, 41, 4 |
| Vanilla lava | 26.4 | LAVA | 0.600, 0.098, 0 | 0, 5 | 5 | 159, 49, 2 |

Today a project fluid looks exactly like the vanilla fluid it behaves like, on both versions (the water colour moves a little with the biome and the light). Evidence: `results/<v>/cs12-fog.jsonl`.

## CS13 Item-in-hand drawing for a non-humanoid model

**Go with a change: reuse vanilla's layer.** Same on both: `ItemInHandLayer<S extends ArmedEntityRenderState, M extends EntityModel<S> & ArmedModel<S>>(RenderLayerParent<S, M>)`, `ArmedModel<S>.translateToHand(S, HumanoidArm, PoseStack)`, `ArmedEntityRenderState` (with the right- and left-hand `ItemStackRenderState`s, filled by `ArmedEntityRenderState.extractArmedEntityRenderState(LivingEntity, ArmedEntityRenderState, ItemModelResolver, float)`), `ItemModelResolver`, `ItemStackRenderState` (`results/diff/summary.txt`). A non-humanoid model qualifies if the runtime's render state extends `ArmedEntityRenderState` and its model implements `ArmedModel` by walking to the hand bone's pose in `translateToHand`; vanilla's layer then draws both hands' items with no layer of our own. No `HeldItemLayer` seam is needed (the classes are the same on both). D6's "an item-in-hand layer of its own, written over `ItemStackRenderState`" becomes "vanilla's `ItemInHandLayer` with `ArmedModel` implemented through the hand bone".

## CS14 A mob using a bow

**Go with a change (the runtime shoots).** On a dedicated server, the same on both (`results/<v>/cs14.jsonl`): `LivingEntity.startUsingItem(InteractionHand.MAIN_HAND)` on a zombie and on the project mob `msm_test:rg_archer` holding a bow sets `isUsingItem` true, `getTicksUsingItem` climbs (30 after 30 ticks) and `getUseItemRemainingTicks` falls from 72000 (the bow's use duration). A crossbow charges on a zombie even with no arrows (`CrossbowItem.isCharged` true after 30 ticks; the charge takes 25 ticks). Releasing (`releaseUsing`) a bow held by a mob shot **no arrow**: `BowItem.releaseUsing` checks `instanceof Player` first (bytecode, both versions: `results/evidence/item-use-26.3.txt`, `item-use-26.4.txt`); the runtime keeps its own arrow at the end of the charge and calls `stopUsingItem`. On the client (`cs14-client.jsonl`), for a zombie using a bow 11 ticks: `isUsingItem` true, `using_item` true, `use_duration` 11, `crossbow_pull` 0.44; the properties take any `LivingEntity` (`ItemOwner.asLivingEntity()`, no `Player` cast), so the pulled bow and the charging crossbow draw by themselves.

## CS15 GeckoLib's held-item layer (26.3)

**Go.** GeckoLib 5.5.7 for 26.3 (the runtime's version) has `com.geckolib.renderer.layer.builtin.ItemInHandGeoLayer<T extends LivingEntity & GeoAnimatable, O, R extends GeoRenderState>` with constructors `(GeoRenderer<T, O, R>)` and `(GeoRenderer<T, O, R>, String rightHandBone, String leftHandBone)`; default bone names `RightHandItem` and `LeftHandItem` (verify at implementation); it extends `BlockAndItemGeoLayer`, which draws an `ItemStackRenderState` at a bone by name. It is added to a renderer with `GeoEntityRenderer.withRenderLayer(...)`. `MsmGeoRenderer` renders `T extends Mob & GeoEntity`, which satisfies `LivingEntity & GeoAnimatable`, so the runtime passes the definition's `hands` bones to the second constructor. Not drawn in a game here (no GeckoLib mob was held-item tested in the client GameTest). Evidence: `results/evidence/geckolib-layers-26.3.txt`. 26.4 has no GeckoLib (the runtime's own renderer, CS13).

## CS16 The bow-and-arrow arm pose

**Numbers for D6's fixed pose, the same on both** (`results/<v>/cs16-aim.jsonl`): vanilla's `SkeletonModel` baked from its layer and posed by `setupAnim` on a `SkeletonRenderState` with each arm pose, head yaw and pitch, at age 0; rotations in radians (x, y, z):

| Pose | Head yaw, pitch (degrees) | Right arm | Left arm |
|---|---|---|---|
| Bow and arrow | 0, 0 | -1.5708, -0.1, 0.1 | -1.5708, 0.5, -0.1 |
| Bow and arrow | 30, 0 | -1.5708, 0.4236, 0.1 | -1.5708, 1.0236, -0.1 |
| Bow and arrow | 0, -20 | -1.9199, -0.1, 0.1 | -1.9199, 0.5, -0.1 |
| Bow and arrow | -45, 25 | -1.1345, -0.8854, 0.1 | -1.1345, -0.2854, -0.1 |
| Crossbow hold (not aggressive) | 0, 0 | -1.4708, -0.3, 0.1 | -1.5, 0.6, -0.1 |
| Empty hands, aggressive | any | -1.5708, -0.1, 0.1 | -1.5708, 0.1, -0.1 |

So the fixed pose, by observation: **right arm x = -π/2 + head pitch, y = -0.1 + head yaw; left arm x = -π/2 + head pitch, y = +0.5 + head yaw** (radians; the arms follow the head), and z ±0.1 at age 0 (the idle sway, which moves with age; not swept here). The same for aggressive or not. The crossbow charge pose read NaN for the left arm without the charge-duration field set in the render state (a probe limitation, not a finding); B1006 uses the bow numbers for crossbows unless the `aim` animation is given.

## CS17 `minecraft:scale` as a permanent modifier

**Go, same on both** (`results/<v>/cs17.jsonl`). `AttributeInstance.addPermanentModifier(new AttributeModifier(id, 1.0, ADD_VALUE))` on `Attributes.SCALE`: the attribute reads 2 at once, the hitbox and eye height follow on the next tick (`refreshDimensions`): zombie 0.6 by 1.95, eye 1.74 → 1.2 by 3.9, eye 3.48; pig 0.9 by 0.9 → 1.8 by 1.8. Babies multiply: a baby zombie (age scale 0.5) 0.49 by 0.98 → 0.98 by 1.96; the project mob `tb_farm` as a baby (ADR 0071's `baby_scale` 0.4) 0.24 by 0.36 → 0.48 by 0.72. A rider follows: passenger offset 0.169 → 1.037, ride position y 0.869 → 1.737. Permanent modifiers are in the packed (saved) instance; transient ones are not. D7 holds as written.

## CS18 The portal overlay

**Go with a change: no Mixin, the HUD seam.** The overlay is drawn by the private `Hud.extractPortalOverlay(GuiGraphicsExtractor, float)` inside the private `extractCameraOverlays` (26.3 `(GuiGraphicsExtractor, DeltaTracker)`, 26.4 `(GuiGraphicsExtractor)`), which Fabric exposes as the HUD element `VanillaHudElements.MISC_OVERLAYS` (with the vignette, spyglass and other camera overlays, so replacing it whole would lose those). The strength is the public `LocalPlayer.portalEffectIntensity` (and `oPortalEffectIntensity` for the frame's blend); `PORTAL_OVERLAY_ALPHA_MIN` is 0.2 on both. Measured in a survival player standing in a nether portal (`results/<v>/cs18-cs19-portal.jsonl`): the intensity rises **0.0125 a tick** (1/80) to 0.8 (with a few double steps where the client caught up a tick) and falls **0.05 a tick** after leaving; the same on both. Holding vanilla's purple back for the frame by zeroing the intensity inside a `replaceElement(MISC_OVERLAYS, vanilla -> …)` wrapper and restoring it after, then drawing our own picture in an attached element:

| Screenshot (mean RGB) | 26.3 | 26.4 |
|---|---|---|
| Vanilla, in the portal | 128, 121, 173 | 128, 125, 175 |
| Held back | 138, 143, 173 | 139, 151, 178 |
| Held back, own green overlay | 56, 173, 68 | 56, 173, 68 |
| Forced intensity 0.8: vanilla, held back, own | 119, 94, 176; 141, 152, 182; 58, 175, 71 | 121, 99, 175; 141, 152, 182; 57, 174, 69 |

A portal whose `getLocalTransition` is `Portal.Transition.NONE` (the runtime's test portal `portal_quiet`) raises no intensity at all (0 for the whole stay), so vanilla draws no purple and no wobble: **for `travel.overlay` as an object, the runtime returns NONE and draws everything itself** (picture by the measured curve, wobble by writing the intensity if `wobble` is true while holding the purple back as above). No `PortalOverlay` seam is needed beyond the existing `HudRegistration` seam (whose 26.4 `HudElement` shape differs: `update(DeltaTracker)` plus `extractRenderState(GuiGraphicsExtractor)` against 26.3's `extractRenderState(GuiGraphicsExtractor, DeltaTracker)`). Screenshots `b1000_portal_*` not committed (they show the nether portal).

## CS19 The portal entry sound

**Go with a change: no Mixin, by the NONE transition.** `PORTAL_TRIGGER` is played only by the private `LocalPlayer.handlePortalTransitionEffect(boolean)`, under the CONFUSION transition (by signature and by the transition: with NONE the method does nothing that the intensity shows). Skipping only the sound while keeping CONFUSION would need a Mixin; with NONE the runtime plays `sound` itself through the sound manager when the player enters. **Not reachable here:** the sound engine does not start under the headless client ("Failed to open OpenAL device"), so `PORTAL_TRIGGER` was counted 0 times and no sound was heard in any case; **a person must check** on a real client that a project portal with an object `overlay` plays only its own sound, and that a portal with `overlay: true` still plays vanilla's.

## CS20 Client particles

**Go with a change (the cap).** From `ClientTickEvents.END_CLIENT_TICK`, `ClientLevel.addParticle(ParticleOptions, x, y, z, dx, dy, dz)` at 25 sources around the player (`results/<v>/cs20-particles.jsonl`; live particles from the particle engine's count):

| Per tick | 26.3 ms a frame | 26.3 live | 26.4 ms a frame | 26.4 live |
|---|---|---|---|---|
| 0 | 35.7 | 12 | 34.9 | 19 |
| 100 | 41.9 | 6,628 | 33.3 | 6,658 |
| 500 | 53.0 | 12,708 | 36.2 | 12,746 |
| 2,000 | 57.6 | 15,051 | 37.1 | 15,037 |

Live particles level off near vanilla's ceiling (about 16,000) whatever the rate; at 500 a tick emitters alone hold three quarters of it. **`ClientFacts.emitters.maxPerTick` 250** (D8's 500 halved, vetoable). Hand positions for held-item particles: `Player.getRopeHoldPosition(float partialTick)` (same on both) gives, for a player at the origin (eye 1.62): first person, yaw 0: (-0.39, 1.02, 0.30); yaw 90: (-0.30, 1.02, -0.39); pitch 45: (-0.39, 0.984, -0.212); third person: (-0.214, 0.80, -0.088) whatever the look. So first person follows the camera, third person the body; the runtime takes this for players and the hand bone's pose for mobs. Thrown items: the client's tracked entity position each tick, as any entity (no difference found).

## CS21 Scripts in the eject

**No-go as written ("copy `scripting/` and build"); go with a change (a seam, below).** The plain eject of `fixtures/sample-script` for 26.3 was written by the real exporter (`results/26.3/cs21-eject-files.txt`). `engine-mod`'s `scripting/` (32 top-level classes) was copied in by hand with Rhino 1.9.2 (`engine-mod/gradle.properties`) as `implementation` and `include`, and the sample's 28 scripts placed as resources (as TypeScript sources: the compile stopped before resources mattered). `./gradlew compileJava` (Loom 1.19.3, Fabric API 0.165.2+26.3, JDK 25) resolved Rhino (no `org.mozilla` error) and **failed with javac's cap of 100 errors** in 10 of the 32 files (`ScriptHost` 23, `ScriptBridges` 21, `ScriptVehicle` 12, `ScriptWorld` 11, `ScriptEntity` 10, `ScriptScanner` 8, `ScriptPlayer` 8, `ScriptData` 3, `ScriptDataAttachment` 2, `ScriptApi` 2): missing `MsmRuntime` (19 uses), `MsmVehicle` (16), `ParticleSpecs`, `HudServer`, `Motion`, `KeyBinds`, `EventContext`, `EventRunner`, `TickLimiter`, `EntityDefinition`, `DevMode`, `AnimationTarget`, `VehicleEvents`, and the overrides of runtime interfaces (`results/26.3/cs21-compile.log`). The measured coupling (`results/evidence/scripting-closure-26.3.txt`):

- `scripting/` names 18 runtime classes directly: `MsmRuntime` (logger, mod id), `controls.KeyBinds`, `dev.DevFiles`, `dev.DevMode`, `events.AnimationTarget`, `EventContext`, `EventRunner` (`parseState`), `Motion`, `ParticleSpecs`, `TickLimiter`, `hud.HudServer`, `loader.EntityDefinition`, `loader.VehicleDefinition`, and `registry.vehicle` `MsmVehicle`, `VehicleEvents`, `VehicleFuel`, `VehicleHealth`, `VehicleWeapons`.
- Their closure is 285 of the runtime's 363 classes (most of `loader/`, `registry/`, `goals/`).
- The runtime reaches into `scripting/` from `MsmRuntime` (`MoreEvents.init`, `ScriptBridges.register`, `ScriptDataAttachment.register`), `MsmCommands` (`CommandEvents`), `EventRunner` (`ScriptHost.runAction` for `run_script`), `HudValues`, and seven Mixins (advancement, advancement rewards, block item place, consume, crafted, item pickup, server explosion).

The parity run on an ejected jar (`SampleScriptParityTest`) was **not reached**: the copy does not compile without either the seam or about 285 more classes. Proposed seam for B1013 (in `scripting/`, implemented by the runtime and by the eject's generated code):

```java
public interface ScriptServices {
    String modId();
    org.slf4j.Logger log();
    BlockState parseState(String text);                     // EventRunner.parseState
    void spawnParticles(ServerLevel level, String spec, Vec3 at, int count);   // ParticleSpecs
    void launch(Entity entity, Vec3 motion);                // Motion
    boolean allowTick(String key);                          // TickLimiter
    void devLine(String text);                              // DevMode, DevFiles; no-op in the eject
    void setHud(ServerPlayer player, String id, Object value);   // HudServer; B1014 in the eject
    boolean keyDown(ServerPlayer player, String key);       // KeyBinds; B1014
    Optional<ScriptVehicle> vehicle(Entity entity);         // empty in the eject until B1018
}
```

(names and members to be fixed by B1013 from the call sites; the shape is the measured direct dependencies grouped by service). The game events the seven Mixins feed (`MoreEvents`) go through the same seam's registration; in the eject they are copied with their Mixins, which the eject already ships for other features (B1013 to confirm per Mixin). Rhino nests with `include` as in `engine-mod` (no other route needed).

## CS22 Client Mixins

**Go: a client-only config loads on the client and not on a dedicated server, on both.** `fabric.mod.json` `"mixins": [{"config": "b1000.client.mixins.json", "environment": "client"}]` with one Mixin (`@Mixin(FogRenderer.class)`, `@Inject(method = "setupFog", at = @At("RETURN"))`, handler `(CallbackInfoReturnable<FogData>)`, compatibility level JAVA_25): on the client the config was among the Mixin processor's configs and the handler ran (26.3: 2,754 and 3,310 calls by the end of the fog check in the two runs; 26.4: 3,070 and 2,898; `results/<v>/cs12-fog.jsonl`, `results/<v>-client2/cs12-fog.jsonl`); on the dedicated server the config was absent and the handler never ran (`fogMixinCalls: 0`), while `msm_runtime.mixins.json` was present on both sides (`results/<v>/cs22-server.jsonl`, `client-summary.jsonl`). `Mixins.getConfigs()` is empty after start-up and cannot tell; the configs were read from the active transformer by reflection (`B1000Spike.mixinConfigNames`). A helper class may not sit in the Mixin package (the first 26.4 rerun failed with `IllegalClassLoadError`: "is in a defined mixin package … and cannot be referenced directly"); B1007 keeps the values in `client/fog/`.

## Facts table

Every class and member the batch calls; "same" or "differs, seam" per version. Full signatures in `results/<target>/javap/`, diffs in `results/diff/`.

| Id | Class and members | 26.3 | 26.4 | Same or seam |
|---|---|---|---|---|
| CF1 | `ExtendedMenuType(ExtendedFactory, StreamCodec)`, `ExtendedMenuProvider.getScreenOpeningData(ServerPlayer)` | present | present | same |
| CF2 | `BuiltInRegistries.MENU` (synced registry) | raw id 25 for the spike's type | raw id 26 | same (ids are not stored) |
| CF3 | `Slot` constructor | `(Container, int, int, int)` | `(Container, int, int, int, Slot.Section)` | differs, `SlotFactory` |
| CF4 | `Slot.Section` | absent | 10 values; the role map of CS3 | differs, `SlotFactory` |
| CF5 | `ContainerData`, `DataSlot`, `ClientboundContainerSetDataPacket` (short on the wire) | as 26.4 | as 26.3 | same |
| CF6 | `AbstractContainerMenu.quickMoveStack`, `stillValid`, `AbstractFurnaceMenu`, `RecipeBookMenu` | as 26.4 | as 26.3 | same |
| CF7 | `AbstractContainerScreen` background and labels | `extractBackground(g, int, int, float)`, `extractLabels(g, int, int)` | `extractBackground(g)`, `extractLabels(g)`, slot widgets, tab groups | differs, `ScreenRegistration` (a per-version base screen) |
| CF8 | `GuiGraphicsExtractor.blit` pipeline argument | `RenderPipeline` (`RenderPipelines.GUI_TEXTURED`) | `GuiPipeline` (`GuiPipeline.TEXTURED`) | differs, `ScreenRegistration` (a draw helper) |
| CF9 | `MenuScreens.register` (private, widened by Fabric) | `(MenuType, ScreenConstructor)` | `(Registry, MenuType, ScreenConstructor)` with `BuiltInClientRegistries.MENU_SCREEN` | differs, `ScreenRegistration` |
| CF10 | `BlockEntityRenderer<T, S>`: `createRenderState`, `extractRenderState(T, S, float, Vec3, CrumblingOverlay)`, `submit(S, PoseStack, SubmitNodeCollector, CameraRenderState)` | present | present | same |
| CF11 | `BlockEntityRendererProvider.Context.itemModelResolver()`, `ItemModelResolver.updateForTopItem(...)`, `ItemStackRenderState.submit(...)`, `SubmitNodeCollector.submitModel(...)` | present | present | same |
| CF12 | `BlockEntityRenderers.register` (private, widened) | `(BlockEntityType, Provider)`; Fabric `BlockEntityRendererRegistry` too | `(Registry, BlockEntityType, Provider)` with `BuiltInClientRegistries.BLOCK_ENTITY_RENDERER` | differs, `BlockEntityRendererRegistration` |
| CF13 | `BlockEntity.getUpdatePacket()`, `getUpdateTag(HolderLookup.Provider)`, `ClientboundBlockEntityDataPacket.create(BlockEntity)` | present | present | same |
| CF14 | `FogRenderer.setupFog` | `(Camera, int, DeltaTracker, float, ClientLevel)` | `(…, ClientLevel, boolean)` | differs, but one Mixin handler matches both (CS22); behind `FluidFog` |
| CF15 | `FogData` fields `color`, `environmentalStart/End`, `renderDistanceStart/End`, `skyEnd`, `cloudEnd` | present | present, plus `shouldCreateBossFog` | same for the fields written |
| CF16 | `FogEnvironment` (`isApplicable`, `setupFog`, `providesColor`, `getBaseColor`); the private list `FOG_ENVIRONMENTS` | `ArrayList` (insertable) | immutable list | the class same; the list differs (not used: the Mixin) |
| CF17 | The camera's fog type | `Camera.getFluidInCamera()` | `Camera.getFogType()` | differs, `FluidFog` |
| CF18 | `Fluid.Properties.fogType(FogType)`; `FogType` enum | absent; enum | present; enum | differs (26.4 only; the Mixin does not need it) |
| CF19 | `ItemInHandLayer<S extends ArmedEntityRenderState, M extends EntityModel<S> & ArmedModel<S>>`, `ArmedModel.translateToHand`, `ArmedEntityRenderState` | present | present | same (no seam) |
| CF20 | `HumanoidModel.ArmPose`, `SkeletonModel` pose numbers (CS16) | as 26.4 | as 26.3 | same |
| CF21 | Item properties `IsUsingItem`, `UseDuration`, `CrossbowPull` over `LivingEntity` | present | present | same |
| CF22 | `LivingEntity.startUsingItem(InteractionHand)`, `stopUsingItem()`, `isUsingItem()`, `getTicksUsingItem()`, `getUseItemRemainingTicks()` | present | present | same |
| CF23 | `BowItem.releaseUsing` (players only), `CrossbowItem.isCharged(ItemStack)` | as 26.4 | as 26.3 | same |
| CF24 | `AttributeInstance.addPermanentModifier`, `Attributes.SCALE`, `AttributeModifier(Identifier, double, Operation)` | present | present | same |
| CF25 | `LocalPlayer.portalEffectIntensity`, `oPortalEffectIntensity` (public), `handlePortalTransitionEffect` (private), `Hud.extractPortalOverlay` (private), `PORTAL_OVERLAY_ALPHA_MIN` 0.2 | present | present (`extractCameraOverlays` without `DeltaTracker`) | same for what the runtime uses |
| CF26 | `HudElementRegistry.replaceElement`, `attachElementAfter`, `VanillaHudElements.MISC_OVERLAYS` | present | present | same |
| CF27 | `HudElement` | `extractRenderState(g, DeltaTracker)` | `update(DeltaTracker)`, `extractRenderState(g)` | differs, the existing `HudRegistration` seam |
| CF28 | `Portal.getLocalTransition()`, `Portal.Transition` (`CONFUSION`, `NONE`) | present | present | same |
| CF29 | `ClientLevel.addParticle(...)`, `ParticleEngine`, `ClientTickEvents.END_CLIENT_TICK`, `Player.getRopeHoldPosition(float)` | present | present | same |
| CF30 | A client-only Mixin config (`fabric.mod.json` `environment: client`) | loads on the client only | loads on the client only | same |
| CF31 | GeckoLib `ItemInHandGeoLayer(GeoRenderer, String, String)`, `GeoEntityRenderer.withRenderLayer` | GeckoLib 5.5.7 | no GeckoLib | 26.3 only, inside the existing GeckoLib path |

## Seams

Four, as D11 names them, and no others (no `PortalOverlay`, no `HeldItemLayer`). Signatures proposed for B1001's stubs:

- `SlotFactory` (`registry/container/`, both versions): `static Slot create(Container container, int index, int x, int y, SlotRole role)` with `enum SlotRole { STORAGE, INPUT, FUEL, OUTPUT, PLAYER_INVENTORY, PLAYER_HOTBAR }`; 26.3 ignores the role (the output slot subclass is the caller's), 26.4 maps it to `CONTAINER`, `INPUT`, `FUEL`, `RESULT`, `INVENTORY`, `HOTBAR`. A subclass for the output (`MsmMachineResultSlot`) needs a second form: `static <S extends Slot> S create(SlotMaker<S> maker, Container, int, int, int, SlotRole)` where `SlotMaker` takes the version's constructor arguments (verify the shape at implementation).
- `ScreenRegistration` (`client/screen/`, both versions): `static <M extends AbstractContainerMenu, U extends Screen & MenuAccess<M>> void register(MenuType<? extends M> type, MenuScreens.ScreenConstructor<M, U> constructor)`; plus `abstract class VersionedContainerScreen<M extends AbstractContainerMenu> extends AbstractContainerScreen<M>` per version that overrides the background and labels methods and calls the shared `protected abstract void drawBackground(ScreenDraw draw)` and `drawLabels(ScreenDraw draw)`, with `ScreenDraw.blit(Identifier texture, int x, int y, int u, int v, int width, int height, int textureWidth, int textureHeight)` and `ScreenDraw.text(Component, int x, int y, int colour)` hiding the pipeline argument.
- `BlockEntityRendererRegistration` (`client/blockentity/`, both versions): `static <T extends BlockEntity, S extends BlockEntityRenderState> void register(BlockEntityType<? extends T> type, BlockEntityRendererProvider<T, S> provider)`; 26.3 through vanilla's widened method (or Fabric's), 26.4 with `BuiltInClientRegistries.BLOCK_ENTITY_RENDERER`.
- `FluidFog` (`client/fog/`, both versions): `static Optional<Fluid> cameraFluid(Camera camera)` (26.3 by the block's fluid state at the camera, as the spike did; the fog type through `getFluidInCamera` or `getFogType` only if needed), used by the one shared Mixin handler, which asks a shared `FluidFogTable.fogFor(Fluid)` and writes `FogData.color`, `environmentalStart`, `environmentalEnd`, `skyEnd`, `cloudEnd`.

## Mixins recommended

One, client-only:

- **`client/fog/FogRendererMixin`** in a new `msm_runtime.client.mixins.json` (`environment: client` in `fabric.mod.json`): `@Inject(method = "setupFog", at = @At("RETURN"))` on `net.minecraft.client.renderer.fog.FogRenderer`, handler `(CallbackInfoReturnable<FogData> cir)` (no target arguments, so one class serves both versions), changing only the returned `FogData`'s colour and distances while the camera is in a project fluid with `fog`. **Event it replaces:** none exists (Fabric API has no fog event on either version). **Why nothing else serves:** 26.3's environment list is private and only reachable by reflection; 26.4's is immutable and its fog types are a closed enum. GameTest: a client GameTest under the fluid with an own colour, checked by pixel count, on both versions (as `b1000_fog_fluid_water_mixin`).

Rejected: a Mixin on `LocalPlayer.handlePortalTransitionEffect` (the NONE transition makes it unnecessary, CS19); a Mixin on `Hud.extractPortalOverlay` (the HUD element wrapper holds the purple back, CS18); a Mixin to add a `FogType` (the enum is closed and the return-value route needs none).

## ClientFacts numbers

For B1002, both targets alike unless named:

- `screens`: largest size 256 by 256 (D2), slot size 18, player inventory 9 by 3 plus hotbar 9, default place (8, 84) for the 27 and (8, 142) for the hotbar in a 176 by 166 screen (the spike's own menu used these and they drew correctly; vanilla's furnace and chest layouts: verify at implementation by reading a live vanilla menu's `slot.x`/`slot.y`, as CS3 read its sections), bar sources `progress` and `fuel`, most slots 54, data values 16-bit signed.
- `displays`: `maxItems` 9, `warnItemsInView` 200.
- `fluidFog`: `own` on both.
- `heldItems`: aim pose right (x -π/2 + pitch, y -0.1 + yaw), left (x -π/2 + pitch, y 0.5 + yaw), z ±0.1; item properties `using_item`, `use_duration`, `crossbow_pull`.
- `emitters`: `maxPerTick` 250.
- `portalOverlay`: picture, sound and wobble all replaceable (`picture: true, sound: true, wobble: true`); vanilla's intensity curve +0.0125 a tick, -0.05 a tick, max 0.8 as measured (verify the maximum at implementation: the stay was 60 ticks and the last reading 0.7875 before leaving, 0.8125 right after).

## What this changes in each brief

- **B1001 (format and scaffold):** the stubs are the four seams above with those signatures, and no `PortalOverlay` or `HeldItemLayer`; add `msm_runtime.client.mixins.json` (empty until B1007) and its `fabric.mod.json` entry with `environment: client`. No format change from the spike, except that `heldItems`' fixed pose needs no field.
- **B1002 (plugin API 1.39.0):** the numbers of "ClientFacts numbers"; `fluidFog` is `own` on both targets, so B1009's 26.4 fog info line is not needed.
- **B1003 (screen menu):** the slot role map of CS3; the shift-click order of CS5's table (input before fuel for an item that is both; neither moves between inventory and hotbar; results fill the hotbar from its end); the menu type is registry-synced, so nothing to handle for a client without it.
- **B1004 (screens on the client):** a per-version base screen for the background and labels shapes and a draw helper for the pipeline argument; registration in the client entrypoint; 26.4 widgets follow the sections, positions unchanged.
- **B1005 (displays):** the renderer is shared code (only registration differs); the item call of CS7; the update packet as CS8 (nothing else needed for dedicated servers); the Studio warning at 200 shown items in view.
- **B1006 (held items, aim, variants):** reuse vanilla's `ItemInHandLayer` by making the runtime's render state an `ArmedEntityRenderState` and its model an `ArmedModel` through the hand bone; GeckoLib through `ItemInHandGeoLayer` with the hand bones (go); the runtime shoots its own arrow and calls `stopUsingItem` (vanilla's release does nothing for a mob); the fixed pose numbers of CS16; `scale` as CS17 (unchanged).
- **B1007 (emitters, fog, portal):** the fog by the one client Mixin on both versions (no reflection, no 26.4 info line); the portal overlay without a Mixin through the NONE transition and the HUD seam, with vanilla's intensity curve; the emitter cap 250 a tick; held-item particle positions from `getRopeHoldPosition` for players and the hand bone for mobs.
- **B1008 (Script API 1.9, Rules):** nothing from the spike (`Container.role` reads the same roles as the slot map).
- **B1009 (app scaffold):** no 26.4 fog info line; the display warning reads `warnItemsInView`.
- **B1010 (Screen Studio):** draws slots at `x + left`, `y + top` (the same on both versions); Run it moves items by CS5's table.
- **B1011 (live views):** Aiming uses CS16's numbers; the portal preview uses the measured curve; the fog preview uses the definition's colour and distances (no version difference to show).
- **B1012 (library):** none.
- **B1013 (scripts in the eject):** grows: introduce the `ScriptServices` seam (CS21) in `engine-mod`'s `scripting/` first, so the copied `scripting/` compiles against the eject's own small implementation; the seven Mixins that feed `MoreEvents` are copied with it or replaced by the seam's registration; Rhino by `include` as in `engine-mod`. Its owner files must then include `engine-mod/.../scripting/` (today B1008's) and the call sites in `MsmRuntime`, `MsmCommands`, `EventRunner`, `HudValues`: an ownership change for the orchestrator (amendment 5).
- **B1014 (client features in the eject):** the four seams' 26.3 implementations and the client Mixin config are copied; no Mixin beyond the fog one.
- **B1015 (fixture, parity, CI):** the client GameTests can follow the spike's patterns (frame counting in a HUD layer, pixel counts instead of committed screenshots, the Mixin config check by reflection); sound checks are not reachable headless and stay in-game checks.
- **B1016 (e2e, guide):** the guide says a pulled bow, own fog and own portal overlay work the same on both versions; no 26.4 fog limit.
- **B1017 (close):** fold this README's facts; the in-game checks gain "the portal's own sound and no vanilla whoosh" and "200 pedestals on a real GPU".

## Commands

From the repository root, with JDK 25 on `PATH`, one Gradle build at a time:

```sh
# Signatures (the Loom caches must exist: build engine-mod once per version first)
sh docs/reference/spikes/b1000/spike-src/tools/javap-facts.sh docs/reference/spikes/b1000/spike-src/tools/cp.sh <out>

# A scratch copy of engine-mod (never the real one), the spike synced in, both versions
cp -r engine-mod <scratch>/engine-mod
docs/reference/spikes/b1000/spike-src/sync.sh <scratch>/engine-mod
docs/reference/spikes/b1000/spike-src/run.sh <scratch>/engine-mod 26.3 <results>/26.3 both
docs/reference/spikes/b1000/spike-src/run.sh <scratch>/engine-mod 26.4 <results>/26.4 both
# The client half alone: ... <results>/<v>-client2 client (headless: Mesa EGL, xvfb-run inside run.sh)

# CS21: the plain eject (copy the driver into packages/exporters/test/ for the run, remove after)
B1000_EJECT_OUT=<scratch>/eject pnpm --filter @msm/exporters exec vitest run test/b1000-eject-sample-script.test.ts
```

## Amendments for the orchestrator

1. **D5 and CL10:** the fog is a client Mixin (`FogRenderer.setupFog` at RETURN, one class for both versions) behind `FluidFog`; same look on both targets; no `export.not-on-target` line. Name it in D11's Mixin list with its justification (no Fabric event; 26.3 list private, 26.4 list immutable and `FogType` closed).
2. **D9:** an object `overlay` makes the runtime's portal return `Portal.Transition.NONE` and draw the picture, the wobble (writing `portalEffectIntensity`, purple held back by the `MISC_OVERLAYS` wrapper) and the sound itself, with vanilla's measured curve; no Mixin. Add an in-game check for the sound (not reachable headless).
3. **D6:** the runtime's renderer reuses vanilla's `ItemInHandLayer` (render state extends `ArmedEntityRenderState`, model implements `ArmedModel` through the hand bone); GeckoLib held items are a go (CL9 closes for 26.3); the runtime fires its own arrow at the end of the charge (vanilla's `releaseUsing` ignores mobs); the fixed pose of CS16.
4. **D2:** shift-click order corrected as CS5 (input before fuel for an item that is both); slot roles map to 26.4 sections as CS3.
5. **D10 and the plan's file table:** B1013 needs a `ScriptServices` seam inside `engine-mod`'s `scripting/` and its call sites, which today belong to B1008 in wave C4; either B1013 owns those files first (C1, before B1008) or the seam is a small B1013a before both. The eject's parity run was not reached in the spike for this reason.
6. **D8:** the per-client emitter cap 250 a tick (vetoable) instead of 500.
7. **D4:** `ClientFacts.displays` gets `warnItemsInView` 200 (a Studio warning) beside `maxItems` 9.
8. **D11:** the seams are exactly `SlotFactory`, `ScreenRegistration`, `BlockEntityRendererRegistration`, `FluidFog` (signatures above); `PortalOverlay` and `HeldItemLayer` are not needed. Registration methods are reached through Fabric's transitive access wideners on both versions; the runtime adds no access widener.
9. **Not reachable here, for a person:** the portal sounds (no audio device headless); display and emitter costs on a real GPU on Windows; GeckoLib held items drawn in a game.
