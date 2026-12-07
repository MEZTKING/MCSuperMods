package dev.mcsupermods.runtime.client.vanilla;

import net.minecraft.client.renderer.entity.state.ArmedEntityRenderState;
import net.minecraft.client.renderer.entity.state.LivingEntityRenderState;
import net.minecraft.resources.Identifier;
import net.minecraft.world.entity.AnimationState;

/**
 * What {@link MsmVanillaModel} needs of one runtime mob for one frame (ADR 0072 D2), filled by
 * {@link MsmVanillaRenderer#extractRenderState}. Walk position and speed, {@code ageScale} (the baby scale) and
 * {@code isBaby} come from vanilla's {@link LivingEntityRenderState}. Since ADR 0142 D6 it is an
 * {@link ArmedEntityRenderState}, so vanilla's {@code ItemInHandLayer} draws the hands' items (filled only for a model
 * with {@code hands}).
 */
public class MsmVanillaRenderState extends ArmedEntityRenderState {
    /** The full texture path ({@code ns:textures/....png}): the variant's texture, else {@code msm:animated_model}'s. */
    public Identifier texture;
    /** A tamed animal in its sitting pose. */
    public boolean sitting;
    /** A {@code fly} mob in the air and moving. */
    public boolean flying;
    /** In water and moving. */
    public boolean swimming;
    /** The saddle slot holds an item ({@code saddle_bone} is drawn). */
    public boolean saddled;
    /**
     * The mob's triggered animation states, one per triggerable name in {@code DATA_ANIM} index order (shared with
     * the renderer's per-entity record, read only by the model); empty when none has started.
     */
    public AnimationState[] triggered = new AnimationState[0];
    /**
     * The model drawn this frame (ADR 0142 D7): the current variant's own geometry or animations, else the mob's; never
     * {@code null} once extracted.
     */
    public MsmVanillaModel model;
    /**
     * Charging a bow or crossbow (ADR 0142 D6): using the main-hand item while it is a launcher. The model plays its
     * {@code aim} animation, or the fixed aim pose without one.
     */
    public boolean aiming;
}
