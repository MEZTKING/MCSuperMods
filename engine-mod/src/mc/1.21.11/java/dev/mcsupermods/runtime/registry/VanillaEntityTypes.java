package dev.mcsupermods.runtime.registry;

import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.animal.feline.Ocelot;
import net.minecraft.world.entity.animal.parrot.Parrot;
import net.minecraft.world.entity.vehicle.boat.Boat;
import net.minecraft.world.entity.vehicle.boat.ChestBoat;
import net.minecraft.world.entity.vehicle.boat.ChestRaft;
import net.minecraft.world.entity.vehicle.boat.Raft;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): vanilla's entity types the shared code names. 1.21.11: the constants are on
 * {@link EntityType} itself. Add a constant here, on every version, when the shared code needs another.
 */
public final class VanillaEntityTypes {
    private VanillaEntityTypes() {}

    public static final EntityType<Ocelot> OCELOT = EntityType.OCELOT;
    public static final EntityType<Parrot> PARROT = EntityType.PARROT;
    public static final EntityType<Boat> OAK_BOAT = EntityType.OAK_BOAT;
    public static final EntityType<ChestBoat> OAK_CHEST_BOAT = EntityType.OAK_CHEST_BOAT;
    public static final EntityType<Raft> BAMBOO_RAFT = EntityType.BAMBOO_RAFT;
    public static final EntityType<ChestRaft> BAMBOO_CHEST_RAFT = EntityType.BAMBOO_CHEST_RAFT;
}
