package dev.mcsupermods.runtime.platform;

import com.mojang.serialization.MapCodec;
import dev.mcsupermods.runtime.MsmRuntime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.function.Supplier;
import net.minecraft.core.Holder;
import net.minecraft.core.Registry;
import net.minecraft.core.RegistryAccess;
import net.minecraft.core.registries.Registries;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;
import net.minecraft.tags.TagKey;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.MobCategory;
import net.minecraft.server.MinecraftServer;
import net.minecraft.world.level.biome.Biome;
import net.minecraft.world.level.biome.MobSpawnSettings;
import net.minecraft.world.level.levelgen.GenerationStep;
import net.minecraft.world.level.levelgen.placement.PlacedFeature;
import net.neoforged.neoforge.common.world.BiomeModifier;
import net.neoforged.neoforge.common.world.ModifiableBiomeInfo;
import net.neoforged.neoforge.registries.NeoForgeRegistries;
import net.neoforged.neoforge.server.ServerLifecycleHooks;

/**
 * Loader seam BiomeChanges (ADR 0159 D3; ADR 0060 D2, ADR 0028 D5; B1400 S2; B1408), NeoForge: features and spawns added
 * to the biomes a list of {@code #tag}-or-id entries selects (their union), through a biome modifier type of the
 * runtime's own, {@value #TYPE}, with one data entry in the runtime jar ({@code data/msm_runtime/neoforge/biome_modifier/
 * additions.json}). NeoForge applies biome modifiers when a server loads its worlds, as Fabric applies its biome
 * modifications, in the add phase; the modifier adds every change the runtime collected, each to the biomes it selects.
 * 1.21.11 (checked with {@code javap}, 2026-12-16; B1417): a biome modifier is not handed the registries, so they are the
 * starting server's (NeoForge applies the modifiers as the server is about to start); a spawn's group size is two numbers.
 */
public final class BiomeChanges {
    private BiomeChanges() {}

    /** The runtime's biome modifier type. */
    public static final String TYPE = MsmRuntime.MOD_ID + ":additions";

    private static final List<Change> CHANGES = new ArrayList<>();

    /** One change: the biomes it selects and what it does to one of them. */
    private record Change(List<String> biomes, Apply apply) {}

    @FunctionalInterface
    private interface Apply {
        void apply(RegistryAccess registries, ModifiableBiomeInfo.BiomeInfo.Builder biome);
    }

    /** Adds the placed feature {@code key} at {@code step} to the selected biomes, as the modification {@code id}. */
    public static void addFeature(Identifier id, List<String> biomes, GenerationStep.Decoration step, ResourceKey<PlacedFeature> key) {
        add(biomes, (registries, biome) -> {
            Optional<? extends Holder<PlacedFeature>> feature = registries.lookupOrThrow(Registries.PLACED_FEATURE).get(key);
            feature.ifPresent(holder -> biome.getGenerationSettings().addFeature(step, holder));
        });
    }

    /**
     * Adds a spawn of the entity type {@code type} gives when the modification {@code id} applies (none: no spawn) to the
     * selected biomes, in groups of {@code minGroup} to {@code maxGroup} with {@code weight}.
     */
    public static void addSpawn(Identifier id, List<String> biomes, MobCategory category, Supplier<Optional<EntityType<?>>> type,
            int minGroup, int maxGroup, int weight) {
        add(biomes, (registries, biome) -> type.get().ifPresent(t -> spawn(biome, category, t, minGroup, maxGroup, weight)));
    }

    /** Adds a natural spawn of {@code type} to the selected biomes. */
    public static void addNaturalSpawn(List<String> biomes, MobCategory category, EntityType<?> type, int weight, int minGroup, int maxGroup) {
        add(biomes, (registries, biome) -> spawn(biome, category, type, minGroup, maxGroup, weight));
    }

    private static void spawn(ModifiableBiomeInfo.BiomeInfo.Builder biome, MobCategory category, EntityType<?> type, int minGroup,
            int maxGroup, int weight) {
        biome.getMobSpawnSettings().addSpawn(category, weight, new MobSpawnSettings.SpawnerData(type, minGroup, maxGroup));
    }

    private static synchronized void add(List<String> biomes, Apply apply) {
        CHANGES.add(new Change(List.copyOf(biomes), apply));
    }

    /**
     * Registers the modifier type, always: the runtime jar's data entry names it whether or not a mod adds anything, and a
     * server refuses to load its data packs when a biome modifier's type is unknown (found by B1408's server start).
     */
    static void registerType() {
        ModEvents.whenRegistering(NeoForgeRegistries.Keys.BIOME_MODIFIER_SERIALIZERS, () -> Registry.register(
                NeoForgeRegistries.BIOME_MODIFIER_SERIALIZERS, Identifier.parse(TYPE), Additions.CODEC));
    }

    /** Whether {@code biome} is one of {@code entries} (ids or {@code #}-prefixed tag ids, already checked to be valid). */
    private static boolean selects(List<String> entries, Holder<Biome> biome) {
        for (String entry : entries) {
            if (entry.startsWith("#")) {
                if (biome.is(TagKey.create(Registries.BIOME, Identifier.parse(entry.substring(1))))) {
                    return true;
                }
            } else if (biome.is(ResourceKey.create(Registries.BIOME, Identifier.parse(entry)))) {
                return true;
            }
        }
        return false;
    }

    /** The runtime's biome modifier: every collected change, in the add phase. */
    private static final class Additions implements BiomeModifier {
        static final Additions INSTANCE = new Additions();
        static final MapCodec<Additions> CODEC = MapCodec.unit(INSTANCE);

        @Override
        public void modify(Holder<Biome> biome, Phase phase, ModifiableBiomeInfo.BiomeInfo.Builder builder) {
            if (phase != Phase.ADD) {
                return;
            }
            MinecraftServer server = ServerLifecycleHooks.getCurrentServer();
            if (server == null) {
                throw new IllegalStateException("biome modifier " + TYPE + " ran with no server starting");
            }
            RegistryAccess registries = server.registryAccess();
            List<Change> changes;
            synchronized (BiomeChanges.class) {
                changes = List.copyOf(CHANGES);
            }
            for (Change change : changes) {
                if (selects(change.biomes(), biome)) {
                    change.apply().apply(registries, builder);
                }
            }
        }

        @Override
        public MapCodec<? extends BiomeModifier> codec() {
            return CODEC;
        }
    }
}
