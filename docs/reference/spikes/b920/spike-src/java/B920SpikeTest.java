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
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Stream;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Holder;
import net.minecraft.core.registries.Registries;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.RegistryOps;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.level.ChunkPos;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.chunk.ChunkAccess;
import net.minecraft.world.level.chunk.status.ChunkStatus;
import net.minecraft.world.level.dimension.DimensionType;
import net.minecraft.world.level.dimension.LevelStem;
import net.minecraft.world.level.levelgen.structure.Structure;
import net.minecraft.world.level.levelgen.structure.StructureSet;
import net.minecraft.world.level.levelgen.structure.StructureStart;
import net.minecraft.world.level.levelgen.structure.placement.RandomSpreadStructurePlacement;
import net.minecraft.world.level.storage.DerivedLevelData;
import net.minecraft.world.level.storage.LevelStorageSource;

/**
 * B920 spike (throwaway, never committed under engine-mod): measures the World designer's test designs (namespace
 * {@code b920}, written by {@code make_designs.py}) on the real game, through the {@link WorldgenLevels} seam of
 * ADR 0119: one level per design and seed, chunks at the {@code terrain} status for the land and fresh biome-step
 * chunks for the biome grid and transects. Writes raw measurements to {@code B920_OUT}; the analysis is
 * {@code analyse.py}. {@link #measuresSpecials} answers S4 and S5's carver question.
 */
public class B920SpikeTest {
    static final String NS = "b920";
    static final long[] SEEDS = {0L, 12345L, -7046235981325167892L};

    @GameTest(maxTicks = 20)
    public void measuresDesigns(GameTestHelper helper) throws IOException {
        String out = System.getenv("B920_OUT");
        if (out == null || out.isBlank()) {
            helper.succeed();
            return;
        }
        String only = System.getenv("B920_ONLY");
        MinecraftServer server = helper.getLevel().getServer();
        Map<Identifier, LevelStem> stems = stems(server, NS);
        JsonObject root = new JsonObject();
        Path dir = Files.createTempDirectory("msm-b920");
        try (LevelStorageSource.LevelStorageAccess storage = LevelStorageSource.createDefault(dir).createAccess("w")) {
            for (Map.Entry<Identifier, LevelStem> e : stems.entrySet()) {
                String id = e.getKey().getPath();
                if (id.startsWith("s4_")) continue;
                if (only != null && !only.isBlank() && !List.of(only.split(",")).contains(id)) continue;
                long start = System.nanoTime();
                try {
                    root.add(id, measure(server, storage, e.getKey(), e.getValue()));
                } catch (RuntimeException ex) {
                    JsonObject err = new JsonObject();
                    err.addProperty("error", String.valueOf(ex));
                    root.add(id, err);
                    ex.printStackTrace();
                }
                System.gc();
                Runtime rt = Runtime.getRuntime();
                System.out.println("[b920] " + id + " measured in " + (System.nanoTime() - start) / 1_000_000 + " ms, heap "
                        + (rt.totalMemory() - rt.freeMemory()) / (1 << 20) + " MB");
                write(Path.of(out), root);
            }
        } finally {
            deleteTree(dir);
        }
        write(Path.of(out), root);
        helper.succeed();
    }

    // Terrain: 25 clusters of 2 x 2 chunks, 40 chunks (640 blocks) apart. Clusters, because a chunk at TERRAIN makes
    // its neighbours to radius 8 first and a closed level's chunk holders stay on the heap (about 480 MB a level
    // with 100 lone chunks, 1.45 GB a design); 2 x 2 clusters share most of them.
    static final int GRID = 10;          // terrain chunks per side (5 clusters of 2)
    static final int GRID_STEP = 40;     // chunks between clusters

    private static JsonObject measure(MinecraftServer server, LevelStorageSource.LevelStorageAccess storage,
            Identifier id, LevelStem stem) {
        DimensionType type = stem.type().value();
        int minY = type.minY();
        int height = type.height();
        String name = id.getPath();
        boolean biomesOnly = name.startsWith("preset_") || name.startsWith("mix_") || name.equals("probe");
        boolean wide = name.startsWith("mix_") || name.equals("probe");
        Palette blocks = new Palette();
        Palette biomes = new Palette();
        JsonObject seeds = new JsonObject();
        int sea = 0;
        for (long seed : SEEDS) {
            ResourceKey<Level> key = ResourceKey.create(Registries.DIMENSION,
                    Identifier.fromNamespaceAndPath(NS, name + "/seed_" + Long.toString(seed)));
            ServerLevel level = WorldgenLevels.create(server, storage,
                    new DerivedLevelData(server.getWorldData(), server.getWorldData().overworldData()), key, stem, seed);
            try {
                sea = level.getChunkSource().getGenerator().getSeaLevel();
                JsonObject one = new JsonObject();
                int qy = Math.max(minY, Math.min(minY + height - 1, sea)) >> 2;
                // Biome grid.
                int n = wide ? 64 : 32;
                int step = wide ? 256 : 192;
                long t0 = System.nanoTime();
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
                one.addProperty("gridMs", (System.nanoTime() - t0) / 1_000_000);
                one.addProperty("gridStep", step);
                // Transects: 192 points 64 blocks apart along x and along z.
                for (String axis : new String[] {"tx", "tz"}) {
                    JsonArray line = new JsonArray();
                    for (int k = 0; k < 192; k++) {
                        int a = -6144 + 64 * k + 8;
                        int x = axis.equals("tx") ? a : 8;
                        int z = axis.equals("tx") ? 8 : a;
                        ChunkAccess c = WorldgenLevels.biomeChunk(level, x >> 4, z >> 4);
                        line.add(biomes.index(WorldgenLevels.stored(c, x >> 2, qy, z >> 2).getRegisteredName()));
                    }
                    one.add(axis, line);
                }
                if (!biomesOnly) terrain(level, one, blocks, biomes, minY, height, sea);
                seeds.add(Long.toString(seed), one);
            } finally {
                try {
                    level.close();
                } catch (IOException ex) {
                    throw new IllegalStateException(ex);
                }
            }
        }
        JsonObject out = new JsonObject();
        out.addProperty("minY", minY);
        out.addProperty("height", height);
        out.addProperty("sea", sea);
        out.add("blocks", blocks.json());
        out.add("biomes", biomes.json());
        out.add("seeds", seeds);
        return out;
    }

    private static void terrain(ServerLevel level, JsonObject one, Palette blocks, Palette biomes, int minY, int height,
            int sea) {
        JsonArray h = new JsonArray();
        JsonArray top = new JsonArray();
        JsonArray biome = new JsonArray();
        JsonArray wet = new JsonArray();
        JsonArray deep = new JsonArray();
        long airSea = 0, waterSea = 0, lavaSea = 0, solidSea = 0;
        long caveAir = 0, caveWater = 0, caveLava = 0, caveCells = 0, veins = 0;
        long chunkNanos = 0;
        BlockPos.MutableBlockPos pos = new BlockPos.MutableBlockPos();
        int maxY = minY + height - 1;
        for (int i = 0; i < GRID; i++) {
            for (int j = 0; j < GRID; j++) {
                int cx = (i / 2 - GRID / 4) * GRID_STEP + (i % 2);
                int cz = (j / 2 - GRID / 4) * GRID_STEP + (j % 2);
                long t = System.nanoTime();
                ChunkAccess chunk = level.getChunkSource().getChunk(cx, cz, ChunkStatus.TERRAIN, true);
                chunkNanos += System.nanoTime() - t;
                for (int lx = 1; lx < 16; lx += 4) {
                    for (int lz = 1; lz < 16; lz += 4) {
                        int x = cx * 16 + lx;
                        int z = cz * 16 + lz;
                        int surface = minY - 1;
                        BlockState topState = Blocks.AIR.defaultBlockState();
                        int deepTop = minY - 1;
                        for (int y = maxY; y >= minY; y--) {
                            BlockState s = chunk.getBlockState(pos.set(x, y, z));
                            if (surface < minY && !s.isAir() && s.getFluidState().isEmpty()) {
                                surface = y;
                                topState = s;
                            }
                            if (deepTop < minY && s.is(Blocks.DEEPSLATE)) deepTop = y;
                            if (s.is(Blocks.RAW_IRON_BLOCK) || s.is(Blocks.RAW_COPPER_BLOCK)
                                    || s.is(Blocks.DEEPSLATE_IRON_ORE) || s.is(Blocks.COPPER_ORE)) {
                                veins++;
                            }
                        }
                        h.add(surface);
                        top.add(blocks.index(net.minecraft.core.registries.BuiltInRegistries.BLOCK.getKey(topState.getBlock()).toString()));
                        BlockState above = chunk.getBlockState(pos.set(x, Math.min(maxY, surface + 1), z));
                        wet.add(above.getFluidState().isEmpty() ? 0 : (above.is(Blocks.LAVA) ? 2 : 1));
                        deep.add(deepTop);
                        biome.add(biomes.index(WorldgenLevels.stored(chunk, x >> 2,
                                Math.max(minY, Math.min(maxY, surface)) >> 2, z >> 2).getRegisteredName()));
                        for (int y = minY + 6; y < Math.min(sea, maxY); y++) {
                            BlockState s = chunk.getBlockState(pos.set(x, y, z));
                            if (s.isAir()) airSea++;
                            else if (s.is(Blocks.WATER)) waterSea++;
                            else if (s.is(Blocks.LAVA)) lavaSea++;
                            else solidSea++;
                        }
                        for (int y = minY + 6; y < surface - 6; y++) {
                            BlockState s = chunk.getBlockState(pos.set(x, y, z));
                            caveCells++;
                            if (s.isAir()) caveAir++;
                            else if (s.is(Blocks.WATER)) caveWater++;
                            else if (s.is(Blocks.LAVA)) caveLava++;
                        }
                    }
                }
            }
        }
        one.add("h", h);
        one.add("top", top);
        one.add("biome", biome);
        one.add("wet", wet);
        one.add("deep", deep);
        one.addProperty("airSea", airSea);
        one.addProperty("waterSea", waterSea);
        one.addProperty("lavaSea", lavaSea);
        one.addProperty("solidSea", solidSea);
        one.addProperty("caveAir", caveAir);
        one.addProperty("caveWater", caveWater);
        one.addProperty("caveLava", caveLava);
        one.addProperty("caveCells", caveCells);
        one.addProperty("veins", veins);
        one.addProperty("terrainChunkMs", chunkNanos / 1_000_000.0 / (GRID * GRID));
    }

    // --- S4 and S5 -------------------------------------------------------------------------------------------------

    @GameTest(maxTicks = 20)
    public void measuresSpecials(GameTestHelper helper) throws IOException {
        String out = System.getenv("B920_SPECIALS_OUT");
        if (out == null || out.isBlank()) {
            helper.succeed();
            return;
        }
        MinecraftServer server = helper.getLevel().getServer();
        Map<Identifier, LevelStem> stems = stems(server, NS);
        JsonObject root = new JsonObject();
        Path dir = Files.createTempDirectory("msm-b920s");
        try (LevelStorageSource.LevelStorageAccess storage = LevelStorageSource.createDefault(dir).createAccess("w")) {
            for (Map.Entry<Identifier, LevelStem> e : stems.entrySet()) {
                String name = e.getKey().getPath();
                if (!name.startsWith("s4_")) continue;
                JsonObject one = new JsonObject();
                root.add(name, one);
                for (long seed : SEEDS) {
                    JsonObject s = new JsonObject();
                    one.add(Long.toString(seed), s);
                    ResourceKey<Level> key = ResourceKey.create(Registries.DIMENSION,
                            Identifier.fromNamespaceAndPath(NS, name + "/seed_" + Long.toString(seed)));
                    ServerLevel level;
                    try {
                        level = WorldgenLevels.create(server, storage, new DerivedLevelData(server.getWorldData(),
                                server.getWorldData().overworldData()), key, e.getValue(), seed);
                    } catch (RuntimeException ex) {
                        s.addProperty("createError", String.valueOf(ex));
                        continue;
                    }
                    try {
                        try {
                            level.getChunkSource().getGenerator().validate();
                            s.addProperty("validate", "ok");
                        } catch (RuntimeException ex) {
                            s.addProperty("validate", String.valueOf(ex));
                        }
                        if (name.startsWith("s4_ores")) ores(level, s);
                        if (name.startsWith("s4_village") || name.equals("s4_ores_none")) villages(server, level, seed, s);
                    } catch (RuntimeException ex) {
                        s.addProperty("error", String.valueOf(ex));
                        ex.printStackTrace();
                    } finally {
                        try {
                            level.close();
                        } catch (IOException ex) {
                            throw new IllegalStateException(ex);
                        }
                    }
                    write(Path.of(out), root);
                }
            }
        } finally {
            deleteTree(dir);
        }
        write(Path.of(out), root);
        helper.succeed();
    }

    /** Diamond and coal ore in 16 chunks at the features status (4 by 4, far apart pairs). */
    private static void ores(ServerLevel level, JsonObject s) {
        long diamond = 0, coal = 0, iron = 0;
        BlockPos.MutableBlockPos pos = new BlockPos.MutableBlockPos();
        long t = System.nanoTime();
        for (int i = 0; i < 4; i++) {
            for (int j = 0; j < 4; j++) {
                int cx = i * 9, cz = j * 9;
                ChunkAccess chunk = level.getChunkSource().getChunk(cx, cz, ChunkStatus.FEATURES, true);
                for (int x = 0; x < 16; x++) {
                    for (int z = 0; z < 16; z++) {
                        for (int y = chunk.getMinY(); y < chunk.getMinY() + chunk.getHeight(); y++) {
                            BlockState b = chunk.getBlockState(pos.set(cx * 16 + x, y, cz * 16 + z));
                            if (b.is(Blocks.DIAMOND_ORE) || b.is(Blocks.DEEPSLATE_DIAMOND_ORE)) diamond++;
                            else if (b.is(Blocks.COAL_ORE) || b.is(Blocks.DEEPSLATE_COAL_ORE)) coal++;
                            else if (b.is(Blocks.IRON_ORE) || b.is(Blocks.DEEPSLATE_IRON_ORE)) iron++;
                        }
                    }
                }
            }
        }
        s.addProperty("diamond", diamond);
        s.addProperty("coal", coal);
        s.addProperty("iron", iron);
        s.addProperty("featuresMs", (System.nanoTime() - t) / 1_000_000);
    }

    /** Village starts at the villages set's potential chunks within 8 regions each way. */
    private static void villages(MinecraftServer server, ServerLevel level, long seed, JsonObject s) {
        Holder<StructureSet> set = server.registryAccess().lookupOrThrow(Registries.STRUCTURE_SET)
                .getOrThrow(ResourceKey.create(Registries.STRUCTURE_SET, Identifier.withDefaultNamespace("villages")));
        RandomSpreadStructurePlacement placement = (RandomSpreadStructurePlacement) set.value().placement();
        int potential = 0, started = 0;
        JsonArray found = new JsonArray();
        Holder<Structure> plains = server.registryAccess().lookupOrThrow(Registries.STRUCTURE)
                .getOrThrow(ResourceKey.create(Registries.STRUCTURE, Identifier.withDefaultNamespace("village_plains")));
        var ownBiome = server.registryAccess().lookupOrThrow(Registries.BIOME)
                .getOrThrow(ResourceKey.create(Registries.BIOME, Identifier.fromNamespaceAndPath(NS, "own_plains")));
        s.addProperty("ownBiomeInVillagePlainsBiomes", plains.value().biomes().contains(ownBiome));
        for (int rx = -4; rx < 4; rx++) {
            for (int rz = -4; rz < 4; rz++) {
                ChunkPos p = placement.getPotentialStructureChunk(seed, rx * placement.spacing(),
                        rz * placement.spacing());
                potential++;
                // The server runs with generate-structures=false, so the chunk pipeline makes no starts; the start
                // is made as the structure step would, with the structure's own biome check (B920Starts seam).
                StructureStart start = B920Starts.generate(plains, level, seed, p, plains.value().biomes()::contains);
                if (start != null && !start.getPieces().isEmpty()) {
                    started++;
                    found.add("village_plains at " + p.x() + " " + p.z() + " pieces " + start.getPieces().size());
                }
            }
        }
        s.addProperty("potential", potential);
        s.addProperty("started", started);
        s.add("starts", found);
    }

    // --- helpers -------------------------------------------------------------------------------------------------

    private static Map<Identifier, LevelStem> stems(MinecraftServer server, String namespace) throws IOException {
        RegistryOps<JsonElement> ops = RegistryOps.create(JsonOps.INSTANCE, server.registryAccess());
        Map<Identifier, LevelStem> out = new TreeMap<>(Comparator.comparing(Identifier::toString));
        var resources = server.getResourceManager().listResources("dimension",
                id -> id.getNamespace().equals(namespace) && id.getPath().endsWith(".json"));
        for (var resource : resources.entrySet()) {
            String path = resource.getKey().getPath();
            Identifier id = Identifier.fromNamespaceAndPath(namespace,
                    path.substring("dimension/".length(), path.length() - ".json".length()));
            JsonElement json;
            try (Reader reader = resource.getValue().openAsReader()) {
                json = JsonParser.parseReader(reader);
            }
            var parsed = LevelStem.CODEC.parse(ops, json);
            if (parsed.error().isPresent()) {
                System.out.println("[b920] dimension " + id + " does not parse: " + parsed.error().get().message());
                continue;
            }
            out.put(id, parsed.getOrThrow());
        }
        return out;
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

        JsonArray json() {
            JsonArray out = new JsonArray();
            indexes.keySet().forEach(out::add);
            return out;
        }
    }
}
