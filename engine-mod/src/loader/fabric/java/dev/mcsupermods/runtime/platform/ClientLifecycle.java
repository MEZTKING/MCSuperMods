package dev.mcsupermods.runtime.platform;

import java.util.function.BiConsumer;
import java.util.function.Consumer;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.fabricmc.fabric.api.client.networking.v1.ClientPlayConnectionEvents;
import net.fabricmc.fabric.api.client.screen.v1.ScreenEvents;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.Screen;

/**
 * Loader seam ClientLifecycle (ADR 0159 D3), Fabric: the client's ticks, joining and leaving a world and a screen being
 * opened, through Fabric API's {@code ClientTickEvents}, {@code ClientPlayConnectionEvents} and {@code ScreenEvents}. It
 * names nothing of the runtime, so an ejected Java project copies it with the classes that call it.
 */
public final class ClientLifecycle {
    private ClientLifecycle() {}

    /** At the end of every client tick. */
    public static void clientTickEnd(Consumer<Minecraft> listener) {
        ClientTickEvents.END_CLIENT_TICK.register(listener::accept);
    }

    /** The client joined a world or server (its connection is ready for play). */
    public static void joined(Consumer<Minecraft> listener) {
        ClientPlayConnectionEvents.JOIN.register((handler, sender, client) -> listener.accept(client));
    }

    /** The client's connection to a world or server closed. */
    public static void disconnected(Consumer<Minecraft> listener) {
        ClientPlayConnectionEvents.DISCONNECT.register((handler, client) -> listener.accept(client));
    }

    /** After a screen was opened or resized and built its widgets. */
    public static void screenOpened(BiConsumer<Minecraft, Screen> listener) {
        ScreenEvents.AFTER_INIT.register((client, screen, width, height) -> listener.accept(client, screen));
    }
}
