package dev.mcsupermods.runtime.platform;

import java.util.IdentityHashMap;
import java.util.Map;
import java.util.function.Supplier;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.MobCategory;
import net.minecraft.world.entity.SpawnPlacementType;
import net.minecraft.world.entity.SpawnPlacements;
import net.minecraft.world.entity.ai.attributes.AttributeSupplier;
import net.minecraft.world.level.levelgen.Heightmap;
import net.neoforged.neoforge.event.entity.RegisterSpawnPlacementsEvent;

/**
 * Loader seam EntityTypes (ADR 0159 D3; B1408), NeoForge: a project mob type's builder with its default attributes and
 * natural spawn placement. Vanilla's builder carries neither, so the builder is remembered until {@link #built} names
 * the type it built, and the attributes and the placement go to NeoForge's attribute creation and spawn placement
 * events, which come after the registration pass.
 */
public final class EntityTypes {
    private EntityTypes() {}

    private static final Map<EntityType.Builder<?>, Pending<?>> PENDING = new IdentityHashMap<>();

    private record Pending<T extends Mob>(Supplier<AttributeSupplier.Builder> attributes, SpawnPlacementType placement,
            Heightmap.Types heightmap, SpawnPlacements.SpawnPredicate<T> rule) {}

    /** A mob type builder of {@code category} whose mobs get {@code attributes} and spawn by {@code placement} and {@code rule}. */
    public static <T extends Mob> EntityType.Builder<T> mob(EntityType.EntityFactory<T> factory, MobCategory category,
            Supplier<AttributeSupplier.Builder> attributes, SpawnPlacementType placement, Heightmap.Types heightmap,
            SpawnPlacements.SpawnPredicate<T> rule) {
        EntityType.Builder<T> builder = EntityType.Builder.of(factory, category);
        synchronized (PENDING) {
            PENDING.put(builder, new Pending<>(attributes, placement, heightmap, rule));
        }
        return builder;
    }

    /** The type {@code builder} built: its attributes and spawn placement are given to NeoForge's events. */
    @SuppressWarnings("unchecked")
    public static <T extends Mob> void built(EntityType.Builder<T> builder, EntityType<T> type) {
        Pending<T> pending;
        synchronized (PENDING) {
            pending = (Pending<T>) PENDING.remove(builder);
        }
        if (pending == null) {
            return;
        }
        ModEvents.attributes().add(event -> event.put(type, pending.attributes().get().build()));
        ModEvents.spawnPlacements().add(event -> event.register(type, pending.placement(), pending.heightmap(), pending.rule(),
                RegisterSpawnPlacementsEvent.Operation.REPLACE));
    }
}
