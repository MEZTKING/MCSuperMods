package dev.mcsupermods.runtime.registry.screen;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonParser;
import dev.mcsupermods.runtime.loader.ScreenDefinition;
import dev.mcsupermods.runtime.registry.container.SlotRole;
import dev.mcsupermods.runtime.registry.machine.MachineLayout;
import java.util.List;
import org.junit.jupiter.api.Test;

/** {@link ScreenLayout}: the menu's slots of a screen and its checks against a container or a machine. */
class ScreenLayoutTest {
    private static ScreenDefinition screen(String fields) {
        return ScreenDefinition.parse(JsonParser.parseString("{\"format\": 1, \"background\": \"mymod:gui/x\", " + fields + "}"))
                .definition().orElseThrow();
    }

    private static String slot(String role, int index, int x, int y) {
        return "{\"role\": \"" + role + "\", \"index\": " + index + ", \"x\": " + x + ", \"y\": " + y + "}";
    }

    @Test
    void theScreensSlotsComeFirstThenThePlayersWhereVanillaPutsThem() {
        ScreenDefinition def = screen("\"slots\": [" + slot("storage", 1, 80, 20) + ", " + slot("storage", 0, 62, 20) + "]");
        ScreenLayout.Result result = ScreenLayout.forContainer(def, 2);
        assertTrue(result.ok(), result.errors().toString());
        List<ScreenLayout.MenuSlot> slots = result.slots();
        assertEquals(2 + 27 + 9, slots.size());
        assertEquals(new ScreenLayout.MenuSlot(SlotRole.STORAGE, 1, 80, 20), slots.get(0));
        assertEquals(new ScreenLayout.MenuSlot(SlotRole.STORAGE, 0, 62, 20), slots.get(1));
        assertEquals(new ScreenLayout.MenuSlot(SlotRole.PLAYER_INVENTORY, 9, 8, 84), slots.get(2));
        assertEquals(new ScreenLayout.MenuSlot(SlotRole.PLAYER_INVENTORY, 35, 8 + 8 * 18, 84 + 2 * 18), slots.get(28));
        assertEquals(new ScreenLayout.MenuSlot(SlotRole.PLAYER_HOTBAR, 0, 8, 142), slots.get(29));
        assertEquals(new ScreenLayout.MenuSlot(SlotRole.PLAYER_HOTBAR, 8, 8 + 8 * 18, 142), slots.get(37));
    }

    @Test
    void theInventoryFollowsTheSizeOrItsOwnPlaceOrIsHidden() {
        ScreenDefinition tall = screen("\"size\": {\"width\": 176, \"height\": 200}, \"slots\": [" + slot("storage", 0, 8, 8) + "]");
        assertEquals(new ScreenLayout.MenuSlot(SlotRole.PLAYER_INVENTORY, 9, 8, 118), ScreenLayout.playerSlots(tall).getFirst());
        ScreenDefinition placed = screen("\"player_inventory\": {\"x\": 20, \"y\": 100}, \"slots\": [" + slot("storage", 0, 8, 8) + "]");
        assertEquals(new ScreenLayout.MenuSlot(SlotRole.PLAYER_HOTBAR, 0, 20, 158), ScreenLayout.playerSlots(placed).get(27));
        ScreenDefinition hidden = screen("\"player_inventory\": false, \"slots\": [" + slot("storage", 0, 8, 8) + "]");
        assertEquals(List.of(), ScreenLayout.playerSlots(hidden));
        assertEquals(1, ScreenLayout.forContainer(hidden, 1).slots().size());
    }

    @Test
    void aContainerRefusesAnOutputAnIndexPastItsSlotsAndTwoSlotsOnOneIndex() {
        ScreenLayout.Result output = ScreenLayout.forContainer(screen("\"slots\": [" + slot("output", 0, 8, 8) + "]"), 9);
        assertFalse(output.ok());
        assertTrue(output.errors().getFirst().contains("output"), output.errors().toString());
        assertTrue(output.slots().isEmpty());
        ScreenLayout.Result past = ScreenLayout.forContainer(screen("\"slots\": [" + slot("storage", 9, 8, 8) + "]"), 9);
        assertTrue(past.errors().getFirst().contains("slot index 9 past the block's 9"), past.errors().toString());
        ScreenLayout.Result twice = ScreenLayout.forContainer(screen("\"slots\": [" + slot("storage", 2, 8, 8) + ", " + slot("storage", 2, 26, 8) + "]"), 9);
        assertTrue(twice.errors().getFirst().contains("two slots"), twice.errors().toString());
    }

    @Test
    void aBarOnAContainerIsAWarning() {
        ScreenLayout.Result result = ScreenLayout.forContainer(screen("\"slots\": [" + slot("storage", 0, 8, 8) + "], \"bars\": ["
                + "{\"source\": \"progress\", \"x\": 79, \"y\": 34, \"picture\": \"mymod:gui/arrow\"}]"), 9);
        assertTrue(result.ok());
        assertEquals(1, result.warnings().size());
    }

    @Test
    void aMachinesSlotsAreInputsThenFuelThenOutputs() {
        assertEquals(List.of(SlotRole.INPUT, SlotRole.INPUT, SlotRole.FUEL, SlotRole.OUTPUT, SlotRole.OUTPUT),
                ScreenLayout.machineRoles(new MachineLayout(2, true, 2)));
        assertEquals(List.of(SlotRole.INPUT, SlotRole.OUTPUT, SlotRole.OUTPUT, SlotRole.OUTPUT),
                ScreenLayout.machineRoles(new MachineLayout(1, false, 3)));
        ScreenDefinition def = screen("\"slots\": [" + slot("input", 0, 38, 17) + ", " + slot("input", 1, 56, 17) + ", "
                + slot("fuel", 2, 56, 53) + ", " + slot("output", 3, 116, 35) + ", " + slot("output", 4, 134, 35) + "]");
        ScreenLayout.Result ok = ScreenLayout.forMachine(def, new MachineLayout(2, true, 2));
        assertTrue(ok.ok(), ok.errors().toString());
        assertEquals(List.of(SlotRole.INPUT, SlotRole.INPUT, SlotRole.FUEL, SlotRole.OUTPUT, SlotRole.OUTPUT), ok.roles().subList(0, 5));
    }

    @Test
    void aMachineSlotMustHaveTheRoleOfItsIndex() {
        ScreenDefinition fuel = screen("\"slots\": [" + slot("input", 0, 38, 17) + ", " + slot("fuel", 1, 56, 53) + ", "
                + slot("output", 2, 116, 35) + "]");
        ScreenLayout.Result noFuel = ScreenLayout.forMachine(fuel, new MachineLayout(1, false, 2));
        assertFalse(noFuel.ok());
        assertTrue(noFuel.errors().getFirst().contains("output slot, not fuel"), noFuel.errors().toString());
        ScreenLayout.Result storage = ScreenLayout.forMachine(screen("\"slots\": [" + slot("storage", 0, 8, 8) + "]"), MachineLayout.FURNACE);
        assertTrue(storage.errors().getFirst().contains("input slot, not storage"), storage.errors().toString());
        ScreenLayout.Result past = ScreenLayout.forMachine(screen("\"slots\": [" + slot("output", 3, 8, 8) + "]"), MachineLayout.FURNACE);
        assertTrue(past.errors().getFirst().contains("slot index 3 past the block's 3"), past.errors().toString());
    }

    @Test
    void aMachineNeedNotShowEverySlot() {
        ScreenLayout.Result result = ScreenLayout.forMachine(screen("\"slots\": [" + slot("output", 2, 116, 35) + "]"), MachineLayout.FURNACE);
        assertTrue(result.ok(), result.errors().toString());
        assertEquals(1 + 36, result.slots().size());
    }
}
