package dev.mcsupermods.runtime.client;

import com.geckolib.animatable.GeoEntity;
import com.geckolib.renderer.GeoEntityRenderer;
import com.geckolib.renderer.base.BoneSnapshots;
import com.geckolib.cache.model.GeoBone;
import com.geckolib.renderer.base.GeoRenderState;
import com.geckolib.renderer.base.RenderPassInfo;
import com.geckolib.renderer.layer.builtin.ItemInHandGeoLayer;
import dev.mcsupermods.runtime.MsmRuntime;
import dev.mcsupermods.runtime.client.mob.AimPose;
import dev.mcsupermods.runtime.components.ClientComponents;
import dev.mcsupermods.runtime.components.EntityComponents;
import dev.mcsupermods.runtime.registry.GeoControllers;
import dev.mcsupermods.runtime.registry.MsmEntityRegistrar;
import java.util.Optional;
import net.minecraft.client.renderer.entity.EntityRendererProvider;
import net.minecraft.client.renderer.entity.state.EntityRenderState;
import net.minecraft.client.renderer.entity.state.LivingEntityRenderState;
import net.minecraft.util.Mth;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.Mob;

/**
 * Registers a {@link MsmGeoRenderer} per geo entity type. Called only when GeckoLib is loaded. A definition with
 * {@code hands} (ADR 0142 D6) gets GeckoLib's {@code ItemInHandGeoLayer} at those bones; the pulled bow draws through the
 * item's own properties. While the mob draws a bow or crossbow it plays its {@code aim} animation (the controller
 * {@code msm_aim} of {@code GeoControllers}) when its animation file has one, else its hand bones take the fixed pose of
 * {@link AimPose}, as under the runtime's own renderer (ADR 0142 D6; B1020).
 */
final class GeckolibRenderers {
    private GeckolibRenderers() {}

    // Registration goes through the version seam EntityRendererRegistration (src/mc/<mc>/java, ADR 0038 D2).
    static void registerAll() {
        for (EntityType<? extends Mob> type : MsmEntityRegistrar.geoTypes()) {
            register(type);
        }
        MsmRuntime.LOGGER.info("[{}] registered {} GeckoLib entity renderer(s)", MsmRuntime.MOD_ID, MsmEntityRegistrar.geoTypes().size());
    }

    /**
     * Geo types are built only from the geo bodies' factories ({@code GeckolibEntities}), each a {@code Mob} and a
     * {@link GeoEntity}, so the cast holds for every base.
     */
    @SuppressWarnings("unchecked")
    private static <T extends Mob & GeoEntity> void register(EntityType<? extends Mob> type) {
        EntityType<T> geoType = (EntityType<T>) (EntityType<?>) type;
        EntityComponents.AnimatedModel def = MsmEntityRegistrar.definition(type).orElseThrow().components().animatedModel();
        MsmGeoModel<T> model = new MsmGeoModel<>(def);
        float scale = def.scale();
        EntityRendererRegistration.register(geoType, ctx -> renderer(ctx, model, scale, def.hands()));
    }

    /**
     * GeckoLib's default item bones ({@code ItemInHandGeoLayer}'s own names, B1000 CS15, read from GeckoLib 5.5.7; verify
     * at implementation for another GeckoLib version), passed for a hand the definition does not name, so that hand
     * draws only where a model has GeckoLib's own bone.
     */
    static final String GECKOLIB_RIGHT_HAND = "RightHandItem";
    static final String GECKOLIB_LEFT_HAND = "LeftHandItem";

    /**
     * {@code R} is inferred as {@code EntityRenderState & GeoRenderState}: GeckoLib's renderer needs its state to be
     * both. {@code RenderPassInfo<EntityRenderState>} compiles only where Loom injects {@code GeoRenderState} into
     * {@code EntityRenderState} (the 26.3 build with GeckoLib at run time), not in the {@code -PwithoutGeckolib} and
     * 26.4 builds, so no single class is named.
     */
    private static <T extends Mob & GeoEntity, R extends EntityRenderState & GeoRenderState> MsmGeoRenderer<T, R> renderer(
            EntityRendererProvider.Context ctx, MsmGeoModel<T> model, float scale, Optional<ClientComponents.HandBones> hands) {
        MsmGeoRenderer<T, R> renderer = new MsmGeoRenderer<>(ctx, model,
                hands.flatMap(ClientComponents.HandBones::right).orElse(GECKOLIB_RIGHT_HAND),
                hands.flatMap(ClientComponents.HandBones::left).orElse(GECKOLIB_LEFT_HAND));
        renderer.withScale(scale);
        // ADR 0142 D6 as amended after B1000 CS15: GeckoLib's own held-item layer at the definition's hand bones.
        hands.ifPresent(h -> renderer.withRenderLayer(r -> new ItemInHandGeoLayer<>(ctx, r,
                h.right().orElse(GECKOLIB_RIGHT_HAND), h.left().orElse(GECKOLIB_LEFT_HAND))));
        return renderer;
    }

    /**
     * GeckoLib's entity renderer with the runtime's per-frame facts from {@link MsmGeoModel}'s data tickets: babies
     * drawn at their age scale (GeckoLib 5.5.7 scales by the {@code scale} attribute only, plan limit M14) and the
     * unsaddled {@code saddle_bone} hidden with its children (ADR 0071 D3). Bone snapshots are made fresh each render
     * pass and this runs after the animation controllers, so an animation cannot show the hidden bone. While the mob aims
     * without an {@code aim} animation, the hand bones (the definition's {@code hands}, else GeckoLib's own names) take
     * the fixed pose of {@link AimPose} from the head's pitch and yaw, set here after the controllers so it wins; a model
     * without such a bone leaves it out.
     */
    static final class MsmGeoRenderer<T extends Mob & GeoEntity, R extends EntityRenderState & GeoRenderState> extends GeoEntityRenderer<T, R> {
        private final String rightHand;
        private final String leftHand;

        MsmGeoRenderer(EntityRendererProvider.Context context, MsmGeoModel<T> model, String rightHand, String leftHand) {
            super(context, model);
            this.rightHand = rightHand;
            this.leftHand = leftHand;
        }

        @Override
        public void scaleModelForRender(RenderPassInfo<R> renderPassInfo, float widthScale, float heightScale) {
            float age = renderPassInfo.getOrDefaultGeckolibData(MsmGeoModel.AGE_SCALE, 1.0f);
            super.scaleModelForRender(renderPassInfo, widthScale * age, heightScale * age);
        }

        @Override
        public void adjustModelBonesForRender(RenderPassInfo<R> renderPassInfo, BoneSnapshots snapshots) {
            super.adjustModelBonesForRender(renderPassInfo, snapshots);
            String hidden = renderPassInfo.getOrDefaultGeckolibData(MsmGeoModel.HIDDEN_BONE, null);
            if (hidden != null) {
                snapshots.ifPresent(hidden, bone -> bone.skipRender(true).skipChildrenRender(true));
            }
            if (renderPassInfo.getOrDefaultGeckolibData(MsmGeoModel.AIMING, false)
                    && !renderPassInfo.getOrDefaultGeckolibData(GeoControllers.AIM_CLIP, false)) {
                float pitch = 0f;
                float yaw = 0f;
                if (renderPassInfo.renderState() instanceof LivingEntityRenderState living) {
                    pitch = living.xRot * Mth.DEG_TO_RAD;
                    yaw = living.yRot * Mth.DEG_TO_RAD;
                }
                pose(snapshots, rightHand, AimPose.right(pitch, yaw));
                pose(snapshots, leftHand, AimPose.left(pitch, yaw));
            }
        }

        private static void pose(BoneSnapshots snapshots, String name, float[] pose) {
            snapshots.ifPresent(name, snapshot -> {
                GeoBone bone = snapshot.getBone();
                float[] r = GeoControllers.snapshotRotation(pose, bone.baseRotX(), bone.baseRotY(), bone.baseRotZ());
                snapshot.setRotation(r[0], r[1], r[2]);
            });
        }
    }
}
