package dev.mcsupermods.runtime.client;

import static org.junit.jupiter.api.Assertions.assertEquals;

import dev.mcsupermods.runtime.client.BlockLayerPick.Layer;
import org.junit.jupiter.api.Test;

/** 26.x's layer rule as {@link BlockLayerPick} applies it on 1.21.11 (ADR 0163 D4; ADR 0158 F11). */
class BlockLayerPickTest {
    @Test
    void aSolidPictureIsSolid() {
        assertEquals(Layer.SOLID, BlockLayerPick.ofAlphas(new int[] {255, 255, 255, 255}));
    }

    @Test
    void aPictureWithClearPixelsIsCutout() {
        assertEquals(Layer.CUTOUT, BlockLayerPick.ofAlphas(new int[] {255, 0, 255, 0}));
    }

    @Test
    void aPictureWithSeeThroughPixelsIsTranslucentEvenWithClearOnes() {
        assertEquals(Layer.TRANSLUCENT, BlockLayerPick.ofAlphas(new int[] {255, 128, 255, 255}));
        assertEquals(Layer.TRANSLUCENT, BlockLayerPick.ofAlphas(new int[] {0, 1, 255, 254}));
    }

    @Test
    void aBlockTakesItsHeaviestPicture() {
        assertEquals(Layer.CUTOUT, BlockLayerPick.heavier(Layer.SOLID, Layer.CUTOUT));
        assertEquals(Layer.TRANSLUCENT, BlockLayerPick.heavier(Layer.TRANSLUCENT, Layer.CUTOUT));
        assertEquals(Layer.SOLID, BlockLayerPick.heavier(Layer.SOLID, Layer.SOLID));
    }
}
