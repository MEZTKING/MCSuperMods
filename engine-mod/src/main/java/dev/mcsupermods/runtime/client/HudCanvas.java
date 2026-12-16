package dev.mcsupermods.runtime.client;

import net.minecraft.client.gui.Font;
import net.minecraft.resources.Identifier;

/**
 * What a HUD layer draws on (ADR 0089 D4, ADR 0158 D8): the same calls on every version, so the shared HUD and the
 * portal overlay name no GUI class of one version. {@link HudRegistration} (the version seam) hands one to each layer
 * it draws, over that version's own GUI graphics class. Positions are GUI pixels.
 */
public interface HudCanvas {
    /** The GUI's width in GUI pixels. */
    int width();

    /** The GUI's height in GUI pixels. */
    int height();

    /** Fills the rectangle from {@code x0}, {@code y0} to {@code x1}, {@code y1} (exclusive) with the colour {@code argb}. */
    void fill(int x0, int y0, int x1, int y1, int argb);

    /** Draws {@code text} at {@code x}, {@code y} in the colour {@code argb}, with a shadow when {@code shadow}. */
    void text(Font font, String text, int x, int y, int argb, boolean shadow);

    /** Draws the GUI sprite {@code sprite} stretched to {@code width} by {@code height} at {@code x}, {@code y}. */
    void sprite(Identifier sprite, int x, int y, int width, int height);

    /**
     * Draws the left {@code width} pixels of the GUI sprite {@code sprite} laid out at {@code fullWidth} by
     * {@code height} (a bar's filled part) at {@code x}, {@code y}.
     */
    void spriteLeft(Identifier sprite, int fullWidth, int height, int x, int y, int width);

    /**
     * Draws the whole picture {@code texture} (the full texture id, {@code textures/...png}) stretched to {@code width}
     * by {@code height} at {@code x}, {@code y}, multiplied by the ARGB colour {@code argb}.
     */
    void texture(Identifier texture, int x, int y, int width, int height, int argb);
}
