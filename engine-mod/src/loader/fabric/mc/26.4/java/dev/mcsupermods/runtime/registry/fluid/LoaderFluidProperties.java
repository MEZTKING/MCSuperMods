package dev.mcsupermods.runtime.registry.fluid;

import net.minecraft.world.level.material.Fluid;

/**
 * Loader seam LoaderFluidProperties (ADR 0159 D3; B1410), Fabric 26.4: what a liquid that behaves like neither water nor lava
 * adds to its {@code Fluid.Properties}. Nothing on Fabric: the game's entity code reads swimming, drowning and pushing from
 * the fluid tags, which such a liquid is not in.
 */
final class LoaderFluidProperties {
    private LoaderFluidProperties() {}

    /** Makes {@code properties} inert; a no-op on Fabric. */
    static void inert(Fluid.Properties properties) {}
}
