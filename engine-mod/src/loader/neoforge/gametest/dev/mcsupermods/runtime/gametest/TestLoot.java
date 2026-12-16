package dev.mcsupermods.runtime.gametest;

import java.util.LinkedHashMap;
import java.util.Map;
import net.minecraft.core.HolderLookup;
import net.minecraft.resources.ResourceKey;
import net.minecraft.world.level.storage.loot.LootTable;
import net.neoforged.neoforge.common.NeoForge;
import net.neoforged.neoforge.event.LootTableLoadEvent;

/**
 * Loader seam of the GameTests (ADR 0159 D4; B1410): a loot table load as the loader reports it. NeoForge: its
 * {@code LootTableLoadEvent}, which hands the listeners the loaded table and says nothing of where it came from.
 */
final class TestLoot {
    private TestLoot() {}

    /** An empty table of the game's own data {@code key} as the loader's loot table modification leaves it. */
    static LootTable modifyBuiltIn(ResourceKey<LootTable> key, HolderLookup.Provider registries) {
        LootTableLoadEvent event = NeoForge.EVENT_BUS.post(new LootTableLoadEvent(registries, key.identifier(), LootTable.lootTable().build()));
        return event.getTable();
    }

    /**
     * Each place the loader says a loot table came from, by name, and whether it is the game's or a mod's own. NeoForge
     * names none, so every table counts as built in (B1408's finding).
     */
    static Map<String, Boolean> sources() {
        Map<String, Boolean> sources = new LinkedHashMap<>();
        sources.put("NEOFORGE", true);
        return sources;
    }
}
