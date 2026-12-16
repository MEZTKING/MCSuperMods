package dev.mcsupermods.runtime.client.vehicle;

import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.client.renderer.SubmitNodeCollector;
import net.minecraft.client.renderer.entity.EntityRenderer;
import net.minecraft.client.renderer.entity.EntityRendererProvider;
import net.minecraft.client.renderer.entity.state.EntityRenderState;
import net.minecraft.client.renderer.state.CameraRenderState;
import net.minecraft.world.entity.Entity;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): vanilla's {@code EntityRenderer} with its {@code submit}, whose camera
 * argument's class moved between versions, handed to {@link #submitAround} without it, so the shared
 * {@link MsmVehicleRenderer} names no camera class. 1.21.11 (checked with {@code javap}, 2026-12-16): the camera's
 * state is {@code client.renderer.state.CameraRenderState}.
 */
public abstract class VersionedEntityRenderer<T extends Entity, S extends EntityRenderState>
        extends EntityRenderer<T, S> {
    protected VersionedEntityRenderer(EntityRendererProvider.Context context) {
        super(context);
    }

    @Override
    public void submit(S state, PoseStack poseStack, SubmitNodeCollector collector, CameraRenderState camera) {
        submitAround(state, poseStack, collector, () -> super.submit(state, poseStack, collector, camera));
    }

    /** Submits {@code state}: {@code vanilla} runs {@code EntityRenderer}'s own submit, as a call to super. */
    protected void submitAround(S state, PoseStack poseStack, SubmitNodeCollector collector, Runnable vanilla) {
        vanilla.run();
    }
}
