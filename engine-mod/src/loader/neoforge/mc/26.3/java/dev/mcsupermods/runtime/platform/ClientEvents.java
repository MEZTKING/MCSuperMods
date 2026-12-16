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
import net.neoforged.neoforge.client.event.RegisterGuiLayersEvent;
import net.neoforged.neoforge.client.event.RegisterKeyMappingsEvent;
import net.neoforged.neoforge.client.event.RegisterMenuScreensEvent;
import net.neoforged.neoforge.client.event.RegisterParticleProvidersEvent;
import net.neoforged.neoforge.client.network.event.RegisterClientPayloadHandlersEvent;

/**
 * The client's mod bus for the seams, NeoForge 26.3 (ADR 0159 D3; B1400 S2; B1408): every client listener added in the
 * {@code @Mod} constructor, each running the work the client seams queued (as {@link ModEvents} does for the common
 * ones). 26.3's NeoForge registers entity and block entity renderers, menu screens, particle providers and GUI layers
 * through events of their own, where 26.4's has client registries and {@code RegisterHudLayersEvent}.
 */
public final class ClientEvents {
    private ClientEvents() {}

    private static final ModEvents.Queue<RegisterClientPayloadHandlersEvent> PAYLOAD_HANDLERS = new ModEvents.Queue<>();
    private static final ModEvents.Queue<RegisterKeyMappingsEvent> KEY_MAPPINGS = new ModEvents.Queue<>();
    private static final ModEvents.Queue<EntityRenderersEvent.RegisterLayerDefinitions> LAYER_DEFINITIONS = new ModEvents.Queue<>();
    private static final ModEvents.Queue<RegisterColorHandlersEvent.BlockTintSources> BLOCK_TINTS = new ModEvents.Queue<>();
    private static final ModEvents.Queue<RegisterGuiLayersEvent> GUI_LAYERS = new ModEvents.Queue<>();
    private static final ModEvents.Queue<RegisterFluidModelsEvent> FLUID_MODELS = new ModEvents.Queue<>();
    private static final ModEvents.Queue<EntityRenderersEvent.RegisterRenderers> RENDERERS = new ModEvents.Queue<>();
    private static final ModEvents.Queue<RegisterMenuScreensEvent> MENU_SCREENS = new ModEvents.Queue<>();
    private static final ModEvents.Queue<RegisterParticleProvidersEvent> PARTICLE_PROVIDERS = new ModEvents.Queue<>();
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
        bus.addListener(RegisterGuiLayersEvent.class, GUI_LAYERS::run);
        bus.addListener(RegisterFluidModelsEvent.class, FLUID_MODELS::run);
        bus.addListener(EntityRenderersEvent.RegisterRenderers.class, RENDERERS::run);
        bus.addListener(RegisterMenuScreensEvent.class, MENU_SCREENS::run);
        bus.addListener(RegisterParticleProvidersEvent.class, PARTICLE_PROVIDERS::run);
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

    /** A block's tint sources. */
    public static void blockTint(List<BlockTintSource> sources, Block block) {
        BLOCK_TINTS.add(event -> event.register(sources, block));
    }

    /** GUI layers (26.4's HUD layers). */
    public static ModEvents.Queue<RegisterGuiLayersEvent> guiLayers() {
        return GUI_LAYERS;
    }

    /** Fluid models. */
    public static ModEvents.Queue<RegisterFluidModelsEvent> fluidModels() {
        return FLUID_MODELS;
    }

    /** Entity and block entity renderers. */
    public static ModEvents.Queue<EntityRenderersEvent.RegisterRenderers> renderers() {
        return RENDERERS;
    }

    /** Menu screens. */
    public static ModEvents.Queue<RegisterMenuScreensEvent> menuScreens() {
        return MENU_SCREENS;
    }

    /** Particle providers. */
    public static ModEvents.Queue<RegisterParticleProvidersEvent> particleProviders() {
        return PARTICLE_PROVIDERS;
    }
}
