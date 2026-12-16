package dev.mcsupermods.runtime.events;

import net.minecraft.world.entity.Entity;

/**
 * Version seam (ADR 0038 D2, ADR 0052, ADR 0158 D8): the flag that makes the server send an entity's new motion to its
 * clients, renamed between versions. 26.x: {@code syncVelocity}.
 */
public final class MotionSync {
    private MotionSync() {}

    /** Sends {@code entity}'s motion to its clients on the next update ({@link Motion} also sets {@code needsSync}). */
    public static void mark(Entity entity) {
        entity.syncVelocity = true;
    }
}
