package dev.mcsupermods.runtime.platform;

import java.util.List;
import java.util.function.Supplier;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.color.block.BlockTintSource;
import net.minecraft.client.model.geom.ModelLayerLocation;
import net.minecraft.client.model.geom.builders.LayerDefinition;
import net.minecraft.world.level.block.Block;
import net.neoforged.bus.api.IEventBus;
import net.neoforged.neoforge.client.event.EntityRenderersEvent;
import net.neoforged.neoforge.client.event.RegisterColorHandlersEvent;
import net.neoforged.neoforge.client.event.RegisterFluidModelsEvent;
import net.neoforged.neoforge.client.event.RegisterHudLayersEvent;
import net.neoforged.neoforge.client.event.RegisterKeyMappingsEvent;
import net.neoforged.neoforge.client.network.event.RegisterClientPayloadHandlersEvent;
import net.neoforged.neoforge.client.registries.DependentDeferredRegister;

/**
 * The client's mod bus for the seams, NeoForge 26.4 (ADR 0159 D3; B1400 S2; B1408): every client listener added in the
 * {@code @Mod} constructor, each running the work the client seams queued (as {@link ModEvents} does for the common
 * ones). 26.4's NeoForge registers entity and block entity renderers, menu screens and particle providers as entries of
 * the client registries, through {@link DependentDeferredRegister}s, after the common registries; HUD layers through
 * {@code RegisterHudLayersEvent}; fluid models through {@code RegisterFluidModelsEvent}.
 */
public final class ClientEvents {
    private ClientEvents() {}

    private static final ModEvents.Queue<RegisterClientPayloadHandlersEvent> PAYLOAD_HANDLERS = new ModEvents.Queue<>();
    private static final ModEvents.Queue<RegisterKeyMappingsEvent> KEY_MAPPINGS = new ModEvents.Queue<>();
    private static final ModEvents.Queue<EntityRenderersEvent.RegisterLayerDefinitions> LAYER_DEFINITIONS = new ModEvents.Queue<>();
    private static final ModEvents.Queue<RegisterColorHandlersEvent.BlockTintSources> BLOCK_TINTS = new ModEvents.Queue<>();
    private static final ModEvents.Queue<RegisterHudLayersEvent> HUD_LAYERS = new ModEvents.Queue<>();
    private static final ModEvents.Queue<RegisterFluidModelsEvent> FLUID_MODELS = new ModEvents.Queue<>();

    private static DependentDeferredRegister.EntityRenderers entityRenderers;
    private static DependentDeferredRegister.BlockEntityRenderers blockEntityRenderers;
    private static DependentDeferredRegister.MenuScreen menuScreens;
    private static DependentDeferredRegister.ParticleProviders particleProviders;
    private static boolean keyMappingsPosted;

    /** Called once by the {@code @Mod} constructor on the client. */
    static void start(IEventBus bus) {
        bus.addListener(RegisterClientPayloadHandlersEvent.class, PAYLOAD_HANDLERS::run);
        bus.addListener(RegisterKeyMappingsEvent.class, event -> {
            keyMappingsPosted = true;
            KEY_MAPPINGS.run(event);
        });
        bus.addListener(EntityRenderersEvent.RegisterLayerDefinitions.class, LAYER_DEFINITIONS::run);
        bus.addListener(RegisterColorHandlersEvent.BlockTintSources.class, BLOCK_TINTS::run);
        bus.addListener(RegisterHudLayersEvent.class, HUD_LAYERS::run);
        bus.addListener(RegisterFluidModelsEvent.class, FLUID_MODELS::run);
        String modId = dev.mcsupermods.runtime.MsmRuntime.MOD_ID;
        entityRenderers = DependentDeferredRegister.createEntityRenderers(modId);
        blockEntityRenderers = DependentDeferredRegister.createBlockEntityRenderers(modId);
        menuScreens = DependentDeferredRegister.createMenuScreens(modId);
        particleProviders = DependentDeferredRegister.createParticleProviders(modId);
        entityRenderers.register(bus);
        blockEntityRenderers.register(bus);
        menuScreens.register(bus);
        particleProviders.register(bus);
    }

    /** The client's payload handlers. */
    public static ModEvents.Queue<RegisterClientPayloadHandlersEvent> payloadHandlers() {
        return PAYLOAD_HANDLERS;
    }

    /** A key mapping, with its category the first time the runtime names it. */
    public static void keyMapping(KeyMapping mapping) {
        if (keyMappingsPosted) {
            throw new IllegalStateException("key mapping " + mapping.getName() + " came after NeoForge's RegisterKeyMappingsEvent");
        }
        KEY_MAPPINGS.add(event -> event.register(mapping));
    }

    /** A model layer's definition. */
    public static void layerDefinition(ModelLayerLocation layer, Supplier<LayerDefinition> definition) {
        LAYER_DEFINITIONS.add(event -> event.registerLayerDefinition(layer, definition));
    }

    /** A block's tint sources (26.4: NeoForge's {@code BlockTintSources} event takes vanilla's list as it is). */
    public static void blockTint(List<BlockTintSource> sources, Block block) {
        BLOCK_TINTS.add(event -> event.register(sources, block));
    }

    /** HUD layers. */
    public static ModEvents.Queue<RegisterHudLayersEvent> hudLayers() {
        return HUD_LAYERS;
    }

    /** Fluid models. */
    public static ModEvents.Queue<RegisterFluidModelsEvent> fluidModels() {
        return FLUID_MODELS;
    }

    /** The client registry of entity renderers. */
    public static DependentDeferredRegister.EntityRenderers entityRenderers() {
        return entityRenderers;
    }

    /** The client registry of block entity renderers. */
    public static DependentDeferredRegister.BlockEntityRenderers blockEntityRenderers() {
        return blockEntityRenderers;
    }

    /** The client registry of menu screens. */
    public static DependentDeferredRegister.MenuScreen menuScreens() {
        return menuScreens;
    }

    /** The client registry of particle providers. */
    public static DependentDeferredRegister.ParticleProviders particleProviders() {
        return particleProviders;
    }
}
