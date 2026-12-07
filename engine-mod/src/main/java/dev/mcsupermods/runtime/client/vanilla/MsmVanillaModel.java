package dev.mcsupermods.runtime.client.vanilla;

import com.mojang.blaze3d.vertex.PoseStack;
import dev.mcsupermods.runtime.client.mob.AimPose;
import dev.mcsupermods.runtime.client.mob.HandChain;
import java.util.List;
import java.util.Map;
import net.minecraft.client.model.ArmedModel;
import net.minecraft.client.model.EntityModel;
import net.minecraft.client.model.geom.ModelPart;
import net.minecraft.util.Mth;
import net.minecraft.world.entity.AnimationState;
import net.minecraft.world.entity.HumanoidArm;

/**
 * The vanilla model of one runtime mob type (ADR 0072 D1, D2): the {@link GeoModelBaker} tree and the baked
 * animations of {@code msm:animated_model}.
 *
 * <p>Each frame, after the reset to the rest pose: the saddle bone is shown only while saddled; the main loop is
 * {@code sit} while sitting, else {@code fly} while flying, else {@code swim} while swimming (ADR 0071 D6), each only
 * when the definition names it; otherwise {@code walk} through vanilla's {@code applyWalk} (weighted by the walk
 * speed) and {@code idle} with the rest of the weight, so a standing mob plays idle fully and a walking mob walk
 * fully. Triggered animations ({@code attack}, {@code shoot}, {@code play_animation}) are applied on top through
 * their own {@link AnimationState}s. Vanilla adds every channel to the rest pose, as GeckoLib does.
 *
 * <p>Hands (ADR 0142 D6 as amended after B1000 CS13): the model is vanilla's {@link ArmedModel}, so vanilla's
 * {@code ItemInHandLayer} draws the held items; {@link #translateToHand} walks to the {@code hands} bone of that arm
 * ({@link HandChain}). While the mob aims ({@link MsmVanillaRenderState#aiming}) its {@code aim} animation plays when
 * the animation file has one; without it the hand bones take the fixed pose of {@link AimPose}, set last so it wins
 * over the loops.
 */
public class MsmVanillaModel extends EntityModel<MsmVanillaRenderState> implements ArmedModel<MsmVanillaRenderState> {
    /** {@code applyWalk}'s position scale: 1 plays the walk loop at real time at full walking speed. */
    static final float WALK_POS_SCALE = 1.0f;
    /** {@code applyWalk}'s speed scale: the walk weight is {@code min(walkAnimationSpeed × this, 1)}. */
    static final float WALK_SPEED_SCALE = 2.5f;

    /**
     * The animations a model plays; any may be {@code null} when the definition does not name it or the file lacks it.
     *
     * @param idle      the idle loop
     * @param walk      the walk loop
     * @param sit       the sitting loop
     * @param fly       the flying loop
     * @param swim      the swimming loop
     * @param triggered the triggerable animations in {@code DATA_ANIM} index order ({@code null} for a name the file
     *                  lacks)
     * @param aim       the loop named {@code aim} (ADR 0142 D6), played while aiming; {@code null} when the file has none
     */
    public record Animations(GeoAnimationBaker.Baked idle, GeoAnimationBaker.Baked walk, GeoAnimationBaker.Baked sit,
            GeoAnimationBaker.Baked fly, GeoAnimationBaker.Baked swim, List<GeoAnimationBaker.Baked> triggered,
            GeoAnimationBaker.Baked aim) {
        /** No animations at all. */
        public static final Animations NONE = new Animations(null, null, null, null, null, List.of(), null);

        /** Animations without an {@code aim} loop. */
        public Animations(GeoAnimationBaker.Baked idle, GeoAnimationBaker.Baked walk, GeoAnimationBaker.Baked sit,
                GeoAnimationBaker.Baked fly, GeoAnimationBaker.Baked swim, List<GeoAnimationBaker.Baked> triggered) {
            this(idle, walk, sit, fly, swim, triggered, null);
        }
    }

    private final ModelPart saddle;
    private final Animations animations;
    /** The right {@code hands} bone's chain, or {@code null}. */
    private final HandChain right;
    /** The left {@code hands} bone's chain, or {@code null}. */
    private final HandChain left;
    /** Every bone's part by name, for the GameTests and the walks. */
    private final Map<String, ModelPart> bones;

    /**
     * @param root       the baked model root ({@link GeoModelBaker.Baked#root()})
     * @param saddle     the {@code saddle_bone} part, or {@code null}
     * @param animations the baked animations
     */
    public MsmVanillaModel(ModelPart root, ModelPart saddle, Animations animations) {
        this(root, Map.of(), saddle, animations, null, null);
    }

    /**
     * @param root       the baked model root ({@link GeoModelBaker.Baked#root()})
     * @param bones      every bone's part by name ({@link GeoModelBaker.Baked#bones()})
     * @param saddle     the {@code saddle_bone} part, or {@code null}
     * @param animations the baked animations
     * @param right      the right hand bone's chain, or {@code null} without one
     * @param left       the left hand bone's chain, or {@code null} without one
     */
    public MsmVanillaModel(ModelPart root, Map<String, ModelPart> bones, ModelPart saddle, Animations animations,
            HandChain right, HandChain left) {
        super(root);
        this.bones = Map.copyOf(bones);
        this.saddle = saddle;
        this.animations = animations;
        this.right = right;
        this.left = left;
    }

    /** A model that draws nothing, for missing or broken files. */
    public static MsmVanillaModel empty() {
        return new MsmVanillaModel(new ModelPart(List.of(), java.util.Map.of()), null, Animations.NONE);
    }

    public Animations animations() {
        return animations;
    }

    /** The part of a bone, or {@code null} when the geometry has none of that name. */
    public ModelPart bone(String name) {
        return bones.get(name);
    }

    /** The hand bone's chain of {@code arm}, or {@code null} when the model has no such hand bone. */
    public HandChain hand(HumanoidArm arm) {
        return arm == HumanoidArm.RIGHT ? right : left;
    }

    /**
     * {@link ArmedModel}: poses {@code poseStack} at the arm's hand bone for vanilla's {@code ItemInHandLayer}. The model
     * is set up for {@code state} first, because a layer may draw before the deferred model draw poses the parts; an arm
     * without a hand bone draws nothing (the renderer clears its item).
     */
    @Override
    public void translateToHand(MsmVanillaRenderState state, HumanoidArm arm, PoseStack poseStack) {
        HandChain chain = hand(arm);
        if (chain == null) {
            return;
        }
        setupAnim(state);
        chain.translateToBone(poseStack);
    }

    @Override
    public void setupAnim(MsmVanillaRenderState state) {
        super.setupAnim(state);
        if (saddle != null) {
            saddle.visible = state.saddled;
        }
        float age = state.ageInTicks;
        long millis = (long) (age * 50f);
        GeoAnimationBaker.Baked main = mainLoop(state);
        if (main != null) {
            main.animation().apply(millis, 1f);
        } else {
            float walkWeight = 0f;
            if (animations.walk() != null) {
                walkWeight = Math.min(state.walkAnimationSpeed * WALK_SPEED_SCALE, 1f);
                animations.walk().animation().applyWalk(state.walkAnimationPos, state.walkAnimationSpeed,
                        WALK_POS_SCALE, WALK_SPEED_SCALE);
            }
            if (animations.idle() != null && walkWeight < 1f) {
                animations.idle().animation().apply(millis, 1f - walkWeight);
            }
        }
        List<GeoAnimationBaker.Baked> triggered = animations.triggered();
        for (int i = 0; i < triggered.size() && i < state.triggered.length; i++) {
            GeoAnimationBaker.Baked clip = triggered.get(i);
            AnimationState animationState = state.triggered[i];
            if (clip != null && animationState != null && animationState.isStarted()
                    && !clip.ended(animationState.getTimeInMillis(age))) {
                clip.animation().apply(animationState, age);
            }
        }
        if (state.aiming) {
            aim(state, millis);
        }
    }

    /**
     * While aiming: the {@code aim} loop when the file has one, else the fixed pose ({@link AimPose}) on the hand bones,
     * from the head's pitch and yaw (the render state's {@code xRot} and {@code yRot}, in degrees).
     */
    private void aim(MsmVanillaRenderState state, long millis) {
        if (animations.aim() != null) {
            animations.aim().animation().apply(millis, 1f);
            return;
        }
        float pitch = state.xRot * Mth.DEG_TO_RAD;
        float yaw = state.yRot * Mth.DEG_TO_RAD;
        if (right != null) {
            float[] r = AimPose.right(pitch, yaw);
            right.bone().setRotation(r[0], r[1], r[2]);
        }
        if (left != null) {
            float[] l = AimPose.left(pitch, yaw);
            left.bone().setRotation(l[0], l[1], l[2]);
        }
    }

    /** The state loop that replaces idle and walk this frame (ADR 0071 D6 order), or {@code null}. */
    GeoAnimationBaker.Baked mainLoop(MsmVanillaRenderState state) {
        if (state.sitting && animations.sit() != null) {
            return animations.sit();
        }
        if (state.flying && animations.fly() != null) {
            return animations.fly();
        }
        if (state.swimming && animations.swim() != null) {
            return animations.swim();
        }
        return null;
    }
}
