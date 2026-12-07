package dev.mcsupermods.parity;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.mojang.serialization.JsonOps;
import java.io.IOException;
import java.io.Reader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Holder;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.core.registries.Registries;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.nbt.CompoundTag;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.RegistryOps;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.level.biome.Biome;
import net.minecraft.world.level.biome.Climate;
import net.minecraft.world.level.biome.MultiNoiseBiomeSource;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.chunk.ChunkAccess;
import net.minecraft.world.level.chunk.ChunkGenerator;
import net.minecraft.world.level.chunk.ProtoChunk;
import net.minecraft.world.level.chunk.status.ChunkStatus;
import net.minecraft.world.level.dimension.LevelStem;
import net.minecraft.world.level.levelgen.RandomState;
import net.minecraft.world.level.levelgen.WorldDimensions;
import net.minecraft.world.level.levelgen.densityfunction.SamplerContext;
import net.minecraft.world.level.levelgen.feature.EndSpikeFeature;
import net.minecraft.world.level.levelgen.presets.WorldPreset;
import net.minecraft.world.level.storage.DerivedLevelData;
import net.minecraft.world.level.storage.LevelStorageSource;

/**
 * B1030 spike (throwaway, never committed under engine-mod): measures the spike's World Types and dimensions on the
 * real game through the {@link WorldgenLevels} seam of ADR 0119. A jobs file ({@code B1030_JOBS}) names one job a
 * line, {@code <action> <source>}, where the source is {@code p:<preset id>#<stem>} (a stem of a World Type) or
 * {@code d:<dimension id>} (a dimension file); each job writes {@code B1030_OUT/<n>-<action>.json}. Actions:
 * {@code nether} (S15 to S17, S23, S24's Nether), {@code end} (S19, S20, S23), {@code carvers} (S24, S26),
 * {@code strip} (S25's neighbour reading), {@code heights} (S28) and {@code sweep} (S29). The analysis is
 * {@code analyse.py}; only vanilla's own constructors and methods are called.
 */
public class B1030SpikeTest {
    static final long[] SEEDS = {0L, 12345L, -7046235981325167892L};
    static final int[][] CLUSTERS = {{-40, -40}, {40, -40}, {-40, 40}, {40, 40}};

    @GameTest(maxTicks = 20)
    public void measures(GameTestHelper helper) throws IOException {
        String jobs = System.getenv("B1030_JOBS");
        String out = System.getenv("B1030_OUT");
        if (jobs == null || jobs.isBlank() || out == null || out.isBlank()) {
            helper.succeed();
            return;
        }
        MinecraftServer server = helper.getLevel().getServer();
        Path dir = Files.createTempDirectory("msm-b1030");
        int n = 0;
        try (LevelStorageSource.LevelStorageAccess storage = LevelStorageSource.createDefault(dir).createAccess("w")) {
            for (String line : Files.readAllLines(Path.of(jobs))) {
                line = line.strip();
                if (line.isEmpty() || line.startsWith("#")) continue;
                n++;
                String[] parts = line.split("\\s+");
                String action = parts[0];
                String source = parts[1];
                JsonObject result = new JsonObject();
                result.addProperty("action", action);
                result.addProperty("source", source);
                long start = System.nanoTime();
                try {
                    if (action.equals("sweep")) {
                        sweep(server, result);
                    } else {
                        LevelStem stem = stem(server, source);
                        JsonObject seeds = new JsonObject();
                        for (long seed : SEEDS) {
                                                        ServerLevel level = WorldgenLevels.create(server, storage,
                                    new DerivedLevelData(server.getWorldData(), server.getWorldData().overworldData()),
                                    ResourceKey.create(Registries.DIMENSION, Identifier.fromNamespaceAndPath("b1030",
                                            "job" + n + "/seed_" + seed)), stem, seed);
                            ServerLevel twin = null;
                            if (!action.equals("heights") && !action.equals("end")) {
                                twin = WorldgenLevels.create(server, storage,
                                        new DerivedLevelData(server.getWorldData(), server.getWorldData().overworldData()),
                                        ResourceKey.create(Registries.DIMENSION, Identifier.fromNamespaceAndPath("b1030",
                                                "job" + n + "/twin_" + seed)), twin(server, stem), seed);
                            }
                            TWIN = twin;
                            JsonObject one = new JsonObject();
                            try {
                                one.addProperty("minY", level.getMinY());
                                one.addProperty("height", level.getHeight());
                                one.addProperty("sea", level.getChunkSource().getGenerator().getSeaLevel());
                                switch (action) {
                                    case "nether" -> nether(level, one);
                                    case "end" -> end(level, one);
                                    case "carvers" -> carvers(level, one, true);
                                    case "strip" -> strip(level, one);
                                    case "heights" -> heights(level, one);
                                    default -> throw new IllegalArgumentException("no action " + action);
                                }
                            } catch (RuntimeException ex) {
                                one.addProperty("error", String.valueOf(ex));
                                ex.printStackTrace();
                            } finally {
                                WorldgenLevels.close(level);
                                if (twin != null) WorldgenLevels.close(twin);
                                TWIN = null;
                            }
                            seeds.add(Long.toString(seed), one);
                        }
                        result.add("seeds", seeds);
                    }
                } catch (RuntimeException ex) {
                    result.addProperty("error", String.valueOf(ex));
                    ex.printStackTrace();
                }
                result.addProperty("ms", (System.nanoTime() - start) / 1_000_000);
                Runtime rt = Runtime.getRuntime();
                System.out.println("[b1030] " + n + " " + line + " in " + (System.nanoTime() - start) / 1_000_000
                        + " ms, heap " + (rt.totalMemory() - rt.freeMemory()) / (1 << 20) + " MB");
                write(Path.of(out, String.format("%03d-%s.json", n, action)), result);
                System.gc();
            }
        } finally {
            deleteTree(dir);
        }
        helper.succeed();
    }

    // --- sources -------------------------------------------------------------------------------------------------

    private static LevelStem stem(MinecraftServer server, String source) throws IOException {
        if (source.startsWith("p:")) {
            String[] p = source.substring(2).split("#");
            WorldPreset preset = server.registryAccess().lookupOrThrow(Registries.WORLD_PRESET)
                    .getOrThrow(ResourceKey.create(Registries.WORLD_PRESET, Identifier.parse(p[0]))).value();
            WorldDimensions dims = preset.createWorldDimensions();
            LevelStem stem = dims.dimensions().get(ResourceKey.create(Registries.LEVEL_STEM, Identifier.parse(p[1])));
            if (stem == null) throw new IllegalArgumentException("no stem " + p[1] + " in " + p[0]);
            return stem;
        }
        Identifier id = Identifier.parse(source.substring(2));
        Identifier file = Identifier.fromNamespaceAndPath(id.getNamespace(), "dimension/" + id.getPath() + ".json");
        var resource = server.getResourceManager().getResource(file).orElseThrow();
        JsonElement json;
        try (Reader reader = resource.openAsReader()) {
            json = JsonParser.parseReader(reader);
        }
        return LevelStem.CODEC.parse(RegistryOps.create(JsonOps.INSTANCE, server.registryAccess()), json).getOrThrow();
    }

    /** The twin level's stem: the same generator settings and dimension type over one biome without carvers. */
    private static ServerLevel TWIN;

    private static LevelStem twin(MinecraftServer server, LevelStem stem) {
        Holder<Biome> plain = server.registryAccess().lookupOrThrow(Registries.BIOME)
                .getOrThrow(ResourceKey.create(Registries.BIOME, Identifier.fromNamespaceAndPath("b1030ow", "nocarve")));
        var settings = ((net.minecraft.world.level.levelgen.NoiseBasedChunkGenerator) stem.generator()).generatorSettings();
        return new LevelStem(stem.type(), new net.minecraft.world.level.levelgen.NoiseBasedChunkGenerator(
                new net.minecraft.world.level.biome.FixedBiomeSource(plain), settings));
    }

    private static ChunkAccess twinChunk(int cx, int cz) {
        return TWIN.getChunkSource().getChunk(cx, cz, ChunkStatus.TERRAIN, true);
    }

    // --- the Nether ----------------------------------------------------------------------------------------------

    private static void nether(ServerLevel level, JsonObject one) {
        RandomState random = level.getChunkSource().randomState();
        Climate.Sampler sampler = random.createClimateSampler(SamplerContext.EMPTY_UNCACHED);
        // Climate: 128 x 128 points 48 blocks apart at y 64.
        JsonArray t = new JsonArray();
        JsonArray h = new JsonArray();
        for (int i = 0; i < 128; i++) {
            for (int j = 0; j < 128; j++) {
                Climate.TargetPoint p = sampler.sample(((i - 64) * 48) >> 2, 16, ((j - 64) * 48) >> 2);
                t.add(p.temperature());
                h.add(p.humidity());
            }
        }
        one.add("temperature", t);
        one.add("humidity", h);
        biomeGrid(level, one, 64, 128, 16);
        transects(level, one, 256, 16, 16);
        terrain(level, one);
    }

    private static void biomeGrid(ServerLevel level, JsonObject one, int n, int step, int qy) {
        Palette biomes = palette(one, "biomes");
        JsonArray grid = new JsonArray();
        for (int i = 0; i < n; i++) {
            for (int j = 0; j < n; j++) {
                int x = (i - n / 2) * step + 8;
                int z = (j - n / 2) * step + 8;
                ChunkAccess c = WorldgenLevels.biomeChunk(level, x >> 4, z >> 4);
                grid.add(biomes.index(WorldgenLevels.stored(c, x >> 2, qy, z >> 2).getRegisteredName()));
            }
        }
        one.add("grid", grid);
        one.addProperty("gridStep", step);
        one.add("biomeNames", biomes.json());
    }

    private static void transects(ServerLevel level, JsonObject one, int n, int step, int qy) {
        Palette biomes = palette(one, "biomes");
        for (String axis : new String[] {"tx", "tz"}) {
            JsonArray line = new JsonArray();
            for (int k = 0; k < n; k++) {
                int a = -n / 2 * step + step * k + 8;
                int x = axis.equals("tx") ? a : 8;
                int z = axis.equals("tx") ? 8 : a;
                ChunkAccess c = WorldgenLevels.biomeChunk(level, x >> 4, z >> 4);
                line.add(biomes.index(WorldgenLevels.stored(c, x >> 2, qy, z >> 2).getRegisteredName()));
            }
            one.add(axis, line);
        }
        one.addProperty("transectStep", step);
        one.add("biomeNames", biomes.json());
    }

    /** The Nether's land at the terrain status: 4 clusters of 3 x 3 chunks, 16 columns a chunk; carved cells too. */
    private static void terrain(ServerLevel level, JsonObject one) {
        int minY = level.getMinY();
        int height = level.getHeight();
        Palette blocks = new Palette();
        long[] counts = new long[64];
        JsonArray lavaTop = new JsonArray();
        JsonArray ceiling = new JsonArray();
        JsonArray floor = new JsonArray();
        JsonArray roof = new JsonArray();
        BlockPos.MutableBlockPos pos = new BlockPos.MutableBlockPos();
        long nanos = 0;
        int chunks = 0;
        List<ChunkAccess> made = new ArrayList<>();
        List<int[]> at = new ArrayList<>();
        for (int[] c : CLUSTERS) {
            for (int dx = -1; dx <= 1; dx++) {
                for (int dz = -1; dz <= 1; dz++) {
                    int cx = c[0] + dx, cz = c[1] + dz;
                    long t0 = System.nanoTime();
                    ChunkAccess chunk = level.getChunkSource().getChunk(cx, cz, ChunkStatus.TERRAIN, true);
                    nanos += System.nanoTime() - t0;
                    chunks++;
                    made.add(chunk);
                    at.add(new int[] {cx, cz});
                    for (int lx = 1; lx < 16; lx += 4) {
                        for (int lz = 1; lz < 16; lz += 4) {
                            int x = cx * 16 + lx, z = cz * 16 + lz;
                            BlockState[] col = new BlockState[height];
                            for (int y = minY; y < minY + height; y++) col[y - minY] = chunk.getBlockState(pos.set(x, y, z));
                            // The roof: the topmost solid run (its lowest y is the ceiling); the floor: the top of the
                            // lowest solid run; the band between them is the Nether's open space, where it is counted.
                            int roofTop = height - 1;
                            while (roofTop >= 0 && !solid(col[roofTop])) roofTop--;
                            int ceilIdx = roofTop;
                            while (ceilIdx > 0 && solid(col[ceilIdx - 1])) ceilIdx--;
                            int floorIdx = 0;
                            while (floorIdx + 1 < height && solid(col[floorIdx + 1])) floorIdx++;
                            int top = Integer.MIN_VALUE;
                            for (int i = floorIdx + 1; i < ceilIdx; i++) {
                                BlockState st = col[i];
                                String name = st.isAir() ? "air" : BuiltInRegistries.BLOCK.getKey(st.getBlock()).toString();
                                counts[Math.min(63, blocks.index(name))]++;
                                if (st.is(Blocks.LAVA) && i + 1 < height && col[i + 1].isAir()) top = minY + i;
                            }
                            int ceil = minY + ceilIdx, bottom = minY + floorIdx;
                            roof.add(minY + roofTop);
                            lavaTop.add(top);
                            ceiling.add(ceil);
                            floor.add(bottom);
                        }
                    }
                }
            }
        }
        JsonObject c = new JsonObject();
        List<String> names = blocks.names();
        for (int i = 0; i < names.size() && i < 64; i++) c.addProperty(names.get(i), counts[i]);
        one.add("blocks", c);
        one.add("lavaTop", lavaTop);
        one.add("ceiling", ceiling);
        one.add("floor", floor);
        one.add("roofTop", roof);
        one.addProperty("terrainChunkMs", nanos / 1_000_000.0 / chunks);
        JsonObject carved = new JsonObject();
        for (int i = 0; i < made.size(); i++) carved(level, made.get(i), at.get(i)[0], at.get(i)[1], carved, false);
        one.add("carved", carved);
    }

    // --- carvers -------------------------------------------------------------------------------------------------

    /** Carved cells of 2 clusters of 3 x 3 chunks (cells kept) and 2 more (shares only). */
    private static void carvers(ServerLevel level, JsonObject one, boolean cells) {
        JsonObject chunks = new JsonObject();
        long nanos = 0;
        int k = 0;
        for (int[] c : CLUSTERS) {
            for (int dx = -1; dx <= 1; dx++) {
                for (int dz = -1; dz <= 1; dz++) {
                    int cx = c[0] + dx, cz = c[1] + dz;
                    long t0 = System.nanoTime();
                    ChunkAccess chunk = level.getChunkSource().getChunk(cx, cz, ChunkStatus.TERRAIN, true);
                    nanos += System.nanoTime() - t0;
                    carved(level, chunk, cx, cz, chunks, cells && k < 18);
                    k++;
                }
            }
        }
        one.add("chunks", chunks);
        one.addProperty("terrainChunkMs", nanos / 1_000_000.0 / k);
    }

    /** Chunks x -16 to 15 at z 4 to 7, across the checkerboard's edge at x 0. */
    private static void strip(ServerLevel level, JsonObject one) {
        JsonObject chunks = new JsonObject();
        for (int cz = 4; cz <= 7; cz++) {
            for (int cx = -16; cx < 16; cx++) {
                ChunkAccess chunk = level.getChunkSource().getChunk(cx, cz, ChunkStatus.TERRAIN, true);
                carved(level, chunk, cx, cz, chunks, false);
                chunks.getAsJsonObject(cx + "," + cz).addProperty("biome",
                        WorldgenLevels.stored(chunk, cx * 4 + 2, 16, cz * 4 + 2).getRegisteredName());
            }
        }
        one.add("chunks", chunks);
    }

    /**
     * The cells the carver step changed in one chunk at the terrain status: a cell whose class in the twin level's
     * chunk (the same noise settings and seed over one biome without carvers, so the same noise, aquifers and surface
     * but no carver) differs from its class in the chunk, other than a change to solid (surface rules of the two
     * biomes, such as ice on water; counted as {@code toSolid}). Classes: 0 solid, 1 water, 2 lava, 3 air. With {@code cells}, the cells as
     * runs a column (column index lx * 16 + lz, y from, length, class before, class after).
     */
    private static void carved(ServerLevel level, ChunkAccess chunk, int cx, int cz, JsonObject into, boolean cells) {
        ChunkAccess before = twinChunk(cx, cz);
        int minY = level.getMinY();
        int height = level.getHeight();
        int sea = level.getChunkSource().getGenerator().getSeaLevel();
        byte[][] base = new byte[256][height];
        byte[][] after = new byte[256][height];
        BlockPos.MutableBlockPos pos = new BlockPos.MutableBlockPos();
        for (int lx = 0; lx < 16; lx++) {
            for (int lz = 0; lz < 16; lz++) {
                int x = cx * 16 + lx, z = cz * 16 + lz;
                for (int y = minY; y < minY + height; y++) {
                    base[lx * 16 + lz][y - minY] = cls(before.getBlockState(pos.set(x, y, z)));
                    after[lx * 16 + lz][y - minY] = cls(chunk.getBlockState(pos.set(x, y, z)));
                }
            }
        }
        long changed = 0;
        long[][] byPlace = new long[4][4]; // place (0 below lava level, 1 beside base fluid, 2 under sea, 3 other) x class after
        long[][] transitions = new long[4][4];
        JsonArray runs = new JsonArray();
        int lavaLevel = minY + 8;
        long[][] byY = new long[height][4];
        long surfaceOnly = 0;
        for (int col = 0; col < 256; col++) {
            int lx = col / 16, lz = col % 16;
            boolean underSea = false;
            for (int y = sea - 1; y >= minY; y--) {
                byte b = base[col][y - minY];
                if (b == 0) break;
                if (b == 1) {
                    underSea = true;
                    break;
                }
            }
            int runStart = -1, runFrom = -1, runTo = -1;
            for (int i = 0; i <= height; i++) {
                boolean diff = i < height && base[col][i] != after[col][i] && after[col][i] != 0;
                if (i < height && base[col][i] != after[col][i] && after[col][i] == 0) surfaceOnly++;
                if (diff) {
                    changed++;
                    byY[i][after[col][i]]++;
                    transitions[base[col][i]][after[col][i]]++;
                    int y = minY + i;
                    int place;
                    if (y <= lavaLevel) place = 0;
                    else if (besideFluid(base, col, lx, lz, i, height)) place = 1;
                    else if (underSea) place = 2;
                    else place = 3;
                    byPlace[place][after[col][i]]++;
                }
                if (cells) {
                    boolean cont = diff && runStart >= 0 && base[col][i] == runFrom && after[col][i] == runTo;
                    if (!cont && runStart >= 0) {
                        runs.add(col);
                        runs.add(minY + runStart);
                        runs.add(i - runStart);
                        runs.add(runFrom);
                        runs.add(runTo);
                        runStart = -1;
                    }
                    if (diff && runStart < 0) {
                        runStart = i;
                        runFrom = base[col][i];
                        runTo = after[col][i];
                    }
                }
            }
        }
        JsonObject c = new JsonObject();
        c.addProperty("cells", 256L * height);
        c.addProperty("changed", changed);
        c.add("transitions", matrix(transitions));
        c.add("byPlace", matrix(byPlace));
        c.addProperty("toSolid", surfaceOnly);
        JsonArray ys = new JsonArray();
        for (int i = 0; i < height; i++) {
            if (byY[i][1] + byY[i][2] + byY[i][3] == 0) continue;
            JsonArray r = new JsonArray();
            r.add(minY + i);
            r.add(byY[i][1]);
            r.add(byY[i][2]);
            r.add(byY[i][3]);
            ys.add(r);
        }
        c.add("byY", ys);
        if (cells) {
            c.add("runs", runs);
            // The twin's classes (before the carvers), as runs from the bottom up a column, each column ended by -1.
            JsonArray pre = new JsonArray();
            for (int col = 0; col < 256; col++) {
                int last = base[col][0], len = 0;
                for (int i = 0; i < height; i++) {
                    if (base[col][i] == last) {
                        len++;
                        continue;
                    }
                    pre.add(last);
                    pre.add(len);
                    last = base[col][i];
                    len = 1;
                }
                pre.add(last);
                pre.add(len);
                pre.add(-1);
            }
            c.add("pre", pre);
        }
        into.add(cx + "," + cz, c);
    }

    private static boolean besideFluid(byte[][] base, int col, int lx, int lz, int i, int height) {
        int[][] around = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};
        if (i > 0 && (base[col][i - 1] == 1 || base[col][i - 1] == 2)) return true;
        if (i + 1 < height && (base[col][i + 1] == 1 || base[col][i + 1] == 2)) return true;
        for (int[] a : around) {
            int x = lx + a[0], z = lz + a[1];
            if (x < 0 || x > 15 || z < 0 || z > 15) continue;
            byte b = base[x * 16 + z][i];
            if (b == 1 || b == 2) return true;
        }
        return false;
    }

    private static boolean solid(BlockState s) {
        return !s.isAir() && s.getFluidState().isEmpty();
    }

    private static byte cls(BlockState s) {
        // 26.4's base column marks solid blocks with null (its NoiseColumn.SOLID).
        if (s == null) return 0;
        if (s.isAir()) return 3;
        if (s.is(Blocks.WATER)) return 1;
        if (s.is(Blocks.LAVA)) return 2;
        return 0;
    }

    private static JsonArray matrix(long[][] m) {
        JsonArray out = new JsonArray();
        for (long[] row : m) {
            JsonArray r = new JsonArray();
            for (long v : row) r.add(v);
            out.add(r);
        }
        return out;
    }

    // --- heights -------------------------------------------------------------------------------------------------

    /** Base-column surface heights at B920's grid: 25 clusters of 2 x 2 chunks 40 chunks apart, 16 columns each. */
    private static void heights(ServerLevel level, JsonObject one) {
        ChunkGenerator generator = level.getChunkSource().getGenerator();
        RandomState random = level.getChunkSource().randomState();
        int minY = level.getMinY();
        int maxY = minY + level.getHeight() - 1;
        JsonArray h = new JsonArray();
        for (int i = 0; i < 10; i++) {
            for (int j = 0; j < 10; j++) {
                int cx = (i / 2 - 10 / 4) * 40 + (i % 2);
                int cz = (j / 2 - 10 / 4) * 40 + (j % 2);
                for (int lx = 1; lx < 16; lx += 4) {
                    for (int lz = 1; lz < 16; lz += 4) {
                        var column = generator.getBaseColumn(cx * 16 + lx, cz * 16 + lz, level, random);
                        int top = minY - 1;
                        for (int y = maxY; y >= minY; y--) {
                            if (cls(column.getBlock(y)) == 0) {
                                top = y;
                                break;
                            }
                        }
                        h.add(top);
                    }
                }
            }
        }
        one.add("h", h);
    }

    // --- the End -------------------------------------------------------------------------------------------------

    private static void end(ServerLevel level, JsonObject one) {
        biomeGrid(level, one, 64, 256, 16);
        Palette biomes = palette(one, "biomes");
        JsonArray middle = new JsonArray();
        for (int i = -4; i <= 4; i++) {
            for (int j = -4; j <= 4; j++) {
                int x = i * 200 + 8, z = j * 200 + 8;
                ChunkAccess c = WorldgenLevels.biomeChunk(level, x >> 4, z >> 4);
                middle.add(biomes.index(WorldgenLevels.stored(c, x >> 2, 16, z >> 2).getRegisteredName()));
            }
        }
        one.add("middleBiomes", middle);
        one.add("biomeNames", biomes.json());
        ChunkGenerator generator = level.getChunkSource().getGenerator();
        RandomState random = level.getChunkSource().randomState();
        one.add("mid", endColumns(level, generator, random, 16, 256));
        one.add("outer", endColumns(level, generator, random, 64, 4096));
        // S23: what of the fight a GameTest sees on a level of its own.
        JsonObject fight = new JsonObject();
        fight.addProperty("dragonFight", level.getDragonFight() != null);
        var spikes = EndSpikeFeature.getSpikesForLevel(level);
        fight.addProperty("spikes", spikes.size());
        int obsidianColumns = 0, crystals = 0;
        BlockPos.MutableBlockPos pos = new BlockPos.MutableBlockPos();
        for (EndSpikeFeature.EndSpike spike : spikes) {
            int x = spike.getCenterX(), z = spike.getCenterZ();
            ChunkAccess chunk = level.getChunkSource().getChunk(x >> 4, z >> 4, ChunkStatus.FEATURES, true);
            int obsidian = 0;
            for (int y = level.getMinY(); y < level.getMinY() + level.getHeight(); y++) {
                if (chunk.getBlockState(pos.set(x, y, z)).is(Blocks.OBSIDIAN)) obsidian++;
            }
            if (obsidian > 0) obsidianColumns++;
            if (chunk instanceof ProtoChunk proto) {
                for (CompoundTag tag : proto.getEntities()) {
                    if (tag.toString().contains("end_crystal")) crystals++;
                }
            }
        }
        fight.addProperty("spikesWithObsidian", obsidianColumns);
        fight.addProperty("crystalsInProtoChunks", crystals);
        one.add("fight", fight);
    }

    /** End columns on a grid `step` apart over [-span, span]: the top solid y and the number of solid cells. */
    private static JsonObject endColumns(ServerLevel level, ChunkGenerator generator, RandomState random, int step, int span) {
        JsonArray top = new JsonArray();
        JsonArray solid = new JsonArray();
        int minY = level.getMinY();
        int maxY = minY + level.getHeight() - 1;
        for (int x = -span; x <= span; x += step) {
            for (int z = -span; z <= span; z += step) {
                var column = generator.getBaseColumn(x, z, level, random);
                int t = minY - 1, n = 0;
                for (int y = maxY; y >= minY; y--) {
                    if (cls(column.getBlock(y)) == 0) {
                        if (t < minY) t = y;
                        n++;
                    }
                }
                top.add(t);
                solid.add(n);
            }
        }
        JsonObject o = new JsonObject();
        o.addProperty("step", step);
        o.addProperty("span", span);
        o.add("top", top);
        o.add("solid", solid);
        return o;
    }

    // --- S29 -----------------------------------------------------------------------------------------------------

    /** Sweeps continentalness through Minecraft's overworld biome list at a grid of the other parameters. */
    private static void sweep(MinecraftServer server, JsonObject result) {
        LevelStem stem = server.registryAccess().lookupOrThrow(Registries.WORLD_PRESET)
                .getOrThrow(ResourceKey.create(Registries.WORLD_PRESET, Identifier.withDefaultNamespace("normal")))
                .value().overworld().orElseThrow();
        MultiNoiseBiomeSource source = (MultiNoiseBiomeSource) stem.generator().getBiomeSource();
        long[] ts = {-9000, -4500, -1500, 2000, 5500, 9000};
        long[] hs = {-9000, -3500, -1000, 1000, 3000, 9000};
        long[] es = {-9000, -6000, -3000, -1000, 1000, 3500, 5000, 7000, 9000};
        long[] ws = {-9000, -5000, -2000, 0, 2000, 5000, 9000};
        JsonArray rows = new JsonArray();
        for (long t : ts) for (long h : hs) for (long e : es) for (long w : ws) {
            JsonArray row = new JsonArray();
            row.add(t);
            row.add(h);
            row.add(e);
            row.add(w);
            String last = null;
            for (long c = -12000; c <= 12000; c += 5) {
                Holder<Biome> b = source.getNoiseBiome(new Climate.TargetPoint(t, h, c, e, 0, w));
                String name = b.getRegisteredName();
                if (!name.equals(last)) {
                    row.add(c);
                    row.add(name);
                    last = name;
                }
            }
            rows.add(row);
        }
        result.add("rows", rows);
    }

    // --- helpers -------------------------------------------------------------------------------------------------

    private static final Map<JsonObject, Palette> PALETTES = new java.util.IdentityHashMap<>();

    private static Palette palette(JsonObject one, String name) {
        return PALETTES.computeIfAbsent(one, o -> new Palette());
    }

    private static void write(Path file, JsonObject root) throws IOException {
        if (file.getParent() != null) Files.createDirectories(file.getParent());
        Files.writeString(file, root.toString() + "\n", StandardCharsets.UTF_8);
    }

    private static void deleteTree(Path dir) throws IOException {
        try (Stream<Path> walk = Files.walk(dir)) {
            for (Path p : walk.sorted(Comparator.reverseOrder()).toList()) Files.deleteIfExists(p);
        }
    }

    private static final class Palette {
        private final Map<String, Integer> indexes = new LinkedHashMap<>();

        int index(String name) {
            return indexes.computeIfAbsent(name, n -> indexes.size());
        }

        List<String> names() {
            return new ArrayList<>(indexes.keySet());
        }

        JsonArray json() {
            JsonArray out = new JsonArray();
            indexes.keySet().forEach(out::add);
            return out;
        }
    }
}
