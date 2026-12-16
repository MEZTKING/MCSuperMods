package dev.mcsupermods.runtime.platform;

import java.util.function.Supplier;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.color.block.BlockColor;
import net.minecraft.client.model.geom.ModelLayerLocation;
import net.minecraft.client.model.geom.builders.LayerDefinition;
import net.minecraft.world.level.block.Block;
import net.neoforged.bus.api.IEventBus;
import net.neoforged.neoforge.client.event.EntityRenderersEvent;
import net.neoforged.neoforge.client.event.RegisterColorHandlersEvent;
import net.neoforged.neoforge.client.extensions.common.RegisterClientExtensionsEvent;
import net.neoforged.neoforge.client.event.RegisterGuiLayersEvent;
import net.neoforged.neoforge.client.event.RegisterKeyMappingsEvent;
import net.neoforged.neoforge.client.event.RegisterMenuScreensEvent;
import net.neoforged.neoforge.client.event.RegisterParticleProvidersEvent;
import net.neoforged.neoforge.client.network.event.RegisterClientPayloadHandlersEvent;

/**
 * The client's mod bus for the seams, NeoForge 1.21.11 (ADR 0159 D3; B1400 S2; B1408): every client listener added in the
 * {@code @Mod} constructor, each running the work the client seams queued (as {@link ModEvents} does for the common
 * ones). 1.21.11's NeoForge, as 26.3's, registers entity and block entity renderers, menu screens, particle providers and
 * GUI layers through events of their own; block colours are {@code BlockColor}s and fluid looks client extensions of a
 * fluid type (B1417).
 */
public final class ClientEvents {
    private ClientEvents() {}

    private static final ModEvents.Queue<RegisterClientPayloadHandlersEvent> PAYLOAD_HANDLERS = new ModEvents.Queue<>();
    private static final ModEvents.Queue<RegisterKeyMappingsEvent> KEY_MAPPINGS = new ModEvents.Queue<>();
    private static final ModEvents.Queue<EntityRenderersEvent.RegisterLayerDefinitions> LAYER_DEFINITIONS = new ModEvents.Queue<>();
    private static final ModEvents.Queue<RegisterColorHandlersEvent.Block> BLOCK_TINTS = new ModEvents.Queue<>();
    private static final ModEvents.Queue<RegisterGuiLayersEvent> GUI_LAYERS = new ModEvents.Queue<>();
    private static final ModEvents.Queue<RegisterClientExtensionsEvent> CLIENT_EXTENSIONS = new ModEvents.Queue<>();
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
        bus.addListener(RegisterColorHandlersEvent.Block.class, BLOCK_TINTS::run);
        bus.addListener(RegisterGuiLayersEvent.class, GUI_LAYERS::run);
        bus.addListener(RegisterClientExtensionsEvent.class, CLIENT_EXTENSIONS::run);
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

    /** A block's colour (1.21.11's {@code BlockColor}; 26.x's tint sources). */
    public static void blockColour(BlockColor colour, Block block) {
        BLOCK_TINTS.add(event -> event.register(colour, block));
    }

    /** GUI layers (26.4's HUD layers). */
    public static ModEvents.Queue<RegisterGuiLayersEvent> guiLayers() {
        return GUI_LAYERS;
    }

    /** Client extensions (1.21.11's fluid looks; 26.x has fluid models). */
    public static ModEvents.Queue<RegisterClientExtensionsEvent> clientExtensions() {
        return CLIENT_EXTENSIONS;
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
