package dev.mcsupermods.runtime.gametest;

import java.util.List;
import net.minecraft.core.BlockPos;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.phys.EntityHitResult;
import net.neoforged.neoforge.event.entity.player.PlayerInteractEvent;

/**
 * What {@link TestEvents} needs of NeoForge that differs by version (ADR 0159 D4; B1417). 26.4: the use-entity event
 * takes the hit location, and a cancelled break sends nothing more.
 */
final class TestEventsVersion {
    private TestEventsVersion() {}

    /** The block updates NeoForge sends after a cancelled break at {@code pos}: none. */
    static List<String> cancelledBreakUpdates(BlockPos pos) {
        return List.of();
    }

    /** NeoForge's use-entity event for {@code player} using {@code hand} on {@code entity} where {@code hit} says. */
    static PlayerInteractEvent.EntityInteract entityInteract(Player player, InteractionHand hand, Entity entity, EntityHitResult hit) {
        return new PlayerInteractEvent.EntityInteract(player, hand, entity, hit.getLocation());
    }
}
