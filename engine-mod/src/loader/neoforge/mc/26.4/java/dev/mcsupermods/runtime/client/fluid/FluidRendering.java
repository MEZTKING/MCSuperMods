package dev.mcsupermods.runtime.client.fluid;

import dev.mcsupermods.runtime.platform.ClientEvents;
import java.util.Optional;
import net.minecraft.client.color.block.BlockTintSource;
import net.minecraft.client.renderer.block.FluidModel;
import net.minecraft.client.resources.model.sprite.Material;
import net.minecraft.world.level.material.Fluid;

/**
 * How a project fluid is drawn, NeoForge 26.4 (ADR 0099 D2; ADR 0159 D3; B1408): one vanilla {@code FluidModel.Unbaked}
 * a fluid through NeoForge's {@code RegisterFluidModelsEvent}, with the still and flowing pictures, the optional overlay
 * and the tint as a plain RGB {@code BlockTintSource} (no tint without one). This is 26.4's route: NeoForge 26.4 has no
 * {@code FluidType}, and a project fluid's behaviour (swimming, buoyancy, the fog) stays the shared fluid code's and
 * {@code EntityFluidMixin}'s, as on Fabric.
 */
public final class FluidRendering {
    private FluidRendering() {}

    /** Draws {@code still} and {@code flowing} (the same fluid on 26.4) with {@code pictures} and the RGB {@code tint}. */
    public static void register(Fluid still, Fluid flowing, FluidClient.Pictures pictures, Optional<Integer> tint) {
        BlockTintSource source = tint.map(FluidRendering::tint).orElse(null);
        FluidModel.Unbaked model = new FluidModel.Unbaked(new Material(pictures.still()), new Material(pictures.flowing()),
                pictures.overlay() == null ? null : new Material(pictures.overlay()), source);
        ClientEvents.fluidModels().add(event -> {
            event.register(still, model);
            if (flowing != still) {
                event.register(flowing, model);
            }
        });
    }

    /** A tint that multiplies the pictures by the RGB colour {@code rgb} wherever the fluid is. */
    private static BlockTintSource tint(int rgb) {
        int colour = rgb & 0xFFFFFF;
        return state -> colour;
    }
}
