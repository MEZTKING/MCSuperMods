package dev.mcsupermods.runtime.gametest;

import net.fabricmc.fabric.api.entity.event.v1.ServerLivingEntityEvents;
import net.fabricmc.fabric.api.event.player.UseEntityCallback;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.damagesource.DamageSource;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.level.Level;
import net.minecraft.world.phys.EntityHitResult;

/**
 * Loader seam of the GameTests (ADR 0159 D4; B1405): the loader's events a test fires by hand where a mock player cannot
 * reach the code that fires them. Fabric: the invokers of Fabric API's events.
 */
final class TestEvents {
    private TestEvents() {}

    /** The loader's after-death event for {@code entity}, as vanilla's death fires it. */
    static void died(LivingEntity entity, DamageSource source) {
        ServerLivingEntityEvents.AFTER_DEATH.invoker().afterDeath(entity, source);
    }

    /** The loader's use-entity event, which fires from the network handler a mock player cannot drive. */
    static InteractionResult useEntity(Player player, Level level, InteractionHand hand, Entity entity, EntityHitResult hit) {
        return UseEntityCallback.EVENT.invoker().interact(player, level, hand, entity, hit);
    }
}
