package dev.mcsupermods.runtime.registry.vehicle;

import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.InterpolationHandler;
import net.minecraft.world.entity.LinearInterpolationHandler;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.entity.vehicle.VehicleEntity;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.Level;
import net.minecraft.world.phys.Vec3;

/**
 * Version seam (ADR 0038 D2, ADR 0090 D1, ADR 0158 D8): vanilla's {@link VehicleEntity}, which {@link MsmVehicle} extends,
 * with the members that differ between versions turned into version-free hooks. 26.x: the entity makes its
 * interpolation handler ({@code createInterpolationHandler}, a linear one of {@link MsmVehicle#INTERPOLATION_STEPS}), and
 * a use passes the spot that was clicked, which the vehicle does not need.
 */
public abstract class VersionedVehicleEntity extends VehicleEntity {
    protected VersionedVehicleEntity(EntityType<?> type, Level level) {
        super(type, level);
    }

    /** What a player's use of the vehicle with {@code hand} does. */
    protected abstract InteractionResult use(Player player, InteractionHand hand);

    @Override
    public final InteractionResult interact(Player player, InteractionHand hand, Vec3 location) {
        return use(player, hand);
    }

    @Override
    protected InterpolationHandler createInterpolationHandler() {
        return LinearInterpolationHandler.create(this, MsmVehicle.INTERPOLATION_STEPS);
    }

    /** Applies what a spawning item stack carries (its name and entity data) to a vehicle placed from it. */
    public static <T extends VehicleEntity> void applyStackConfig(T vehicle, Level level, ItemStack stack, LivingEntity user) {
        EntityType.<T>createDefaultStackConfig(level, stack, user).apply(vehicle);
    }
}
