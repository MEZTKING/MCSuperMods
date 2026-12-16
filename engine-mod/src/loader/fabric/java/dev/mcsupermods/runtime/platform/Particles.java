package dev.mcsupermods.runtime.platform;

import net.fabricmc.fabric.api.particle.v1.FabricParticleTypes;
import net.minecraft.core.particles.SimpleParticleType;

/**
 * Loader seam Particles (ADR 0159 D3; ADR 0080 D4), Fabric: a project particle type, made by Fabric API's
 * {@code FabricParticleTypes} (vanilla's constructor is not public); the caller registers it.
 */
public final class Particles {
    private Particles() {}

    /** A particle type without options; {@code alwaysShow} draws it whatever the particle setting. */
    public static SimpleParticleType simple(boolean alwaysShow) {
        return FabricParticleTypes.simple(alwaysShow);
    }
}
