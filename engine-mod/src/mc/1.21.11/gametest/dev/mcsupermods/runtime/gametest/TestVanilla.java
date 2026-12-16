package dev.mcsupermods.runtime.gametest;

import net.minecraft.world.item.Item;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;

/**
 * Version seam for the GameTests (ADR 0038 D2, ADR 0158 D8; B1395): vanilla's blocks and items the tests name whose
 * constants differ between versions. 1.21.11: one constant per colour and per copper stage ({@code Items.RED_DYE},
 * {@code Blocks.OXIDIZED_COPPER}). Add a constant here, on every version, when a test needs another.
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
}
