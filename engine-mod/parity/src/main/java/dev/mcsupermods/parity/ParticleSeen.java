package dev.mcsupermods.parity;

import net.minecraft.core.particles.ParticleOptions;

/**
 * A particle packet as the parity tests read it, with 26.x's accessor names on every version (ADR 0158 D8, B1383):
 * {@code ParityCalls.particle} reads the game's {@code ClientboundLevelParticlesPacket} into it. 1.21.11's packet has one
 * speed for all three axes, which is {@link #xMaxSpeed} there.
 */
record ParticleSeen(ParticleOptions particle, boolean overrideLimiter, double x, double y, double z, float xDist,
        float yDist, float zDist, float xMaxSpeed, int count) {}
