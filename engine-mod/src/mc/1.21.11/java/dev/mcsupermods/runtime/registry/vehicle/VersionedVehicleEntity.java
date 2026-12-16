package dev.mcsupermods.runtime.registry.vehicle;

import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.InterpolationHandler;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.entity.vehicle.VehicleEntity;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.Level;

/**
 * Version seam (ADR 0038 D2, ADR 0090 D1, ADR 0158 D8): vanilla's {@link VehicleEntity}, which {@link MsmVehicle} extends,
 * with the members that differ between versions turned into version-free hooks. 1.21.11 (checked with {@code javap},
 * 2026-12-16): an entity has no interpolation handler unless it answers {@code getInterpolation()} with its own, as
 * vanilla's boats do (a linear one of {@link MsmVehicle#INTERPOLATION_STEPS}), and a use passes no spot.
 */
public abstract class VersionedVehicleEntity extends VehicleEntity {
    private final InterpolationHandler interpolation = new InterpolationHandler(this, MsmVehicle.INTERPOLATION_STEPS);

    protected VersionedVehicleEntity(EntityType<?> type, Level level) {
        super(type, level);
    }

    /** What a player's use of the vehicle with {@code hand} does. */
    protected abstract InteractionResult use(Player player, InteractionHand hand);

    @Override
    public final InteractionResult interact(Player player, InteractionHand hand) {
        return use(player, hand);
    }

    @Override
    public InterpolationHandler getInterpolation() {
        return interpolation;
    }

    /** Applies what a spawning item stack carries (its name and entity data) to a vehicle placed from it. */
    public static <T extends VehicleEntity> void applyStackConfig(T vehicle, Level level, ItemStack stack, LivingEntity user) {
        EntityType.<T>createDefaultStackConfig(level, stack, user).accept(vehicle);
    }
}
