package dev.mcsupermods.runtime.gametest;

import com.geckolib.renderer.GeoEntityRenderer;
import com.geckolib.renderer.base.GeoRenderState;
import com.geckolib.renderer.base.RenderPassInfo;
import com.mojang.blaze3d.vertex.PoseStack;

/**
 * Version seam for the client GameTests (ADR 0038 D2, ADR 0158 D8; B1395): GeckoLib's calls whose shapes follow the
 * game's version. 26.x: GeckoLib 5.5 and 5.6 take the camera's render state, here none.
 */
final class GeoCalls {
    private GeoCalls() {}

    /** The information of one render pass of {@code renderer} over {@code state}, drawn nowhere. */
    @SuppressWarnings({"unchecked", "rawtypes"})
    static RenderPassInfo passInfo(GeoEntityRenderer renderer, GeoRenderState state) {
        return RenderPassInfo.create(renderer, state, new PoseStack(), null, false);
    }
}
