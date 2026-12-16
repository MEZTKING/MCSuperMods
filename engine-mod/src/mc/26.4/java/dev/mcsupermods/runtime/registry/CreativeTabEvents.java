package dev.mcsupermods.runtime.registry;

import java.util.List;
import java.util.function.BiConsumer;
import java.util.function.Consumer;
import net.fabricmc.fabric.api.creativetab.v1.CreativeModeTabEvents;
import net.fabricmc.fabric.api.creativetab.v1.FabricCreativeModeTab;
import net.fabricmc.fabric.api.event.Event;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;
import net.minecraft.world.item.CreativeModeTab;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.ItemLike;

/**
 * Version seam (ADR 0038 D2, ADR 0096 D2, ADR 0158 D8): Fabric's creative tab module, renamed between versions. 26.x:
 * {@code net.fabricmc.fabric.api.creativetab.v1} ({@code FabricCreativeModeTab}, {@code CreativeModeTabEvents}).
 */
public final class CreativeTabEvents {
    private CreativeTabEvents() {}

    /** A builder for a mod's own tab. */
    public static CreativeModeTab.Builder builder() {
        return FabricCreativeModeTab.builder();
    }

    /** Adds {@code item} at the end of {@code tab}'s page when the tab is built. */
    public static void add(ResourceKey<CreativeModeTab> tab, ItemLike item) {
        CreativeModeTabEvents.modifyOutputEvent(tab).register(output -> output.accept(item));
    }

    /** When {@code tab} is built, {@code items} adds its items, in order, at the end of the tab's page. */
    public static void addAll(ResourceKey<CreativeModeTab> tab, Consumer<Consumer<ItemLike>> items) {
        CreativeModeTabEvents.modifyOutputEvent(tab).register(output -> items.accept(output::accept));
    }

    /**
     * Runs {@code reorder} on {@code tab}'s page and search stacks (mutable lists) in the listener phase {@code phase},
     * which runs after the default phase, so after every item was added.
     */
    public static void reorder(ResourceKey<CreativeModeTab> tab, Identifier phase, BiConsumer<List<ItemStack>, List<ItemStack>> reorder) {
        Event<CreativeModeTabEvents.ModifyOutput> event = CreativeModeTabEvents.modifyOutputEvent(tab);
        event.addPhaseOrdering(Event.DEFAULT_PHASE, phase);
        event.register(phase, output -> reorder.accept(output.getDisplayStacks(), output.getSearchTabStacks()));
    }
}
