package dev.mcsupermods.runtime.gametest;

import java.util.List;
import net.minecraft.core.BlockPos;
import net.minecraft.network.chat.ChatType;
import net.minecraft.network.chat.Component;
import net.minecraft.network.chat.PlayerChatMessage;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.server.players.PlayerList;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.damagesource.DamageSource;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.level.Level;
import net.minecraft.world.phys.EntityHitResult;
import net.neoforged.neoforge.common.CommonHooks;
import net.neoforged.neoforge.common.NeoForge;
import net.neoforged.neoforge.event.entity.living.LivingDeathEvent;
import net.neoforged.neoforge.event.entity.player.PlayerInteractEvent;

/**
 * Loader seam of the GameTests (ADR 0159 D4; B1410): the loader's events a test fires by hand where a mock player cannot
 * reach the code that fires them. NeoForge: the events posted on NeoForge's game bus.
 */
final class TestEvents {
    private TestEvents() {}

    /** The loader's after-death event for {@code entity}, as vanilla's death fires it. */
    static void died(LivingEntity entity, DamageSource source) {
        NeoForge.EVENT_BUS.post(new LivingDeathEvent(entity, source));
    }

    /**
     * The loader's use-entity event, which fires from the network handler a mock player cannot drive: the result a
     * listener ended the use with, or {@link InteractionResult#PASS}.
     */
    static InteractionResult useEntity(Player player, Level level, InteractionHand hand, Entity entity, EntityHitResult hit) {
        PlayerInteractEvent.EntityInteract event = NeoForge.EVENT_BUS.post(TestEventsVersion.entityInteract(player, hand, entity, hit));
        return event.isCanceled() ? event.getCancellationResult() : InteractionResult.PASS;
    }

    /**
     * A chat message from {@code sender} as the loader's chat event sees it: NeoForge's fires when the server takes the
     * message from the player's connection, before the broadcast, which a cancelled event stops.
     */
    static void chat(PlayerList players, ServerPlayer sender, String text) {
        Component shown = CommonHooks.onServerChatSubmittedEvent(sender, text, Component.literal(text));
        if (shown != null) {
            players.broadcastChatMessage(PlayerChatMessage.system(text), sender, ChatType.bind(ChatType.CHAT, sender));
        }
    }

    /** The block updates the loader sends after a cancelled break at {@code pos}: by NeoForge's version. */
    static List<String> cancelledBreakUpdates(BlockPos pos) {
        return TestEventsVersion.cancelledBreakUpdates(pos);
    }
}
