package dev.mcsupermods.runtime.registry;

import net.minecraft.world.level.block.LevelEvent;

/**
 * Version seam (ADR 0038 D2, ADR 0158 D8): the {@link LevelEvent} numbers whose names differ between versions.
 * 1.21.11: waxing is {@code PARTICLES_AND_SOUND_WAX_ON}, the same number as 26.x's {@code PARTICLES_WAX_ON} (checked
 * with {@code javap}, 2026-12-16).
 */
public final class LevelEvents {
    private LevelEvents() {}

    /** Vanilla's waxing particles and sound (3003 on every version). */
    public static final int WAX_ON = LevelEvent.PARTICLES_AND_SOUND_WAX_ON;
}
