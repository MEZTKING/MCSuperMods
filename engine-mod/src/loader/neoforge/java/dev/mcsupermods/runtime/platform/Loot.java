package dev.mcsupermods.runtime.platform;

import java.util.ArrayList;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Map;
import net.minecraft.core.HolderLookup;
import net.minecraft.resources.ResourceKey;
import net.minecraft.world.level.storage.loot.LootPool;
import net.minecraft.world.level.storage.loot.LootTable;
import net.neoforged.neoforge.common.NeoForge;
import net.neoforged.neoforge.event.LootTableLoadEvent;
import net.neoforged.neoforge.event.OnDatapackSyncEvent;
import net.neoforged.neoforge.event.server.ServerAboutToStartEvent;

/**
 * Loader seam Loot (ADR 0159 D3; ADR 0060 D3; B1408), NeoForge: changing loot tables as they load, through NeoForge's
 * {@code LootTableLoadEvent}, which gives the loaded table rather than its builder. The modifier gets a fresh builder;
 * the pools it adds through {@link #addPool} are added to the loaded table afterwards. NeoForge does not say where a table
 * came from, so every table counts as built in (a finding: on Fabric a data pack's own table is left alone). A load is
 * over at the server's start (the first load) and when a reload has been applied.
 */
public final class Loot {
    private Loot() {}

    private static final Map<LootTable.Builder, List<LootPool>> ADDED = new IdentityHashMap<>();

    /** Changes a freshly loaded table: {@code builtin} when the table is the game's or a mod's, not a data pack's. */
    @FunctionalInterface
    public interface Modifier {
        void modify(ResourceKey<LootTable> key, LootTable.Builder builder, boolean builtin, HolderLookup.Provider registries);
    }

    /** Calls {@code modifier} for every loot table of each load (start-up and every {@code /reload}). */
    public static void modify(Modifier modifier) {
        NeoForge.EVENT_BUS.addListener(LootTableLoadEvent.class, event -> {
            if (!(event.getRegistries() instanceof HolderLookup.Provider registries)) {
                return;
            }
            LootTable.Builder builder = LootTable.lootTable();
            modifier.modify(event.getKey(), builder, true, registries);
            List<LootPool> pools;
            synchronized (ADDED) {
                pools = ADDED.remove(builder);
            }
            if (pools != null) {
                pools.forEach(event.getTable()::addPool);
            }
        });
    }

    /** Calls {@code listener} once every loot table of a load is loaded. */
    public static void allLoaded(Runnable listener) {
        NeoForge.EVENT_BUS.addListener(ServerAboutToStartEvent.class, event -> listener.run());
        NeoForge.EVENT_BUS.addListener(OnDatapackSyncEvent.class, event -> {
            if (event.getPlayer() == null) {
                listener.run();
            }
        });
    }

    /** Adds {@code pool} to the table {@code builder} stands for. */
    public static void addPool(LootTable.Builder builder, LootPool pool) {
        synchronized (ADDED) {
            ADDED.computeIfAbsent(builder, b -> new ArrayList<>()).add(pool);
        }
    }
}
