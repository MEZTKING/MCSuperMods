package dev.mcsupermods.runtime.dev;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import dev.mcsupermods.runtime.MsmRuntime;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.Deque;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.concurrent.CompletableFuture;
import java.util.stream.Stream;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerLifecycleEvents;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerTickEvents;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.SharedConstants;
import net.minecraft.resources.Identifier;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.packs.repository.PackRepository;
import net.minecraft.world.level.storage.LevelResource;

/**
 * The dev request {@code measure} (ADR 0154 D7, B1293): the server's own tick times while the project's world runs, for
 * the app's <b>Measure in Minecraft</b>. Run on the server thread, in dev mode only ({@link DevMode#current()}: a client's
 * integrated server opened by Play, or a GameTest run; never a dedicated server), one measure at a time, and only for the
 * project's own namespaces ({@code dev.json}'s).
 *
 * <p>A measure, as the spike B1288 found the game allows it on both targets (its README, S1 to S3, S11, S12):
 *
 * <ol>
 *   <li><b>With the tick functions:</b> {@code seconds} times 20 ticks, each tick's work time read from
 *       {@link MinecraftServer#getTickTimesNanos()} (public; the window of the last 100 ticks that {@code /tick query}
 *       reads), one new slot a tick, so a measure of any length sees every tick.</li>
 *   <li><b>Without them</b> (when {@code compareWithout} and the project has functions in {@code #minecraft:tick}): an
 *       overlay data pack {@value #PAUSE_PACK} in the world's {@code datapacks/} whose {@code #minecraft:tick} replaces
 *       the tag with every member but the project's (other packs' and mods' tick functions keep running), and whose
 *       {@code #minecraft:load} is empty while it is on, is enabled with a reload; after {@value #SETTLE_TICKS} ticks the
 *       same count of ticks is read; the pack is then disabled with a second reload and deleted (S11: {@code /tick freeze}
 *       is not a way, it stops everything). Each reload takes about a second (a hitch the readings leave out); the
 *       project's load functions run once, at the second, as after Reload.</li>
 *   <li><b>A trace</b> (when {@code trace} names one of the project's functions): {@code /debug function <id>} (S2; on
 *       integrated servers, run as the server), which <b>runs the function once more</b> and writes
 *       {@code debug/debug-trace-<time>.txt} in the server's folder; the file is read back as a count of each command by
 *       function. {@code /perf}, which names each tick function's share, is not on an integrated server (S1), so a
 *       measure gives no time per function and says so in its notes.</li>
 * </ol>
 *
 * The answer is written atomically to {@code <dev folder>/}{@value #FILE} (format {@value #FORMAT}, described in
 * {@code docs/reference/dev-measure-format.md}), and a refusal is a plain line for {@code status.json}. Ticks while the
 * game is paused (its menu open in single player) are not counted: the measure waits for the game to run again.
 */
public final class DevMeasure {
    /** The file's name in the dev folder. */
    public static final String FILE = "measure.json";
    /** The format number written in the file. */
    public static final int FORMAT = 1;
    /** The shortest and longest measure, in seconds of 20 ticks. */
    public static final int MIN_SECONDS = 5;
    public static final int MAX_SECONDS = 30;
    /** Ticks a second of a measure lasts (the game's normal rate; {@code tickRate} in the file says the world's). */
    public static final int TICKS_PER_SECOND = 20;
    /** The overlay data pack's folder name in the world's {@code datapacks/}, and its pack id is {@code file/<name>}. */
    public static final String PAUSE_PACK = "msm_dev_measure_pause";
    /** Ticks left out after the tick functions were paused, before the second reading. */
    public static final int SETTLE_TICKS = 20;
    /** Ticks a trace file is looked for after {@code /debug function} returned. */
    public static final int TRACE_WAIT_TICKS = 40;
    /** The file is never larger than this (the app's reader's limit). */
    public static final int MAX_BYTES = 1024 * 1024;
    /** Room for a trace's commands in the file; beyond it the rest is left out and {@code cut} says so. */
    static final int TRACE_BUDGET = 768 * 1024;
    /** At most this much of a trace file is read. */
    static final int TRACE_READ_LIMIT = 8 * 1024 * 1024;
    /** A command's text in a trace is cut to this many characters. */
    static final int MAX_COMMAND_CHARS = 1000;
    /** At most this many functions a trace lists, and project tick functions the file lists. */
    static final int MAX_FUNCTIONS = 2000;
    /** The function tags the overlay pack replaces. */
    static final Identifier TICK_TAG = Identifier.withDefaultNamespace("tick");
    static final String TRACE_PREFIX = "debug-trace-";
    /** The result Minecraft writes after a traced command that returned one: {@code <command> -> <result>}. */
    private static final java.util.regex.Pattern TRACE_RESULT = java.util.regex.Pattern.compile(" -> -?\\d+$");

    /** The plain lines a refusal gives (shown by the app as they are). */
    public static final String REFUSED_NOT_PLAY = "This world was not opened by MCSuperMods' Play, so nothing was measured.";
    public static final String REFUSED_SERVER = "MCSuperMods measures only in a world opened by Play, not on a server.";
    public static final String REFUSED_RUNNING = "A measure is already under way; wait for it to finish.";
    public static final String REFUSED_FROZEN = "The game's ticks are frozen, so nothing can be measured. Type /tick unfreeze first.";
    public static final String REFUSED_SECONDS = "A measure lasts " + MIN_SECONDS + " to " + MAX_SECONDS + " seconds.";
    public static final String CLOSED = "The world closed before the measure finished.";

    private static final Gson GSON = new GsonBuilder().setPrettyPrinting().disableHtmlEscaping().create();

    /**
     * What the app asked for.
     *
     * @param seq            the request's {@code seq}, written back in the file
     * @param seconds        how long each reading lasts ({@value #MIN_SECONDS} to {@value #MAX_SECONDS})
     * @param compareWithout also read the ticks with the project's tick functions paused
     * @param trace          one of the project's functions to trace with {@code /debug function}, or null
     */
    public record Request(long seq, int seconds, boolean compareWithout, String trace) {}

    /**
     * What a measure did.
     *
     * @param measured true when the file was written
     * @param message  when not measured, the reason in plain words; else null
     * @param file     the file written, or null
     */
    public record Result(boolean measured, String message, Path file) {
        static Result refused(String message) {
            return new Result(false, message, null);
        }
    }

    /**
     * One reading of tick work times, in milliseconds rounded to a thousandth.
     *
     * @param ticks     the ticks read
     * @param meanMs    their mean
     * @param p95Ms     the 95th percentile (nearest rank)
     * @param slowestMs the slowest
     */
    public record Ticks(int ticks, double meanMs, double p95Ms, double slowestMs) {
        /** The reading of {@code nanos}, one work time a tick. Pure. */
        public static Ticks of(long[] nanos) {
            if (nanos.length == 0) {
                return new Ticks(0, 0, 0, 0);
            }
            long[] sorted = nanos.clone();
            Arrays.sort(sorted);
            double sum = 0;
            for (long n : sorted) {
                sum += n;
            }
            int rank = (int) Math.ceil(0.95 * sorted.length) - 1;
            return new Ticks(sorted.length, ms(sum / sorted.length), ms(sorted[Math.max(0, rank)]), ms(sorted[sorted.length - 1]));
        }

        private static double ms(double nanos) {
            return Math.round(Math.max(0, nanos) / 1_000d) / 1_000d;
        }
    }

    /** Something the measure could not do or wants said, with a stable {@code id} and a plain line. */
    public record Note(String id, String text) {}

    /** How often one command ran in a trace. */
    public record TraceCommand(String command, int count) {}

    /** One function of a trace: how often it was called and its commands in the order first run. */
    public record TraceFunction(String id, int calls, List<TraceCommand> commands) {}

    /**
     * A trace read back.
     *
     * @param function  the function traced
     * @param file      the trace file, relative to the folder holding {@code debug/}, with {@code /}
     * @param commands  every command run, counted
     * @param functions each function in the order first seen
     * @param cut       true when some of it was left out for size
     */
    public record Trace(String function, String file, int commands, List<TraceFunction> functions, boolean cut) {}

    /** Everything the file says. */
    public record Report(long seq, String mcVersion, int seconds, double tickRate, double targetMs, Ticks with, Ticks without,
            List<String> tickFunctions, Trace trace, List<Note> notes) {}

    private enum Phase {
        WITH,
        PAUSING,
        SETTLE,
        WITHOUT,
        RESUMING,
        TRACING
    }

    /** The measure under way. */
    private static final class Run {
        final MinecraftServer server;
        final DevMode.State state;
        final Request request;
        final CompletableFuture<Result> answer = new CompletableFuture<>();
        final List<String> project;
        final List<String> others;
        final List<Note> notes = new ArrayList<>();
        final int ticks;
        Phase phase = Phase.WITH;
        long[] last;
        long[] samples;
        int sampled;
        int phaseTicks;
        Ticks with;
        Ticks without;
        Trace trace;
        CompletableFuture<Void> reload;
        Path pack;
        boolean pauseFailed;
        boolean paused;
        int pausedTicks;
        Map<Path, Long> traceBefore;
        long traceStarted;
        String cancelMessage;

        Run(MinecraftServer server, DevMode.State state, Request request, List<String> project, List<String> others) {
            this.server = server;
            this.state = state;
            this.request = request;
            this.project = project;
            this.others = others;
            this.ticks = request.seconds() * TICKS_PER_SECOND;
        }
    }

    private static volatile Run current;

    private DevMeasure() {}

    /** Registers the tick and lifecycle listeners (from {@link DevMode#register()}). */
    static void register() {
        ServerTickEvents.END_SERVER_TICK.register(DevMeasure::tick);
        ServerLifecycleEvents.SERVER_STARTED.register(server -> cleanUp(server, DevMode.current()));
        ServerLifecycleEvents.SERVER_STOPPED.register(DevMeasure::serverStopped);
    }

    /** Whether a measure is under way. */
    public static boolean running() {
        return current != null;
    }

    /**
     * The reason a measure is refused, or null when it may start. Pure: the GameTest and JUnit prove each refusal.
     *
     * @param devMode    dev mode is on for this server
     * @param dedicated  the server is a dedicated server
     * @param gameTest   the server is a GameTest run (Fabric's GameTest server reports itself as dedicated)
     * @param running    a measure is already under way
     * @param frozen     the game's ticks are frozen ({@code /tick freeze})
     * @param namespaces the project's namespaces
     * @param trace      the function to trace, or null
     */
    public static String refusal(boolean devMode, boolean dedicated, boolean gameTest, boolean running, boolean frozen, int seconds,
            List<String> namespaces, String trace) {
        if (dedicated && !gameTest) {
            return REFUSED_SERVER;
        }
        if (!devMode) {
            return REFUSED_NOT_PLAY;
        }
        if (running) {
            return REFUSED_RUNNING;
        }
        if (frozen) {
            return REFUSED_FROZEN;
        }
        if (seconds < MIN_SECONDS || seconds > MAX_SECONDS) {
            return REFUSED_SECONDS;
        }
        if (trace != null && !isProjectFunction(trace, namespaces)) {
            return "MCSuperMods only traces your project's own functions, and " + trace + " is not one.";
        }
        return null;
    }

    /** Whether {@code id} is a function id ({@code <namespace>:<path>}) of one of {@code namespaces}. Pure. */
    public static boolean isProjectFunction(String id, List<String> namespaces) {
        Identifier parsed = id == null ? null : Identifier.tryParse(id);
        return parsed != null && id.indexOf(':') > 0 && !parsed.getPath().isEmpty() && namespaces.contains(parsed.getNamespace());
    }

    /** Starts a measure for the running dev session ({@link DevMode#current()}). Call on the server thread. */
    public static CompletableFuture<Result> start(MinecraftServer server, Request request) {
        return start(server, DevMode.current(), request);
    }

    /**
     * Starts a measure with {@code state}'s namespaces and dev folder, or answers at once with the refusal. Call on the
     * server thread; the answer completes on it when the file is written.
     */
    public static CompletableFuture<Result> start(MinecraftServer server, DevMode.State state, Request request) {
        List<String> namespaces = state == null ? List.of() : state.info().namespaces();
        String refused = refusal(state != null, server.isDedicatedServer(), System.getProperty(DevMode.GAMETEST_PROPERTY) != null,
                current != null, server.tickRateManager().isFrozen(), request.seconds(), namespaces, request.trace());
        if (refused == null && request.trace() != null && server.getFunctions().get(Identifier.parse(request.trace())).isEmpty()) {
            refused = "This world does not have the function " + request.trace() + " yet. Press Reload, then try again.";
        }
        if (refused != null) {
            MsmRuntime.LOGGER.info("[{}] dev: measure {} refused: {}", MsmRuntime.MOD_ID, request.seq(), refused);
            return CompletableFuture.completedFuture(Result.refused(refused));
        }
        List<String> project = new ArrayList<>();
        List<String> others = new ArrayList<>();
        for (Identifier id : new LinkedHashSet<>(FunctionTags.members(server, TICK_TAG))) {
            (namespaces.contains(id.getNamespace()) ? project : others).add(id.toString());
        }
        Run run = new Run(server, state, request, project, others);
        run.samples = new long[run.ticks + 4];
        current = run;
        MsmRuntime.LOGGER.info("[{}] dev: measure {} for {} second(s){}{}; the project's tick functions: {}", MsmRuntime.MOD_ID,
                request.seq(), request.seconds(), request.compareWithout() ? ", with and without the tick functions" : "",
                request.trace() == null ? "" : ", tracing " + request.trace(), project);
        return run.answer;
    }

    /**
     * Stops the measure under way: the tick functions come back if they were paused, and the answer is {@code message}.
     * Call on the server thread.
     */
    public static void cancel(MinecraftServer server, String message) {
        Run run = current;
        if (run != null && run.server == server && run.cancelMessage == null) {
            run.cancelMessage = message;
        }
    }

    // ---- the ticks ----

    private static void tick(MinecraftServer server) {
        Run run = current;
        if (run == null || run.server != server) {
            return;
        }
        try {
            step(run);
        } catch (RuntimeException e) {
            MsmRuntime.LOGGER.error("[{}] dev: measure {} failed", MsmRuntime.MOD_ID, run.request.seq(), e);
            String stopped = "The measure stopped; see the game log.";
            try {
                if (run.paused && run.phase != Phase.RESUMING) {
                    run.cancelMessage = stopped;
                    startResume(run);
                    return;
                }
            } catch (RuntimeException again) {
                MsmRuntime.LOGGER.error("[{}] dev: could not bring the tick functions back; Reload brings them back", MsmRuntime.MOD_ID,
                        again);
                deletePack(run.pack);
            }
            finish(run, Result.refused(stopped));
        }
    }

    private static void step(Run run) {
        MinecraftServer server = run.server;
        if (run.cancelMessage != null && run.phase != Phase.PAUSING && run.phase != Phase.RESUMING) {
            if (run.paused) {
                startResume(run);
            } else {
                finish(run, Result.refused(run.cancelMessage));
            }
            return;
        }
        switch (run.phase) {
            case WITH -> {
                if (read(run)) {
                    run.with = Ticks.of(Arrays.copyOf(run.samples, run.sampled));
                    if (run.request.compareWithout() && !run.project.isEmpty()) {
                        startPause(run);
                    } else {
                        if (run.request.compareWithout()) {
                            run.notes.add(new Note("no-tick-functions",
                                    "Your mod has no functions that run every tick, so there was nothing to pause."));
                        }
                        startTrace(run);
                    }
                }
            }
            case PAUSING -> {
                if (!run.reload.isDone()) {
                    return;
                }
                run.paused = true;
                boolean failed = run.reload.isCompletedExceptionally() || containsAny(FunctionTags.members(server, TICK_TAG), run.project);
                if (failed) {
                    run.pauseFailed = true;
                    run.notes.add(new Note("pause-failed",
                            "The game could not pause your tick functions (the data packs did not reload), so there is no time without them."));
                    startResume(run);
                } else if (run.cancelMessage != null) {
                    startResume(run);
                } else {
                    run.phase = Phase.SETTLE;
                    run.phaseTicks = 0;
                }
            }
            case SETTLE -> {
                if (++run.phaseTicks >= SETTLE_TICKS) {
                    run.phase = Phase.WITHOUT;
                    run.phaseTicks = 0;
                    run.last = null;
                    run.sampled = 0;
                }
            }
            case WITHOUT -> {
                if (read(run)) {
                    run.without = Ticks.of(Arrays.copyOf(run.samples, run.sampled));
                    startResume(run);
                }
            }
            case RESUMING -> {
                if (!run.reload.isDone()) {
                    return;
                }
                boolean failed = run.reload.isCompletedExceptionally();
                deletePack(run.pack);
                run.paused = false;
                if (failed) {
                    run.notes.add(new Note("resume-failed",
                            "The game could not bring your tick functions back after the measure; press Reload in MCSuperMods."));
                } else if (!run.pauseFailed) {
                    run.notes.add(new Note("reloads", "Pausing and bringing back your tick functions reloaded the data packs twice, "
                            + "about a second each time; your load functions ran once more, as after Reload."));
                    if (!run.others.isEmpty()) {
                        run.notes.add(new Note("others-kept",
                                "The tick functions of other data packs and mods kept running while yours were paused."));
                    }
                }
                if (run.cancelMessage != null) {
                    finish(run, Result.refused(run.cancelMessage));
                } else {
                    startTrace(run);
                }
            }
            case TRACING -> {
                Path found = newTraceFile(run);
                if (found != null) {
                    run.trace = readTrace(run, found);
                    write(run);
                } else if (++run.phaseTicks > TRACE_WAIT_TICKS) {
                    run.notes.add(new Note("trace-not-found", "Minecraft did not write the trace file, so there is no count by line."));
                    write(run);
                }
            }
        }
    }

    /**
     * One tick of a reading: the first call keeps the window of tick times, each later one adds the slots that changed
     * since (one a tick). Ticks while the game is paused are not counted, and the window is kept afresh after one (what
     * changed while paused is left out). True when the reading is complete.
     */
    private static boolean read(Run run) {
        if (run.server.isPaused()) {
            run.pausedTicks++;
            run.last = null;
            return false;
        }
        long[] now = run.server.getTickTimesNanos().clone();
        if (run.last == null || run.last.length != now.length) {
            run.last = now;
            return false;
        }
        for (int i = 0; i < now.length; i++) {
            if (now[i] != run.last[i] && run.sampled < run.samples.length) {
                run.samples[run.sampled++] = now[i];
            }
        }
        run.last = now;
        return ++run.phaseTicks >= run.ticks;
    }

    private static boolean containsAny(List<Identifier> ids, List<String> wanted) {
        for (Identifier id : ids) {
            if (wanted.contains(id.toString())) {
                return true;
            }
        }
        return false;
    }

    // ---- pausing the tick functions (S11) ----

    private static void startPause(Run run) {
        MinecraftServer server = run.server;
        run.pack = server.getWorldPath(LevelResource.DATAPACK_DIR).resolve(PAUSE_PACK);
        try {
            writePausePack(run.pack, run.others);
            PackRepository repository = server.getPackRepository();
            repository.reload();
            String id = packId();
            if (!repository.isAvailable(id)) {
                throw new IOException("the data pack " + id + " is not available");
            }
            Set<String> selected = new LinkedHashSet<>(repository.getSelectedIds());
            selected.remove(id);
            selected.add(id);
            run.phase = Phase.PAUSING;
            run.reload = server.reloadResources(selected);
        } catch (IOException | RuntimeException e) {
            MsmRuntime.LOGGER.warn("[{}] dev: measure {} could not pause the tick functions: {}", MsmRuntime.MOD_ID, run.request.seq(),
                    e.toString());
            deletePack(run.pack);
            run.notes.add(new Note("pause-failed",
                    "The game could not pause your tick functions (the data packs did not reload), so there is no time without them."));
            startTrace(run);
        }
    }

    private static void startResume(Run run) {
        PackRepository repository = run.server.getPackRepository();
        List<String> selected = new ArrayList<>(repository.getSelectedIds());
        selected.remove(packId());
        run.phase = Phase.RESUMING;
        run.reload = run.server.reloadResources(selected);
    }

    static String packId() {
        return "file/" + PAUSE_PACK;
    }

    /** The overlay pack's files: {@code #minecraft:tick} as {@code others}, {@code #minecraft:load} empty. Pure. */
    public static Map<String, String> pausePackFiles(List<String> others) {
        Map<String, String> files = new TreeMap<>();
        String format = "[" + SharedConstants.DATA_PACK_FORMAT_MAJOR + "," + SharedConstants.DATA_PACK_FORMAT_MINOR + "]";
        files.put("pack.mcmeta", "{\"pack\":{\"description\":\"MCSuperMods pauses your tick functions while it measures (safe to delete)\","
                + "\"max_format\":" + format + ",\"min_format\":" + format + ",\"pack_format\":" + SharedConstants.DATA_PACK_FORMAT_MAJOR
                + "}}\n");
        JsonArray values = new JsonArray();
        for (String id : others) {
            JsonObject entry = new JsonObject();
            entry.addProperty("id", id);
            entry.addProperty("required", false);
            values.add(entry);
        }
        JsonObject tick = new JsonObject();
        tick.addProperty("replace", true);
        tick.add("values", values);
        files.put("data/minecraft/tags/function/tick.json", tick + "\n");
        files.put("data/minecraft/tags/function/load.json", "{\"replace\":true,\"values\":[]}\n");
        return files;
    }

    private static void writePausePack(Path pack, List<String> others) throws IOException {
        deletePack(pack);
        for (Map.Entry<String, String> file : pausePackFiles(others).entrySet()) {
            Path path = pack.resolve(file.getKey());
            Files.createDirectories(path.getParent());
            Files.writeString(path, file.getValue(), StandardCharsets.UTF_8);
        }
    }

    private static void deletePack(Path pack) {
        if (pack == null || !Files.exists(pack)) {
            return;
        }
        try (Stream<Path> walk = Files.walk(pack)) {
            for (Path p : walk.sorted(Comparator.reverseOrder()).toList()) {
                Files.deleteIfExists(p);
            }
        } catch (IOException | RuntimeException e) {
            MsmRuntime.LOGGER.warn("[{}] dev: could not remove {}: {}", MsmRuntime.MOD_ID, pack, e.toString());
        }
    }

    /**
     * {@code SERVER_STARTED} in dev mode: a pause pack left by a measure the game could not finish (it stopped or
     * crashed) is disabled and deleted, so the project's tick functions run again. With dev mode off nothing is touched.
     */
    private static void cleanUp(MinecraftServer server, DevMode.State state) {
        if (state == null) {
            return;
        }
        try {
            Path pack = server.getWorldPath(LevelResource.DATAPACK_DIR).resolve(PAUSE_PACK);
            if (!Files.exists(pack)) {
                return;
            }
            PackRepository repository = server.getPackRepository();
            if (repository.getSelectedIds().contains(packId())) {
                List<String> selected = new ArrayList<>(repository.getSelectedIds());
                selected.remove(packId());
                MsmRuntime.LOGGER.info("[{}] dev: a measure's pause pack was left in the world; bringing the tick functions back",
                        MsmRuntime.MOD_ID);
                server.reloadResources(selected).whenComplete((v, e) -> deletePack(pack));
            } else {
                deletePack(pack);
            }
        } catch (RuntimeException e) {
            MsmRuntime.LOGGER.warn("[{}] dev: could not clean up a measure's pause pack: {}", MsmRuntime.MOD_ID, e.toString());
        }
    }

    private static void serverStopped(MinecraftServer server) {
        Run run = current;
        if (run == null || run.server != server) {
            return;
        }
        // The world was saved with the pack chosen; a missing pack is dropped when the world opens again.
        deletePack(run.pack);
        finish(run, Result.refused(CLOSED));
    }

    private static void finish(Run run, Result result) {
        if (current == run) {
            current = null;
        }
        run.answer.complete(result);
        if (result.measured()) {
            MsmRuntime.LOGGER.info("[{}] dev: measure {} written to {}", MsmRuntime.MOD_ID, run.request.seq(), result.file());
        } else {
            MsmRuntime.LOGGER.warn("[{}] dev: measure {} stopped: {}", MsmRuntime.MOD_ID, run.request.seq(), result.message());
        }
    }

    // ---- the trace (S2) ----

    private static void startTrace(Run run) {
        if (run.request.trace() == null) {
            write(run);
            return;
        }
        run.phase = Phase.TRACING;
        run.phaseTicks = 0;
        run.traceBefore = traceFiles(traceFolders(run.server));
        run.traceStarted = System.currentTimeMillis();
        run.server.getCommands().performPrefixedCommand(run.server.createCommandSourceStack().withSuppressedOutput(),
                "debug function " + run.request.trace());
        run.notes.add(new Note("trace-ran-function",
                "Tracing ran " + run.request.trace() + " once more, as the server, so whatever it does happened again."));
        Path found = newTraceFile(run);
        if (found != null) {
            run.trace = readTrace(run, found);
            write(run);
        }
    }

    /** The folders {@code /debug} may write into: the server's folder's {@code debug/}, and the game folder's. */
    private static List<Path> traceFolders(MinecraftServer server) {
        Set<Path> folders = new LinkedHashSet<>();
        folders.add(server.getServerDirectory().toAbsolutePath().normalize().resolve("debug"));
        folders.add(FabricLoader.getInstance().getGameDir().toAbsolutePath().normalize().resolve("debug"));
        return new ArrayList<>(folders);
    }

    private static Map<Path, Long> traceFiles(List<Path> folders) {
        Map<Path, Long> files = new HashMap<>();
        for (Path folder : folders) {
            if (!Files.isDirectory(folder)) {
                continue;
            }
            try (DirectoryStream<Path> stream = Files.newDirectoryStream(folder, TRACE_PREFIX + "*.txt")) {
                for (Path file : stream) {
                    files.put(file, Files.getLastModifiedTime(file).toMillis());
                }
            } catch (IOException | RuntimeException e) {
                // unreadable: as if empty
            }
        }
        return files;
    }

    /** The trace file written since the trace started (new, or rewritten in the same second), or null. */
    private static Path newTraceFile(Run run) {
        Path newest = null;
        long newestTime = Long.MIN_VALUE;
        for (Map.Entry<Path, Long> file : traceFiles(traceFolders(run.server)).entrySet()) {
            Long before = run.traceBefore.get(file.getKey());
            if ((before == null || file.getValue() > before) && file.getValue() > newestTime) {
                newest = file.getKey();
                newestTime = file.getValue();
            }
        }
        return newest;
    }

    private static Trace readTrace(Run run, Path file) {
        String text;
        boolean cut = false;
        try (InputStream in = Files.newInputStream(file)) {
            byte[] bytes = in.readNBytes(TRACE_READ_LIMIT + 1);
            if (bytes.length > TRACE_READ_LIMIT) {
                bytes = Arrays.copyOf(bytes, TRACE_READ_LIMIT);
                cut = true;
            }
            text = new String(bytes, StandardCharsets.UTF_8);
        } catch (IOException e) {
            MsmRuntime.LOGGER.warn("[{}] dev: could not read {}: {}", MsmRuntime.MOD_ID, file, e.toString());
            run.notes.add(new Note("trace-not-found", "Minecraft did not write the trace file, so there is no count by line."));
            return null;
        }
        Path folder = file.getParent().getParent();
        String relative = folder.relativize(file).toString().replace('\\', '/');
        Trace trace = parseTrace(run.request.trace(), relative, text);
        return cut && !trace.cut() ? new Trace(trace.function(), trace.file(), trace.commands(), trace.functions(), true) : trace;
    }

    /**
     * A {@code /debug function} trace as counts. Minecraft writes the traced id on the first line, then each call as
     * {@code [F] <id> size=<lines>} and each command run as {@code [C] <command>}, with {@code  -> <result>} after a
     * command that returned one, indented by depth, a function's commands one step deeper than its {@code [F]} line (read
     * on both targets by {@code MsmDevMeasureGameTest}). Each {@code [F]} line is a call of that function; each {@code [C]}
     * line, its result taken off, a command of the function it is indented under (whether commands sit deeper than their
     * {@code [F]} line or level with it is read from the file itself); the other lines (the header, {@code [M]} messages,
     * {@code [E]} errors) are left out. Commands before any {@code [F]} line count for {@code function}. A command whose
     * own text ends in {@code " -> <number>"} loses that end too. Pure: JUnit covers both layouts.
     */
    public static Trace parseTrace(String function, String file, String text) {
        String[] lines = text.split("\r?\n", -1);
        // How much deeper a function's commands sit than its [F] line: from the first [F] followed by a [C].
        int offset = 1;
        for (int i = 0, lastF = -1; i < lines.length; i++) {
            String t = lines[i].strip();
            if (t.startsWith("[F] ")) {
                lastF = indent(lines[i]);
            } else if (t.startsWith("[C] ") && lastF >= 0) {
                offset = Math.max(0, indent(lines[i]) - lastF);
                break;
            }
        }
        Map<String, int[]> calls = new LinkedHashMap<>();
        Map<String, LinkedHashMap<String, int[]>> commands = new LinkedHashMap<>();
        Deque<Map.Entry<Integer, String>> stack = new ArrayDeque<>();
        int total = 0;
        for (String line : lines) {
            String t = line.strip();
            int depth = indent(line);
            if (t.startsWith("[F] ")) {
                String rest = t.substring(4).strip();
                int space = rest.indexOf(' ');
                String id = space < 0 ? rest : rest.substring(0, space);
                while (!stack.isEmpty() && stack.peek().getKey() >= depth) {
                    stack.pop();
                }
                stack.push(Map.entry(depth, id));
                calls.computeIfAbsent(id, k -> new int[1])[0]++;
                commands.computeIfAbsent(id, k -> new LinkedHashMap<>());
            } else if (t.startsWith("[C] ")) {
                String command = TRACE_RESULT.matcher(t.substring(4)).replaceFirst("");
                if (command.length() > MAX_COMMAND_CHARS) {
                    command = command.substring(0, MAX_COMMAND_CHARS);
                }
                while (!stack.isEmpty() && stack.peek().getKey() > depth - offset) {
                    stack.pop();
                }
                String owner = stack.isEmpty() ? function : stack.peek().getValue();
                commands.computeIfAbsent(owner, k -> new LinkedHashMap<>()).computeIfAbsent(command, k -> new int[1])[0]++;
                total++;
            }
        }
        List<TraceFunction> functions = new ArrayList<>();
        boolean cut = false;
        int budget = TRACE_BUDGET;
        for (Map.Entry<String, LinkedHashMap<String, int[]>> entry : commands.entrySet()) {
            if (functions.size() >= MAX_FUNCTIONS || budget <= 0) {
                cut = true;
                break;
            }
            List<TraceCommand> list = new ArrayList<>();
            for (Map.Entry<String, int[]> command : entry.getValue().entrySet()) {
                budget -= command.getKey().length() + 64;
                if (budget <= 0) {
                    cut = true;
                    break;
                }
                list.add(new TraceCommand(command.getKey(), command.getValue()[0]));
            }
            budget -= entry.getKey().length() + 64;
            int[] called = calls.get(entry.getKey());
            functions.add(new TraceFunction(entry.getKey(), called == null ? 0 : called[0], List.copyOf(list)));
        }
        return new Trace(function, file, total, List.copyOf(functions), cut);
    }

    private static int indent(String line) {
        int i = 0;
        while (i < line.length() && Character.isWhitespace(line.charAt(i))) {
            i++;
        }
        return i;
    }

    // ---- the file ----

    private static void write(Run run) {
        MinecraftServer server = run.server;
        List<String> tick = run.project.size() > MAX_FUNCTIONS ? run.project.subList(0, MAX_FUNCTIONS) : run.project;
        List<Note> notes = new ArrayList<>();
        notes.add(new Note("per-function",
                "Minecraft's /perf, which names each function's share of a tick, is not on a single-player world's server, "
                        + "so this measure gives the whole tick's time only."));
        if (run.pausedTicks > 0) {
            notes.add(new Note("game-paused", "The game was paused for a while during the measure; that time was left out."));
        }
        notes.addAll(run.notes);
        Report report = new Report(run.request.seq(), SharedConstants.getCurrentVersion().id(), run.request.seconds(),
                server.tickRateManager().tickrate(), server.tickRateManager().millisecondsPerTick(), run.with, run.without, tick,
                run.trace, notes);
        try {
            Path file = write(run.state.root(), render(report));
            finish(run, new Result(true, null, file));
        } catch (IOException | RuntimeException e) {
            MsmRuntime.LOGGER.warn("[{}] dev: could not write {}: {}", MsmRuntime.MOD_ID, FILE, e.toString());
            finish(run, Result.refused("The measure could not be saved; see the game log."));
        }
    }

    /** Writes {@code text} to {@code root/}{@value #FILE} atomically. */
    public static Path write(Path root, String text) throws IOException {
        Files.createDirectories(root);
        Path file = root.resolve(FILE);
        Path temp = root.resolve(FILE + ".tmp");
        Files.writeString(temp, text, StandardCharsets.UTF_8);
        try {
            Files.move(temp, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        } catch (AtomicMoveNotSupportedException e) {
            Files.move(temp, file, StandardCopyOption.REPLACE_EXISTING);
        }
        return file;
    }

    /**
     * The file's text: sorted keys, 2-space indent, a final newline; at most {@value #MAX_BYTES} bytes (a trace that does
     * not fit is dropped and a note says so). Pure: the JUnit test renders made-up reports through it.
     */
    public static String render(Report report) {
        String text = text(report);
        if (text.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES && report.trace() != null) {
            List<Note> notes = new ArrayList<>(report.notes());
            notes.add(new Note("trace-too-big", "The trace was too big to keep, so there is no count by line."));
            text = text(new Report(report.seq(), report.mcVersion(), report.seconds(), report.tickRate(), report.targetMs(), report.with(),
                    report.without(), report.tickFunctions(), null, notes));
        }
        return text;
    }

    private static String text(Report report) {
        TreeMap<String, JsonElement> root = new TreeMap<>();
        root.put("formatVersion", number(FORMAT));
        root.put("mcVersion", string(report.mcVersion()));
        JsonArray notes = new JsonArray();
        for (Note note : report.notes()) {
            JsonObject n = new JsonObject();
            n.addProperty("id", note.id());
            n.addProperty("text", note.text());
            notes.add(n);
        }
        root.put("notes", notes);
        root.put("seconds", number(report.seconds()));
        root.put("seq", number(report.seq()));
        root.put("targetMs", number(round(report.targetMs())));
        JsonArray tick = new JsonArray();
        report.tickFunctions().forEach(tick::add);
        root.put("tickFunctions", tick);
        root.put("tickRate", number(round(report.tickRate())));
        if (report.trace() != null) {
            Trace t = report.trace();
            JsonObject trace = new JsonObject();
            trace.addProperty("commands", t.commands());
            if (t.cut()) {
                trace.addProperty("cut", true);
            }
            trace.addProperty("file", t.file());
            trace.addProperty("function", t.function());
            JsonArray functions = new JsonArray();
            for (TraceFunction f : t.functions()) {
                JsonObject fn = new JsonObject();
                fn.addProperty("calls", f.calls());
                JsonArray commands = new JsonArray();
                for (TraceCommand c : f.commands()) {
                    JsonObject command = new JsonObject();
                    command.addProperty("command", c.command());
                    command.addProperty("count", c.count());
                    commands.add(command);
                }
                fn.add("commands", commands);
                fn.addProperty("id", f.id());
                functions.add(fn);
            }
            trace.add("functions", functions);
            root.put("trace", trace);
        }
        if (report.with() != null) {
            root.put("withFunctions", ticks(report.with()));
        }
        if (report.without() != null) {
            root.put("withoutFunctions", ticks(report.without()));
        }
        JsonObject out = new JsonObject();
        root.forEach(out::add);
        return GSON.toJson(out) + "\n";
    }

    private static JsonObject ticks(Ticks t) {
        JsonObject out = new JsonObject();
        out.addProperty("meanMs", t.meanMs());
        out.addProperty("p95Ms", t.p95Ms());
        out.addProperty("slowestMs", t.slowestMs());
        out.addProperty("ticks", t.ticks());
        return out;
    }

    private static double round(double value) {
        return Double.isFinite(value) ? Math.round(value * 1000d) / 1000d : 0;
    }

    private static JsonElement number(Number n) {
        return new com.google.gson.JsonPrimitive(n);
    }

    private static JsonElement string(String s) {
        return new com.google.gson.JsonPrimitive(s);
    }

    /** Client ticks the dev client waits for a measure of {@code seconds}: both readings and two minutes for the rest. */
    public static int clientTimeoutTicks(int seconds) {
        return (2 * Math.clamp(seconds, MIN_SECONDS, MAX_SECONDS) + 120) * TICKS_PER_SECOND;
    }
}
