package dev.mcsupermods.runtime.gametest;

import dev.mcsupermods.runtime.MsmRuntime;
import dev.mcsupermods.runtime.registry.container.MsmStorageBlockEntity;
import dev.mcsupermods.runtime.registry.container.SlotRole;
import dev.mcsupermods.runtime.registry.inventory.BagMenus.Click;
import dev.mcsupermods.runtime.registry.machine.MsmFurnaceMenu;
import dev.mcsupermods.runtime.registry.machine.MsmMachineBlockEntity;
import dev.mcsupermods.runtime.registry.screen.MsmScreenMenu;
import dev.mcsupermods.runtime.registry.screen.MsmScreens;
import dev.mcsupermods.runtime.registry.screen.ScreenResultSlot;
import java.util.List;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.resources.Identifier;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.entity.player.Inventory;
import net.minecraft.world.inventory.AbstractContainerMenu;
import net.minecraft.world.inventory.ChestMenu;
import net.minecraft.world.inventory.FurnaceMenu;
import net.minecraft.world.inventory.Slot;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.entity.ChestBlockEntity;
import net.minecraft.world.level.block.entity.FurnaceBlockEntity;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.Vec3;

/**
 * Screens of a block's own, the server half (ADR 0142 D2, B1003), on {@code msm/msm_test/screen/*.json}: the menu type
 * {@code msm_runtime:screen}, our menu opening with the screen's slots on a container and a machine, each role's rules,
 * shift-click in CS5's order (B1000), vanilla's own furnace and chest slot places read from live menus, and the screens
 * the runtime refuses (the block opens its vanilla menu).
 *
 * <p>Blocks: {@code screen_crate} (a three-row keep-contents chest, screen {@code crate}), {@code screen_mine} (a
 * per-player row, {@code row}), {@code screen_bare} (a hopper layout, {@code bare}, no player inventory) and
 * {@code machine_sorter} (fuel, two inputs and two outputs, {@code sorter}); broken on purpose: {@code screen_holder}
 * (a {@code none} holder), {@code screen_missing} (an unknown screen), {@code screen_too_small} (27 slots on 9),
 * {@code machine2_wrong} (a storage slot on a machine), {@code machine2_past} (five slots on three) and
 * {@code machine2_alone} (two inputs without a screen).
 */
public class MsmScreenGameTest {
    private static final BlockPos AT = new BlockPos(2, 2, 2);
    /** The sorter's menu: inputs 0 and 1, fuel 2, outputs 3 and 4, inventory 5 to 31, hotbar 32 to 40. */
    private static final int SORTER_INVENTORY = 5;
    private static final int SORTER_HOTBAR = 32;

    private static Identifier id(String path) {
        return Identifier.fromNamespaceAndPath("msm_test", path);
    }

    private static Block block(String path) {
        return BuiltInRegistries.BLOCK.getValue(id(path));
    }

    private static BlockEntity place(GameTestHelper helper, String path) {
        helper.setBlock(AT, block(path));
        return helper.getLevel().getBlockEntity(helper.absolutePos(AT));
    }

    @SuppressWarnings("removal") // the only GameTestHelper player that is in the level; no replacement in 26.3
    private static ServerPlayer player(GameTestHelper helper) {
        ServerPlayer player = helper.makeMockServerPlayerInLevel();
        player.setGameMode(GameType.SURVIVAL);
        player.setPos(helper.absoluteVec(new Vec3(AT.getX() + 0.5, AT.getY(), AT.getZ() + 2.5)));
        return player;
    }

    /** A right-click on the top of the block at {@code AT} with the main hand, as the network handler does. */
    private static AbstractContainerMenu use(GameTestHelper helper, ServerPlayer player) {
        BlockPos abs = helper.absolutePos(AT);
        BlockHitResult hit = new BlockHitResult(Vec3.atCenterOf(abs).add(0, 0.5, 0), Direction.UP, abs, false);
        player.gameMode.useItemOn(player, helper.getLevel(), player.getItemInHand(InteractionHand.MAIN_HAND), InteractionHand.MAIN_HAND, hit);
        return player.containerMenu;
    }

    private static MsmScreenMenu screenMenu(GameTestHelper helper, AbstractContainerMenu menu, String what) {
        helper.assertTrue(menu instanceof MsmScreenMenu, what + " did not open our menu: " + menu);
        return (MsmScreenMenu) menu;
    }

    private static void at(GameTestHelper helper, Slot slot, int x, int y, String what) {
        helper.assertTrue(slot.x == x && slot.y == y, what + " at " + slot.x + ", " + slot.y + ", not " + x + ", " + y);
    }

    private static boolean holds(Slot slot, Item item, int count) {
        return slot.getItem().is(item) && slot.getItem().getCount() == count;
    }

    @GameTest
    public void theMenuTypeIsRegistered(GameTestHelper helper) {
        helper.assertTrue(BuiltInRegistries.MENU.getValue(MsmScreens.MENU_ID) == MsmScreens.menuType(), "msm_runtime:screen not registered");
        helper.assertValueEqual(MsmScreens.MENU_ID.toString(), "msm_runtime:screen", "menu type id");
        helper.succeed();
    }

    @GameTest(manualOnly = LeftOut.NEOFORGE_MOCK_NETWORK)
    public void aContainerOpensItsOwnScreen(GameTestHelper helper) {
        BlockEntity be = place(helper, "screen_crate");
        helper.assertTrue(be instanceof MsmStorageBlockEntity, "no storage block entity: " + be);
        ServerPlayer player = player(helper);
        MsmScreenMenu menu = screenMenu(helper, use(helper, player), "screen_crate");
        helper.assertTrue(menu.getType() == MsmScreens.menuType(), "menu type " + menu.getType());
        helper.assertValueEqual(menu.screenId(), id("crate"), "screen id");
        helper.assertValueEqual(menu.slots.size(), 27 + 36, "slots");
        helper.assertTrue(menu.container() == be, "the menu does not show the block entity");
        at(helper, menu.getSlot(0), 8, 18, "storage 0");
        at(helper, menu.getSlot(26), 8 + 8 * 18, 18 + 2 * 18, "storage 26");
        at(helper, menu.getSlot(27), 8, 84, "the first inventory slot");
        at(helper, menu.getSlot(54), 8, 142, "the first hotbar slot");
        helper.assertTrue(menu.getSlot(27).container instanceof Inventory && menu.getSlot(27).getContainerSlot() == 9, "inventory slot 9");
        helper.assertTrue(menu.getSlot(54).getContainerSlot() == 0, "hotbar slot 0");
        helper.assertValueEqual(menu.roles().subList(25, 29), List.of(SlotRole.STORAGE, SlotRole.STORAGE, SlotRole.PLAYER_INVENTORY,
                SlotRole.PLAYER_INVENTORY), "roles");
        // Storage takes what the block entity takes: keep_contents refuses a shulker box, as vanilla's shulker box does.
        helper.assertTrue(menu.getSlot(0).mayPlace(new ItemStack(Items.DIRT)), "storage refused dirt");
        helper.assertFalse(menu.getSlot(0).mayPlace(new ItemStack(Items.SHULKER_BOX)), "storage took a shulker box");
        helper.assertTrue(menu.stillValid(player), "not valid at the block");
        player.closeContainer();
        helper.succeed();
    }

    @GameTest(manualOnly = LeftOut.NEOFORGE_MOCK_NETWORK)
    public void aMachineOpensItsOwnScreen(GameTestHelper helper) {
        BlockEntity be = place(helper, "machine_sorter");
        helper.assertTrue(be instanceof MsmMachineBlockEntity, "no machine block entity: " + be);
        MsmMachineBlockEntity machine = (MsmMachineBlockEntity) be;
        helper.assertValueEqual(machine.getContainerSize(), 5, "two inputs, fuel, two outputs");
        ServerPlayer player = player(helper);
        MsmScreenMenu menu = screenMenu(helper, use(helper, player), "machine_sorter");
        helper.assertValueEqual(menu.screenId(), id("sorter"), "screen id");
        helper.assertValueEqual(menu.slots.size(), 5 + 36, "slots");
        helper.assertValueEqual(menu.roles().subList(0, 6), List.of(SlotRole.INPUT, SlotRole.INPUT, SlotRole.FUEL, SlotRole.OUTPUT,
                SlotRole.OUTPUT, SlotRole.PLAYER_INVENTORY), "roles");
        at(helper, menu.getSlot(1), 56, 17, "input 1");
        at(helper, menu.getSlot(4), 134, 35, "output 4");
        at(helper, menu.getSlot(SORTER_INVENTORY), 8, 84, "the first inventory slot");
        at(helper, menu.getSlot(SORTER_HOTBAR), 8, 142, "the first hotbar slot");
        // Each role's rules.
        helper.assertTrue(menu.getSlot(0).mayPlace(new ItemStack(Items.DIRT)), "an input refused dirt");
        helper.assertTrue(menu.getSlot(2).mayPlace(new ItemStack(Items.COAL)), "the fuel slot refused coal");
        helper.assertFalse(menu.getSlot(2).mayPlace(new ItemStack(Items.DIRT)), "the fuel slot took dirt");
        helper.assertTrue(menu.getSlot(2).mayPlace(new ItemStack(Items.BUCKET)), "the fuel slot refused an empty bucket");
        helper.assertValueEqual(menu.getSlot(2).getMaxStackSize(new ItemStack(Items.BUCKET, 16)), 1, "buckets in the fuel slot");
        helper.assertFalse(menu.getSlot(3).mayPlace(new ItemStack(Items.BRICK)), "an output took a brick");
        helper.assertTrue(menu.getSlot(3) instanceof ScreenResultSlot && menu.getSlot(4) instanceof ScreenResultSlot, "result slots");
        // The bars read the furnace's four values.
        machine.setItem(0, new ItemStack(Items.SAND));
        machine.setItem(1, new ItemStack(Items.CLAY_BALL));
        machine.setItem(2, new ItemStack(Items.COAL));
        helper.runAfterDelay(5, () -> {
            menu.broadcastChanges();
            helper.assertTrue(menu.progress() > 0f && menu.progress() < 1f, "progress " + menu.progress());
            helper.assertTrue(menu.fuel() > 0f, "fuel " + menu.fuel());
            player.closeContainer();
            helper.succeed();
        });
    }

    /** Every row of B1000's CS5 table on a machine of our own (the sorter's numbering, the furnace's places). */
    @GameTest(manualOnly = LeftOut.NEOFORGE_MOCK_NETWORK)
    public void shiftClickFollowsTheFurnaceOrder(GameTestHelper helper) {
        MsmMachineBlockEntity machine = (MsmMachineBlockEntity) place(helper, "machine_sorter");
        ServerPlayer player = player(helper);
        MsmScreenMenu menu = screenMenu(helper, use(helper, player), "machine_sorter");
        Inventory inventory = player.getInventory();
        record Row(String what, Item item, int from, int to) {}
        for (Row row : List.of(
                new Row("sand (a recipe's input) from the inventory", Items.SAND, SORTER_INVENTORY, 0),
                new Row("coal (a fuel) from the inventory", Items.COAL, SORTER_INVENTORY, 2),
                new Row("an oak log (an input and a fuel) from the inventory", Items.OAK_LOG, SORTER_INVENTORY, 0),
                new Row("dirt (neither) from the inventory", Items.DIRT, SORTER_INVENTORY, SORTER_HOTBAR),
                new Row("dirt (neither) from the hotbar", Items.DIRT, SORTER_HOTBAR, SORTER_INVENTORY),
                new Row("sand from the hotbar", Items.SAND, SORTER_HOTBAR, 0),
                new Row("a brick from an output", Items.BRICK, 3, SORTER_HOTBAR + 8),
                new Row("sand from an input", Items.SAND, 0, SORTER_INVENTORY),
                new Row("coal from the fuel slot", Items.COAL, 2, SORTER_INVENTORY))) {
            inventory.clearContent();
            for (int i = 0; i < machine.getContainerSize(); i++) {
                machine.setItem(i, ItemStack.EMPTY);
            }
            menu.getSlot(row.from()).set(new ItemStack(row.item()));
            TestCalls.click(menu, row.from(), 0, Click.QUICK_MOVE, player);
            helper.assertTrue(holds(menu.getSlot(row.to()), row.item(), 1), row.what() + " did not land in slot " + row.to() + ": "
                    + describe(menu));
            helper.assertTrue(menu.getSlot(row.from()).getItem().isEmpty(), row.what() + " stayed");
        }
        // A full input keeps the stack where it is (no fall back to the hotbar), as the furnace does.
        inventory.clearContent();
        machine.setItem(0, new ItemStack(Items.SAND, 64));
        machine.setItem(1, new ItemStack(Items.CLAY_BALL, 64));
        menu.getSlot(SORTER_INVENTORY).set(new ItemStack(Items.SAND, 3));
        TestCalls.click(menu, SORTER_INVENTORY, 0, Click.QUICK_MOVE, player);
        helper.assertTrue(holds(menu.getSlot(SORTER_INVENTORY), Items.SAND, 3), "sand moved with the inputs full: " + describe(menu));
        // Stacks are topped up first: 60 sand and 10 more from the hotbar make 64 in the input and 6 left.
        machine.setItem(0, new ItemStack(Items.SAND, 60));
        machine.setItem(1, ItemStack.EMPTY);
        menu.getSlot(SORTER_HOTBAR).set(new ItemStack(Items.SAND, 10));
        TestCalls.click(menu, SORTER_HOTBAR, 0, Click.QUICK_MOVE, player);
        helper.assertTrue(holds(menu.getSlot(0), Items.SAND, 64), "input 0 not topped up: " + describe(menu));
        helper.assertTrue(holds(menu.getSlot(1), Items.SAND, 6), "the rest not in input 1: " + describe(menu));
        player.closeContainer();
        helper.succeed();
    }

    private static String describe(AbstractContainerMenu menu) {
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < menu.slots.size(); i++) {
            ItemStack stack = menu.getSlot(i).getItem();
            if (!stack.isEmpty()) {
                out.append(i).append('=').append(stack.getCount()).append(' ').append(BuiltInRegistries.ITEM.getKey(stack.getItem()).getPath())
                        .append(' ');
            }
        }
        return out.toString().trim();
    }

    /**
     * Vanilla's furnace and chest, read from live menus: the furnace's inventory at 8, 84 and hotbar at 8, 142 in its 176
     * by 166 screen (the places {@code ScreenDefinition.Inventory} defaults to: 82 above the bottom); a three-row chest's
     * at 8, 85 and 8, 143 in its 168 high screen (83 above the bottom); and a chest's shift-click from its slot to the
     * player lands in the last hotbar slot, as ours does from a storage slot.
     */
    @GameTest(manualOnly = LeftOut.NEOFORGE_MOCK_NETWORK)
    public void vanillaPlacesAndTheChestOrderMatchOurs(GameTestHelper helper) {
        ServerPlayer player = player(helper);
        helper.setBlock(AT, Blocks.FURNACE);
        player.openMenu((FurnaceBlockEntity) helper.getLevel().getBlockEntity(helper.absolutePos(AT)));
        helper.assertTrue(player.containerMenu instanceof FurnaceMenu, "no furnace menu: " + player.containerMenu);
        AbstractContainerMenu furnace = player.containerMenu;
        at(helper, furnace.getSlot(3), 8, 84, "the furnace's first inventory slot");
        at(helper, furnace.getSlot(30), 8, 142, "the furnace's first hotbar slot");
        at(helper, furnace.getSlot(0), 56, 17, "the furnace's input");
        at(helper, furnace.getSlot(1), 56, 53, "the furnace's fuel");
        at(helper, furnace.getSlot(2), 116, 35, "the furnace's result");
        player.closeContainer();
        helper.setBlock(AT, Blocks.CHEST);
        ChestBlockEntity chest = (ChestBlockEntity) helper.getLevel().getBlockEntity(helper.absolutePos(AT));
        chest.setItem(0, new ItemStack(Items.DIRT));
        player.openMenu(chest);
        helper.assertTrue(player.containerMenu instanceof ChestMenu, "no chest menu: " + player.containerMenu);
        AbstractContainerMenu vanilla = player.containerMenu;
        at(helper, vanilla.getSlot(0), 8, 18, "the chest's first slot");
        // A three-row chest's screen is 168 high (not 166): its inventory is one pixel lower than the furnace's.
        at(helper, vanilla.getSlot(27), 8, 85, "the chest's first inventory slot");
        at(helper, vanilla.getSlot(54), 8, 143, "the chest's first hotbar slot");
        TestCalls.click(vanilla, 0, 0, Click.QUICK_MOVE, player);
        helper.assertTrue(player.getInventory().getItem(8).is(Items.DIRT), "the chest's dirt did not land in hotbar 8: " + describe(vanilla));
        player.closeContainer();
        player.getInventory().clearContent();
        MsmStorageBlockEntity crate = (MsmStorageBlockEntity) place(helper, "screen_crate");
        crate.setItem(0, new ItemStack(Items.DIRT));
        MsmScreenMenu ours = screenMenu(helper, use(helper, player), "screen_crate");
        TestCalls.click(ours, 0, 0, Click.QUICK_MOVE, player);
        helper.assertTrue(player.getInventory().getItem(8).is(Items.DIRT), "our dirt did not land in hotbar 8: " + describe(ours));
        TestCalls.click(ours, 27 + 27 + 8, 0, Click.QUICK_MOVE, player);
        helper.assertTrue(crate.getItem(0).is(Items.DIRT), "dirt did not go back to the crate's first slot");
        player.closeContainer();
        helper.succeed();
    }

    @GameTest(manualOnly = LeftOut.NEOFORGE_MOCK_NETWORK)
    public void aHiddenInventoryGivesNoPlayerSlots(GameTestHelper helper) {
        MsmStorageBlockEntity bare = (MsmStorageBlockEntity) place(helper, "screen_bare");
        bare.setItem(0, new ItemStack(Items.DIRT));
        ServerPlayer player = player(helper);
        MsmScreenMenu menu = screenMenu(helper, use(helper, player), "screen_bare");
        helper.assertValueEqual(menu.slots.size(), 5, "slots");
        helper.assertTrue(menu.quickMoveStack(player, 0).isEmpty(), "a shift-click moved something");
        helper.assertTrue(bare.getItem(0).is(Items.DIRT), "dirt left the slot");
        player.closeContainer();
        helper.succeed();
    }

    @GameTest(manualOnly = LeftOut.NEOFORGE_MOCK_NETWORK)
    public void aPlayersOwnStoreOpensTheScreen(GameTestHelper helper) {
        MsmStorageBlockEntity mine = (MsmStorageBlockEntity) place(helper, "screen_mine");
        ServerPlayer player = player(helper);
        MsmScreenMenu menu = screenMenu(helper, use(helper, player), "screen_mine");
        helper.assertValueEqual(menu.screenId(), id("row"), "screen id");
        helper.assertTrue(menu.container() != mine, "a per-player container showed the block's own slots");
        helper.assertValueEqual(menu.slots.size(), 9 + 36, "slots");
        at(helper, menu.getSlot(9), 8, 51, "the first inventory slot in a 133 high screen");
        menu.getSlot(0).set(new ItemStack(Items.DIRT));
        helper.assertTrue(mine.getItem(0).isEmpty(), "the player's own store wrote into the block");
        player.closeContainer();
        helper.succeed();
    }

    @GameTest
    public void screensThatDoNotFitAreRefusedAndTheVanillaMenuOpens(GameTestHelper helper) {
        List<String> errors = MsmRuntime.report().errors();
        record Expect(String block, String words) {}
        for (Expect e : List.of(
                new Expect("msm/msm_test/block/screen_holder.json", "layout 'none'"),
                new Expect("msm/msm_test/block/screen_missing.json", "msm_test:no_such_screen is not a loaded screen"),
                new Expect("msm/msm_test/block/screen_too_small.json", "slot index 9, 10, 11"),
                new Expect("msm/msm_test/block/machine2_wrong.json", "input slot, not storage"),
                new Expect("msm/msm_test/block/machine2_past.json", "slot index 3, 4 past the block's 3 slot(s)"),
                new Expect("msm/msm_test/block/machine2_alone.json", "need a screen"))) {
            helper.assertTrue(errors.stream().anyMatch(m -> m.startsWith(e.block()) && m.contains(e.words())),
                    "no error for " + e.block() + " naming '" + e.words() + "': "
                            + errors.stream().filter(m -> m.contains("screen") || m.contains("slots")).toList());
        }
        ServerPlayer player = player(helper);
        place(helper, "screen_too_small");
        helper.assertTrue(use(helper, player) instanceof ChestMenu, "screen_too_small: not the vanilla chest menu: " + player.containerMenu);
        player.closeContainer();
        for (String path : List.of("machine2_wrong", "machine2_alone")) {
            MsmMachineBlockEntity machine = (MsmMachineBlockEntity) place(helper, path);
            helper.assertValueEqual(machine.getContainerSize(), 3, path + ": the furnace's three slots");
            helper.assertTrue(use(helper, player) instanceof MsmFurnaceMenu, path + ": not the furnace menu: " + player.containerMenu);
            player.closeContainer();
        }
        helper.succeed();
    }
}
