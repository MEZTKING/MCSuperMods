package dev.mcsupermods.runtime.registry.screen;

import dev.mcsupermods.runtime.loader.ScreenDefinition;
import dev.mcsupermods.runtime.registry.container.SlotRole;
import dev.mcsupermods.runtime.registry.machine.MachineLayout;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * The slots of a screen's menu and the screen's checks against the block that names it (ADR 0142 D2, D3). Pure: it
 * reads a {@link ScreenDefinition} and the block's slots, touches no registry, so JUnit runs it and the Screen Studio's
 * Run it (B1010) can mirror it.
 *
 * <p>The menu's slots are the screen's slots in the order written, then, when {@code player_inventory} is not
 * {@code false}, the player's 27 inventory slots (rows of nine, 18 pixels apart, from {@code ScreenDefinition.Inventory#at})
 * and the 9 hotbar slots 58 pixels below the first row. A hidden inventory gives no player slots.
 *
 * <p>Checks (an error means the screen is not used and the block opens its vanilla menu): an index past the block's
 * slots, two screen slots on one index, an {@code output} slot on a container, and on a machine a slot whose role is not
 * the role of that index in the machine's {@link MachineLayout} (inputs first, then fuel when {@code power} is
 * {@code fuel}, then outputs). A bar on a container is a warning (it would always be empty).
 */
public final class ScreenLayout {
    /** Pixels between two slots' item areas. */
    public static final int SLOT_SIZE = 18;
    /** Pixels from the first inventory row to the hotbar. */
    public static final int HOTBAR_GAP = 58;
    /** The player's inventory slots under a screen (rows of nine). */
    public static final int INVENTORY_SLOTS = 27;
    /** The player's hotbar slots under a screen. */
    public static final int HOTBAR_SLOTS = 9;

    private ScreenLayout() {}

    /**
     * One slot of the menu.
     *
     * @param role what it is for
     * @param index the block entity's slot for the first four roles; the player's {@code Inventory} slot for the last two
     *     (hotbar 0 to 8, inventory 9 to 35)
     * @param x the item area's left in GUI pixels from the background's corner
     * @param y the item area's top
     */
    public record MenuSlot(SlotRole role, int index, int x, int y) {
        /** Whether it is one of the player's own slots. */
        public boolean player() {
            return role == SlotRole.PLAYER_INVENTORY || role == SlotRole.PLAYER_HOTBAR;
        }
    }

    /** The menu's slots when the screen fits its block, and the problems found (each a sentence after the block's id). */
    public record Result(List<MenuSlot> slots, List<String> errors, List<String> warnings) {
        public Result {
            slots = List.copyOf(slots);
            errors = List.copyOf(errors);
            warnings = List.copyOf(warnings);
        }

        /** Whether the screen can be used (no error). */
        public boolean ok() {
            return errors.isEmpty();
        }

        /** The roles of the menu's slots in order. */
        public List<SlotRole> roles() {
            return slots.stream().map(MenuSlot::role).toList();
        }
    }

    /** The shared role of a screen slot's role. */
    public static SlotRole role(ScreenDefinition.SlotRole role) {
        return switch (role) {
            case STORAGE -> SlotRole.STORAGE;
            case INPUT -> SlotRole.INPUT;
            case FUEL -> SlotRole.FUEL;
            case OUTPUT -> SlotRole.OUTPUT;
        };
    }

    /** The role of each slot of a machine of {@code layout}: inputs, then the fuel slot when there is one, then outputs. */
    public static List<SlotRole> machineRoles(MachineLayout layout) {
        List<SlotRole> out = new ArrayList<>();
        for (int i = 0; i < layout.inputs(); i++) {
            out.add(SlotRole.INPUT);
        }
        if (layout.fuel()) {
            out.add(SlotRole.FUEL);
        }
        for (int i = 0; i < layout.outputs(); i++) {
            out.add(SlotRole.OUTPUT);
        }
        return List.copyOf(out);
    }

    /** The menu of {@code screen} on a container of {@code blockSlots} slots. */
    public static Result forContainer(ScreenDefinition screen, int blockSlots) {
        List<String> errors = new ArrayList<>();
        List<String> warnings = new ArrayList<>();
        checkIndices(screen, blockSlots, errors);
        for (ScreenDefinition.Slot slot : screen.slots()) {
            if (slot.role() == ScreenDefinition.SlotRole.OUTPUT) {
                errors.add("slot " + slot.index() + " is an output slot, which a container does not have");
            }
        }
        if (!screen.bars().isEmpty()) {
            warnings.add("a container has no progress or fuel, so its " + screen.bars().size() + " bar(s) stay empty");
        }
        return result(screen, errors, warnings);
    }

    /** The menu of {@code screen} on a machine of {@code layout}. */
    public static Result forMachine(ScreenDefinition screen, MachineLayout layout) {
        List<String> errors = new ArrayList<>();
        checkIndices(screen, layout.size(), errors);
        List<SlotRole> roles = machineRoles(layout);
        for (ScreenDefinition.Slot slot : screen.slots()) {
            if (slot.index() < roles.size() && roles.get(slot.index()) != role(slot.role())) {
                errors.add("slot " + slot.index() + " is the machine's " + name(roles.get(slot.index())) + " slot, not "
                        + slot.role().id() + " (inputs first, then fuel with power fuel, then outputs)");
            }
        }
        return result(screen, errors, List.of());
    }

    /** The player's slots under a screen: none when the inventory is hidden. */
    public static List<MenuSlot> playerSlots(ScreenDefinition screen) {
        ScreenDefinition.Inventory inventory = screen.playerInventory();
        if (!inventory.shown()) {
            return List.of();
        }
        ScreenDefinition.Place at = inventory.at(screen.size());
        List<MenuSlot> out = new ArrayList<>();
        for (int row = 0; row < 3; row++) {
            for (int column = 0; column < 9; column++) {
                out.add(new MenuSlot(SlotRole.PLAYER_INVENTORY, 9 + row * 9 + column, at.x() + column * SLOT_SIZE, at.y() + row * SLOT_SIZE));
            }
        }
        for (int column = 0; column < 9; column++) {
            out.add(new MenuSlot(SlotRole.PLAYER_HOTBAR, column, at.x() + column * SLOT_SIZE, at.y() + HOTBAR_GAP));
        }
        return List.copyOf(out);
    }

    /** The menu's slots of {@code screen} without any check: the screen's slots as written, then the player's. */
    public static List<MenuSlot> slots(ScreenDefinition screen) {
        List<MenuSlot> out = new ArrayList<>();
        for (ScreenDefinition.Slot slot : screen.slots()) {
            out.add(new MenuSlot(role(slot.role()), slot.index(), slot.x(), slot.y()));
        }
        out.addAll(playerSlots(screen));
        return List.copyOf(out);
    }

    private static void checkIndices(ScreenDefinition screen, int blockSlots, List<String> errors) {
        Set<Integer> seen = new HashSet<>();
        List<Integer> past = new ArrayList<>();
        for (ScreenDefinition.Slot slot : screen.slots()) {
            if (slot.index() >= blockSlots) {
                past.add(slot.index());
            }
            if (!seen.add(slot.index())) {
                errors.add("two slots show the block's slot " + slot.index());
            }
        }
        if (!past.isEmpty()) {
            errors.add("slot index " + past.stream().map(String::valueOf).collect(Collectors.joining(", ")) + " past the block's "
                    + blockSlots + " slot(s)");
        }
    }

    private static Result result(ScreenDefinition screen, List<String> errors, List<String> warnings) {
        return new Result(errors.isEmpty() ? slots(screen) : List.of(), errors, warnings);
    }

    private static String name(SlotRole role) {
        return switch (role) {
            case STORAGE -> "storage";
            case INPUT -> "input";
            case FUEL -> "fuel";
            case OUTPUT -> "output";
            case PLAYER_INVENTORY -> "inventory";
            case PLAYER_HOTBAR -> "hotbar";
        };
    }
}
