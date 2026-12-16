package dev.mcsupermods.runtime.registry;

import com.google.gson.JsonElement;
import com.mojang.serialization.JsonOps;
import net.minecraft.core.HolderGetter;
import net.minecraft.core.HolderLookup;
import net.minecraft.resources.RegistryOps;

/**
 * Version seam (ADR 0038 D2; B1410): JSON registry ops over the registries a loot table modifier is given, a getters'
 * provider ({@code HolderGetter.Provider}) on every loader. 1.21.11: a lookups' provider, the only one its loader (Fabric) gives; NeoForge on 1.21.11 is B1417's.
 */
public final class JsonRegistryOps {
    private JsonRegistryOps() {}

    /** JSON ops over {@code registries}. */
    public static RegistryOps<JsonElement> of(HolderGetter.Provider registries) {
        if (registries instanceof HolderLookup.Provider lookups) {
            return RegistryOps.create(JsonOps.INSTANCE, lookups);
        }
        throw new IllegalArgumentException("1.21.11 reads registry JSON over a lookups' provider, not " + registries);
    }
}
