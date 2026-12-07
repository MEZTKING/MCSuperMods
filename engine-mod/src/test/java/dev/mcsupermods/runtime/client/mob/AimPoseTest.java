package dev.mcsupermods.runtime.client.mob;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

/**
 * {@link AimPose} against B1000 CS16's table (vanilla's skeleton posed for the bow and arrow at age 0, the same on both
 * versions; {@code docs/reference/spikes/b1000/README.md}): each row's head yaw and pitch, in degrees, to both arms'
 * rotations in radians, within 1e-4.
 */
class AimPoseTest {
    private static final double EPS = 1.0e-4;

    private static void row(double yawDegrees, double pitchDegrees, double[] right, double[] left) {
        float yaw = (float) Math.toRadians(yawDegrees);
        float pitch = (float) Math.toRadians(pitchDegrees);
        float[] r = AimPose.right(pitch, yaw);
        float[] l = AimPose.left(pitch, yaw);
        String at = "yaw " + yawDegrees + ", pitch " + pitchDegrees;
        for (int i = 0; i < 3; i++) {
            assertEquals(right[i], r[i], EPS, "right arm axis " + i + " at " + at);
            assertEquals(left[i], l[i], EPS, "left arm axis " + i + " at " + at);
        }
    }

    @Test
    void straightAhead() {
        row(0, 0, new double[] {-1.5708, -0.1, 0.1}, new double[] {-1.5708, 0.5, -0.1});
    }

    @Test
    void headTurned() {
        row(30, 0, new double[] {-1.5708, 0.4236, 0.1}, new double[] {-1.5708, 1.0236, -0.1});
    }

    @Test
    void lookingUp() {
        row(0, -20, new double[] {-1.9199, -0.1, 0.1}, new double[] {-1.9199, 0.5, -0.1});
    }

    @Test
    void turnedAndLookingDown() {
        row(-45, 25, new double[] {-1.1345, -0.8854, 0.1}, new double[] {-1.1345, -0.2854, -0.1});
    }
}
