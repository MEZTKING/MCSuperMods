package dev.mcsupermods.runtime.gametest;

import net.minecraft.world.item.Item;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;

/**
 * Version seam for the GameTests (ADR 0038 D2, ADR 0158 D8; B1395): vanilla's blocks and items the tests name whose
 * constants differ between versions. 26.x: the coloured and the copper families are collections ({@code
 * Items.DYE.red()}, {@code Blocks.COPPER_BLOCK.weathering().oxidized()}). Add a constant here, on every version, when a
 * test needs another.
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
}
