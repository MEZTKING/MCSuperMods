package dev.mcsupermods.runtime.registry;

import net.minecraft.core.Holder;
import net.minecraft.sounds.SoundEvent;

/**
 * A vanilla sound event as a {@link SoundEvent}, whichever form the version's {@code SoundEvents} constant has: 26.x
 * holds more of them as {@link Holder}s than 1.21.11 does ({@code AXE_STRIP}, {@code AXE_WAX_OFF}). Java picks the
 * overload by the constant's type on each version, so the shared code names neither form (ADR 0158 D8; no seam needed).
 */
public final class SoundValues {
    private SoundValues() {}

    /** The sound event a holder holds. */
    public static SoundEvent of(Holder<SoundEvent> sound) {
        return sound.value();
    }

    /** The sound event itself. */
    public static SoundEvent of(SoundEvent sound) {
        return sound;
    }
}
