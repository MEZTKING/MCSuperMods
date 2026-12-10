package dev.mcsupermods.runtime.registry;

import net.minecraft.world.item.ProjectileItem;

/**
 * Version seam (ADR 0038 D2; B1211): a throwable a dispenser shoots. 26.4 (the release): the item's
 * {@code dispense_behavior} component holds the power ({@link Dispensing#projectile}); the item only makes the
 * projectile ({@link ProjectileItem#asProjectile}).
 */
public interface DispensedProjectile extends ProjectileItem {
    /** The power a dispenser throws the item with. */
    float dispensePower();
}
