package dev.mcsupermods.runtime.platform;

import net.fabricmc.fabric.api.loot.v3.LootTableEvents;
import net.minecraft.core.HolderGetter;
import net.minecraft.resources.ResourceKey;
import net.minecraft.world.level.storage.loot.LootPool;
import net.minecraft.world.level.storage.loot.LootTable;

/**
 * Loader seam Loot (ADR 0159 D3; ADR 0060 D3), Fabric: changing loot tables as they load, through Fabric API's
 * {@code LootTableEvents}, and adding a pool to a table's builder ({@code LootTable.Builder.pool}, a method Fabric API
 * gives the builder, which the import rule cannot see: B1400, S2).
 */
public final class Loot {
    private Loot() {}

    /** Changes a freshly loaded table: {@code builtin} when the table is the game's or a mod's, not a data pack's. */
    @FunctionalInterface
    public interface Modifier {
        void modify(ResourceKey<LootTable> key, LootTable.Builder builder, boolean builtin, HolderGetter.Provider registries);
    }

    /** Calls {@code modifier} for every loot table of each load (start-up and every {@code /reload}). */
    public static void modify(Modifier modifier) {
        LootTableEvents.MODIFY.register((key, builder, source, registries) -> modifier.modify(key, builder, source.isBuiltin(), registries));
    }

    /** Calls {@code listener} once every loot table of a load is loaded. */
    public static void allLoaded(Runnable listener) {
        LootTableEvents.ALL_LOADED.register((resources, tables) -> listener.run());
    }

    /** Adds {@code pool} to the table {@code builder} builds. */
    public static void addPool(LootTable.Builder builder, LootPool pool) {
        builder.pool(pool);
    }
}
