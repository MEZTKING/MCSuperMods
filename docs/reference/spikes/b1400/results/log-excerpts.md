# Log excerpts (B1400)

The scratch mod's own lines and the GameTest summaries; paths shortened.

## GameTest server, 26.4 (dev, MDG runGameTestServer)

```
[11:41:35] [main/INFO] [msmspike/]: [B1400] mixin plugin loaded for dev.msmspike.mixin
[11:41:35] [main/INFO] [msmspike/]: [B1400] mixin applied dev.msmspike.mixin.EntityFluidMixin -> net.minecraft.world.entity.Entity
[11:41:36] [main/INFO] [msmspike/]: [B1400] mixin applied dev.msmspike.mixin.ItemPickupMixin -> net.minecraft.world.entity.item.ItemEntity
[11:41:36] [main/INFO] [msmspike/]: [B1400] mixin applied dev.msmspike.mixin.CraftedMixin -> net.minecraft.world.item.ItemStack
[11:41:37] [main/INFO] [msmspike/]: [B1400] mixin applied dev.msmspike.mixin.BlockItemPlaceMixin -> net.minecraft.world.item.BlockItem
[11:41:38] [main/INFO] [msmspike/]: [B1400] mixin applied dev.msmspike.mixin.ConsumeMixin -> net.minecraft.world.item.component.Consumable
[11:41:40] [modloading-worker-0/INFO] [msmspike/]: [B1400] mod file minecraft-patched-26.4.0.34-beta.jar roots [<scratch>/nf264/build/moddev/artifacts/minecraft-patched-26.4.0.34-beta.jar]
[11:41:40] [modloading-worker-0/INFO] [msmspike/]: [B1400] mod file msm_spike_content.jar roots [<scratch>/nf264/run-gt/mods/msm_spike_content.jar]
[11:41:40] [modloading-worker-0/INFO] [msmspike/]: [B1400] mod file main roots [<scratch>/nf264/build/classes/java/main, <scratch>/nf264/build/resources/main]
[11:41:40] [modloading-worker-0/INFO] [msmspike/]: [B1400] mod file neoforge-26.4.0.34-beta-universal.jar roots [/root/.gradle/caches/modules-2/files-2.1/net.neoforged/neoforge/26.4.0.34-beta/8ed1ffe763ecec3006a42acd989bbf97b7984d18/neoforge-26.4.0.34-beta-uni
[11:41:40] [modloading-worker-0/INFO] [msmspike/]: [B1400] path scan: 2 json file(s) under msm/ through content roots
[11:41:40] [modloading-worker-0/INFO] [msmspike/]: [B1400] scan: 2 msm/ file(s) in 94 ms: [msm_spike_content.jar!msm/msm_spike/block/glow_ore.json, msm_spike_content.jar!msm/msm_spike/item/shard.json]
[11:41:40] [modloading-worker-0/INFO] [msmspike/]: [B1400] constructor: Registry.register refused: java.lang.IllegalStateException: Registry is already frozen
[11:41:40] [modloading-worker-0/INFO] [msmspike/]: [B1400] rhino: Context.enter gave org.mozilla.javascript.Context
[11:41:40] [modloading-sync-worker/INFO] [msmspike/]: [B1400] mixin applied dev.msmspike.mixin.AdvancementRewardsMixin -> net.minecraft.advancements.AdvancementRewards
[11:41:40] [modloading-sync-worker/INFO] [msmspike/]: [B1400] one pass at the first RegisterEvent (ResourceKey[minecraft:root / minecraft:attribute]) wrote 9 entries in 1 ms: [block msm_spike:glow_ore, item msm_spike:glow_ore, item msm_spike:shard, test_functi
[11:41:40] [modloading-worker-2/INFO] [msmspike/]: [B1400] common setup: block true item true shard true; frozen-time check done
[11:41:41] [Worker-Main-3/INFO] [msmspike/]: [B1400] RegisterGameTestsEvent: 6 test(s) registered
[11:41:43] [Server thread/INFO] [msmspike/]: [B1400] mixin applied dev.msmspike.mixin.AdvancementMixin -> net.minecraft.server.PlayerAdvancements
[11:41:44] [Server thread/INFO] [msmspike/]: [B1400] server started; wrote <scratch>/nf264/run-gt/msm-dev/registered.json; first RegisterEvent was ResourceKey[minecraft:root / minecraft:attribute]
[11:41:46] [Server thread/INFO] [minecraft/GameTestServer]: ========= 7 GAME TESTS COMPLETE IN 2.415 s ======================
[11:41:46] [Server thread/INFO] [minecraft/GameTestServer]: All 7 required tests passed :)
```

## GameTest server, 26.3 (dev)

```
[11:54:54] [main/INFO] [msmspike/]: [B1400] mixin plugin loaded for dev.msmspike.mixin
[11:54:54] [main/INFO] [msmspike/]: [B1400] mixin applied dev.msmspike.mixin.EntityFluidMixin -> net.minecraft.world.entity.Entity
[11:54:54] [main/INFO] [msmspike/]: [B1400] mixin applied dev.msmspike.mixin.ItemPickupMixin -> net.minecraft.world.entity.item.ItemEntity
[11:54:55] [main/INFO] [msmspike/]: [B1400] mixin applied dev.msmspike.mixin.CraftedMixin -> net.minecraft.world.item.ItemStack
[11:54:56] [main/INFO] [msmspike/]: [B1400] mixin applied dev.msmspike.mixin.BlockItemPlaceMixin -> net.minecraft.world.item.BlockItem
[11:54:56] [main/INFO] [msmspike/]: [B1400] mixin applied dev.msmspike.mixin.ConsumeMixin -> net.minecraft.world.item.component.Consumable
[11:54:58] [modloading-worker-1/INFO] [msmspike/]: [B1400] mod file minecraft-patched-26.3.0.119.jar roots [<scratch>/nf263/build/moddev/artifacts/minecraft-patched-26.3.0.119.jar]
[11:54:58] [modloading-worker-1/INFO] [msmspike/]: [B1400] mod file msm_spike_content.jar roots [<scratch>/nf263/run-gt/mods/msm_spike_content.jar]
[11:54:58] [modloading-worker-1/INFO] [msmspike/]: [B1400] mod file main roots [<scratch>/nf263/build/classes/java/main, <scratch>/nf263/build/resources/main]
[11:54:58] [modloading-worker-1/INFO] [msmspike/]: [B1400] mod file neoforge-26.3.0.119-universal.jar roots [/root/.gradle/caches/modules-2/files-2.1/net.neoforged/neoforge/26.3.0.119/cf486f9b1110cd26e841a9c94743212017c74fb4/neoforge-26.3.0.119-universal.jar]
[11:54:58] [modloading-worker-1/INFO] [msmspike/]: [B1400] path scan: 2 json file(s) under msm/ through content roots
[11:54:58] [modloading-worker-1/INFO] [msmspike/]: [B1400] scan: 2 msm/ file(s) in 107 ms: [msm_spike_content.jar!msm/msm_spike/block/glow_ore.json, msm_spike_content.jar!msm/msm_spike/item/shard.json]
[11:54:58] [modloading-worker-1/INFO] [msmspike/]: [B1400] constructor: Registry.register refused: java.lang.IllegalStateException: Registry is already frozen
[11:54:58] [modloading-worker-1/INFO] [msmspike/]: [B1400] rhino: Context.enter gave org.mozilla.javascript.Context
[11:54:58] [modloading-sync-worker/INFO] [msmspike/]: [B1400] mixin applied dev.msmspike.mixin.AdvancementRewardsMixin -> net.minecraft.advancements.AdvancementRewards
[11:54:58] [modloading-sync-worker/INFO] [msmspike/]: [B1400] one pass at the first RegisterEvent (ResourceKey[minecraft:root / minecraft:attribute]) wrote 9 entries in 2 ms: [block msm_spike:glow_ore, item msm_spike:glow_ore, item msm_spike:shard, test_functi
[11:54:59] [modloading-worker-2/INFO] [msmspike/]: [B1400] common setup: block true item true shard true; frozen-time check done
[11:54:59] [Worker-Main-2/INFO] [msmspike/]: [B1400] RegisterGameTestsEvent: 6 test(s) registered
[11:55:00] [Server thread/INFO] [msmspike/]: [B1400] mixin applied dev.msmspike.mixin.AdvancementMixin -> net.minecraft.server.PlayerAdvancements
[11:55:01] [Server thread/INFO] [msmspike/]: [B1400] server started; wrote <scratch>/nf263/run-gt/msm-dev/registered.json; first RegisterEvent was ResourceKey[minecraft:root / minecraft:attribute]
[11:55:03] [Server thread/INFO] [minecraft/GameTestServer]: ========= 7 GAME TESTS COMPLETE IN 1.745 s ======================
[11:55:03] [Server thread/INFO] [minecraft/GameTestServer]: All 7 required tests passed :)
```

## GameTest server, 26.4, before the SNBT structure was converted

```
[11:40:29] [main/INFO] [msmspike/]: [B1400] mixin plugin loaded for dev.msmspike.mixin
[11:40:30] [main/INFO] [msmspike/]: [B1400] mixin applied dev.msmspike.mixin.EntityFluidMixin -> net.minecraft.world.entity.Entity
[11:40:30] [main/INFO] [msmspike/]: [B1400] mixin applied dev.msmspike.mixin.ItemPickupMixin -> net.minecraft.world.entity.item.ItemEntity
[11:40:30] [main/INFO] [msmspike/]: [B1400] mixin applied dev.msmspike.mixin.CraftedMixin -> net.minecraft.world.item.ItemStack
[11:40:32] [main/INFO] [msmspike/]: [B1400] mixin applied dev.msmspike.mixin.BlockItemPlaceMixin -> net.minecraft.world.item.BlockItem
[11:40:32] [main/INFO] [msmspike/]: [B1400] mixin applied dev.msmspike.mixin.ConsumeMixin -> net.minecraft.world.item.component.Consumable
[11:40:34] [modloading-worker-1/INFO] [msmspike/]: [B1400] mod file minecraft-patched-26.4.0.34-beta.jar roots [<scratch>/nf264/build/moddev/artifacts/minecraft-patched-26.4.0.34-beta.jar]
[11:40:34] [modloading-worker-1/INFO] [msmspike/]: [B1400] mod file msm_spike_content.jar roots [<scratch>/nf264/run-gt/mods/msm_spike_content.jar]
[11:40:34] [modloading-worker-1/INFO] [msmspike/]: [B1400] mod file main roots [<scratch>/nf264/build/classes/java/main, <scratch>/nf264/build/resources/main]
[11:40:34] [modloading-worker-1/INFO] [msmspike/]: [B1400] mod file neoforge-26.4.0.34-beta-universal.jar roots [/root/.gradle/caches/modules-2/files-2.1/net.neoforged/neoforge/26.4.0.34-beta/8ed1ffe763ecec3006a42acd989bbf97b7984d18/neoforge-26.4.0.34-beta-uni
[11:40:35] [modloading-worker-1/INFO] [msmspike/]: [B1400] path scan: 2 json file(s) under msm/ through content roots
[11:40:35] [modloading-worker-1/INFO] [msmspike/]: [B1400] scan: 2 msm/ file(s) in 97 ms: [msm_spike_content.jar!msm/msm_spike/block/glow_ore.json, msm_spike_content.jar!msm/msm_spike/item/shard.json]
[11:40:35] [modloading-worker-1/INFO] [msmspike/]: [B1400] constructor: Registry.register refused: java.lang.IllegalStateException: Registry is already frozen
[11:40:35] [modloading-worker-1/INFO] [msmspike/]: [B1400] rhino: Context.enter gave org.mozilla.javascript.Context
[11:40:35] [modloading-sync-worker/INFO] [msmspike/]: [B1400] mixin applied dev.msmspike.mixin.AdvancementRewardsMixin -> net.minecraft.advancements.AdvancementRewards
[11:40:35] [modloading-sync-worker/INFO] [msmspike/]: [B1400] one pass at the first RegisterEvent (ResourceKey[minecraft:root / minecraft:attribute]) wrote 9 entries in 3 ms: [block msm_spike:glow_ore, item msm_spike:glow_ore, item msm_spike:shard, test_functi
[11:40:35] [modloading-worker-2/INFO] [msmspike/]: [B1400] common setup: block true item true shard true; frozen-time check done
[11:40:36] [Worker-Main-2/INFO] [msmspike/]: [B1400] RegisterGameTestsEvent: 6 test(s) registered
[11:40:37] [Server thread/INFO] [msmspike/]: [B1400] mixin applied dev.msmspike.mixin.AdvancementMixin -> net.minecraft.server.PlayerAdvancements
[11:40:38] [Server thread/INFO] [msmspike/]: [B1400] server started; wrote <scratch>/nf264/run-gt/msm-dev/registered.json; first RegisterEvent was ResourceKey[minecraft:root / minecraft:attribute]
[11:40:39] [Server thread/ERROR] [minecraft/LogTestReporter]: msmspike:snbt_structure_loads failed at 14124531, 4, -10418759! Failed to place test structure for msmspike:snbt_structure_loads on tick 0
[11:40:39] [Server thread/INFO] [minecraft/GameTestServer]: ========= 7 GAME TESTS COMPLETE IN 1.094 s ======================
[11:40:39] [Server thread/ERROR] [minecraft/GameTestServer]: 1 required tests failed :(
```

## Production server, 26.4, the content jar with the runtime nested (and Rhino nested in the runtime)

```
(first start, mods/msm_spike_content.jar; copied from the run's console)
[11:42:33] [main/INFO] [msmspike/]: [B1400] mixin plugin loaded for dev.msmspike.mixin
[11:42:33] [main/INFO] [msmspike/]: [B1400] mixin applied dev.msmspike.mixin.EntityFluidMixin -> net.minecraft.world.entity.Entity
[11:42:38] [modloading-worker-1/INFO] [msmspike/]: [B1400] mod file msm_spike_content.jar roots [<srv264>/mods/msm_spike_content.jar]
[11:42:38] [modloading-worker-1/INFO] [msmspike/]: [B1400] mod file msmspike-0.0.1.jar roots [<srv264>/.cache/jij/690872aa.../msmspike-0.0.1.jar]
[11:42:38] [modloading-worker-1/INFO] [msmspike/]: [B1400] path scan: 2 json file(s) under msm/ through content roots
[11:42:38] [modloading-worker-1/INFO] [msmspike/]: [B1400] scan: 2 msm/ file(s) in 51 ms: [msm_spike_content.jar!msm/msm_spike/block/glow_ore.json, msm_spike_content.jar!msm/msm_spike/item/shard.json]
[11:42:38] [modloading-worker-1/INFO] [msmspike/]: [B1400] constructor: Registry.register refused: java.lang.IllegalStateException: Registry is already frozen
[11:42:38] [modloading-worker-1/INFO] [msmspike/]: [B1400] rhino: Context.enter gave org.mozilla.javascript.Context
[11:42:38] [modloading-sync-worker/INFO] [msmspike/]: [B1400] one pass at the first RegisterEvent (ResourceKey[minecraft:root / minecraft:attribute]) wrote 9 entries in 2 ms
[11:42:41] [Server thread/INFO] [msmspike/]: [B1400] mixin applied dev.msmspike.mixin.AdvancementMixin -> net.minecraft.server.PlayerAdvancements
[11:42:42] [Server thread/INFO] [minecraft/DedicatedServer]: Done (0.624s)! For help, type "help"
[11:42:42] [Server thread/INFO] [msmspike/]: [B1400] server started; wrote <srv264>/msm-dev/registered.json
```

## Production server, 26.4, a wrong Minecraft range

```
[12:04:13] [main/ERROR] [ne.ne.fm.lo.ModSorter/LOADING]: Missing or unsupported mandatory dependencies:
	Mod ID: 'minecraft', Requested by: 'msm_spike', Expected range: '[26.3,26.4)', Actual version: '26.4'
[12:04:13] [main/ERROR] [ne.ne.fm.lo.FMLLoader/]: Mod msm_spike requires minecraft 26.3 or above, and below 26.4
[12:04:13] [main/ERROR] [ne.ne.fm.st.Entrypoint/]: Failed to start FML: net.neoforged.fml.ModLoadingException: Loading errors encountered:
	- Mod msm_spike requires minecraft 26.3 or above, and below 26.4
net.neoforged.fml.startup.FatalStartupException: Failed to start FML: net.neoforged.fml.ModLoadingException: Loading errors encountered:
	- Mod msm_spike requires minecraft 26.3 or above, and below 26.4
	- Mod msm_spike requires minecraft 26.3 or above, and below 26.4
```

## Client, 26.4 (runClient under xvfb, Mesa)

```
[11:43:50] [Render thread/INFO] [minecraft/Minecraft]: Using graphics backend OpenGL, using drivers: 4.5 (Core Profile) Mesa 25.2.8-0ubuntu0.24.04.5
[11:43:51] [Render thread/INFO] [msmspike/]: [B1400] mixin applied dev.msmspike.mixin.FogRendererMixin -> net.minecraft.client.renderer.fog.FogRenderer
[11:43:52] [Render thread/INFO] [minecraft/ReloadableResourceManager]: Reloading ResourceManager: vanilla, vanilla, mod_resources, mod/msm_spike, mod/msmspike, mod/neoforge
[11:43:56] [Render thread/INFO] [minecraft/TextureAtlas]: Created: 1024x1024x0 minecraft:textures/atlas/gui.png-atlas
```
