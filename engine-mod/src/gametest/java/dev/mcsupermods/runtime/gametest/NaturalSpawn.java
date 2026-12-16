package dev.mcsupermods.runtime.gametest;

import net.minecraft.world.entity.EntityType;

/**
 * A biome's natural spawn of one entity type, as the GameTests read it on every version ({@link TestCalls#naturalSpawns};
 * ADR 0158 D8, B1395): its weight and its group size from {@code minGroup} to {@code maxGroup}.
 */
record NaturalSpawn(EntityType<?> type, int weight, int minGroup, int maxGroup) {}
