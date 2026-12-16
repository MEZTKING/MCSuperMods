package dev.mcsupermods.runtime.registry;

import dev.mcsupermods.runtime.platform.Lifecycle;
import java.lang.reflect.Field;
import java.lang.reflect.Modifier;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.function.Function;
import net.minecraft.core.HolderLookup;
import net.minecraft.core.component.DataComponentMap;
import net.minecraft.core.component.DataComponentType;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;
import net.minecraft.world.item.Item;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): an item component whose value is made once the registries are complete (an
 * item named by id, a tag of a data pack registry). NeoForge 1.21.11 (B1417): {@code Item.Properties} has no delayed
 * components, as on Fabric 1.21.11, so the value is made each time a server's data packs load, with that server's
 * registries (when the server starts, before any level loads, and after each {@code /reload}), and set on the item's
 * default components. NeoForge's {@code Item.modifyDefaultComponentsFrom} refuses once its components event is over
 * ("Default components cannot be modified now!"), so the item's one {@code DataComponentMap} field is replaced, found by
 * its type (checked with {@code javap}, 2026-12-16), as Fabric's {@code DefaultItemComponentEvents} context does on
 * Fabric 1.21.11. A null value takes the component off. A stack made before the data packs loaded keeps the components it
 * was made with, as on 26.x.
 */
public final class DelayedComponents {
    private DelayedComponents() {}

    private static final List<Pending<?>> PENDING = new ArrayList<>();
    private static final Field COMPONENTS = componentsField();
    private static boolean listening;

    /**
     * Sets {@code type} on the item {@code item} (built from {@code props}) to what {@code value} makes from the
     * registries.
     */
    public static <T> Item.Properties delayed(Item.Properties props, Identifier item, DataComponentType<T> type,
            Function<HolderLookup.Provider, T> value) {
        synchronized (DelayedComponents.class) {
            PENDING.add(new Pending<>(item, type, value));
            if (!listening) {
                listening = true;
                Lifecycle.serverStarting(server -> apply(server.registryAccess()));
                Lifecycle.dataPackReloaded((server, success) -> {
                    if (success) {
                        apply(server.registryAccess());
                    }
                });
            }
        }
        return props;
    }

    /** {@code Item}'s one instance field of type {@code DataComponentMap}, whatever the game names it. */
    private static Field componentsField() {
        Field found = null;
        for (Field field : Item.class.getDeclaredFields()) {
            if (!Modifier.isStatic(field.getModifiers()) && field.getType() == DataComponentMap.class) {
                if (found != null) {
                    throw new IllegalStateException("Item has more than one DataComponentMap field");
                }
                found = field;
            }
        }
        if (found == null) {
            throw new IllegalStateException("Item has no DataComponentMap field");
        }
        found.setAccessible(true);
        return found;
    }

    private static synchronized void apply(HolderLookup.Provider registries) {
        for (Pending<?> pending : PENDING) {
            pending.apply(registries);
        }
    }

    private record Pending<T>(Identifier item, DataComponentType<T> type, Function<HolderLookup.Provider, T> value) {
        void apply(HolderLookup.Provider registries) {
            Optional<Item> found = BuiltInRegistries.ITEM.getOptional(item);
            if (found.isEmpty()) {
                return;
            }
            T made = value.apply(registries);
            // Set again after a reload, or taken off when the new data packs no longer make it (a null value).
            Item target = found.get();
            DataComponentMap components = DataComponentMap.builder().addAll(target.components()).set(type, made).build();
            try {
                COMPONENTS.set(target, components);
            } catch (IllegalAccessException e) {
                throw new IllegalStateException("the default components of " + item + " cannot be set", e);
            }
        }
    }
}
