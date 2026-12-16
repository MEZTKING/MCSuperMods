package dev.mcsupermods.runtime.registry;

import net.minecraft.world.item.ProjectileItem;

/**
 * Version seam (ADR 0038 D2; B1211): a throwable a dispenser shoots. 26.3: vanilla's projectile behaviour asks the item
 * for its dispense settings; these are the snowball's with the power of {@link #dispensePower}.
 *
 * <p>1.21.11 (ADR 0158 D8): 26.3's file unchanged, which compiles against 1.21.11 as Loom maps it; the in-game check is
 * B1395's. Where this note names 26.3, 1.21.11 is meant to behave the same.
 */
public interface DispensedProjectile extends ProjectileItem {
    /** The power a dispenser throws the item with. */
    float dispensePower();

    @Override
    default DispenseConfig createDispenseConfig() {
        return DispenseConfig.builder().power(dispensePower()).build();
    }
}
