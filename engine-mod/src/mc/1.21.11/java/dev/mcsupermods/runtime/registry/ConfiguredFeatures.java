package dev.mcsupermods.runtime.registry;

import java.util.function.Predicate;
import net.minecraft.core.Registry;
import net.minecraft.core.registries.Registries;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.MinecraftServer;
import net.minecraft.world.level.levelgen.feature.ConfiguredFeature;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): the configured features of the data packs, which project saplings grow.
 * 1.21.11: the registry {@link Registries#CONFIGURED_FEATURE} of {@link ConfiguredFeature} (data folder
 * {@code worldgen/configured_feature}); its {@code Registries.FEATURE} is the registry of feature types (checked with
 * {@code javap}, 2026-12-16).
 */
public final class ConfiguredFeatures {
    private ConfiguredFeatures() {}

    /** The key of the configured feature {@code id}. */
    public static ResourceKey<ConfiguredFeature<?, ?>> key(Identifier id) {
        return ResourceKey.create(Registries.CONFIGURED_FEATURE, id);
    }

    /** Whether the server's loaded data packs have the configured feature, by id. */
    public static Predicate<Identifier> known(MinecraftServer server) {
        Registry<ConfiguredFeature<?, ?>> features = server.registryAccess().lookupOrThrow(Registries.CONFIGURED_FEATURE);
        return features::containsKey;
    }
}
