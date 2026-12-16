package dev.mcsupermods.runtime.gametest;

import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.EntityTypes;
import net.minecraft.world.entity.LightningBolt;
import net.minecraft.world.entity.Marker;
import net.minecraft.world.entity.animal.chicken.Chicken;
import net.minecraft.world.entity.animal.cow.Cow;
import net.minecraft.world.entity.animal.equine.Horse;
import net.minecraft.world.entity.animal.fox.Fox;
import net.minecraft.world.entity.animal.pig.Pig;
import net.minecraft.world.entity.animal.sheep.Sheep;
import net.minecraft.world.entity.animal.wolf.Wolf;
import net.minecraft.world.entity.decoration.ArmorStand;
import net.minecraft.world.entity.item.ItemEntity;
import net.minecraft.world.entity.item.PrimedTnt;
import net.minecraft.world.entity.monster.Creeper;
import net.minecraft.world.entity.monster.breeze.Breeze;
import net.minecraft.world.entity.monster.illager.Vindicator;
import net.minecraft.world.entity.monster.zombie.Husk;
import net.minecraft.world.entity.monster.zombie.Zombie;
import net.minecraft.world.entity.monster.zombie.ZombieVillager;
import net.minecraft.world.entity.npc.villager.Villager;
import net.minecraft.world.entity.projectile.arrow.Arrow;
import net.minecraft.world.entity.vehicle.boat.Boat;
import net.minecraft.world.entity.vehicle.boat.ChestBoat;
import net.minecraft.world.entity.vehicle.boat.ChestRaft;
import net.minecraft.world.entity.vehicle.boat.Raft;
import net.minecraft.world.entity.vehicle.minecart.Minecart;

/**
 * Version seam for the GameTests (ADR 0038 D2, ADR 0158 D8; B1395): vanilla's entity types the tests name. 26.x: the
 * constants are on {@link EntityTypes}. Add a constant here, on every version, when a test needs another.
 */
final class TestEntityTypes {
    private TestEntityTypes() {}

    static final EntityType<ArmorStand> ARMOR_STAND = EntityTypes.ARMOR_STAND;
    static final EntityType<Arrow> ARROW = EntityTypes.ARROW;
    static final EntityType<ChestRaft> BAMBOO_CHEST_RAFT = EntityTypes.BAMBOO_CHEST_RAFT;
    static final EntityType<Raft> BAMBOO_RAFT = EntityTypes.BAMBOO_RAFT;
    static final EntityType<Breeze> BREEZE = EntityTypes.BREEZE;
    static final EntityType<Chicken> CHICKEN = EntityTypes.CHICKEN;
    static final EntityType<Cow> COW = EntityTypes.COW;
    static final EntityType<Creeper> CREEPER = EntityTypes.CREEPER;
    static final EntityType<Fox> FOX = EntityTypes.FOX;
    static final EntityType<Horse> HORSE = EntityTypes.HORSE;
    static final EntityType<Husk> HUSK = EntityTypes.HUSK;
    static final EntityType<ItemEntity> ITEM = EntityTypes.ITEM;
    static final EntityType<LightningBolt> LIGHTNING_BOLT = EntityTypes.LIGHTNING_BOLT;
    static final EntityType<Marker> MARKER = EntityTypes.MARKER;
    static final EntityType<Minecart> MINECART = EntityTypes.MINECART;
    static final EntityType<Boat> OAK_BOAT = EntityTypes.OAK_BOAT;
    static final EntityType<ChestBoat> OAK_CHEST_BOAT = EntityTypes.OAK_CHEST_BOAT;
    static final EntityType<Pig> PIG = EntityTypes.PIG;
    static final EntityType<Sheep> SHEEP = EntityTypes.SHEEP;
    static final EntityType<PrimedTnt> TNT = EntityTypes.TNT;
    static final EntityType<Villager> VILLAGER = EntityTypes.VILLAGER;
    static final EntityType<Vindicator> VINDICATOR = EntityTypes.VINDICATOR;
    static final EntityType<Wolf> WOLF = EntityTypes.WOLF;
    static final EntityType<Zombie> ZOMBIE = EntityTypes.ZOMBIE;
    static final EntityType<ZombieVillager> ZOMBIE_VILLAGER = EntityTypes.ZOMBIE_VILLAGER;
}
