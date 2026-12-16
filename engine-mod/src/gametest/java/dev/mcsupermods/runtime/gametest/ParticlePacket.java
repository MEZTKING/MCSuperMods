package dev.mcsupermods.runtime.gametest;

import net.minecraft.core.particles.ParticleOptions;

/**
 * A particle packet the server sent, as the GameTests read it on every version ({@link TestCalls#particlePacket}; ADR 0158
 * D8, B1395): 26.x's record with a spread and a speed per axis; on 1.21.11 the one speed stands for all three.
 */
record ParticlePacket(ParticleOptions particle, boolean overrideLimiter, boolean alwaysShow, double x, double y, double z,
        float xDist, float yDist, float zDist, float xMaxSpeed, float yMaxSpeed, float zMaxSpeed, int count) {}
