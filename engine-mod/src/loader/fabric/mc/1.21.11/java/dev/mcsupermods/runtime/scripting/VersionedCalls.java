package dev.mcsupermods.runtime.scripting;

import java.util.stream.Stream;
import java.util.stream.StreamSupport;
import net.fabricmc.fabric.api.attachment.v1.AttachmentTarget;
import net.fabricmc.fabric.api.entity.event.v1.ServerEntityWorldChangeEvents;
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
 * script engine. 1.21.11 (checked with {@code javap}, 2026-12-16): a boss bar draws its own id;
 * the weather and the game rules are the Overworld's ({@code ServerLevel.setWeatherParameters},
 * {@code ServerLevel.getGameRules()}); every dimension reads the Overworld's day time; stored contents give their
 * copies as {@code nonEmptyItemsCopy()} and {@code itemCopyStream()}; Fabric's events of a move to another level are
 * {@code ServerEntityWorldChangeEvents}; there are no global attachments (Fabric API 0.141.7+1.21.11), so
 * {@code msm.storage} lives on the Overworld, which is saved with the world as well.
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
        return new ServerBossEvent(name, colour, overlay);
    }

    /** Whether it rains (the weather every dimension with weather shows). */
    static boolean isRaining(ServerLevel level) {
        return server(level).overworld().getLevelData().isRaining();
    }

    /** Whether it thunders. */
    static boolean isThundering(ServerLevel level) {
        return server(level).overworld().getLevelData().isThundering();
    }

    /** Sets the weather as {@code /weather} does: clear for {@code clearTicks}, or rain or thunder for {@code weatherTicks}. */
    static void setWeather(ServerLevel level, int clearTicks, int weatherTicks, boolean raining, boolean thundering) {
        server(level).overworld().setWeatherParameters(clearTicks, weatherTicks, raining, thundering);
    }

    /** The game rules every world of {@code server} shares. */
    static GameRules gameRules(MinecraftServer server) {
        return server.overworld().getGameRules();
    }

    /** The dimension's clock, or the Overworld's when its type names none, in ticks (not wrapped to a day). */
    static long clockTicks(ServerLevel level) {
        return level.getDayTime();
    }

    /** Copies of the items {@code contents} holds, empty slots left out. */
    static Stream<ItemStack> containerItems(ItemContainerContents contents) {
        return StreamSupport.stream(contents.nonEmptyItemsCopy().spliterator(), false);
    }

    /** Copies of the items a bundle holds. */
    static Stream<ItemStack> bundleItems(BundleContents contents) {
        return contents.itemCopyStream();
    }

    /** Calls {@code listener} after a player moved to another level. */
    static void afterPlayerChangedLevel(PlayerMoved listener) {
        ServerEntityWorldChangeEvents.AFTER_PLAYER_CHANGE_WORLD.register(listener::moved);
    }

    /** Calls {@code listener} after an entity other than a player moved to another level. */
    static void afterEntityChangedLevel(EntityMoved listener) {
        ServerEntityWorldChangeEvents.AFTER_ENTITY_CHANGE_WORLD.register(listener::moved);
    }

    /** Where {@code msm.storage} lives. */
    static AttachmentTarget storage(MinecraftServer server) {
        return server.overworld();
    }

    private static MinecraftServer server(ServerLevel level) {
        return level.getServer();
    }
}
