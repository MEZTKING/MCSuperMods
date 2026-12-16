package dev.mcsupermods.runtime.gametest;

import com.mojang.blaze3d.platform.InputConstants;
import dev.mcsupermods.runtime.MsmRuntime;
import dev.mcsupermods.runtime.client.ClientCalls;
import dev.mcsupermods.runtime.client.HudRegistration;
import dev.mcsupermods.runtime.client.emitter.EmitterClient;
import dev.mcsupermods.runtime.client.emitter.EmitterMath;
import dev.mcsupermods.runtime.client.screen.MsmScreen;
import dev.mcsupermods.runtime.client.screen.ScreenGeometry;
import dev.mcsupermods.runtime.registry.container.SlotRole;
import java.nio.file.Path;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicInteger;
import net.fabricmc.fabric.api.client.gametest.v1.FabricClientGameTest;
import net.fabricmc.fabric.api.client.gametest.v1.context.ClientGameTestContext;
import net.fabricmc.fabric.api.client.gametest.v1.context.TestServerContext;
import net.fabricmc.fabric.api.client.gametest.v1.context.TestSingleplayerContext;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.Minecraft;
import net.minecraft.client.input.MouseButtonEvent;
import net.minecraft.client.input.MouseButtonInfo;
import net.minecraft.core.BlockPos;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.Container;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.entity.EntitySpawnReason;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.block.Blocks;

/**
 * Client GameTest of the whole client batch at once (ADR 0142 D15 as amended, B1015), run by
 * {@code ./gradlew runClientGameTest [-Pmc=26.4]} (headless: see {@code MsmParticleClientGameTest}), in the spike's
 * patterns (B1000): pixels counted by colour, frames counted over 100 ticks, the Mixin configs read by reflection, no
 * sound check. Over the {@code msm_test} fixtures the batch's own client GameTests use, so no other test's counts move:
 *
 * <ul>
 *   <li>the client Mixin config {@code msm_runtime.client.mixins.json} is active;</li>
 *   <li>one scene with everything of the batch that costs frames: 200 spinning displays each showing the red gem, ten
 *       {@code em_smoker}s asking 600 particles a tick, and {@code hi_archer} drawing its bow. The emitter cap
 *       ({@link EmitterMath#MAX_PER_TICK}) holds in that scene; the gems are seen; the frames drawn over 100 ticks are
 *       logged as a {@code B1015 scene} line beside those of the empty pad, and the full scene must keep at least a
 *       tenth of the empty pad's frames (a loose floor: llvmpipe on a shared machine; a real GPU is the README's
 *       check);</li>
 *   <li>a shift-click on the kiln's output, given to the screen as a click with {@link InputConstants#MOD_SHIFT} (Fabric's
 *       simulated mouse sends no modifiers, B1004), moves the result to the player's last hotbar slot (B1000 CS5).</li>
 * </ul>
 *
 * <p>The screenshots {@code msm_client_batch_*} are kept as artefacts, never compared or committed.
 */
public class MsmClientBatchClientGameTest implements FabricClientGameTest {
    private static final int Y = 100;
    private static final int X = 800;
    private static final BlockPos KILN = new BlockPos(X - 6, Y, 0);
    private static final BlockPos ARCHER = new BlockPos(X + 10, Y, 2);
    private static final AtomicInteger FRAMES = new AtomicInteger();
    private static boolean counting;

    private static Identifier id(String path) {
        return Identifier.fromNamespaceAndPath("msm_test", path);
    }

    private static void check(boolean condition, String message) {
        if (!condition) {
            throw new AssertionError(message);
        }
    }

    private static String version() {
        return FabricLoader.getInstance().getModContainer("minecraft").orElseThrow().getMetadata().getVersion().getFriendlyString()
                .replaceAll("[^A-Za-z0-9.]+", "_");
    }

    /** The gem's red (230, 20, 20), lit and shaded. */
    private static boolean red(int p) {
        int r = (p >> 16) & 255;
        int g = (p >> 8) & 255;
        int b = p & 255;
        return r > 90 && g * 3 < r && b * 3 < r;
    }

    @Override
    public void runTest(ClientGameTestContext context) {
        List<String> configs = ClientBatchPixels.mixinConfigs();
        check(configs.contains("msm_runtime.client.mixins.json"), "the client Mixin config is not active: " + configs);
        context.runOnClient(mc -> {
            if (!counting) {
                counting = true;
                HudRegistration.register(Identifier.fromNamespaceAndPath("msm_test", "b1015_frames"), g -> FRAMES.incrementAndGet());
            }
        });
        String mc = version();
        try (TestSingleplayerContext world = context.worldBuilder().create()) {
            TestServerContext server = world.getServer();
            server.runCommand("time set noon");
            server.runCommand("weather clear");
            server.runOnServer(s -> s.getPlayerList().getPlayers().getFirst().setGameMode(GameType.CREATIVE));
            pad(server);
            scene(context, world, mc);
            kiln(context, world, mc);
        }
    }

    /** Stone at {@code Y - 1} and air above over the test area. */
    private static void pad(TestServerContext server) {
        server.runOnServer(s -> {
            ServerLevel level = s.overworld();
            for (int x = X - 10; x <= X + 24; x++) {
                for (int z = -8; z <= 18; z++) {
                    level.setBlock(new BlockPos(x, Y - 1, z), Blocks.STONE.defaultBlockState(), 2);
                    for (int y = Y; y <= Y + 10; y++) {
                        level.setBlock(new BlockPos(x, y, z), Blocks.AIR.defaultBlockState(), 2);
                    }
                }
            }
        });
    }

    private static void stand(ClientGameTestContext context, TestSingleplayerContext world, double x, double y, double z, float yaw,
            float pitch) {
        TestServerContext server = world.getServer();
        server.runOnServer(s -> {
            ServerPlayer p = s.getPlayerList().getPlayers().getFirst();
            p.getAbilities().flying = true;
            p.onUpdateAbilities();
        });
        server.runCommand(String.format(Locale.ROOT, "tp @a %.2f %.2f %.2f %.1f %.1f", x, y, z, yaw, pitch));
        context.waitTicks(5);
        ClientTestCalls.lookAt(context, yaw, pitch);
        ClientTestCalls.waitForChunksRender(world);
        context.waitTicks(10);
        context.runOnClient(client -> ClientTestCalls.clearToasts(client));
    }

    private static BlockPos grid(int i) {
        return new BlockPos(X + i % 20, Y, 6 + i / 20);
    }

    /** Frames drawn over 100 client ticks after a 20-tick warm-up. */
    private static int frames(ClientGameTestContext context) {
        context.waitTicks(20);
        int before = FRAMES.get();
        context.waitTicks(100);
        return FRAMES.get() - before;
    }

    /** The displays, the emitters and the aiming archer together: the cap holds, the gems are seen, the frames logged. */
    private static void scene(ClientGameTestContext context, TestSingleplayerContext world, String mc) {
        TestServerContext server = world.getServer();
        stand(context, world, X + 10.0, Y + 7, -4.0, 0f, 35f);
        int empty = frames(context);
        server.runOnServer(s -> {
            ServerLevel level = s.overworld();
            for (int i = 0; i < 200; i++) {
                level.setBlock(grid(i), BuiltInRegistries.BLOCK.getValue(id("display_spinner")).defaultBlockState(), 3);
                ((Container) level.getBlockEntity(grid(i))).setItem(0,
                        new ItemStack(BuiltInRegistries.ITEM.getValue(id("display_gem"))));
            }
            // SPAWN_ITEM_USE runs finalizeSpawn, which gives msm:held_items (a /summon with data does not).
            Mob archer = (Mob) BuiltInRegistries.ENTITY_TYPE.getValue(id("hi_archer")).spawn(level, ARCHER, EntitySpawnReason.SPAWN_ITEM_USE);
            check(archer != null && archer.getMainHandItem().is(Items.BOW), "hi_archer did not spawn with its bow");
            archer.setNoAi(true);
            archer.setPersistenceRequired();
            archer.startUsingItem(InteractionHand.MAIN_HAND);
        });
        for (int i = 0; i < 10; i++) {
            server.runCommand(String.format(Locale.ROOT, "summon msm_test:em_smoker %.1f %d %.1f {NoAI:1b,Silent:1b}", X + 5.5 + i, Y, 2.5));
        }
        context.waitTicks(10);
        ClientTestCalls.waitForChunksRender(world);
        EmitterClient.Stats before = context.computeOnClient(m -> EmitterClient.stats());
        int full = frames(context);
        EmitterClient.Stats after = context.computeOnClient(m -> EmitterClient.stats());
        Path shot = context.takeScreenshot("msm_client_batch_scene_" + mc);
        int gems = ClientBatchPixels.count(shot, MsmClientBatchClientGameTest::red);
        int size = ClientBatchPixels.size(shot);
        int shown = context.computeOnClient(m -> {
            int n = 0;
            for (int i = 0; i < 200; i++) {
                if (m.level.getBlockEntity(grid(i)) instanceof Container c && !c.getItem(0).isEmpty()) {
                    n++;
                }
            }
            return n;
        });
        boolean drawing = context.computeOnClient(m -> m.level.getEntitiesOfClass(Mob.class, new net.minecraft.world.phys.AABB(ARCHER).inflate(1))
                .stream().anyMatch(e -> e.getMainHandItem().is(Items.BOW) && e.isUsingItem()));
        long ticks = after.ticks() - before.ticks();
        long spawned = after.spawned() - before.spawned();
        MsmRuntime.LOGGER.info("[{}] B1015 scene on {}: frames in 100 ticks: empty pad {}, full scene {}; emitters {} particles in {} ticks "
                + "(at most {} a tick, {} asked); red gem pixels {} of {}; client copies with their gem {} of 200", MsmRuntime.MOD_ID, mc, empty,
                full, spawned, ticks, after.maxSpawnedInATick(), after.lastRequested(), gems, size, shown);
        check(drawing, "the client's archer is not drawing its bow");
        check(shown == 200, "only " + shown + " of 200 client copies hold their gem");
        check(gems > size / 400, "the gems are not seen: " + gems + " red pixels");
        check(after.lastRequested() >= 600, "ten smokers asked " + after.lastRequested() + " a tick");
        check(after.maxSpawnedInATick() <= EmitterMath.MAX_PER_TICK, "a tick spawned " + after.maxSpawnedInATick());
        check(spawned == ticks * EmitterMath.MAX_PER_TICK, spawned + " particles in " + ticks + " ticks, not the cap each tick");
        check(empty > 0 && full > 0, "no frames counted: " + empty + " and " + full);
        check(full * 10 >= empty, "the full scene drew " + full + " frames in 100 ticks, the empty pad " + empty);
        server.runCommand("kill @e[type=msm_test:em_smoker]");
        server.runCommand("kill @e[type=msm_test:hi_archer]");
        context.waitTicks(5);
    }

    private static MsmScreen screen(Minecraft mc) {
        check(ClientCalls.screen(mc) instanceof MsmScreen, "the open screen is " + ClientCalls.screen(mc));
        return (MsmScreen) ClientCalls.screen(mc);
    }

    /** A shift-click on the kiln's output moves its iron to the player's last hotbar slot. */
    private static void kiln(ClientGameTestContext context, TestSingleplayerContext world, String mc) {
        TestServerContext server = world.getServer();
        server.runOnServer(s -> {
            ServerLevel level = s.overworld();
            level.setBlock(KILN, BuiltInRegistries.BLOCK.getValue(id("screen_kiln")).defaultBlockState(), 3);
            ((Container) level.getBlockEntity(KILN)).setItem(2, new ItemStack(Items.IRON_INGOT, 3));
            ServerPlayer p = s.getPlayerList().getPlayers().getFirst();
            p.setGameMode(GameType.SURVIVAL);
            p.getInventory().clearContent();
            p.getInventory().setSelectedSlot(0);
        });
        stand(context, world, KILN.getX() + 0.5, Y, KILN.getZ() + 2.5, 180f, 30f);
        ClientTestCalls.lookAt(context, KILN);
        context.waitTicks(2);
        context.getInput().pressKey(o -> o.keyUse);
        context.waitForScreen(MsmScreen.class);
        context.waitTicks(5);
        ScreenGeometry.SlotPlace output = context.computeOnClient(c -> screen(c).layout().orElseThrow().slots().stream()
                .filter(s -> s.role() == SlotRole.OUTPUT).findFirst().orElseThrow(() -> new AssertionError("the kiln draws no output slot")));
        double[] cursor = context.computeOnClient(c -> {
            int scale = c.getWindow().getGuiScale();
            return new double[] {(output.x() + 8) * (double) scale, (output.y() + 8) * (double) scale};
        });
        // Two moves: the first after a screen opens only sets the mouse's anchor (MouseHandler's ignoreFirstMove), and
        // 26.4's slot widgets answer the pointer only once the last input was the mouse (AbstractWidget.isMouseOver).
        context.getInput().setCursorPos(0, 0);
        context.waitTicks(1);
        context.getInput().setCursorPos(cursor[0], cursor[1]);
        context.getInput().holdShift();
        context.waitTicks(2);
        context.runOnClient(c -> {
            MouseButtonEvent click = new MouseButtonEvent(output.x() + 8, output.y() + 8,
                    new MouseButtonInfo(InputConstants.MOUSE_BUTTON_LEFT, InputConstants.MOD_SHIFT));
            screen(c).mouseClicked(click, false);
            screen(c).mouseReleased(click);
        });
        context.getInput().releaseShift();
        context.waitTicks(5);
        String client = context.computeOnClient(c -> "output place " + output + ", drawn " + screen(c).drawnSlots() + ", at the point "
                + screen(c).getChildAt(output.x() + 8, output.y() + 8) + ", carried " + screen(c).getMenu().getCarried()
                + ", hotbar 8 " + c.player.getInventory().getItem(8));
        MsmRuntime.LOGGER.info("[{}] B1015 kiln click on {}: {}", MsmRuntime.MOD_ID, mc, client);
        context.takeScreenshot("msm_client_batch_kiln_" + mc);
        server.runOnServer(s -> {
            ServerPlayer p = s.getPlayerList().getPlayers().getFirst();
            ItemStack left = ((Container) s.overworld().getBlockEntity(KILN)).getItem(2);
            ItemStack last = p.getInventory().getItem(8);
            check(left.isEmpty(), "the kiln's output still holds " + left + "; on the client: " + client);
            check(last.is(Items.IRON_INGOT) && last.getCount() == 3, "the last hotbar slot holds " + last + ", not the 3 iron ingots");
        });
        context.runOnClient(c -> c.player.closeContainer());
        context.waitTicks(3);
    }
}
