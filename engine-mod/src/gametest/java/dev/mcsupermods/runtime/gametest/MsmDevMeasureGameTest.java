package dev.mcsupermods.runtime.gametest;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import dev.mcsupermods.runtime.MsmRuntime;
import dev.mcsupermods.runtime.dev.DevFiles;
import dev.mcsupermods.runtime.dev.DevMeasure;
import dev.mcsupermods.runtime.dev.DevMode;
import dev.mcsupermods.runtime.dev.FunctionTags;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Deque;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.function.BooleanSupplier;
import java.util.stream.Stream;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.SharedConstants;
import net.minecraft.commands.CommandSourceStack;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.resources.Identifier;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.packs.repository.PackRepository;
import net.minecraft.world.level.storage.LevelResource;
import net.minecraft.world.scores.Objective;
import net.minecraft.world.scores.ScoreHolder;

/**
 * Measure in Minecraft from dev mode (ADR 0154 D7, B1293; {@link DevMeasure}), on the GameTest server with MSM's own
 * made-up functions: a data pack written by the test puts {@code msm_measure:tick} (the project's) and
 * {@code msm_measure_other:tick} (another pack's) in {@code #minecraft:tick}; a measure of 5 seconds with and without
 * the project's tick functions and a trace of {@code msm_measure:traced} (which calls {@code msm_measure:helper} twice)
 * writes {@code measure.json} into the test's own dev folder under {@code msm-dev-measure-gametest/} (dev mode decided
 * through the GameTest route of {@link DevMode#decide}, so {@code MsmDevModeGameTest}'s dev folder is never touched). The
 * scores prove the pause: the project's tick function stood still while the other kept running. Every refusal is proved.
 * The test's pack, its trace file and its folder are removed at the end.
 */
public class MsmDevMeasureGameTest {
    private static final Path ROOT = Path.of("msm-dev-measure-gametest").toAbsolutePath().normalize();
    private static final String PACK = "msm_measure_gametest";
    private static final String NS = "msm_measure";
    private static final String OBJ = "msm_measure";
    private static final Identifier TICK = Identifier.withDefaultNamespace("tick");

    private static DevMode.State devState(Path root) {
        write(root.resolve(DevFiles.DEV_INFO_FILE), "{\n  \"appVersion\": \"gametest\",\n  \"format\": 1,\n  \"namespaces\": [\"" + NS
                + "\"],\n  \"target\": \"gametest\",\n  \"world\": \"msm-test-" + NS + "\"\n}\n");
        DevMode.Decision decision = DevMode.decide(false, true, true, Path.of("game"), root.toString(), MsmDevMeasureGameTest::read);
        return decision.state().orElseThrow(() -> new IllegalStateException("dev mode off for " + root + ": " + decision.problem()));
    }

    /**
     * Refused outside Play (no dev mode) and on a dedicated server that is not a GameTest run, at once and with nothing
     * written; the GameTest route itself may measure.
     */
    @GameTest
    public void refusedOutsidePlayAndOnAServer(GameTestHelper helper) {
        MinecraftServer server = helper.getLevel().getServer();
        Path root = ROOT.resolve("refused");
        deleteTree(root);
        CompletableFuture<DevMeasure.Result> answer = DevMeasure.start(server, null, new DevMeasure.Request(1, 10, true, null));
        helper.assertTrue(answer.isDone(), "answered at once");
        helper.assertValueEqual(answer.join(), new DevMeasure.Result(false, DevMeasure.REFUSED_NOT_PLAY, null), "dev mode off");
        List<String> ns = List.of(NS);
        helper.assertValueEqual(DevMeasure.refusal(true, true, false, false, false, 10, ns, null), DevMeasure.REFUSED_SERVER,
                "a dedicated server");
        String route = DevMeasure.refusal(true, server.isDedicatedServer(), System.getProperty(DevMode.GAMETEST_PROPERTY) != null, false,
                server.tickRateManager().isFrozen(), 10, ns, NS + ":tick");
        helper.assertTrue(route == null, "the GameTest route refused: " + route);
        helper.assertFalse(Files.exists(root.resolve(DevMeasure.FILE)), "file written when refused");
        helper.succeed();
    }

    /** A made-up tick function measured with and without, a trace counted, and the refusals of a running world. */
    @GameTest(maxTicks = 3000)
    public void measuresAMadeUpTickFunction(GameTestHelper helper) {
        Steps steps = new Steps(helper);
        helper.onEachTick(steps::tick);
        helper.succeedWhen(() -> helper.assertTrue(steps.done, "at step " + steps.at));
    }

    private static final class Steps {
        final GameTestHelper helper;
        final MinecraftServer server;
        final Path root = ROOT.resolve("measure");
        final Deque<BooleanSupplier> steps = new ArrayDeque<>();
        boolean done;
        int at;
        DevMode.State state;
        CompletableFuture<Void> reload;
        CompletableFuture<DevMeasure.Result> answer;
        boolean pausedSeen;
        int minePaused = -1;
        int otherPaused = -1;
        int mineLastPaused;
        int otherLastPaused;
        int mineAtEnd;
        int ticksAfter;

        Steps(GameTestHelper helper) {
            this.helper = helper;
            this.server = helper.getLevel().getServer();
            steps.add(this::setUp);
            steps.add(this::reloaded);
            steps.add(this::start);
            steps.add(this::measured);
            steps.add(this::backAgain);
            steps.add(this::cleanUp);
            steps.add(this::reloaded);
            steps.add(this::removed);
        }

        void tick() {
            if (done) {
                return;
            }
            if (answer != null && !answer.isDone()) {
                watchThePause();
            }
            BooleanSupplier step = steps.peekFirst();
            if (step == null) {
                done = true;
                return;
            }
            if (step.getAsBoolean()) {
                steps.removeFirst();
                at++;
            }
        }

        boolean setUp() {
            deleteTree(root);
            state = devState(root);
            run("scoreboard objectives add " + OBJ + " dummy");
            for (String holder : List.of("#mine", "#other", "#work", "#traced", "#helped")) {
                run("scoreboard players set " + holder + " " + OBJ + " 0");
            }
            Path pack = server.getWorldPath(LevelResource.DATAPACK_DIR).resolve(PACK);
            deleteTree(pack);
            write(pack.resolve("pack.mcmeta"), DevMeasure.pausePackFiles(List.of()).get("pack.mcmeta"));
            write(pack.resolve("data/minecraft/tags/function/tick.json"), "{\"values\":[\"" + NS + ":tick\",\"msm_measure_other:tick\"]}\n");
            List<String> tick = new ArrayList<>(List.of("scoreboard players add #mine " + OBJ + " 1"));
            tick.addAll(Collections.nCopies(50, "scoreboard players add #work " + OBJ + " 1"));
            function(pack, NS, "tick", tick);
            function(pack, "msm_measure_other", "tick", List.of("scoreboard players add #other " + OBJ + " 1"));
            function(pack, NS, "traced", List.of("scoreboard players add #traced " + OBJ + " 1", "function " + NS + ":helper",
                    "function " + NS + ":helper", "scoreboard players add #traced " + OBJ + " 1"));
            function(pack, NS, "helper", List.of("scoreboard players add #helped " + OBJ + " 1", "scoreboard players add #helped " + OBJ + " 2"));
            reload = enable(true);
            return true;
        }

        boolean reloaded() {
            if (!reload.isDone()) {
                return false;
            }
            helper.assertFalse(reload.isCompletedExceptionally(), "the reload failed");
            return true;
        }

        boolean start() {
            List<Identifier> tick = FunctionTags.members(server, TICK);
            helper.assertTrue(tick.contains(Identifier.parse(NS + ":tick")) && tick.contains(Identifier.parse("msm_measure_other:tick")),
                    "the made-up tick functions: " + tick);
            // The refusals a running world gives, at once.
            refused(new DevMeasure.Request(1, 10, false, "msm_measure_other:tick"),
                    "MCSuperMods only traces your project's own functions, and msm_measure_other:tick is not one.");
            refused(new DevMeasure.Request(1, 10, false, NS + ":missing"),
                    "This world does not have the function msm_measure:missing yet. Press Reload, then try again.");
            refused(new DevMeasure.Request(1, 4, false, null), DevMeasure.REFUSED_SECONDS);
            refused(new DevMeasure.Request(1, 31, false, null), DevMeasure.REFUSED_SECONDS);
            helper.assertFalse(Files.exists(root.resolve(DevMeasure.FILE)), "file written when refused");

            answer = DevMeasure.start(server, state, new DevMeasure.Request(7, 5, true, NS + ":traced"));
            helper.assertFalse(answer.isDone(), "the measure answered at once: " + (answer.isDone() ? answer.join() : null));
            helper.assertTrue(DevMeasure.running(), "not running");
            refused(new DevMeasure.Request(8, 5, false, null), DevMeasure.REFUSED_RUNNING);
            return true;
        }

        /** While the project's tick function is out of the tag, its score must stand still and the other's go on. */
        void watchThePause() {
            boolean paused = !FunctionTags.members(server, TICK).contains(Identifier.parse(NS + ":tick"));
            if (!paused) {
                return;
            }
            int mine = score("#mine");
            int other = score("#other");
            if (!pausedSeen) {
                pausedSeen = true;
                minePaused = mine;
                otherPaused = other;
                helper.assertTrue(FunctionTags.members(server, TICK).contains(Identifier.parse("msm_measure_other:tick")),
                        "the other pack's tick function was paused too");
            }
            mineLastPaused = mine;
            otherLastPaused = other;
        }

        boolean measured() {
            if (!answer.isDone()) {
                return false;
            }
            DevMeasure.Result result = answer.join();
            Path file = root.resolve(DevMeasure.FILE);
            helper.assertValueEqual(result, new DevMeasure.Result(true, null, file), "the answer");
            helper.assertFalse(DevMeasure.running(), "still running");
            helper.assertFalse(Files.exists(root.resolve(DevMeasure.FILE + ".tmp")), "temporary file left");
            helper.assertFalse(Files.exists(server.getWorldPath(LevelResource.DATAPACK_DIR).resolve(DevMeasure.PAUSE_PACK)),
                    "the pause pack left");

            // The pause, by the scores.
            helper.assertTrue(pausedSeen, "the tick function was never paused");
            helper.assertValueEqual(mineLastPaused, minePaused, "the project's tick function ran while paused");
            helper.assertTrue(otherLastPaused - otherPaused >= 5 * 20, "the other tick function ran " + (otherLastPaused - otherPaused)
                    + " time(s) while the project's was paused");
            mineAtEnd = score("#mine");

            String text = read(file);
            JsonObject json = JsonParser.parseString(text).getAsJsonObject();
            helper.assertValueEqual(json.get("formatVersion").getAsInt(), DevMeasure.FORMAT, "format");
            helper.assertValueEqual(json.get("mcVersion").getAsString(), SharedConstants.getCurrentVersion().id(), "version");
            helper.assertValueEqual(json.get("seq").getAsLong(), 7L, "seq");
            helper.assertValueEqual(json.get("seconds").getAsInt(), 5, "seconds");
            helper.assertValueEqual(json.get("targetMs").getAsDouble(), (double) server.tickRateManager().millisecondsPerTick(), "target");
            helper.assertValueEqual(strings(json.getAsJsonArray("tickFunctions")), List.of(NS + ":tick"), "the project's tick functions");
            for (String reading : List.of("withFunctions", "withoutFunctions")) {
                JsonObject r = json.getAsJsonObject(reading);
                int ticks = r.get("ticks").getAsInt();
                helper.assertTrue(ticks >= 99 && ticks <= 101, reading + " ticks: " + ticks);
                double mean = r.get("meanMs").getAsDouble();
                double p95 = r.get("p95Ms").getAsDouble();
                double slowest = r.get("slowestMs").getAsDouble();
                helper.assertTrue(mean > 0 && p95 >= 0 && p95 <= slowest && mean <= slowest, reading + ": " + r);
            }
            Set<String> notes = new LinkedHashSet<>();
            for (JsonElement note : json.getAsJsonArray("notes")) {
                notes.add(note.getAsJsonObject().get("id").getAsString());
                helper.assertFalse(note.getAsJsonObject().get("text").getAsString().isBlank(), "a note without words");
            }
            helper.assertTrue(notes.containsAll(List.of("per-function", "reloads", "others-kept", "trace-ran-function")), "notes: " + notes);
            helper.assertFalse(notes.contains("pause-failed") || notes.contains("trace-not-found"), "notes: " + notes);

            // The trace: the traced function ran once more, and its helper twice, counted by command.
            JsonObject trace = json.getAsJsonObject("trace");
            helper.assertValueEqual(trace.get("function").getAsString(), NS + ":traced", "traced");
            String traceFile = trace.get("file").getAsString();
            helper.assertTrue(traceFile.startsWith("debug/debug-trace-") && traceFile.endsWith(".txt"), "trace file " + traceFile);
            Path written = server.getServerDirectory().toAbsolutePath().normalize().resolve(traceFile);
            helper.assertTrue(Files.isRegularFile(written), "no trace file at " + written);
            MsmRuntime.LOGGER.info("[{}] B1293 trace file of {}:\n{}", MsmRuntime.MOD_ID, NS + ":traced", read(written));
            helper.assertValueEqual(score("#traced"), 2, "the traced function's runs");
            helper.assertValueEqual(score("#helped"), 6, "the helper's runs");
            helper.assertValueEqual(trace.get("commands").getAsInt(), 8, "commands traced");
            helper.assertFalse(trace.has("cut"), "cut");
            JsonArray functions = trace.getAsJsonArray("functions");
            helper.assertValueEqual(functions.size(), 2, "functions traced");
            JsonObject traced = functions.get(0).getAsJsonObject();
            helper.assertValueEqual(traced.get("id").getAsString(), NS + ":traced", "first function");
            helper.assertValueEqual(counts(traced), List.of("scoreboard players add #traced msm_measure 1 = 2", "function msm_measure:helper = 2"),
                    "the traced function's commands");
            JsonObject helped = functions.get(1).getAsJsonObject();
            helper.assertValueEqual(helped.get("id").getAsString(), NS + ":helper", "second function");
            helper.assertValueEqual(helped.get("calls").getAsInt(), 2, "the helper's calls");
            helper.assertValueEqual(counts(helped),
                    List.of("scoreboard players add #helped msm_measure 1 = 2", "scoreboard players add #helped msm_measure 2 = 2"),
                    "the helper's commands");
            deleteTree(written);
            MsmRuntime.LOGGER.info("[{}] B1293 measure: with {} without {} (this machine's numbers)", MsmRuntime.MOD_ID,
                    json.get("withFunctions"), json.get("withoutFunctions"));
            return true;
        }

        /** The project's tick function runs again after the measure. */
        boolean backAgain() {
            if (++ticksAfter < 5) {
                return false;
            }
            helper.assertTrue(FunctionTags.members(server, TICK).contains(Identifier.parse(NS + ":tick")), "not back in the tag");
            helper.assertTrue(score("#mine") > mineAtEnd, "the project's tick function did not run again");
            return true;
        }

        boolean cleanUp() {
            reload = enable(false);
            return true;
        }

        boolean removed() {
            deleteTree(server.getWorldPath(LevelResource.DATAPACK_DIR).resolve(PACK));
            deleteTree(root);
            run("scoreboard objectives remove " + OBJ);
            return true;
        }

        void refused(DevMeasure.Request request, String message) {
            CompletableFuture<DevMeasure.Result> refused = DevMeasure.start(server, state, request);
            helper.assertTrue(refused.isDone(), "not answered at once: " + request);
            helper.assertValueEqual(refused.join(), new DevMeasure.Result(false, message, null), "refusal of " + request);
        }

        CompletableFuture<Void> enable(boolean on) {
            PackRepository repository = server.getPackRepository();
            repository.reload();
            String id = "file/" + PACK;
            Set<String> selected = new LinkedHashSet<>(repository.getSelectedIds());
            if (on) {
                helper.assertTrue(repository.isAvailable(id), "the test's data pack is not available");
                selected.add(id);
            } else {
                selected.remove(id);
            }
            return server.reloadResources(selected);
        }

        void run(String command) {
            CommandSourceStack source = server.createCommandSourceStack().withSuppressedOutput();
            server.getCommands().performPrefixedCommand(source, command);
        }

        int score(String holder) {
            Objective objective = server.getScoreboard().getObjective(OBJ);
            helper.assertTrue(objective != null, "no objective");
            var info = server.getScoreboard().getPlayerScoreInfo(ScoreHolder.forNameOnly(holder), objective);
            return info == null ? 0 : info.value();
        }
    }

    private static List<String> counts(JsonObject function) {
        List<String> out = new ArrayList<>();
        for (JsonElement command : function.getAsJsonArray("commands")) {
            out.add(command.getAsJsonObject().get("command").getAsString() + " = " + command.getAsJsonObject().get("count").getAsInt());
        }
        return out;
    }

    private static List<String> strings(JsonArray values) {
        List<String> out = new ArrayList<>();
        values.forEach(value -> out.add(value.getAsString()));
        return out;
    }

    private static void function(Path pack, String namespace, String name, List<String> lines) {
        write(pack.resolve("data/" + namespace + "/function/" + name + ".mcfunction"), String.join("\n", lines) + "\n");
    }

    private static String read(Path file) {
        try {
            return Files.isRegularFile(file) ? Files.readString(file, StandardCharsets.UTF_8) : null;
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static void write(Path file, String text) {
        try {
            Files.createDirectories(file.getParent());
            Files.writeString(file, text, StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static void deleteTree(Path root) {
        if (!Files.exists(root)) {
            return;
        }
        try (Stream<Path> walk = Files.walk(root)) {
            for (Path p : walk.sorted(Comparator.reverseOrder()).toList()) {
                Files.deleteIfExists(p);
            }
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
