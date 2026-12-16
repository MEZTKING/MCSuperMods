package dev.mcsupermods.runtime.registry;

import dev.mcsupermods.runtime.platform.ModEvents;
import java.util.ArrayList;
import java.util.List;
import java.util.function.BiConsumer;
import java.util.function.Consumer;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;
import net.minecraft.world.item.CreativeModeTab;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.ItemLike;

/**
 * Creative tabs, NeoForge (ADR 0096 D2; ADR 0159 D3; B1408): vanilla's tab builder, and a tab's contents through
 * NeoForge's {@code BuildCreativeModeTabContentsEvent}, posted each time a tab builds them. A reorder runs after every
 * addition (Fabric's later phase): the tab's shown and searched stacks are taken out, reordered and put back.
 */
public final class CreativeTabEvents {
    private CreativeTabEvents() {}

    /** A new tab's builder. */
    public static CreativeModeTab.Builder builder() {
        return CreativeModeTab.builder();
    }

    /** Adds {@code item} to the end of {@code tab}. */
    public static void add(ResourceKey<CreativeModeTab> tab, ItemLike item) {
        ModEvents.creativeTabs().add(event -> {
            if (event.getTabKey().equals(tab)) {
                event.accept(item);
            }
        });
    }

    /** Adds what {@code items} gives to the end of {@code tab}, each time it builds. */
    public static void addAll(ResourceKey<CreativeModeTab> tab, Consumer<Consumer<ItemLike>> items) {
        ModEvents.creativeTabs().add(event -> {
            if (event.getTabKey().equals(tab)) {
                items.accept(event::accept);
            }
        });
    }

    /** Reorders {@code tab}'s shown and searched stacks after every addition ({@code phase} names it on Fabric). */
    public static void reorder(ResourceKey<CreativeModeTab> tab, Identifier phase, BiConsumer<List<ItemStack>, List<ItemStack>> reorder) {
        ModEvents.creativeTabOrder().add(event -> {
            if (!event.getTabKey().equals(tab)) {
                return;
            }
            List<ItemStack> before = new ArrayList<>(event.getParentEntries());
            before.addAll(event.getSearchEntries());
            List<ItemStack> shown = new ArrayList<>(event.getParentEntries());
            List<ItemStack> searched = new ArrayList<>(event.getSearchEntries());
            reorder.accept(shown, searched);
            // 1.21.11's NeoForge has no removeIf (javap, 2026-12-16; B1417): each entry there before is removed by itself.
            before.forEach(stack -> event.remove(stack, CreativeModeTab.TabVisibility.PARENT_AND_SEARCH_TABS));
            shown.forEach(stack -> event.accept(stack, CreativeModeTab.TabVisibility.PARENT_TAB_ONLY));
            searched.forEach(stack -> event.accept(stack, CreativeModeTab.TabVisibility.SEARCH_TAB_ONLY));
        });
    }
}
