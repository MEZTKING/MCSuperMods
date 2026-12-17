package dev.mcsupermods.runtime.client;

import dev.mcsupermods.runtime.MsmRuntime;
import dev.mcsupermods.runtime.registry.MsmRegistrar;
import java.util.Map;
import net.fabricmc.fabric.api.client.rendering.v1.BlockRenderLayerMap;
import net.fabricmc.fabric.api.resource.v1.ResourceLoader;
import net.fabricmc.fabric.api.resource.v1.reloader.ResourceReloaderKeys;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.chunk.ChunkSectionLayer;
import net.minecraft.resources.Identifier;
import net.minecraft.server.packs.PackType;
import net.minecraft.server.packs.resources.ResourceManagerReloadListener;
import net.minecraft.world.level.block.Block;

/**
 * Version seam (ADR 0038 D2, ADR 0163 D4; ADR 0158 F11): the chunk layer of project blocks on 1.21.11, by Fabric API.
 * 1.21.11 (checked with {@code javap} and Fabric API 0.141.7's sources, 2026-12-17): {@code fabric-rendering-v1}
 * 16.2.10's {@code BlockRenderLayerMap.putBlock(Block, ChunkSectionLayer)} (the layers {@code SOLID}, {@code CUTOUT},
 * {@code TRANSLUCENT}; a block mapped again takes the last layer) and {@code fabric-resource-loader-v1} 1.0.11's
 * {@code ResourceLoader} with the key {@code ResourceReloaderKeys.Client.MODELS}. After every load of the resource packs,
 * once the models are baked, {@link BlockLayerPick} reads each project block's pictures and the block is put in its
 * layer; the game redraws the loaded chunks when a reload ends, so a pack that changes a picture changes the layer too.
 */
public final class BlockLayers {
    /** The reload step's name. */
    public static final Identifier ID = Identifier.fromNamespaceAndPath(MsmRuntime.MOD_ID, "block_layers");

    private BlockLayers() {}

    /** Registers the reload step after the models'; called once by the client entrypoint. */
    public static void register() {
        ResourceLoader loader = ResourceLoader.get(PackType.CLIENT_RESOURCES);
        loader.registerReloader(ID, (ResourceManagerReloadListener) resources -> apply());
        loader.addReloaderOrdering(ResourceReloaderKeys.Client.MODELS, ID);
    }

    /** Puts each project block in the layer its pictures ask for. */
    private static void apply() {
        Minecraft mc = Minecraft.getInstance();
        Map<Block, BlockLayerPick.Layer> layers = BlockLayerPick.pick(MsmRegistrar.projectBlocks(),
                mc.getModelManager().getBlockModelShaper(), mc.getResourceManager());
        int seeThrough = 0;
        for (Map.Entry<Block, BlockLayerPick.Layer> entry : layers.entrySet()) {
            BlockRenderLayerMap.putBlock(entry.getKey(), layer(entry.getValue()));
            if (entry.getValue() != BlockLayerPick.Layer.SOLID) {
                seeThrough++;
            }
        }
        MsmRuntime.LOGGER.info("[{}] {} of {} project block(s) drawn in the cutout or translucent layer", MsmRuntime.MOD_ID,
                seeThrough, layers.size());
    }

    private static ChunkSectionLayer layer(BlockLayerPick.Layer layer) {
        return switch (layer) {
            case SOLID -> ChunkSectionLayer.SOLID;
            case CUTOUT -> ChunkSectionLayer.CUTOUT;
            case TRANSLUCENT -> ChunkSectionLayer.TRANSLUCENT;
        };
    }
}
