package dev.mcsupermods.runtime.client.blockentity;

import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.client.renderer.SubmitNodeCollector;
import net.minecraft.client.renderer.blockentity.BlockEntityRenderer;
import net.minecraft.client.renderer.blockentity.state.BlockEntityRenderState;
import net.minecraft.client.renderer.state.CameraRenderState;
import net.minecraft.world.level.block.entity.BlockEntity;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): vanilla's {@code BlockEntityRenderer} with its {@code submit}, whose camera
 * argument's class moved between versions, handed to {@link #draw} without it, so the shared {@link MsmDisplayRenderer}
 * names no camera class. 1.21.11 (checked with {@code javap}, 2026-12-16): the camera's state is
 * {@code client.renderer.state.CameraRenderState}.
 */
public interface VersionedBlockEntityRenderer<T extends BlockEntity, S extends BlockEntityRenderState>
        extends BlockEntityRenderer<T, S> {
    @Override
    default void submit(S state, PoseStack pose, SubmitNodeCollector collector, CameraRenderState camera) {
        draw(state, pose, collector);
    }

    /** Submits what {@code state} draws. */
    void draw(S state, PoseStack pose, SubmitNodeCollector collector);
}
