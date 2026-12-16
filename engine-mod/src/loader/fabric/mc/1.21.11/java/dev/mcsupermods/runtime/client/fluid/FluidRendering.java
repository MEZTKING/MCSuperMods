package dev.mcsupermods.runtime.client.fluid;

import java.util.Optional;
import net.fabricmc.fabric.api.client.render.fluid.v1.FluidRenderHandlerRegistry;
import net.fabricmc.fabric.api.client.render.fluid.v1.SimpleFluidRenderHandler;
import net.fabricmc.fabric.api.client.rendering.v1.BlockRenderLayerMap;
import net.minecraft.client.renderer.chunk.ChunkSectionLayer;
import net.minecraft.world.level.material.Fluid;

/**
 * Version seam (ADR 0038 D2, ADR 0099 D2, ADR 0158 D8): how a project fluid is drawn, by Fabric API. 1.21.11 (checked
 * with {@code javap}, 2026-12-16): one {@code SimpleFluidRenderHandler} for the still and the flowing fluid through
 * Fabric's {@code FluidRenderHandlerRegistry}, with the still and flowing pictures, the optional overlay and the tint
 * as an opaque colour ({@code -1}, white, without one), drawn in the translucent layer as vanilla's water.
 */
public final class FluidRendering {
    private FluidRendering() {}

    /** Draws {@code still} and {@code flowing} with {@code pictures} and the RGB {@code tint}. */
    public static void register(Fluid still, Fluid flowing, FluidClient.Pictures pictures, Optional<Integer> tint) {
        int colour = tint.map(rgb -> 0xFF000000 | (rgb & 0xFFFFFF)).orElse(-1);
        SimpleFluidRenderHandler handler = new SimpleFluidRenderHandler(pictures.still(), pictures.flowing(), pictures.overlay(),
                colour);
        if (flowing != still) {
            FluidRenderHandlerRegistry.INSTANCE.register(still, flowing, handler);
            BlockRenderLayerMap.putFluids(ChunkSectionLayer.TRANSLUCENT, still, flowing);
        } else {
            FluidRenderHandlerRegistry.INSTANCE.register(still, handler);
            BlockRenderLayerMap.putFluids(ChunkSectionLayer.TRANSLUCENT, still);
        }
    }
}
