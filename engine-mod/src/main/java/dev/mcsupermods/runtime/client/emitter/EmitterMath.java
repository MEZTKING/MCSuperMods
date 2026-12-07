package dev.mcsupermods.runtime.client.emitter;

/**
 * The pure numbers of particle emitters (ADR 0142 D8 as amended after the spike B1000, CS20): how many particles an
 * emitter spawns on a tick, the cap shared by every emitter of a client, and where a model bone sits in the world.
 */
public final class EmitterMath {
    /**
     * The most emitter particles a client spawns in one tick (vetoable; B1000 CS20 halved 500), equal to
     * {@code ClientFacts.emitters.maxPerTick} on both targets.
     */
    public static final int MAX_PER_TICK = 250;

    private EmitterMath() {}

    /**
     * Particles an emitter of {@code rate} a tick spawns on tick {@code tick}: over any run of ticks the total is the
     * rate times their number, rounded down at each end, so 0.05 gives one every 20 ticks and 2.5 gives 2 and 3 in turn.
     * {@code tick} carries each source's own offset, so sources of the same rate do not all spawn on the same tick.
     */
    public static int countAt(float rate, long tick) {
        if (!(rate > 0f)) {
            return 0;
        }
        return (int) (Math.floor((tick + 1) * (double) rate) - Math.floor(tick * (double) rate));
    }

    /**
     * Shares {@code cap} among {@code requested} counts in their order (the nearest source first): each gets what it
     * asks while any is left. The result has the same length; its sum is the smaller of the requests' sum and the cap.
     */
    public static int[] allot(int[] requested, int cap) {
        int[] out = new int[requested.length];
        int left = Math.max(0, cap);
        for (int i = 0; i < requested.length && left > 0; i++) {
            int n = Math.min(Math.max(0, requested[i]), left);
            out[i] = n;
            left -= n;
        }
        return out;
    }

    /**
     * Where a model point sits from the entity's feet, in blocks and world axes: {@code x}, {@code y}, {@code z} in Java
     * model space (model pixels, y down, the feet at y 24, the front towards -z; {@code GeoMesh}), for an entity turned
     * to {@code bodyYaw} degrees (0 faces +z) and drawn {@code scale} times its model size, as the runtime's renderer
     * places its model in the world. Rest pose: the bone's animation is not followed.
     *
     * @return {@code {x, y, z}}
     */
    public static double[] modelPoint(double x, double y, double z, float bodyYaw, float scale) {
        double lx = -x / 16.0 * scale;
        double ly = (24.0 - y) / 16.0 * scale;
        double lz = z / 16.0 * scale;
        double theta = Math.toRadians(180.0 - bodyYaw);
        double cos = Math.cos(theta);
        double sin = Math.sin(theta);
        return new double[] {lx * cos + lz * sin, ly, -lx * sin + lz * cos};
    }

    /**
     * A point of an entity's own frame turned to {@code yaw} degrees, in world axes: {@code right} blocks to its right,
     * {@code up} blocks up and {@code forward} blocks ahead.
     *
     * @return {@code {x, y, z}}
     */
    public static double[] bodyPoint(double right, double up, double forward, float yaw) {
        double rad = Math.toRadians(yaw);
        double sin = Math.sin(rad);
        double cos = Math.cos(rad);
        // Ahead is (-sin, 0, cos); the entity's right is (-cos, 0, -sin).
        return new double[] {-sin * forward - cos * right, up, cos * forward - sin * right};
    }

    /**
     * {@code offset} (from the entity's feet) mirrored across the vertical plane through the entity's facing at
     * {@code yaw} degrees: the other hand's place from one hand's.
     *
     * @return {@code {x, y, z}}
     */
    public static double[] mirror(double x, double y, double z, float yaw) {
        double rad = Math.toRadians(yaw);
        double rx = -Math.cos(rad);
        double rz = -Math.sin(rad);
        double along = x * rx + z * rz;
        return new double[] {x - 2 * along * rx, y, z - 2 * along * rz};
    }
}
