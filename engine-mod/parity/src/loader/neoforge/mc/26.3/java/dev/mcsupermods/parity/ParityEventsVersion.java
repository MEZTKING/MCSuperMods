package dev.mcsupermods.parity;

import net.minecraft.world.InteractionHand;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.phys.EntityHitResult;
import net.neoforged.neoforge.event.entity.player.PlayerInteractEvent;

/**
 * What {@link ParityEvents} needs of NeoForge that differs by version (ADR 0159 D4), as the runtime's
 * {@code TestEventsVersion} does for its GameTests. 26.3: the use-entity event
 * takes the hit location.
 */
final class ParityEventsVersion {
    private ParityEventsVersion() {}

    /** NeoForge's use-entity event for {@code player} using {@code hand} on {@code entity} where {@code hit} says. */
    static PlayerInteractEvent.EntityInteract entityInteract(Player player, InteractionHand hand, Entity entity, EntityHitResult hit) {
        return new PlayerInteractEvent.EntityInteract(player, hand, entity, hit.getLocation());
    }
}
