package dev.mcsupermods.runtime.gametest;

import dev.mcsupermods.runtime.client.portal.PortalClient;
import dev.mcsupermods.runtime.client.portal.PortalCurve;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import net.fabricmc.fabric.api.client.gametest.v1.FabricClientGameTest;
import net.fabricmc.fabric.api.client.gametest.v1.context.ClientGameTestContext;
import net.fabricmc.fabric.api.client.gametest.v1.context.TestServerContext;
import net.fabricmc.fabric.api.client.gametest.v1.context.TestSingleplayerContext;
import net.minecraft.client.Minecraft;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.NetherPortalBlock;
import net.minecraft.world.level.block.Portal;
import net.minecraft.world.level.block.state.BlockState;

/**
 * Client GameTest for a portal's own overlay (ADR 0142 D9 as amended after B1000 CS18 and CS19), run by
 * {@code ./gradlew runClientGameTest [-Pmc=26.4]} (headless: see {@code MsmParticleClientGameTest}). A survival player
 * (the portal delay gamerule raised, so nobody travels):
 *
 * <ul>
 *   <li>stands in a vanilla nether portal until vanilla's own strength stops rising: its maximum is
 *       {@link PortalCurve#MAX} (the value B1000 left to verify);
 *   <li>stands in {@code portal_travel_own_overlay} (an overlay object: a green picture, the sound {@code msm_test:chime},
 *       {@code wobble: true}): the portal's transition is NONE, the entry sound is played once, the strength follows
 *       {@link PortalCurve} up to its maximum, the player's {@code portalEffectIntensity} follows it (the wobble), the
 *       screen is mostly the picture's green and vanilla's purple is held back; after leaving the strength falls to 0;
 *   <li>stands in {@code portal_travel_own_tint} (a blue tint only, no wobble): the overlay is drawn and the player's
 *       {@code portalEffectIntensity} stays 0.
 * </ul>
 *
 * <p>The sound itself cannot be heard on a headless client (no audio device; an in-game check, ADR 0142 D15). The
 * screenshots {@code msm_portal_*} are not compared or committed.
 */
public class MsmPortalOverlayClientGameTest implements FabricClientGameTest {
    private static final int Y = 100;
    private static final int Z = -15;
    private static final int VANILLA_X = 400;
    private static final int OWN_X = 410;
    private static final int TINT_X = 416;

    private static void check(boolean condition, String message) {
        if (!condition) {
            throw new AssertionError(message);
        }
    }

    private static Portal portal(String path) {
        return (Portal) BuiltInRegistries.BLOCK.getValue(Identifier.fromNamespaceAndPath("msm_test", path));
    }

    @Override
    public void runTest(ClientGameTestContext context) {
        check(portal("portal_basic").getLocalTransition() == Portal.Transition.CONFUSION, "overlay true keeps vanilla's transition");
        check(portal("portal_quiet").getLocalTransition() == Portal.Transition.NONE, "overlay false has none");
        check(portal("portal_travel_own_overlay").getLocalTransition() == Portal.Transition.NONE, "an overlay object has none of vanilla's");
        try (TestSingleplayerContext world = context.worldBuilder().create()) {
            TestServerContext server = world.getServer();
            server.runCommand("time set noon");
            server.runCommand("weather clear");
            server.runCommand("gamerule players_nether_portal_default_delay 10000");
            build(server);
            server.runOnServer(s -> s.getPlayerList().getPlayers().getFirst().setGameMode(GameType.SURVIVAL));
            stand(context, world, VANILLA_X + 1.0, Z - 2.5);
            ClientTestCalls.waitForChunksRender(world);
            vanillaMaximum(context, world);
            own(context, world);
            tint(context, world);
        }
    }

    /** Stone under the test row; a vanilla nether portal and the two project portals, two blocks tall, in the row z -15. */
    private static void build(TestServerContext server) {
        server.runOnServer(s -> {
            ServerLevel level = s.overworld();
            for (int x = VANILLA_X - 4; x <= TINT_X + 4; x++) {
                for (int z = Z - 8; z <= Z + 8; z++) {
                    level.setBlock(new BlockPos(x, Y - 1, z), Blocks.STONE.defaultBlockState(), 2);
                    for (int y = Y; y <= Y + 5; y++) {
                        level.setBlock(new BlockPos(x, y, z), Blocks.AIR.defaultBlockState(), 2);
                    }
                }
            }
            for (int x = VANILLA_X - 1; x <= VANILLA_X + 2; x++) {
                for (int y = Y - 1; y <= Y + 3; y++) {
                    boolean frame = x == VANILLA_X - 1 || x == VANILLA_X + 2 || y == Y - 1 || y == Y + 3;
                    BlockState state = frame ? Blocks.OBSIDIAN.defaultBlockState()
                            : Blocks.NETHER_PORTAL.defaultBlockState().setValue(NetherPortalBlock.AXIS, Direction.Axis.X);
                    level.setBlock(new BlockPos(x, y, Z), state, 18);
                }
            }
            for (int[] at : new int[][] {{OWN_X, 0}, {TINT_X, 1}}) {
                BlockState state = ((net.minecraft.world.level.block.Block) portal(at[1] == 0 ? "portal_travel_own_overlay" : "portal_travel_own_tint"))
                        .defaultBlockState();
                level.setBlock(new BlockPos(at[0], Y, Z), state, 18);
                level.setBlock(new BlockPos(at[0], Y + 1, Z), state, 18);
            }
        });
    }

    private static void stand(ClientGameTestContext context, TestSingleplayerContext world, double x, double z) {
        world.getServer().runCommand(String.format(Locale.ROOT, "tp @a %.2f %d %.2f 0 0", x, Y, z));
        ClientTestCalls.lookAt(context, 0, 0);
    }

    private static float vanillaIntensity(Minecraft mc) {
        return mc.player == null ? -1f : mc.player.portalEffectIntensity;
    }

    /** Vanilla's own strength stops rising at {@link PortalCurve#MAX}. */
    private static void vanillaMaximum(ClientGameTestContext context, TestSingleplayerContext world) {
        context.waitTicks(5);
        stand(context, world, VANILLA_X + 1.0, Z + 0.5);
        float max = 0f;
        List<String> curve = new ArrayList<>();
        for (int t = 1; t <= 110; t++) {
            context.waitTick();
            float now = context.computeOnClient(MsmPortalOverlayClientGameTest::vanillaIntensity);
            curve.add(String.format(Locale.ROOT, "%.4f", now));
            max = Math.max(max, now);
        }
        check(Math.abs(max - PortalCurve.MAX) < 1e-4, "vanilla's portal strength reached " + max + ", not " + PortalCurve.MAX + ": " + curve);
        stand(context, world, VANILLA_X + 1.0, Z - 2.5);
        context.waitTicks(40);
        check(context.computeOnClient(MsmPortalOverlayClientGameTest::vanillaIntensity) == 0f, "vanilla's strength did not fall to 0");
    }

    private static void own(ClientGameTestContext context, TestSingleplayerContext world) {
        int sounds = PortalClient.soundsPlayed();
        int frames = PortalClient.framesDrawn();
        stand(context, world, OWN_X + 0.5, Z + 0.5);
        List<String> curve = new ArrayList<>();
        float last = 0f;
        Path shot = null;
        for (int t = 1; t <= 100; t++) {
            context.waitTick();
            float[] now = context.computeOnClient(mc -> new float[] {PortalClient.intensity(), vanillaIntensity(mc)});
            curve.add(String.format(Locale.ROOT, "%.4f/%.4f", now[0], now[1]));
            check(now[0] >= last - 1e-6 && now[0] - last <= 2 * PortalCurve.RISE + 1e-5, "the strength jumped: " + curve);
            check(now[0] <= PortalCurve.MAX + 1e-6, "the strength passed the maximum: " + curve);
            check(Math.abs(now[1] - now[0]) < 1e-6, "the wobble does not follow the strength: " + curve);
            last = now[0];
            if (t == 95) {
                shot = context.takeScreenshot("msm_portal_own_overlay");
            }
        }
        check(Math.abs(last - PortalCurve.MAX) < 1e-6, "the strength did not reach the maximum: " + curve);
        check(PortalClient.soundsPlayed() == sounds + 1, "entry sounds played: " + (PortalClient.soundsPlayed() - sounds));
        check(PortalClient.framesDrawn() > frames, "the overlay was not drawn");
        int all = ClientBatchPixels.size(shot);
        int green = ClientBatchPixels.count(shot, ClientBatchPixels::green);
        int purple = ClientBatchPixels.count(shot, ClientBatchPixels::purple);
        check(green * 2 > all, "the overlay's green covers " + green + " of " + all + " pixels");
        check(purple < all / 100, "vanilla's purple was drawn: " + purple + " pixels");
        stand(context, world, OWN_X + 0.5, Z - 2.5);
        List<String> fall = new ArrayList<>();
        for (int t = 1; t <= 25; t++) {
            context.waitTick();
            fall.add(String.format(Locale.ROOT, "%.4f", PortalClient.intensity()));
        }
        check(PortalClient.intensity() == 0f, "the strength did not fall to 0: " + fall);
        check(context.computeOnClient(MsmPortalOverlayClientGameTest::vanillaIntensity) == 0f, "the wobble stayed after leaving");
    }

    private static void tint(ClientGameTestContext context, TestSingleplayerContext world) {
        int frames = PortalClient.framesDrawn();
        int sounds = PortalClient.soundsPlayed();
        stand(context, world, TINT_X + 0.5, Z + 0.5);
        for (int t = 1; t <= 40; t++) {
            context.waitTick();
            check(context.computeOnClient(MsmPortalOverlayClientGameTest::vanillaIntensity) == 0f, "a portal without wobble wobbles");
        }
        check(PortalClient.intensity() > 0.3f, "the tint portal's strength is " + PortalClient.intensity());
        context.takeScreenshot("msm_portal_own_tint");
        check(PortalClient.framesDrawn() > frames, "the tint was not drawn");
        check(PortalClient.soundsPlayed() == sounds, "a portal without a sound played one");
        stand(context, world, TINT_X + 0.5, Z - 2.5);
        context.waitTicks(25);
    }
}
