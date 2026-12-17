package dev.mcsupermods.runtime.gametest;

import dev.mcsupermods.runtime.MsmRuntime;
import java.util.LinkedHashMap;
import java.util.Map;
import net.fabricmc.fabric.api.client.gametest.v1.FabricClientGameTest;
import net.fabricmc.fabric.api.client.gametest.v1.context.ClientGameTestContext;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;
import net.minecraft.world.level.block.Block;

/**
 * Client GameTest for the chunk layer of see-through project blocks (ADR 0163 D4; ADR 0158 F11), run by
 * {@code ./gradlew runClientGameTest [-Pmc=1.21.11]} (headless: see {@code MsmParticleClientGameTest}). Three project
 * blocks of the GameTest mod draw with MSM's own 16 by 16 pictures on {@code minecraft:block/cube_all}:
 * {@code msm_test:layer_solid} (every pixel solid), {@code layer_cutout} (solid and clear pixels only, as a grate) and
 * {@code layer_translucent} (a solid frame round a half see-through pane). Once the client has loaded its resources, each
 * block's layer ({@code ClientTestCalls.chunkLayer}) must be the one its pictures ask for, as 26.x picks it: solid,
 * cutout and translucent. On 1.21.11 that is the runtime's own work ({@code client/BlockLayers}); without it both
 * see-through blocks read {@code SOLID} there and this fails (B1492). On 26.x the game picks every face's layer itself,
 * and the test shows the runtime leaves it so. (Minecraft's own glass is cutout on 1.21.11 and translucent on 26.3 by
 * this same rule, its picture differing, so the test draws with its own pictures.)
 */
public class MsmBlockLayersClientGameTest implements FabricClientGameTest {
    @Override
    public void runTest(ClientGameTestContext context) {
        Map<String, String> expected = new LinkedHashMap<>();
        expected.put("layer_solid", "SOLID");
        expected.put("layer_cutout", "CUTOUT");
        expected.put("layer_translucent", "TRANSLUCENT");
        context.waitTicks(1);
        Map<String, String> actual = context.computeOnClient(mc -> {
            Map<String, String> out = new LinkedHashMap<>();
            for (String path : expected.keySet()) {
                Block block = BuiltInRegistries.BLOCK.getValue(Identifier.fromNamespaceAndPath("msm_test", path));
                out.put(path, ClientTestCalls.chunkLayer(mc, block.defaultBlockState()));
            }
            return out;
        });
        MsmRuntime.LOGGER.info("[{}] B1492 the project blocks' chunk layers: {}", MsmRuntime.MOD_ID, actual);
        if (!actual.equals(expected)) {
            throw new AssertionError("the project blocks' chunk layers: expected " + expected + ", was " + actual);
        }
    }
}
