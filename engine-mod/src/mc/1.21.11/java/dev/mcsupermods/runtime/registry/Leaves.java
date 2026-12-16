package dev.mcsupermods.runtime.registry;

import com.mojang.serialization.MapCodec;
import net.minecraft.core.BlockPos;
import net.minecraft.core.particles.ParticleOptions;
import net.minecraft.util.RandomSource;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.block.LeavesBlock;
import net.minecraft.world.level.block.UntintedParticleLeavesBlock;

/**
 * Version seam (ADR 0038 D2, ADR 0068 D6, D8, ADR 0158 D8): the vanilla leaves classes the leaves families extend
 * ({@link Plain}, {@link Untinted}); project leaves have no ambient sounds (ADR 0068 D9). 1.21.11: leaves have no ambient
 * sound player, and {@code LeavesBlock} is abstract, taking a falling leaf particle chance and declaring {@code codec()}
 * and {@code spawnFallingLeavesParticle} (checked with {@code javap}, 2026-12-16): plain leaves pass the chance 0 and
 * spawn no falling leaf, as on 26.x.
 */
public final class Leaves {
    private Leaves() {}

    /** Vanilla's {@link LeavesBlock} without falling leaf particles. */
    public abstract static class Plain extends LeavesBlock {
        protected Plain(Properties properties) {
            super(0.0f, properties);
        }

        @Override
        public MapCodec<? extends LeavesBlock> codec() {
            return MapCodec.unit(this);
        }

        @Override
        protected void spawnFallingLeavesParticle(Level level, BlockPos pos, RandomSource random) {}
    }

    /** Vanilla's {@link UntintedParticleLeavesBlock}. */
    public abstract static class Untinted extends UntintedParticleLeavesBlock {
        protected Untinted(float particleChance, ParticleOptions particle, Properties properties) {
            super(particleChance, particle, properties);
        }
    }
}
