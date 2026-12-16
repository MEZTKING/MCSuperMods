# Compiles of the shared runtime against NeoForge's game (B1400)

Command: `spike-src/scripts/compile-shared.sh` (javac 25, `--release 25`, or 21 for 1.21.11), sources `engine-mod/src/main/java` plus `src/mc/<mc>/java` at `8228c592`. Paths shortened to the part after `dev/mcsupermods/runtime/`.

## Mode B: every file, with Fabric API's jars on the class path, against NeoForge's patched game

Errors here are the places where the shared code needs Fabric's injected interfaces or Fabric API's widened access, which no `net.fabricmc` import shows.

### 26.4 (NeoForge 26.4.0.34-beta, Fabric API 0.169.3+26.4): 18 errors in 473 files

```
hud/HudValues.java:55: error: incompatible types: ServerPlayer cannot be converted to AttachmentTarget
scripting/ScriptApi.java:173: error: incompatible types: Entity cannot be converted to AttachmentTarget
dev/DevSetup.java:94: error: cannot find symbol
    symbol:   method getAttachedOrElse(AttachmentType<Boolean>,boolean)
dev/DevSetup.java:99: error: cannot find symbol
    symbol:   method removeAttached(AttachmentType<Boolean>)
dev/DevSetup.java:112: error: cannot find symbol
    symbol:   method getAttachedOrElse(AttachmentType<Boolean>,boolean)
dev/DevSetup.java:140: error: cannot find symbol
    symbol:   method setAttached(AttachmentType<Boolean>,boolean)
registry/MsmAdditions.java:179: error: cannot find symbol
    symbol:   method pool(LootPool)
registry/container/PlayerStores.java:58: error: cannot find symbol
    symbol:   method getAttachedOrElse(AttachmentType<Map<String,List<ItemStack>>>,Map<Object,Object>)
registry/container/PlayerStores.java:121: error: cannot find symbol
    symbol:   method getAttachedOrElse(AttachmentType<Map<String,List<ItemStack>>>,Map<Object,Object>)
registry/container/PlayerStores.java:127: error: cannot find symbol
    symbol:   method setAttached(AttachmentType<Map<String,List<ItemStack>>>,Map<String,List<ItemStack>>)
registry/portal/PortalIndexAttachment.java:36: error: cannot find symbol
    symbol:   method getAttachedOrElse(AttachmentType<PortalIndex>,PortalIndex)
registry/portal/PortalIndexAttachment.java:42: error: cannot find symbol
    symbol:   method removeAttached(AttachmentType<PortalIndex>)
registry/portal/PortalIndexAttachment.java:44: error: cannot find symbol
    symbol:   method setAttached(AttachmentType<PortalIndex>,PortalIndex)
scripting/VersionedCalls.java:96: error: cannot find symbol
    symbol:   method globalAttachments()
registry/VanillaBlockEntityTypes.java:21: error: cannot find symbol
    symbol:   method addValidBlock(Block)
client/blockentity/BlockEntityRendererRegistration.java:25: error: <T,S>register(WritableRegistry<BlockEntityRendererProvider<?,?>>,BlockEntityType<? extends T>,BlockEntityRendererProvider<T,S>) has private access in BlockEntityRenderers
client/screen/ScreenRegistration.java:24: error: <M,U>register(WritableRegistry<ScreenConstructor<?,?>>,MenuType<? extends M>,ScreenConstructor<M,U>) has private access in MenuScreens
client/EntityRendererRegistration.java:23: error: <T>register(Registry<EntityRendererProvider<?>>,EntityType<? extends T>,EntityRendererProvider<T>) has private access in EntityRenderers
```

### 26.3 (NeoForge 26.3.0.119, Fabric API 0.165.2+26.3): 16 errors in 473 files

```
hud/HudValues.java:55: error: incompatible types: ServerPlayer cannot be converted to AttachmentTarget
scripting/ScriptApi.java:173: error: incompatible types: Entity cannot be converted to AttachmentTarget
dev/DevSetup.java:94: error: cannot find symbol
    symbol:   method getAttachedOrElse(AttachmentType<Boolean>,boolean)
dev/DevSetup.java:99: error: cannot find symbol
    symbol:   method removeAttached(AttachmentType<Boolean>)
dev/DevSetup.java:112: error: cannot find symbol
    symbol:   method getAttachedOrElse(AttachmentType<Boolean>,boolean)
dev/DevSetup.java:140: error: cannot find symbol
    symbol:   method setAttached(AttachmentType<Boolean>,boolean)
registry/MsmAdditions.java:179: error: cannot find symbol
    symbol:   method pool(LootPool)
registry/container/PlayerStores.java:58: error: cannot find symbol
    symbol:   method getAttachedOrElse(AttachmentType<Map<String,List<ItemStack>>>,Map<Object,Object>)
registry/container/PlayerStores.java:121: error: cannot find symbol
    symbol:   method getAttachedOrElse(AttachmentType<Map<String,List<ItemStack>>>,Map<Object,Object>)
registry/container/PlayerStores.java:127: error: cannot find symbol
    symbol:   method setAttached(AttachmentType<Map<String,List<ItemStack>>>,Map<String,List<ItemStack>>)
registry/portal/PortalIndexAttachment.java:36: error: cannot find symbol
    symbol:   method getAttachedOrElse(AttachmentType<PortalIndex>,PortalIndex)
registry/portal/PortalIndexAttachment.java:42: error: cannot find symbol
    symbol:   method removeAttached(AttachmentType<PortalIndex>)
registry/portal/PortalIndexAttachment.java:44: error: cannot find symbol
    symbol:   method setAttached(AttachmentType<PortalIndex>,PortalIndex)
scripting/VersionedCalls.java:96: error: cannot find symbol
    symbol:   method globalAttachments()
registry/VanillaBlockEntityTypes.java:21: error: cannot find symbol
    symbol:   method addValidBlock(Block)
client/screen/ScreenRegistration.java:19: error: <M,U>register(MenuType<? extends M>,ScreenConstructor<M,U>) has private access in MenuScreens
```

## Mode A: the files without a `net.fabricmc` import only, Fabric API absent

Errors that reach a Fabric-touching class ("coupling") show where the shared code calls the seams; the rest are differences of NeoForge's game. `RuntimeKey` is a nested type of a Fabric-touching class (coupling too).

```
26.4: 457 errors; 441 reach a Fabric-touching class; 16 other
  registry: coupling 97, other 1
  events: coupling 35, other 0
  client/controls: coupling 20, other 11
  registry/mob: coupling 27, other 0
  scripting: coupling 27, other 0
  registry/vehicle: coupling 22, other 0
  hud: coupling 21, other 0
  registry/fluid: coupling 17, other 0
  mixin: coupling 16, other 0
  client/vehicle: coupling 15, other 1
  dev: coupling 14, other 0
  registry/types: coupling 14, other 0
  registry/container: coupling 12, other 0
  registry/screen: coupling 11, other 0
  registry/weathering: coupling 11, other 0
  registry/portal: coupling 10, other 0
  goals: coupling 9, other 0
  registry/boat: coupling 9, other 0
  client/blockentity: coupling 7, other 1
  client: coupling 7, other 1
  client/boat: coupling 7, other 0
  client/screen: coupling 6, other 1
  net: coupling 4, other 0
  registry/display: coupling 4, other 0
  client/hud: coupling 4, other 0
  registry/projectile: coupling 3, other 0
  registry/machine: coupling 3, other 0
  client/vanilla: coupling 3, other 0
  client/dev: coupling 3, other 0
  client/particle: coupling 3, other 0
other errors:
    registry | cannot find symbol | addValidBlock(Block)
    client/blockentity | <T,S>register(WritableRegistry<BlockEntityRendererProvider<?,?>>,BlockEntityType<? extends | 
    client/screen | <M,U>register(WritableRegistry<ScreenConstructor<?,?>>,MenuType<? extends M>,ScreenConstru | 
    client | <T>register(Registry<EntityRendererProvider<?>>,EntityType<? extends T>,EntityRendererProv | 
```

```
1.21.11: 467 errors; 454 reach a Fabric-touching class; 13 other
  registry: coupling 88, other 0
  events: coupling 35, other 0
  registry/mob: coupling 31, other 0
  client/controls: coupling 20, other 11
  registry/types: coupling 28, other 0
  scripting: coupling 27, other 0
  registry/vehicle: coupling 22, other 0
  hud: coupling 21, other 0
  registry/fluid: coupling 17, other 0
  mixin: coupling 16, other 0
  registry/container: coupling 16, other 0
  client/vehicle: coupling 15, other 1
  dev: coupling 14, other 0
  registry/screen: coupling 11, other 0
  registry/weathering: coupling 11, other 0
  registry/portal: coupling 10, other 0
  goals: coupling 9, other 0
  registry/boat: coupling 9, other 0
  client/boat: coupling 7, other 0
  client/blockentity: coupling 7, other 0
  client/screen: coupling 6, other 1
  client: coupling 7, other 0
  net: coupling 4, other 0
  registry/display: coupling 4, other 0
  client/hud: coupling 4, other 0
  registry/projectile: coupling 3, other 0
  registry/machine: coupling 3, other 0
  client/vanilla: coupling 3, other 0
  client/dev: coupling 3, other 0
  client/particle: coupling 3, other 0
other errors:
    client/screen | <M,U>register(MenuType<? extends M>,ScreenConstructor<M,U>) has private access in MenuScre | 
```
