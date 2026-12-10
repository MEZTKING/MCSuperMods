package dev.mcsupermods.runtime.gametest;

import com.mojang.brigadier.suggestion.Suggestion;
import com.mojang.brigadier.suggestion.Suggestions;
import dev.mcsupermods.runtime.MsmRuntime;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import net.fabricmc.fabric.api.client.gametest.v1.FabricClientGameTest;
import net.fabricmc.fabric.api.client.gametest.v1.context.ClientGameTestContext;
import net.fabricmc.fabric.api.client.gametest.v1.context.TestSingleplayerContext;

/**
 * Client GameTest for project commands on a joined client (ADR 0096 D1, ADR 0111 D2 as amended after B525; ADR 0149
 * D3, B1211), run by {@code ./gradlew runClientGameTest [-Pmc=26.4]} (headless: see {@code MsmParticleClientGameTest}).
 * The test world holds {@code /msm_keys} (definition {@code cmd_keys}), whose four arguments are the key types
 * {@code structure}, {@code structure_or_tag}, {@code advancement} and {@code recipe}: on 26.3 a registry-checked
 * argument over structures disconnected every client that was sent the command tree (B525), and on 26.4 they use the
 * merged {@code resource} and {@code resource_or_tag} types vanilla's own {@code /place structure} uses. Checks: the
 * client is still in the world after the tree was sent and some ticks more; chat's completion of {@code /msm_k} offers
 * {@code msm_keys}; the client's tree reads {@code /msm_keys} with its four argument nodes.
 */
public class MsmCommandClientGameTest implements FabricClientGameTest {
    private static final String LINE = "msm_keys minecraft:village_plains #minecraft:village minecraft:story/root minecraft:oak_planks";

    private static void check(boolean condition, String message) {
        if (!condition) {
            throw new AssertionError(message);
        }
    }

    private static boolean connected(ClientGameTestContext context) {
        return context.computeOnClient(mc -> mc.getConnection() != null && mc.level != null && mc.player != null);
    }

    @Override
    public void runTest(ClientGameTestContext context) {
        try (TestSingleplayerContext world = context.worldBuilder().create()) {
            world.getConnection().waitForChunksRender();
            context.waitTicks(20);
            check(connected(context), "the client left the world after it was sent the command tree");
            CompletableFuture<Suggestions> future = context.computeOnClient(mc -> ClientCommandTree.suggest(mc, "msm_k"));
            context.waitFor(mc -> future.isDone(), 100);
            List<String> offered = future.join().getList().stream().map(Suggestion::getText).toList();
            check(offered.contains("msm_keys"), "chat does not offer /msm_keys for /msm_k: " + offered);
            ClientCommandTree.Parsed parsed = context.computeOnClient(mc -> ClientCommandTree.parse(mc, LINE));
            check(parsed.nodes().equals(List.of("msm_keys", "structure", "structure_or_tag", "advancement", "recipe")),
                    "the client's tree read " + parsed.nodes() + " of /" + LINE + " (unread: '" + parsed.unread() + "')");
            context.waitTicks(20);
            check(connected(context), "the client left the world");
            MsmRuntime.LOGGER.info("[{}] B1211 command tree on the client: /msm_k offers {}; /msm_keys read as {}",
                    MsmRuntime.MOD_ID, offered, parsed.nodes());
        }
    }
}
