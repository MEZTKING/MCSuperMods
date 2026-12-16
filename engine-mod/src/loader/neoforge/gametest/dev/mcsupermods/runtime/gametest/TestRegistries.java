package dev.mcsupermods.runtime.gametest;

import net.minecraft.core.Registry;

/**
 * Loader seam of the GameTests (ADR 0159 D4; B1410): what the loader does with a built-in registry. NeoForge: the
 * registry's own sync flag.
 */
final class TestRegistries {
    private TestRegistries() {}

    /** Whether the loader syncs {@code registry} to a joining client, so the client must have the same entries. */
    static boolean isSynced(Registry<?> registry) {
        return registry.doesSync();
    }
}
