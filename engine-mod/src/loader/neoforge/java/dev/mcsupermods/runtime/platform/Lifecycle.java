package dev.mcsupermods.runtime.platform;

import java.util.function.Consumer;
import net.minecraft.server.MinecraftServer;
import net.neoforged.neoforge.common.NeoForge;
import net.neoforged.neoforge.event.OnDatapackSyncEvent;
import net.neoforged.neoforge.event.server.ServerStartedEvent;
import net.neoforged.neoforge.event.server.ServerStartingEvent;
import net.neoforged.neoforge.event.server.ServerStoppedEvent;
import net.neoforged.neoforge.event.tick.ServerTickEvent;

/**
 * Loader seam Lifecycle (ADR 0159 D3; B1408), NeoForge: a server starting, started and stopped, a data pack reload and the
 * end of each server tick, through NeoForge's server events on its game bus, whose listeners run in the order they were
 * added, as Fabric's do. A finished reload is NeoForge's data pack sync to every player ({@code OnDatapackSyncEvent}
 * without a player), which the server posts once a reload has been applied; NeoForge posts nothing for a reload that
 * failed, so a listener only ever hears {@code success == true}.
 */
public final class Lifecycle {
    private Lifecycle() {}

    /** A finished data pack reload ({@code /reload}, or a pack turned on or off). */
    @FunctionalInterface
    public interface DataPackReloaded {
        void reloaded(MinecraftServer server, boolean success);
    }

    /** Before the server loads its worlds (after the registries are frozen). */
    public static void serverStarting(Consumer<MinecraftServer> listener) {
        NeoForge.EVENT_BUS.addListener(ServerStartingEvent.class, event -> listener.accept(event.getServer()));
    }

    /** Once the server has started. */
    public static void serverStarted(Consumer<MinecraftServer> listener) {
        NeoForge.EVENT_BUS.addListener(ServerStartedEvent.class, event -> listener.accept(event.getServer()));
    }

    /** Once the server has stopped. */
    public static void serverStopped(Consumer<MinecraftServer> listener) {
        NeoForge.EVENT_BUS.addListener(ServerStoppedEvent.class, event -> listener.accept(event.getServer()));
    }

    /** After a data pack reload ended. */
    public static void dataPackReloaded(DataPackReloaded listener) {
        NeoForge.EVENT_BUS.addListener(OnDatapackSyncEvent.class, event -> {
            if (event.getPlayer() == null) {
                listener.reloaded(event.getPlayerList().getServer(), true);
            }
        });
    }

    /** At the end of every server tick. */
    public static void serverTickEnd(Consumer<MinecraftServer> listener) {
        NeoForge.EVENT_BUS.addListener(ServerTickEvent.Post.class, event -> listener.accept(event.getServer()));
    }
}
