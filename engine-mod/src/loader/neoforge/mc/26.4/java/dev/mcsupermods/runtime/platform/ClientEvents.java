package dev.mcsupermods.runtime.platform;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;
import java.util.function.Supplier;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.color.block.BlockTintSource;
import net.minecraft.client.model.geom.ModelLayerLocation;
import net.minecraft.client.gui.screens.MenuScreens;
import net.minecraft.client.model.geom.builders.LayerDefinition;
import net.minecraft.client.particle.ParticleProvider;
import net.minecraft.client.renderer.blockentity.BlockEntityRendererProvider;
import net.minecraft.client.renderer.entity.EntityRendererProvider;
import net.minecraft.core.Holder;
import net.minecraft.core.Registry;
import net.minecraft.core.particles.ParticleType;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.inventory.MenuType;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.entity.BlockEntityType;
import net.neoforged.bus.api.IEventBus;
import net.neoforged.neoforge.client.event.EntityRenderersEvent;
import net.neoforged.neoforge.client.event.RegisterColorHandlersEvent;
import net.neoforged.neoforge.client.event.RegisterFluidModelsEvent;
import net.neoforged.neoforge.client.event.RegisterHudLayersEvent;
import net.neoforged.neoforge.client.event.RegisterKeyMappingsEvent;
import net.neoforged.neoforge.client.network.event.RegisterClientPayloadHandlersEvent;
import net.neoforged.neoforge.client.registries.DependentDeferredRegister;
import net.neoforged.neoforge.registries.RegisterEvent;

/**
 * The client's mod bus for the seams, NeoForge 26.4 (ADR 0159 D3; B1400 S2; B1408): every client listener added in the
 * {@code @Mod} constructor, each running the work the client seams queued (as {@link ModEvents} does for the common
 * ones). 26.4's NeoForge registers entity and block entity renderers, menu screens and particle providers as entries of
 * the client registries, after the common registries, under the id of the type they draw; HUD layers through
 * {@code RegisterHudLayersEvent}; fluid models through {@code RegisterFluidModelsEvent}. The entries go in through each
 * client registry's {@link RegisterEvent} ({@link ClientRegistry}), not a {@link DependentDeferredRegister}, which takes
 * only ids of its own namespace and so refused a project's mob (B1410's client start: "Common object's namespace does
 * not match register namespace msm_runtime"); the registers are made only for their registries' keys.
 */
public final class ClientEvents {
    private ClientEvents() {}

    private static final ModEvents.Queue<RegisterClientPayloadHandlersEvent> PAYLOAD_HANDLERS = new ModEvents.Queue<>();
    private static final ModEvents.Queue<RegisterKeyMappingsEvent> KEY_MAPPINGS = new ModEvents.Queue<>();
    private static final ModEvents.Queue<EntityRenderersEvent.RegisterLayerDefinitions> LAYER_DEFINITIONS = new ModEvents.Queue<>();
    private static final ModEvents.Queue<RegisterColorHandlersEvent.BlockTintSources> BLOCK_TINTS = new ModEvents.Queue<>();
    private static final ModEvents.Queue<RegisterHudLayersEvent> HUD_LAYERS = new ModEvents.Queue<>();
    private static final ModEvents.Queue<RegisterFluidModelsEvent> FLUID_MODELS = new ModEvents.Queue<>();

    private static ClientRegistry<EntityType<?>, EntityRendererProvider<?>> entityRenderers;
    private static ClientRegistry<BlockEntityType<?>, BlockEntityRendererProvider<?, ?>> blockEntityRenderers;
    private static ClientRegistry<MenuType<?>, MenuScreens.ScreenConstructor<?, ?>> menuScreens;
    private static ClientRegistry<ParticleType<?>, ParticleProvider<?>> particleProviders;

    /**
     * Entries of one client registry, each under the id of the common registry entry it belongs to ({@code A}'s), written
     * in the registry's own {@link RegisterEvent}.
     */
    public static final class ClientRegistry<A, B> {
        private final ResourceKey<? extends Registry<B>> key;
        private final List<Consumer<RegisterEvent>> pending = new ArrayList<>();
        private boolean posted;

        ClientRegistry(ResourceKey<? extends Registry<B>> key) {
            this.key = key;
        }

        /** Registers {@code value} under the id of {@code owner}. */
        public synchronized void register(Holder<A> owner, Supplier<? extends B> value) {
            Identifier id = owner.unwrapKey().orElseThrow(() -> new IllegalArgumentException("an unregistered " + owner)).identifier();
            if (posted) {
                throw new IllegalStateException(key.identifier() + " " + id + " came after the registry's RegisterEvent");
            }
            pending.add(event -> event.register(key, id, () -> value.get()));
        }

        void run(RegisterEvent event) {
            if (!event.getRegistryKey().equals(key)) {
                return;
            }
            List<Consumer<RegisterEvent>> now;
            synchronized (this) {
                posted = true;
                now = List.copyOf(pending);
                pending.clear();
            }
            now.forEach(work -> work.accept(event));
        }
    }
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
        entityRenderers = new ClientRegistry<>(DependentDeferredRegister.createEntityRenderers(modId).getRegistryKey());
        blockEntityRenderers = new ClientRegistry<>(DependentDeferredRegister.createBlockEntityRenderers(modId).getRegistryKey());
        menuScreens = new ClientRegistry<>(DependentDeferredRegister.createMenuScreens(modId).getRegistryKey());
        particleProviders = new ClientRegistry<>(DependentDeferredRegister.createParticleProviders(modId).getRegistryKey());
        bus.addListener(RegisterEvent.class, event -> {
            entityRenderers.run(event);
            blockEntityRenderers.run(event);
            menuScreens.run(event);
            particleProviders.run(event);
        });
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
    public static ClientRegistry<EntityType<?>, EntityRendererProvider<?>> entityRenderers() {
        return entityRenderers;
    }

    /** The client registry of block entity renderers. */
    public static ClientRegistry<BlockEntityType<?>, BlockEntityRendererProvider<?, ?>> blockEntityRenderers() {
        return blockEntityRenderers;
    }

    /** The client registry of menu screens. */
    public static ClientRegistry<MenuType<?>, MenuScreens.ScreenConstructor<?, ?>> menuScreens() {
        return menuScreens;
    }

    /** The client registry of particle providers. */
    public static ClientRegistry<ParticleType<?>, ParticleProvider<?>> particleProviders() {
        return particleProviders;
    }
}
