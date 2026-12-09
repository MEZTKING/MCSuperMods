package dev.mcsupermods.parity;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.zip.Inflater;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.commands.arguments.blocks.BlockStateParser;
import net.minecraft.core.BlockPos;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.core.registries.Registries;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.resources.Identifier;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.TicketType;
import net.minecraft.server.permissions.LevelBasedPermissionSet;
import net.minecraft.world.Container;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.EntityTypes;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.ChunkPos;
import net.minecraft.world.level.block.entity.BlockEntity;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.phys.AABB;

/**
 * Parity of copied buildings on the game (ADR 0145 A3, plan brief B1130): each building of
 * {@code fixtures/sample-buildings} (one from every file format, a voxelised model, a plan and a box of a save), lowered
 * by MSM into pieces and functions, is built by its own functions and compared with the building block for block.
 *
 * <p>The fixture's lowered data pack ({@code lowered/mc-<mc>/data}) is mod data of a jar of its own
 * ({@code msm_sample_buildings_fixture}, the parity build's {@code sampleBuildingsFixtureJar} task), loaded only by the
 * {@code sampleBuildingsParity} task. The building's plain function and its three turned ones run in the same tick, each
 * at a spot of its own far from anything loaded (x and z from {@value #FAR}, y {@value #Y}), so every run is a run over
 * land that is not loaded and the function's own {@code forceload} has to load it. The test then waits until the
 * building's marker entities are gone, checks that no chunk of the runs is still forceloaded, loads the chunks itself and
 * reads every position of each box: the building's blocks, air where it has none, its block entities (type and, where
 * the fixture says, the items held) and its entities by type. {@code fixtures/sample-buildings/expectations.json} (its
 * path in {@value #EXPECTATIONS_ENV}) gives each run's function, box and cells.
 *
 * <p>{@code keep} has two parts and a last step; {@link #twoRunsAtOnce} runs it at two spots in the same tick, so the
 * parts of both runs go by the same marker tags.
 *
 * <p>B1130b made three of B1130's findings required checks: a turned piece's {@code place template} checks the chunks
 * from the piece's position by its unturned size, one block more, and the function keeps those loaded too (F1:
 * {@link #overLandNotLoaded}, {@code keep}'s turns); a step finds its marker however long the game takes to load the
 * entities of the chunk it was summoned into (F2: {@link #overLandNotLoaded}); and the last step lets go of no chunk
 * that was forceloaded before the function ran (F5: {@link #chunksForcedBefore}).
 *
 * <p>B1191: while a test runs, the server keeps the game's own tick length ({@link #pace}), so every wait counted in
 * ticks, the test's and the lowering's, lasts as long as it does in a world a player plays.
 */
public class SampleBuildingsParityTest {
    private static final String ARENA = "msm_parity_tests:arena";
    static final String EXPECTATIONS_ENV = "MSM_SAMPLE_BUILDINGS_EXPECTATIONS";
    static final int FAR = 20_000;
    static final int FAR_UNLOADED = 60_000;
    static final int STEP = 128;
    static final int Y = 250;
    /** The longest a test can take: the land loaded, the building built, the land loaded again to read it, and more. */
    static final int MAX_TICKS = 5_000;
    /** More than the lowering's 1200 ticks of waiting for a marker to be seen, and the parts after it. */
    static final int MARKER_TICKS = 2_400;
    /** A minute of ticks the game's length ({@link #pace}): as long as the lowering waits for its marker to be seen. */
    static final int LOAD_TICKS = 1_200;
    /** A tick of a server that keeps time, a dedicated server's or a player's world's: 50 ms. */
    static final long TICK_NANOS = 50_000_000L;

    /** One run of a building's function: where its box lands from the spot and what it holds. */
    record Turn(String function, int[] from, int[] size, String[] palette, short[] cells, List<Held> blockEntities,
            Map<String, Integer> entities, Map<Integer, String> known, Set<String> knownWhy) {
    }

    /** A block entity the building has: its place in the box, its type and the items it holds ({@code null}: not checked). */
    record Held(int[] pos, String id, Map<String, Integer> items) {
    }

    record Building(String name, String id, int parts, List<Turn> turns) {
    }

    private static Map<String, Building> buildings;

    /** The fixture's expectations, read once. */
    static synchronized Map<String, Building> buildings() {
        if (buildings != null) {
            return buildings;
        }
        String file = System.getenv(EXPECTATIONS_ENV);
        if (file == null || file.isEmpty()) {
            throw new IllegalStateException(EXPECTATIONS_ENV + " is not set (run the parity build's sampleBuildingsParity task)");
        }
        JsonObject root;
        try {
            root = JsonParser.parseString(Files.readString(Path.of(file), StandardCharsets.UTF_8)).getAsJsonObject();
        } catch (Exception e) {
            throw new IllegalStateException("cannot read " + file + ": " + e.getMessage(), e);
        }
        Map<String, Building> out = new LinkedHashMap<>();
        for (JsonElement element : root.getAsJsonArray("buildings")) {
            JsonObject b = element.getAsJsonObject();
            List<Turn> turns = new ArrayList<>();
            for (JsonElement t : b.getAsJsonArray("turns")) {
                turns.add(turn(t.getAsJsonObject()));
            }
            String name = b.get("name").getAsString();
            out.put(name, new Building(name, b.get("building").getAsString(), b.get("parts").getAsInt(), turns));
        }
        buildings = out;
        return out;
    }

    private static int[] ints(JsonArray array) {
        int[] out = new int[array.size()];
        for (int i = 0; i < out.length; i++) {
            out[i] = array.get(i).getAsInt();
        }
        return out;
    }

    private static Turn turn(JsonObject t) {
        JsonArray paletteJson = t.getAsJsonArray("palette");
        String[] palette = new String[paletteJson.size()];
        for (int i = 0; i < palette.length; i++) {
            palette[i] = paletteJson.get(i).getAsString();
        }
        int[] size = ints(t.getAsJsonArray("size"));
        byte[] packed = Base64.getDecoder().decode(t.get("cells").getAsString());
        byte[] raw = inflate(packed);
        short[] cells = new short[size[0] * size[1] * size[2]];
        ByteBuffer.wrap(raw).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(cells);
        List<Held> held = new ArrayList<>();
        for (JsonElement e : t.getAsJsonArray("blockEntities")) {
            JsonObject o = e.getAsJsonObject();
            Map<String, Integer> items = null;
            if (o.has("items") && o.get("items").isJsonObject()) {
                items = new TreeMap<>();
                for (Map.Entry<String, JsonElement> item : o.getAsJsonObject("items").entrySet()) {
                    items.put(item.getKey(), item.getValue().getAsInt());
                }
            }
            held.add(new Held(ints(o.getAsJsonArray("pos")), o.get("id").getAsString(), items));
        }
        Map<String, Integer> entities = new TreeMap<>();
        for (Map.Entry<String, JsonElement> e : t.getAsJsonObject("entities").entrySet()) {
            entities.put(e.getKey(), e.getValue().getAsInt());
        }
        // The known differences (the fixture's findings): the game's state at these places, by cell index.
        Map<Integer, String> known = new TreeMap<>();
        Set<String> knownWhy = new java.util.TreeSet<>();
        if (t.has("known")) {
            for (JsonElement e : t.getAsJsonArray("known")) {
                JsonObject o = e.getAsJsonObject();
                int[] pos = ints(o.getAsJsonArray("pos"));
                known.put(pos[0] + size[0] * (pos[2] + size[2] * pos[1]), o.get("state").getAsString());
                knownWhy.add(o.get("why").getAsString());
            }
        }
        return new Turn(t.get("function").getAsString(), ints(t.getAsJsonArray("from")), size, palette, cells, held, entities, known,
                knownWhy);
    }

    private static byte[] inflate(byte[] packed) {
        Inflater inflater = new Inflater(true);
        inflater.setInput(packed);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[1 << 16];
        try {
            while (!inflater.finished()) {
                int n = inflater.inflate(buffer);
                if (n == 0 && (inflater.needsInput() || inflater.needsDictionary())) {
                    break;
                }
                out.write(buffer, 0, n);
            }
        } catch (Exception e) {
            throw new IllegalStateException("bad cells: " + e.getMessage(), e);
        } finally {
            inflater.end();
        }
        return out.toByteArray();
    }

    // ---------------------------------------------------------------------------------------------------------------
    // Commands and steps
    // ---------------------------------------------------------------------------------------------------------------

    private static CommandSourceStack console(ServerLevel level) {
        return level.getServer().createCommandSourceStack().withLevel(level).withPermission(LevelBasedPermissionSet.GAMEMASTER)
                .withSuppressedOutput();
    }

    /** Runs {@code command} as the server; returns its result, or {@link Integer#MIN_VALUE} when it failed. */
    static int run(ServerLevel level, String command) {
        AtomicInteger result = new AtomicInteger(Integer.MIN_VALUE);
        CommandSourceStack source = console(level).withCallback((success, value) -> result.set(success ? value : Integer.MIN_VALUE));
        level.getServer().getCommands().performPrefixedCommand(source, command);
        return result.get();
    }

    @FunctionalInterface
    interface Step {
        boolean run();
    }

    private static int pacedTick = -1;
    private static long pacedAt;

    /**
     * Keeps the GameTest server to the game's tick length while a building test runs (B1191): once a tick, the server
     * runs its pending tasks (chunks made full, entities loaded) until {@value #TICK_NANOS} ns have gone by since the
     * tick before, as a dedicated server waits for its next tick. The GameTest server does not wait (its
     * {@code waitUntilNextTick} only runs the tasks that are ready), so a tick lasted only as long as the server thread's
     * own work, while the land is made, lit and its entities loaded on other threads in time of their own. Every wait
     * counted in ticks was then as short as the server thread was idle: the test's wait for its land, 6000 ticks, came
     * to about 3 s with one test running alone and about 18 s with all thirteen on a four-core runner (where keep's and
     * regions' land, about 4,000 chunks a test of the land and the chunks around it, came after it: chunks still at
     * {@code initialize_light} when it ran out), and the lowering's own wait for a marker to be seen, 1200 ticks, a
     * minute in a player's world, gave up within seconds while the forceloaded land of {@link #overLandNotLoaded}
     * waited behind every other test's land (its markers left, every count reset).
     */
    static void pace(MinecraftServer server) {
        if (server.getTickCount() == pacedTick) {
            return;
        }
        pacedTick = server.getTickCount();
        long due = pacedAt + TICK_NANOS;
        if (System.nanoTime() < due) {
            server.managedBlock(() -> System.nanoTime() >= due);
        }
        pacedAt = System.nanoTime();
    }

    static void steps(GameTestHelper helper, List<Step> steps) {
        int[] at = {0};
        MinecraftServer server = helper.getLevel().getServer();
        helper.onEachTick(() -> {
            pace(server);
            if (at[0] < steps.size() && steps.get(at[0]).run()) {
                at[0]++;
            }
        });
        helper.succeedWhen(() -> helper.assertTrue(at[0] == steps.size(), "waiting at step " + (at[0] + 1) + " of " + steps.size()));
    }

    /** A step that runs {@code body} once; a failed assertion in it is not run again on the next tick. */
    static Step once(Runnable body) {
        boolean[] ran = {false};
        return () -> {
            if (!ran[0]) {
                ran[0] = true;
                body.run();
            }
            return true;
        };
    }

    // ---------------------------------------------------------------------------------------------------------------
    // One run of a building
    // ---------------------------------------------------------------------------------------------------------------

    /** A function run at a spot, and what the test reads back for it. */
    record Run(Building building, Turn turn, BlockPos spot) {
        BlockPos min() {
            return spot.offset(turn.from()[0], turn.from()[1], turn.from()[2]);
        }

        BlockPos max() {
            return min().offset(turn.size()[0] - 1, turn.size()[1] - 1, turn.size()[2] - 1);
        }

        /** The chunks of the box and of the spot. */
        Set<Long> chunks() {
            return chunks(0);
        }

        /**
         * The chunks the run may forceload: the box and the spot, and past the box by a piece's size and one block, where
         * the boxes {@code place template} checks for turned pieces reach.
         */
        Set<Long> reach() {
            return chunks(33);
        }

        private Set<Long> chunks(int margin) {
            Set<Long> out = new HashSet<>();
            BlockPos a = min();
            BlockPos b = max();
            for (int cx = (Math.min(a.getX(), spot.getX()) - margin) >> 4; cx <= (Math.max(b.getX(), spot.getX()) + margin) >> 4; cx++) {
                for (int cz = (Math.min(a.getZ(), spot.getZ()) - margin) >> 4; cz <= (Math.max(b.getZ(), spot.getZ()) + margin) >> 4; cz++) {
                    out.add(ChunkPos.pack(cx, cz));
                }
            }
            return out;
        }
    }

    /**
     * The chunks a run needs loaded beforehand, as a player standing there keeps them: the box, and past it by a piece's
     * size, the box {@code place template} checks for a turned piece (from the piece's position on by its unturned size).
     */
    static Set<Long> land(Run r) {
        Set<Long> out = new HashSet<>();
        BlockPos a = r.min();
        BlockPos b = r.max();
        for (int cx = (a.getX() - 32) >> 4; cx <= (b.getX() + 32) >> 4; cx++) {
            for (int cz = (a.getZ() - 32) >> 4; cz <= (b.getZ() + 32) >> 4; cz++) {
                out.add(ChunkPos.pack(cx, cz));
            }
        }
        return out;
    }

    /**
     * The radius of the ticket that loads {@link #land}: chunks whose blocks and entities tick out to two chunks less than
     * the radius (the chunks at the edge of a ticket's reach are not full in this game).
     */
    static int radius(Run r) {
        ChunkPos at = new ChunkPos(r.spot().getX() >> 4, r.spot().getZ() >> 4);
        int reach = 0;
        for (long chunk : land(r)) {
            reach = Math.max(reach, at.getChessboardDistance(ChunkPos.unpack(chunk)));
        }
        return reach + 2;
    }

    /** What is not loaded yet of the run's land, or {@code null} when it all is. */
    static String notReady(ServerLevel level, Run r) {
        List<String> missing = new ArrayList<>();
        for (long chunk : land(r)) {
            ChunkPos p = ChunkPos.unpack(chunk);
            if (level.getChunkSource().getChunkNow(p.x(), p.z()) == null) {
                missing.add(p.toString());
            }
        }
        if (!missing.isEmpty()) {
            return missing.size() + " of " + land(r).size() + " chunks, such as " + missing.subList(0, Math.min(6, missing.size()))
                    + " for the spot " + new ChunkPos(r.spot().getX() >> 4, r.spot().getZ() >> 4) + " radius " + radius(r) + "; "
                    + level.getChunkSource().chunkMap.size() + " chunks in the game's map";
        }
        for (long chunk : r.chunks()) {
            if (!level.areEntitiesLoaded(chunk) || !level.isPositionEntityTicking(
                    new BlockPos(ChunkPos.unpack(chunk).getMiddleBlockX(), Y, ChunkPos.unpack(chunk).getMiddleBlockZ()))) {
                return "entities of " + ChunkPos.unpack(chunk);
            }
        }
        return null;
    }

    /**
     * A test that runs {@code runs} together on land that is loaded (a ticket of its own around each spot, as a player
     * standing there keeps it) and checks every one of them: the markers gone, no chunk of the runs left forceloaded,
     * every block, block entity and entity.
     */
    static void check(GameTestHelper helper, String label, List<Run> runs) {
        check(helper, label, runs, true, Set.of());
    }

    /**
     * Runs {@code runs} together and checks every one of them: the markers gone, no chunk of the runs left forceloaded but
     * the ones forceloaded before ({@code forced}, forceloaded by the test just before the functions run, still
     * forceloaded after), every block, block entity and entity. With {@code loadFirst} the land is loaded beforehand by a
     * ticket of its own around each spot, as a player standing there keeps it; without it, the functions run over land
     * nothing has loaded, and the test loads the land only afterwards to read it.
     */
    static void check(GameTestHelper helper, String label, List<Run> runs, boolean loadFirst, Set<Long> forced) {
        ServerLevel level = helper.getLevel();
        Set<Long> chunks = new HashSet<>();
        for (Run r : runs) {
            chunks.addAll(r.reach());
        }
        Set<Long> forcedBefore = new HashSet<>(level.getForceLoadedChunks());
        forcedBefore.addAll(forced);
        int[] waited = {0};
        int[] loading = {0};
        List<String> found = new ArrayList<>();
        Runnable hold = () -> {
            for (Run r : runs) {
                level.getChunkSource().addTicketWithRadius(TicketType.DRAGON, new ChunkPos(r.spot().getX() >> 4, r.spot().getZ() >> 4),
                        radius(r));
            }
        };
        Runnable letGo = () -> {
            for (Run r : runs) {
                level.getChunkSource().removeTicketWithRadius(TicketType.DRAGON, new ChunkPos(r.spot().getX() >> 4, r.spot().getZ() >> 4),
                        radius(r));
            }
            for (long chunk : forced) {
                ChunkPos p = ChunkPos.unpack(chunk);
                level.setChunkForced(p.x(), p.z(), false);
            }
        };
        long[] loadingSince = {0};
        long[] loadedMs = {0};
        int[] mapSize = {0};
        Step load = () -> {
            loading[0]++;
            if (loadingSince[0] == 0) {
                loadingSince[0] = System.nanoTime();
            }
            for (Run r : runs) {
                String missing = notReady(level, r);
                if (missing != null) {
                    helper.assertTrue(loading[0] < LOAD_TICKS,
                            label + ": the land is not loaded after " + loading[0] + " ticks (" + missing + ")");
                    return false;
                }
            }
            loadedMs[0] = (System.nanoTime() - loadingSince[0]) / 1_000_000;
            mapSize[0] = level.getChunkSource().chunkMap.size();
            return true;
        };
        List<Step> steps = new ArrayList<>();
        if (loadFirst) {
            steps.add(once(hold));
            steps.add(load);
        }
        steps.add(once(() -> {
            for (Run r : runs) {
                if (!loadFirst) {
                    helper.assertTrue(level.getChunkSource().getChunkNow(r.spot().getX() >> 4, r.spot().getZ() >> 4) == null,
                            label + ": the spot of " + r.turn().function() + " is already loaded");
                }
                helper.assertTrue(level.getServer().getFunctions().get(Identifier.parse(r.turn().function())).isPresent(),
                        label + ": no function " + r.turn().function());
            }
            for (long chunk : forced) {
                ChunkPos p = ChunkPos.unpack(chunk);
                helper.assertTrue(level.setChunkForced(p.x(), p.z(), true), label + ": could not forceload " + p);
            }
            for (Run r : runs) {
                run(level, "execute in minecraft:overworld positioned " + r.spot().getX() + " " + r.spot().getY() + " "
                        + r.spot().getZ() + " run function " + r.turn().function());
            }
        }));
        // The building is done when its markers are gone and so are the forceloads of its runs: the spot's chunk is
        // forceloaded from the entry to the last step, and a marker can be out of sight of the test while its chunk's
        // entities load (F2).
        steps.add(() -> {
            waited[0]++;
            if (waited[0] <= 1) {
                return false;
            }
            List<String> left = markers(level, runs);
            List<String> held = new ArrayList<>();
            for (long chunk : level.getForceLoadedChunks()) {
                if (chunks.contains(chunk) && !forcedBefore.contains(chunk)) {
                    held.add(ChunkPos.unpack(chunk).toString());
                }
            }
            boolean done = left.isEmpty() && held.isEmpty();
            if (!done && waited[0] >= MARKER_TICKS) {
                List<String> counters = new ArrayList<>();
                for (net.minecraft.world.scores.Objective objective : level.getScoreboard().getObjectives()) {
                    if (!objective.getName().equals("msm.build")) {
                        continue;
                    }
                    for (net.minecraft.world.scores.PlayerScoreEntry entry : level.getScoreboard().listPlayerScores(objective)) {
                        counters.add(entry.owner() + "=" + entry.value());
                    }
                }
                helper.fail(label + ": not done after " + waited[0] + " ticks: markers " + left + "; forceloaded " + held
                        + "; scores " + counters);
            }
            return done;
        });
        steps.add(once(() -> {
            List<String> left = new ArrayList<>();
            List<String> lost = new ArrayList<>();
            Set<Long> now = new HashSet<>(level.getForceLoadedChunks());
            for (long chunk : now) {
                if (chunks.contains(chunk) && !forcedBefore.contains(chunk)) {
                    left.add(ChunkPos.unpack(chunk).toString());
                }
            }
            for (long chunk : forced) {
                if (!now.contains(chunk)) {
                    lost.add(ChunkPos.unpack(chunk).toString());
                }
            }
            if (!left.isEmpty() || !lost.isEmpty()) {
                letGo.run();
            }
            helper.assertTrue(left.isEmpty(), label + ": chunks still forceloaded after the last step: " + left);
            helper.assertTrue(lost.isEmpty(), label + ": the last step let go of chunks forceloaded before the function ran: " + lost);
            if (!loadFirst) {
                hold.run();
            }
        }));
        if (!loadFirst) {
            steps.add(load);
        }
        steps.add(once(() -> {
            try {
                for (Run r : runs) {
                    found.addAll(compare(level, r));
                }
            } finally {
                letGo.run();
            }
            System.out.println("[sample_buildings] " + label + ": " + (loadFirst ? "land loaded first in " + loading[0] + " ticks (" + loadedMs[0] + " ms, " + mapSize[0]
                    + " chunks in the game's map), " : "over land not loaded, ") + "built in " + waited[0] + " ticks"
                    + (loadFirst ? "" : ", read back after " + loading[0] + " ticks (" + loadedMs[0] + " ms) of loading")
                    + (forced.isEmpty() ? "" : ", " + forced.size() + " chunks forceloaded before kept"));
            helper.assertTrue(found.isEmpty(), label + ": " + String.join("; ", found.subList(0, Math.min(25, found.size())))
                    + (found.size() > 25 ? "; and " + (found.size() - 25) + " more" : ""));
        }));
        steps(helper, steps);
    }

    /** The markers of these runs still in the world (at their spots; other tests build the same buildings elsewhere). */
    static List<String> markers(ServerLevel level, List<Run> runs) {
        List<String> out = new ArrayList<>();
        for (Entity e : level.getAllEntities()) {
            if (e.getType() != EntityTypes.MARKER || !e.entityTags().contains("msm.build")) {
                continue;
            }
            for (Run r : runs) {
                if (e.blockPosition().distManhattan(r.spot()) <= 1) {
                    out.add(new java.util.TreeSet<>(e.entityTags()) + " at " + e.blockPosition().toShortString()
                            + (level.areEntitiesLoaded(ChunkPos.containing(e.blockPosition()).pack()) ? "" : " (entities not loaded)")
                            + (level.isPositionEntityTicking(e.blockPosition()) ? "" : " (not ticking)"));
                    break;
                }
            }
        }
        return out;
    }

    private static final Map<String, BlockState> PARSED = new java.util.concurrent.ConcurrentHashMap<>();

    static BlockState parse(ServerLevel level, String text) {
        return PARSED.computeIfAbsent(text, t -> {
            try {
                return BlockStateParser.parseForBlock(level.registryAccess().lookupOrThrow(Registries.BLOCK), t, true).blockState();
            } catch (Exception e) {
                throw new IllegalArgumentException("block " + t + ": " + e.getMessage(), e);
            }
        });
    }

    /** Every difference between a run's box in the world and the building. */
    static List<String> compare(ServerLevel level, Run r) {
        List<String> out = new ArrayList<>();
        Turn t = r.turn();
        BlockPos min = r.min();
        int sx = t.size()[0];
        int sy = t.size()[1];
        int sz = t.size()[2];
        int checked = 0;
        int blocks = 0;
        int differ = 0;
        for (int y = 0; y < sy; y++) {
            for (int z = 0; z < sz; z++) {
                for (int x = 0; x < sx; x++) {
                    int index = x + sx * (z + sz * y);
                    int cell = t.cells()[index];
                    if (cell == 0) {
                        continue;
                    }
                    String knownState = t.known().get(index);
                    BlockState wanted = parse(level, knownState != null ? knownState : t.palette()[cell]);
                    BlockPos at = min.offset(x, y, z);
                    BlockState got = level.getBlockState(at);
                    checked++;
                    if (!wanted.isAir()) {
                        blocks++;
                    }
                    if (!got.equals(wanted)) {
                        differ++;
                        if (differ <= 10) {
                            out.add(t.function() + " at " + x + "," + y + "," + z + ": " + BlockStateParser.serialize(got) + " for "
                                    + BlockStateParser.serialize(wanted));
                        }
                    }
                }
            }
        }
        if (differ > 10) {
            out.add(t.function() + ": " + differ + " positions differ in all");
        }
        int held = 0;
        for (Held h : t.blockEntities()) {
            BlockPos at = min.offset(h.pos()[0], h.pos()[1], h.pos()[2]);
            BlockEntity entity = level.getBlockEntity(at);
            String id = entity == null ? "none" : String.valueOf(BuiltInRegistries.BLOCK_ENTITY_TYPE.getKey(entity.getType()));
            if (!id.equals(h.id())) {
                out.add(t.function() + " block entity at " + h.pos()[0] + "," + h.pos()[1] + "," + h.pos()[2] + ": " + id + " for " + h.id());
                continue;
            }
            held++;
            if (h.items() != null) {
                Map<String, Integer> items = new TreeMap<>();
                if (entity instanceof Container container) {
                    for (int slot = 0; slot < container.getContainerSize(); slot++) {
                        ItemStack stack = container.getItem(slot);
                        if (!stack.isEmpty()) {
                            items.merge(BuiltInRegistries.ITEM.getKey(stack.getItem()).toString(), stack.getCount(), Integer::sum);
                        }
                    }
                }
                if (!items.equals(h.items())) {
                    out.add(t.function() + " items at " + h.pos()[0] + "," + h.pos()[1] + "," + h.pos()[2] + ": " + items + " for " + h.items());
                }
            }
        }
        Map<String, Integer> entities = new TreeMap<>();
        AABB box = new AABB(min.getX() - 1, min.getY() - 2, min.getZ() - 1, min.getX() + sx + 1, min.getY() + sy + 1, min.getZ() + sz + 1);
        for (Entity e : level.getEntities((Entity) null, box, e -> e.getType() != EntityTypes.MARKER)) {
            entities.merge(EntityType.getKey(e.getType()).toString(), 1, Integer::sum);
        }
        if (!entities.equals(t.entities())) {
            out.add(t.function() + " entities: " + entities + " for " + t.entities());
        }
        System.out.println("[sample_buildings] " + t.function() + ": " + checked + " positions checked (" + blocks + " blocks), " + differ
                + " differ" + (t.known().isEmpty() ? "" : " (" + t.known().size() + " known: " + String.join("; ", t.knownWhy()) + ")") + "; " + held + " of " + t.blockEntities().size() + " block entities; entities " + entities);
        return out;
    }

    /** The building's plain function and its three turned ones, in the same tick, in column {@code column}. */
    static void allTurns(GameTestHelper helper, String name, int column) {
        Building b = buildings().get(name);
        helper.assertTrue(b != null, "no building " + name + " in the expectations");
        List<Run> runs = new ArrayList<>();
        for (int i = 0; i < b.turns().size(); i++) {
            runs.add(new Run(b, b.turns().get(i), new BlockPos(FAR + STEP * column, Y, FAR + STEP * i)));
        }
        check(helper, name, runs);
    }

    @GameTest(structure = ARENA, maxTicks = MAX_TICKS)
    public void regions(GameTestHelper helper) {
        allTurns(helper, "regions", 0);
    }

    @GameTest(structure = ARENA, maxTicks = MAX_TICKS)
    public void cottage(GameTestHelper helper) {
        allTurns(helper, "cottage", 1);
    }

    @GameTest(structure = ARENA, maxTicks = MAX_TICKS)
    public void tower(GameTestHelper helper) {
        allTurns(helper, "tower", 2);
    }

    @GameTest(structure = ARENA, maxTicks = MAX_TICKS)
    public void named(GameTestHelper helper) {
        allTurns(helper, "named", 3);
    }

    @GameTest(structure = ARENA, maxTicks = MAX_TICKS)
    public void legacy(GameTestHelper helper) {
        allTurns(helper, "legacy", 4);
    }

    @GameTest(structure = ARENA, maxTicks = MAX_TICKS)
    public void well(GameTestHelper helper) {
        allTurns(helper, "well", 5);
    }

    @GameTest(structure = ARENA, maxTicks = MAX_TICKS)
    public void keep(GameTestHelper helper) {
        allTurns(helper, "keep", 6);
    }

    @GameTest(structure = ARENA, maxTicks = MAX_TICKS)
    public void hut(GameTestHelper helper) {
        allTurns(helper, "hut", 7);
    }

    @GameTest(structure = ARENA, maxTicks = MAX_TICKS)
    public void plan(GameTestHelper helper) {
        allTurns(helper, "plan", 8);
    }

    @GameTest(structure = ARENA, maxTicks = MAX_TICKS)
    public void shed(GameTestHelper helper) {
        allTurns(helper, "shed", 9);
    }

    /** {@code keep} (two parts) at two spots in the same tick: both runs go by the same marker tags. */
    @GameTest(structure = ARENA, maxTicks = MAX_TICKS)
    public void twoRunsAtOnce(GameTestHelper helper) {
        Building b = buildings().get("keep");
        helper.assertTrue(b != null && b.parts() >= 2, "keep has fewer than two parts");
        Turn plain = b.turns().get(0);
        check(helper, "two runs at once", List.of(
                new Run(b, plain, new BlockPos(FAR + STEP * 10, Y, FAR)),
                new Run(b, plain, new BlockPos(FAR + STEP * 10, Y, FAR + STEP))));
    }

    /**
     * Runs over land that is not loaded (ADR 0145 A3: the function's own {@code forceload} loads it). The cottage's plain
     * function and its three turned ones, and {@code keep}'s four beside them, run in the same tick at spots nothing has
     * loaded. Required (B1130b): every run builds every block, whatever the turn (F1: a turned piece's {@code place
     * template} checks the chunks from the piece's position by its unturned size, one block more, which the function
     * keeps loaded too), every step finds its marker although the marker was summoned into a chunk the function had just
     * loaded and its entities were not loaded yet (F2: a step that sees no marker tries again a tick later), and no chunk
     * is left forceloaded.
     */
    @GameTest(structure = ARENA, maxTicks = MAX_TICKS)
    public void overLandNotLoaded(GameTestHelper helper) {
        Building b = buildings().get("cottage");
        Building keep = buildings().get("keep");
        helper.assertTrue(b != null && keep != null, "no building cottage or keep in the expectations");
        List<Run> runs = new ArrayList<>();
        for (int i = 0; i < b.turns().size(); i++) {
            runs.add(new Run(b, b.turns().get(i), new BlockPos(FAR_UNLOADED, Y, FAR_UNLOADED + STEP * i)));
        }
        for (int i = 0; i < keep.turns().size(); i++) {
            runs.add(new Run(keep, keep.turns().get(i), new BlockPos(FAR_UNLOADED + STEP, Y, FAR_UNLOADED + STEP * i)));
        }
        check(helper, "over land not loaded", runs, false, Set.of());
    }

    /**
     * Chunks forceloaded before the function ran stay forceloaded (B1130b, F5): {@code keep} plain and turned half way
     * round, with the spot's chunk, a chunk under the box and, for the turn, a chunk only the checked box of a turned
     * piece reaches forceloaded by the test first. Every other chunk of the runs is let go of.
     */
    @GameTest(structure = ARENA, maxTicks = MAX_TICKS)
    public void chunksForcedBefore(GameTestHelper helper) {
        Building keep = buildings().get("keep");
        helper.assertTrue(keep != null, "no building keep in the expectations");
        Run plain = new Run(keep, keep.turns().get(0), new BlockPos(FAR + STEP * 11, Y, FAR));
        Run half = new Run(keep, keep.turns().get(2), new BlockPos(FAR + STEP * 11, Y, FAR + STEP));
        Set<Long> forced = new HashSet<>();
        for (Run r : List.of(plain, half)) {
            forced.add(ChunkPos.pack(r.spot().getX() >> 4, r.spot().getZ() >> 4));
            forced.add(ChunkPos.pack(r.min().getX() >> 4, r.min().getZ() >> 4));
        }
        // Turned half way round, keep's pieces fill the box west and north of their positions, but the game checks the
        // chunks east and south of them: (spot + 36, spot + 36) is outside the box and inside a checked one.
        forced.add(ChunkPos.pack((half.spot().getX() + 36) >> 4, (half.spot().getZ() + 36) >> 4));
        check(helper, "chunks forceloaded before", List.of(plain, half), true, forced);
    }
}
