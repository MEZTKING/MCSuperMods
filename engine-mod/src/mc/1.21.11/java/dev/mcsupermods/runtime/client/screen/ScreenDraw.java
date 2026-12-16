package dev.mcsupermods.runtime.client.screen;

import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.renderer.RenderPipelines;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.Identifier;

/**
 * Version seam (ADR 0142 D2, B1000's "Seams"): what a project screen draws with, so shared code names no pipeline.
 * 1.21.11 (ADR 0158): {@code GuiGraphics.blit} with {@code RenderPipelines.GUI_TEXTURED} and
 * {@code GuiGraphics.drawString} for words. Handed to
 * {@link VersionedContainerScreen}'s {@code drawBackground} and {@code drawLabels}; positions are GUI pixels as the
 * caller gives them (the screen adds {@code leftPos} and {@code topPos} where it needs them).
 */
public final class ScreenDraw {
    private final GuiGraphics graphics;
    private final Font font;

    ScreenDraw(GuiGraphics graphics, Font font) {
        this.graphics = graphics;
        this.font = font;
    }

    /**
     * Draws the part {@code u}, {@code v}, {@code width} by {@code height} of the picture {@code texture} (the full
     * texture id, {@code textures/...png}) of size {@code textureWidth} by {@code textureHeight} at {@code x},
     * {@code y}.
     */
    public void blit(Identifier texture, int x, int y, float u, float v, int width, int height, int textureWidth,
            int textureHeight) {
        graphics.blit(RenderPipelines.GUI_TEXTURED, texture, x, y, u, v, width, height, textureWidth, textureHeight);
    }

    /** Fills the rectangle from {@code x0}, {@code y0} to {@code x1}, {@code y1} (exclusive) with the colour {@code argb}. */
    public void fill(int x0, int y0, int x1, int y1, int argb) {
        graphics.fill(x0, y0, x1, y1, argb);
    }

    /** Draws {@code text} at {@code x}, {@code y} in the RGB colour {@code rgb}, opaque and without a shadow. */
    public void text(Component text, int x, int y, int rgb) {
        graphics.drawString(font, text, x, y, 0xFF000000 | rgb, false);
    }
}
