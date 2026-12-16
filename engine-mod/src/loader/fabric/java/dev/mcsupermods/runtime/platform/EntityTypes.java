package dev.mcsupermods.runtime.platform;

import dev.mcsupermods.runtime.registry.MobSpawnPlacement;
import java.util.function.Supplier;
import net.fabricmc.fabric.api.object.builder.v1.entity.FabricEntityType;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.MobCategory;
import net.minecraft.world.entity.SpawnPlacementType;
import net.minecraft.world.entity.SpawnPlacements;
import net.minecraft.world.entity.ai.attributes.AttributeSupplier;
import net.minecraft.world.level.levelgen.Heightmap;

/**
 * Loader seam EntityTypes (ADR 0159 D3), Fabric: a project mob type's builder with its default attributes and natural
 * spawn placement, through Fabric API's mob type builder; the placement call is the version seam
 * {@link MobSpawnPlacement}.
 */
public final class EntityTypes {
    private EntityTypes() {}

    /** A mob type builder of {@code category} whose mobs get {@code attributes} and spawn by {@code placement} and {@code rule}. */
    public static <T extends Mob> EntityType.Builder<T> mob(EntityType.EntityFactory<T> factory, MobCategory category,
            Supplier<AttributeSupplier.Builder> attributes, SpawnPlacementType placement, Heightmap.Types heightmap,
            SpawnPlacements.SpawnPredicate<T> rule) {
        return FabricEntityType.Builder.createMob(factory, category,
                mob -> MobSpawnPlacement.set(mob.defaultAttributes(attributes), placement, heightmap, rule));
    }

    /**
     * The type {@code builder} built (B1408): nothing to do on Fabric, whose mob type builder carries the attributes and
     * the spawn placement itself; NeoForge's seam hands them to its own events here.
     */
    public static <T extends Mob> void built(EntityType.Builder<T> builder, EntityType<T> type) {}
}
