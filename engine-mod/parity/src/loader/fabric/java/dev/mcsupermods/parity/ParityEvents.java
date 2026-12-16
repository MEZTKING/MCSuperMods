package dev.mcsupermods.parity;

import java.util.function.Consumer;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerTickEvents;
import net.fabricmc.fabric.api.event.player.UseEntityCallback;
import net.fabricmc.fabric.api.message.v1.ServerMessageEvents;
import net.minecraft.network.chat.ChatType;
import net.minecraft.network.chat.PlayerChatMessage;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.server.players.PlayerList;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.level.Level;
import net.minecraft.world.phys.EntityHitResult;

/**
 * Loader seam of the parity GameTests (ADR 0159 D4; B1413): the loader's events a test listens to or fires by hand.
 * Fabric: Fabric API's events, as the tests called them before the seam.
 */
final class ParityEvents {
    private ParityEvents() {}

    /** Runs {@code listener} at the start of every server tick. */
    static void onServerTickStart(Consumer<MinecraftServer> listener) {
        ServerTickEvents.START_SERVER_TICK.register(listener::accept);
    }

    /** Runs {@code listener} at the end of every server tick. */
    static void onServerTickEnd(Consumer<MinecraftServer> listener) {
        ServerTickEvents.END_SERVER_TICK.register(listener::accept);
    }

    /** Hands {@code listener} the decorated text of every command chat message ({@code /say} and the like) broadcast. */
    static void onCommandMessage(Consumer<String> listener) {
        ServerMessageEvents.COMMAND_MESSAGE.register((message, source, params) -> listener.accept(message.decoratedContent().getString()));
    }

    /**
     * The loader's use-entity event, which fires from the network handler a mock player cannot drive: the result a
     * listener ended the use with, or {@link InteractionResult#PASS}.
     */
    static InteractionResult useEntity(Player player, Level level, InteractionHand hand, Entity entity, EntityHitResult hit) {
        return UseEntityCallback.EVENT.invoker().interact(player, level, hand, entity, hit);
    }

    /**
     * A chat message from {@code sender} as the network handler passes it on, which the loader's chat event sees: Fabric
     * API's fires in the broadcast itself.
     */
    static void chat(PlayerList players, ServerPlayer sender, String text) {
        players.broadcastChatMessage(PlayerChatMessage.system(text), sender, ChatType.bind(ChatType.CHAT, sender));
    }
}
