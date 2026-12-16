package dev.mcsupermods.runtime.gametest;

import com.geckolib.renderer.GeoEntityRenderer;
import com.geckolib.renderer.base.GeoRenderState;
import com.geckolib.renderer.base.RenderPassInfo;

/**
 * Version seam for the client GameTests (ADR 0038 D2, ADR 0158 D8; B1395): GeckoLib's calls whose shapes follow the
 * game's version. 1.21.11 compiles against a 26.x GeckoLib and never loads one (ADR 0158 A7, reserve B1397), so this
 * is never called there.
 */
final class GeoCalls {
    private GeoCalls() {}

    /** The information of one render pass of {@code renderer} over {@code state}, drawn nowhere. */
    @SuppressWarnings({"unchecked", "rawtypes"})
    static RenderPassInfo passInfo(GeoEntityRenderer renderer, GeoRenderState state) {
        throw new UnsupportedOperationException("GeckoLib is not on Minecraft 1.21.11 yet (reserve B1397)");
    }
}
