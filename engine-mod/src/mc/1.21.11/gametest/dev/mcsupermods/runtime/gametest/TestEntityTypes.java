package dev.mcsupermods.runtime.gametest;

import net.minecraft.world.entity.EntityType;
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
 * Version seam for the GameTests (ADR 0038 D2, ADR 0158 D8; B1395): vanilla's entity types the tests name. 1.21.11: the
 * constants are on {@link EntityType} itself. Add a constant here, on every version, when a test needs another.
 */
final class TestEntityTypes {
    private TestEntityTypes() {}

    static final EntityType<ArmorStand> ARMOR_STAND = EntityType.ARMOR_STAND;
    static final EntityType<Arrow> ARROW = EntityType.ARROW;
    static final EntityType<ChestRaft> BAMBOO_CHEST_RAFT = EntityType.BAMBOO_CHEST_RAFT;
    static final EntityType<Raft> BAMBOO_RAFT = EntityType.BAMBOO_RAFT;
    static final EntityType<Breeze> BREEZE = EntityType.BREEZE;
    static final EntityType<Chicken> CHICKEN = EntityType.CHICKEN;
    static final EntityType<Cow> COW = EntityType.COW;
    static final EntityType<Creeper> CREEPER = EntityType.CREEPER;
    static final EntityType<Fox> FOX = EntityType.FOX;
    static final EntityType<Horse> HORSE = EntityType.HORSE;
    static final EntityType<Husk> HUSK = EntityType.HUSK;
    static final EntityType<ItemEntity> ITEM = EntityType.ITEM;
    static final EntityType<LightningBolt> LIGHTNING_BOLT = EntityType.LIGHTNING_BOLT;
    static final EntityType<Marker> MARKER = EntityType.MARKER;
    static final EntityType<Minecart> MINECART = EntityType.MINECART;
    static final EntityType<Boat> OAK_BOAT = EntityType.OAK_BOAT;
    static final EntityType<ChestBoat> OAK_CHEST_BOAT = EntityType.OAK_CHEST_BOAT;
    static final EntityType<Pig> PIG = EntityType.PIG;
    static final EntityType<Sheep> SHEEP = EntityType.SHEEP;
    static final EntityType<PrimedTnt> TNT = EntityType.TNT;
    static final EntityType<Villager> VILLAGER = EntityType.VILLAGER;
    static final EntityType<Vindicator> VINDICATOR = EntityType.VINDICATOR;
    static final EntityType<Wolf> WOLF = EntityType.WOLF;
    static final EntityType<Zombie> ZOMBIE = EntityType.ZOMBIE;
    static final EntityType<ZombieVillager> ZOMBIE_VILLAGER = EntityType.ZOMBIE_VILLAGER;
}
