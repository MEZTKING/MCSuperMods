package dev.mcsupermods.runtime.gametest;

import java.util.LinkedHashMap;
import java.util.Map;
import net.fabricmc.fabric.api.loot.v3.LootTableEvents;
import net.fabricmc.fabric.api.loot.v3.LootTableSource;
import net.minecraft.core.HolderLookup;
import net.minecraft.resources.ResourceKey;
import net.minecraft.world.level.storage.loot.LootTable;

/**
 * Loader seam of the GameTests (ADR 0159 D4; B1405): a loot table load as the loader reports it. Fabric: Fabric API's
 * {@code LootTableEvents.MODIFY} and its {@code LootTableSource}s.
 */
final class TestLoot {
    private TestLoot() {}

    /** An empty table of the game's own data {@code key} as the loader's loot table modification leaves it. */
    static LootTable modifyBuiltIn(ResourceKey<LootTable> key, HolderLookup.Provider registries) {
        LootTable.Builder builder = LootTable.lootTable();
        LootTableEvents.MODIFY.invoker().modifyLootTable(key, builder, LootTableSource.VANILLA, registries);
        return builder.build();
    }

    /** Each place the loader says a loot table came from, by name, and whether it is the game's or a mod's own. */
    static Map<String, Boolean> sources() {
        Map<String, Boolean> sources = new LinkedHashMap<>();
        for (LootTableSource source : LootTableSource.values()) {
            sources.put(source.name(), source.isBuiltin());
        }
        return sources;
    }
}
