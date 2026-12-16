package dev.mcsupermods.runtime.gametest;

import dev.mcsupermods.runtime.MsmRuntime;
import dev.mcsupermods.runtime.client.HudRegistration;
import dev.mcsupermods.runtime.client.blockentity.MsmDisplayRenderer;
import dev.mcsupermods.runtime.registry.display.BlockDisplays;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicInteger;
import net.fabricmc.fabric.api.client.gametest.v1.FabricClientGameTest;
import net.fabricmc.fabric.api.client.gametest.v1.context.ClientGameTestContext;
import net.fabricmc.fabric.api.client.gametest.v1.context.TestServerContext;
import net.fabricmc.fabric.api.client.gametest.v1.context.TestSingleplayerContext;
import net.minecraft.client.Minecraft;
import net.minecraft.core.BlockPos;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.Container;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.block.state.properties.BlockStateProperties;

/**
 * Client GameTest for block displays (ADR 0142 D4, B1005), run by {@code ./gradlew runClientGameTest [-Pmc=26.4]}
 * (headless: see {@code MsmParticleClientGameTest}) on {@code msm/msm_test/block/display_*.json}:
 *
 * <ul>
 *   <li>the pedestal shows the item put into it: the gem's own red (a test texture) appears on screen only after the gem
 *       is put in; the shelf's client copy holds its shown slots 0 and 2 and not slot 1;</li>
 *   <li>the lid (a yellow test model) plays {@code open} when the block is {@code open}: its plate stands up, so more of
 *       its yellow is seen; {@code BlockDisplays.playAnimation} reaches the client and plays {@code wave} there;</li>
 *   <li>the cost check of B1000 CS9 with the real renderer: 200 spinning displays in view, frames drawn over 100 ticks,
 *       logged as {@code B1005 display cost} lines (recorded, not gated: llvmpipe on a shared machine).</li>
 * </ul>
 *
 * <p>The screenshots {@code msm_display_*} are not compared or committed.
 */
public class MsmDisplayClientGameTest implements FabricClientGameTest {
    private static final int Y = 100;
    private static final int X = 600;
    private static final BlockPos PEDESTAL = new BlockPos(X, Y, 0);
    private static final BlockPos SHELF = new BlockPos(X + 3, Y, 0);
    private static final BlockPos LID = new BlockPos(X + 12, Y, 0);
    private static final int GRID_X = X + 40;
    private static final AtomicInteger FRAMES = new AtomicInteger();
    private static boolean counting;

    private static void check(boolean condition, String message) {
        if (!condition) {
            throw new AssertionError(message);
        }
    }

    private static Identifier id(String path) {
        return Identifier.fromNamespaceAndPath("msm_test", path);
    }

    private static Block block(String path) {
        return BuiltInRegistries.BLOCK.getValue(id(path));
    }

    private static ItemStack gem() {
        return new ItemStack(BuiltInRegistries.ITEM.getValue(id("display_gem")));
    }

    /** The gem's red (230, 20, 20), lit and shaded. */
    private static boolean red(int p) {
        int r = (p >> 16) & 255;
        int g = (p >> 8) & 255;
        int b = p & 255;
        return r > 90 && g * 3 < r && b * 3 < r;
    }

    /** The lid's yellow (250, 220, 0), lit and shaded. */
    private static boolean yellow(int p) {
        int r = (p >> 16) & 255;
        int g = (p >> 8) & 255;
        int b = p & 255;
        return r > 90 && g > r * 6 / 10 && b * 3 < g;
    }

    @Override
    public void runTest(ClientGameTestContext context) {
        context.runOnClient(mc -> {
            if (!counting) {
                counting = true;
                HudRegistration.register(Identifier.fromNamespaceAndPath("msm_test", "b1005_frames"), g -> FRAMES.incrementAndGet());
            }
        });
        check(BlockDisplays.entries().stream().anyMatch(e -> e.blockId().equals(id("display_lid"))), "the lid is not a display");
        try (TestSingleplayerContext world = context.worldBuilder().create()) {
            TestServerContext server = world.getServer();
            server.runCommand("time set noon");
            server.runCommand("weather clear");
            server.runOnServer(s -> s.getPlayerList().getPlayers().getFirst().setGameMode(GameType.CREATIVE));
            build(server);
            pedestal(context, world);
            lid(context, world);
            cost(context, world);
        }
    }

    /** Stone at {@code Y - 1} and air above over the test area. */
    private static void build(TestServerContext server) {
        server.runOnServer(s -> {
            ServerLevel level = s.overworld();
            for (int x = X - 6; x <= GRID_X + 26; x++) {
                for (int z = -10; z <= 18; z++) {
                    level.setBlock(new BlockPos(x, Y - 1, z), Blocks.STONE.defaultBlockState(), 2);
                    for (int y = Y; y <= Y + 10; y++) {
                        level.setBlock(new BlockPos(x, y, z), Blocks.AIR.defaultBlockState(), 2);
                    }
                }
            }
            level.setBlock(PEDESTAL, block("display_pedestal").defaultBlockState(), 3);
            level.setBlock(SHELF, block("display_shelf").defaultBlockState(), 3);
            level.setBlock(LID, block("display_lid").defaultBlockState(), 3);
        });
    }

    private static void fly(TestServerContext server) {
        server.runOnServer(s -> {
            ServerPlayer p = s.getPlayerList().getPlayers().getFirst();
            p.getAbilities().flying = true;
            p.onUpdateAbilities();
        });
    }

    /** At {@code (x, y, z)} looking {@code yaw}, {@code pitch}, the world drawn, toasts cleared. */
    private static void look(ClientGameTestContext context, TestSingleplayerContext world, double x, double y, double z, float yaw, float pitch) {
        TestServerContext server = world.getServer();
        fly(server);
        server.runCommand(String.format(Locale.ROOT, "tp @a %.2f %.2f %.2f %.1f %.1f", x, y, z, yaw, pitch));
        fly(server);
        context.waitTicks(5);
        ClientTestCalls.lookAt(context, yaw, pitch);
        ClientTestCalls.waitForChunksRender(world);
        context.waitTicks(10);
        context.runOnClient(mc -> ClientTestCalls.clearToasts(mc));
    }

    /** Which slots of the client copy of the container at {@code pos} hold an item; empty without one. */
    private static List<Boolean> clientSlots(ClientGameTestContext context, BlockPos pos) {
        return context.computeOnClient(mc -> {
            List<Boolean> filled = new ArrayList<>();
            if (mc.level.getBlockEntity(pos) instanceof Container c) {
                for (int i = 0; i < c.getContainerSize(); i++) {
                    filled.add(!c.getItem(i).isEmpty());
                }
            }
            return filled;
        });
    }

    /** The pedestal shows the gem only once it is put in; the shelf's client copy holds its shown slots only. */
    private static void pedestal(ClientGameTestContext context, TestSingleplayerContext world) {
        TestServerContext server = world.getServer();
        look(context, world, PEDESTAL.getX() + 0.5, Y, PEDESTAL.getZ() + 3.5, 180f, 5f);
        Path empty = context.takeScreenshot("msm_display_pedestal_empty");
        int before = ClientBatchPixels.count(empty, MsmDisplayClientGameTest::red);
        server.runOnServer(s -> {
            ServerLevel level = s.overworld();
            ((Container) level.getBlockEntity(PEDESTAL)).setItem(0, gem());
            Container shelf = (Container) level.getBlockEntity(SHELF);
            shelf.setItem(0, gem());
            shelf.setItem(1, gem());
            shelf.setItem(2, gem());
        });
        context.waitTicks(10);
        Path shown = context.takeScreenshot("msm_display_pedestal_gem");
        int after = ClientBatchPixels.count(shown, MsmDisplayClientGameTest::red);
        int size = ClientBatchPixels.size(shown);
        MsmRuntime.LOGGER.info("[{}] B1005 pedestal: red pixels before {}, after {} of {}", MsmRuntime.MOD_ID, before, after, size);
        check(before < size / 1000, "red on screen before the gem was put in: " + before);
        check(after > size / 400 && after > before * 10, "the pedestal does not show the gem: red pixels " + before + " then " + after);
        List<Boolean> filled = clientSlots(context, SHELF);
        check(filled.equals(List.of(true, false, true)), "the shelf's client copy holds " + filled + ", not slots 0 and 2 only");
    }

    /** The lid opens with {@code open}; {@code playAnimation} plays {@code wave} on the client. */
    private static void lid(ClientGameTestContext context, TestSingleplayerContext world) {
        TestServerContext server = world.getServer();
        look(context, world, LID.getX() + 0.5, Y, LID.getZ() + 4.5, 180f, 8f);
        context.waitTicks(10);
        check("idle".equals(context.computeOnClient(mc -> MsmDisplayRenderer.chosen(mc.level.getBlockEntity(LID)))),
                "the closed lid does not play idle");
        int closed = ClientBatchPixels.count(context.takeScreenshot("msm_display_lid_closed"), MsmDisplayClientGameTest::yellow);
        server.runOnServer(s -> {
            ServerLevel level = s.overworld();
            BlockState state = level.getBlockState(LID);
            level.setBlock(LID, state.setValue(BlockStateProperties.OPEN, true), 3);
        });
        context.waitTicks(20);
        check("open".equals(context.computeOnClient(mc -> MsmDisplayRenderer.chosen(mc.level.getBlockEntity(LID)))),
                "the open lid does not play open");
        int open = ClientBatchPixels.count(context.takeScreenshot("msm_display_lid_open"), MsmDisplayClientGameTest::yellow);
        MsmRuntime.LOGGER.info("[{}] B1005 lid: yellow pixels closed {}, open {}", MsmRuntime.MOD_ID, closed, open);
        check(closed > 0, "the lid's model is not drawn");
        check(open > closed * 3 / 2 + 100, "the lid did not open: yellow pixels " + closed + " closed, " + open + " open");

        boolean played = server.computeOnServer(s -> BlockDisplays.playAnimation(s.overworld(), LID, "wave"));
        check(played, "playAnimation refused the lid");
        context.waitTicks(3);
        String triggered = context.computeOnClient((Minecraft mc) -> MsmDisplayRenderer.triggered(mc.level.getBlockEntity(LID)));
        check("wave".equals(triggered), "the client plays " + triggered + ", not wave");
        context.waitTicks(50);
        check(context.computeOnClient((Minecraft mc) -> MsmDisplayRenderer.triggered(mc.level.getBlockEntity(LID))) == null,
                "wave still plays after its 2 seconds");
    }

    /** B1000 CS9 with the real renderer: frames drawn over 100 ticks with none, 200 empty and 200 spinning displays. */
    private static void cost(ClientGameTestContext context, TestSingleplayerContext world) {
        TestServerContext server = world.getServer();
        look(context, world, GRID_X + 10.0, Y + 7, -2.0, 0f, 35f);
        List<String> out = new ArrayList<>();
        out.add(time(context, "no_displays", 0));
        place(server, false);
        context.waitTicks(10);
        ClientTestCalls.waitForChunksRender(world);
        out.add(time(context, "displays_empty", 200));
        place(server, true);
        context.waitTicks(10);
        ClientTestCalls.waitForChunksRender(world);
        int withItem = context.computeOnClient(mc -> {
            int n = 0;
            for (int i = 0; i < 200; i++) {
                if (mc.level.getBlockEntity(grid(i)) instanceof Container c && !c.getItem(0).isEmpty()) {
                    n++;
                }
            }
            return n;
        });
        out.add(time(context, "items_spinning", 200));
        context.takeScreenshot("msm_display_cost");
        MsmRuntime.LOGGER.info("[{}] B1005 display cost: client copies with their item {} of 200; {}", MsmRuntime.MOD_ID, withItem,
                String.join(", ", out));
        check(withItem == 200, "only " + withItem + " of 200 client copies hold their item");
    }

    private static BlockPos grid(int i) {
        return new BlockPos(GRID_X + i % 20, Y, 4 + i / 20);
    }

    private static void place(TestServerContext server, boolean items) {
        server.runOnServer(s -> {
            ServerLevel level = s.overworld();
            for (int i = 0; i < 200; i++) {
                BlockPos pos = grid(i);
                if (!items) {
                    level.setBlock(pos, block("display_spinner").defaultBlockState(), 3);
                } else {
                    ((Container) level.getBlockEntity(pos)).setItem(0, gem());
                }
            }
        });
    }

    /** Frames drawn and wall time over 100 client ticks after a 20-tick warm-up. */
    private static String time(ClientGameTestContext context, String mode, int displays) {
        context.waitTicks(20);
        int frames0 = FRAMES.get();
        long t0 = System.nanoTime();
        context.waitTicks(100);
        long ns = System.nanoTime() - t0;
        int frames = FRAMES.get() - frames0;
        return String.format(Locale.ROOT, "%s (%d): %d frames, %.2f ms a frame", mode, displays, frames,
                frames == 0 ? -1.0 : ns / 1e6 / frames);
    }
}
