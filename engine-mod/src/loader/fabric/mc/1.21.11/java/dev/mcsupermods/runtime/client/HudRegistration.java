package dev.mcsupermods.runtime.client;

import java.util.function.Consumer;
import net.fabricmc.fabric.api.client.rendering.v1.hud.HudElementRegistry;
import net.fabricmc.fabric.api.client.rendering.v1.hud.VanillaHudElements;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.renderer.RenderPipelines;
import net.minecraft.resources.Identifier;

/**
 * The HUD seam, 1.21.11 (ADR 0089 D4, plan V10, ADR 0158): Fabric's {@code HudElement} is
 * {@code render(GuiGraphics, DeltaTracker)} here, and sprites take a {@code RenderPipeline} (checked with {@code javap},
 * 2026-12-16).
 * Each layer draws on a {@link HudCanvas} over the version's GUI graphics (ADR 0158 D8).
 */
public final class HudRegistration {
    private HudRegistration() {}

    /** Adds the HUD layer {@code id} before vanilla's chat; {@code draw} runs every frame the HUD is drawn. */
    public static void register(Identifier id, Consumer<HudCanvas> draw) {
        HudElementRegistry.attachElementBefore(VanillaHudElements.CHAT, id,
                (graphics, delta) -> draw.accept(new Canvas(graphics)));
    }

    /**
     * Wraps vanilla's camera overlays ({@code VanillaHudElements.MISC_OVERLAYS}: the vignette, the spyglass, nausea and
     * the portal's purple) for a project portal's own overlay (ADR 0142 D9 as amended after B1000 CS18): {@code before}
     * runs before vanilla's, {@code after} after it (even when it throws), then {@code draw} draws over it in the same
     * place in the HUD's order. Called once at client init.
     */
    public static void wrapCameraOverlays(Runnable before, Runnable after, Consumer<HudCanvas> draw) {
        HudElementRegistry.replaceElement(VanillaHudElements.MISC_OVERLAYS, vanilla -> (graphics, delta) -> {
            before.run();
            try {
                vanilla.render(graphics, delta);
            } finally {
                after.run();
            }
            draw.accept(new Canvas(graphics));
        });
    }

    /** {@link HudCanvas} over this version's {@code GuiGraphics}. */
    private record Canvas(GuiGraphics graphics) implements HudCanvas {
        @Override
        public int width() {
            return graphics.guiWidth();
        }

        @Override
        public int height() {
            return graphics.guiHeight();
        }

        @Override
        public void fill(int x0, int y0, int x1, int y1, int argb) {
            graphics.fill(x0, y0, x1, y1, argb);
        }

        @Override
        public void text(Font font, String text, int x, int y, int argb, boolean shadow) {
            graphics.drawString(font, text, x, y, argb, shadow);
        }

        @Override
        public void sprite(Identifier sprite, int x, int y, int width, int height) {
            graphics.blitSprite(RenderPipelines.GUI_TEXTURED, sprite, x, y, width, height);
        }

        @Override
        public void spriteLeft(Identifier sprite, int fullWidth, int height, int x, int y, int width) {
            graphics.blitSprite(RenderPipelines.GUI_TEXTURED, sprite, fullWidth, height, 0, 0, x, y, width, height);
        }

        @Override
        public void texture(Identifier texture, int x, int y, int width, int height, int argb) {
            graphics.blit(RenderPipelines.GUI_TEXTURED, texture, x, y, 0, 0, width, height, width, height, argb);
        }
    }
}
