import os, re, collections
R = '/tmp/claude-0/s/250447040010/scratchpad/wt-b1400/engine-mod'
# Fabric class -> (seam name, NeoForge counterpart, scope)
M = {
 'ModInitializer': ('Entrypoints', '`@Mod` class constructor (mod bus)', 'L'),
 'ClientModInitializer': ('Entrypoints', '`@Mod(dist = CLIENT)` or `FMLClientSetupEvent`', 'L'),
 'FabricLoader': ('ModFiles', '`ModList`, `FMLPaths.GAMEDIR`, `FMLEnvironment.getDist()`, `JarContents` roots', 'L'),
 'ModContainer': ('ModFiles', '`IModFileInfo.getFile().getContents()` (`visitContent`, `getContentRoots`)', 'L'),
 'ModDependency': ('ModFiles', '`IModInfo.getDependencies()`', 'L'),
 'EnvType': ('ModFiles', '`Dist`', 'L'),
 'ServerLifecycleEvents': ('Lifecycle', '`ServerStartingEvent`, `ServerStartedEvent`, `ServerStoppingEvent`, `ServerStoppedEvent`, `AddServerReloadListenersEvent`, `OnDatapackSyncEvent`', 'L'),
 'ServerTickEvents': ('Lifecycle', '`ServerTickEvent.Pre/Post`, `LevelTickEvent`', 'L'),
 'ClientTickEvents': ('ClientLifecycle', '`ClientTickEvent.Pre/Post`', 'L'),
 'ClientPlayConnectionEvents': ('ClientLifecycle', '`ClientPlayerNetworkEvent.LoggingIn/LoggingOut`', 'L'),
 'ScreenEvents': ('ClientLifecycle', '`ScreenEvent.*`', 'L'),
 'ServerPlayConnectionEvents': ('PlayerEvents', '`PlayerEvent.PlayerLoggedInEvent/PlayerLoggedOutEvent`', 'L'),
 'ServerPlayerEvents': ('PlayerEvents', '`PlayerEvent.Clone`, `PlayerEvent.PlayerRespawnEvent`', 'L'),
 'ServerLivingEntityEvents': ('EntityEvents', '`LivingDeathEvent`, `LivingIncomingDamageEvent`, `LivingDamageEvent`', 'L'),
 'ServerEntityEvents': ('EntityEvents', '`EntityJoinLevelEvent`, `EntityLeaveLevelEvent`', 'L'),
 'ServerEntityLevelChangeEvents': ('EntityEvents', '`PlayerEvent.PlayerChangedDimensionEvent`, `EntityTravelToDimensionEvent`', 'LV'),
 'ServerEntityWorldChangeEvents': ('EntityEvents', '`PlayerEvent.PlayerChangedDimensionEvent`, `EntityTravelToDimensionEvent`', 'LV'),
 'EntitySleepEvents': ('EntityEvents', '`CanPlayerSleepEvent`, `PlayerWakeUpEvent`, `SleepFinishedTimeEvent`', 'L'),
 'ServerMobEffectEvents': ('EntityEvents', '`MobEffectEvent.Added/Remove/Expired`', 'L'),
 'UseBlockCallback': ('Interaction', '`PlayerInteractEvent.RightClickBlock` or `UseItemOnBlockEvent`', 'L'),
 'UseItemCallback': ('Interaction', '`PlayerInteractEvent.RightClickItem`', 'L'),
 'UseEntityCallback': ('Interaction', '`PlayerInteractEvent.EntityInteract`', 'L'),
 'PlayerBlockBreakEvents': ('Interaction', '`BlockEvent.BreakEvent`', 'L'),
 'FakePlayer': ('Interaction', '`FakePlayer`, `FakePlayerFactory`', 'L'),
 'ServerMessageEvents': ('Interaction', '`ServerChatEvent`', 'L'),
 'CommandRegistrationCallback': ('Commands', '`RegisterCommandsEvent`', 'L'),
 'ServerPlayNetworking': ('Networking', '`RegisterPayloadHandlersEvent`, `PacketDistributor`', 'L'),
 'ClientPlayNetworking': ('Networking', '`RegisterClientPayloadHandlersEvent` or the same registrar, `ClientPacketDistributor`', 'L'),
 'PayloadTypeRegistry': ('Networking', '`RegisterPayloadHandlersEvent` (`PayloadRegistrar.playToClient/playToServer`)', 'LV'),
 'PlayerLookup': ('Networking', '`PacketDistributor.sendToPlayersTrackingChunk` or the server player list', 'L'),
 'AttachmentRegistry': ('Attachments', '`AttachmentType.builder` in `NeoForgeRegistries.ATTACHMENT_TYPES`', 'L'),
 'AttachmentType': ('Attachments', '`net.neoforged.neoforge.attachment.AttachmentType`', 'L'),
 'AttachmentTarget': ('Attachments', '`IAttachmentHolder` (`getData`, `setData`, `removeData`, `hasData`)', 'L'),
 'BiomeModifications': ('BiomeChanges', 'a `BiomeModifier` (codec in `NeoForgeRegistries.Keys.BIOME_MODIFIER_SERIALIZERS`) with one data entry', 'L'),
 'BiomeSelectionContext': ('BiomeChanges', '`BiomeModifier.modify(Holder<Biome>, Phase, ModifiableBiomeInfo.BiomeInfo.Builder)`', 'L'),
 'BiomeSelectors': ('BiomeChanges', 'the same selection over `Holder<Biome>` and tags', 'L'),
 'BiomeModificationContext': ('BiomeChanges', '`ModifiableBiomeInfo.BiomeInfo.Builder`', 'LV'),
 'ModificationPhase': ('BiomeChanges', '`BiomeModifier.Phase`', 'L'),
 'LootTableEvents': ('Loot', '`LootTableLoadEvent` or a global loot modifier', 'L'),
 'LootTableSource': ('Loot', '`LootTableLoadEvent` (no source; data pack origin read otherwise)', 'L'),
 'FabricEntityType': ('EntityTypes', '`EntityType.Builder`, `EntityAttributeCreationEvent`, `RegisterSpawnPlacementsEvent`', 'LV'),
 'FabricParticleTypes': ('Particles', '`SimpleParticleType` constructor in the registration pass', 'L'),
 'GameRuleBuilder': ('GameRules', 'vanilla game rule registration in the pass (and `RegisterGameRuleEntryFactoryEvent` for the screen)', 'L'),
 'CreativeModeTabEvents': ('CreativeTabs', '`BuildCreativeModeTabContentsEvent`', 'LV'),
 'FabricCreativeModeTab': ('CreativeTabs', '`CreativeModeTab.builder()`', 'LV'),
 'ItemGroupEvents': ('CreativeTabs', '`BuildCreativeModeTabContentsEvent`', 'LV'),
 'FabricItemGroup': ('CreativeTabs', '`CreativeModeTab.builder()`', 'LV'),
 'Event': ('CreativeTabs', '(the event type itself)', 'LV'),
 'DefaultItemComponentEvents': ('Components', '`ModifyDefaultComponentsEvent`', 'LV'),
 'FlammableBlockRegistry': ('BlockFacts', '`FireBlockExtension` or `FireBlock.setFlammable` access', 'LV'),
 'OxidizableBlocksRegistry': ('BlockFacts', 'data maps `neoforge:oxidizables` and `neoforge:waxables`, or the pass', 'LV'),
 'PointOfInterestHelper': ('Pois', 'vanilla `PoiType` in the pass (`PoiTypes` registration)', 'LV'),
 'PoiHelper': ('Pois', 'vanilla `PoiType` in the pass (`PoiTypes` registration)', 'LV'),
 'FabricBlockEntityTypeBuilder': ('BlockEntityTypes', '`new BlockEntityType<>(factory, blocks)` in the pass', 'LV'),
 'FabricBlockEntityType': ('BlockEntityTypes', '`BlockEntityTypeAddBlocksEvent`', 'LV'),
 'WoodTypeBuilder': ('WoodTypes', 'the public `WoodType` constructor and `WoodType.register`', 'LV'),
 'ExtendedMenuProvider': ('Menus', '`ServerPlayer.openMenu(provider, buf -> ...)`', 'LV'),
 'ExtendedMenuType': ('Menus', '`IMenuTypeExtension.create`', 'LV'),
 'ExtendedScreenHandlerFactory': ('Menus', '`ServerPlayer.openMenu(provider, buf -> ...)`', 'LV'),
 'ExtendedScreenHandlerType': ('Menus', '`IMenuTypeExtension.create`', 'LV'),
 'KeyMappingHelper': ('ClientRegistration', '`RegisterKeyMappingsEvent`', 'LV'),
 'KeyBindingHelper': ('ClientRegistration', '`RegisterKeyMappingsEvent`', 'LV'),
 'ModelLayerRegistry': ('ClientRegistration', '`EntityRenderersEvent.RegisterLayerDefinitions`', 'LV'),
 'EntityModelLayerRegistry': ('ClientRegistration', '`EntityRenderersEvent.RegisterLayerDefinitions`', 'LV'),
 'Screens': ('ClientRegistration', '`Screen` accessors (vanilla getters, or an access transformer)', 'LV'),
 'BlockColorRegistry': ('ClientRegistration', '`RegisterColorHandlersEvent.Block`', 'LV'),
 'ColorProviderRegistry': ('ClientRegistration', '`RegisterColorHandlersEvent.Block`', 'LV'),
 'HudElementRegistry': ('Hud', '26.3 and 1.21.11: `RegisterGuiLayersEvent`; 26.4: `RegisterHudLayersEvent`', 'LV'),
 'VanillaHudElements': ('Hud', '`VanillaGuiLayers` (26.3, 1.21.11) or the 26.4 HUD layer ids', 'LV'),
 'HudElement': ('Hud', 'the layer interface of the version', 'LV'),
 'FluidRenderingRegistry': ('FluidClient', '26.3 and 1.21.11: `IClientFluidTypeExtensions` on a `FluidType`; 26.4: no `FluidType` (verify at implementation)', 'LV'),
 'FluidRenderHandlerRegistry': ('FluidClient', '`IClientFluidTypeExtensions` (1.21.11)', 'LV'),
 'SimpleFluidRenderHandler': ('FluidClient', '`IClientFluidTypeExtensions` (1.21.11)', 'LV'),
 'BlockRenderLayerMap': ('FluidClient', 'the model\'s render type (1.21.11)', 'LV'),
 'ParticleProviderRegistry': ('ClientRegistration', '26.3: `RegisterParticleProvidersEvent`; 26.4: `DependentDeferredRegister.ParticleProviders`', 'LV'),
 'ParticleFactoryRegistry': ('ClientRegistration', '`RegisterParticleProvidersEvent` (1.21.11)', 'LV'),
}
rows = []
for d, scope_dir in [('src/main/java', 'main'), ('src/mc/26.3/java', '26.3'), ('src/mc/26.4/java', '26.4'), ('src/mc/1.21.11/java', '1.21.11')]:
    for root, _, files in os.walk(os.path.join(R, d)):
        for f in sorted(files):
            p = os.path.join(root, f)
            t = open(p, encoding='utf-8').read()
            if 'net.fabricmc' not in t: continue
            names = sorted(set(re.findall(r'import (?:static )?net\.fabricmc\.[\w.]*?\.([A-Z]\w*)', t)))
            rel = re.sub(r'.*/dev/mcsupermods/runtime/', '', p)
            calls = sum(1 for line in t.split('\n') if not line.startswith('import') and any(re.search(r'\b%s\b' % n, line) for n in names))
            seams = sorted({M[n][0] for n in names if n in M})
            nf = '; '.join(dict.fromkeys(M[n][1] for n in names if n in M))
            scope = 'loader and version' if any(M.get(n, ('', '', 'L'))[2] == 'LV' for n in names) or scope_dir != 'main' else 'loader'
            unk = [n for n in names if n not in M]
            rows.append((scope_dir, rel, ', '.join(names), calls, ', '.join(seams), nf + (' UNMAPPED ' + str(unk) if unk else ''), scope))
seamcount = collections.Counter()
for r in rows:
    for s in r[4].split(', '): seamcount[(s, r[6] if r[0] != 'main' else 'loader')] += 1
print('| Where | File | Fabric classes | Lines naming them | Seam | NeoForge counterpart (26.4.0.34-beta and 26.3.0.119 names) | Per |')
print('|---|---|---|---|---|---|---|')
for r in rows: print('| ' + ' | '.join(str(x) for x in r) + ' |')
print()
print('Seams:', sorted({r for r in ','.join(x[4] for x in rows).replace(' ', '').split(',')}))
print('files', len(rows), 'call lines', sum(r[3] for r in rows))
