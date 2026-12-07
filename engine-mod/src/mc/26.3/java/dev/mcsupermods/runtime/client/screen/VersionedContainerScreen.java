package dev.mcsupermods.runtime.client.screen;

import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.screens.inventory.AbstractContainerScreen;
import net.minecraft.network.chat.Component;
import net.minecraft.world.entity.player.Inventory;
import net.minecraft.world.inventory.AbstractContainerMenu;

/**
 * Version seam (ADR 0142 D2, B1000's "Seams"): the container screen a project screen extends, with the drawing calls
 * that differ between versions turned into two version-free hooks. 26.3: {@code extractBackground(graphics, mouseX,
 * mouseY, partialTick)} and {@code extractLabels(graphics, mouseX, mouseY)}; each runs vanilla's own first (the dimmed
 * world behind, the title and inventory labels), then the hook. Nothing extends it yet (B1001); B1004's
 * {@code MsmScreen} does.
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
    public void extractBackground(GuiGraphicsExtractor graphics, int mouseX, int mouseY, float partialTick) {
        super.extractBackground(graphics, mouseX, mouseY, partialTick);
        drawBackground(new ScreenDraw(graphics, font));
    }

    @Override
    protected void extractLabels(GuiGraphicsExtractor graphics, int mouseX, int mouseY) {
        super.extractLabels(graphics, mouseX, mouseY);
        drawLabels(new ScreenDraw(graphics, font));
    }
}
