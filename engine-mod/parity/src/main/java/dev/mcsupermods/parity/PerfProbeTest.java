package dev.mcsupermods.parity;

import com.mojang.brigadier.tree.CommandNode;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Deque;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.BooleanSupplier;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.SharedConstants;
import net.minecraft.commands.CommandSource;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.commands.Commands;
import net.minecraft.core.BlockPos;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.Identifier;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.server.packs.repository.PackRepository;
import net.minecraft.server.permissions.LevelBasedPermissionSet;
import net.minecraft.server.permissions.PermissionSet;
import net.minecraft.world.level.storage.LevelResource;
import net.minecraft.world.scores.Objective;
import net.minecraft.world.scores.ReadOnlyScoreInfo;
import net.minecraft.world.scores.ScoreHolder;

/**
 * The B1288 spike's probe (ADR 0154, {@code docs/PLAN-datapack-performance.md}; answers in
 * {@code docs/reference/spikes/b1288/README.md}): what MSM's own made-up functions cost in the real game, and what
 * the game's own measuring commands ({@code /perf}, {@code /debug}, {@code /tick query}) write and where.
 *
 * <p>The probe writes a data pack of MSM's own functions into the world's {@code datapacks/} folder at run time and
 * enables it with a reload; it then times each function with {@link System#nanoTime()} around {@code function} run as
 * the server (the cost of one call, repeated and taken as the median), reads the server's own tick times through its
 * public methods ({@link MinecraftServer#getTickTimesNanos()}, {@link MinecraftServer#getAverageTickTimeNanos()}) with
 * the functions in {@code #minecraft:tick}, and observes the measuring commands' answers and the files they write. It
 * reads nothing of the game's own code or files: every reading is a count, a time, an id or a path, logged as one
 * {@code [msm_perf_probe] <key> = <value>} line (and {@code [msm_perf_probe] note <key> = <text>} for the game's
 * answers in words), which {@code docs/reference/spikes/b1288/collect.ts} turns into {@code measurements.json}.
 *
 * <p>It runs only on purpose: with {@value #ENV} set to {@code 1} and {@code --gametest-filter
 * msm_parity_tests:perf_probe_test_*} (the README names the full command). Without {@value #ENV} it passes at once, so
 * the required parity GameTests are unchanged.
 */
public class PerfProbeTest {
    static final String ENV = "MSM_PERF_PROBE";
    private static final org.slf4j.Logger LOGGER = com.mojang.logging.LogUtils.getLogger();
    private static final String NS = "msm_perf";
    private static final String PACK = "msm_perf_probe";
    private static final String PAUSE_PACK = "msm_perf_probe_pause";
    private static final String OBJ = "msm_perf";
    private static final String TAG = "msm_perf_m";
    private static final Identifier TICK_TAG = Identifier.parse("minecraft:tick");
    private static final String PLAIN = "scoreboard players add #c " + OBJ + " 1";
    /** Lines in each selector function, so one call is long enough to time. */
    private static final int SEL_LINES = 10;
    /** Calls timed per function (after {@link #WARM} untimed ones). */
    private static final int REPS = 30;
    private static final int WARM = 20;
    /** Windows of tick times a tick time phase reads, one after the other. */
    private static final int WINDOWS = 3;
    /** Ticks a tick time phase lasts: the server's window of tick times plus a margin. */
    private static final int PHASE_MARGIN = 20;
    /** The entity counts S5 and S6 are measured at. */
    private static final int[] COUNTS = {0, 50, 100, 200, 1000};

    @GameTest(maxTicks = 24000)
    public void probe(GameTestHelper helper) {
        if (!"1".equals(System.getenv(ENV))) {
            LOGGER.info("[msm_perf_probe] {} is not 1: nothing measured", ENV);
            helper.succeed();
            return;
        }
        Probe probe = new Probe(helper);
        probe.plan();
        helper.onEachTick(probe::tick);
        helper.succeedWhen(() -> helper.assertTrue(probe.done, "the probe is at step " + probe.at));
    }

    /** One step of the probe: called once a tick until it says it is finished. */
    @FunctionalInterface
    interface Step {
        boolean tick();
    }

    static final class Probe {
        final GameTestHelper helper;
        final ServerLevel level;
        final MinecraftServer server;
        final Map<String, Object> out = new TreeMap<>();
        final Deque<Step> steps = new ArrayDeque<>();
        boolean done;
        int at;
        /** The region the probe works in: forceloaded, far from the test's own structure. */
        final int x0;
        final int z0;
        final List<String> heard = new ArrayList<>();
        int markers;

        Probe(GameTestHelper helper) {
            this.helper = helper;
            this.level = helper.getLevel();
            this.server = level.getServer();
            BlockPos origin = helper.absolutePos(BlockPos.ZERO);
            this.x0 = ((origin.getX() >> 4) + 4) << 4;
            this.z0 = ((origin.getZ() >> 4) + 4) << 4;
        }

        void tick() {
            if (done) {
                return;
            }
            Step step = steps.peekFirst();
            if (step == null) {
                done = true;
                put("probe.done", 1);
                return;
            }
            if (step.tick()) {
                steps.removeFirst();
                at++;
            }
        }

        // -----------------------------------------------------------------------------------------------------------
        // The plan
        // -----------------------------------------------------------------------------------------------------------

        void plan() {
            act(this::setUp);
            waitFor(this::reloaded);
            act(() -> {
                put("setup.functions", count(server.getFunctions().getFunctionNames(), NS));
                List<String> tick = new ArrayList<>();
                for (Identifier id : PerfProbeCommands.tag(server, TICK_TAG)) {
                    tick.add(id.toString());
                }
                note("setup.tick_tag", String.join(", ", tick));
                put("setup.tick_tag.size", tick.size());
            });
            waitFor(this::regionLoaded);
            act(() -> put("setup.clone_source.result", result(quiet(), "fill " + cloneSource() + " minecraft:stone")));
            act(this::commandSets);
            act(this::limits);
            // A first pass warms the game's code up and is not kept.
            suite("warm", 0, true);
            suite("s", 0, false);
            for (int i = 1; i < COUNTS.length; i++) {
                int n = COUNTS[i];
                act(() -> summonUpTo(n));
                waitTicks(2);
                suite("s", n, false);
            }
            act(() -> {
                run(quiet(), "kill @e[type=minecraft:marker]");
                markers = 0;
            });
            waitTicks(5);
            act(this::s9Direct);
            tickPhases();
            act(this::s10);
            freeze();
            act(() -> {
                List<String> left = new ArrayList<>(files());
                left.removeIf(name -> name.startsWith("logs/"));
                put("end.debug_files", left.size());
                for (int i = 0; i < left.size(); i++) {
                    note("end.debug_file" + i, left.get(i).replaceAll("[0-9]", "#"));
                }
            });
        }

        /** The timed functions at one entity count: the plain and block ones at 0 only. */
        void suite(String prefix, int n, boolean warmOnly) {
            String p = prefix + ".n" + n + ".";
            if (n == 0) {
                for (String f : List.of("plain_1", "plain_10", "plain_100", "plain_1000", "call_plain_1000",
                        "call_macro_same_1000", "call_macro_vary_1000", "call_macro_vary_8")) {
                    act(() -> timed(p + f, f, REPS));
                }
                act(() -> alternate(p, "fill_stone", "fill_air", 10));
                act(() -> alternate(p, "clone_10k", "clear_clone", 10));
                act(() -> alternate(p, "setblock_1000", "setblock_1000_air", 10));
            }
            for (String f : List.of("sel_if_tag_none", "sel_if_type_none", "sel_as_all", "sel_as_type", "sel_as_type_none")) {
                act(() -> timed(p + f, f, n >= 1000 ? 10 : REPS));
            }
            if (n <= 200) {
                for (String f : List.of("near_if", "all_if_none")) {
                    act(() -> timed(p + f, f, n >= 200 ? 10 : REPS));
                }
                if (!warmOnly) {
                    act(() -> {
                        int before = score("#c");
                        run(quiet(), "function " + NS + ":near_pairs");
                        put(p + "near_pairs.count", score("#c") - before);
                    });
                }
            }
            if (n == 100 || n == 1000) {
                for (String f : List.of("nbt_selector", "tag_selector", "data_marker_100", "score_marker_100")) {
                    act(() -> timed(p + f, f, REPS));
                }
            }
            if (warmOnly) {
                act(() -> out.keySet().removeIf(k -> k.startsWith(prefix + ".")));
            }
        }

        // -----------------------------------------------------------------------------------------------------------
        // Setting up: the pack, the scoreboard, the region
        // -----------------------------------------------------------------------------------------------------------

        CompletableFuture<Void> reload;
        long reloadStarted;

        void setUp() {
            put("server.dedicated", server.isDedicatedServer() ? 1 : 0);
            run(quiet(), "scoreboard objectives add " + OBJ + " dummy");
            for (String holder : List.of("#c", "#mode", "#ticks", "#after", "#depth")) {
                run(quiet(), "scoreboard players set " + holder + " " + OBJ + " 0");
            }
            Path pack = server.getWorldPath(LevelResource.DATAPACK_DIR).resolve(PACK);
            writePack(pack);
            reload = enable(PACK, true);
            run(quiet(), "forceload add " + x0 + " " + z0 + " " + (x0 + 111) + " " + (z0 + 111));
        }

        boolean reloaded() {
            if (!reload.isDone()) {
                return false;
            }
            put("reload.enable.ms", ms(System.nanoTime() - reloadStarted));
            put("reload.enable.failed", reload.isCompletedExceptionally() ? 1 : 0);
            return true;
        }

        CompletableFuture<Void> enable(String name, boolean on) {
            PackRepository repository = server.getPackRepository();
            repository.reload();
            String id = "file/" + name;
            Set<String> selected = new LinkedHashSet<>(repository.getSelectedIds());
            if (on) {
                if (!repository.isAvailable(id)) {
                    throw new IllegalStateException("the data pack " + id + " is not available; available: "
                            + repository.getAvailableIds());
                }
                selected.add(id);
            } else {
                selected.remove(id);
            }
            reloadStarted = System.nanoTime();
            return server.reloadResources(selected);
        }

        boolean regionLoaded() {
            for (int x = x0; x <= x0 + 111; x += 16) {
                for (int z = z0; z <= z0 + 111; z += 16) {
                    if (!level.hasChunk(x >> 4, z >> 4)) {
                        return false;
                    }
                }
            }
            return true;
        }

        /** Which of the measuring commands each command selection registers (S1, S2, S3: integrated or not). */
        void commandSets() {
            for (String name : List.of("perf", "debug", "tick", "jfr", "function", "schedule", "forceload")) {
                put("commands.server." + name, ParityCommands.root(server).getChild(name) == null ? 0 : 1);
            }
            for (Commands.CommandSelection selection : Commands.CommandSelection.values()) {
                CommandNode<CommandSourceStack> root = PerfProbeCommands.root(server, selection);
                for (String name : List.of("perf", "debug", "tick", "jfr")) {
                    put("commands." + selection.name().toLowerCase(Locale.ROOT) + "." + name, root.getChild(name) == null ? 0 : 1);
                }
            }
        }

        /** The game rules the checks rely on, as the game reports them. */
        void limits() {
            for (String rule : List.of("max_command_sequence_length", "max_command_forks", "max_block_modifications")) {
                put("rule." + rule, result(quiet(), "gamerule " + rule));
            }
            put("tick_times.length", server.getTickTimesNanos().length);
        }

        // -----------------------------------------------------------------------------------------------------------
        // Timing
        // -----------------------------------------------------------------------------------------------------------

        /** Times {@code function msm_perf:<fn>} {@code reps} times; records the median, the lowest and the work done. */
        void timed(String key, String fn, int reps) {
            CommandSourceStack source = quiet();
            for (int i = 0; i < WARM; i++) {
                run(source, "function " + NS + ":" + fn);
            }
            int before = score("#c");
            long[] times = new long[reps];
            for (int i = 0; i < reps; i++) {
                long started = System.nanoTime();
                run(source, "function " + NS + ":" + fn);
                times[i] = System.nanoTime() - started;
            }
            Arrays.sort(times);
            put(key + ".median_us", us(times[reps / 2]));
            put(key + ".q1_us", us(times[reps / 4]));
            put(key + ".min_us", us(times[0]));
            put(key + ".adds", (score("#c") - before) / reps);
        }

        /** Times two functions in turn (a change and its undoing), each {@code reps} times. */
        void alternate(String p, String a, String b, int reps) {
            CommandSourceStack source = quiet();
            long[] ta = new long[reps];
            long[] tb = new long[reps];
            AtomicInteger ra = new AtomicInteger();
            AtomicInteger rb = new AtomicInteger();
            for (int i = 0; i < reps + WARM / 4; i++) {
                long started = System.nanoTime();
                int x = result(source, "function " + NS + ":" + a);
                long mid = System.nanoTime();
                int y = result(source, "function " + NS + ":" + b);
                long end = System.nanoTime();
                if (i >= WARM / 4) {
                    ta[i - WARM / 4] = mid - started;
                    tb[i - WARM / 4] = end - mid;
                    ra.set(x);
                    rb.set(y);
                }
            }
            Arrays.sort(ta);
            Arrays.sort(tb);
            put(p + a + ".median_us", us(ta[reps / 2]));
            put(p + a + ".q1_us", us(ta[reps / 4]));
            put(p + a + ".min_us", us(ta[0]));
            put(p + b + ".median_us", us(tb[reps / 2]));
            put(p + b + ".q1_us", us(tb[reps / 4]));
            put(p + b + ".min_us", us(tb[0]));
            put(p + a + ".result", ra.get());
            put(p + b + ".result", rb.get());
        }

        void summonUpTo(int n) {
            CommandSourceStack source = quiet();
            for (int i = markers; i < n; i++) {
                int x = x0 + 2 * (i % 32);
                int z = z0 + 2 * (i / 32);
                run(source, "summon minecraft:marker " + x + " 120 " + z + " {Tags:[\"" + TAG + "\"]}");
            }
            markers = n;
            put("entities.n" + n + ".markers", result(source, "execute if entity @e[type=minecraft:marker]"));
        }

        // -----------------------------------------------------------------------------------------------------------
        // S7's refusal and S9: the game's limits
        // -----------------------------------------------------------------------------------------------------------

        void s9Direct() {
            // S7: the largest fill the game allows, and one block layer more.
            int x = x0 + 80;
            int z = z0 + 80;
            String box = x + " 150 " + z + " " + (x + 15) + " " + 277 + " " + (z + 15);
            String over = x + " 150 " + z + " " + (x + 15) + " " + 278 + " " + (z + 15);
            put("s7.limit.at.result", result(heard(), "fill " + box + " minecraft:stone"));
            put("s7.limit.over.result", result(heard(), "fill " + over + " minecraft:dirt"));
            noteHeard("s7.limit");
            put("s7.limit.clear.result", result(quiet(), "fill " + box + " minecraft:air"));
            // S9: a function that runs itself, from the console; then a plain function under a lower limit.
            run(quiet(), "scoreboard players set #depth " + OBJ + " 0");
            long started = System.nanoTime();
            int r = result(heard(), "function " + NS + ":recurse");
            put("s9.direct.ms", ms(System.nanoTime() - started));
            put("s9.direct.result", r);
            put("s9.direct.depth", score("#depth"));
            noteHeard("s9.direct");
            int rule = result(quiet(), "gamerule max_command_sequence_length");
            put("s9.lowered.set", result(quiet(), "gamerule max_command_sequence_length 1000"));
            int before = score("#c");
            put("s9.lowered.plain_1000.result", result(heard(), "function " + NS + ":plain_1000"));
            put("s9.lowered.plain_1000.adds", score("#c") - before);
            noteHeard("s9.lowered.plain_1000");
            before = score("#c");
            put("s9.lowered.plain_10000.result", result(heard(), "function " + NS + ":plain_10000"));
            put("s9.lowered.plain_10000.adds", score("#c") - before);
            noteHeard("s9.lowered.plain_10000");
            run(quiet(), "gamerule max_command_sequence_length " + rule);
            put("s9.restored", result(quiet(), "gamerule max_command_sequence_length"));
        }

        // -----------------------------------------------------------------------------------------------------------
        // Tick times (S3, S4 in a tick, S1, S2, S9 in a tick, S11)
        // -----------------------------------------------------------------------------------------------------------

        int phaseStart;
        int phaseTick;

        void tickPhases() {
            int window = server.getTickTimesNanos().length;
            phase("tick.idle", 0, window);
            phase("tick.plain_1000", 1, window);
            phase("tick.plain_10000", 2, window);
            // S1: the game's profiler over the busy phase.
            act(() -> {
                setMode(2);
                snapshotDebug();
                put("s1.start.result", result(heard(Level.OWNER), "perf start"));
                noteHeard("s1.start");
            });
            waitTicks(100);
            act(() -> {
                put("s1.stop.result", result(heard(Level.OWNER), "perf stop"));
                noteHeard("s1.stop");
            });
            waitTicks(60);
            act(() -> {
                setMode(0);
                noteHeard("s1.stop.later");
                newDebugFiles("s1");
            });
            // S2: /debug function, at three permission levels; then /debug start and stop.
            act(() -> {
                snapshotDebug();
                for (Level permission : List.of(Level.GAMEMASTER, Level.ADMIN, Level.OWNER)) {
                    String k = "s2.function." + permission.name().toLowerCase(Locale.ROOT);
                    int before = score("#c");
                    put(k + ".result", result(heard(permission), "debug function " + NS + ":plain_10"));
                    put(k + ".adds", score("#c") - before);
                    noteHeard(k);
                }
                int before = score("#c");
                put("s2.tag.result", result(heard(Level.OWNER), "debug function #minecraft:tick"));
                put("s2.tag.adds", score("#c") - before);
                noteHeard("s2.tag");
            });
            waitTicks(10);
            act(() -> newDebugFiles("s2.function"));
            act(() -> {
                setMode(2);
                snapshotDebug();
                put("s2.start.result", result(heard(Level.OWNER), "debug start"));
                noteHeard("s2.start");
            });
            waitTicks(100);
            act(() -> {
                put("s2.stop.result", result(heard(Level.OWNER), "debug stop"));
                noteHeard("s2.stop");
                setMode(0);
            });
            waitTicks(40);
            act(() -> newDebugFiles("s2.profile"));
            // S9 in a tick: a tick function that runs itself, and whether the next one in the tag still runs.
            act(() -> {
                setMode(3);
                phaseStart = score("#after");
                put("s9.tick.ticks_before", score("#ticks"));
            });
            waitTicks(window + PHASE_MARGIN);
            act(() -> {
                put("s9.tick.depth", score("#depth"));
                put("s9.tick.after_runs", score("#after") - phaseStart);
                put("s9.tick.main_finished", score("#ticks"));
                readTickTimes("s9.tick");
                setMode(0);
            });
            // S11: pausing the tick functions with an overlay pack whose tick tag replaces every entry, then back.
            act(() -> setMode(2));
            waitTicks(5);
            act(() -> {
                writePausePack(server.getWorldPath(LevelResource.DATAPACK_DIR).resolve(PAUSE_PACK));
                reload = enable(PAUSE_PACK, true);
            });
            waitFor(() -> {
                if (!reload.isDone()) {
                    return false;
                }
                put("s11.pause.reload_ms", ms(System.nanoTime() - reloadStarted));
                put("s11.pause.failed", reload.isCompletedExceptionally() ? 1 : 0);
                put("s11.pause.tick_tag.size", PerfProbeCommands.tag(server, TICK_TAG).size());
                phaseStart = score("#c");
                return true;
            });
            waitTicks(window + PHASE_MARGIN);
            act(() -> {
                put("s11.pause.adds", score("#c") - phaseStart);
                readTickTimes("s11.paused");
                reload = enable(PAUSE_PACK, false);
            });
            waitFor(() -> {
                if (!reload.isDone()) {
                    return false;
                }
                put("s11.resume.reload_ms", ms(System.nanoTime() - reloadStarted));
                put("s11.resume.tick_tag.size", PerfProbeCommands.tag(server, TICK_TAG).size());
                phaseStart = score("#c");
                return true;
            });
            waitTicks(20);
            act(() -> {
                put("s11.resume.adds_per_tick", (score("#c") - phaseStart) / 20);
                setMode(0);
            });
        }

        final List<long[]> windows = new ArrayList<>();

        /**
         * A phase with the tick function in {@code mode}: a margin, then {@link #WINDOWS} windows of {@code window}
         * ticks, each window's tick times kept; then all of them read together.
         */
        void phase(String key, int mode, int window) {
            act(() -> setMode(mode));
            waitTicks(PHASE_MARGIN);
            act(() -> {
                windows.clear();
                phaseStart = score("#c");
                phaseTick = server.getTickCount();
            });
            for (int i = 0; i < WINDOWS; i++) {
                waitTicks(window);
                act(() -> windows.add(server.getTickTimesNanos().clone()));
            }
            act(() -> {
                put(key + ".adds_per_tick", (score("#c") - phaseStart) / Math.max(1, server.getTickCount() - phaseTick));
                long[] all = windows.stream().flatMapToLong(Arrays::stream).sorted().toArray();
                long sum = Arrays.stream(all).sum();
                put(key + ".windows.ticks", all.length);
                put(key + ".windows.mean_ms", ms(sum / all.length));
                put(key + ".windows.median_ms", ms(all[all.length / 2]));
                put(key + ".windows.q1_ms", ms(all[all.length / 4]));
                readTickTimes(key);
            });
        }

        /** The last window of tick times, the server's own average, and {@code /tick query}'s answer. */
        void readTickTimes(String key) {
            long[] times = server.getTickTimesNanos().clone();
            long average = server.getAverageTickTimeNanos();
            int answer = result(heard(Level.OWNER), "tick query");
            long sum = 0;
            for (long t : times) {
                sum += t;
            }
            Arrays.sort(times);
            put(key + ".mean_ms", ms(sum / times.length));
            put(key + ".median_ms", ms(times[times.length / 2]));
            put(key + ".p95_ms", ms(times[(int) (times.length * 0.95)]));
            put(key + ".max_ms", ms(times[times.length - 1]));
            put(key + ".server_average_ms", ms(average));
            put(key + ".tick_query.result", answer);
            List<String> said = drainHeard();
            note(key + ".tick_query", String.join(" | ", said));
            int i = 0;
            Matcher m = Pattern.compile("([0-9]+(?:[.,][0-9]+)?)\\s*ms").matcher(String.join(" ", said));
            while (m.find()) {
                put(key + ".tick_query.ms" + i++, Double.parseDouble(m.group(1).replace(',', '.')));
            }
        }

        void setMode(int mode) {
            run(quiet(), "scoreboard players set #mode " + OBJ + " " + mode);
        }

        // -----------------------------------------------------------------------------------------------------------
        // S10 (a player's NBT against a score) and S11's freeze
        // -----------------------------------------------------------------------------------------------------------

        void s10() {
            ServerPlayer player = helper.makeMockServerPlayerInLevel();
            put("s10.players", server.getPlayerList().getPlayers().size());
            put("s10.at_a", result(quiet(), "execute if entity @a"));
            run(quiet(), "scoreboard players set @a " + OBJ + " 1");
            for (String f : List.of("data_player_100", "data_player_path_100", "score_player_100")) {
                timed("s10." + f, f, REPS);
                put("s10." + f + ".result", result(quiet(), "function " + NS + ":" + f));
            }
            put("s10.player.alive", player.isAlive() ? 1 : 0);
        }

        /** Does {@code /tick freeze} stop the tick functions? Unfrozen again from another thread after two seconds. */
        void freeze() {
            int[] callbacks = {0};
            boolean[] unfrozen = {false};
            act(() -> setMode(1));
            waitTicks(5);
            act(() -> {
                phaseStart = score("#c");
                put("s11.freeze.result", result(heard(Level.OWNER), "tick freeze"));
                noteHeard("s11.freeze");
                CompletableFuture.delayedExecutor(2, TimeUnit.SECONDS).execute(() -> server.execute(() -> {
                    put("s11.freeze.adds", score("#c") - phaseStart);
                    put("s11.freeze.callbacks", callbacks[0]);
                    put("s11.unfreeze.result", result(heard(Level.OWNER), "tick unfreeze"));
                    noteHeard("s11.unfreeze");
                    unfrozen[0] = true;
                }));
            });
            waitFor(() -> {
                callbacks[0]++;
                return unfrozen[0];
            });
            act(() -> setMode(0));
        }

        // -----------------------------------------------------------------------------------------------------------
        // The game's measuring files
        // -----------------------------------------------------------------------------------------------------------

        Set<String> debugBefore = Set.of();

        Path serverDir() {
            return server.getServerDirectory().toAbsolutePath().normalize();
        }

        Set<String> files() {
            Path root = serverDir();
            Set<String> names = new java.util.TreeSet<>();
            for (String folder : List.of("debug", "logs")) {
                Path dir = root.resolve(folder);
                if (!Files.isDirectory(dir)) {
                    continue;
                }
                try (Stream<Path> paths = Files.walk(dir)) {
                    paths.filter(Files::isRegularFile).forEach(p -> names.add(root.relativize(p).toString().replace('\\', '/')));
                } catch (IOException e) {
                    throw new UncheckedIOException(e);
                }
            }
            return names;
        }

        void snapshotDebug() {
            debugBefore = files();
        }

        /** The files written since the snapshot: their paths, sizes and whether they name the probe's functions. */
        void newDebugFiles(String key) {
            List<String> added = new ArrayList<>(files());
            added.removeAll(debugBefore);
            added.removeIf(name -> name.startsWith("logs/"));
            put(key + ".files", added.size());
            int i = 0;
            for (String name : added) {
                String k = key + ".file" + i++;
                note(k + ".path", name.replaceAll("[0-9]", "#"));
                Path path = serverDir().resolve(name);
                try {
                    put(k + ".bytes", Files.size(path));
                    if (name.endsWith(".zip")) {
                        zip(k, path);
                    } else {
                        text(k, Files.readAllLines(path, StandardCharsets.UTF_8));
                    }
                } catch (IOException e) {
                    note(k + ".error", e.toString());
                }
            }
        }

        void zip(String key, Path path) throws IOException {
            try (ZipFile zip = new ZipFile(path.toFile())) {
                List<? extends ZipEntry> entries = Collections.list(zip.entries());
                put(key + ".entries", entries.size());
                int i = 0;
                for (ZipEntry entry : entries) {
                    if (entry.isDirectory()) {
                        continue;
                    }
                    String k = key + ".entry" + i++;
                    note(k + ".name", entry.getName());
                    try (InputStream in = zip.getInputStream(entry)) {
                        String body = new String(in.readAllBytes(), StandardCharsets.UTF_8);
                        text(k, List.of(body.split("\n")));
                    }
                }
            }
        }

        /** A text's line count, how many lines name the probe's namespace, and up to six of those lines. */
        void text(String key, List<String> lines) {
            put(key + ".lines", lines.size());
            // A profile's header: "Time span: <n> ms", "Tick span: <n> ticks".
            Pattern span = Pattern.compile("^(Time|Tick) span: (\\d+)");
            for (String line : lines) {
                Matcher m = span.matcher(line.strip());
                if (m.find()) {
                    put(key + "." + m.group(1).toLowerCase(Locale.ROOT) + "_span", Long.parseLong(m.group(2)));
                }
            }
            List<String> naming = new ArrayList<>();
            for (String line : lines) {
                if (line.contains(NS + ":")) {
                    naming.add(line.strip());
                }
            }
            put(key + ".naming_lines", naming.size());
            // The sections above the first line naming a probe function, one a depth ("[03] |   function ...").
            Pattern depth = Pattern.compile("^\\[(\\d+)\\]");
            for (int i = 0; i < lines.size(); i++) {
                if (!lines.get(i).contains(NS + ":")) {
                    continue;
                }
                Matcher m = depth.matcher(lines.get(i).strip());
                if (!m.find()) {
                    break;
                }
                int want = Integer.parseInt(m.group(1)) - 1;
                for (int j = i - 1; j >= 0 && want >= 0; j--) {
                    Matcher up = depth.matcher(lines.get(j).strip());
                    if (up.find() && Integer.parseInt(up.group(1)) == want) {
                        note(key + ".above" + want, lines.get(j).strip());
                        want--;
                    }
                }
                break;
            }
            for (int i = 0; i < Math.min(6, naming.size()); i++) {
                note(key + ".naming" + i, naming.get(i));
            }
            List<String> head = new ArrayList<>();
            for (int i = 0; i < Math.min(3, lines.size()); i++) {
                head.add(lines.get(i).strip());
            }
            note(key + ".head", String.join(" / ", head));
        }

        // -----------------------------------------------------------------------------------------------------------
        // The data pack: MSM's own made-up functions
        // -----------------------------------------------------------------------------------------------------------

        void writePack(Path pack) {
            Map<String, String> files = new TreeMap<>();
            files.put("pack.mcmeta", mcmeta("MSM performance probe (B1288)"));
            files.put("data/minecraft/tags/function/tick.json",
                    "{\"values\":[\"" + NS + ":tick_main\",\"" + NS + ":tick_after\"]}\n");
            function(files, "tick_main", List.of(
                    "execute if score #mode " + OBJ + " matches 1 run function " + NS + ":plain_1000",
                    "execute if score #mode " + OBJ + " matches 2 run function " + NS + ":plain_10000",
                    "execute if score #mode " + OBJ + " matches 3 run scoreboard players set #depth " + OBJ + " 0",
                    "execute if score #mode " + OBJ + " matches 3 run function " + NS + ":recurse",
                    "scoreboard players add #ticks " + OBJ + " 1"));
            function(files, "tick_after", List.of("scoreboard players add #after " + OBJ + " 1"));
            function(files, "recurse", List.of("scoreboard players add #depth " + OBJ + " 1", "function " + NS + ":recurse"));
            for (int n : new int[] {1, 10, 100, 1000, 10000}) {
                function(files, "plain_" + n, Collections.nCopies(n, PLAIN));
            }
            // S8: a call of a plain function against a macro function's, with the same and with changing arguments.
            function(files, "callee_plain", List.of(PLAIN));
            function(files, "callee_macro", List.of("$scoreboard players add #c " + OBJ + " $(v)"));
            function(files, "call_plain_1000", Collections.nCopies(1000, "function " + NS + ":callee_plain"));
            function(files, "call_macro_same_1000", Collections.nCopies(1000, "function " + NS + ":callee_macro {v:1}"));
            List<String> vary = new ArrayList<>();
            List<String> vary8 = new ArrayList<>();
            for (int i = 0; i < 1000; i++) {
                vary.add("function " + NS + ":callee_macro {v:" + (i + 1) + "}");
                // Eight values in turn, 125 times each.
                vary8.add("function " + NS + ":callee_macro {v:" + (i % 8 + 1) + "}");
            }
            function(files, "call_macro_vary_1000", vary);
            function(files, "call_macro_vary_8", vary8);
            // S5: a selector over every entity, by a tag nothing has, by a type nothing is, and as each of them.
            String add = " run " + PLAIN;
            function(files, "sel_if_tag_none", Collections.nCopies(SEL_LINES, "execute if entity @e[tag=msm_perf_none]"));
            function(files, "sel_if_type_none", Collections.nCopies(SEL_LINES, "execute if entity @e[type=minecraft:pig]"));
            function(files, "sel_as_all", Collections.nCopies(SEL_LINES, "execute as @e" + add));
            function(files, "sel_as_type", Collections.nCopies(SEL_LINES, "execute as @e[type=minecraft:marker]" + add));
            function(files, "sel_as_type_none", Collections.nCopies(SEL_LINES, "execute as @e[type=minecraft:pig]" + add));
            // S6: every entity against those near it, and against every entity.
            function(files, "near_if", Collections.nCopies(SEL_LINES, "execute as @e at @s if entity @e[distance=..3]"));
            function(files, "all_if_none", Collections.nCopies(SEL_LINES, "execute as @e at @s if entity @e[tag=msm_perf_none]"));
            function(files, "near_pairs", List.of("execute as @e at @s as @e[distance=..3]" + add));
            // S10 and the NBT selector.
            function(files, "nbt_selector", Collections.nCopies(SEL_LINES,
                    "execute if entity @e[type=minecraft:marker,nbt={Tags:[\"msm_perf_none\"]}]"));
            function(files, "tag_selector", Collections.nCopies(SEL_LINES, "execute if entity @e[type=minecraft:marker,tag=msm_perf_none]"));
            function(files, "data_marker_100", Collections.nCopies(100, "data get entity @e[type=minecraft:marker,limit=1] Tags"));
            function(files, "score_marker_100", Collections.nCopies(100, "scoreboard players get #c " + OBJ));
            function(files, "data_player_100", Collections.nCopies(100, "data get entity @a[limit=1]"));
            function(files, "data_player_path_100", Collections.nCopies(100, "data get entity @a[limit=1] Health"));
            function(files, "score_player_100", Collections.nCopies(100, "scoreboard players get @a[limit=1] " + OBJ));
            // S7: 10,000 blocks by fill and by clone, 1,000 by setblock; each with its undoing.
            int fx = x0 + 64;
            int fz = z0;
            String cube = fx + " 150 " + fz + " " + (fx + 19) + " 174 " + (fz + 19);
            int cz = z0 + 32;
            String cloneSource = cloneSource();
            String cloneTo = (fx + 24) + " 150 " + cz;
            String cloneBox = (fx + 24) + " 150 " + cz + " " + (fx + 43) + " 174 " + (cz + 19);
            function(files, "fill_stone", List.of("return run fill " + cube + " minecraft:stone"));
            function(files, "fill_air", List.of("return run fill " + cube + " minecraft:air"));
            function(files, "clone_10k", List.of("return run clone " + cloneSource + " " + cloneTo));
            function(files, "clear_clone", List.of("return run fill " + cloneBox + " minecraft:air"));
            List<String> set = new ArrayList<>();
            List<String> unset = new ArrayList<>();
            for (int i = 0; i < 1000; i++) {
                String at = (x0 + i % 10) + " " + (200 + i / 100) + " " + (z0 + (i / 10) % 10);
                set.add("setblock " + at + " minecraft:stone");
                unset.add("setblock " + at + " minecraft:air");
            }
            set.add("return 1000");
            unset.add("return 1000");
            function(files, "setblock_1000", set);
            function(files, "setblock_1000_air", unset);
            write(pack, files);
            put("setup.pack_files", files.size());
        }

        /** The stone cube {@code clone_10k} copies: 20 by 25 by 20 blocks, filled once after the region loads. */
        String cloneSource() {
            int fx = x0 + 64;
            int cz = z0 + 32;
            return fx + " 150 " + cz + " " + (fx + 19) + " 174 " + (cz + 19);
        }

        void writePausePack(Path pack) {
            Map<String, String> files = new TreeMap<>();
            files.put("pack.mcmeta", mcmeta("MSM performance probe pause (B1288)"));
            files.put("data/minecraft/tags/function/tick.json", "{\"replace\":true,\"values\":[]}\n");
            write(pack, files);
        }

        static String mcmeta(String description) {
            int major = SharedConstants.DATA_PACK_FORMAT_MAJOR;
            int minor = SharedConstants.DATA_PACK_FORMAT_MINOR;
            String format = "[" + major + "," + minor + "]";
            return "{\"pack\":{\"description\":\"" + description + "\",\"max_format\":" + format + ",\"min_format\":"
                    + format + ",\"pack_format\":" + major + "}}\n";
        }

        static void function(Map<String, String> files, String name, List<String> lines) {
            files.put("data/" + NS + "/function/" + name + ".mcfunction", String.join("\n", lines) + "\n");
        }

        static void write(Path pack, Map<String, String> files) {
            try {
                for (Map.Entry<String, String> file : files.entrySet()) {
                    Path path = pack.resolve(file.getKey());
                    Files.createDirectories(path.getParent());
                    Files.writeString(path, file.getValue(), StandardCharsets.UTF_8);
                }
            } catch (IOException e) {
                throw new UncheckedIOException(e);
            }
        }

        // -----------------------------------------------------------------------------------------------------------
        // Commands, scores and the readings
        // -----------------------------------------------------------------------------------------------------------

        enum Level {
            GAMEMASTER(LevelBasedPermissionSet.GAMEMASTER),
            ADMIN(LevelBasedPermissionSet.ADMIN),
            OWNER(LevelBasedPermissionSet.OWNER);

            final PermissionSet set;

            Level(PermissionSet set) {
                this.set = set;
            }
        }

        CommandSourceStack quiet() {
            return server.createCommandSourceStack().withLevel(level).withPermission(LevelBasedPermissionSet.OWNER)
                    .withSuppressedOutput();
        }

        CommandSourceStack heard() {
            return heard(Level.OWNER);
        }

        /** A source whose answers (success and failure) the probe keeps, until {@link #drainHeard()}. */
        CommandSourceStack heard(Level permission) {
            CommandSource listener = new CommandSource() {
                @Override
                public void sendSystemMessage(Component message) {
                    heard.add(message.getString());
                }

                @Override
                public boolean acceptsSuccess() {
                    return true;
                }

                @Override
                public boolean acceptsFailure() {
                    return true;
                }

                @Override
                public boolean shouldInformAdmins() {
                    return false;
                }
            };
            return server.createCommandSourceStack().withSource(listener).withLevel(level).withPermission(permission.set);
        }

        List<String> drainHeard() {
            List<String> said = List.copyOf(heard);
            heard.clear();
            return said;
        }

        void noteHeard(String key) {
            note(key + ".said", String.join(" | ", drainHeard()));
        }

        void run(CommandSourceStack source, String command) {
            server.getCommands().performPrefixedCommand(source, command);
        }

        /** Runs {@code command}; its result, or -1 when it failed. */
        int result(CommandSourceStack source, String command) {
            AtomicInteger result = new AtomicInteger(-1);
            server.getCommands().performPrefixedCommand(
                    source.withCallback((success, value) -> result.set(success ? value : -1)), command);
            return result.get();
        }

        int score(String holder) {
            Objective objective = server.getScoreboard().getObjective(OBJ);
            if (objective == null) {
                return 0;
            }
            ReadOnlyScoreInfo info = server.getScoreboard().getPlayerScoreInfo(ScoreHolder.forNameOnly(holder), objective);
            return info == null ? 0 : info.value();
        }

        void put(String key, Object value) {
            out.put(key, value);
            LOGGER.info("[msm_perf_probe] {} = {}", key, value);
        }

        void note(String key, String text) {
            LOGGER.info("[msm_perf_probe] note {} = {}", key, text.replace("\r", "").replace("\n", " / "));
        }

        static int count(Iterable<Identifier> ids, String namespace) {
            int n = 0;
            for (Identifier id : ids) {
                if (id.getNamespace().equals(namespace)) {
                    n++;
                }
            }
            return n;
        }

        static double us(long nanos) {
            return Math.round(nanos / 100.0) / 10.0;
        }

        static double ms(long nanos) {
            return Math.round(nanos / 10_000.0) / 100.0;
        }

        // -----------------------------------------------------------------------------------------------------------
        // Steps
        // -----------------------------------------------------------------------------------------------------------

        void act(Runnable action) {
            steps.addLast(() -> {
                action.run();
                return true;
            });
        }

        void waitTicks(int ticks) {
            int[] left = {ticks};
            steps.addLast(() -> --left[0] <= 0);
        }

        void waitFor(BooleanSupplier ready) {
            steps.addLast(ready::getAsBoolean);
        }
    }
}
