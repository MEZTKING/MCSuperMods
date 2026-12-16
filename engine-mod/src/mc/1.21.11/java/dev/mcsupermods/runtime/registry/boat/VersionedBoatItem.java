package dev.mcsupermods.runtime.registry.boat;

import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.vehicle.boat.AbstractBoat;
import net.minecraft.world.item.BoatItem;

/**
 * Version seam (ADR 0038 D2; B1211): vanilla's {@link BoatItem} for a boat type. 26.3: the type is the constructor's
 * first argument.
 *
 * <p>1.21.11 (ADR 0158 D8): 26.3's file unchanged, which compiles against 1.21.11 as Loom maps it; the in-game check is
 * B1395's. Where this note names 26.3, 1.21.11 is meant to behave the same.
 */
public class VersionedBoatItem extends BoatItem {
    public VersionedBoatItem(EntityType<? extends AbstractBoat> boat, Properties properties) {
        super(boat, properties);
    }
}
