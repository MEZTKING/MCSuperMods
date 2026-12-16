package dev.mcsupermods.runtime.client.fluid;

import dev.mcsupermods.runtime.MsmRuntime;
import dev.mcsupermods.runtime.platform.ClientEvents;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import net.minecraft.client.renderer.ItemBlockRenderTypes;
import net.minecraft.client.renderer.chunk.ChunkSectionLayer;
import net.minecraft.core.BlockPos;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;
import net.minecraft.world.level.BlockAndTintGetter;
import net.minecraft.world.level.material.Fluid;
import net.minecraft.world.level.material.FluidState;
import net.neoforged.neoforge.client.extensions.common.IClientFluidTypeExtensions;
import net.neoforged.neoforge.common.NeoForgeMod;
import net.neoforged.neoforge.fluids.FluidStack;
import net.neoforged.neoforge.fluids.FluidType;

/**
 * How a project fluid is drawn, NeoForge 1.21.11 (ADR 0099 D2; ADR 0159 D3; B1417). 1.21.11 has no fluid models as data
 * and NeoForge draws a fluid from its {@code FluidType}'s client extensions ({@code IClientFluidTypeExtensions}, through
 * {@code RegisterClientExtensionsEvent}; checked with {@code javap}, 2026-12-16), which answer by the fluid's state. A
 * fluid that behaves like neither water nor lava has the runtime's inert type ({@code LoaderFluids}), whose one extension
 * gives each such fluid its own still and flowing pictures, overlay and tint ({@code -1}, white, without one), drawn in
 * the translucent layer as vanilla's water. A water-like or lava-like fluid has NeoForge's water or lava type, so entities
 * treat it as vanilla's water or lava; their client extensions are NeoForge's own, so on NeoForge 1.21.11 such a fluid is
 * drawn with vanilla water's or lava's pictures (a named limit, logged once a fluid).
 */
public final class FluidRendering {
    private FluidRendering() {}

    /** A fluid's pictures and tint (ARGB). */
    private record Look(Identifier still, Identifier flowing, Identifier overlay, int tint) {}

    private static final Map<Fluid, Look> LOOKS = new ConcurrentHashMap<>();

    /** The inert type's extension: each fluid's own look, by its state or stack. */
    private static final IClientFluidTypeExtensions OWN_LOOKS = new IClientFluidTypeExtensions() {
        @Override
        public Identifier getStillTexture() {
            return any().still();
        }

        @Override
        public Identifier getFlowingTexture() {
            return any().flowing();
        }

        @Override
        public Identifier getOverlayTexture() {
            return any().overlay();
        }

        @Override
        public int getTintColor() {
            return any().tint();
        }

        @Override
        public Identifier getStillTexture(FluidState state, BlockAndTintGetter level, BlockPos pos) {
            return of(state.getType()).still();
        }

        @Override
        public Identifier getFlowingTexture(FluidState state, BlockAndTintGetter level, BlockPos pos) {
            return of(state.getType()).flowing();
        }

        @Override
        public Identifier getOverlayTexture(FluidState state, BlockAndTintGetter level, BlockPos pos) {
            return of(state.getType()).overlay();
        }

        @Override
        public int getTintColor(FluidState state, BlockAndTintGetter level, BlockPos pos) {
            return of(state.getType()).tint();
        }

        @Override
        public Identifier getStillTexture(FluidStack stack) {
            return of(stack.getFluid()).still();
        }

        @Override
        public Identifier getFlowingTexture(FluidStack stack) {
            return of(stack.getFluid()).flowing();
        }

        @Override
        public Identifier getOverlayTexture(FluidStack stack) {
            return of(stack.getFluid()).overlay();
        }

        @Override
        public int getTintColor(FluidStack stack) {
            return of(stack.getFluid()).tint();
        }
    };

    /** Draws {@code still} and {@code flowing} with {@code pictures} and the RGB {@code tint}. */
    public static void register(Fluid still, Fluid flowing, FluidClient.Pictures pictures, Optional<Integer> tint) {
        Look look = new Look(pictures.still(), pictures.flowing(), pictures.overlay(),
                tint.map(rgb -> 0xFF000000 | (rgb & 0xFFFFFF)).orElse(-1));
        LOOKS.put(still, look);
        LOOKS.put(flowing, look);
        ItemBlockRenderTypes.setRenderLayer(still, ChunkSectionLayer.TRANSLUCENT);
        ItemBlockRenderTypes.setRenderLayer(flowing, ChunkSectionLayer.TRANSLUCENT);
        ClientEvents.clientExtensions().add(event -> {
            FluidType type = still.getFluidType();
            if (type == NeoForgeMod.WATER_TYPE.value() || type == NeoForgeMod.LAVA_TYPE.value()) {
                MsmRuntime.LOGGER.warn("Fluid {} is drawn with vanilla {}'s pictures on NeoForge for Minecraft 1.21.11: its own "
                        + "pictures need a fluid type of its own there", BuiltInRegistries.FLUID.getKey(still),
                        type == NeoForgeMod.WATER_TYPE.value() ? "water" : "lava");
                return;
            }
            if (!event.isFluidTypeRegistered(type)) {
                event.registerFluidType(OWN_LOOKS, type);
            }
        });
    }

    private static Look of(Fluid fluid) {
        Look look = LOOKS.get(fluid);
        return look != null ? look : any();
    }

    private static Look any() {
        return LOOKS.values().iterator().next();
    }
}
