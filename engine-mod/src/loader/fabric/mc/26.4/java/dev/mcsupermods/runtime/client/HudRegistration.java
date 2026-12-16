package dev.mcsupermods.runtime.client;

import java.util.function.Consumer;
import net.fabricmc.fabric.api.client.rendering.v1.hud.HudElement;
import net.fabricmc.fabric.api.client.rendering.v1.hud.HudElementRegistry;
import net.fabricmc.fabric.api.client.rendering.v1.hud.VanillaHudElements;
import net.minecraft.client.DeltaTracker;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.GuiPipeline;
import net.minecraft.resources.Identifier;

/**
 * The HUD seam, 26.4 (ADR 0089 D4, plan V10): Fabric's {@code HudElement} extends {@code Updatable} here, with
 * {@code update(DeltaTracker)} and {@code extractRenderState(GuiGraphicsExtractor)}, and sprites take a
 * {@code GuiPipeline}.
 * Each layer draws on a {@link HudCanvas} over the version's GUI graphics (ADR 0158 D8).
 */
public final class HudRegistration {
    private HudRegistration() {}

    /** Adds the HUD layer {@code id} before vanilla's chat; {@code draw} runs every frame the HUD is drawn. */
    public static void register(Identifier id, Consumer<HudCanvas> draw) {
        HudElementRegistry.attachElementBefore(VanillaHudElements.CHAT, id, new HudElement() {
            @Override
            public void extractRenderState(GuiGraphicsExtractor graphics) {
                draw.accept(new Canvas(graphics));
            }
        });
    }

    /**
     * Wraps vanilla's camera overlays ({@code VanillaHudElements.MISC_OVERLAYS}: the vignette, the spyglass, nausea and
     * the portal's purple) for a project portal's own overlay (ADR 0142 D9 as amended after B1000 CS18): {@code before}
     * runs before vanilla's, {@code after} after it (even when it throws), then {@code draw} draws over it in the same
     * place in the HUD's order. Called once at client init.
     */
    public static void wrapCameraOverlays(Runnable before, Runnable after, Consumer<HudCanvas> draw) {
        HudElementRegistry.replaceElement(VanillaHudElements.MISC_OVERLAYS, vanilla -> new HudElement() {
            @Override
            public void update(DeltaTracker delta) {
                vanilla.update(delta);
            }

            @Override
            public void extractRenderState(GuiGraphicsExtractor graphics) {
                before.run();
                try {
                    vanilla.extractRenderState(graphics);
                } finally {
                    after.run();
                }
                draw.accept(new Canvas(graphics));
            }
        });
    }

    /** {@link HudCanvas} over this version's {@code GuiGraphicsExtractor}. */
    private record Canvas(GuiGraphicsExtractor graphics) implements HudCanvas {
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
            graphics.text(font, text, x, y, argb, shadow);
        }

        @Override
        public void sprite(Identifier sprite, int x, int y, int width, int height) {
            graphics.blitSprite(GuiPipeline.TEXTURED, sprite, x, y, width, height);
        }

        @Override
        public void spriteLeft(Identifier sprite, int fullWidth, int height, int x, int y, int width) {
            graphics.blitSprite(GuiPipeline.TEXTURED, sprite, fullWidth, height, 0, 0, x, y, width, height);
        }

        @Override
        public void texture(Identifier texture, int x, int y, int width, int height, int argb) {
            graphics.blit(GuiPipeline.TEXTURED, texture, x, y, 0, 0, width, height, width, height, argb);
        }
    }
}
