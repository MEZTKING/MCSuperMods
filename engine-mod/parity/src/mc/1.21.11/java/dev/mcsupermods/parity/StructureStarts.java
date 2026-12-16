package dev.mcsupermods.parity;

import java.util.Set;
import net.minecraft.core.Holder;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.level.ChunkPos;
import net.minecraft.world.level.chunk.ChunkGenerator;
import net.minecraft.world.level.levelgen.RandomState;
import net.minecraft.world.level.levelgen.structure.Structure;
import net.minecraft.world.level.levelgen.structure.StructureStart;

/**
 * Version seam for {@link StructuresParityTest} (ADR 0038 D2): one structure start made the way a chunk's structure
 * step makes it, for a world seed and a chunk of the caller's choosing, over the level's own generator, random state
 * and template manager. Every biome is accepted (the fixture's structures name an empty biome tag so that they never
 * start in a world by themselves). Only vanilla's own methods are called. 1.21.11: `Structure.generate` takes no climate sampler (the random state's own) and the start's reference count (0, as a fresh start has) before the height accessor.
 */
final class StructureStarts {
    /**
     * The processor lists this version's fixture leaves out (B1383b): their rule tests {@code all_of}, {@code any_of}
     * and {@code height_match} are not in 1.21.11's {@code rule_test} registry, so MSM's 1.21.11 converter refuses
     * them and {@code fixtures/structures-parity/lower.ts} leaves the lists, their pools, structures and sets out of
     * {@code lowered/mc-1.21.11}.
     */
    static final Set<String> LEFT_OUT_LISTS = Set.of("rule_allof", "rule_anyof", "rule_height");

    private StructureStarts() {}

    /** The start, or {@code null} when the structure made none at this chunk. */
    static StructureStart generate(Holder<Structure> structure, ServerLevel level, long seed, ChunkPos chunk) {
        ChunkGenerator generator = level.getChunkSource().getGenerator();
        RandomState random = level.getChunkSource().randomState();
        StructureStart start = structure.value().generate(structure, level.dimension(), level.registryAccess(),
                generator, generator.getBiomeSource(), random,
                level.getStructureManager(),
                seed, chunk, 0, level, biome -> true);
        return start == null || start.getPieces().isEmpty() ? null : start;
    }
}
