package dev.mcsupermods.runtime.events;

import net.fabricmc.fabric.api.entity.event.v1.ServerEntityWorldChangeEvents;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.entity.Entity;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): Fabric's events for a player or another entity that moved to another level
 * (dimension), renamed between versions. 1.21.11 (Fabric API 0.141.7+1.21.11):
 * {@code ServerEntityWorldChangeEvents.AFTER_PLAYER_CHANGE_WORLD} and {@code AFTER_ENTITY_CHANGE_WORLD}, with the same
 * arguments (checked with {@code javap}, 2026-12-16).
 */
public final class LevelChangeEvents {
    private LevelChangeEvents() {}

    /** A player moved from {@code origin} to {@code destination}. */
    @FunctionalInterface
    public interface AfterPlayer {
        void changed(ServerPlayer player, ServerLevel origin, ServerLevel destination);
    }

    /** An entity other than a player moved: {@code to} is the new entity in {@code destination}. */
    @FunctionalInterface
    public interface AfterEntity {
        void changed(Entity from, Entity to, ServerLevel origin, ServerLevel destination);
    }

    public static void afterPlayer(AfterPlayer listener) {
        ServerEntityWorldChangeEvents.AFTER_PLAYER_CHANGE_WORLD.register(listener::changed);
    }

    public static void afterEntity(AfterEntity listener) {
        ServerEntityWorldChangeEvents.AFTER_ENTITY_CHANGE_WORLD.register(listener::changed);
    }
}
