package dev.mcsupermods.runtime.gametest.b1000;

import com.mojang.blaze3d.vertex.PoseStack;
import java.util.function.Consumer;
import net.fabricmc.fabric.api.client.rendering.v1.hud.HudElement;
import net.fabricmc.fabric.api.client.rendering.v1.hud.HudElementRegistry;
import net.fabricmc.fabric.api.client.rendering.v1.hud.VanillaHudElements;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.screens.MenuScreens;
import net.minecraft.client.renderer.RenderPipelines;
import net.minecraft.client.renderer.blockentity.BlockEntityRenderers;
import net.minecraft.resources.Identifier;
import net.minecraft.util.ARGB;

/**
 * B1000 spike, 26.3 side of the client seams: {@code MenuScreens.register(MenuType, ScreenConstructor)} and
 * {@code BlockEntityRenderers.register(BlockEntityType, Provider)} (both opened by Fabric's transitive access
 * wideners), the four-argument {@code HudElement}, and a tinted blit through {@code RenderPipelines.GUI_TEXTURED}.
 */
public final class B1000ClientSeams {
    private B1000ClientSeams() {}

    public static void registerScreen() {
        MenuScreens.register(B1000Spike.MENU, B1000Screen::new);
    }

    public static void registerBlockEntityRenderer() {
        BlockEntityRenderers.register(B1000Spike.DISPLAY_BE, B1000DisplayRenderer::new);
    }

    /** Replaces vanilla's camera overlays (MISC_OVERLAYS: vignette, nausea, portal) with before, vanilla's, after. */
    public static void wrapCameraOverlays(Runnable before, Runnable after) {
        HudElementRegistry.replaceElement(VanillaHudElements.MISC_OVERLAYS, vanilla -> (graphics, delta) -> {
            before.run();
            try {
                vanilla.extractRenderState(graphics, delta);
            } finally {
                after.run();
            }
        });
    }

    public static void addHudLayer(Identifier id, Consumer<GuiGraphicsExtractor> draw) {
        HudElementRegistry.attachElementAfter(VanillaHudElements.MISC_OVERLAYS, id, (graphics, delta) -> draw.accept(graphics));
    }

    /** A full-screen picture with alpha {@code strength}. */
    public static void overlay(GuiGraphicsExtractor g, Identifier picture, float strength) {
        int w = g.guiWidth();
        int h = g.guiHeight();
        g.blit(RenderPipelines.GUI_TEXTURED, picture, 0, 0, 0f, 0f, w, h, 16, 16, 16, 16, ARGB.white(strength));
    }
}
