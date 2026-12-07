package dev.mcsupermods.runtime.gametest.b1000;

import java.util.ArrayList;
import java.util.List;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.screens.inventory.AbstractContainerScreen;
import net.minecraft.network.chat.Component;
import net.minecraft.world.entity.player.Inventory;
import net.minecraft.world.inventory.Slot;

/** B1000 spike, 26.3 screen (CS2): the background is drawn in {@code extractBackground(g, mouseX, mouseY, partial)}. */
public class B1000Screen extends AbstractContainerScreen<B1000Menu> {
    public B1000Screen(B1000Menu menu, Inventory inventory, Component title) {
        super(menu, inventory, title, 176, 166);
    }

    @Override
    public void extractBackground(GuiGraphicsExtractor g, int mouseX, int mouseY, float partial) {
        super.extractBackground(g, mouseX, mouseY, partial);
        B1000Draw.background(g, leftPos, topPos, fraction());
    }

    public float fraction() {
        int max = menu.data.get(1);
        return max <= 0 ? 0f : menu.data.get(0) / (float) max;
    }

    /** Each block slot's screen position, from the menu's slots (no slot widgets on 26.3). */
    public List<String> slotPositions() {
        List<String> out = new ArrayList<>();
        for (Slot s : menu.slots) {
            out.add((leftPos + s.x) + "," + (topPos + s.y));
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
