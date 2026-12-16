package dev.mcsupermods.runtime.registry;

import com.google.gson.JsonElement;
import com.mojang.serialization.JsonOps;
import java.util.Optional;
import net.minecraft.core.HolderGetter;
import net.minecraft.core.HolderLookup;
import net.minecraft.core.Registry;
import net.minecraft.resources.RegistryOps;
import net.minecraft.resources.ResourceKey;

/**
 * Version seam (ADR 0038 D2; B1410): JSON registry ops over the registries a loot table modifier is given, a getters'
 * provider ({@code HolderGetter.Provider}) on every loader. 26.3: a lookups' provider (Fabric's) as it is, a getters' provider (NeoForge's loot event) through
 * {@code RegistryOps.RegistryInfoLookup}.
 */
public final class JsonRegistryOps {
    private JsonRegistryOps() {}

    /** JSON ops over {@code registries}. */
    public static RegistryOps<JsonElement> of(HolderGetter.Provider registries) {
        if (registries instanceof HolderLookup.Provider lookups) {
            return RegistryOps.create(JsonOps.INSTANCE, lookups);
        }
        return RegistryOps.create(JsonOps.INSTANCE, new RegistryOps.RegistryInfoLookup() {
            @Override
            @SuppressWarnings("unchecked")
            public <E> Optional<HolderGetter<E>> lookup(ResourceKey<? extends Registry<? extends E>> key) {
                return registries.lookup(key).map(getter -> (HolderGetter<E>) getter);
            }
        });
    }
}
