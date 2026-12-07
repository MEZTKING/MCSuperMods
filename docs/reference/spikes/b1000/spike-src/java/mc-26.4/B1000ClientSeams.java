package dev.mcsupermods.runtime.gametest.b1000;

import java.util.function.Consumer;
import net.fabricmc.fabric.api.client.rendering.v1.hud.HudElement;
import net.fabricmc.fabric.api.client.rendering.v1.hud.HudElementRegistry;
import net.fabricmc.fabric.api.client.rendering.v1.hud.VanillaHudElements;
import net.minecraft.client.DeltaTracker;
import net.minecraft.client.core.registries.BuiltInClientRegistries;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.GuiPipeline;
import net.minecraft.client.gui.screens.MenuScreens;
import net.minecraft.client.renderer.blockentity.BlockEntityRenderers;
import net.minecraft.resources.Identifier;
import net.minecraft.util.ARGB;

/**
 * B1000 spike, 26.4 side of the client seams: {@code MenuScreens.register(Registry, MenuType, ScreenConstructor)} and
 * {@code BlockEntityRenderers.register(Registry, BlockEntityType, Provider)} with the built-in client registries
 * {@code MENU_SCREEN} and {@code BLOCK_ENTITY_RENDERER}, the one-argument {@code HudElement}, and a tinted blit
 * through {@code GuiPipeline.TEXTURED}.
 */
public final class B1000ClientSeams {
    private B1000ClientSeams() {}

    public static void registerScreen() {
        MenuScreens.register(BuiltInClientRegistries.MENU_SCREEN, B1000Spike.MENU, B1000Screen::new);
    }

    public static void registerBlockEntityRenderer() {
        BlockEntityRenderers.register(BuiltInClientRegistries.BLOCK_ENTITY_RENDERER, B1000Spike.DISPLAY_BE, B1000DisplayRenderer::new);
    }

    public static void wrapCameraOverlays(Runnable before, Runnable after) {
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
            }
        });
    }

    public static void addHudLayer(Identifier id, Consumer<GuiGraphicsExtractor> draw) {
        HudElementRegistry.attachElementAfter(VanillaHudElements.MISC_OVERLAYS, id, new HudElement() {
            @Override
            public void extractRenderState(GuiGraphicsExtractor graphics) {
                draw.accept(graphics);
            }
        });
    }

    public static void overlay(GuiGraphicsExtractor g, Identifier picture, float strength) {
        int w = g.guiWidth();
        int h = g.guiHeight();
        g.blit(GuiPipeline.TEXTURED, picture, 0, 0, 0f, 0f, w, h, 16, 16, 16, 16, ARGB.white(strength));
    }
}
