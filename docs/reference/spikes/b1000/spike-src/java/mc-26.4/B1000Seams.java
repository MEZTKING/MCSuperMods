package dev.mcsupermods.runtime.gametest.b1000;

import java.util.ArrayList;
import java.util.List;
import net.minecraft.world.Container;
import net.minecraft.world.inventory.AbstractContainerMenu;
import net.minecraft.world.inventory.Slot;

/** B1000 spike, 26.4 side of the slot seam (CS3): {@code Slot} takes a {@code Slot.Section}. */
public final class B1000Seams {
    private B1000Seams() {}

    public static final String MC = "26.4";

    public static Slot slot(Container container, int index, int x, int y, String role) {
        Slot.Section section = switch (role) {
            case "input" -> index == 0 ? Slot.Section.INPUT : Slot.Section.SECOND_INPUT;
            case "fuel" -> Slot.Section.FUEL;
            case "output" -> Slot.Section.RESULT;
            case "inventory" -> Slot.Section.INVENTORY;
            case "hotbar" -> Slot.Section.HOTBAR;
            default -> Slot.Section.CONTAINER;
        };
        return new Slot(container, index, x, y, section);
    }

    /** Each slot's section, as vanilla's menus set them. */
    public static List<String> sections(AbstractContainerMenu menu) {
        List<String> out = new ArrayList<>();
        for (Slot s : menu.slots) {
            out.add(String.valueOf(s.getSection()));
        }
        return out;
    }
}
