package dev.mcsupermods.runtime.scripting;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Stream;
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
import net.neoforged.bus.api.EventPriority;
import net.neoforged.neoforge.common.NeoForge;
import net.neoforged.neoforge.event.entity.EntityJoinLevelEvent;
import net.neoforged.neoforge.event.entity.EntityTravelToDimensionEvent;
import net.neoforged.neoforge.event.entity.player.PlayerEvent;

/**
 * The game's members the script API uses whose names or shapes differ between versions, NeoForge (ADR 0142 D10; ADR 0159
 * D3; B1408). It lives in {@code scripting/}, which names nothing of the runtime outside itself
 * ({@code ScriptingClosureTest}). 26.x: a boss bar takes its id; the weather and the game rules are the server's; a
 * dimension keeps its own clock; stored contents give their copies as {@code nonEmptyItemCopyStream()} and
 * {@code itemCopies()}; a move to another level is NeoForge's (the player's own event, and for another entity the
 * travel event matched with the copy that joins the destination); {@code msm.storage} lives in the overworld's data
 * attachments (NeoForge has no global ones).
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
        NeoForge.EVENT_BUS.addListener(PlayerEvent.PlayerChangedDimensionEvent.class, event -> {
            if (event.getEntity() instanceof ServerPlayer player) {
                MinecraftServer server = player.level().getServer();
                ServerLevel origin = server.getLevel(event.getFrom());
                ServerLevel destination = server.getLevel(event.getTo());
                if (origin != null && destination != null) {
                    listener.moved(player, origin, destination);
                }
            }
        });
    }

    /** Calls {@code listener} after an entity other than a player moved to another level. */
    static void afterEntityChangedLevel(EntityMoved listener) {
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
                listener.moved(from, event.getEntity(), origin, destination);
            }
        });
    }

    /** Where {@code msm.storage} lives. */
    static Object storage(MinecraftServer server) {
        return server.overworld();
    }

    private static MinecraftServer server(ServerLevel level) {
        return level.getServer();
    }
}
