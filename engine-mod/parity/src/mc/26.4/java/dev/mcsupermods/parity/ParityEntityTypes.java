package dev.mcsupermods.parity;

import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.EntityTypes;
import net.minecraft.world.entity.LightningBolt;
import net.minecraft.world.entity.Marker;
import net.minecraft.world.entity.animal.cow.Cow;
import net.minecraft.world.entity.animal.equine.Horse;
import net.minecraft.world.entity.animal.fish.Cod;
import net.minecraft.world.entity.animal.golem.IronGolem;
import net.minecraft.world.entity.animal.pig.Pig;
import net.minecraft.world.entity.animal.wolf.Wolf;
import net.minecraft.world.entity.decoration.ArmorStand;
import net.minecraft.world.entity.item.ItemEntity;
import net.minecraft.world.entity.monster.Creeper;
import net.minecraft.world.entity.monster.breeze.Breeze;
import net.minecraft.world.entity.monster.illager.Vindicator;
import net.minecraft.world.entity.monster.zombie.Zombie;
import net.minecraft.world.entity.npc.villager.Villager;

/**
 * Version seam of the parity GameTests (ADR 0038 D2, ADR 0158 D8; B1383): vanilla's entity types the tests name. 26.x: the constants are on {@link EntityTypes}.
 * Add a constant here, on every version, when a test needs another.
 */
final class ParityEntityTypes {
    private ParityEntityTypes() {}

    static final EntityType<ArmorStand> ARMOR_STAND = EntityTypes.ARMOR_STAND;
    static final EntityType<Breeze> BREEZE = EntityTypes.BREEZE;
    static final EntityType<Cod> COD = EntityTypes.COD;
    static final EntityType<Cow> COW = EntityTypes.COW;
    static final EntityType<Creeper> CREEPER = EntityTypes.CREEPER;
    static final EntityType<Horse> HORSE = EntityTypes.HORSE;
    static final EntityType<IronGolem> IRON_GOLEM = EntityTypes.IRON_GOLEM;
    static final EntityType<ItemEntity> ITEM = EntityTypes.ITEM;
    static final EntityType<LightningBolt> LIGHTNING_BOLT = EntityTypes.LIGHTNING_BOLT;
    static final EntityType<Marker> MARKER = EntityTypes.MARKER;
    static final EntityType<Pig> PIG = EntityTypes.PIG;
    static final EntityType<Villager> VILLAGER = EntityTypes.VILLAGER;
    static final EntityType<Vindicator> VINDICATOR = EntityTypes.VINDICATOR;
    static final EntityType<Wolf> WOLF = EntityTypes.WOLF;
    static final EntityType<Zombie> ZOMBIE = EntityTypes.ZOMBIE;
}
