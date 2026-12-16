package dev.mcsupermods.runtime.platform;

import java.util.function.BiConsumer;
import java.util.function.Consumer;
import net.fabricmc.fabric.api.entity.event.v1.ServerPlayerEvents;
import net.fabricmc.fabric.api.networking.v1.ServerPlayConnectionEvents;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerPlayer;

/**
 * Loader seam PlayerEvents (ADR 0159 D3), Fabric: a player joining, disconnecting, leaving and respawning, through
 * Fabric API's {@code ServerPlayConnectionEvents} and {@code ServerPlayerEvents}.
 */
public final class PlayerEvents {
    private PlayerEvents() {}

    /** A player respawned or came back from the End: {@code alive} when the old player did not die. */
    @FunctionalInterface
    public interface Respawned {
        void respawned(ServerPlayer oldPlayer, ServerPlayer newPlayer, boolean alive);
    }

    /** A player joined the server (their connection is ready for play). */
    public static void joined(BiConsumer<ServerPlayer, MinecraftServer> listener) {
        ServerPlayConnectionEvents.JOIN.register((handler, sender, server) -> listener.accept(handler.player, server));
    }

    /** A player's connection closed. */
    public static void disconnected(Consumer<ServerPlayer> listener) {
        ServerPlayConnectionEvents.DISCONNECT.register((handler, server) -> listener.accept(handler.player));
    }

    /** A player left the server (removed from the player list). */
    public static void left(Consumer<ServerPlayer> listener) {
        ServerPlayerEvents.LEAVE.register(listener::accept);
    }

    /** After a player respawned, as a new player object. */
    public static void respawned(Respawned listener) {
        ServerPlayerEvents.AFTER_RESPAWN.register(listener::respawned);
    }
}
