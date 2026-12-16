package dev.mcsupermods.runtime.registry.machine;

import net.minecraft.core.BlockPos;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.block.entity.BaseContainerBlockEntity;
import net.minecraft.world.level.block.entity.BlockEntityType;
import net.minecraft.world.level.block.state.BlockState;

/**
 * Version seam (ADR 0038 D2, ADR 0075, ADR 0158 D8): vanilla's {@link BaseContainerBlockEntity}, which
 * {@link MsmMachineBlockEntity} extends, with how a fuel item burns. 1.21.11: the world's fuel table
 * ({@code Level.fuelValues()}), which has no speed, so every fuel burns at speed 1 (checked with {@code javap},
 * 2026-12-16).
 */
public abstract class FuelledBlockEntity extends BaseContainerBlockEntity {
    protected FuelledBlockEntity(BlockEntityType<?> type, BlockPos pos, BlockState state) {
        super(type, pos, state);
    }

    /** How many ticks one {@code fuel} item burns; 0 or less for an item that is no fuel. */
    protected int fuelBurnTime(ServerLevel level, ItemStack fuel) {
        return level.fuelValues().burnDuration(fuel);
    }

    /** How fast the machine works while {@code fuel} burns: always 1 here. */
    protected float fuelSpeed(ServerLevel level, ItemStack fuel) {
        return 1.0f;
    }
}
