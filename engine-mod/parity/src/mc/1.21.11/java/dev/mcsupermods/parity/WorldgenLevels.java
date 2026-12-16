package dev.mcsupermods.parity;

import java.io.IOException;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.function.Predicate;
import net.minecraft.core.Holder;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.util.Util;
import net.minecraft.world.level.ChunkPos;
import net.minecraft.world.RandomSequences;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.biome.Biome;
import net.minecraft.world.level.biome.FixedBiomeSource;
import net.minecraft.world.level.biome.BiomeManager;
import net.minecraft.world.level.chunk.ChunkAccess;
import net.minecraft.world.level.chunk.ChunkGenerator;
import net.minecraft.world.level.chunk.ProtoChunk;
import net.minecraft.world.level.chunk.UpgradeData;
import net.minecraft.world.level.chunk.status.ChunkStatus;
import net.minecraft.world.level.dimension.LevelStem;
import net.minecraft.world.level.levelgen.Aquifer;
import net.minecraft.world.level.levelgen.Beardifier;
import net.minecraft.world.level.levelgen.NoiseBasedChunkGenerator;
import net.minecraft.world.level.levelgen.NoiseChunk;
import net.minecraft.world.level.levelgen.NoiseGeneratorSettings;
import net.minecraft.world.level.levelgen.RandomState;
import net.minecraft.world.level.levelgen.structure.Structure;
import net.minecraft.world.level.levelgen.structure.StructureStart;
import net.minecraft.world.level.levelgen.blending.Blender;
import net.minecraft.world.level.storage.LevelStorageSource;
import net.minecraft.world.level.storage.ServerLevelData;

/**
 * Version seam for {@link WorldgenParityTest} (ADR 0038 D2): a level of one fixture dimension with a seed of its own,
 * and the biome step of a single chunk. Only vanilla's own constructors and methods are called; the level reports the
 * test's seed through {@link ServerLevel#getSeed()}, which the level's chunk source reads while the level is built.
 * 1.21.11: the level constructor takes the debug flag, the biome zoom seed and a level's own random sequences; the biome step takes the random state, an
 * empty blender and the level's structure manager, and a chunk's {@code getNoiseBiome} reads a quart cell.
 */
final class WorldgenLevels {
    private WorldgenLevels() {}

    /** The seed the level being built reports; read during the constructor, before any field is set. */
    private static final ThreadLocal<Long> PENDING_SEED = new ThreadLocal<>();

    static ServerLevel create(
            MinecraftServer server,
            LevelStorageSource.LevelStorageAccess storage,
            ServerLevelData levelData,
            ResourceKey<Level> key,
            LevelStem stem,
            long seed) {
        PENDING_SEED.set(seed);
        try {
            return new Seeded(server, storage, levelData, key, stem, seed);
        } finally {
            PENDING_SEED.remove();
        }
    }

    /** The biome a chunk stored for a quart cell (absolute quart coordinates). */
    static Holder<Biome> stored(ChunkAccess chunk, int qx, int qy, int qz) {
        return chunk.getNoiseBiome(qx, qy, qz);
    }

    /**
     * A fresh chunk of {@code level} at {@code (chunkX, chunkZ)} after the generator's own biome step alone, without
     * the chunks around it that the level would make first. The test checks it against the level's own chunks.
     */
    static ChunkAccess biomeChunk(ServerLevel level, int chunkX, int chunkZ) {
        ChunkGenerator generator = level.getChunkSource().getGenerator();
        RandomState random = level.getChunkSource().randomState();
        ProtoChunk chunk = new ProtoChunk(new ChunkPos(chunkX, chunkZ), UpgradeData.EMPTY, level,
                level.palettedContainerFactory(), null);
        // 1.21.11 (B1383): the biome step makes the chunk's noise chunk with a beardifier of the structures around it,
        // which it asks the level for (the chunk source's main-thread queue, so a join() on the server thread never
        // returns, and running that queue makes the structure starts of 17 by 17 chunks for every chunk). Biomes read
        // only the climate noise, so the chunk gets its noise chunk first, with the empty beardifier and the sea's
        // fluid everywhere; the step then uses it as it is.
        if (generator instanceof NoiseBasedChunkGenerator noise) {
            NoiseGeneratorSettings settings = noise.generatorSettings().value();
            Aquifer.FluidStatus sea = new Aquifer.FluidStatus(settings.seaLevel(), settings.defaultFluid());
            chunk.getOrCreateNoiseChunk(c -> NoiseChunk.forChunk(c, random, Beardifier.EMPTY,
                    settings, (x, y, z) -> sea, Blender.empty()));
        }
        CompletableFuture<ChunkAccess> biomes =
                generator.createBiomes(random, Blender.empty(), level.structureManager(), chunk);
        ChunkAccess filled = biomes.join();
        chunk.setPersistedStatus(ChunkStatus.BIOMES);
        return filled;
    }

    /**
     * Closes a level made by {@link #create} (B928) so that nothing keeps it on the heap. A level that makes chunks
     * queues work on the server's own task queue (the structure check's note of each chunk's structure starts, a
     * {@code TickTask} holding the level); a test runs inside one server tick, so the queue is not run until the test
     * ends and every level the test made stays reachable from it with all its chunk holders (B920's leak, about 26 MB
     * a level of 108 terrain chunks here). The queue is run first, through the server's own {@code managedBlock},
     * which runs every queued task while it blocks; then the level's own {@code close()} saves its chunks and closes
     * its storage. Call on the server thread.
     */
    static void close(ServerLevel level) {
        MinecraftServer server = level.getServer();
        server.managedBlock(() -> server.getPendingTasksCount() == 0);
        try {
            level.close();
        } catch (IOException e) {
            throw new IllegalStateException("closing the level " + level.dimension().identifier(), e);
        }
        server.managedBlock(() -> server.getPendingTasksCount() == 0);
    }

    /**
     * The twin of a noise stem (B1041, B1030 S24): the same dimension type and noise settings over one fixed biome that
     * has no carvers, so a level made of it at the same seed has the same noise, aquifers and surface as the stem's own
     * level but carves nothing. The cells whose class differs between a chunk of the two levels at the {@code terrain}
     * status are the cells the carvers changed. Only vanilla's own constructors are called.
     */
    static LevelStem twin(LevelStem stem, Holder<Biome> uncarved) {
        if (!(stem.generator() instanceof NoiseBasedChunkGenerator noise)) {
            throw new IllegalArgumentException("a twin needs a noise generator, not " + stem.generator());
        }
        return new LevelStem(stem.type(), new NoiseBasedChunkGenerator(new FixedBiomeSource(uncarved),
                noise.generatorSettings()));
    }

    /**
     * One structure start made as a chunk's structure step makes it (B928, the World designer's village check), for
     * a world seed and chunk of the caller's choosing, with {@code biomes} as the structure's biome check; {@code null}
     * when the structure makes none there. Only vanilla's own methods are called.
     */
    static StructureStart start(Holder<Structure> structure, ServerLevel level, long seed, ChunkPos chunk,
            Predicate<Holder<Biome>> biomes) {
        ChunkGenerator generator = level.getChunkSource().getGenerator();
        RandomState random = level.getChunkSource().randomState();
        StructureStart start = structure.value().generate(structure, level.dimension(), level.registryAccess(),
                generator, generator.getBiomeSource(), random, level.getStructureManager(), seed, chunk, 0, level, biomes);
        return start == null || start.getPieces().isEmpty() ? null : start;
    }

    private static final class Seeded extends ServerLevel {
        private final long seed;

        Seeded(
                MinecraftServer server,
                LevelStorageSource.LevelStorageAccess storage,
                ServerLevelData levelData,
                ResourceKey<Level> key,
                LevelStem stem,
                long seed) {
            super(server, Util.backgroundExecutor(), storage, levelData, key, stem, false,
                    BiomeManager.obfuscateSeed(seed), List.of(), false, new RandomSequences());
            this.seed = seed;
        }

        @Override
        public long getSeed() {
            Long pending = PENDING_SEED.get();
            return pending != null ? pending : seed;
        }
    }
}
