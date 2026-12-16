package dev.mcsupermods.parity;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;
import net.minecraft.network.chat.ChatType;
import net.minecraft.network.chat.Component;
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
import net.neoforged.neoforge.common.CommonHooks;
import net.neoforged.neoforge.common.NeoForge;
import net.neoforged.neoforge.event.entity.player.PlayerInteractEvent;
import net.neoforged.neoforge.event.tick.ServerTickEvent;

/**
 * Loader seam of the parity GameTests (ADR 0159 D4; B1413): the loader's events a test listens to or fires by hand.
 * NeoForge: the events on NeoForge's game bus; NeoForge has no command message event, so the parity mod's own Mixin
 * ({@code mixin/ParityCommandMessageMixin}) hands the message over at the call where Fabric API fires its event.
 */
public final class ParityEvents {
    private static final List<Consumer<String>> COMMAND_MESSAGES = new ArrayList<>();

    private ParityEvents() {}

    /** Runs {@code listener} at the start of every server tick. */
    static void onServerTickStart(Consumer<MinecraftServer> listener) {
        NeoForge.EVENT_BUS.addListener(ServerTickEvent.Pre.class, event -> listener.accept(event.getServer()));
    }

    /** Runs {@code listener} at the end of every server tick. */
    static void onServerTickEnd(Consumer<MinecraftServer> listener) {
        NeoForge.EVENT_BUS.addListener(ServerTickEvent.Post.class, event -> listener.accept(event.getServer()));
    }

    /** Hands {@code listener} the decorated text of every command chat message ({@code /say} and the like) broadcast. */
    static synchronized void onCommandMessage(Consumer<String> listener) {
        COMMAND_MESSAGES.add(listener);
    }

    /** Called by the Mixin as a command chat message is broadcast. */
    public static synchronized void commandMessage(String text) {
        for (Consumer<String> listener : COMMAND_MESSAGES) {
            listener.accept(text);
        }
    }

    /**
     * The loader's use-entity event, which fires from the network handler a mock player cannot drive: the result a
     * listener ended the use with, or {@link InteractionResult#PASS}. The event's constructor differs by
     * version ({@code ParityEventsVersion} in src/loader/neoforge/mc/&lt;mc&gt;/java).
     */
    static InteractionResult useEntity(Player player, Level level, InteractionHand hand, Entity entity, EntityHitResult hit) {
        PlayerInteractEvent.EntityInteract event = NeoForge.EVENT_BUS.post(ParityEventsVersion.entityInteract(player, hand, entity, hit));
        return event.isCanceled() ? event.getCancellationResult() : InteractionResult.PASS;
    }

    /**
     * A chat message from {@code sender} as the network handler passes it on, which the loader's chat event sees:
     * NeoForge's fires when the server takes the message from the player's connection, before the broadcast, which a
     * cancelled event stops (the runtime's own GameTests do the same, B1410).
     */
    static void chat(PlayerList players, ServerPlayer sender, String text) {
        Component shown = CommonHooks.onServerChatSubmittedEvent(sender, text, Component.literal(text));
        if (shown != null) {
            players.broadcastChatMessage(PlayerChatMessage.system(text), sender, ChatType.bind(ChatType.CHAT, sender));
        }
    }
}
