package dev.mcsupermods.runtime.registry;

import net.fabricmc.fabric.api.object.builder.v1.entity.FabricEntityType;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.SpawnPlacementType;
import net.minecraft.world.entity.SpawnPlacements;
import net.minecraft.world.level.levelgen.Heightmap;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): a project mob type's natural spawn placement on Fabric's mob type builder.
 * 26.x: {@code FabricEntityType.Builder.Mob.spawnPlacement}.
 */
public final class MobSpawnPlacement {
    private MobSpawnPlacement() {}

    public static <T extends Mob> FabricEntityType.Builder.Mob<T> set(FabricEntityType.Builder.Mob<T> mob, SpawnPlacementType placement,
            Heightmap.Types heightmap, SpawnPlacements.SpawnPredicate<T> rule) {
        return mob.spawnPlacement(placement, heightmap, rule);
    }
}
