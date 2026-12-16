package dev.mcsupermods.runtime.gametest;

import dev.mcsupermods.runtime.client.RenderCalls;
import dev.mcsupermods.runtime.client.fluid.FluidFogTable;
import dev.mcsupermods.runtime.registry.fluid.MsmFluids;
import java.nio.file.Path;
import java.util.List;
import java.util.Locale;
import net.fabricmc.fabric.api.client.gametest.v1.FabricClientGameTest;
import net.fabricmc.fabric.api.client.gametest.v1.context.ClientGameTestContext;
import net.fabricmc.fabric.api.client.gametest.v1.context.TestServerContext;
import net.fabricmc.fabric.api.client.gametest.v1.context.TestSingleplayerContext;
import net.minecraft.core.BlockPos;
import net.minecraft.resources.Identifier;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.state.BlockState;

/**
 * Client GameTest for a project fluid's own fog (ADR 0142 D5 and D11 as amended after B1000 CS10 to CS12, CS22), run by
 * {@code ./gradlew runClientGameTest [-Pmc=26.4]} (headless: see {@code MsmParticleClientGameTest}). The client Mixin
 * config {@code msm_runtime.client.mixins.json} is active, then the camera goes under three pools in turn, looking at
 * the far wall:
 *
 * <ul>
 *   <li>{@code fog_tinted} (fog magenta, 0 to 3 blocks): most of the screen is the fog's magenta and the fog Mixin
 *       applied it ({@link FluidFogTable#applied()} grew). Without {@code client.fog.FogRendererMixin} the fluid shows
 *       water's dark blue fog and this fails;
 *   <li>{@code fluid_water} (a project fluid without {@code fog}) and vanilla water: no magenta, and the Mixin applied
 *       nothing.
 * </ul>
 *
 * <p>Pixels are counted inside the test (B1000's pattern); the screenshots {@code msm_fog_<pool>} are not compared or
 * committed (they show Mojang's textures).
 */
public class MsmFogClientGameTest implements FabricClientGameTest {
    private static final int Y = 100;
    private static final int X0 = 200;
    private static final List<String> POOLS = List.of("fog_tinted", "fluid_water", "vanilla_water");

    private static void check(boolean condition, String message) {
        if (!condition) {
            throw new AssertionError(message);
        }
    }

    private static int x0(int i) {
        return X0 + i * 12;
    }

    @Override
    public void runTest(ClientGameTestContext context) {
        List<String> configs = ClientBatchPixels.mixinConfigs();
        check(configs.contains("msm_runtime.client.mixins.json"), "the client Mixin config is not active: " + configs);
        check(!FluidFogTable.isEmpty(), "no project fluid has a fog");
        try (TestSingleplayerContext world = context.worldBuilder().create()) {
            TestServerContext server = world.getServer();
            server.runCommand("time set noon");
            server.runCommand("weather clear");
            server.runOnServer(s -> s.getPlayerList().getPlayers().getFirst().setGameMode(GameType.CREATIVE));
            build(server);
            ClientTestCalls.waitForChunksRender(world);
            server.runCommand("effect give @a minecraft:water_breathing 600 0 true");
            for (int i = 0; i < POOLS.size(); i++) {
                pool(context, world, i);
            }
        }
    }

    /** Stone at y 99 and a walled pool four deep per fluid, 7 by 7 inside. */
    private static void build(TestServerContext server) {
        server.runOnServer(s -> {
            ServerLevel level = s.overworld();
            for (int i = 0; i < POOLS.size(); i++) {
                BlockState fill = switch (POOLS.get(i)) {
                    case "vanilla_water" -> Blocks.WATER.defaultBlockState();
                    default -> MsmFluids.get(Identifier.fromNamespaceAndPath("msm_test", POOLS.get(i))).orElseThrow().block()
                            .defaultBlockState();
                };
                int x0 = x0(i);
                for (int x = x0 - 1; x <= x0 + 7; x++) {
                    for (int z = -1; z <= 7; z++) {
                        level.setBlock(new BlockPos(x, Y - 1, z), Blocks.STONE.defaultBlockState(), 2);
                        for (int y = Y; y <= Y + 6; y++) {
                            boolean edge = x == x0 - 1 || x == x0 + 7 || z == -1 || z == 7;
                            BlockState state = y > Y + 3 ? Blocks.AIR.defaultBlockState() : edge ? Blocks.STONE.defaultBlockState() : fill;
                            level.setBlock(new BlockPos(x, y, z), state, 2);
                        }
                    }
                }
            }
        });
    }

    private static void pool(ClientGameTestContext context, TestSingleplayerContext world, int i) {
        TestServerContext server = world.getServer();
        String name = POOLS.get(i);
        server.runOnServer(s -> {
            ServerPlayer p = s.getPlayerList().getPlayers().getFirst();
            p.getAbilities().flying = true;
            p.onUpdateAbilities();
        });
        server.runCommand(String.format(Locale.ROOT, "tp @a %.2f %d %.2f 0 10", x0(i) + 3.5, Y + 1, 0.8));
        context.waitTicks(5);
        ClientTestCalls.lookAt(context, 0, 10);
        ClientTestCalls.waitForChunksRender(world);
        context.waitTicks(10);
        context.runOnClient(mc -> ClientTestCalls.clearToasts(mc));
        long before = FluidFogTable.applied();
        Path shot = context.takeScreenshot("msm_fog_" + name);
        long applied = FluidFogTable.applied() - before;
        int all = ClientBatchPixels.size(shot);
        int magenta = ClientBatchPixels.count(shot, p -> ClientBatchPixels.near(p, 255, 0, 255, 40));
        String camera = context.computeOnClient(mc -> RenderCalls.mainCamera(mc.gameRenderer).blockPosition().toShortString());
        if (name.equals("fog_tinted")) {
            check(applied > 0, "the fog Mixin did not apply fog_tinted's fog (camera at " + camera + ")");
            check(magenta * 2 > all, "fog_tinted: " + magenta + " of " + all + " pixels are the fog's magenta (camera at " + camera + ")");
        } else {
            check(applied == 0, name + ": the fog Mixin applied a fog " + applied + " times");
            check(magenta < all / 100, name + ": " + magenta + " magenta pixels without a fog of its own");
        }
    }
}
