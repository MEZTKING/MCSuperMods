package dev.mcsupermods.runtime.registry.boat;

import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.vehicle.boat.AbstractBoat;
import net.minecraft.world.item.BoatItem;

/**
 * Version seam (ADR 0038 D2; B1211): vanilla's {@link BoatItem} for a boat type. 26.3: the type is the constructor's
 * first argument.
 */
public class VersionedBoatItem extends BoatItem {
    public VersionedBoatItem(EntityType<? extends AbstractBoat> boat, Properties properties) {
        super(boat, properties);
    }
}
