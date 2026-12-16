package dev.mcsupermods.runtime.registry;

import net.fabricmc.fabric.api.biome.v1.BiomeModificationContext;
import net.fabricmc.fabric.api.biome.v1.BiomeSelectionContext;
import net.minecraft.core.registries.Registries;
import net.minecraft.resources.ResourceKey;
import net.minecraft.util.valueproviders.ConstantInt;
import net.minecraft.util.valueproviders.IntProvider;
import net.minecraft.util.valueproviders.UniformInt;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.MobCategory;
import net.minecraft.world.level.biome.MobSpawnSettings;
import net.minecraft.world.level.levelgen.GenerationStep;
import net.minecraft.world.level.levelgen.placement.PlacedFeature;

/**
 * Version seam (ADR 0038 D2, ADR 0060 D2, ADR 0158 D8): what a {@code biome_addition} adds through Fabric's biome
 * modifications. 26.x: the selection context reaches the data packs' registries, so a placed feature no data pack has
 * is left out; a spawn's group size is an {@link IntProvider} added through {@code getMobSpawnSettings()}.
 */
public final class BiomeChanges {
    private BiomeChanges() {}

    /** Adds the placed feature {@code key} at {@code step} when a loaded data pack has it (an unknown one is reported after start). */
    public static void addFeature(BiomeSelectionContext selection, BiomeModificationContext context, GenerationStep.Decoration step,
            ResourceKey<PlacedFeature> key) {
        if (selection.getRegistryAccess().lookupOrThrow(Registries.PLACED_FEATURE).get(key).isPresent()) {
            context.getGenerationSettings().addFeature(step, key);
        }
    }

    /**
     * Adds a spawn of {@code type} in groups of {@code minGroup} to {@code maxGroup} with {@code weight}. It uses
     * {@code addSpawn(MobCategory, SpawnerData, int)}, deprecated by Fabric on 26.3 and 26.4 in favour of overloads that
     * take the category from the entity type; the definition names its category explicitly, and Fabric's own
     * {@code BiomeModifications.addSpawn} still calls this method on both versions.
     */
    @SuppressWarnings("deprecation")
    public static void addSpawn(BiomeModificationContext context, MobCategory category, EntityType<?> type, int minGroup, int maxGroup,
            int weight) {
        IntProvider count = minGroup == maxGroup ? ConstantInt.of(minGroup) : UniformInt.of(minGroup, maxGroup);
        context.getMobSpawnSettings().addSpawn(category, new MobSpawnSettings.SpawnerData(type, count), weight);
    }
}
