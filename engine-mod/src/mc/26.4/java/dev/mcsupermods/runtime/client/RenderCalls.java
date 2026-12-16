package dev.mcsupermods.runtime.client;

import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.client.Camera;
import net.minecraft.client.model.Model;
import net.minecraft.client.renderer.GameRenderer;
import net.minecraft.client.renderer.SubmitNodeCollector;
import net.minecraft.client.renderer.rendertype.RenderType;
import net.minecraft.core.BlockPos;
import net.minecraft.resources.Identifier;
import net.minecraft.util.LightCoordsUtil;
import net.minecraft.world.level.Level;
import org.joml.Quaternionfc;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): the drawing calls that differ between versions, for the shared renderers
 * (block displays, vehicles, emitters). 26.x: the main camera is {@code GameRenderer.mainCamera()}, light
 * comes from {@code LightCoordsUtil}, a model is submitted with its texture or render type in seven arguments, and a
 * pose turns with {@code rotate}.
 */
public final class RenderCalls {
    private RenderCalls() {}

    /** The camera the game draws the world from. */
    public static Camera mainCamera(GameRenderer renderer) {
        return renderer.mainCamera();
    }

    /** The packed light (block and sky) at {@code pos} in {@code level}, as vanilla lights a block there. */
    public static int lightAt(Level level, BlockPos pos) {
        return LightCoordsUtil.getLightCoords(level, pos);
    }

    /** Submits {@code model} posed by {@code state}, drawn with the picture {@code texture} (the full texture id). */
    public static <S> void submitModel(SubmitNodeCollector collector, Model<? super S> model, S state, PoseStack pose,
            Identifier texture, int light, int overlay, int outline) {
        collector.submitModel(model, state, pose, texture, light, overlay, outline);
    }

    /** Submits {@code model} posed by {@code state}, drawn with the render type {@code type}. */
    public static <S> void submitModel(SubmitNodeCollector collector, Model<? super S> model, S state, PoseStack pose,
            RenderType type, int light, int overlay, int outline) {
        collector.submitModel(model, state, pose, type, light, overlay, outline);
    }

    /** Turns {@code pose} by {@code rotation}. */
    public static void rotate(PoseStack pose, Quaternionfc rotation) {
        pose.rotate(rotation);
    }
}
