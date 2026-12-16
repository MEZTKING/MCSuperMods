package dev.mcsupermods.runtime.gametest;

import net.fabricmc.fabric.api.event.registry.RegistryAttribute;
import net.fabricmc.fabric.api.event.registry.RegistryAttributeHolder;
import net.minecraft.core.Registry;

/**
 * Loader seam of the GameTests (ADR 0159 D4; B1405): what the loader does with a built-in registry. Fabric: Fabric API's
 * registry attributes.
 */
final class TestRegistries {
    private TestRegistries() {}

    /** Whether the loader syncs {@code registry} to a joining client, so the client must have the same entries. */
    static boolean isSynced(Registry<?> registry) {
        return RegistryAttributeHolder.get(registry).hasAttribute(RegistryAttribute.SYNCED);
    }
}
