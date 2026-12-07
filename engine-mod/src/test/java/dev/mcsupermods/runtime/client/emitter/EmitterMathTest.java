package dev.mcsupermods.runtime.client.emitter;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Arrays;
import org.junit.jupiter.api.Test;

/** The pure numbers of particle emitters (ADR 0142 D8 as amended after B1000 CS20). */
class EmitterMathTest {
    private static int total(float rate, long from, int ticks) {
        int n = 0;
        for (long t = from; t < from + ticks; t++) {
            n += EmitterMath.countAt(rate, t);
        }
        return n;
    }

    @Test
    void theCapIsTheFactsNumber() {
        assertEquals(250, EmitterMath.MAX_PER_TICK);
    }

    @Test
    void ratesAddUpOverTime() {
        assertEquals(1, total(0.05f, 0, 20));
        assertEquals(5, total(0.05f, 7, 100));
        assertEquals(30, total(1f, 0, 30));
        assertEquals(50, total(2.5f, 3, 20));
        assertEquals(400, total(20f, 0, 20));
        for (long t = 0; t < 40; t++) {
            int n = EmitterMath.countAt(2.5f, t);
            assertTrue(n == 2 || n == 3, "2.5 a tick gives 2 or 3, not " + n);
            assertTrue(EmitterMath.countAt(0.05f, t) <= 1);
        }
    }

    @Test
    void aSlowRateSpawnsOnceASecondAndOffsetsSpreadIt() {
        int first = -1;
        int second = -1;
        for (int t = 0; t < 20; t++) {
            if (EmitterMath.countAt(0.05f, t) == 1) {
                first = t;
            }
            if (EmitterMath.countAt(0.05f, t + 31) == 1) {
                second = t;
            }
        }
        assertTrue(first >= 0 && second >= 0 && first != second, first + " " + second);
    }

    @Test
    void zeroOrNoRateSpawnsNothing() {
        assertEquals(0, EmitterMath.countAt(0f, 5));
        assertEquals(0, EmitterMath.countAt(Float.NaN, 5));
    }

    @Test
    void theCapGoesToTheFirstSources() {
        assertArrayEquals(new int[] {80, 80, 80, 10, 0}, EmitterMath.allot(new int[] {80, 80, 80, 80, 80}, 250));
        assertArrayEquals(new int[] {3, 4, 5}, EmitterMath.allot(new int[] {3, 4, 5}, 250));
        assertArrayEquals(new int[] {0, 0}, EmitterMath.allot(new int[] {3, 4}, 0));
        int[] many = new int[400];
        Arrays.fill(many, 20);
        assertEquals(250, Arrays.stream(EmitterMath.allot(many, EmitterMath.MAX_PER_TICK)).sum());
    }

    @Test
    void aModelPointFollowsTheBody() {
        // A point 8 pixels in front of the feet (Java model -z), 16 pixels up (y 8), facing south (yaw 0): ahead is +z.
        double[] south = EmitterMath.modelPoint(0, 8, -8, 0f, 1f);
        assertArrayEquals(new double[] {0, 1, 0.5}, south, 1e-9);
        // Facing west (yaw 90): ahead is -x.
        assertArrayEquals(new double[] {-0.5, 1, 0}, EmitterMath.modelPoint(0, 8, -8, 90f, 1f), 1e-9);
        // A right arm (Java model -x) facing south sits to the west, the mob's right.
        assertArrayEquals(new double[] {-5 / 16.0, 0, 0}, EmitterMath.modelPoint(-5, 24, 0, 0f, 1f), 1e-9);
        // Twice the size, twice as far.
        assertArrayEquals(new double[] {0, 2, 1}, EmitterMath.modelPoint(0, 8, -8, 0f, 2f), 1e-9);
    }

    @Test
    void bodyPointsAndTheOtherHand() {
        assertArrayEquals(new double[] {-0.5, 1, 2}, EmitterMath.bodyPoint(0.5, 1, 2, 0f), 1e-9);
        assertArrayEquals(new double[] {-2, 1, -0.5}, EmitterMath.bodyPoint(0.5, 1, 2, 90f), 1e-9);
        // The rope hold of B1000 CS20, first person, yaw 0: (-0.39, 1.02, 0.30); the other hand mirrors x.
        assertArrayEquals(new double[] {0.39, 1.02, 0.30}, EmitterMath.mirror(-0.39, 1.02, 0.30, 0f), 1e-9);
        // Yaw 90 (facing -x): (-0.30, 1.02, -0.39) mirrors z.
        assertArrayEquals(new double[] {-0.30, 1.02, 0.39}, EmitterMath.mirror(-0.30, 1.02, -0.39, 90f), 1e-9);
    }
}
