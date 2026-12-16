package dev.mcsupermods.parity;

import net.minecraft.world.entity.EntityType;

/**
 * One natural spawn of a biome as the parity tests read it on every version (ADR 0158 D8, B1383): 26.x keeps a biome's
 * spawns in the {@code minecraft:gameplay/natural_mob_spawns} attribute, 1.21.11 in the biome's mob settings.
 */
record NaturalSpawn(EntityType<?> type, int weight, int minCount, int maxCount) {}
