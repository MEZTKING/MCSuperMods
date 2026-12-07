package dev.mcsupermods.runtime.gametest.b1000;

import java.util.ArrayList;
import java.util.List;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.components.events.GuiEventListener;
import net.minecraft.client.gui.components.inventory.SlotWidget;
import net.minecraft.client.gui.screens.inventory.AbstractContainerScreen;
import net.minecraft.network.chat.Component;
import net.minecraft.world.entity.player.Inventory;

/** B1000 spike, 26.4 screen (CS2): the background is drawn in {@code extractBackground(g)}; slots are widgets. */
public class B1000Screen extends AbstractContainerScreen<B1000Menu> {
    public B1000Screen(B1000Menu menu, Inventory inventory, Component title) {
        super(menu, inventory, title, 176, 166);
    }

    @Override
    public void extractBackground(GuiGraphicsExtractor g) {
        super.extractBackground(g);
        B1000Draw.background(g, leftPos, topPos, fraction());
    }

    public float fraction() {
        int max = menu.data.get(1);
        return max <= 0 ? 0f : menu.data.get(0) / (float) max;
    }

    /** Each slot widget's screen position and section, as the screen built them from the menu's slots. */
    public List<String> slotPositions() {
        List<String> out = new ArrayList<>();
        for (GuiEventListener child : children()) {
            if (child instanceof SlotWidget w) {
                out.add(w.getX() + "," + w.getY() + "," + w.slot().getSection());
            } else if (child instanceof net.minecraft.client.gui.components.inventory.SlotGroup group) {
                for (SlotWidget w : group.children()) {
                    out.add(w.getX() + "," + w.getY() + "," + w.slot().getSection() + "," + group.getClass().getSimpleName());
                }
            } else {
                out.add("child:" + child.getClass().getSimpleName());
            }
        }
        return out;
    }

    public int left() {
        return leftPos;
    }

    public int top() {
        return topPos;
    }
}
