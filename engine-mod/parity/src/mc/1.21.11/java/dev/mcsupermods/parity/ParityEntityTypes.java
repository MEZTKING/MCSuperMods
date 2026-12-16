package dev.mcsupermods.parity;

import net.minecraft.world.entity.EntityType;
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
 * Version seam of the parity GameTests (ADR 0038 D2, ADR 0158 D8; B1383): vanilla's entity types the tests name. 1.21.11: the constants are on {@link EntityType} itself.
 * Add a constant here, on every version, when a test needs another.
 */
final class ParityEntityTypes {
    private ParityEntityTypes() {}

    static final EntityType<ArmorStand> ARMOR_STAND = EntityType.ARMOR_STAND;
    static final EntityType<Breeze> BREEZE = EntityType.BREEZE;
    static final EntityType<Cod> COD = EntityType.COD;
    static final EntityType<Cow> COW = EntityType.COW;
    static final EntityType<Creeper> CREEPER = EntityType.CREEPER;
    static final EntityType<Horse> HORSE = EntityType.HORSE;
    static final EntityType<IronGolem> IRON_GOLEM = EntityType.IRON_GOLEM;
    static final EntityType<ItemEntity> ITEM = EntityType.ITEM;
    static final EntityType<LightningBolt> LIGHTNING_BOLT = EntityType.LIGHTNING_BOLT;
    static final EntityType<Marker> MARKER = EntityType.MARKER;
    static final EntityType<Pig> PIG = EntityType.PIG;
    static final EntityType<Villager> VILLAGER = EntityType.VILLAGER;
    static final EntityType<Vindicator> VINDICATOR = EntityType.VINDICATOR;
    static final EntityType<Wolf> WOLF = EntityType.WOLF;
    static final EntityType<Zombie> ZOMBIE = EntityType.ZOMBIE;
}
