package dev.mcsupermods.runtime.gametest;

import net.minecraft.core.Holder;
import net.minecraft.core.HolderGetter;
import net.minecraft.world.level.biome.Biome;
import net.minecraft.world.level.biome.BiomeSource;
import net.minecraft.world.level.biome.Climate;
import net.minecraft.world.level.levelgen.NoiseGeneratorSettings;
import net.minecraft.world.level.levelgen.RandomState;
import net.minecraft.world.level.levelgen.synth.NormalNoise;

/**
 * Version seam for the runtime GameTests (ADR 0038 D2): vanilla's climate sampler for a noise
 * settings entry and a seed, so {@code MsmDevBiomeListsGameTest} can write the biome cells the game
 * itself picks (B592's end-to-end check of the live preview). 1.21.11 (checked with {@code javap}, 2026-12-16):
 * {@code RandomState.create(settings, noises, seed)} and its {@code sampler()}; a biome source resolves with a sampler.
 */
final class ClimateReference {
    private ClimateReference() {}

    static Climate.Sampler sampler(HolderGetter<NormalNoise.NoiseParameters> noises, long seed, NoiseGeneratorSettings settings) {
        return RandomState.create(settings, noises, seed).sampler();
    }

    /** The biome {@code source} itself gives at the quart position, with the level's own random state. */
    static Holder<Biome> levelBiome(BiomeSource source, RandomState state, int qx, int qy, int qz) {
        return source.getNoiseBiome(qx, qy, qz, state.sampler());
    }
}
