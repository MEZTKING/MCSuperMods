package dev.mcsupermods.runtime.gametest;

import net.minecraft.world.entity.EntitySpawnReason;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;

/**
 * Version seam for the GameTests (ADR 0038 D2, ADR 0158 D8; B1395): vanilla's blocks and items the tests name whose
 * constants differ between versions, and vanilla's rules that differ (B1395b). 1.21.11: one constant per colour and per
 * copper stage ({@code Items.RED_DYE}, {@code Blocks.OXIDIZED_COPPER}). Add a constant here, on every version, when a
 * test needs another.
 *
 * <p>Vanilla's rules the tests expect, 1.21.11 (checked with {@code javap}, 2026-12-16): a villager takes its biome's
 * type only when spawned by a command, a spawn egg, a spawner or a dispenser ({@code Villager.finalizeSpawn}; a natural
 * or bred spawn keeps plains, and a child takes the biome's type by chance in {@code getBreedOffspring}); a resting item
 * entity moves, and has the block it is in applied, every fourth tick ({@code ItemEntity.tick}); a recipe's result is
 * an {@code ItemStack} checked against its item's stack size ({@code ItemStack.STRICT_CODEC}).
 */
final class TestVanilla {
    private TestVanilla() {}

    static final Item RED_DYE = Items.RED_DYE;
    static final Block RED_WOOL = Blocks.RED_WOOL;
    static final Block RED_BED = Blocks.RED_BED;
    static final Block COPPER_BLOCK = Blocks.COPPER_BLOCK;
    static final Block EXPOSED_COPPER = Blocks.EXPOSED_COPPER;
    static final Block OXIDIZED_COPPER = Blocks.OXIDIZED_COPPER;
    static final Block WAXED_COPPER_BLOCK = Blocks.WAXED_COPPER_BLOCK;
    static final Block OXIDIZED_COPPER_GRATE = Blocks.OXIDIZED_COPPER_GRATE;
    static final Block LIGHTNING_ROD = Blocks.LIGHTNING_ROD;

    /** The spawn reason by which a villager takes the type of the biome it spawns in. */
    static final EntitySpawnReason VILLAGER_SPAWN = EntitySpawnReason.COMMAND;

    /** A second such reason: breeding where a birth takes the biome's type, else a spawn egg. */
    static final EntitySpawnReason VILLAGER_BIRTH = EntitySpawnReason.SPAWN_ITEM_USE;

    /** Every how many ticks a resting item entity has the block it is in applied. */
    static final int RESTING_ITEM_CHECK_TICKS = 4;

    /** Whether a recipe's result may hold more items than its item stacks to (up to 99). */
    static final boolean RESULTS_PAST_STACK_SIZE = false;
}
