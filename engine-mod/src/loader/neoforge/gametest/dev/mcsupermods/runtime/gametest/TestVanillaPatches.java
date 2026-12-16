package dev.mcsupermods.runtime.gametest;

/**
 * Loader seam of the GameTests (ADR 0159 D4; B1410): where the loader changes a vanilla block a test compares the runtime's
 * own with. NeoForge: its flower pot hands the potted plant back when used with another plant the pot takes, where Mojang's keeps it and consumes the use; the project's pot keeps Mojang's behaviour.
 */
final class TestVanillaPatches {
    private TestVanillaPatches() {}

    /** Whether vanilla's flower pot, potted, swaps its plant for another plant it takes. */
    static boolean flowerPotSwapsPlants() {
        return true;
    }
}
