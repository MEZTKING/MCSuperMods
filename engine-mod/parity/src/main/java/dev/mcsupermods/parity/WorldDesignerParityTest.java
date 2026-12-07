package dev.mcsupermods.parity;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.TreeSet;
import java.util.Set;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import java.util.stream.Stream;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.commands.arguments.blocks.BlockStateParser;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.Holder;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.core.registries.Registries;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.tags.BiomeTags;
import net.minecraft.world.attribute.BedRule;
import net.minecraft.world.attribute.EnvironmentAttribute;
import net.minecraft.world.attribute.EnvironmentAttributes;
import net.minecraft.world.clock.ClockTimeMarkers;
import net.minecraft.world.clock.WorldClock;
import net.minecraft.world.level.ChunkPos;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.biome.Biome;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.portal.PortalShape;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.chunk.ChunkAccess;
import net.minecraft.world.level.chunk.status.ChunkStatus;
import net.minecraft.world.level.dimension.DimensionType;
import net.minecraft.world.level.dimension.LevelStem;
import net.minecraft.world.level.levelgen.presets.WorldPreset;
import net.minecraft.world.level.levelgen.presets.WorldPresets;
import net.minecraft.world.level.levelgen.structure.Structure;
import net.minecraft.world.level.levelgen.structure.StructureSet;
import net.minecraft.world.level.levelgen.structure.StructureStart;
import net.minecraft.world.level.levelgen.structure.placement.RandomSpreadStructurePlacement;
import net.minecraft.world.level.storage.DerivedLevelData;
import net.minecraft.world.level.storage.LevelStorageSource;

/**
 * Parity of the World designer against the real game (ADR 0139 D13; plan brief B928): the designs of
 * {@code fixtures/world-designer-parity}, lowered by the worldgen plugin, measured on the real server.
 *
 * <p>The fixture has two groups per target ({@code mc-<v>/a/lowered}, {@code mc-<v>/b/lowered}), each a fixture jar of
 * its own loaded by its own server run (the parity build's {@code worldDesignerParityA} and {@code B} tasks): the two
 * ends of a control share an element id, so their noises share their random fields (a design's noise ids are fixed,
 * ADR 0139 D2), and one data pack cannot hold an id twice. For every world preset of the namespace {@code wdp} and
 * each of {@link #SEEDS} the test builds a level of the preset's stem that {@code designs.json} names (the overworld,
 * or since B1041 the Nether or the End) through the {@link WorldgenLevels} seam and samples it as that file says:
 *
 * <ul>
 *   <li>{@code biomes}: a {@code 16 x 16} biome grid 384 blocks apart at the sea level's quart and two transects of
 *       192 points 64 blocks apart, all from fresh chunks after the generator's biome step alone;
 *   <li>{@code terrain}: a {@code 16 x 16} grid 384 apart, the transects and four clusters of {@code 3 x 3} chunks at
 *       the {@code terrain} status (B920 S11: the terrain status first makes every chunk within 8 of a sample, so
 *       clusters share their neighbours), 16 columns a chunk: the surface height, its block, the fluid above it, the
 *       highest deepslate, cave air, water and lava, the vein blocks; the whole column as runs for the cluster's centre
 *       chunk (64 columns a seed, for {@code @msm/terrain}'s floors); and the carved cells of each chunk against a twin
 *       level without carvers ({@link WorldgenLevels#twin}, B1030 S24; {@link CarvedCells}), as runs for the centre
 *       chunks;
 *   <li>{@code nether} (B1041): the terrain sample over the Nether stem, and the roof, ceiling, floor and lava sea of
 *       each column, the air and lava between the floor and the ceiling, the solid cells by block;
 *   <li>{@code end} (B1041): the biome grid, the middle's biomes, the base-column heights over the middle island and
 *       the outer islands, and the dragon fight's pillars, their obsidian and the ten end crystals (a miss fails the
 *       test, as the middle's biome where it is not {@code minecraft:the_end});
 *   <li>{@code ores}: the grid, and diamond ore in 16 chunks at the {@code features} status, and the village starts at
 *       the {@code minecraft:villages} set's potential chunks with the structure's own biome check.
 * </ul>
 *
 * <p>A design marked {@code grid} also records base heights on B920's grid of 100 chunks (B1030 S28: the widened How
 * tall are the mountains and How jagged), and one marked {@code longRun} the carved counts at the
 * {@link #LONG_RUN_SEEDS} beyond the three (B1036's note: the engine's long-run carved share against the game's).
 *
 * <p>Without {@code MSM_WORLD_DESIGNER_UPDATE} the measurements must equal the group's section of the target's
 * {@code expectations.json} exactly; with it the test rewrites that section. The directions of the controls and the
 * floors are checked by {@code @msm/terrain}'s {@code design-parity.test.ts} from the same file. Times (a chunk at the
 * terrain status, by design, and vanilla's own overworld for comparison) are printed, never recorded: they vary.
 *
 * <p>{@link #ownDimensionType} (B920 S6, ADR 0139 D13) checks the tall design's own dimension type on the server: its
 * clock, timelines and attributes are the overworld's, its bed rule and sky follow the overworld's clock by day and by
 * night, the overworld clock's wake-up marker ends the night (what the game does when everyone sleeps), and a Nether
 * portal can be built and found below and above the overworld's old height. Run with
 * {@code --gametest-filter msm_parity_tests:world_designer_parity_test_*}.
 */
public class WorldDesignerParityTest {
    static final String NAMESPACE = "wdp";
    static final String FIXTURE_ENV = "MSM_WORLD_DESIGNER_FIXTURE";
    static final String TARGET_ENV = "MSM_WORLD_DESIGNER_TARGET";
    static final String GROUP_ENV = "MSM_WORLD_DESIGNER_GROUP";
    static final String UPDATE_ENV = "MSM_WORLD_DESIGNER_UPDATE";
    /** For local runs only: measure just these designs (comma list of ids), print, check and write nothing. */
    static final String ONLY_ENV = "MSM_WORLD_DESIGNER_ONLY";
    static final int FORMAT = 1;
    static final String LOG = "[msm world designer parity] ";

    /** The three seeds of B920 (as {@link WorldgenParityTest}). */
    static final long[] SEEDS = WorldgenParityTest.SEEDS;

    /**
     * The biome grid of a terrain design and of a biomes design: points a side, blocks apart. Both 16 x 16 (B920 S11):
     * a 32 x 32 grid for the biomes designs doubled 26.4's run, whose biome step fills a whole chunk for each point.
     */
    static final int TERRAIN_GRID = 16;
    static final int TERRAIN_GRID_STEP = 384;
    static final int BIOMES_GRID = 16;
    static final int BIOMES_GRID_STEP = 384;
    /** The transects: points, blocks apart, first point. */
    static final int TRANSECT = 192;
    static final int TRANSECT_STEP = 64;
    static final int TRANSECT_START = -6144;
    /** The centre chunks of the four terrain clusters of 3 x 3 chunks, 1,280 blocks apart. */
    static final int[][] CLUSTERS = WorldgenParityTest.CARVED_CLUSTERS;
    /** The ore chunks: 4 x 4, 9 chunks apart (B920 S4). */
    static final int ORE_CHUNKS = 4;
    static final int ORE_STEP = 9;
    /** Village regions each way of the origin (B920 S4: 64 potential spots). */
    static final int VILLAGE_REGIONS = 4;
    /**
     * Of the potential spots whose biome lets a plains village start, the first this many are started in full: a
     * village start assembles the whole village (about 1.4 s each here), so all 64 cost about 270 s a design (B928).
     */
    static final int VILLAGE_STARTS_TRIED = 4;
    /**
     * The carved cells' long-run seeds (B1041): the three seeds and seven more ({@link WorldgenParityTest}'s), read for
     * the designs marked {@code longRun}, since the preview engine's carvers were calibrated on the three (B1036).
     */
    static final long[] LONG_RUN_SEEDS = WorldgenParityTest.LONG_RUN_SEEDS;
    /**
     * The biome of every twin level (B1041, B1030 S24): the land kind of my own of the {@code own} pair, which both
     * groups hold, lowered with no carvers. A twin is made only to the {@code terrain} status, so its features never
     * run.
     */
    static final String UNCARVED_BIOME = NAMESPACE + ":own/deep";
    /**
     * B920's grid of 100 chunks (B1030 S28): 25 clusters of 2 x 2 chunks, 40 chunks (640 blocks) apart, 16 columns a
     * chunk, base-column surface heights; read for the designs marked {@code grid} (How tall are the mountains, How
     * jagged), since the four terrain clusters hold almost no mountains.
     */
    static final int GRID_CHUNKS = 10;
    static final int GRID_SPACING = 40;
    /** The End's middle (B1030 S20): biomes at 9 x 9 points this far apart; those within the radius are the_end. */
    static final int END_MIDDLE_POINTS = 9;
    static final int END_MIDDLE_STEP = 200;
    static final int END_MIDDLE_RADIUS = 1024;
    /** The End's base columns: the middle island (step, half span) and the outer islands (B1030 S19). */
    static final int END_MID_STEP = 16;
    static final int END_MID_SPAN = 256;
    static final int END_OUTER_STEP = 128;
    static final int END_OUTER_SPAN = 4096;
    /** The dragon fight's pillars an End must hold, each with obsidian and a crystal (B1030 S18, S23). */
    static final int END_SPIKES = 10;

    // --- the designs ---------------------------------------------------------------------------------------------

    @GameTest(maxTicks = 20)
    public void measuresDesigns(GameTestHelper helper) throws IOException {
        MinecraftServer server = helper.getLevel().getServer();
        Path fixture = fixture();
        String target = env(TARGET_ENV);
        String group = env(GROUP_ENV);
        Map<String, Design> samples = samples(fixture, group);
        Map<Identifier, LevelStem> stems = stems(server, samples);
        String only = System.getenv(ONLY_ENV);
        if (only != null && !only.isBlank()) {
            List<String> ids = List.of(only.split(","));
            samples.keySet().retainAll(ids);
            stems.keySet().removeIf(id -> !ids.contains(id.toString()));
        }
        helper.assertTrue(stems.keySet().stream().map(Identifier::toString).toList()
                .equals(new ArrayList<>(samples.keySet())),
                "the server's " + NAMESPACE + " world presets " + stems.keySet() + " are not designs.json's group "
                        + group + " " + samples.keySet());

        JsonObject measured = new JsonObject();
        List<String> fight = new ArrayList<>();
        long all = System.nanoTime();
        Path dir = Files.createTempDirectory("msm-world-designer-parity");
        try (LevelStorageSource.LevelStorageAccess storage = LevelStorageSource.createDefault(dir).createAccess("w")) {
            for (Map.Entry<Identifier, LevelStem> entry : stems.entrySet()) {
                String id = entry.getKey().toString();
                Design design = samples.get(id);
                long start = System.nanoTime();
                Timing timing = new Timing();
                measured.add(id, measure(server, storage, entry.getKey(), entry.getValue(), design, timing, fight));
                System.out.println(LOG + target + " " + group + " " + id + " (" + design.sample()
                        + (design.grid() ? ", grid" : "") + (design.longRun() ? ", long run" : "") + ") measured in "
                        + (System.nanoTime() - start) / 1_000_000 + " ms" + timing.describe() + ", " + heap());
            }
            if (group.equals("a")) timeVanillaOverworld(server, storage, target);
        } finally {
            deleteTree(dir);
        }
        System.out.println(LOG + target + " " + group + ": " + stems.size() + " designs in "
                + (System.nanoTime() - all) / 1_000_000 + " ms");
        // Every End of a design keeps the_end in the middle, and with it the fight's pillars and crystals (S18, S23),
        // whether the run checks or rewrites the file.
        helper.assertTrue(fight.isEmpty(), "the End of a design: " + String.join("; ", fight));

        if (only != null && !only.isBlank()) {
            helper.succeed();
            return;
        }
        Path file = fixture.resolve(target).resolve("expectations.json");
        if (System.getenv(UPDATE_ENV) != null) {
            writeExpectations(file, target, group, measured);
            System.out.println(LOG + "wrote " + target + " group " + group + " to " + file);
            helper.succeed();
            return;
        }
        helper.assertTrue(Files.isRegularFile(file), "no " + file + "; run the parity build's worldDesignerParity"
                + " task with -PupdateWorldDesignerParity");
        JsonObject root = JsonParser.parseString(Files.readString(file, StandardCharsets.UTF_8)).getAsJsonObject();
        JsonObject groups = root.getAsJsonObject("groups");
        JsonObject expected = groups == null || !groups.has(group) ? null
                : groups.getAsJsonObject(group).getAsJsonObject("designs");
        helper.assertTrue(expected != null, file + " has no group " + group);
        List<String> problems = compare(expected, measured);
        helper.assertTrue(problems.isEmpty(), "the real game differs from " + target + "'s expectations.json, group "
                + group + ": " + String.join("; ", problems.subList(0, Math.min(problems.size(), 10)))
                + (problems.size() > 10 ? "; and " + (problems.size() - 10) + " more" : ""));
        helper.succeed();
    }

    /**
     * Every world preset of the fixture's namespace, by id: the stem its design samples (designs.json's
     * {@code dimension}: the overworld, the Nether or the End, B1041), the overworld for a preset not in the list.
     */
    private static Map<Identifier, LevelStem> stems(MinecraftServer server, Map<String, Design> designs) {
        Map<Identifier, LevelStem> out = new TreeMap<>(Comparator.comparing(Identifier::toString));
        server.registryAccess().lookupOrThrow(Registries.WORLD_PRESET).listElements().forEach(preset -> {
            Identifier id = preset.key().identifier();
            if (!id.getNamespace().equals(NAMESPACE)) return;
            Design design = designs.get(id.toString());
            String dimension = design == null ? "minecraft:overworld" : design.dimension();
            LevelStem stem = preset.value().createWorldDimensions().dimensions()
                    .get(ResourceKey.create(Registries.LEVEL_STEM, Identifier.parse(dimension)));
            if (stem == null) throw new IllegalStateException("world preset " + id + " has no " + dimension);
            out.put(id, stem);
        });
        return out;
    }

    /** A level of {@code stem} at {@code seed} through the seam, keyed under the design's id. */
    private static ServerLevel level(MinecraftServer server, LevelStorageSource.LevelStorageAccess storage,
            Identifier id, String name, LevelStem stem, long seed) {
        ResourceKey<Level> key = ResourceKey.create(Registries.DIMENSION,
                Identifier.fromNamespaceAndPath(NAMESPACE, id.getPath() + "/" + name + "_" + Long.toString(seed)));
        return WorldgenLevels.create(server, storage,
                new DerivedLevelData(server.getWorldData(), server.getWorldData().overworldData()), key, stem, seed);
    }

    private static void close(ServerLevel level) {
        if (level == null) return;
        WorldgenLevels.close(level);
        CLOSED.add(new java.lang.ref.WeakReference<>(level));
    }

    private static JsonObject measure(MinecraftServer server, LevelStorageSource.LevelStorageAccess storage,
            Identifier id, LevelStem stem, Design design, Timing timing, List<String> fight) {
        String sample = design.sample();
        DimensionType type = stem.type().value();
        int minY = type.minY();
        int height = type.height();
        Palette blocks = new Palette();
        Palette biomes = new Palette();
        Map<String, Holder<Biome>> biomeHolders = new LinkedHashMap<>();
        JsonObject seeds = new JsonObject();
        int sea = 0;
        int qy = 0;
        boolean carves = sample.equals("terrain") || sample.equals("nether");
        LevelStem twinStem = carves ? WorldgenLevels.twin(stem, uncarved(server)) : null;
        for (long seed : SEEDS) {
            ServerLevel level = level(server, storage, id, "seed", stem, seed);
            ServerLevel twin = null;
            try {
                if (carves) twin = level(server, storage, id, "twin", twinStem, seed);
                sea = level.getChunkSource().getGenerator().getSeaLevel();
                qy = Math.max(minY, Math.min(minY + height - 1, sea)) >> 2;
                JsonObject one = new JsonObject();
                boolean wide = sample.equals("biomes");
                int n = wide ? BIOMES_GRID : TERRAIN_GRID;
                int step = wide ? BIOMES_GRID_STEP : TERRAIN_GRID_STEP;
                JsonArray grid = new JsonArray();
                for (int[] point : grid(n, step)) {
                    grid.add(biomeAt(level, point[0], qy, point[1], biomes, biomeHolders));
                }
                one.add("grid", grid);
                for (String axis : new String[] {"tx", "tz"}) {
                    JsonArray line = new JsonArray();
                    for (int[] point : transect(axis)) {
                        line.add(biomeAt(level, point[0], qy, point[1], biomes, biomeHolders));
                    }
                    one.add(axis, line);
                }
                if (carves) terrain(level, twin, one, blocks, minY, height, sea, timing);
                if (sample.equals("nether")) nether(level, one, minY, height);
                if (sample.equals("ores")) ores(server, level, seed, qy, one);
                if (sample.equals("end")) end(level, one, biomes, biomeHolders, id + " seed " + seed, fight);
                if (design.grid()) one.add("hg", gridHeights(level));
                seeds.add(Long.toString(seed), one);
            } finally {
                close(level);
                close(twin);
            }
        }
        JsonObject out = new JsonObject();
        if (design.longRun()) out.add("longRun", longRun(server, storage, id, stem, twinStem, minY, height));
        out.addProperty("sample", sample);
        out.addProperty("minY", minY);
        out.addProperty("height", height);
        out.addProperty("sea", sea);
        out.addProperty("qy", qy);
        out.add("biomes", biomes.json());
        out.add("biomeInfo", biomeInfo(biomeHolders));
        out.add("blocks", blocks.json());
        out.add("seeds", seeds);
        return out;
    }

    /** The stored biome at a block's quart from a fresh chunk after the biome step alone. */
    private static int biomeAt(ServerLevel level, int x, int qy, int z, Palette biomes,
            Map<String, Holder<Biome>> holders) {
        ChunkAccess chunk = WorldgenLevels.biomeChunk(level, x >> 4, z >> 4);
        Holder<Biome> biome = WorldgenLevels.stored(chunk, x >> 2, qy, z >> 2);
        String name = biome.getRegisteredName();
        holders.putIfAbsent(name, biome);
        return biomes.index(name);
    }

    /**
     * What the measures need of each biome: its kind by vanilla's biome tags (ocean, river, beach, else land) and its
     * base temperature to three decimals (the climate the warm share and the mean temperature read).
     */
    private static JsonObject biomeInfo(Map<String, Holder<Biome>> holders) {
        JsonObject out = new JsonObject();
        for (Map.Entry<String, Holder<Biome>> entry : holders.entrySet()) {
            Holder<Biome> biome = entry.getValue();
            JsonObject one = new JsonObject();
            String kind = biome.is(BiomeTags.IS_OCEAN) ? "ocean"
                    : biome.is(BiomeTags.IS_RIVER) ? "river"
                    : biome.is(BiomeTags.IS_BEACH) ? "beach" : "land";
            one.addProperty("kind", kind);
            one.addProperty("temperature", Math.round(biome.value().getBaseTemperature() * 1000) / 1000.0);
            out.add(entry.getKey(), one);
        }
        return out;
    }

    /** Block x and z of an {@code n x n} grid {@code step} apart around the origin. */
    static List<int[]> grid(int n, int step) {
        List<int[]> out = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            for (int j = 0; j < n; j++) out.add(new int[] {(i - n / 2) * step + 8, (j - n / 2) * step + 8});
        }
        return out;
    }

    /** Block x and z of a transect along x ({@code tx}) or z ({@code tz}). */
    static List<int[]> transect(String axis) {
        List<int[]> out = new ArrayList<>();
        for (int k = 0; k < TRANSECT; k++) {
            int a = TRANSECT_START + TRANSECT_STEP * k + 8;
            out.add(axis.equals("tx") ? new int[] {a, 8} : new int[] {8, a});
        }
        return out;
    }

    /** The terrain chunks: for each cluster its nine chunks, the centre first. */
    static List<int[]> terrainChunks() {
        List<int[]> out = new ArrayList<>();
        for (int[] centre : CLUSTERS) {
            out.add(new int[] {centre[0], centre[1]});
            for (int dx = -1; dx <= 1; dx++) {
                for (int dz = -1; dz <= 1; dz++) {
                    if (dx != 0 || dz != 0) out.add(new int[] {centre[0] + dx, centre[1] + dz});
                }
            }
        }
        return out;
    }

    /** Block x and z of the terrain columns: 16 a chunk (every fourth block from 1), chunk by chunk. */
    static List<int[]> terrainColumns() {
        List<int[]> out = new ArrayList<>();
        for (int[] chunk : terrainChunks()) {
            for (int i = 0; i < 4; i++) {
                for (int j = 0; j < 4; j++) out.add(new int[] {chunk[0] * 16 + 1 + 4 * i, chunk[1] * 16 + 1 + 4 * j});
            }
        }
        return out;
    }

    private static void terrain(ServerLevel level, ServerLevel twin, JsonObject one, Palette blocks, int minY,
            int height, int sea, Timing timing) {
        JsonArray carved = new JsonArray();
        JsonArray carvedRuns = new JsonArray();
        JsonArray h = new JsonArray();
        JsonArray top = new JsonArray();
        JsonArray wet = new JsonArray();
        JsonArray deep = new JsonArray();
        JsonArray columns = new JsonArray();
        JsonArray base = new JsonArray();
        var generator = level.getChunkSource().getGenerator();
        var randomState = level.getChunkSource().randomState();
        long caveAir = 0, caveWater = 0, caveLava = 0, caveCells = 0, veins = 0;
        BlockPos.MutableBlockPos pos = new BlockPos.MutableBlockPos();
        int maxY = minY + height - 1;
        List<int[]> chunks = terrainChunks();
        for (int c = 0; c < chunks.size(); c++) {
            int cx = chunks.get(c)[0];
            int cz = chunks.get(c)[1];
            long t = System.nanoTime();
            ChunkAccess chunk = level.getChunkSource().getChunk(cx, cz, ChunkStatus.TERRAIN, true);
            timing.add(System.nanoTime() - t);
            boolean centre = c % 9 == 0;
            // The carved cells (B1041, B1030 S24): against the twin's chunk; as runs for the centre chunks.
            ChunkAccess uncarved = twin.getChunkSource().getChunk(cx, cz, ChunkStatus.TERRAIN, true);
            JsonArray runs = centre ? new JsonArray() : null;
            carved.add(CarvedCells.count(chunk, uncarved, minY, height, runs));
            if (centre) carvedRuns.add(runs);
            for (int i = 0; i < 4; i++) {
                for (int j = 0; j < 4; j++) {
                    int x = cx * 16 + 1 + 4 * i;
                    int z = cz * 16 + 1 + 4 * j;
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
                    top.add(blocks.index(BuiltInRegistries.BLOCK.getKey(topState.getBlock()).toString()));
                    BlockState above = chunk.getBlockState(pos.set(x, Math.min(maxY, surface + 1), z));
                    wet.add(above.getFluidState().isEmpty() ? 0 : (above.is(Blocks.LAVA) ? 2 : 1));
                    deep.add(deepTop);
                    for (int y = minY + 6; y < surface - 6; y++) {
                        BlockState s = chunk.getBlockState(pos.set(x, y, z));
                        caveCells++;
                        if (s.isAir()) caveAir++;
                        else if (s.is(Blocks.WATER)) caveWater++;
                        else if (s.is(Blocks.LAVA)) caveLava++;
                    }
                    if (centre) {
                        columns.add(runs(chunk, blocks, x, z, minY, height));
                        var column = generator.getBaseColumn(x, z, level, randomState);
                        base.add(classRuns(column::getBlock, minY, height));
                    }
                }
            }
        }
        one.add("h", h);
        one.add("top", top);
        one.add("wet", wet);
        one.add("deep", deep);
        one.add("columns", columns);
        one.add("base", base);
        JsonObject cave = new JsonObject();
        cave.addProperty("air", caveAir);
        cave.addProperty("water", caveWater);
        cave.addProperty("lava", caveLava);
        cave.addProperty("cells", caveCells);
        one.add("cave", cave);
        one.addProperty("veins", veins);
        one.add("carved", carved);
        one.add("carvedRuns", carvedRuns);
    }

    /**
     * The Nether's own measures (B1041, B1030 S15) over the terrain columns: for each column (in the terrain columns'
     * order) the top of the roof (the highest solid block), the ceiling (the lowest block of the top solid run), the
     * floor (the top of the lowest solid run) and the top of the lava sea (lava with air above it inside the band
     * between the floor and the ceiling, the level's bottom less one where there is none); over all columns the air,
     * lava and cells of that band, and the solid cells by block (bedrock left out).
     */
    private static void nether(ServerLevel level, JsonObject one, int minY, int height) {
        JsonArray roof = new JsonArray();
        JsonArray ceiling = new JsonArray();
        JsonArray floor = new JsonArray();
        JsonArray lava = new JsonArray();
        long air = 0, lavaCells = 0, cells = 0;
        Map<String, Long> solids = new TreeMap<>();
        BlockPos.MutableBlockPos pos = new BlockPos.MutableBlockPos();
        for (int[] at : terrainChunks()) {
            ChunkAccess chunk = level.getChunkSource().getChunk(at[0], at[1], ChunkStatus.TERRAIN, true);
            for (int i = 0; i < 4; i++) {
                for (int j = 0; j < 4; j++) {
                    int x = at[0] * 16 + 1 + 4 * i;
                    int z = at[1] * 16 + 1 + 4 * j;
                    BlockState[] column = new BlockState[height];
                    for (int y = 0; y < height; y++) column[y] = chunk.getBlockState(pos.set(x, minY + y, z));
                    int top = height - 1;
                    while (top >= 0 && CarvedCells.classOf(column[top]) != 0) top--;
                    int ceil = top;
                    while (ceil > 0 && CarvedCells.classOf(column[ceil - 1]) == 0) ceil--;
                    int bottom = 0;
                    while (bottom + 1 < height && CarvedCells.classOf(column[bottom + 1]) == 0) bottom++;
                    int lavaTop = -1;
                    for (int y = bottom + 1; y < ceil; y++) {
                        cells++;
                        if (column[y].isAir()) air++;
                        else if (column[y].is(Blocks.LAVA)) {
                            lavaCells++;
                            if (y + 1 < height && column[y + 1].isAir()) lavaTop = y;
                        }
                    }
                    for (BlockState s : column) {
                        if (CarvedCells.classOf(s) != 0 || s.is(Blocks.BEDROCK)) continue;
                        solids.merge(BuiltInRegistries.BLOCK.getKey(s.getBlock()).toString(), 1L, Long::sum);
                    }
                    roof.add(minY + top);
                    ceiling.add(minY + ceil);
                    floor.add(minY + bottom);
                    lava.add(minY + lavaTop);
                }
            }
        }
        one.add("roof", roof);
        one.add("ceiling", ceiling);
        one.add("floor", floor);
        one.add("lavaTop", lava);
        JsonObject band = new JsonObject();
        band.addProperty("air", air);
        band.addProperty("lava", lavaCells);
        band.addProperty("cells", cells);
        one.add("band", band);
        JsonObject solid = new JsonObject();
        solids.forEach(solid::addProperty);
        one.add("solids", solid);
    }

    /**
     * The End's measures (B1041, B1030 S18 to S20, S23): the biomes of the middle ({@link #END_MIDDLE_POINTS} squared
     * points {@link #END_MIDDLE_STEP} apart, palette indexes), the base columns' surface heights over the middle
     * island and over the outer islands, and what a GameTest sees of the dragon fight: the ten pillars' positions,
     * obsidian at each once its chunk is decorated, and the end crystals in the decorated chunks. Every middle point
     * within {@link #END_MIDDLE_RADIUS} blocks must be {@code the_end} and every pillar must stand with its crystal;
     * a miss is added to {@code fight}.
     */
    private static void end(ServerLevel level, JsonObject one, Palette biomes, Map<String, Holder<Biome>> holders,
            String where, List<String> fight) {
        JsonArray middle = new JsonArray();
        int notEnd = 0;
        for (int i = 0; i < END_MIDDLE_POINTS; i++) {
            for (int j = 0; j < END_MIDDLE_POINTS; j++) {
                int x = (i - END_MIDDLE_POINTS / 2) * END_MIDDLE_STEP + 8;
                int z = (j - END_MIDDLE_POINTS / 2) * END_MIDDLE_STEP + 8;
                int index = biomeAt(level, x, 0, z, biomes, holders);
                middle.add(index);
                if ((long) x * x + (long) z * z <= (long) END_MIDDLE_RADIUS * END_MIDDLE_RADIUS
                        && !biomes.names.get(index).equals("minecraft:the_end")) {
                    notEnd++;
                }
            }
        }
        one.add("middle", middle);
        if (notEnd > 0) fight.add(where + ": " + notEnd + " middle points are not minecraft:the_end");
        one.add("midTop", baseTops(level, END_MID_STEP, END_MID_SPAN));
        one.add("outerTop", baseTops(level, END_OUTER_STEP, END_OUTER_SPAN));

        var spikes = net.minecraft.world.level.levelgen.feature.EndSpikeFeature.getSpikesForLevel(level);
        int withObsidian = 0;
        int crystals = 0;
        BlockPos.MutableBlockPos pos = new BlockPos.MutableBlockPos();
        for (var spike : spikes) {
            int x = spike.getCenterX();
            int z = spike.getCenterZ();
            ChunkAccess chunk = level.getChunkSource().getChunk(x >> 4, z >> 4, ChunkStatus.FEATURES, true);
            int obsidian = 0;
            for (int y = level.getMinY(); y < level.getMinY() + level.getHeight(); y++) {
                if (chunk.getBlockState(pos.set(x, y, z)).is(Blocks.OBSIDIAN)) obsidian++;
            }
            if (obsidian > 0) withObsidian++;
            if (chunk instanceof net.minecraft.world.level.chunk.ProtoChunk proto) {
                for (var tag : proto.getEntities()) {
                    if (tag.toString().contains("minecraft:end_crystal")) crystals++;
                }
            }
        }
        JsonObject f = new JsonObject();
        f.addProperty("spikes", spikes.size());
        f.addProperty("spikesWithObsidian", withObsidian);
        f.addProperty("crystals", crystals);
        one.add("fight", f);
        if (spikes.size() != END_SPIKES || withObsidian != END_SPIKES || crystals != END_SPIKES) {
            fight.add(where + ": " + spikes.size() + " pillars, " + withObsidian + " with obsidian, " + crystals
                    + " crystals (" + END_SPIKES + " of each expected)");
        }
    }

    /** The highest solid block of the generator's base column, the level's bottom less one where there is none. */
    private static int baseTop(ServerLevel level, int x, int z) {
        var generator = level.getChunkSource().getGenerator();
        var column = generator.getBaseColumn(x, z, level, level.getChunkSource().randomState());
        for (int y = level.getMinY() + level.getHeight() - 1; y >= level.getMinY(); y--) {
            if (CarvedCells.classOf(column.getBlock(y)) == 0) return y;
        }
        return level.getMinY() - 1;
    }

    /** Base-column surface heights on a square grid {@code step} apart over {@code -span..span}, x outer. */
    private static JsonArray baseTops(ServerLevel level, int step, int span) {
        JsonArray out = new JsonArray();
        for (int x = -span; x <= span; x += step) {
            for (int z = -span; z <= span; z += step) out.add(baseTop(level, x, z));
        }
        return out;
    }

    /** The chunks of B920's grid of 100 (B1030 S28): 25 clusters of 2 x 2 chunks, 40 chunks apart. */
    static List<int[]> gridChunks() {
        List<int[]> out = new ArrayList<>();
        for (int i = 0; i < GRID_CHUNKS; i++) {
            for (int j = 0; j < GRID_CHUNKS; j++) {
                out.add(new int[] {(i / 2 - GRID_CHUNKS / 4) * GRID_SPACING + i % 2,
                        (j / 2 - GRID_CHUNKS / 4) * GRID_SPACING + j % 2});
            }
        }
        return out;
    }

    /** Base-column surface heights on B920's grid: 16 columns a chunk (every fourth block from 1), chunk by chunk. */
    private static JsonArray gridHeights(ServerLevel level) {
        JsonArray out = new JsonArray();
        for (int[] chunk : gridChunks()) {
            for (int i = 0; i < 4; i++) {
                for (int j = 0; j < 4; j++) out.add(baseTop(level, chunk[0] * 16 + 1 + 4 * i, chunk[1] * 16 + 1 + 4 * j));
            }
        }
        return out;
    }

    /**
     * The carved cells of the terrain chunks at the long-run seeds that are not {@link #SEEDS} (B1041): per seed the
     * count of each chunk, in the terrain chunks' order.
     */
    private static JsonObject longRun(MinecraftServer server, LevelStorageSource.LevelStorageAccess storage,
            Identifier id, LevelStem stem, LevelStem twinStem, int minY, int height) {
        JsonObject out = new JsonObject();
        for (long seed : LONG_RUN_SEEDS) {
            if (java.util.Arrays.stream(SEEDS).anyMatch(s -> s == seed)) continue;
            ServerLevel level = level(server, storage, id, "long", stem, seed);
            ServerLevel twin = null;
            try {
                twin = level(server, storage, id, "longtwin", twinStem, seed);
                JsonArray counts = new JsonArray();
                for (int[] at : terrainChunks()) {
                    ChunkAccess chunk = level.getChunkSource().getChunk(at[0], at[1], ChunkStatus.TERRAIN, true);
                    ChunkAccess uncarved = twin.getChunkSource().getChunk(at[0], at[1], ChunkStatus.TERRAIN, true);
                    counts.add(CarvedCells.count(chunk, uncarved, minY, height, null));
                }
                out.add(Long.toString(seed), counts);
            } finally {
                close(level);
                close(twin);
            }
        }
        return out;
    }

    /** The twin levels' biome. */
    private static Holder<Biome> uncarved(MinecraftServer server) {
        return server.registryAccess().lookupOrThrow(Registries.BIOME)
                .getOrThrow(ResourceKey.create(Registries.BIOME, Identifier.parse(UNCARVED_BIOME)));
    }

    /**
     * The generator's base column by y (its density and aquifers, before the surface rule and the carvers: what the
     * preview engine draws, which has no carvers) as runs from the bottom up of a class, then a length: 0 solid,
     * 1 water, 2 lava, 3 air.
     */
    private static JsonArray classRuns(java.util.function.IntFunction<BlockState> column, int minY, int height) {
        JsonArray out = new JsonArray();
        int last = -1;
        int length = 0;
        for (int y = minY; y < minY + height; y++) {
            BlockState s = column.apply(y);
            // 26.4's base column marks solid blocks with null (its NoiseColumn.SOLID).
            int c = s == null ? 0 : s.isAir() ? 3 : s.is(Blocks.WATER) ? 1 : s.is(Blocks.LAVA) ? 2 : 0;
            if (c == last) {
                length++;
                continue;
            }
            if (last >= 0) {
                out.add(last);
                out.add(length);
            }
            last = c;
            length = 1;
        }
        out.add(last);
        out.add(length);
        return out;
    }

    /** The column as runs from the bottom up: palette index, then length, repeated. */
    private static JsonArray runs(ChunkAccess chunk, Palette blocks, int x, int z, int minY, int height) {
        JsonArray out = new JsonArray();
        int last = -1;
        int length = 0;
        BlockPos.MutableBlockPos pos = new BlockPos.MutableBlockPos();
        for (int y = minY; y < minY + height; y++) {
            int index = blocks.index(BlockStateParser.serialize(chunk.getBlockState(pos.set(x, y, z))));
            if (index == last) {
                length++;
                continue;
            }
            if (last >= 0) {
                out.add(last);
                out.add(length);
            }
            last = index;
            length = 1;
        }
        out.add(last);
        out.add(length);
        return out;
    }

    /** Diamond ore in 16 chunks at the features status, and the village starts (B920 S4). */
    private static void ores(MinecraftServer server, ServerLevel level, long seed, int qy, JsonObject one) {
        long t0 = System.nanoTime();
        long diamond = 0;
        BlockPos.MutableBlockPos pos = new BlockPos.MutableBlockPos();
        for (int i = 0; i < ORE_CHUNKS; i++) {
            for (int j = 0; j < ORE_CHUNKS; j++) {
                int cx = i * ORE_STEP;
                int cz = j * ORE_STEP;
                ChunkAccess chunk = level.getChunkSource().getChunk(cx, cz, ChunkStatus.FEATURES, true);
                for (int x = 0; x < 16; x++) {
                    for (int z = 0; z < 16; z++) {
                        for (int y = chunk.getMinY(); y < chunk.getMinY() + chunk.getHeight(); y++) {
                            BlockState b = chunk.getBlockState(pos.set(cx * 16 + x, y, cz * 16 + z));
                            if (b.is(Blocks.DIAMOND_ORE) || b.is(Blocks.DEEPSLATE_DIAMOND_ORE)) diamond++;
                        }
                    }
                }
            }
        }
        one.addProperty("diamond", diamond);

        Holder<StructureSet> set = server.registryAccess().lookupOrThrow(Registries.STRUCTURE_SET)
                .getOrThrow(ResourceKey.create(Registries.STRUCTURE_SET, Identifier.withDefaultNamespace("villages")));
        Holder<Structure> plains = server.registryAccess().lookupOrThrow(Registries.STRUCTURE)
                .getOrThrow(ResourceKey.create(Registries.STRUCTURE, Identifier.withDefaultNamespace("village_plains")));
        RandomSpreadStructurePlacement placement = (RandomSpreadStructurePlacement) set.value().placement();
        long t1 = System.nanoTime();
        int potential = 0;
        int biomeOk = 0;
        int tried = 0;
        int started = 0;
        for (int rx = -VILLAGE_REGIONS; rx < VILLAGE_REGIONS; rx++) {
            for (int rz = -VILLAGE_REGIONS; rz < VILLAGE_REGIONS; rz++) {
                ChunkPos p = placement.getPotentialStructureChunk(seed, rx * placement.spacing(),
                        rz * placement.spacing());
                potential++;
                // The biome the chunk's middle stores at the sea level's quart, from the biome step alone.
                ChunkAccess chunk = WorldgenLevels.biomeChunk(level, p.x(), p.z());
                Holder<Biome> biome = WorldgenLevels.stored(chunk, (p.x() << 2) + 2, qy, (p.z() << 2) + 2);
                if (!plains.value().biomes().contains(biome)) continue;
                biomeOk++;
                if (tried >= VILLAGE_STARTS_TRIED) continue;
                tried++;
                // The run's server has generate-structures=false, so the chunk pipeline makes no starts; the start
                // is made as the structure step makes it, with the structure's own biome check (the seam).
                StructureStart start = WorldgenLevels.start(plains, level, seed, p, plains.value().biomes()::contains);
                if (start != null) started++;
            }
        }
        one.addProperty("villagePotential", potential);
        one.addProperty("villageBiome", biomeOk);
        one.addProperty("villageTried", tried);
        one.addProperty("villageStarts", started);
        System.out.println(LOG + "ores of seed " + seed + ": diamond " + (t1 - t0) / 1_000_000 + " ms, villages "
                + (System.nanoTime() - t1) / 1_000_000 + " ms");
    }

    /** Vanilla's own overworld (the normal preset) at the terrain status: the time only, printed (B928). */
    private static void timeVanillaOverworld(MinecraftServer server, LevelStorageSource.LevelStorageAccess storage,
            String target) {
        Optional<LevelStem> stem = server.registryAccess().lookupOrThrow(Registries.WORLD_PRESET)
                .getOrThrow(WorldPresets.NORMAL).value().overworld();
        if (stem.isEmpty()) return;
        Timing timing = new Timing();
        for (long seed : SEEDS) {
            ResourceKey<Level> key = ResourceKey.create(Registries.DIMENSION,
                    Identifier.fromNamespaceAndPath(NAMESPACE, "vanilla_overworld/seed_" + Long.toString(seed)));
            ServerLevel level = WorldgenLevels.create(server, storage,
                    new DerivedLevelData(server.getWorldData(), server.getWorldData().overworldData()), key,
                    stem.get(), seed);
            try {
                for (int[] chunk : terrainChunks()) {
                    long t = System.nanoTime();
                    level.getChunkSource().getChunk(chunk[0], chunk[1], ChunkStatus.TERRAIN, true);
                    timing.add(System.nanoTime() - t);
                }
            } finally {
                WorldgenLevels.close(level);
            }
        }
        System.out.println(LOG + target + " vanilla overworld (minecraft:normal)" + timing.describe() + ", " + heap());
    }

    // --- the own dimension type (B920 S6) ----------------------------------------------------------------------------

    /**
     * The tall design ({@code wdp:tall}, group a) has a dimension type of its own. On the server: its clock, timelines
     * and attributes are the overworld's; at night and by day its bed rule, sky, fog and clouds equal the overworld's
     * (they follow the overworld's clock); moving the overworld's clock to its wake-up marker, as the game does when
     * everyone sleeps, ends the night for it; and a Nether portal can be built and found in it below and above the
     * overworld's old height. Does nothing in group b (no tall design there).
     */
    /**
     * The attributes in which the design's own dimension type differs from the overworld's on the server: none. B928
     * measured two on both targets (B923 wrote the sky colour {@code #78a8ff} for the overworld's {@code #78a7ff} and
     * no cloud colour, so the clouds came out clear); B936 writes the overworld's sky, fog and cloud colours.
     */
    private static final Set<String> TYPE_DIFFERENCES = Set.of();

    @GameTest(maxTicks = 20)
    public void ownDimensionType(GameTestHelper helper) throws IOException {
        if (!"a".equals(System.getenv(GROUP_ENV))) {
            helper.succeed();
            return;
        }
        MinecraftServer server = helper.getLevel().getServer();
        ServerLevel overworld = server.overworld();
        DimensionType vanilla = overworld.dimensionType();
        Identifier tallId = Identifier.fromNamespaceAndPath(NAMESPACE, "tall");
        LevelStem stem = server.registryAccess().lookupOrThrow(Registries.WORLD_PRESET)
                .getOrThrow(ResourceKey.create(Registries.WORLD_PRESET, tallId)).value().overworld().orElseThrow();
        Holder<DimensionType> typeHolder = stem.type();
        DimensionType type = typeHolder.value();
        List<String> problems = new ArrayList<>();
        Set<String> differences = new TreeSet<>();
        String typeId = typeHolder.unwrapKey().map(k -> k.identifier().toString()).orElse("(inline)");
        if (typeHolder.is(net.minecraft.world.level.dimension.BuiltinDimensionTypes.OVERWORLD)) {
            problems.add("the tall design uses the overworld's own type, not one of its own");
        }
        if (type.minY() != -128 || type.height() != 512) problems.add("height " + type.minY() + " " + type.height());
        if (!type.defaultClock().equals(vanilla.defaultClock())) problems.add("default_clock differs");
        if (!type.timelines().equals(vanilla.timelines())) problems.add("timelines differ");
        if (type.coordinateScale() != vanilla.coordinateScale()) problems.add("coordinate_scale differs");
        if (!type.skybox().equals(vanilla.skybox())) problems.add("skybox differs");
        if (type.hasSkyLight() != vanilla.hasSkyLight() || type.hasCeiling() != vanilla.hasCeiling()
                || type.hasFixedTime() != vanilla.hasFixedTime()) {
            problems.add("sky light, ceiling or fixed time differ");
        }

        Holder<WorldClock> clock = vanilla.defaultClock().orElseThrow();
        Path dir = Files.createTempDirectory("msm-world-designer-type");
        try (LevelStorageSource.LevelStorageAccess storage = LevelStorageSource.createDefault(dir).createAccess("w")) {
            ResourceKey<Level> key = ResourceKey.create(Registries.DIMENSION,
                    Identifier.fromNamespaceAndPath(NAMESPACE, "tall/own_type"));
            ServerLevel tall = WorldgenLevels.create(server, storage,
                    new DerivedLevelData(server.getWorldData(), server.getWorldData().overworldData()), key, stem, 0L);
            try {
                StringBuilder seen = new StringBuilder();
                for (var marker : List.of(ClockTimeMarkers.NIGHT, ClockTimeMarkers.MIDNIGHT, ClockTimeMarkers.DAY,
                        ClockTimeMarkers.NOON)) {
                    server.clockManager().moveToTimeMarker(clock, marker);
                    tall.environmentAttributes().invalidateTickCache();
                    overworld.environmentAttributes().invalidateTickCache();
                    tall.updateSkyBrightness();
                    overworld.updateSkyBrightness();
                    BedRule bed = tall.environmentAttributes().getDimensionValue(EnvironmentAttributes.BED_RULE);
                    boolean canSleep = bed.canSleep(tall);
                    seen.append(marker.identifier().getPath()).append(": can sleep ").append(canSleep).append("; ");
                    if (canSleep != overworld.environmentAttributes()
                            .getDimensionValue(EnvironmentAttributes.BED_RULE).canSleep(overworld)) {
                        problems.add("the bed rule at " + marker.identifier() + " differs from the overworld's");
                    }
                    for (EnvironmentAttribute<?> attribute : List.of(EnvironmentAttributes.BED_RULE,
                            EnvironmentAttributes.SKY_COLOR, EnvironmentAttributes.FOG_COLOR,
                            EnvironmentAttributes.CLOUD_COLOR, EnvironmentAttributes.CLOUD_HEIGHT)) {
                        Object mine = tall.environmentAttributes().getDimensionValue(attribute);
                        Object theirs = overworld.environmentAttributes().getDimensionValue(attribute);
                        if (!mine.equals(theirs)) {
                            differences.add(attribute.toString());
                            seen.append(attribute).append(" ").append(mine).append(" against ").append(theirs)
                                    .append("; ");
                        }
                    }
                }
                // Night: the bed rule lets a player sleep; everyone asleep moves the clock to its wake-up marker.
                server.clockManager().moveToTimeMarker(clock, ClockTimeMarkers.MIDNIGHT);
                tall.environmentAttributes().invalidateTickCache();
                tall.updateSkyBrightness();
                BedRule bed = tall.environmentAttributes().getDimensionValue(EnvironmentAttributes.BED_RULE);
                if (!bed.canSleep(tall)) problems.add("no sleep at midnight in the tall world");
                var moved = server.clockManager().moveToTimeMarker(type.defaultClock().orElseThrow(),
                        ClockTimeMarkers.WAKE_UP_FROM_SLEEP);
                tall.environmentAttributes().invalidateTickCache();
                tall.updateSkyBrightness();
                boolean stillNight = tall.environmentAttributes().getDimensionValue(EnvironmentAttributes.BED_RULE)
                        .canSleep(tall);
                seen.append("after the wake-up marker (").append(moved).append("): can sleep ").append(stillNight);
                if (stillNight) problems.add("the wake-up marker did not end the night in the tall world");

                // Portals: a frame lit below the overworld's old floor and one above its old top, each found again
                // by the portal search a traveller arriving there uses; and the portal the game builds for a
                // traveller who arrives where there is none.
                StringBuilder portals = new StringBuilder();
                tall.getChunkSource().getChunk(0, 0, ChunkStatus.FULL, true);
                for (int y : new int[] {-110, 330}) {
                    BlockPos inside = new BlockPos(4, y, 8);
                    for (int dx = -1; dx <= 2; dx++) {
                        for (int dy = -1; dy <= 3; dy++) {
                            boolean frame = dx == -1 || dx == 2 || dy == -1 || dy == 3;
                            for (int dz = -1; dz <= 1; dz++) {
                                BlockPos at = inside.offset(dx, dy, dz);
                                tall.setBlock(at, dz == 0 && frame ? Blocks.OBSIDIAN.defaultBlockState()
                                        : Blocks.AIR.defaultBlockState(), Block.UPDATE_ALL);
                            }
                        }
                    }
                    Optional<PortalShape> shape = PortalShape.findEmptyPortalShape(tall, inside, Direction.Axis.X);
                    if (shape.isEmpty()) {
                        problems.add("no portal can be lit in a frame at y " + y);
                        continue;
                    }
                    shape.get().createPortalBlocks(tall);
                    boolean lit = tall.getBlockState(inside).is(Blocks.NETHER_PORTAL);
                    Optional<BlockPos> found = tall.getPortalForcer().findClosestPortalPosition(inside, false,
                            tall.getWorldBorder());
                    portals.append("frame at y ").append(y).append(": lit ").append(lit).append(", found ")
                            .append(found.map(BlockPos::toShortString).orElse("none")).append("; ");
                    if (!lit) problems.add("the frame at y " + y + " did not light");
                    if (found.isEmpty() || Math.abs(found.get().getY() - y) > 3) {
                        problems.add("the portal at y " + y + " is not found again");
                    }
                }
                var made = tall.getPortalForcer().createPortal(new BlockPos(40, 70, 40), Direction.Axis.X);
                portals.append("built for an arrival at 40, 70, 40: ")
                        .append(made.map(r -> r.minCorner.toShortString()).orElse("none"));
                if (made.isEmpty() || !tall.getBlockState(made.get().minCorner).is(Blocks.NETHER_PORTAL)) {
                    problems.add("no portal built for an arrival");
                }
                System.out.println(LOG + env(TARGET_ENV) + " own dimension type " + typeId + ": " + seen + "; portals "
                        + portals + "; differences from the overworld " + differences
                        + (problems.isEmpty() ? "; no problems" : "; problems: " + problems));
            } finally {
                WorldgenLevels.close(tall);
                server.clockManager().moveToTimeMarker(clock, ClockTimeMarkers.NOON);
            }
        } finally {
            deleteTree(dir);
        }
        if (!differences.equals(TYPE_DIFFERENCES)) {
            problems.add("the attributes that differ from the overworld's are " + differences + ", not the known "
                    + TYPE_DIFFERENCES);
        }
        helper.assertTrue(problems.isEmpty(), "the tall design's own dimension type " + typeId + ": "
                + String.join("; ", problems));
        helper.succeed();
    }

    // --- comparing and writing ---------------------------------------------------------------------------------------

    static List<String> compare(JsonObject expected, JsonObject measured) {
        List<String> problems = new ArrayList<>();
        for (String id : expected.keySet()) {
            if (!measured.has(id)) problems.add(id + " is expected but not in the fixture");
        }
        for (String id : measured.keySet()) {
            if (!expected.has(id)) {
                problems.add(id + " has no expectations");
                continue;
            }
            JsonObject want = expected.getAsJsonObject(id);
            JsonObject got = measured.getAsJsonObject(id);
            for (String field : got.keySet()) {
                if (field.equals("seeds")) continue;
                if (!got.get(field).equals(want.get(field))) problems.add(id + " " + field + " differs");
            }
            for (long seed : SEEDS) {
                String key = Long.toString(seed);
                JsonObject a = want.has("seeds") ? want.getAsJsonObject("seeds").getAsJsonObject(key) : null;
                JsonObject b = got.getAsJsonObject("seeds").getAsJsonObject(key);
                if (a == null) {
                    problems.add(id + " seed " + key + " has no expectations");
                    continue;
                }
                for (String field : b.keySet()) {
                    if (!b.get(field).equals(a.get(field))) {
                        problems.add(id + " seed " + key + " " + field + " differs" + firstDifference(a.get(field),
                                b.get(field)));
                    }
                }
            }
        }
        return problems;
    }

    private static String firstDifference(JsonElement want, JsonElement got) {
        if (want == null) return " (not expected)";
        if (want.isJsonArray() && got.isJsonArray()) {
            JsonArray a = want.getAsJsonArray();
            JsonArray b = got.getAsJsonArray();
            int count = 0;
            int first = -1;
            for (int i = 0; i < Math.max(a.size(), b.size()); i++) {
                JsonElement x = i < a.size() ? a.get(i) : null;
                JsonElement y = i < b.size() ? b.get(i) : null;
                if (x == null || !x.equals(y)) {
                    count++;
                    if (first < 0) first = i;
                }
            }
            return " (" + count + " of " + Math.max(a.size(), b.size()) + ", first at " + first + ")";
        }
        return " (" + want + " against " + got + ")";
    }

    /** Replaces {@code group}'s section of the target's file (the other group kept), sorted, two spaces. */
    private static void writeExpectations(Path file, String target, String group, JsonObject measured)
            throws IOException {
        JsonObject root = Files.isRegularFile(file)
                ? JsonParser.parseString(Files.readString(file, StandardCharsets.UTF_8)).getAsJsonObject()
                : new JsonObject();
        root.addProperty("format", FORMAT);
        root.addProperty("target", target);
        root.addProperty("about", "Measured by WorldDesignerParityTest on the real game (ADR 0139 D13 and D26, B928,"
                + " B1041): for each group, design and seed, the biome grid and transects (palette indexes into biomes)"
                + " of the stem the design samples and, by the design's sample, the terrain columns (surface height,"
                + " its block, the fluid above, the highest deepslate, whole columns of the clusters' centre chunks as"
                + " runs of palette index and length and their base columns before the surface rule and the carvers"
                + " as runs of class (0 solid, 1 water, 2 lava, 3 air) and length, cave and vein counts, the carved"
                + " cells), the Nether's roof, ceiling, floor, lava sea and solid blocks, the End's middle, heights"
                + " and dragon fight, or the ores and village starts. Rewritten by the"
                + " parity build's worldDesignerParity task with -PupdateWorldDesignerParity, which keeps the key"
                + " reported (written by packages/terrain/test/design-parity.test.ts); never edited by hand.");
        JsonArray seeds = new JsonArray();
        for (long seed : SEEDS) seeds.add(Long.toString(seed));
        root.add("seeds", seeds);
        root.add("layout", layout());
        JsonObject groups = root.has("groups") ? root.getAsJsonObject("groups") : new JsonObject();
        JsonObject section = new JsonObject();
        section.add("designs", measured);
        groups.add(group, section);
        root.add("groups", groups);
        StringBuilder out = new StringBuilder();
        WorldgenParityTest.writeJson(out, root, 0);
        out.append('\n');
        Files.writeString(file, out.toString(), StandardCharsets.UTF_8);
    }

    /** Where the samples lie, for the readers of the file. */
    static JsonObject layout() {
        JsonObject out = new JsonObject();
        JsonObject terrainGrid = new JsonObject();
        terrainGrid.addProperty("n", TERRAIN_GRID);
        terrainGrid.addProperty("step", TERRAIN_GRID_STEP);
        out.add("terrainGrid", terrainGrid);
        JsonObject biomesGrid = new JsonObject();
        biomesGrid.addProperty("n", BIOMES_GRID);
        biomesGrid.addProperty("step", BIOMES_GRID_STEP);
        out.add("biomesGrid", biomesGrid);
        JsonObject transect = new JsonObject();
        transect.addProperty("points", TRANSECT);
        transect.addProperty("step", TRANSECT_STEP);
        transect.addProperty("start", TRANSECT_START);
        out.add("transect", transect);
        JsonArray chunks = new JsonArray();
        for (int[] chunk : terrainChunks()) {
            JsonArray a = new JsonArray();
            a.add(chunk[0]);
            a.add(chunk[1]);
            chunks.add(a);
        }
        out.add("terrainChunks", chunks);
        JsonArray grid = new JsonArray();
        for (int[] chunk : gridChunks()) {
            JsonArray a = new JsonArray();
            a.add(chunk[0]);
            a.add(chunk[1]);
            grid.add(a);
        }
        out.add("gridChunks", grid);
        JsonArray longRun = new JsonArray();
        for (long seed : LONG_RUN_SEEDS) longRun.add(Long.toString(seed));
        out.add("longRunSeeds", longRun);
        JsonObject end = new JsonObject();
        end.addProperty("middlePoints", END_MIDDLE_POINTS);
        end.addProperty("middleStep", END_MIDDLE_STEP);
        end.addProperty("middleRadius", END_MIDDLE_RADIUS);
        end.addProperty("midStep", END_MID_STEP);
        end.addProperty("midSpan", END_MID_SPAN);
        end.addProperty("outerStep", END_OUTER_STEP);
        end.addProperty("outerSpan", END_OUTER_SPAN);
        out.add("end", end);
        out.addProperty("columnsPerChunk", 16);
        out.addProperty("about", "grid i, j (i outer) at x = (i - n/2) * step + 8, z = (j - n/2) * step + 8; transect k"
                + " at start + step * k + 8 along x (tx, z 8) or z (tz, x 8); terrain columns chunk by chunk (centre"
                + " chunk first in each cluster of nine), x = chunk x * 16 + 1 + 4i, z = chunk z * 16 + 1 + 4j, i outer;"
                + " whole columns of the centre chunks only, in the same order; biomes read at quart qy. carved: the"
                + " carved cells of each terrain chunk (in its order) against a twin level without carvers, and as"
                + " runs (column = local x * 16 + local z, lowest y, length, class taken) for the centre chunks; hg:"
                + " base-column surface heights on gridChunks, 16 columns a chunk as the terrain columns; longRun: the"
                + " carved counts at the longRunSeeds not in seeds; the End's middle biomes at middlePoints squared"
                + " points (i outer) middleStep apart from (i - points/2) * step + 8, its base-column heights midTop"
                + " and outerTop on grids step apart over -span..span (x outer)");
        return out;
    }

    // --- helpers -----------------------------------------------------------------------------------------------------

    private static String env(String name) {
        String value = System.getenv(name);
        if (value == null || value.isBlank()) {
            throw new IllegalStateException(name + " is not set: run the parity build's worldDesignerParity task");
        }
        return value;
    }

    private static Path fixture() {
        return Path.of(env(FIXTURE_ENV));
    }

    /**
     * A design of {@code designs.json}: what to sample, the stem it samples, whether it also reads the base heights on
     * B920's grid and the carved cells at the long-run seeds (B1041).
     */
    record Design(String sample, String dimension, boolean grid, boolean longRun) {}

    /** The group's designs from {@code designs.json}, by id. */
    private static Map<String, Design> samples(Path fixture, String group) throws IOException {
        JsonObject root = JsonParser.parseString(Files.readString(fixture.resolve("designs.json"),
                StandardCharsets.UTF_8)).getAsJsonObject();
        Map<String, Design> out = new TreeMap<>();
        for (JsonElement e : root.getAsJsonArray("designs")) {
            JsonObject design = e.getAsJsonObject();
            if (design.get("group").getAsString().equals(group)) {
                out.put(design.get("id").getAsString(), new Design(design.get("sample").getAsString(),
                        design.has("dimension") ? design.get("dimension").getAsString() : "minecraft:overworld",
                        design.has("grid") && design.get("grid").getAsBoolean(),
                        design.has("longRun") && design.get("longRun").getAsBoolean()));
            }
        }
        return out;
    }

    /** The levels this test closed, weakly: how many a collection leaves shows the seam's leak (B928). */
    private static final List<java.lang.ref.WeakReference<ServerLevel>> CLOSED = new ArrayList<>();

    private static String heap() {
        System.gc();
        Runtime rt = Runtime.getRuntime();
        long alive = CLOSED.stream().filter(ref -> ref.get() != null).count();
        return "heap " + (rt.totalMemory() - rt.freeMemory()) / (1 << 20) + " MB in use after a collection, "
                + alive + " of " + CLOSED.size() + " closed levels still on the heap";
    }

    private static void deleteTree(Path dir) throws IOException {
        try (Stream<Path> walk = Files.walk(dir)) {
            for (Path p : walk.sorted(Comparator.reverseOrder()).toList()) Files.deleteIfExists(p);
        }
    }

    /** Chunk times at the terrain status: the median and the mean of the chunks asked for. */
    private static final class Timing {
        private final List<Long> nanos = new ArrayList<>();

        void add(long n) {
            nanos.add(n);
        }

        String describe() {
            if (nanos.isEmpty()) return "";
            List<Long> sorted = new ArrayList<>(nanos);
            sorted.sort(null);
            double mean = sorted.stream().mapToLong(Long::longValue).average().orElse(0) / 1e6;
            double median = sorted.get(sorted.size() / 2) / 1e6;
            double total = sorted.stream().mapToLong(Long::longValue).sum() / 1e6;
            return String.format(java.util.Locale.ROOT, "; terrain chunks %d, total %.0f ms, mean %.1f ms, median %.1f ms",
                    sorted.size(), total, mean, median);
        }
    }

    /** Names in order of first use. */
    private static final class Palette {
        private final Map<String, Integer> indexes = new HashMap<>();
        private final List<String> names = new ArrayList<>();

        int index(String name) {
            Integer known = indexes.get(name);
            if (known != null) return known;
            indexes.put(name, names.size());
            names.add(name);
            return names.size() - 1;
        }

        JsonArray json() {
            JsonArray out = new JsonArray();
            names.forEach(out::add);
            return out;
        }
    }
}
