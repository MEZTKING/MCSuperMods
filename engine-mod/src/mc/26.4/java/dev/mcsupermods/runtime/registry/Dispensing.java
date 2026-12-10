package dev.mcsupermods.runtime.registry;

import java.util.List;
import net.minecraft.core.Holder;
import net.minecraft.core.component.DataComponents;
import net.minecraft.core.dispenser.DispenseBehavior;
import net.minecraft.core.dispenser.DispenseBehaviorIds;
import net.minecraft.core.dispenser.ShootProjectileDispenseBehavior;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.vehicle.boat.AbstractBoat;
import net.minecraft.world.item.Item;

/**
 * Version seam (ADR 0038 D2; B1211): what a dispenser does with the runtime's own items (boats, fluid buckets,
 * throwables) and the spawn egg's entity. 26.4 (the release of 2026-12-08): dispenser behaviours are data (the data pack
 * registry {@code dispense_behavior}) that an item names in its {@code dispense_behavior} component, so everything is
 * set on the item properties before the item is made, as vanilla's own items do ({@code Item.Properties.dispensed}),
 * and nothing is registered afterwards. A throwable's behaviour is written in place (vanilla's projectile behaviour with
 * the project's power), as vanilla's {@code default_projectile} has the snowball's power only.
 */
public final class Dispensing {
    private Dispensing() {}

    /** A boat item's properties: the boat type it places and vanilla's {@code minecraft:boat} behaviour. */
    public static Item.Properties boat(Item.Properties properties, EntityType<? extends AbstractBoat> boat) {
        return properties.spawns(boat).dispensed(DispenseBehaviorIds.BOAT);
    }

    /** Nothing to do: the boat's behaviour is in its properties ({@link #boat}). */
    public static void registerBoat(Item item, EntityType<? extends AbstractBoat> boat) {}

    /** Always: vanilla's {@code minecraft:filled_bucket} behaviour is data, there for every bucket. */
    public static boolean bucketsDispense() {
        return true;
    }

    /** A project bucket's properties: vanilla's {@code minecraft:filled_bucket} behaviour, as the water bucket's. */
    public static Item.Properties bucket(Item.Properties properties) {
        return properties.dispensed(DispenseBehaviorIds.FILLED_BUCKET);
    }

    /** Nothing to do: the bucket's behaviour is in its properties ({@link #bucket}). */
    public static void registerBucket(Item bucket) {}

    /** A dispensable throwable's properties: vanilla's projectile behaviour with the throw's {@code power}. */
    public static Item.Properties projectile(Item.Properties properties, float power) {
        List<DispenseBehavior> shoot = List.of(ShootProjectileDispenseBehavior.builder().power(power).build());
        return properties.component(DataComponents.DISPENSE_BEHAVIOR, Holder.direct(shoot));
    }

    /** Nothing to do: the throwable's behaviour is in its properties ({@link #projectile}). */
    public static void registerProjectile(Item item) {}

    /** A spawn egg's properties for {@code type}, with vanilla's {@code minecraft:spawn_egg} behaviour as vanilla's eggs. */
    public static Item.Properties spawnEgg(Item.Properties properties, EntityType<?> type) {
        return properties.spawns(type).dispensed(DispenseBehaviorIds.SPAWN_EGG);
    }
}
