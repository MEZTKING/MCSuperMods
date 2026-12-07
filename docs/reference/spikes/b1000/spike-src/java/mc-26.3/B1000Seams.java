package dev.mcsupermods.runtime.gametest.b1000;

import java.util.ArrayList;
import java.util.List;
import net.minecraft.world.Container;
import net.minecraft.world.inventory.AbstractContainerMenu;
import net.minecraft.world.inventory.Slot;

/** B1000 spike, 26.3 side of the slot seam (CS3): the four-argument {@code Slot}; no sections exist. */
public final class B1000Seams {
    private B1000Seams() {}

    public static final String MC = "26.3";

    public static Slot slot(Container container, int index, int x, int y, String role) {
        return new Slot(container, index, x, y);
    }

    /** Each slot's section: none on 26.3. */
    public static List<String> sections(AbstractContainerMenu menu) {
        List<String> out = new ArrayList<>();
        for (Slot s : menu.slots) {
            out.add("-");
        }
        return out;
    }
}
