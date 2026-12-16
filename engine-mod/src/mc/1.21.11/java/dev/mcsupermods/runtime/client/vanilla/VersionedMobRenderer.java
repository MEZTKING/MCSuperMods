package dev.mcsupermods.runtime.client.vanilla;

import com.mojang.blaze3d.vertex.PoseStack;
import net.minecraft.client.model.EntityModel;
import net.minecraft.client.renderer.SubmitNodeCollector;
import net.minecraft.client.renderer.entity.EntityRendererProvider;
import net.minecraft.client.renderer.entity.MobRenderer;
import net.minecraft.client.renderer.entity.state.LivingEntityRenderState;
import net.minecraft.client.renderer.state.CameraRenderState;
import net.minecraft.world.entity.Mob;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): vanilla's {@code MobRenderer} with its {@code submit}, whose camera
 * argument's class moved between versions, handed to {@link #submitAround} without it, so the shared
 * {@link MsmVanillaRenderer} names no camera class. 1.21.11 (checked with {@code javap}, 2026-12-16): the camera's
 * state is {@code client.renderer.state.CameraRenderState}.
 */
public abstract class VersionedMobRenderer<T extends Mob, S extends LivingEntityRenderState,
        M extends EntityModel<? super S>> extends MobRenderer<T, S, M> {
    protected VersionedMobRenderer(EntityRendererProvider.Context context, M model, float shadowRadius) {
        super(context, model, shadowRadius);
    }

    @Override
    public void submit(S state, PoseStack poseStack, SubmitNodeCollector collector, CameraRenderState camera) {
        submitAround(state, poseStack, collector, () -> super.submit(state, poseStack, collector, camera));
    }

    /** Submits {@code state}: {@code vanilla} runs {@code MobRenderer}'s own submit, as a call to super. */
    protected void submitAround(S state, PoseStack poseStack, SubmitNodeCollector collector, Runnable vanilla) {
        vanilla.run();
    }
}
