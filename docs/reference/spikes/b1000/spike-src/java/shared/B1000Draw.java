package dev.mcsupermods.runtime.gametest.b1000;

import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.resources.Identifier;

/**
 * B1000 spike (CS2): the screen's background and a bar cut to a fraction, drawn through the one textured blit both
 * versions share ({@code blit(Identifier, x0, y0, x1, y1, u0, u1, v0, v1)}, no pipeline argument).
 */
public final class B1000Draw {
    private B1000Draw() {}

    public static final Identifier BACKGROUND = B1000Spike.id("textures/gui/container/test.png");
    public static final Identifier BAR = B1000Spike.id("textures/gui/bar.png");
    public static int backgrounds;

    /** The 176 by 166 background from a 256 by 256 picture, then a 24 by 16 bar at 79, 34 cut to {@code fraction}. */
    public static void background(GuiGraphicsExtractor g, int left, int top, float fraction) {
        backgrounds++;
        g.blit(BACKGROUND, left, top, left + 176, top + 166, 0f, 176f / 256f, 0f, 166f / 256f);
        int w = Math.round(24 * Math.max(0f, Math.min(1f, fraction)));
        if (w > 0) {
            g.blit(BAR, left + 79, top + 34, left + 79 + w, top + 34 + 16, 0f, w / 24f, 0f, 1f);
        }
    }
}
