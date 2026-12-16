package dev.mcsupermods.runtime.registry;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.function.Function;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerLifecycleEvents;
import net.fabricmc.fabric.api.item.v1.DefaultItemComponentEvents;
import net.minecraft.core.HolderLookup;
import net.minecraft.core.component.DataComponentType;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;
import net.minecraft.world.item.Item;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): an item component whose value is made once the registries are complete (an
 * item named by id, a tag of a data pack registry). 1.21.11: {@code Item.Properties} has no delayed components (checked
 * with {@code javap}, 2026-12-16), so the value is made each time a server's data packs load, with that server's
 * registries (on {@code SERVER_STARTING}, before any level loads, and after each {@code /reload}), and set on the item's
 * default components through Fabric's {@code DefaultItemComponentEvents} context: the context the {@code MODIFY} event
 * hands over when the built-in registries freeze is kept, and its {@code modify} sets an item's components whenever it
 * is called. A null value leaves the component unset. A stack made before the data packs loaded keeps the components it
 * was made with, as on 26.x.
 */
public final class DelayedComponents {
    private DelayedComponents() {}

    private static final List<Pending<?>> PENDING = new ArrayList<>();
    private static DefaultItemComponentEvents.ModifyContext context;
    private static boolean listening;

    /**
     * Sets {@code type} on the item {@code item} (built from {@code props}) to what {@code value} makes from the
     * registries.
     */
    public static <T> Item.Properties delayed(Item.Properties props, Identifier item, DataComponentType<T> type,
            Function<HolderLookup.Provider, T> value) {
        PENDING.add(new Pending<>(item, type, value));
        if (!listening) {
            listening = true;
            DefaultItemComponentEvents.MODIFY.register(modify -> context = modify);
            ServerLifecycleEvents.SERVER_STARTING.register(server -> apply(server.registryAccess()));
            ServerLifecycleEvents.END_DATA_PACK_RELOAD.register((server, resources, success) -> {
                if (success) {
                    apply(server.registryAccess());
                }
            });
        }
        return props;
    }

    private static synchronized void apply(HolderLookup.Provider registries) {
        if (context == null) {
            return;
        }
        for (Pending<?> pending : PENDING) {
            pending.apply(context, registries);
        }
    }

    private record Pending<T>(Identifier item, DataComponentType<T> type, Function<HolderLookup.Provider, T> value) {
        void apply(DefaultItemComponentEvents.ModifyContext context, HolderLookup.Provider registries) {
            Optional<Item> found = BuiltInRegistries.ITEM.getOptional(item);
            if (found.isEmpty()) {
                return;
            }
            T made = value.apply(registries);
            // Set again after a reload, or taken off when the new data packs no longer make it.
            context.modify(found.get(), builder -> builder.set(type, made));
        }
    }
}
