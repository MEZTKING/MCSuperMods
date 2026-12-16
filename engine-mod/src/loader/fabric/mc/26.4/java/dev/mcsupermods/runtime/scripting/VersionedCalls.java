package dev.mcsupermods.runtime.scripting;

import java.util.UUID;
import java.util.stream.Stream;
import net.fabricmc.fabric.api.attachment.v1.AttachmentTarget;
import net.fabricmc.fabric.api.entity.event.v1.ServerEntityLevelChangeEvents;
import net.minecraft.network.chat.Component;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerBossEvent;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.BossEvent;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.component.BundleContents;
import net.minecraft.world.item.component.ItemContainerContents;
import net.minecraft.world.level.gamerules.GameRules;

/**
 * Version seam (ADR 0038 D2, ADR 0142 D10, ADR 0158 D8) of {@code scripting/}: the game's members the script API uses
 * whose names or shapes differ between versions. It lives in {@code scripting/}, which names nothing of the runtime
 * outside itself ({@code ScriptingClosureTest}), and an ejected Java project copies its target's version with the
 * script engine. 26.x: a boss bar takes its id; the weather and the game rules are the
 * server's ({@code MinecraftServer.getWeatherData()}, {@code getGameRules()}); a dimension keeps its own clock; stored
 * contents give their copies as {@code nonEmptyItemCopyStream()} and {@code itemCopies()}; Fabric's events of a move to
 * another level are {@code ServerEntityLevelChangeEvents}; {@code msm.storage} lives in the server's global attachments
 * (ADR 0062 D3 finding).
 */
public final class VersionedCalls {
    private VersionedCalls() {}

    /** A player moved to another level (dimension). */
    @FunctionalInterface
    public interface PlayerMoved {
        void moved(ServerPlayer player, ServerLevel origin, ServerLevel destination);
    }

    /** An entity other than a player moved: {@code to} is the new entity in {@code destination}. */
    @FunctionalInterface
    public interface EntityMoved {
        void moved(Entity from, Entity to, ServerLevel origin, ServerLevel destination);
    }

    /** A boss bar of a script's. */
    static ServerBossEvent bossEvent(Component name, BossEvent.BossBarColor colour, BossEvent.BossBarOverlay overlay) {
        return new ServerBossEvent(UUID.randomUUID(), name, colour, overlay);
    }

    /** Whether it rains (the weather every dimension with weather shows). */
    static boolean isRaining(ServerLevel level) {
        return server(level).getWeatherData().isRaining();
    }

    /** Whether it thunders. */
    static boolean isThundering(ServerLevel level) {
        return server(level).getWeatherData().isThundering();
    }

    /** Sets the weather as {@code /weather} does: clear for {@code clearTicks}, or rain or thunder for {@code weatherTicks}. */
    static void setWeather(ServerLevel level, int clearTicks, int weatherTicks, boolean raining, boolean thundering) {
        server(level).setWeatherParameters(clearTicks, weatherTicks, raining, thundering);
    }

    /** The game rules every world of {@code server} shares. */
    static GameRules gameRules(MinecraftServer server) {
        return server.getGameRules();
    }

    /** The dimension's clock, or the Overworld's when its type names none, in ticks (not wrapped to a day). */
    static long clockTicks(ServerLevel level) {
        return level.dimensionType().defaultClock().isPresent() ? level.getDefaultClockTime() : level.getOverworldClockTime();
    }

    /** Copies of the items {@code contents} holds, empty slots left out. */
    static Stream<ItemStack> containerItems(ItemContainerContents contents) {
        return contents.nonEmptyItemCopyStream();
    }

    /** Copies of the items a bundle holds. */
    static Stream<ItemStack> bundleItems(BundleContents contents) {
        return contents.itemCopies();
    }

    /** Calls {@code listener} after a player moved to another level. */
    static void afterPlayerChangedLevel(PlayerMoved listener) {
        ServerEntityLevelChangeEvents.AFTER_PLAYER_CHANGE_LEVEL.register(listener::moved);
    }

    /** Calls {@code listener} after an entity other than a player moved to another level. */
    static void afterEntityChangedLevel(EntityMoved listener) {
        ServerEntityLevelChangeEvents.AFTER_ENTITY_CHANGE_LEVEL.register(listener::moved);
    }

    /** Where {@code msm.storage} lives. */
    static AttachmentTarget storage(MinecraftServer server) {
        return server.globalAttachments();
    }

    private static MinecraftServer server(ServerLevel level) {
        return level.getServer();
    }
}
