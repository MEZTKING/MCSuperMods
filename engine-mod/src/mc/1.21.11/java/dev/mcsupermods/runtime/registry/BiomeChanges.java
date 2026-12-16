package dev.mcsupermods.runtime.registry;

import net.fabricmc.fabric.api.biome.v1.BiomeModificationContext;
import net.fabricmc.fabric.api.biome.v1.BiomeSelectionContext;
import net.minecraft.resources.ResourceKey;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.MobCategory;
import net.minecraft.world.level.biome.MobSpawnSettings;
import net.minecraft.world.level.levelgen.GenerationStep;
import net.minecraft.world.level.levelgen.placement.PlacedFeature;

/**
 * Version seam (ADR 0038 D2, ADR 0060 D2, ADR 0158 D8): what a {@code biome_addition} adds through Fabric's biome
 * modifications. 1.21.11 (Fabric API 0.141.7+1.21.11, checked with {@code javap}, 2026-12-16): the selection context has
 * no registries, and adding a placed feature no data pack has throws {@code IllegalArgumentException} before anything
 * is added, so that is how an unknown one is left out; a spawn's group size is two numbers, added through
 * {@code getSpawnSettings()}.
 */
public final class BiomeChanges {
    private BiomeChanges() {}

    /** Adds the placed feature {@code key} at {@code step} when a loaded data pack has it (an unknown one is reported after start). */
    public static void addFeature(BiomeSelectionContext selection, BiomeModificationContext context, GenerationStep.Decoration step,
            ResourceKey<PlacedFeature> key) {
        try {
            context.getGenerationSettings().addFeature(step, key);
        } catch (IllegalArgumentException unknown) {
            // No data pack has the feature: left out, as on 26.x.
        }
    }

    /** Adds a spawn of {@code type} in groups of {@code minGroup} to {@code maxGroup} with {@code weight}. */
    public static void addSpawn(BiomeModificationContext context, MobCategory category, EntityType<?> type, int minGroup, int maxGroup,
            int weight) {
        context.getSpawnSettings().addSpawn(category, new MobSpawnSettings.SpawnerData(type, minGroup, maxGroup), weight);
    }
}
