package dev.mcsupermods.runtime.gametest;

import dev.mcsupermods.runtime.platform.ModFiles;
import dev.mcsupermods.runtime.registry.portal.PortalTravel;
import java.util.Map;
import java.util.Set;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.resources.Identifier;
import net.minecraft.world.level.block.Portal;

/**
 * Server GameTests of the client batch's emitters, fog and portal overlay (B1007; ADR 0142 D5, D8, D9 as amended after
 * B1000 CS22): on a dedicated server the client-only Mixin config {@code msm_runtime.client.mixins.json} applies nothing
 * (Fabric leaves it off, NeoForge has it with no target on a server) while {@code msm_runtime.mixins.json} applies (so
 * the fog Mixin never loads there), and a portal's overlay object gives
 * the NONE transition on the server too (vanilla's portal code reads it on both sides).
 */
public class MsmClientMixinServerGameTest {
    @GameTest
    public void theClientMixinConfigIsNotOnADedicatedServer(GameTestHelper helper) {
        if (!ModFiles.isClient()) {
            Map<String, Set<String>> configs = ClientBatchPixels.mixinConfigTargets();
            helper.assertTrue(configs.containsKey("msm_runtime.mixins.json"), "the runtime's Mixin config is missing: " + configs.keySet());
            // Fabric leaves the client config off a server (fabric.mod.json's "environment": "client"); NeoForge names every
            // config in neoforge.mods.toml, so it is there but its Mixins, all in its "client" list, target nothing.
            Set<String> client = configs.get("msm_runtime.client.mixins.json");
            helper.assertTrue(client == null || client.isEmpty(), "the client Mixin config applies on a server: " + client);
        }
        helper.succeed();
    }

    @GameTest
    public void anOverlayObjectHasNoVanillaTransition(GameTestHelper helper) {
        Portal own = (Portal) BuiltInRegistries.BLOCK.getValue(Identifier.fromNamespaceAndPath("msm_test", "portal_travel_own_overlay"));
        Portal basic = (Portal) BuiltInRegistries.BLOCK.getValue(Identifier.fromNamespaceAndPath("msm_test", "portal_basic"));
        helper.assertTrue(own.getLocalTransition() == Portal.Transition.NONE, "portal_travel_own_overlay: " + own.getLocalTransition());
        helper.assertTrue(basic.getLocalTransition() == Portal.Transition.CONFUSION, "portal_basic: " + basic.getLocalTransition());
        helper.assertTrue(PortalTravel.ownOverlay(((net.minecraft.world.level.block.Block) own).defaultBlockState()).isPresent(),
                "portal_travel_own_overlay has no overlay object");
        helper.assertTrue(PortalTravel.ownOverlay(((net.minecraft.world.level.block.Block) basic).defaultBlockState()).isEmpty(),
                "portal_basic has an overlay object");
        helper.succeed();
    }
}
