package dev.mcsupermods.runtime.client.screen;

import java.util.ArrayList;
import java.util.List;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.components.events.GuiEventListener;
import net.minecraft.client.gui.components.inventory.SlotGroup;
import net.minecraft.client.gui.components.inventory.SlotWidget;
import net.minecraft.client.gui.screens.inventory.AbstractContainerScreen;
import net.minecraft.network.chat.Component;
import net.minecraft.world.entity.player.Inventory;
import net.minecraft.world.inventory.AbstractContainerMenu;
import net.minecraft.world.inventory.Slot;

/**
 * Version seam (ADR 0142 D2, B1000's "Seams"): the container screen a project screen extends, with the drawing calls
 * that differ between versions turned into two version-free hooks. 26.4: {@code extractBackground(graphics)} and
 * {@code extractLabels(graphics)}, without the mouse and partial tick: the background runs vanilla's own first (the dimmed
 * world behind), then the hook; the labels run the hook alone, so the screen draws its own title and inventory label
 * where and in the colour its definition says. Extended by {@code MsmScreen} (B1004).
 *
 * @param <M> the menu
 */
public abstract class VersionedContainerScreen<M extends AbstractContainerMenu> extends AbstractContainerScreen<M> {
    protected VersionedContainerScreen(M menu, Inventory inventory, Component title) {
        super(menu, inventory, title);
    }

    protected VersionedContainerScreen(M menu, Inventory inventory, Component title, int width, int height) {
        super(menu, inventory, title, width, height);
    }

    /** Draws the background, in screen pixels (add {@code leftPos} and {@code topPos}). */
    protected abstract void drawBackground(ScreenDraw draw);

    /** Draws the labels, in pixels from the background's top-left corner. */
    protected abstract void drawLabels(ScreenDraw draw);

    @Override
    public void extractBackground(GuiGraphicsExtractor graphics) {
        super.extractBackground(graphics);
        drawBackground(new ScreenDraw(graphics, font));
    }

    /** Vanilla's own (the title and the inventory label at fixed places) is not called: {@link #drawLabels} draws every word. */
    @Override
    protected void extractLabels(GuiGraphicsExtractor graphics) {
        drawLabels(new ScreenDraw(graphics, font));
    }

    /**
     * Where this screen puts each menu slot's item area: 26.4 builds a slot widget per slot, grouped by the slot's
     * {@code Slot.Section} (B1000 CS3: the groups set the keyboard tab order; the places stay {@code slot.x + leftPos},
     * {@code slot.y + topPos}).
     */
    public List<DrawnSlot> drawnSlots() {
        List<DrawnSlot> out = new ArrayList<>();
        int group = 0;
        for (GuiEventListener child : children()) {
            if (child instanceof SlotWidget widget) {
                out.add(drawn(widget, group));
            } else if (child instanceof SlotGroup slots) {
                for (SlotWidget widget : slots.children()) {
                    out.add(drawn(widget, group));
                }
            }
            group++;
        }
        return out;
    }

    private static DrawnSlot drawn(SlotWidget widget, int group) {
        Slot slot = widget.slot();
        return new DrawnSlot(slot.index, widget.getX(), widget.getY(), slot.getSection().name(), group);
    }
}
