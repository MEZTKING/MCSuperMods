package dev.mcsupermods.runtime.registry;

import net.minecraft.world.level.material.PushReaction;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): the {@link PushReaction} constants the block families use, whose names differ
 * between versions. 1.21.11: 26.x's {@code POPPED} is {@code DESTROY} and {@code IMMOVEABLE} is {@code BLOCK} (checked
 * with {@code javap}, 2026-12-16).
 */
public final class PushReactions {
    private PushReactions() {}

    /** A piston breaks the block and it drops. */
    public static final PushReaction POPPED = PushReaction.DESTROY;

    /** A piston cannot move the block. */
    public static final PushReaction IMMOVEABLE = PushReaction.BLOCK;
}
