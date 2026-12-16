package dev.mcsupermods.runtime.platform;

import java.util.function.Consumer;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerLifecycleEvents;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerTickEvents;
import net.minecraft.server.MinecraftServer;

/**
 * Loader seam Lifecycle (ADR 0159 D3), Fabric: a server starting, started and stopped, a data pack reload and the end of
 * each server tick, through Fabric API's {@code ServerLifecycleEvents} and {@code ServerTickEvents}. Listeners run in
 * the order they were added, as Fabric's events call them.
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
        ServerLifecycleEvents.SERVER_STARTING.register(listener::accept);
    }

    /** Once the server has started. */
    public static void serverStarted(Consumer<MinecraftServer> listener) {
        ServerLifecycleEvents.SERVER_STARTED.register(listener::accept);
    }

    /** Once the server has stopped. */
    public static void serverStopped(Consumer<MinecraftServer> listener) {
        ServerLifecycleEvents.SERVER_STOPPED.register(listener::accept);
    }

    /** After a data pack reload ended. */
    public static void dataPackReloaded(DataPackReloaded listener) {
        ServerLifecycleEvents.END_DATA_PACK_RELOAD.register((server, resources, success) -> listener.reloaded(server, success));
    }

    /** At the end of every server tick. */
    public static void serverTickEnd(Consumer<MinecraftServer> listener) {
        ServerTickEvents.END_SERVER_TICK.register(listener::accept);
    }
}
