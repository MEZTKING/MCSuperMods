package dev.mcsupermods.runtime.gametest;

import java.util.function.Predicate;
import net.fabricmc.fabric.api.client.gametest.v1.context.ClientGameTestContext;
import net.fabricmc.fabric.api.client.gametest.v1.context.TestServerConnection;
import net.fabricmc.fabric.api.client.gametest.v1.context.TestServerContext;
import net.fabricmc.fabric.api.client.gametest.v1.context.TestSingleplayerContext;
import net.fabricmc.fabric.api.client.render.fluid.v1.FluidRenderingRegistry;
import net.minecraft.client.Minecraft;
import net.minecraft.core.BlockPos;
import net.minecraft.server.MinecraftServer;
import net.minecraft.world.level.material.Fluid;

/**
 * Version seam for the client GameTests (ADR 0038 D2, ADR 0158 D8; B1395): the calls of Fabric's client GameTest API
 * and of the client whose shapes differ between versions. 26.x: Fabric's client GameTest API 6 (the connection waits
 * for chunks and packets, the input looks, the server context waits) and the toasts on the GUI.
 */
final class ClientTestCalls {
    private ClientTestCalls() {}

    /** Waits until the chunks around the player of a singleplayer world are downloaded and drawn. */
    static void waitForChunksRender(TestSingleplayerContext world) {
        world.getConnection().waitForChunksRender();
    }

    /** Waits until the chunks around the player of a connection are downloaded and drawn. */
    static void waitForChunksRender(TestServerConnection connection) {
        connection.waitForChunksRender();
    }

    /** Waits until the client has handled the packets the server sent so far. */
    static void waitForClientboundPackets(ClientGameTestContext context, TestSingleplayerContext world) {
        world.getConnection().waitForClientboundPackets();
    }

    /** Turns the player to {@code yaw} and {@code pitch}. */
    static void lookAt(ClientGameTestContext context, float yaw, float pitch) {
        context.getInput().lookAt(yaw, pitch);
    }

    /** Turns the player's eyes to the centre of {@code pos}. */
    static void lookAt(ClientGameTestContext context, BlockPos pos) {
        context.getInput().lookAt(pos);
    }

    /** Takes every toast off the screen. */
    static void clearToasts(Minecraft mc) {
        mc.gui.toastManager().clear();
    }

    /** Waits, at most {@code timeout} ticks, until {@code condition} holds on the server; fails after that. */
    static int waitFor(ClientGameTestContext context, TestServerContext server, Predicate<MinecraftServer> condition, int timeout) {
        return server.waitFor(condition, timeout);
    }

    /** Whether Fabric draws {@code fluid} (a render handler is registered for it). */
    static boolean hasFluidRenderer(Fluid fluid) {
        return FluidRenderingRegistry.get(fluid) != null;
    }

    /** Lays the screen out again after a change of window or GUI scale. */
    static void resizeGui(Minecraft mc) {
        mc.resizeGui();
    }
}
