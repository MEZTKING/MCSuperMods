package dev.mcsupermods.runtime.client.screen;

import java.util.ArrayList;
import java.util.List;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.gui.screens.inventory.AbstractContainerScreen;
import net.minecraft.network.chat.Component;
import net.minecraft.world.entity.player.Inventory;
import net.minecraft.world.inventory.AbstractContainerMenu;
import net.minecraft.world.inventory.Slot;

/**
 * Version seam (ADR 0142 D2, B1000's "Seams"): the container screen a project screen extends, with the drawing calls
 * that differ between versions turned into two version-free hooks. 1.21.11 (ADR 0158): {@code renderBg(graphics,
 * partialTick, mouseX, mouseY)} (called by vanilla's {@code renderBackground} after the dimmed world behind) and
 * {@code renderLabels(graphics, mouseX, mouseY)} (the hook alone, so the screen draws its own title and inventory label
 * where and in the colour its definition says); the constructor takes no size, so the size is set after it (checked
 * with {@code javap}, 2026-12-16). Extended by {@code MsmScreen} (B1004).
 *
 * @param <M> the menu
 */
public abstract class VersionedContainerScreen<M extends AbstractContainerMenu> extends AbstractContainerScreen<M> {
    protected VersionedContainerScreen(M menu, Inventory inventory, Component title) {
        super(menu, inventory, title);
    }

    protected VersionedContainerScreen(M menu, Inventory inventory, Component title, int width, int height) {
        super(menu, inventory, title);
        this.imageWidth = width;
        this.imageHeight = height;
    }

    /** Draws the background, in screen pixels (add {@code leftPos} and {@code topPos}). */
    protected abstract void drawBackground(ScreenDraw draw);

    /** Draws the labels, in pixels from the background's top-left corner. */
    protected abstract void drawLabels(ScreenDraw draw);

    @Override
    protected void renderBg(GuiGraphics graphics, float partialTick, int mouseX, int mouseY) {
        drawBackground(new ScreenDraw(graphics, font));
    }

    /** Vanilla's own (the title and the inventory label at fixed places) is not called: {@link #drawLabels} draws every word. */
    @Override
    protected void renderLabels(GuiGraphics graphics, int mouseX, int mouseY) {
        drawLabels(new ScreenDraw(graphics, font));
    }

    /** Where this screen puts each menu slot's item area: 1.21.11 places slots at {@code slot.x + leftPos}, {@code slot.y + topPos}. */
    public List<DrawnSlot> drawnSlots() {
        List<DrawnSlot> out = new ArrayList<>();
        for (Slot slot : menu.slots) {
            out.add(new DrawnSlot(slot.index, slot.x + leftPos, slot.y + topPos, "", -1));
        }
        return out;
    }
}
