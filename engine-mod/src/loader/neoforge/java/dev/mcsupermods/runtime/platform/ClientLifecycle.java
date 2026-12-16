package dev.mcsupermods.runtime.platform;

import java.util.function.BiConsumer;
import java.util.function.Consumer;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.Screen;
import net.neoforged.neoforge.client.event.ClientPlayerNetworkEvent;
import net.neoforged.neoforge.client.event.ClientTickEvent;
import net.neoforged.neoforge.client.event.ScreenEvent;
import net.neoforged.neoforge.common.NeoForge;

/**
 * Loader seam ClientLifecycle (ADR 0159 D3; B1408), NeoForge: the client's ticks, joining and leaving a world and a
 * screen being opened, through NeoForge's client tick, client player network and screen events. It names nothing of the
 * runtime, so an ejected Java project could copy it with the classes that call it.
 */
public final class ClientLifecycle {
    private ClientLifecycle() {}

    /** At the end of every client tick. */
    public static void clientTickEnd(Consumer<Minecraft> listener) {
        NeoForge.EVENT_BUS.addListener(ClientTickEvent.Post.class, event -> listener.accept(Minecraft.getInstance()));
    }

    /** The client joined a world or server (its connection is ready for play). */
    public static void joined(Consumer<Minecraft> listener) {
        NeoForge.EVENT_BUS.addListener(ClientPlayerNetworkEvent.LoggingIn.class, event -> listener.accept(Minecraft.getInstance()));
    }

    /** The client's connection to a world or server closed. */
    public static void disconnected(Consumer<Minecraft> listener) {
        NeoForge.EVENT_BUS.addListener(ClientPlayerNetworkEvent.LoggingOut.class, event -> listener.accept(Minecraft.getInstance()));
    }

    /** After a screen was opened or resized and built its widgets. */
    public static void screenOpened(BiConsumer<Minecraft, Screen> listener) {
        NeoForge.EVENT_BUS.addListener(ScreenEvent.Init.Post.class, event -> listener.accept(Minecraft.getInstance(), event.getScreen()));
    }
}
