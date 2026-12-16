package dev.mcsupermods.runtime.client.fluid;

import java.util.Optional;
import net.fabricmc.fabric.api.client.render.fluid.v1.FluidRenderingRegistry;
import net.minecraft.client.color.block.BlockTintSource;
import net.minecraft.client.renderer.block.FluidModel;
import net.minecraft.client.resources.model.sprite.Material;
import net.minecraft.world.level.material.Fluid;

/**
 * Version seam (ADR 0038 D2, ADR 0099 D2, ADR 0158 D8): how a project fluid is drawn, by Fabric API. 26.x: one
 * {@code FluidModel.Unbaked} through Fabric's {@code FluidRenderingRegistry}, a fluid at a time (Fabric API's two-fluid
 * register is gone for 26.4, fabric-rendering-fluids-v1 7, B1211), with the still and flowing pictures, the optional
 * overlay and the tint as a plain RGB {@code BlockTintSource} (no tint without one).
 */
public final class FluidRendering {
    private FluidRendering() {}

    /** Draws {@code still} and {@code flowing} (the same fluid on 26.4) with {@code pictures} and the RGB {@code tint}. */
    public static void register(Fluid still, Fluid flowing, FluidClient.Pictures pictures, Optional<Integer> tint) {
        BlockTintSource source = tint.map(FluidRendering::tint).orElse(null);
        FluidModel.Unbaked model = new FluidModel.Unbaked(new Material(pictures.still()), new Material(pictures.flowing()),
                pictures.overlay() == null ? null : new Material(pictures.overlay()), source);
        FluidRenderingRegistry.register(still, model);
        if (flowing != still) {
            FluidRenderingRegistry.register(flowing, model);
        }
    }

    /** A tint that multiplies the pictures by the RGB colour {@code rgb} wherever the fluid is. */
    private static BlockTintSource tint(int rgb) {
        int colour = rgb & 0xFFFFFF;
        return state -> colour;
    }
}
