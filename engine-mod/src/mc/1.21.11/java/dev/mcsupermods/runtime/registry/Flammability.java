package dev.mcsupermods.runtime.registry;

import net.fabricmc.fabric.api.registry.FlammableBlockRegistry;
import net.minecraft.world.level.block.Block;

/**
 * Version seam (ADR 0038 D2): fire odds for {@code msm:flammable} (ADR 0067 D3).
 * 26.3: Fabric's {@link FlammableBlockRegistry} ({@code fabric-content-registries-v0}). Its {@code add(block, burn,
 * spread)} takes the numbers in the order of vanilla's {@code FireBlock.setFlammable} (planks 5, 20), which are the
 * format's {@code burn_odds} and {@code ignite_odds}.
 *
 * <p>1.21.11 (ADR 0158 D8): 26.3's file unchanged, which compiles against 1.21.11 as Loom maps it; the in-game check is
 * B1395's. Where this note names 26.3, 1.21.11 is meant to behave the same.
 */
final class Flammability {
    private Flammability() {}

    static void register(Block block, int burnOdds, int igniteOdds) {
        FlammableBlockRegistry.getDefaultInstance().add(block, burnOdds, igniteOdds);
    }
}
