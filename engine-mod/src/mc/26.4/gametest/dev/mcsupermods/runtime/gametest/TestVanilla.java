package dev.mcsupermods.runtime.gametest;

import net.minecraft.world.entity.EntitySpawnReason;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;

/**
 * Version seam for the GameTests (ADR 0038 D2, ADR 0158 D8; B1395): vanilla's blocks and items the tests name whose
 * constants differ between versions, and vanilla's rules that differ (B1395b). 26.x: the coloured and the copper
 * families are collections ({@code Items.DYE.red()}, {@code Blocks.COPPER_BLOCK.weathering().oxidized()}). Add a
 * constant here, on every version, when a test needs another.
 *
 * <p>Vanilla's rules the tests expect, 26.x: a villager spawned or born in a biome takes the biome's type
 * ({@code Villager.finalizeSpawn} for every reason); a resting item entity has the block it is in applied every tick
 * ({@code ItemEntity.tick} with {@code applyEffectsFromBlocksForLastMovements}); a recipe's result may hold up to 99
 * items whatever its item's stack size ({@code ItemStackTemplate}).
 */
final class TestVanilla {
    private TestVanilla() {}

    static final Item RED_DYE = Items.DYE.red();
    static final Block RED_WOOL = Blocks.WOOL.red();
    static final Block RED_BED = Blocks.BED.red();
    static final Block COPPER_BLOCK = Blocks.COPPER_BLOCK.weathering().unaffected();
    static final Block EXPOSED_COPPER = Blocks.COPPER_BLOCK.weathering().exposed();
    static final Block OXIDIZED_COPPER = Blocks.COPPER_BLOCK.weathering().oxidized();
    static final Block WAXED_COPPER_BLOCK = Blocks.COPPER_BLOCK.waxed().unaffected();
    static final Block OXIDIZED_COPPER_GRATE = Blocks.COPPER_GRATE.weathering().oxidized();
    static final Block LIGHTNING_ROD = Blocks.LIGHTNING_ROD.weathering().unaffected();

    /** The spawn reason by which a villager takes the type of the biome it spawns in. */
    static final EntitySpawnReason VILLAGER_SPAWN = EntitySpawnReason.NATURAL;

    /** A second such reason: breeding where a birth takes the biome's type, else a spawn egg. */
    static final EntitySpawnReason VILLAGER_BIRTH = EntitySpawnReason.BREEDING;

    /** Every how many ticks a resting item entity has the block it is in applied. */
    static final int RESTING_ITEM_CHECK_TICKS = 1;

    /** Whether a recipe's result may hold more items than its item stacks to (up to 99). */
    static final boolean RESULTS_PAST_STACK_SIZE = true;
}
