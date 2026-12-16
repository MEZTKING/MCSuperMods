package dev.mcsupermods.runtime.registry;

import net.minecraft.core.particles.ParticleOptions;
import net.minecraft.world.level.block.LeavesBlock;
import net.minecraft.world.level.block.UntintedParticleLeavesBlock;
import net.minecraft.world.level.block.sounds.AmbientLeavesBlockSoundPlayer;

/**
 * Version seam (ADR 0038 D2, ADR 0068 D6, D8): the "no ambient sound" argument of the leaves constructors
 * ({@code LeavesBlock}, {@code UntintedParticleLeavesBlock}); project leaves have no ambient sounds (ADR 0068 D9). The leaves
 * families extend {@link Plain} and {@link Untinted}, whose constructors pass it (ADR 0158 D8).
 * 26.3: the parameter is an {@link AmbientLeavesBlockSoundPlayer}; vanilla's tinted leaves pass
 * {@code AmbientLeavesBlockSoundPlayer.noAmbientSound()} (checked with {@code javap}, 2026-11-14).
 */
public final class Leaves {
    private Leaves() {}

    public static final AmbientLeavesBlockSoundPlayer NO_AMBIENT_SOUND = AmbientLeavesBlockSoundPlayer.noAmbientSound();

    /** Vanilla's {@link LeavesBlock} with no ambient sound. */
    public abstract static class Plain extends LeavesBlock {
        protected Plain(Properties properties) {
            super(NO_AMBIENT_SOUND, properties);
        }
    }

    /** Vanilla's {@link UntintedParticleLeavesBlock} with no ambient sound. */
    public abstract static class Untinted extends UntintedParticleLeavesBlock {
        protected Untinted(float particleChance, ParticleOptions particle, Properties properties) {
            super(particleChance, particle, NO_AMBIENT_SOUND, properties);
        }
    }
}
