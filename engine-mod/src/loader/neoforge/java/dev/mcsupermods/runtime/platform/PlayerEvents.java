package dev.mcsupermods.runtime.platform;

import java.util.function.BiConsumer;
import java.util.function.Consumer;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerPlayer;
import net.neoforged.bus.api.EventPriority;
import net.neoforged.neoforge.common.NeoForge;
import net.neoforged.neoforge.event.entity.player.PlayerEvent;

/**
 * Loader seam PlayerEvents (ADR 0159 D3; B1408), NeoForge: a player joining, disconnecting, leaving and respawning,
 * through NeoForge's player events. NeoForge has one event for a player going ({@code PlayerLoggedOutEvent}, as the
 * player list removes them), which serves both Fabric's connection closing and Fabric's leaving.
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
        NeoForge.EVENT_BUS.addListener(PlayerEvent.PlayerLoggedInEvent.class, event -> {
            if (event.getEntity() instanceof ServerPlayer player) {
                listener.accept(player, player.level().getServer());
            }
        });
    }

    /** A player's connection closed. */
    public static void disconnected(Consumer<ServerPlayer> listener) {
        left(listener);
    }

    /** A player left the server (removed from the player list). */
    public static void left(Consumer<ServerPlayer> listener) {
        NeoForge.EVENT_BUS.addListener(PlayerEvent.PlayerLoggedOutEvent.class, event -> {
            if (event.getEntity() instanceof ServerPlayer player) {
                listener.accept(player);
            }
        });
    }

    /** After a player respawned, as a new player object. */
    public static void respawned(Respawned listener) {
        Respawns.listen(listener);
    }

    /**
     * Fabric's {@code AFTER_RESPAWN} gives the old and the new player: NeoForge's clone event (old to new) is kept by the
     * player's UUID until the respawn event of the same new player (by identity), which then calls the listeners. Not keyed
     * by the player: an entity's equality and hash are its network id, which the player list copies from the old player to
     * the new one after the clone event.
     */
    static final class Respawns {
        private Respawns() {}

        private static final java.util.Map<java.util.UUID, PlayerEvent.Clone> CLONES = new java.util.HashMap<>();
        private static boolean installed;

        static synchronized void listen(Respawned listener) {
            if (!installed) {
                installed = true;
                NeoForge.EVENT_BUS.addListener(PlayerEvent.Clone.class, event -> {
                    synchronized (Respawns.class) {
                        CLONES.put(event.getEntity().getUUID(), event);
                    }
                });
                // The last respawn listener has read the clone by then; a clone with no respawn goes with the player.
                NeoForge.EVENT_BUS.addListener(EventPriority.LOWEST, false, PlayerEvent.PlayerRespawnEvent.class, event -> {
                    synchronized (Respawns.class) {
                        CLONES.remove(event.getEntity().getUUID());
                    }
                });
                NeoForge.EVENT_BUS.addListener(PlayerEvent.PlayerLoggedOutEvent.class, event -> {
                    synchronized (Respawns.class) {
                        CLONES.remove(event.getEntity().getUUID());
                    }
                });
            }
            NeoForge.EVENT_BUS.addListener(PlayerEvent.PlayerRespawnEvent.class, event -> {
                // The events' players are Player on 26.3 and ServerPlayer on 26.4: the patterns compile on both.
                if (!(event.getEntity() instanceof ServerPlayer player)) {
                    return;
                }
                PlayerEvent.Clone clone;
                synchronized (Respawns.class) {
                    clone = CLONES.get(player.getUUID());
                }
                if (clone != null && clone.getEntity() != player) {
                    clone = null;
                }
                ServerPlayer old = clone != null && clone.getOriginal() instanceof ServerPlayer original ? original : player;
                boolean alive = clone == null ? event.isEndConquered() : !clone.isWasDeath();
                listener.respawned(old, player, alive);
            });
        }
    }
}
