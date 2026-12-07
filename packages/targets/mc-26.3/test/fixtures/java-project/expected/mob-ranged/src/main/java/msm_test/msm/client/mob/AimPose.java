// Copied by MCSuperMods from its runtime (msm_runtime 1.5.23; MIT licence, see LICENSE-NOTES.md).
package msm_test.msm.client.mob;

/**
 * The fixed aiming pose (ADR 0142 D6 as amended after B1000 CS16): the rotation, in radians, the runtime's own renderer
 * gives a mob's hand bones while it charges a bow or crossbow and its animation file has no {@code aim} animation.
 * Vanilla's bow-and-arrow arms as observed on the skeleton, the same on 26.3 and 26.4 and the same aggressive or not:
 * the arms follow the head, so x is the head's pitch plus an offset and y the head's yaw plus an offset; z is the idle
 * sway at age 0. Crossbows use the same numbers (ADR 0142 "Choices the orchestrator took" 3).
 *
 * <p>The offsets equal {@code TargetFacts.client.heldItems.aimPose} of both targets ({@code packages/targets}); this
 * class is the runtime's copy, kept pure so a JUnit test checks it against the spike's table.
 */
public final class AimPose {
    private AimPose() {}

    /** The right arm's x offset on the head's pitch: -π/2, the arm held straight forward. */
    public static final float RIGHT_X = (float) (-Math.PI / 2);
    /** The right arm's y offset on the head's yaw. */
    public static final float RIGHT_Y = -0.1f;
    /** The right arm's z rotation. */
    public static final float RIGHT_Z = 0.1f;
    /** The left arm's x offset on the head's pitch: -π/2, as the right. */
    public static final float LEFT_X = (float) (-Math.PI / 2);
    /** The left arm's y offset on the head's yaw: the arm reaches across to the string. */
    public static final float LEFT_Y = 0.5f;
    /** The left arm's z rotation. */
    public static final float LEFT_Z = -0.1f;

    /**
     * The right arm's rotation for a head pitch and yaw in radians, as {@code {x, y, z}}.
     *
     * @param pitch the head's pitch (the render state's {@code xRot} in radians)
     * @param yaw   the head's yaw relative to the body (the render state's {@code yRot} in radians)
     */
    public static float[] right(float pitch, float yaw) {
        return new float[] {RIGHT_X + pitch, RIGHT_Y + yaw, RIGHT_Z};
    }

    /** The left arm's rotation for a head pitch and yaw in radians, as {@code {x, y, z}}. */
    public static float[] left(float pitch, float yaw) {
        return new float[] {LEFT_X + pitch, LEFT_Y + yaw, LEFT_Z};
    }
}
