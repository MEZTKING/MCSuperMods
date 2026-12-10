package dev.mcsupermods.parity;

import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

/**
 * Version seam for {@link OverrideProbeClientGameTest} (ADR 0038 D2; B1223): a screen that is one white fill over the
 * whole window, drawn through the core shader {@code gui}. 26.4: {@code extractRenderState} takes the extractor alone.
 */
final class ProbeFillScreen extends Screen {
    ProbeFillScreen() {
        super(Component.literal("MSM change probe"));
    }

    @Override
    public void extractRenderState(GuiGraphicsExtractor graphics) {
        graphics.fill(0, 0, this.width, this.height, 0xFFFFFFFF);
    }
}
