package dev.mcsupermods.runtime.registry;

import java.util.List;
import java.util.function.BiConsumer;
import java.util.function.Consumer;
import net.fabricmc.fabric.api.event.Event;
import net.fabricmc.fabric.api.itemgroup.v1.FabricItemGroup;
import net.fabricmc.fabric.api.itemgroup.v1.ItemGroupEvents;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;
import net.minecraft.world.item.CreativeModeTab;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.ItemLike;

/**
 * Version seam (ADR 0038 D2, ADR 0096 D2, ADR 0158 D8): Fabric's creative tab module, renamed between versions.
 * 1.21.11 (Fabric API 0.141.7+1.21.11): {@code net.fabricmc.fabric.api.itemgroup.v1} ({@code FabricItemGroup},
 * {@code ItemGroupEvents.modifyEntriesEvent}, {@code FabricItemGroupEntries}; checked with {@code javap}, 2026-12-16).
 */
public final class CreativeTabEvents {
    private CreativeTabEvents() {}

    /** A builder for a mod's own tab. */
    public static CreativeModeTab.Builder builder() {
        return FabricItemGroup.builder();
    }

    /** Adds {@code item} at the end of {@code tab}'s page when the tab is built. */
    public static void add(ResourceKey<CreativeModeTab> tab, ItemLike item) {
        ItemGroupEvents.modifyEntriesEvent(tab).register(entries -> entries.accept(item));
    }

    /** When {@code tab} is built, {@code items} adds its items, in order, at the end of the tab's page. */
    public static void addAll(ResourceKey<CreativeModeTab> tab, Consumer<Consumer<ItemLike>> items) {
        ItemGroupEvents.modifyEntriesEvent(tab).register(entries -> items.accept(entries::accept));
    }

    /**
     * Runs {@code reorder} on {@code tab}'s page and search stacks (mutable lists) in the listener phase {@code phase},
     * which runs after the default phase, so after every item was added.
     */
    public static void reorder(ResourceKey<CreativeModeTab> tab, Identifier phase, BiConsumer<List<ItemStack>, List<ItemStack>> reorder) {
        Event<ItemGroupEvents.ModifyEntries> event = ItemGroupEvents.modifyEntriesEvent(tab);
        event.addPhaseOrdering(Event.DEFAULT_PHASE, phase);
        event.register(phase, entries -> reorder.accept(entries.getDisplayStacks(), entries.getSearchTabStacks()));
    }
}
