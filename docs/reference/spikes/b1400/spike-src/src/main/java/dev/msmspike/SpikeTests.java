package dev.msmspike;

import java.nio.file.Files;
import net.minecraft.core.BlockPos;
import net.minecraft.core.component.DataComponents;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.resources.ResourceKey;
import net.minecraft.tags.BlockTags;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.BlockItem;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.Rarity;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.storage.loot.LootTable;
import net.neoforged.fml.loading.FMLPaths;

/** Five of MsmSpikeGameTest's checks (ADR 0024) against the scratch seam, plus an SNBT structure check. */
final class SpikeTests {
    static void definitionsAreRegistered(GameTestHelper helper) {
        helper.assertTrue(BuiltInRegistries.BLOCK.containsKey(MsmSpike.ORE), "block not registered");
        Block block = BuiltInRegistries.BLOCK.getValue(MsmSpike.ORE);
        Item blockItem = BuiltInRegistries.ITEM.getValue(MsmSpike.ORE);
        helper.assertTrue(blockItem instanceof BlockItem bi && bi.getBlock() == block, "block item does not place the block");
        helper.assertValueEqual(blockItem.getDescriptionId(), "block.msm_spike.glow_ore", "block item description id");
        Item shard = BuiltInRegistries.ITEM.getValue(MsmSpike.SHARD);
        helper.assertValueEqual(shard.getDefaultMaxStackSize(), 16, "shard max stack size");
        helper.assertValueEqual(shard.components().get(DataComponents.RARITY), Rarity.RARE, "shard rarity");
        helper.assertValueEqual(shard.getDescriptionId(), "item.msm_spike.shard", "shard description id");
        helper.succeed();
    }

    static void placedBlockHasLightAndHardness(GameTestHelper helper) {
        Block block = BuiltInRegistries.BLOCK.getValue(MsmSpike.ORE);
        BlockPos pos = new BlockPos(1, 2, 1);
        helper.setBlock(pos, block);
        BlockState state = helper.getBlockState(pos);
        helper.assertValueEqual(state.getLightEmission(), 4, "light emission");
        helper.assertValueEqual(state.getDestroySpeed(helper.getLevel(), helper.absolutePos(pos)), 3.0f, "hardness");
        helper.assertValueEqual(block.getExplosionResistance(), 3.0f, "resistance");
        helper.assertTrue(state.requiresCorrectToolForDrops(), "requires_tool not applied");
        helper.succeed();
    }

    static void interactionRunsEvent(GameTestHelper helper) {
        Item shard = BuiltInRegistries.ITEM.getValue(MsmSpike.SHARD);
        BlockPos pos = new BlockPos(1, 2, 1);
        helper.setBlock(pos, BuiltInRegistries.BLOCK.getValue(MsmSpike.ORE));
        Player player = helper.makeMockPlayer(GameType.SURVIVAL);
        helper.useBlock(pos, player);
        int count = 0;
        for (int i = 0; i < player.getInventory().getContainerSize(); i++) {
            if (player.getInventory().getItem(i).is(shard)) count += player.getInventory().getItem(i).getCount();
        }
        helper.assertValueEqual(count, 2, "shards given on use");
        helper.succeed();
    }

    static void modDataLoadsWithoutPackMcmeta(GameTestHelper helper) {
        Block block = BuiltInRegistries.BLOCK.getValue(MsmSpike.ORE);
        helper.assertTrue(block.defaultBlockState().is(BlockTags.MINEABLE_WITH_PICKAXE), "mineable/pickaxe tag from the content jar not applied");
        ResourceKey<LootTable> key = block.getLootTable().orElseThrow();
        LootTable table = helper.getLevel().getServer().reloadableRegistries().getLootTable(key);
        helper.assertTrue(table != LootTable.EMPTY, "loot table " + key.identifier() + " from the content jar not loaded");
        helper.succeed();
    }

    static void registeredJsonWritten(GameTestHelper helper) {
        helper.assertTrue(Files.isRegularFile(FMLPaths.GAMEDIR.get().resolve("msm-dev/registered.json")), "registered.json missing");
        helper.succeed();
    }

    static void snbtStructureLoads(GameTestHelper helper) {
        helper.assertBlockPresent(net.minecraft.world.level.block.Blocks.GOLD_BLOCK, new BlockPos(0, 1, 0));
        helper.succeed();
    }
}
