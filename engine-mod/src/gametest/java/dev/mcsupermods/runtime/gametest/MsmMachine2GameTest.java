package dev.mcsupermods.runtime.gametest;

import dev.mcsupermods.runtime.registry.machine.MachineLayout;
import dev.mcsupermods.runtime.registry.machine.MsmFurnaceMenu;
import dev.mcsupermods.runtime.registry.machine.MsmMachineBlockEntity;
import java.util.Arrays;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.resources.Identifier;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.HopperBlock;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.entity.HopperBlockEntity;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.Vec3;

/**
 * Machines with more slots (ADR 0142 D3, B1003) on {@code machine_mill} ({@code power: always}, two inputs, two outputs,
 * no fuel slot; recipes under {@code data/msm_test/recipe/machine/mill/}) and {@code machine_sorter} (fuel, two inputs,
 * the fuel slot 2, two outputs): shapeless matching over the inputs, every result with its chance, the main result
 * stalling and a byproduct lost when they do not fit, the first recipe shape on a two-input machine, the hopper faces,
 * and a machine without {@code screen} unchanged.
 */
public class MsmMachine2GameTest {
    private static final BlockPos AT = new BlockPos(2, 2, 2);
    /** The mill's slots: inputs 0 and 1, outputs 2 and 3. */
    private static final int MILL_OUT = 2;
    private static final int MILL_BYPRODUCT = 3;

    private static Identifier id(String path) {
        return Identifier.fromNamespaceAndPath("msm_test", path);
    }

    private static MsmMachineBlockEntity place(GameTestHelper helper, BlockPos rel, String path) {
        helper.setBlock(rel, BuiltInRegistries.BLOCK.getValue(id(path)));
        BlockEntity be = helper.getLevel().getBlockEntity(helper.absolutePos(rel));
        helper.assertTrue(be instanceof MsmMachineBlockEntity, path + " has no machine block entity: " + be);
        return (MsmMachineBlockEntity) be;
    }

    private static int count(MsmMachineBlockEntity be, int slot, Item item) {
        ItemStack stack = be.getItem(slot);
        return stack.is(item) ? stack.getCount() : 0;
    }

    @GameTest
    public void theSlotsFollowSlotsAndPower(GameTestHelper helper) {
        MsmMachineBlockEntity mill = place(helper, AT, "machine_mill");
        helper.assertValueEqual(mill.layout(), new MachineLayout(2, false, 2), "the mill's slots");
        helper.assertValueEqual(mill.getContainerSize(), 4, "the mill's slot count");
        MsmMachineBlockEntity sorter = place(helper, AT.east(2), "machine_sorter");
        helper.assertValueEqual(sorter.layout(), new MachineLayout(2, true, 2), "the sorter's slots");
        helper.succeed();
    }

    @GameTest(maxTicks = 40)
    public void twoInputsInEitherSlotMakeTheMainResultAndTheByproducts(GameTestHelper helper) {
        MsmMachineBlockEntity mill = place(helper, AT, "machine_mill");
        mill.setItem(0, new ItemStack(Items.GRAVEL, 2)); // the recipe lists cobblestone first: shapeless
        mill.setItem(1, new ItemStack(Items.COBBLESTONE, 3));
        helper.runAfterDelay(8, () -> {
            helper.assertValueEqual(count(mill, MILL_OUT, Items.STONE), 1, "stone (the main result) made once");
            helper.assertValueEqual(count(mill, MILL_BYPRODUCT, Items.FLINT), 1, "flint (chance 1) made once");
            helper.assertTrue(mill.getItem(0).isEmpty(), "two gravel used: " + mill.getItem(0));
            helper.assertValueEqual(count(mill, 1, Items.COBBLESTONE), 2, "one cobblestone used");
            helper.assertFalse(mill.working(), "worked on without gravel");
            helper.succeed(); // sand (chance 0) has no slot left and is never made either way
        });
    }

    @GameTest(maxTicks = 40)
    public void anItemNoInputAsksForBlocksTheRecipe(GameTestHelper helper) {
        MsmMachineBlockEntity mill = place(helper, AT, "machine_mill");
        mill.setItem(0, new ItemStack(Items.OAK_LOG));
        mill.setItem(1, new ItemStack(Items.DIRT));
        MsmMachineBlockEntity alone = place(helper, AT.east(2), "machine_mill");
        alone.setItem(1, new ItemStack(Items.OAK_LOG)); // the first shape: one input, from any slot
        helper.runAfterDelay(8, () -> {
            helper.assertTrue(mill.getItem(MILL_OUT).isEmpty() && count(mill, 0, Items.OAK_LOG) == 1, "dirt beside the log let it run");
            helper.assertValueEqual(count(alone, MILL_OUT, Items.CHARCOAL), 2, "the first shape's result from input 1");
            helper.succeed();
        });
    }

    /** Bread with a byproduct at chance 0.5, rolled with the level's random: 40 runs make 40 bread and some seeds. */
    @GameTest(maxTicks = 400)
    public void aByproductIsMadeAtItsChance(GameTestHelper helper) {
        MsmMachineBlockEntity mill = place(helper, AT, "machine_mill");
        mill.setItem(0, new ItemStack(Items.WHEAT, 64));
        mill.setItem(1, new ItemStack(Items.BONE_MEAL, 32));
        helper.succeedWhen(() -> {
            helper.assertValueEqual(count(mill, MILL_OUT, Items.BREAD), 32, "bread made");
            int seeds = count(mill, MILL_BYPRODUCT, Items.WHEAT_SEEDS);
            // Binomial(32, 0.5): outside 4..28 about once in 300,000 runs.
            helper.assertTrue(seeds >= 4 && seeds <= 28, "seeds made at chance 0.5: " + seeds + " of 32");
            helper.assertTrue(mill.getItem(0).isEmpty() && mill.getItem(1).isEmpty(), "inputs left: " + mill.getItem(0) + ", " + mill.getItem(1));
        });
    }

    @GameTest(maxTicks = 40)
    public void theMainResultStallsWhenItDoesNotFit(GameTestHelper helper) {
        MsmMachineBlockEntity mill = place(helper, AT, "machine_mill");
        mill.setItem(MILL_OUT, new ItemStack(Items.STONE, 64));
        mill.setItem(MILL_BYPRODUCT, new ItemStack(Items.DIRT, 64));
        mill.setItem(0, new ItemStack(Items.COBBLESTONE));
        mill.setItem(1, new ItemStack(Items.GRAVEL, 2));
        helper.runAfterDelay(8, () -> {
            helper.assertValueEqual(count(mill, 0, Items.COBBLESTONE), 1, "cobblestone used with no room for stone");
            helper.assertValueEqual(count(mill, 1, Items.GRAVEL), 2, "gravel used with no room for stone");
            helper.assertFalse(mill.working(), "working with no room for the main result");
            mill.setItem(MILL_OUT, new ItemStack(Items.STONE, 63)); // room for one stone, none for the flint
            helper.runAfterDelay(8, () -> {
                helper.assertValueEqual(count(mill, MILL_OUT, Items.STONE), 64, "stone made once there was room");
                helper.assertValueEqual(count(mill, MILL_BYPRODUCT, Items.DIRT), 64, "the byproduct slot changed");
                helper.assertTrue(mill.getItem(0).isEmpty() && mill.getItem(1).isEmpty(), "the inputs were not used");
                helper.succeed(); // the flint that did not fit is lost
            });
        });
    }

    @GameTest(maxTicks = 40)
    public void aResultGoesWhereItsItemIsElseToTheFirstEmptyOutput(GameTestHelper helper) {
        MsmMachineBlockEntity mill = place(helper, AT, "machine_mill");
        mill.setItem(MILL_BYPRODUCT, new ItemStack(Items.STONE, 10));
        mill.setItem(0, new ItemStack(Items.COBBLESTONE));
        mill.setItem(1, new ItemStack(Items.GRAVEL, 2));
        helper.runAfterDelay(8, () -> {
            helper.assertValueEqual(count(mill, MILL_BYPRODUCT, Items.STONE), 11, "stone joined the stone in output 3");
            helper.assertValueEqual(count(mill, MILL_OUT, Items.FLINT), 1, "flint went to the first empty output");
            helper.succeed();
        });
    }

    /** The furnace's faces on a machine with more slots: the top fills the inputs in order, the sides fuel, the bottom outputs. */
    @GameTest(maxTicks = 200)
    public void hoppersReachEachFace(GameTestHelper helper) {
        ServerLevel level = helper.getLevel();
        MsmMachineBlockEntity sorter = place(helper, AT, "machine_sorter");
        helper.assertTrue(Arrays.equals(sorter.getSlotsForFace(Direction.UP), new int[] {0, 1}), "top: "
                + Arrays.toString(sorter.getSlotsForFace(Direction.UP)));
        helper.assertTrue(Arrays.equals(sorter.getSlotsForFace(Direction.DOWN), new int[] {3, 4, 2}), "bottom: "
                + Arrays.toString(sorter.getSlotsForFace(Direction.DOWN)));
        for (Direction side : Direction.Plane.HORIZONTAL) {
            helper.assertTrue(Arrays.equals(sorter.getSlotsForFace(side), new int[] {2}), side + ": " + Arrays.toString(sorter.getSlotsForFace(side)));
        }
        helper.assertFalse(sorter.canTakeItemThroughFace(2, new ItemStack(Items.COAL), Direction.DOWN), "coal taken from the bottom");
        helper.assertTrue(sorter.canTakeItemThroughFace(2, new ItemStack(Items.BUCKET), Direction.DOWN), "an empty bucket kept in");
        MsmMachineBlockEntity mill = place(helper, AT.east(3), "machine_mill");
        helper.assertTrue(Arrays.equals(mill.getSlotsForFace(Direction.NORTH), new int[0]), "a mill without fuel has side slots");
        helper.assertTrue(Arrays.equals(mill.getSlotsForFace(Direction.DOWN), new int[] {2, 3}), "the mill's bottom");
        sorter.setItem(4, new ItemStack(Items.BRICK, 2));
        helper.setBlock(AT.above(), Blocks.HOPPER); // facing down: into the top
        helper.setBlock(AT.east(), Blocks.HOPPER.defaultBlockState().setValue(HopperBlock.FACING, Direction.WEST)); // into a side
        helper.setBlock(AT.below(), Blocks.HOPPER); // pulls from the bottom
        HopperBlockEntity above = (HopperBlockEntity) level.getBlockEntity(helper.absolutePos(AT.above()));
        HopperBlockEntity side = (HopperBlockEntity) level.getBlockEntity(helper.absolutePos(AT.east()));
        HopperBlockEntity below = (HopperBlockEntity) level.getBlockEntity(helper.absolutePos(AT.below()));
        above.setItem(0, new ItemStack(Items.SAND));
        above.setItem(1, new ItemStack(Items.CLAY_BALL));
        side.setItem(0, new ItemStack(Items.COAL));
        side.setItem(1, new ItemStack(Items.SAND)); // not a fuel: stays in the side hopper
        boolean[] filledInOrder = {false};
        helper.onEachTick(() -> {
            if (sorter.getItem(0).is(Items.SAND) && sorter.getItem(1).is(Items.CLAY_BALL)) {
                filledInOrder[0] = true;
            }
        });
        helper.succeedWhen(() -> {
            helper.assertTrue(filledInOrder[0], "the top did not fill input 0 then input 1");
            helper.assertValueEqual(above.countItem(Items.SAND) + above.countItem(Items.CLAY_BALL), 0, "items left in the top hopper");
            helper.assertValueEqual(side.countItem(Items.COAL), 0, "coal left in the side hopper");
            helper.assertValueEqual(side.countItem(Items.SAND), 1, "sand in the side hopper");
            helper.assertValueEqual(below.countItem(Items.BRICK), 3, "bricks pulled out of the bottom (2 + 1 made)");
            helper.assertTrue(sorter.storedExperience() > 0.99f, "the brick's experience: " + sorter.storedExperience());
        });
    }

    @SuppressWarnings("removal") // the only GameTestHelper player that is in the level; no replacement in 26.3
    @GameTest
    public void aMachineWithoutAScreenIsUnchanged(GameTestHelper helper) {
        MsmMachineBlockEntity grinder = place(helper, AT, "machine_grinder");
        helper.assertValueEqual(grinder.layout(), MachineLayout.FURNACE, "the grinder's slots");
        helper.assertValueEqual(grinder.getContainerSize(), 3, "three slots");
        helper.assertTrue(grinder.menuProvider() == grinder, "a machine without a screen opens through itself");
        helper.assertTrue(Arrays.equals(grinder.getSlotsForFace(Direction.DOWN), new int[] {2, 1}), "the furnace's bottom: "
                + Arrays.toString(grinder.getSlotsForFace(Direction.DOWN)));
        ServerPlayer player = helper.makeMockServerPlayerInLevel();
        player.setGameMode(GameType.SURVIVAL);
        player.setPos(helper.absoluteVec(new Vec3(AT.getX() + 0.5, AT.getY(), AT.getZ() + 2.5)));
        BlockPos abs = helper.absolutePos(AT);
        player.gameMode.useItemOn(player, helper.getLevel(), player.getItemInHand(InteractionHand.MAIN_HAND), InteractionHand.MAIN_HAND,
                new BlockHitResult(Vec3.atCenterOf(abs).add(0, 0.5, 0), Direction.UP, abs, false));
        helper.assertTrue(player.containerMenu instanceof MsmFurnaceMenu, "not the furnace menu: " + player.containerMenu);
        player.closeContainer();
        helper.succeed();
    }
}
