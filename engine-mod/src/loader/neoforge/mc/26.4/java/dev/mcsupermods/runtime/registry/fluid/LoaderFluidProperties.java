package dev.mcsupermods.runtime.registry.fluid;

import net.minecraft.world.level.material.Fluid;
import net.minecraft.world.level.pathfinder.PathType;
import net.neoforged.neoforge.fluids.ExtendedFluidProperties;

/**
 * Loader seam LoaderFluidProperties (ADR 0159 D3; B1410), NeoForge 26.4: what a liquid that behaves like neither water nor
 * lava adds to its {@code Fluid.Properties}. NeoForge's entity code on 26.4 reads drowning, pushing, boats and putting out
 * fire from the fluid's extended properties, whose defaults let a mob drown in any fluid (the GameTest
 * {@code MsmFluidGameTest.entityInNone} saw a cow drown); these settings match 26.3's inert fluid type
 * ({@code LoaderFluids.INERT}), so the liquid is as inert as on Fabric.
 */
final class LoaderFluidProperties {
    private LoaderFluidProperties() {}

    /** Makes {@code properties} inert. */
    static void inert(Fluid.Properties properties) {
        ExtendedFluidProperties.Builder extended = properties.getExtendedProperties();
        extended.canDrown(false);
        extended.canPushEntity(false);
        extended.canExtinguish(false);
        extended.canHydrate(false);
        extended.supportsBoating(false);
        extended.pathType(PathType.BLOCKED);
        extended.adjacentPathType(null);
    }
}
