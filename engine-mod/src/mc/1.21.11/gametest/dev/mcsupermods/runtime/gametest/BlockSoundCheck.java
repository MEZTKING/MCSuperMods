package dev.mcsupermods.runtime.gametest;

import net.minecraft.resources.Identifier;
import net.minecraft.world.level.LevelReader;
import net.minecraft.world.level.block.SoundType;
import net.minecraft.world.level.block.state.BlockState;

/**
 * Version seam for the runtime GameTests (ADR 0038 D2): whether a block state sounds like an mcdoc {@code sound_type}.
 * 1.21.11, as 26.3 (checked with {@code javap}, 2026-12-16): compares {@code getSoundType()} with the vanilla
 * {@link SoundType} constant of the same name.
 * Knows only the sound types the tests use.
 */
final class BlockSoundCheck {
    private BlockSoundCheck() {}

    static boolean hasSound(BlockState state, String msmSoundType) {
        return state.getSoundType() == soundType(msmSoundType);
    }

    /** The sound event a block state plays when placed. */
    static Identifier placeSound(LevelReader level, BlockState state) {
        return state.getSoundType().getPlaceSound().location();
    }

    private static SoundType soundType(String msmSoundType) {
        return switch (msmSoundType) {
            case "stone" -> SoundType.STONE;
            case "amethyst" -> SoundType.AMETHYST;
            case "glow_lichen" -> SoundType.GLOW_LICHEN;
            default -> throw new IllegalArgumentException("No test mapping for sound_type " + msmSoundType);
        };
    }
}
