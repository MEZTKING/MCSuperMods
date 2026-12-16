package dev.mcsupermods.runtime.registry;

import net.minecraft.core.dispenser.BoatDispenseItemBehavior;
import net.minecraft.core.dispenser.DispenseItemBehavior;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.vehicle.boat.AbstractBoat;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.block.DispenserBlock;

/**
 * Version seam (ADR 0038 D2; B1211): what a dispenser does with the runtime's own items (boats, fluid buckets,
 * throwables) and the spawn egg's entity. 26.3: behaviours are registered per item in {@code DispenserBlock}'s map
 * after the item is registered; the item properties are left as they are.
 *
 * <p>1.21.11 (ADR 0158 D8): 26.3's file unchanged, which compiles against 1.21.11 as Loom maps it; the in-game check is
 * B1395's. Where this note names 26.3, 1.21.11 is meant to behave the same.
 */
public final class Dispensing {
    private Dispensing() {}

    /** A boat item's properties: unchanged ({@code VersionedBoatItem} hands the boat type to {@code BoatItem}). */
    public static Item.Properties boat(Item.Properties properties, EntityType<? extends AbstractBoat> boat) {
        return properties;
    }

    /** Vanilla's boat behaviour for a registered boat or chest boat item. */
    public static void registerBoat(Item item, EntityType<? extends AbstractBoat> boat) {
        DispenserBlock.registerBehavior(item, new BoatDispenseItemBehavior(boat));
    }

    /** Whether project buckets can dispense as vanilla's water bucket (its behaviour is registered by now). */
    public static boolean bucketsDispense() {
        return DispenserBlock.DISPENSER_REGISTRY.get(Items.WATER_BUCKET) != null;
    }

    /** A project bucket's properties: unchanged. */
    public static Item.Properties bucket(Item.Properties properties) {
        return properties;
    }

    /** Vanilla's water bucket behaviour for a registered project bucket, when it has one. */
    public static void registerBucket(Item bucket) {
        DispenseItemBehavior dispense = DispenserBlock.DISPENSER_REGISTRY.get(Items.WATER_BUCKET);
        if (dispense != null) {
            DispenserBlock.registerBehavior(bucket, dispense);
        }
    }

    /** A dispensable throwable's properties: unchanged ({@code DispensedProjectile} gives the power). */
    public static Item.Properties projectile(Item.Properties properties, float power) {
        return properties;
    }

    /** Vanilla's projectile behaviour for a registered dispensable throwable (ADR 0056 D3, through ProjectileItem). */
    public static void registerProjectile(Item item) {
        DispenserBlock.registerProjectileBehavior(item);
    }

    /** A spawn egg's properties for {@code type}. */
    public static Item.Properties spawnEgg(Item.Properties properties, EntityType<?> type) {
        return properties.spawnEgg(type);
    }
}
