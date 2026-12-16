package dev.mcsupermods.runtime.events;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.entity.Entity;
import net.neoforged.bus.api.EventPriority;
import net.neoforged.neoforge.common.NeoForge;
import net.neoforged.neoforge.event.entity.EntityJoinLevelEvent;
import net.neoforged.neoforge.event.entity.EntityTravelToDimensionEvent;
import net.neoforged.neoforge.event.entity.player.PlayerEvent;

/**
 * A player or another entity that moved to another level (dimension), NeoForge (ADR 0159 D3; B1408): the player's own
 * {@code PlayerChangedDimensionEvent} (the same player object, as on Fabric); for another entity NeoForge has only the
 * travel event before the move, so it is matched by UUID with the copy that joins the destination level.
 */
public final class LevelChangeEvents {
    private LevelChangeEvents() {}

    /** A player moved from {@code origin} to {@code destination}. */
    @FunctionalInterface
    public interface AfterPlayer {
        void changed(ServerPlayer player, ServerLevel origin, ServerLevel destination);
    }

    /** An entity other than a player moved: {@code to} is its copy in {@code destination}. */
    @FunctionalInterface
    public interface AfterEntity {
        void changed(Entity from, Entity to, ServerLevel origin, ServerLevel destination);
    }

    /** Calls {@code listener} after a player moved to another level. */
    public static void afterPlayer(AfterPlayer listener) {
        NeoForge.EVENT_BUS.addListener(PlayerEvent.PlayerChangedDimensionEvent.class, event -> {
            if (event.getEntity() instanceof ServerPlayer player) {
                MinecraftServer server = player.level().getServer();
                ServerLevel origin = server.getLevel(event.getFrom());
                ServerLevel destination = server.getLevel(event.getTo());
                if (origin != null && destination != null) {
                    listener.changed(player, origin, destination);
                }
            }
        });
    }

    /** Calls {@code listener} after an entity other than a player moved to another level. */
    public static void afterEntity(AfterEntity listener) {
        Map<UUID, Entity> travelling = new HashMap<>();
        NeoForge.EVENT_BUS.addListener(EventPriority.LOWEST, false, EntityTravelToDimensionEvent.class, event -> {
            if (!(event.getEntity() instanceof ServerPlayer) && event.getEntity().level() instanceof ServerLevel) {
                travelling.put(event.getEntity().getUUID(), event.getEntity());
            }
        });
        NeoForge.EVENT_BUS.addListener(EventPriority.LOWEST, false, EntityJoinLevelEvent.class, event -> {
            if (travelling.isEmpty() || !(event.getLevel() instanceof ServerLevel destination)) {
                return;
            }
            Entity from = travelling.remove(event.getEntity().getUUID());
            if (from != null && from != event.getEntity() && from.level() instanceof ServerLevel origin) {
                listener.changed(from, event.getEntity(), origin, destination);
            }
        });
    }
}
