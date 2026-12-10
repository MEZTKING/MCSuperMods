package dev.mcsupermods.runtime.registry.boat;

import dev.mcsupermods.runtime.registry.Dispensing;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.vehicle.boat.AbstractBoat;
import net.minecraft.world.item.BoatItem;

/**
 * Version seam (ADR 0038 D2; B1211): vanilla's {@link BoatItem} for a boat type. 26.4 (the release): the type is in
 * the item properties ({@code Item.Properties.spawns}), with the dispenser's boat behaviour ({@link Dispensing#boat}).
 */
public class VersionedBoatItem extends BoatItem {
    public VersionedBoatItem(EntityType<? extends AbstractBoat> boat, Properties properties) {
        super(Dispensing.boat(properties, boat));
    }
}
