package dev.mcsupermods.runtime.registry;

import com.google.gson.JsonElement;
import com.mojang.serialization.JsonOps;
import net.minecraft.core.HolderGetter;
import net.minecraft.resources.RegistryOps;

/**
 * Version seam (ADR 0038 D2; B1410): JSON registry ops over the registries a loot table modifier is given, a getters'
 * provider ({@code HolderGetter.Provider}) on every loader. 26.4: {@code RegistryOps.create} takes the getters' provider itself.
 */
public final class JsonRegistryOps {
    private JsonRegistryOps() {}

    /** JSON ops over {@code registries}. */
    public static RegistryOps<JsonElement> of(HolderGetter.Provider registries) {
        return RegistryOps.create(JsonOps.INSTANCE, registries);
    }
}
