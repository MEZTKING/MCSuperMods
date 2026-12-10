package dev.mcsupermods.runtime.registry;

import net.minecraft.world.item.ProjectileItem;

/**
 * Version seam (ADR 0038 D2; B1211): a throwable a dispenser shoots. 26.3: vanilla's projectile behaviour asks the item
 * for its dispense settings; these are the snowball's with the power of {@link #dispensePower}.
 */
public interface DispensedProjectile extends ProjectileItem {
    /** The power a dispenser throws the item with. */
    float dispensePower();

    @Override
    default DispenseConfig createDispenseConfig() {
        return DispenseConfig.builder().power(dispensePower()).build();
    }
}
