package dev.mcsupermods.runtime.registry;

import java.util.function.Predicate;
import net.minecraft.core.Registry;
import net.minecraft.core.registries.Registries;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.MinecraftServer;
import net.minecraft.world.level.levelgen.feature.Feature;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): the configured features of the data packs ({@code worldgen/feature}), which
 * project saplings grow. 26.x: the registry {@link Registries#FEATURE} of {@link Feature}.
 */
public final class ConfiguredFeatures {
    private ConfiguredFeatures() {}

    /** The key of the configured feature {@code id}. */
    public static ResourceKey<Feature> key(Identifier id) {
        return ResourceKey.create(Registries.FEATURE, id);
    }

    /** Whether the server's loaded data packs have the configured feature, by id. */
    public static Predicate<Identifier> known(MinecraftServer server) {
        Registry<Feature> features = server.registryAccess().lookupOrThrow(Registries.FEATURE);
        return features::containsKey;
    }
}
