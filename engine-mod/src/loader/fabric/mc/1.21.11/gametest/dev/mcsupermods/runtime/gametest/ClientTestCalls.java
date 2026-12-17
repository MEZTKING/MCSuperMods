package dev.mcsupermods.runtime.gametest;

import java.util.function.Predicate;
import net.fabricmc.fabric.api.client.gametest.v1.context.ClientGameTestContext;
import net.fabricmc.fabric.api.client.gametest.v1.context.TestServerConnection;
import net.fabricmc.fabric.api.client.gametest.v1.context.TestServerContext;
import net.fabricmc.fabric.api.client.gametest.v1.context.TestSingleplayerContext;
import net.fabricmc.fabric.api.client.render.fluid.v1.FluidRenderHandlerRegistry;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.ItemBlockRenderTypes;
import net.minecraft.commands.arguments.EntityAnchorArgument;
import net.minecraft.core.BlockPos;
import net.minecraft.server.MinecraftServer;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.material.Fluid;
import net.minecraft.world.phys.Vec3;

/**
 * Version seam for the client GameTests (ADR 0038 D2, ADR 0158 D8; B1395): the calls of Fabric's client GameTest API
 * and of the client whose shapes differ between versions. 1.21.11 (Fabric's client GameTest API 4.3.5, checked against
 * its sources, 2026-12-16): chunks are waited for through the connection's client world, the input cannot look (the
 * player is turned on the client, as API 6's {@code lookAt} does), the server context cannot wait (the test polls it
 * once a tick), there is no wait for packets (a few ticks stand in), and the toasts are the client's.
 */
final class ClientTestCalls {
    /** Ticks that stand in for API 6's wait for the server's packets: a packet sent is handled by the next client tick. */
    private static final int PACKET_TICKS = 2;

    private ClientTestCalls() {}

    /** Waits until the chunks around the player of a singleplayer world are downloaded and drawn. */
    static void waitForChunksRender(TestSingleplayerContext world) {
        world.getClientWorld().waitForChunksRender();
    }

    /** Waits until the chunks around the player of a connection are downloaded and drawn. */
    static void waitForChunksRender(TestServerConnection connection) {
        connection.getClientWorld().waitForChunksRender();
    }

    /** Waits until the client has handled the packets the server sent so far. */
    static void waitForClientboundPackets(ClientGameTestContext context, TestSingleplayerContext world) {
        context.waitTicks(PACKET_TICKS);
    }

    /** Turns the player to {@code yaw} and {@code pitch}. */
    static void lookAt(ClientGameTestContext context, float yaw, float pitch) {
        context.runOnClient(mc -> {
            if (mc.player == null) {
                throw new IllegalStateException("player must be present to look");
            }
            mc.player.setYRot(yaw);
            mc.player.setXRot(pitch);
        });
    }

    /** Turns the player's eyes to the centre of {@code pos}. */
    static void lookAt(ClientGameTestContext context, BlockPos pos) {
        context.runOnClient(mc -> {
            if (mc.player == null) {
                throw new IllegalStateException("player must be present to look");
            }
            mc.player.lookAt(EntityAnchorArgument.Anchor.EYES, Vec3.atCenterOf(pos));
        });
    }

    /** Takes every toast off the screen. */
    static void clearToasts(Minecraft mc) {
        mc.getToastManager().clear();
    }

    /** Waits, at most {@code timeout} ticks, until {@code condition} holds on the server; fails after that. */
    static int waitFor(ClientGameTestContext context, TestServerContext server, Predicate<MinecraftServer> condition, int timeout) {
        for (int ticks = 0; ; ticks++) {
            if (server.computeOnServer(condition::test)) {
                return ticks;
            }
            if (ticks >= timeout) {
                throw new AssertionError("the server's condition did not hold within " + timeout + " ticks");
            }
            context.waitTick();
        }
    }

    /** Whether Fabric draws {@code fluid} (a render handler is registered for it). */
    static boolean hasFluidRenderer(Fluid fluid) {
        return FluidRenderHandlerRegistry.INSTANCE.get(fluid) != null;
    }

    /** Lays the screen out again after a change of window or GUI scale. */
    static void resizeGui(Minecraft mc) {
        mc.resizeDisplay();
    }

    /**
     * The chunk layer {@code state} is drawn in ({@code SOLID}, {@code CUTOUT} or {@code TRANSLUCENT}): 1.21.11 keeps one
     * a block, in {@code ItemBlockRenderTypes} (ADR 0163 D4).
     */
    static String chunkLayer(Minecraft mc, BlockState state) {
        return ItemBlockRenderTypes.getChunkRenderType(state).name();
    }
}
