package dev.mcsupermods.runtime.registry;

import java.util.function.Function;
import net.minecraft.core.HolderLookup;
import net.minecraft.core.component.DataComponentType;
import net.minecraft.resources.Identifier;
import net.minecraft.world.item.Item;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): an item component whose value is made once the registries are complete (an
 * item named by id, a tag of a data pack registry). 26.x: {@code Item.Properties.delayedComponent}, evaluated with the
 * data packs' registries each time they load; a null value leaves the component unset.
 */
public final class DelayedComponents {
    private DelayedComponents() {}

    /**
     * Sets {@code type} on the item {@code item} (built from {@code props}) to what {@code value} makes from the
     * registries.
     */
    public static <T> Item.Properties delayed(Item.Properties props, Identifier item, DataComponentType<T> type,
            Function<HolderLookup.Provider, T> value) {
        return props.delayedComponent(type, value::apply);
    }
}
