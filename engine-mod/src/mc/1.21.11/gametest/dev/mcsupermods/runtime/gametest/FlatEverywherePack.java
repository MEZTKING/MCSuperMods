package dev.mcsupermods.runtime.gametest;

import net.fabricmc.fabric.api.resource.v1.ResourceLoader;
import net.fabricmc.fabric.api.resource.v1.pack.PackActivationType;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.resources.Identifier;

/**
 * 1.21.11 only (B1395b): the GameTest world flat in every dimension. 1.21.11's {@code GameTestServer.create} builds its
 * world from {@code WorldPresets.FLAT}, whose Nether and End are the noise ones (26.x's uses
 * {@code FLAT_ALL_DIMENSIONS}), so the portal travel tests' flat ground was missing there. The built-in pack
 * {@code resourcepacks/flat_everywhere/} gives {@code minecraft:flat} a flat Nether (basalt deltas) and End as 26.x's
 * preset does; it is registered as a {@link PackActivationType#NORMAL} pack, which the GameTest server enables (it turns
 * on every available pack) and a world made in the game does not, so the client GameTests' worlds keep the game's own
 * {@code minecraft:flat} and open again without the "experimental settings" screen.
 */
final class FlatEverywherePack {
    private FlatEverywherePack() {}

    static void register() {
        ResourceLoader.registerBuiltinPack(Identifier.fromNamespaceAndPath("msm_runtime_gametest", "flat_everywhere"),
                FabricLoader.getInstance().getModContainer("msm_runtime_gametest").orElseThrow(), PackActivationType.NORMAL);
    }
}
