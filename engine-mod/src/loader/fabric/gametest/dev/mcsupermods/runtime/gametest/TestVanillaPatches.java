package dev.mcsupermods.runtime.gametest;

/**
 * Loader seam of the GameTests (ADR 0159 D4; B1410): where the loader changes a vanilla block a test compares the runtime's
 * own with. Fabric: none, vanilla's pot is Mojang's.
 */
final class TestVanillaPatches {
    private TestVanillaPatches() {}

    /** Whether vanilla's flower pot, potted, swaps its plant for another plant it takes. */
    static boolean flowerPotSwapsPlants() {
        return false;
    }
}
