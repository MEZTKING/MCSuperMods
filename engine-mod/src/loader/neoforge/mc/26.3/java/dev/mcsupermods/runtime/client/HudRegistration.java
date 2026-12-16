package dev.mcsupermods.runtime.client;

import dev.mcsupermods.runtime.platform.ClientEvents;
import java.util.function.Consumer;
import net.minecraft.client.gui.Font;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.renderer.RenderPipelines;
import net.minecraft.resources.Identifier;
import net.neoforged.neoforge.client.gui.GuiLayer;
import net.neoforged.neoforge.client.gui.VanillaGuiLayers;

/**
 * The HUD seam, NeoForge 26.3 (ADR 0089 D4, plan V10; ADR 0159 D3; B1408): GUI layers through NeoForge's
 * {@code RegisterGuiLayersEvent} (26.4's NeoForge names it {@code RegisterHudLayersEvent}); a layer is
 * {@code render(GuiGraphicsExtractor, DeltaTracker)}, and sprites take a {@code RenderPipeline}. A project element draws
 * below the chat, as on Fabric; the camera overlays (vanilla's pumpkin, powder snow and portal overlays) are wrapped in
 * place.
 */
public final class HudRegistration {
    private HudRegistration() {}

    /** Draws {@code draw} every frame, below the chat. */
    public static void register(Identifier id, Consumer<HudCanvas> draw) {
        ClientEvents.guiLayers().add(event -> event.registerBelow(VanillaGuiLayers.CHAT, id,
                (graphics, delta) -> draw.accept(new Canvas(graphics))));
    }

    /** Runs {@code before} and {@code after} around vanilla's camera overlays, then draws {@code draw} above them. */
    public static void wrapCameraOverlays(Runnable before, Runnable after, Consumer<HudCanvas> draw) {
        ClientEvents.guiLayers().add(event -> event.wrapLayer(VanillaGuiLayers.CAMERA_OVERLAYS, vanilla -> (GuiLayer) (graphics, delta) -> {
            before.run();
            try {
                vanilla.render(graphics, delta);
            } finally {
                after.run();
            }
            draw.accept(new Canvas(graphics));
        }));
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
