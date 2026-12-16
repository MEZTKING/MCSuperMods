package dev.mcsupermods.runtime.registry;

import net.minecraft.world.level.block.LevelEvent;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): the {@link LevelEvent} numbers whose names differ between versions.
 * 26.x: waxing is {@code PARTICLES_WAX_ON}.
 */
public final class LevelEvents {
    private LevelEvents() {}

    /** Vanilla's waxing particles and sound (3003 on every version). */
    public static final int WAX_ON = LevelEvent.PARTICLES_WAX_ON;
}
