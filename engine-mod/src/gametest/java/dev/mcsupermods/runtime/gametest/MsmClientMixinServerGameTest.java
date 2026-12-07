package dev.mcsupermods.runtime.gametest;

import dev.mcsupermods.runtime.registry.portal.PortalTravel;
import java.util.List;
import net.fabricmc.api.EnvType;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.resources.Identifier;
import net.minecraft.world.level.block.Portal;

/**
 * Server GameTests of the client batch's emitters, fog and portal overlay (B1007; ADR 0142 D5, D8, D9 as amended after
 * B1000 CS22): on a dedicated server the client-only Mixin config {@code msm_runtime.client.mixins.json} is not applied
 * while {@code msm_runtime.mixins.json} is (so the fog Mixin never loads there), and a portal's overlay object gives
 * the NONE transition on the server too (vanilla's portal code reads it on both sides).
 */
public class MsmClientMixinServerGameTest {
    @GameTest
    public void theClientMixinConfigIsNotOnADedicatedServer(GameTestHelper helper) {
        if (FabricLoader.getInstance().getEnvironmentType() == EnvType.SERVER) {
            List<String> configs = ClientBatchPixels.mixinConfigs();
            helper.assertTrue(configs.contains("msm_runtime.mixins.json"), "the runtime's Mixin config is missing: " + configs);
            helper.assertFalse(configs.contains("msm_runtime.client.mixins.json"), "the client Mixin config is on a server: " + configs);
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
