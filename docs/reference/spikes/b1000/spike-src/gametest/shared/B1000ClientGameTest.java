package dev.mcsupermods.runtime.gametest.b1000;

import com.mojang.blaze3d.platform.NativeImage;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.lang.reflect.Method;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.IntPredicate;
import net.fabricmc.fabric.api.client.gametest.v1.FabricClientGameTest;
import net.fabricmc.fabric.api.client.gametest.v1.context.ClientGameTestContext;
import net.fabricmc.fabric.api.client.gametest.v1.context.TestServerContext;
import net.fabricmc.fabric.api.client.gametest.v1.context.TestSingleplayerContext;
import net.minecraft.client.CameraType;
import net.minecraft.client.Minecraft;
import net.minecraft.client.model.HumanoidModel;
import net.minecraft.client.model.geom.ModelLayers;
import net.minecraft.client.model.geom.ModelPart;
import net.minecraft.client.model.monster.skeleton.SkeletonModel;
import net.minecraft.client.renderer.entity.state.SkeletonRenderState;
import net.minecraft.client.renderer.item.properties.conditional.IsUsingItem;
import net.minecraft.client.renderer.item.properties.numeric.CrossbowPull;
import net.minecraft.client.renderer.item.properties.numeric.UseDuration;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.SimpleContainer;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntitySpawnReason;
import net.minecraft.world.entity.EntityTypes;
import net.minecraft.world.entity.HumanoidArm;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.inventory.SimpleContainerData;
import net.minecraft.world.item.ItemDisplayContext;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.NetherPortalBlock;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.phys.Vec3;

/**
 * B1000 spike client GameTest, run by {@code ./gradlew runClientGameTest [-Pmc=26.4]} under xvfb on a scratch copy of
 * engine-mod. One singleplayer world; each part records JSON lines through {@link B1000Spike#record} and keeps its
 * screenshots in {@code build/run/clientGameTest/screenshots/}. Parts: the screen (CS1 to CS4, CS6), 200 displays
 * (CS7 to CS9), fluid fog (CS10 to CS12, CS22), the aim pose (CS16), item use seen on the client (CS14), the portal
 * overlay and sound (CS18, CS19) and client emitters (CS20).
 */
public class B1000ClientGameTest implements FabricClientGameTest {
    private static final int Y = 100;

    private static void check(boolean condition, String message) {
        if (!condition) {
            throw new AssertionError(message);
        }
    }

    private static ServerPlayer player(TestServerContext server) {
        return server.computeOnServer(s -> s.getPlayerList().getPlayers().getFirst());
    }

    @Override
    public void runTest(ClientGameTestContext context) {
        context.runOnClient(B1000Client::listenToSounds);
        try (TestSingleplayerContext world = context.worldBuilder().create()) {
            TestServerContext server = world.getServer();
            server.runCommand("time set noon");
            server.runCommand("weather clear");
            server.runOnServer(s -> s.getPlayerList().getPlayers().getFirst().setGameMode(GameType.CREATIVE));
            build(server);
            world.getConnection().waitForChunksRender();
            run("screen", () -> screen(context, world));
            run("displays", () -> displays(context, world));
            run("fog", () -> fog(context, world));
            run("aimPose", () -> aimPose(context));
            run("usingItem", () -> usingItem(context, world));
            run("portals", () -> portals(context, world));
            run("particles", () -> particles(context, world));
            B1000Spike.record("client-summary", "\"fogMixinCalls\":" + B1000Spike.fogMixinCalls + ",\"mixinConfigs\":"
                    + B1000Spike.q(B1000Spike.mixinConfigNames())
                    + ",\"fogInsert\":" + B1000Spike.q(B1000Client.fogInsert) + ",\"fogList\":" + B1000Spike.q(B1000Client.fogListClass));
        }
    }

    /** Runs one part; a failure is recorded, not thrown, so the other parts still run. */
    private static void run(String part, Runnable body) {
        long t0 = System.nanoTime();
        try {
            body.run();
            B1000Spike.record("part", "\"part\":" + B1000Spike.q(part) + ",\"ok\":true,\"ms\":" + (System.nanoTime() - t0) / 1_000_000);
        } catch (Throwable e) {
            java.io.StringWriter sw = new java.io.StringWriter();
            e.printStackTrace(new java.io.PrintWriter(sw));
            B1000Spike.record("part", "\"part\":" + B1000Spike.q(part) + ",\"ok\":false,\"error\":" + B1000Spike.q(sw.toString().lines().limit(12).toList()));
        }
    }

    /** Stone at y 99 and air above over the whole test area. */
    private static void build(TestServerContext server) {
        server.runOnServer(s -> {
            ServerLevel level = s.overworld();
            for (int x = -8; x <= 130; x++) {
                for (int z = -24; z <= 32; z++) {
                    level.setBlock(new BlockPos(x, Y - 1, z), Blocks.STONE.defaultBlockState(), 2);
                    for (int y = Y; y <= Y + 20; y++) {
                        level.setBlock(new BlockPos(x, y, z), Blocks.AIR.defaultBlockState(), 2);
                    }
                }
            }
        });
    }

    private static void fly(TestServerContext server) {
        server.runOnServer(s -> {
            ServerPlayer p = s.getPlayerList().getPlayers().getFirst();
            p.getAbilities().flying = p.isCreative();
            p.onUpdateAbilities();
        });
    }

    private static void place(ClientGameTestContext context, TestSingleplayerContext world, double x, double y, double z, float yaw, float pitch) {
        TestServerContext server = world.getServer();
        fly(server);
        server.runCommand(String.format(Locale.ROOT, "tp @a %.2f %.2f %.2f %.1f %.1f", x, y, z, yaw, pitch));
        fly(server);
        context.waitTicks(5);
        context.getInput().lookAt(yaw, pitch);
        world.getConnection().waitForChunksRender();
        context.waitTicks(5);
        context.runOnClient(mc -> mc.gui.toastManager().clear());
    }

    // ---- pixels ----

    private static int count(Path path, IntPredicate argb) {
        try (InputStream in = Files.newInputStream(path); NativeImage image = NativeImage.read(in)) {
            int n = 0;
            for (int y = 0; y < image.getHeight(); y++) {
                for (int x = 0; x < image.getWidth(); x++) {
                    if (argb.test(image.getPixel(x, y))) {
                        n++;
                    }
                }
            }
            return n;
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    /** Mean colour and size of a screenshot, as JSON. */
    private static String mean(Path path) {
        try (InputStream in = Files.newInputStream(path); NativeImage image = NativeImage.read(in)) {
            long r = 0, g = 0, b = 0;
            int n = image.getWidth() * image.getHeight();
            for (int y = 0; y < image.getHeight(); y++) {
                for (int x = 0; x < image.getWidth(); x++) {
                    int p = image.getPixel(x, y);
                    r += (p >> 16) & 255;
                    g += (p >> 8) & 255;
                    b += p & 255;
                }
            }
            return String.format(Locale.ROOT, "{\"w\":%d,\"h\":%d,\"mean\":[%d,%d,%d]}", image.getWidth(), image.getHeight(), r / n, g / n, b / n);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static boolean near(int p, int r, int g, int b, int tolerance) {
        return Math.abs(((p >> 16) & 255) - r) <= tolerance && Math.abs(((p >> 8) & 255) - g) <= tolerance && Math.abs((p & 255) - b) <= tolerance;
    }

    private static boolean purple(int p) {
        int r = (p >> 16) & 255;
        int g = (p >> 8) & 255;
        int b = p & 255;
        return b > 120 && r > 60 && g * 2 < r && b > r;
    }

    private static boolean green(int p) {
        int r = (p >> 16) & 255;
        int g = (p >> 8) & 255;
        int b = p & 255;
        return g > 120 && r * 2 < g && b * 2 < g;
    }

    // ---- CS1 to CS4, CS6: the screen ----

    private static void screen(ClientGameTestContext context, TestSingleplayerContext world) {
        place(context, world, 0.5, Y, -20.5, 0f, 0f);
        TestServerContext server = world.getServer();
        AtomicReference<SimpleContainerData> data = new AtomicReference<>();
        int[] values = {12, 24, 70000, -5, 65536, 123456789, 32768, 1};
        server.runOnServer(s -> {
            ServerPlayer p = s.getPlayerList().getPlayers().getFirst();
            SimpleContainerData d = new SimpleContainerData(B1000Menu.DATA);
            for (int i = 0; i < values.length; i++) {
                d.set(i, values[i]);
            }
            SimpleContainer c = new SimpleContainer(6);
            c.setItem(0, new ItemStack(Items.RAW_IRON, 3));
            c.setItem(2, new ItemStack(Items.COAL, 2));
            p.openMenu(new B1000MenuProvider(new B1000Spike.Opening("b1000:screen", 6), c, d));
            data.set(d);
        });
        context.waitForScreen(B1000Screen.class);
        context.waitTicks(5);
        String seen = context.computeOnClient(mc -> {
            B1000Screen screen = (B1000Screen) mc.gui.screen();
            B1000Menu menu = screen.getMenu();
            StringBuilder dv = new StringBuilder();
            for (int i = 0; i < B1000Menu.DATA; i++) {
                dv.append(i > 0 ? "," : "").append(menu.data.get(i));
            }
            return "\"screenClass\":" + B1000Spike.q(screen.getClass().getName()) + ",\"opening\":" + B1000Spike.q(menu.opening)
                    + ",\"menuSlots\":" + menu.slots.size() + ",\"slotPositions\":" + B1000Spike.q(screen.slotPositions())
                    + ",\"left\":" + screen.left() + ",\"top\":" + screen.top() + ",\"guiScale\":" + mc.getWindow().getGuiScale()
                    + ",\"clientData\":[" + dv + "],\"slot0\":" + B1000Spike.q(menu.slots.get(0).getItem()) + ",\"fraction\":" + screen.fraction()
                    + ",\"backgroundsDrawn\":" + B1000Draw.backgrounds;
        });
        Path half = context.takeScreenshot("b1000_screen_half");
        int panel = count(half, p -> near(p, 0, 128, 128, 6));
        int barHalf = count(half, p -> near(p, 255, 128, 0, 6));
        server.runOnServer(s -> data.get().set(0, 24));
        context.waitTicks(5);
        Path full = context.takeScreenshot("b1000_screen_full");
        int barFull = count(full, p -> near(p, 255, 128, 0, 6));
        float fractionAfter = context.computeOnClient(mc -> ((B1000Screen) mc.gui.screen()).fraction());
        B1000Spike.record("cs2-screen", seen + ",\"panelPixels\":" + panel + ",\"barPixelsHalf\":" + barHalf + ",\"barPixelsFull\":" + barFull
                + ",\"fractionAfterServerChange\":" + fractionAfter);
        server.runOnServer(s -> s.getPlayerList().getPlayers().getFirst().closeContainer());
        context.waitTicks(5);
    }

    // ---- CS7 to CS9: 200 displays ----

    private static void displays(ClientGameTestContext context, TestSingleplayerContext world) {
        TestServerContext server = world.getServer();
        place(context, world, 10.0, Y + 7, -2.0, 0f, 35f);
        List<String> out = new ArrayList<>();
        out.add(time(context, "no_displays", 0));
        server.runOnServer(s -> {
            ServerLevel level = s.overworld();
            for (int x = 0; x < 20; x++) {
                for (int z = 4; z < 14; z++) {
                    BlockPos pos = new BlockPos(x, Y, z);
                    level.setBlock(pos, B1000Spike.DISPLAY.defaultBlockState(), 3);
                    ((B1000DisplayBlockEntity) level.getBlockEntity(pos)).show(new ItemStack(Items.DIAMOND_SWORD));
                }
            }
        });
        context.waitTicks(10);
        world.getConnection().waitForChunksRender();
        int shownOnClient = context.computeOnClient(mc -> {
            int n = 0;
            for (int x = 0; x < 20; x++) {
                for (int z = 4; z < 14; z++) {
                    if (mc.level.getBlockEntity(new BlockPos(x, Y, z)) instanceof B1000DisplayBlockEntity be && !be.item().isEmpty()) {
                        n++;
                    }
                }
            }
            return n;
        });
        B1000DisplayRenderer.drawItem = false;
        B1000DisplayRenderer.drawModel = false;
        out.add(time(context, "displays_nothing_drawn", 200));
        B1000DisplayRenderer.drawItem = true;
        out.add(time(context, "items", 200));
        context.takeScreenshot("b1000_displays_items");
        B1000DisplayRenderer.drawItem = false;
        B1000DisplayRenderer.drawModel = true;
        out.add(time(context, "models", 200));
        B1000DisplayRenderer.drawItem = true;
        out.add(time(context, "items_and_models", 200));
        context.takeScreenshot("b1000_displays_both");
        clear(server);
        for (int n : new int[] {50, 100, 400}) {
            server.runOnServer(s -> {
                ServerLevel level = s.overworld();
                for (int i = 0; i < n; i++) {
                    BlockPos pos = new BlockPos(i % 20, Y, 4 + i / 20);
                    level.setBlock(pos, B1000Spike.DISPLAY.defaultBlockState(), 3);
                    ((B1000DisplayBlockEntity) level.getBlockEntity(pos)).show(new ItemStack(Items.DIAMOND_SWORD));
                }
            });
            context.waitTicks(10);
            world.getConnection().waitForChunksRender();
            out.add(time(context, "items_and_models", n));
            clear(server);
        }
        B1000Spike.record("cs9-displays", "\"clientBlockEntitiesWithItem\":" + shownOnClient + ",\"modes\":[" + String.join(",", out) + "]");
    }

    private static void clear(TestServerContext server) {
        server.runOnServer(s -> {
            ServerLevel level = s.overworld();
            for (int x = 0; x < 20; x++) {
                for (int z = 4; z < 24; z++) {
                    level.setBlock(new BlockPos(x, Y, z), Blocks.AIR.defaultBlockState(), 3);
                }
            }
        });
    }

    /** Wall time of 100 client ticks (one frame each under the client GameTest) after a 20-tick warm-up. */
    private static String time(ClientGameTestContext context, String mode, int displays) {
        context.waitTicks(20);
        int submitted0 = B1000DisplayRenderer.submitted;
        int frames0 = B1000Client.frames.get();
        long t0 = System.nanoTime();
        context.waitTicks(100);
        long ns = System.nanoTime() - t0;
        int submitted = B1000DisplayRenderer.submitted - submitted0;
        int frames = B1000Client.frames.get() - frames0;
        return String.format(Locale.ROOT, "{\"mode\":\"%s\",\"displays\":%d,\"msPerTick\":%.2f,\"frames\":%d,\"msPerFrame\":%.2f,\"submitsPerFrame\":%.1f}",
                mode, displays, ns / 1e6 / 100, frames, frames == 0 ? -1.0 : ns / 1e6 / frames, frames == 0 ? 0.0 : submitted / (double) frames);
    }

    // ---- CS10 to CS12, CS22: fog ----

    private static Block fluidBlock(String path) {
        return BuiltInRegistries.BLOCK.getValue(Identifier.fromNamespaceAndPath("msm_test", path));
    }

    private static String cameraFogType(Minecraft mc) {
        Object camera = mc.gameRenderer.mainCamera();
        for (String name : List.of("getFluidInCamera", "getFogType")) {
            try {
                Method m = camera.getClass().getMethod(name);
                return name + "=" + m.invoke(camera);
            } catch (ReflectiveOperationException ignored) {
                // the other version's name
            }
        }
        return "?";
    }

    private static void fog(ClientGameTestContext context, TestSingleplayerContext world) {
        TestServerContext server = world.getServer();
        List<String> pools = List.of("fluid_water", "fluid_lava", "vanilla_water", "vanilla_lava");
        server.runOnServer(s -> {
            ServerLevel level = s.overworld();
            for (int i = 0; i < pools.size(); i++) {
                String path = pools.get(i);
                BlockState fill = switch (path) {
                    case "vanilla_water" -> Blocks.WATER.defaultBlockState();
                    case "vanilla_lava" -> Blocks.LAVA.defaultBlockState();
                    default -> fluidBlock(path).defaultBlockState();
                };
                int x0 = 30 + i * 12;
                for (int x = x0 - 1; x <= x0 + 7; x++) {
                    for (int z = -1; z <= 7; z++) {
                        for (int y = Y; y <= Y + 4; y++) {
                            boolean edge = x == x0 - 1 || x == x0 + 7 || z == -1 || z == 7;
                            level.setBlock(new BlockPos(x, y, z), edge ? Blocks.STONE.defaultBlockState() : fill, 3);
                        }
                    }
                }
            }
        });
        server.runCommand("effect give @a minecraft:fire_resistance 600 0 true");
        server.runCommand("effect give @a minecraft:water_breathing 600 0 true");
        context.waitTicks(10);
        List<String> out = new ArrayList<>();
        for (int i = 0; i < pools.size(); i++) {
            int x0 = 30 + i * 12;
            place(context, world, x0 + 3.5, Y + 1, 0.8, 0f, 10f);
            context.waitTicks(10);
            String name = "b1000_fog_" + pools.get(i);
            Path shot = context.takeScreenshot(name);
            String type = context.computeOnClient(B1000ClientGameTest::cameraFogType);
            out.add("{\"pool\":" + B1000Spike.q(pools.get(i)) + ",\"cameraFog\":" + B1000Spike.q(type) + ",\"vanillaFog\":" + B1000Client.lastFogText
                    + ",\"screenshot\":" + mean(shot) + "}");
        }
        // Our own environment for fluid_water: magenta, ending at 5 blocks.
        Identifier still = BuiltInRegistries.FLUID.getKey(fluidBlock("fluid_water").defaultBlockState().getFluidState().getType());
        B1000FogEnvironment.fluid = still;
        place(context, world, 30 + 3.5, Y + 1, 0.8, 0f, 10f);
        context.waitTicks(10);
        Path ours = context.takeScreenshot("b1000_fog_fluid_water_own_environment");
        int magenta = count(ours, p -> near(p, 255, 0, 255, 40));
        out.add("{\"pool\":\"fluid_water with B1000FogEnvironment\",\"fluidId\":" + B1000Spike.q(still) + ",\"typeHandedToEnvironment\":"
                + B1000Spike.q(B1000FogEnvironment.lastType) + ",\"environmentApplied\":" + B1000FogEnvironment.applied + ",\"fogAfter\":"
                + B1000Client.lastFogText + ",\"magentaPixels\":" + magenta + ",\"screenshot\":" + mean(ours) + "}");
        // The Mixin route: no environment of our own; the probe changes what setupFog returned.
        B1000FogEnvironment.fluid = null;
        context.waitTicks(3);
        B1000FogEnvironment.fluid = still;
        // On 26.3 our environment is also in the list (magenta); the Mixin's cyan shows it runs after and wins.
        B1000Client.mixinOverride = true;
        B1000FogEnvironment.red = 0f;
        B1000FogEnvironment.green = 1f;
        B1000FogEnvironment.blue = 1f;
        B1000FogEnvironment.end = 3f;
        context.waitTicks(10);
        Path viaMixin = context.takeScreenshot("b1000_fog_fluid_water_mixin");
        int cyan = count(viaMixin, p -> near(p, 0, 255, 255, 40));
        out.add("{\"pool\":\"fluid_water with the Mixin probe changing setupFog's result\",\"mixinOverrides\":" + B1000Client.mixinOverrides
                + ",\"fogAfter\":" + B1000Client.lastFogText + ",\"cyanPixels\":" + cyan + ",\"screenshot\":" + mean(viaMixin) + "}");
        B1000Client.mixinOverride = false;
        B1000FogEnvironment.red = 1f;
        B1000FogEnvironment.green = 0f;
        B1000FogEnvironment.blue = 1f;
        B1000FogEnvironment.end = 5f;
        B1000FogEnvironment.fluid = null;
        B1000Spike.record("cs12-fog", "\"fogInsert\":" + B1000Spike.q(B1000Client.fogInsert) + ",\"fogList\":" + B1000Spike.q(B1000Client.fogListClass)
                + ",\"fogMixinCalls\":" + B1000Spike.fogMixinCalls + ",\"pools\":[" + String.join(",", out) + "]");
        place(context, world, 0.5, Y, -20.5, 0f, 0f);
    }

    // ---- CS16: the aim pose ----

    private static String arms(SkeletonModel<SkeletonRenderState> model) {
        return String.format(Locale.ROOT, "{\"rightArm\":[%.4f,%.4f,%.4f],\"leftArm\":[%.4f,%.4f,%.4f],\"head\":[%.4f,%.4f,%.4f]}",
                model.rightArm.xRot, model.rightArm.yRot, model.rightArm.zRot, model.leftArm.xRot, model.leftArm.yRot, model.leftArm.zRot,
                model.head.xRot, model.head.yRot, model.head.zRot);
    }

    private static void aimPose(ClientGameTestContext context) {
        String out = context.computeOnClient(mc -> {
            ModelPart root = mc.getEntityModels().bakeLayer(ModelLayers.SKELETON);
            SkeletonModel<SkeletonRenderState> model = new SkeletonModel<>(root);
            List<String> rows = new ArrayList<>();
            for (String pose : List.of("EMPTY", "BOW_AND_ARROW", "CROSSBOW_CHARGE", "CROSSBOW_HOLD")) {
                for (float[] head : new float[][] {{0f, 0f}, {30f, 0f}, {0f, -20f}, {-45f, 25f}}) {
                    for (boolean aggressive : new boolean[] {true, false}) {
                        SkeletonRenderState s = new SkeletonRenderState();
                        s.mainArm = HumanoidArm.RIGHT;
                        s.rightArmPose = HumanoidModel.ArmPose.valueOf(pose);
                        s.leftArmPose = HumanoidModel.ArmPose.EMPTY;
                        s.isAggressive = aggressive;
                        s.isHoldingBow = pose.equals("BOW_AND_ARROW");
                        s.isUsingItem = !pose.equals("EMPTY");
                        s.ticksUsingItem = 10f;
                        s.yRot = head[0];
                        s.xRot = head[1];
                        model.setupAnim(s);
                        rows.add(String.format(Locale.ROOT, "{\"pose\":\"%s\",\"headYawDeg\":%.0f,\"headPitchDeg\":%.0f,\"aggressive\":%s,\"parts\":%s}",
                                pose, head[0], head[1], aggressive, arms(model)));
                    }
                }
            }
            return String.join(",", rows);
        });
        B1000Spike.record("cs16-aim", "\"model\":\"SkeletonModel baked from ModelLayers.SKELETON, setupAnim on a SkeletonRenderState\",\"rows\":[" + out + "]");
    }

    // ---- CS14 on the client ----

    private static void usingItem(ClientGameTestContext context, TestSingleplayerContext world) {
        TestServerContext server = world.getServer();
        place(context, world, 0.5, Y, -20.5, 0f, 0f);
        AtomicReference<UUID> bow = new AtomicReference<>();
        AtomicReference<UUID> xbow = new AtomicReference<>();
        server.runOnServer(s -> {
            ServerLevel level = s.overworld();
            Mob a = EntityTypes.ZOMBIE.create(level, EntitySpawnReason.COMMAND);
            a.snapTo(-1.5, Y, -17.5, 180f, 0f);
            a.setNoAi(true);
            a.setItemInHand(InteractionHand.MAIN_HAND, new ItemStack(Items.BOW));
            level.addFreshEntity(a);
            Mob b = EntityTypes.ZOMBIE.create(level, EntitySpawnReason.COMMAND);
            b.snapTo(2.5, Y, -17.5, 180f, 0f);
            b.setNoAi(true);
            b.setItemInHand(InteractionHand.MAIN_HAND, new ItemStack(Items.CROSSBOW));
            b.setItemInHand(InteractionHand.OFF_HAND, new ItemStack(Items.ARROW, 8));
            level.addFreshEntity(b);
            a.startUsingItem(InteractionHand.MAIN_HAND);
            b.startUsingItem(InteractionHand.MAIN_HAND);
            bow.set(a.getUUID());
            xbow.set(b.getUUID());
        });
        context.waitTicks(12);
        String seen = context.computeOnClient(mc -> {
            StringBuilder sb = new StringBuilder();
            for (Entity e : mc.level.entitiesForRendering()) {
                if (e instanceof LivingEntity l && (e.getUUID().equals(bow.get()) || e.getUUID().equals(xbow.get()))) {
                    ItemStack held = l.getMainHandItem();
                    ItemStack used = l.getUseItem();
                    boolean usingProp = new IsUsingItem().get(held, mc.level, l, 0, ItemDisplayContext.THIRD_PERSON_RIGHT_HAND);
                    float duration = new UseDuration(false).get(held, mc.level, l, 0);
                    float pull = new CrossbowPull().get(held, mc.level, l, 0);
                    sb.append(sb.length() > 0 ? "," : "").append(String.format(Locale.ROOT,
                            "{\"held\":\"%s\",\"clientIsUsingItem\":%s,\"clientTicksUsing\":%d,\"clientUseItem\":\"%s\",\"prop_using_item\":%s,\"prop_use_duration\":%.1f,\"prop_crossbow_pull\":%.3f}",
                            BuiltInRegistries.ITEM.getKey(held.getItem()), l.isUsingItem(), l.getTicksUsingItem(), BuiltInRegistries.ITEM.getKey(used.getItem()),
                            usingProp, duration, pull));
                }
            }
            return sb.toString();
        });
        context.takeScreenshot("b1000_zombies_using_bow_and_crossbow");
        B1000Spike.record("cs14-client", "\"mobs\":[" + seen + "]");
        server.runCommand("kill @e[type=zombie]");
        context.waitTicks(3);
    }

    // ---- CS18, CS19: the portal overlay and sound ----

    private static float intensity(Minecraft mc) {
        return mc.player == null ? -1f : mc.player.portalEffectIntensity;
    }

    private static void portals(ClientGameTestContext context, TestSingleplayerContext world) {
        TestServerContext server = world.getServer();
        // A vanilla nether portal: obsidian frame on the X axis at z -15, inside x 91..92, y Y..Y+2.
        server.runOnServer(s -> {
            ServerLevel level = s.overworld();
            for (int x = 90; x <= 93; x++) {
                for (int y = Y - 1; y <= Y + 3; y++) {
                    boolean frame = x == 90 || x == 93 || y == Y - 1 || y == Y + 3;
                    BlockState state = frame ? Blocks.OBSIDIAN.defaultBlockState()
                            : Blocks.NETHER_PORTAL.defaultBlockState().setValue(NetherPortalBlock.AXIS, Direction.Axis.X);
                    level.setBlock(new BlockPos(x, y, -15), state, 18);
                }
            }
            BlockState quiet = fluidBlock("portal_quiet").defaultBlockState();
            level.setBlock(new BlockPos(110, Y, -15), quiet, 18);
            level.setBlock(new BlockPos(110, Y + 1, -15), quiet, 18);
        });
        server.runOnServer(s -> s.getPlayerList().getPlayers().getFirst().setGameMode(GameType.SURVIVAL));
        place(context, world, 92.0, Y, -17.5, 0f, 0f);
        context.waitTicks(5);
        int triggers0 = B1000Client.portalTriggers.get();
        server.runCommand(String.format(Locale.ROOT, "tp @a %.2f %d %.2f 0 0", 92.0, Y, -14.5));
        List<String> curve = new ArrayList<>();
        Path vanilla = null;
        Path heldBack = null;
        Path own = null;
        for (int t = 1; t <= 60; t++) {
            context.waitTick();
            curve.add(String.format(Locale.ROOT, "%.4f", context.computeOnClient(B1000ClientGameTest::intensity)));
            if (t == 40) {
                vanilla = context.takeScreenshot("b1000_portal_vanilla_overlay");
                B1000Client.holdBackVanillaPortal = true;
            } else if (t == 44) {
                heldBack = context.takeScreenshot("b1000_portal_held_back");
                B1000Client.ownOverlay = 0.6f;
            } else if (t == 48) {
                own = context.takeScreenshot("b1000_portal_own_overlay");
                B1000Client.holdBackVanillaPortal = false;
                B1000Client.ownOverlay = 0f;
            }
        }
        int triggersIn = B1000Client.portalTriggers.get() - triggers0;
        server.runCommand(String.format(Locale.ROOT, "tp @a %.2f %d %.2f 0 0", 92.0, Y, -19.5));
        List<String> decay = new ArrayList<>();
        for (int t = 1; t <= 20; t++) {
            context.waitTick();
            decay.add(String.format(Locale.ROOT, "%.4f", context.computeOnClient(B1000ClientGameTest::intensity)));
        }
        String vanillaPart = "\"vanilla\":{\"curveInPortal\":" + B1000Spike.q(String.join(" ", curve)) + ",\"decayAfterLeaving\":"
                + B1000Spike.q(String.join(" ", decay)) + ",\"portalTriggerSounds\":" + triggersIn + ",\"purpleVanilla\":" + count(vanilla, B1000ClientGameTest::purple)
                + ",\"purpleHeldBack\":" + count(heldBack, B1000ClientGameTest::purple) + ",\"greenOwnOverlay\":" + count(own, B1000ClientGameTest::green)
                + ",\"purpleWithOwnOverlay\":" + count(own, B1000ClientGameTest::purple) + ",\"meanVanilla\":" + mean(vanilla) + ",\"meanHeldBack\":"
                + mean(heldBack) + ",\"meanOwnOverlay\":" + mean(own) + "}";
        // The runtime's portal_quiet (overlay false: Transition.NONE), left before its 7-tick delay.
        context.waitTicks(10);
        int triggers1 = B1000Client.portalTriggers.get();
        server.runCommand(String.format(Locale.ROOT, "tp @a %.2f %d %.2f 0 0", 110.5, Y, -14.5));
        List<String> quiet = new ArrayList<>();
        for (int t = 1; t <= 5; t++) {
            context.waitTick();
            quiet.add(String.format(Locale.ROOT, "%.4f", context.computeOnClient(B1000ClientGameTest::intensity)));
        }
        server.runCommand(String.format(Locale.ROOT, "tp @a %.2f %d %.2f 0 0", 110.5, Y, -19.5));
        int triggersQuiet = B1000Client.portalTriggers.get() - triggers1;
        context.waitTicks(20);
        // Forced intensity away from any portal: vanilla's overlay, held back, and our own picture in its place.
        place(context, world, 110.5, Y, -19.5, 0f, 0f);
        B1000Client.forceIntensity = 0.8f;
        context.waitTicks(5);
        Path forced = context.takeScreenshot("b1000_forced_vanilla_overlay");
        B1000Client.holdBackVanillaPortal = true;
        context.waitTicks(3);
        Path forcedHeld = context.takeScreenshot("b1000_forced_held_back");
        B1000Client.ownOverlay = 0.6f;
        context.waitTicks(3);
        Path forcedOwn = context.takeScreenshot("b1000_forced_own_overlay");
        float forcedValue = context.computeOnClient(B1000ClientGameTest::intensity);
        B1000Client.forceIntensity = -1f;
        B1000Client.holdBackVanillaPortal = false;
        B1000Client.ownOverlay = 0f;
        context.waitTicks(30);
        B1000Spike.record("cs18-cs19-portal", vanillaPart + ",\"portal_quiet\":{\"curve\":" + B1000Spike.q(String.join(" ", quiet))
                + ",\"portalTriggerSounds\":" + triggersQuiet + "},\"forced\":{\"intensity\":" + forcedValue + ",\"purpleVanilla\":"
                + count(forced, B1000ClientGameTest::purple) + ",\"purpleHeldBack\":" + count(forcedHeld, B1000ClientGameTest::purple)
                + ",\"greenOwn\":" + count(forcedOwn, B1000ClientGameTest::green) + ",\"purpleWithOwn\":" + count(forcedOwn, B1000ClientGameTest::purple)
                + ",\"meanVanilla\":" + mean(forced) + ",\"meanHeldBack\":" + mean(forcedHeld) + ",\"meanOwn\":" + mean(forcedOwn)
                + "},\"soundsHeard\":" + B1000Client.soundsHeard.get());
        server.runOnServer(s -> s.getPlayerList().getPlayers().getFirst().setGameMode(GameType.CREATIVE));
    }

    // ---- CS20: client emitters ----

    private static void particles(ClientGameTestContext context, TestSingleplayerContext world) {
        TestServerContext server = world.getServer();
        place(context, world, 120.5, Y + 2, -20.5, 0f, 20f);
        server.runOnServer(s -> {
            ServerLevel level = s.overworld();
            for (int i = 0; i < 20; i++) {
                Mob z = EntityTypes.ZOMBIE.create(level, EntitySpawnReason.COMMAND);
                z.snapTo(112.5 + (i % 10) * 1.8, Y, -12.5 + (i / 10) * 3, 180f, 0f);
                z.setNoAi(true);
                z.setSilent(true);
                level.addFreshEntity(z);
            }
        });
        for (int i = 0; i < 5; i++) {
            server.runCommand(String.format(Locale.ROOT, "summon snowball %.1f %d %.1f {NoGravity:1b}", 114.5 + i * 3, Y + 3, -14.5));
        }
        context.waitTicks(10);
        List<String> rows = new ArrayList<>();
        for (int rate : new int[] {0, 100, 500, 2000}) {
            B1000Client.emitPerTick = rate;
            context.waitTicks(20);
            int e0 = B1000Client.emitted.get();
            int f0 = B1000Client.frames.get();
            long t0 = System.nanoTime();
            context.waitTicks(60);
            long ns = System.nanoTime() - t0;
            int emitted = B1000Client.emitted.get() - e0;
            int frames = B1000Client.frames.get() - f0;
            String particles = context.computeOnClient(mc -> mc.particleEngine.countParticles());
            rows.add(String.format(Locale.ROOT, "{\"perTick\":%d,\"msPerTick\":%.2f,\"frames\":%d,\"msPerFrame\":%.2f,\"emittedPerTick\":%.1f,\"liveParticles\":\"%s\"}",
                    rate, ns / 1e6 / 60, frames, frames == 0 ? -1.0 : ns / 1e6 / frames, emitted / 60.0, particles));
            if (rate == 500) {
                context.takeScreenshot("b1000_emitters_500");
            }
        }
        B1000Client.emitPerTick = 0;
        int sources = context.computeOnClient(mc -> {
            int n = 0;
            for (Entity e : mc.level.entitiesForRendering()) {
                if ((e instanceof LivingEntity && e != mc.player) || e instanceof net.minecraft.world.entity.projectile.Projectile) {
                    n++;
                }
            }
            return n;
        });
        // Hand positions against the eye, first and third person.
        server.runOnServer(s -> s.getPlayerList().getPlayers().getFirst().setItemInHand(InteractionHand.MAIN_HAND, new ItemStack(Items.STICK)));
        List<String> hands = new ArrayList<>();
        for (CameraType camera : new CameraType[] {CameraType.FIRST_PERSON, CameraType.THIRD_PERSON_BACK}) {
            for (float[] look : new float[][] {{0f, 0f}, {90f, 0f}, {0f, 45f}}) {
                context.runOnClient(mc -> mc.options.setCameraType(camera));
                context.getInput().lookAt(look[0], look[1]);
                context.waitTicks(3);
                hands.add(context.computeOnClient(mc -> {
                    Vec3 rope = mc.player.getRopeHoldPosition(1f).subtract(mc.player.position());
                    Vec3 eye = mc.player.getEyePosition(1f).subtract(mc.player.position());
                    return String.format(Locale.ROOT, "{\"camera\":\"%s\",\"yaw\":%.0f,\"pitch\":%.0f,\"ropeHold\":[%.3f,%.3f,%.3f],\"eye\":[%.3f,%.3f,%.3f]}",
                            camera, look[0], look[1], rope.x, rope.y, rope.z, eye.x, eye.y, eye.z);
                }));
            }
        }
        context.runOnClient(mc -> mc.options.setCameraType(CameraType.FIRST_PERSON));
        B1000Spike.record("cs20-particles", "\"sources\":" + sources + ",\"rates\":[" + String.join(",", rows) + "],\"hands\":[" + String.join(",", hands) + "]");
        server.runCommand("kill @e[type=!player]");
    }
}
