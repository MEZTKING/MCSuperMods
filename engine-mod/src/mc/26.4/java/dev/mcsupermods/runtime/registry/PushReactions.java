package dev.mcsupermods.runtime.registry;

import net.minecraft.world.level.material.PushReaction;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): the {@link PushReaction} constants the block families use, whose names differ
 * between versions. 26.x: {@code POPPED} (a piston breaks the block and it drops) and {@code IMMOVEABLE} (a piston
 * cannot move it).
 */
public final class PushReactions {
    private PushReactions() {}

    /** A piston breaks the block and it drops. */
    public static final PushReaction POPPED = PushReaction.POPPED;

    /** A piston cannot move the block. */
    public static final PushReaction IMMOVEABLE = PushReaction.IMMOVEABLE;
}
