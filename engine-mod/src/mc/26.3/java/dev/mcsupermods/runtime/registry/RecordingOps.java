package dev.mcsupermods.runtime.registry;

import com.google.gson.JsonElement;
import com.mojang.serialization.JsonOps;
import java.util.Optional;
import java.util.Set;
import net.minecraft.core.HolderGetter;
import net.minecraft.core.HolderLookup;
import net.minecraft.core.Registry;
import net.minecraft.core.RegistryAccess;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.RegistryOps;
import net.minecraft.resources.ResourceKey;

/**
 * Version seam (ADR 0038 D2; B1211): JSON registry ops over {@code registries} that record every registry asked for
 * and not found ({@code ComponentPassthrough} decodes item components at startup with them). 26.3: through
 * {@code RegistryOps.RegistryInfoLookup}.
 */
public final class RecordingOps {
    private RecordingOps() {}

    public static RegistryOps<JsonElement> create(RegistryAccess registries, Set<Identifier> missing) {
        return RegistryOps.create(JsonOps.INSTANCE, new RegistryOps.RegistryInfoLookup() {
            @Override
            @SuppressWarnings("unchecked")
            public <E> Optional<HolderGetter<E>> lookup(ResourceKey<? extends Registry<? extends E>> key) {
                Optional<? extends HolderLookup.RegistryLookup<E>> found = registries.lookup(key);
                if (found.isEmpty()) {
                    missing.add(key.identifier());
                }
                return found.map(l -> (HolderGetter<E>) l);
            }
        });
    }
}
