package dev.mcsupermods.runtime.platform;

import net.minecraft.core.particles.SimpleParticleType;

/**
 * Loader seam Particles (ADR 0159 D3; ADR 0080 D4; B1408), NeoForge: a project particle type, through vanilla's
 * constructor, which NeoForge makes public; the caller registers it.
 */
public final class Particles {
    private Particles() {}

    /** A particle type without options; {@code alwaysShow} draws it whatever the particle setting. */
    public static SimpleParticleType simple(boolean alwaysShow) {
        return new SimpleParticleType(alwaysShow);
    }
}
