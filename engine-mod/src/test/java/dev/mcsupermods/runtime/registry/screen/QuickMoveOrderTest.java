package dev.mcsupermods.runtime.registry.screen;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import dev.mcsupermods.runtime.registry.container.SlotRole;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;

/**
 * {@link QuickMoveOrder} against every row of B1000's CS5 table, on a menu numbered as vanilla's furnace menu was when
 * observed: input 0, fuel 1, result 2, inventory 3 to 29, hotbar 30 to 38. With the menu empty but for the clicked
 * stack, the stack lands in the first slot of the order.
 */
class QuickMoveOrderTest {
    private static final List<SlotRole> FURNACE = roles(SlotRole.INPUT, SlotRole.FUEL, SlotRole.OUTPUT);
    private static final List<Integer> INVENTORY = IntStream.rangeClosed(3, 29).boxed().toList();
    private static final List<Integer> HOTBAR = IntStream.rangeClosed(30, 38).boxed().toList();

    private static List<SlotRole> roles(SlotRole... block) {
        List<SlotRole> out = new ArrayList<>(List.of(block));
        for (int i = 0; i < 27; i++) {
            out.add(SlotRole.PLAYER_INVENTORY);
        }
        for (int i = 0; i < 9; i++) {
            out.add(SlotRole.PLAYER_HOTBAR);
        }
        return out;
    }

    private static List<Integer> concat(List<Integer> a, List<Integer> b) {
        List<Integer> out = new ArrayList<>(a);
        out.addAll(b);
        return out;
    }

    @Test
    void rawIronFromTheInventoryGoesToTheInput() {
        assertEquals(List.of(0), QuickMoveOrder.targets(FURNACE, 3, true, false));
    }

    @Test
    void coalFromTheInventoryGoesToTheFuel() {
        assertEquals(List.of(1), QuickMoveOrder.targets(FURNACE, 3, false, true));
    }

    @Test
    void anOakLogThatSmeltsAndBurnsGoesToTheInputFirst() {
        assertEquals(List.of(0, 1), QuickMoveOrder.targets(FURNACE, 3, true, true));
    }

    @Test
    void dirtFromTheInventoryGoesToTheHotbar() {
        List<Integer> order = QuickMoveOrder.targets(FURNACE, 3, false, false);
        assertEquals(HOTBAR, order);
        assertEquals(30, order.getFirst());
    }

    @Test
    void dirtFromTheHotbarGoesToTheInventory() {
        List<Integer> order = QuickMoveOrder.targets(FURNACE, 30, false, false);
        assertEquals(INVENTORY, order);
        assertEquals(3, order.getFirst());
    }

    @Test
    void rawIronFromTheHotbarGoesToTheInput() {
        assertEquals(List.of(0), QuickMoveOrder.targets(FURNACE, 30, true, false));
    }

    @Test
    void theResultFillsTheHotbarFromItsLastSlot() {
        List<Integer> order = QuickMoveOrder.targets(FURNACE, 2, false, false);
        assertEquals(concat(HOTBAR.reversed(), INVENTORY.reversed()), order);
        assertEquals(38, order.getFirst());
    }

    @Test
    void rawIronFromTheInputGoesToTheFirstInventorySlot() {
        assertEquals(concat(INVENTORY, HOTBAR), QuickMoveOrder.targets(FURNACE, 0, false, false));
    }

    @Test
    void coalFromTheFuelGoesToTheFirstInventorySlot() {
        assertEquals(3, QuickMoveOrder.targets(FURNACE, 1, true, true).getFirst());
    }

    @Test
    void severalInputsAndOutputsKeepTheOrder() {
        List<SlotRole> roles = roles(SlotRole.INPUT, SlotRole.INPUT, SlotRole.FUEL, SlotRole.OUTPUT, SlotRole.OUTPUT);
        assertEquals(List.of(0, 1, 2), QuickMoveOrder.targets(roles, 10, true, true));
        assertEquals(List.of(2), QuickMoveOrder.targets(roles, 10, false, true));
        assertEquals(40, QuickMoveOrder.targets(roles, 4, false, false).getFirst()); // the last hotbar slot, 5 + 35
    }

    @Test
    void aContainerTakesFromThePlayerAndGivesBackAsAChest() {
        List<SlotRole> roles = roles(SlotRole.STORAGE, SlotRole.STORAGE, SlotRole.STORAGE);
        assertEquals(List.of(0, 1, 2), QuickMoveOrder.targets(roles, 3, true, false));
        assertEquals(38, QuickMoveOrder.targets(roles, 0, false, false).getFirst());
    }

    @Test
    void withTheInventoryHiddenABlockSlotMovesNowhere() {
        assertTrue(QuickMoveOrder.targets(List.of(SlotRole.STORAGE, SlotRole.STORAGE), 0, false, false).isEmpty());
    }
}
