package dev.mcsupermods.runtime.platform;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.function.Predicate;
import java.util.function.Supplier;
import net.fabricmc.fabric.api.biome.v1.BiomeModifications;
import net.fabricmc.fabric.api.biome.v1.BiomeSelectionContext;
import net.fabricmc.fabric.api.biome.v1.BiomeSelectors;
import net.fabricmc.fabric.api.biome.v1.ModificationPhase;
import net.minecraft.core.registries.Registries;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;
import net.minecraft.tags.TagKey;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.MobCategory;
import net.minecraft.world.level.biome.Biome;
import net.minecraft.world.level.levelgen.GenerationStep;
import net.minecraft.world.level.levelgen.placement.PlacedFeature;

/**
 * Loader seam BiomeChanges (ADR 0159 D3; ADR 0060 D2, ADR 0028 D5), Fabric: features and spawns added to the biomes a
 * list of {@code #tag}-or-id entries selects (their union), through Fabric API's biome modifications, which apply when
 * a server loads its worlds. What one addition does to a biome is the version seam
 * {@link dev.mcsupermods.runtime.registry.BiomeChanges}.
 */
public final class BiomeChanges {
    private BiomeChanges() {}

    /** Adds the placed feature {@code key} at {@code step} to the selected biomes, as the modification {@code id}. */
    public static void addFeature(Identifier id, List<String> biomes, GenerationStep.Decoration step, ResourceKey<PlacedFeature> key) {
        BiomeModifications.create(id).add(ModificationPhase.ADDITIONS, selector(biomes),
                (selection, context) -> dev.mcsupermods.runtime.registry.BiomeChanges.addFeature(selection, context, step, key));
    }

    /**
     * Adds a spawn of the entity type {@code type} gives when the modification {@code id} applies (none: no spawn) to the
     * selected biomes, in groups of {@code minGroup} to {@code maxGroup} with {@code weight}.
     */
    public static void addSpawn(Identifier id, List<String> biomes, MobCategory category, Supplier<Optional<EntityType<?>>> type,
            int minGroup, int maxGroup, int weight) {
        BiomeModifications.create(id).add(ModificationPhase.ADDITIONS, selector(biomes), context -> type.get()
                .ifPresent(t -> dev.mcsupermods.runtime.registry.BiomeChanges.addSpawn(context, category, t, minGroup, maxGroup, weight)));
    }

    /** Adds a natural spawn of {@code type} to the selected biomes through Fabric's own {@code BiomeModifications.addSpawn}. */
    public static void addNaturalSpawn(List<String> biomes, MobCategory category, EntityType<?> type, int weight, int minGroup, int maxGroup) {
        BiomeModifications.addSpawn(selector(biomes), category, type, weight, minGroup, maxGroup);
    }

    /** The union of the entries; entries are already checked to be valid ids or {@code #}-prefixed tag ids. */
    private static Predicate<BiomeSelectionContext> selector(List<String> entries) {
        Predicate<BiomeSelectionContext> selector = ctx -> false;
        List<ResourceKey<Biome>> keys = new ArrayList<>();
        for (String entry : entries) {
            if (entry.startsWith("#")) {
                selector = selector.or(BiomeSelectors.tag(TagKey.create(Registries.BIOME, Identifier.parse(entry.substring(1)))));
            } else {
                keys.add(ResourceKey.create(Registries.BIOME, Identifier.parse(entry)));
            }
        }
        if (!keys.isEmpty()) {
            selector = selector.or(BiomeSelectors.includeByKey(keys));
        }
        return selector;
    }
}
