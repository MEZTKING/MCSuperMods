package dev.mcsupermods.runtime.client.fluid;

import dev.mcsupermods.runtime.platform.ClientEvents;
import java.util.Optional;
import net.minecraft.client.color.block.BlockTintSource;
import net.minecraft.client.renderer.block.FluidModel;
import net.minecraft.client.resources.model.sprite.Material;
import net.minecraft.world.level.material.Fluid;

/**
 * How a project fluid is drawn, NeoForge 26.3 (ADR 0099 D2; ADR 0159 D3; B1408): one vanilla {@code FluidModel.Unbaked}
 * for the source and the flowing fluid through NeoForge's {@code RegisterFluidModelsEvent} (its arguments the other way
 * round from 26.4's), with the still and flowing pictures, the optional overlay and the tint as a plain RGB
 * {@code BlockTintSource} (no tint without one). The fluid's {@code FluidType} is {@code LoaderFluids}'.
 */
public final class FluidRendering {
    private FluidRendering() {}

    /** Draws {@code still} and {@code flowing} (the same fluid on 26.4) with {@code pictures} and the RGB {@code tint}. */
    public static void register(Fluid still, Fluid flowing, FluidClient.Pictures pictures, Optional<Integer> tint) {
        BlockTintSource source = tint.map(FluidRendering::tint).orElse(null);
        FluidModel.Unbaked model = new FluidModel.Unbaked(new Material(pictures.still()), new Material(pictures.flowing()),
                pictures.overlay() == null ? null : new Material(pictures.overlay()), source);
        ClientEvents.fluidModels().add(event -> {
            event.register(model, still);
            if (flowing != still) {
                event.register(model, flowing);
            }
        });
    }

    /** A tint that multiplies the pictures by the RGB colour {@code rgb} wherever the fluid is. */
    private static BlockTintSource tint(int rgb) {
        int colour = rgb & 0xFFFFFF;
        return state -> colour;
    }
}
