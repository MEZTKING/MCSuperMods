package dev.mcsupermods.runtime.registry.machine;

import net.minecraft.core.BlockPos;
import net.minecraft.core.component.DataComponents;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.component.CookingFuel;
import net.minecraft.world.level.block.entity.BaseContainerBlockEntity;
import net.minecraft.world.level.block.entity.BlockEntityType;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.storage.loot.providers.number.floats.ResolvableFloat;
import net.minecraft.world.level.storage.loot.providers.number.ints.ResolvableInt;

/**
 * Version seam (ADR 0038 D2, ADR 0075, ADR 0158 D8): vanilla's {@link BaseContainerBlockEntity}, which
 * {@link MsmMachineBlockEntity} extends, with how a fuel item burns. 26.x: the item's {@code minecraft:cooking_fuel}
 * component, its burn time and speed resolved in the block entity's loot context.
 */
public abstract class FuelledBlockEntity extends BaseContainerBlockEntity {
    protected FuelledBlockEntity(BlockEntityType<?> type, BlockPos pos, BlockState state) {
        super(type, pos, state);
    }

    /** How many ticks one {@code fuel} item burns; 0 or less for an item that is no fuel. */
    protected int fuelBurnTime(ServerLevel level, ItemStack fuel) {
        return ResolvableInt.getFromItem(fuel, DataComponents.COOKING_FUEL, CookingFuel::burnTime, getLootContext(level), 0);
    }

    /** How fast the machine works while {@code fuel} burns (1 is normal). */
    protected float fuelSpeed(ServerLevel level, ItemStack fuel) {
        return ResolvableFloat.getFromItem(fuel, DataComponents.COOKING_FUEL, CookingFuel::speedMultiplier,
                getLootContext(level), 1.0f);
    }
}
