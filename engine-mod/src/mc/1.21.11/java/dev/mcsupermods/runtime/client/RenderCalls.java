package dev.mcsupermods.runtime.client;

import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.client.Camera;
import net.minecraft.client.model.Model;
import net.minecraft.client.renderer.GameRenderer;
import net.minecraft.client.renderer.LevelRenderer;
import net.minecraft.client.renderer.SubmitNodeCollector;
import net.minecraft.client.renderer.rendertype.RenderType;
import net.minecraft.core.BlockPos;
import net.minecraft.resources.Identifier;
import net.minecraft.world.level.Level;
import org.joml.Quaternionfc;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): the drawing calls that differ between versions, for the shared renderers
 * (block displays, vehicles, emitters). 1.21.11 (checked with {@code javap}, 2026-12-16): the main camera is
 * {@code GameRenderer.getMainCamera()}, light comes from {@code LevelRenderer.getLightColor}, a model is submitted with
 * its render type and no crumbling overlay in eight arguments (a texture through the model's own render type), and a
 * pose turns with {@code mulPose}.
 */
public final class RenderCalls {
    private RenderCalls() {}

    /** The camera the game draws the world from. */
    public static Camera mainCamera(GameRenderer renderer) {
        return renderer.getMainCamera();
    }

    /** The packed light (block and sky) at {@code pos} in {@code level}, as vanilla lights a block there. */
    public static int lightAt(Level level, BlockPos pos) {
        return LevelRenderer.getLightColor(level, pos);
    }

    /** Submits {@code model} posed by {@code state}, drawn with the picture {@code texture} (the full texture id). */
    public static <S> void submitModel(SubmitNodeCollector collector, Model<? super S> model, S state, PoseStack pose,
            Identifier texture, int light, int overlay, int outline) {
        collector.submitModel(model, state, pose, model.renderType(texture), light, overlay, outline, null);
    }

    /** Submits {@code model} posed by {@code state}, drawn with the render type {@code type}. */
    public static <S> void submitModel(SubmitNodeCollector collector, Model<? super S> model, S state, PoseStack pose,
            RenderType type, int light, int overlay, int outline) {
        collector.submitModel(model, state, pose, type, light, overlay, outline, null);
    }

    /** Turns {@code pose} by {@code rotation}. */
    public static void rotate(PoseStack pose, Quaternionfc rotation) {
        pose.mulPose(rotation);
    }
}
