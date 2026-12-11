package dev.mcsupermods.runtime.dev;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;

/**
 * {@link DevMeasure}'s pure parts (ADR 0154 D7, B1293): the readings, the refusals, the pause pack, a {@code /debug
 * function} trace read back in either layout, and the file, whose example in {@code docs/reference/dev-measure-format.md}
 * (the app's reader, B1294, is written from it) is rendered here from a made-up report and must stay equal.
 */
class DevMeasureTest {
    private static final List<String> NS = List.of("ruby", "ruby_extra");

    @Test
    void readingsInMilliseconds() {
        long[] nanos = new long[100];
        for (int i = 0; i < 100; i++) {
            nanos[i] = (i + 1) * 100_000L; // 0.1 ms to 10 ms
        }
        DevMeasure.Ticks t = DevMeasure.Ticks.of(nanos);
        assertEquals(100, t.ticks());
        assertEquals(5.05, t.meanMs());
        assertEquals(9.5, t.p95Ms());
        assertEquals(10.0, t.slowestMs());
        assertEquals(new DevMeasure.Ticks(0, 0, 0, 0), DevMeasure.Ticks.of(new long[0]));
        assertEquals(new DevMeasure.Ticks(1, 1.235, 1.235, 1.235), DevMeasure.Ticks.of(new long[] {1_234_567L}));
    }

    @Test
    void eachRefusal() {
        assertNull(DevMeasure.refusal(true, false, false, false, false, 10, NS, null));
        assertNull(DevMeasure.refusal(true, true, true, false, false, 5, NS, "ruby:tick"));
        assertNull(DevMeasure.refusal(true, false, false, false, false, 30, NS, "ruby_extra:deep/one"));
        assertEquals(DevMeasure.REFUSED_SERVER, DevMeasure.refusal(true, true, false, false, false, 10, NS, null));
        assertEquals(DevMeasure.REFUSED_SERVER, DevMeasure.refusal(false, true, false, false, false, 10, NS, null));
        assertEquals(DevMeasure.REFUSED_NOT_PLAY, DevMeasure.refusal(false, false, false, false, false, 10, NS, null));
        assertEquals(DevMeasure.REFUSED_RUNNING, DevMeasure.refusal(true, false, false, true, false, 10, NS, null));
        assertEquals(DevMeasure.REFUSED_FROZEN, DevMeasure.refusal(true, false, false, false, true, 10, NS, null));
        assertEquals(DevMeasure.REFUSED_SECONDS, DevMeasure.refusal(true, false, false, false, false, 4, NS, null));
        assertEquals(DevMeasure.REFUSED_SECONDS, DevMeasure.refusal(true, false, false, false, false, 31, NS, null));
        assertEquals("MCSuperMods only traces your project's own functions, and minecraft:tick is not one.",
                DevMeasure.refusal(true, false, false, false, false, 10, NS, "minecraft:tick"));
        assertEquals("MCSuperMods only traces your project's own functions, and rubyx:tick is not one.",
                DevMeasure.refusal(true, false, false, false, false, 10, NS, "rubyx:tick"));
    }

    @Test
    void projectFunctions() {
        assertTrue(DevMeasure.isProjectFunction("ruby:tick", NS));
        assertTrue(DevMeasure.isProjectFunction("ruby_extra:a/b", NS));
        assertFalse(DevMeasure.isProjectFunction("tick", NS));
        assertFalse(DevMeasure.isProjectFunction("ruby:", NS));
        assertFalse(DevMeasure.isProjectFunction("Ruby:tick", NS));
        assertFalse(DevMeasure.isProjectFunction(null, NS));
        assertFalse(DevMeasure.isProjectFunction("other:tick", NS));
    }

    @Test
    void thePausePackKeepsTheOthers() {
        Map<String, String> files = DevMeasure.pausePackFiles(List.of("other:tick", "mod:every_tick"));
        assertEquals(List.of("data/minecraft/tags/function/load.json", "data/minecraft/tags/function/tick.json", "pack.mcmeta"),
                new ArrayList<>(files.keySet()));
        assertEquals("{\"replace\":true,\"values\":[{\"id\":\"other:tick\",\"required\":false},{\"id\":\"mod:every_tick\",\"required\":false}]}\n",
                files.get("data/minecraft/tags/function/tick.json"));
        assertEquals("{\"replace\":true,\"values\":[]}\n", files.get("data/minecraft/tags/function/load.json"));
        assertEquals("{\"replace\":true,\"values\":[]}\n", DevMeasure.pausePackFiles(List.of()).get("data/minecraft/tags/function/tick.json"));
        JsonObject pack = JsonParser.parseString(files.get("pack.mcmeta")).getAsJsonObject().getAsJsonObject("pack");
        assertTrue(pack.has("min_format") && pack.has("max_format") && pack.has("pack_format"));
    }

    /**
     * A trace as Minecraft writes it (the layout {@code MsmDevMeasureGameTest} logs on both targets, with MSM's own
     * made-up functions): the traced id, then each call and its commands one step deeper, a result after a command that
     * returned one. {@code [M]} and {@code [E]} lines are made up here to prove they are left out.
     */
    private static final String DEEPER = String.join("\n",
            "ruby:heavy",
            "    [F] ruby:heavy size=4",
            "        [C] scoreboard players add #c ruby 1 -> 1",
            "        [C] function ruby:helper",
            "        [F] ruby:helper size=2",
            "            [C] say hi",
            "            [M] [Server] hi",
            "            [C] scoreboard players add #c ruby 1 -> 2",
            "        [C] function ruby:helper",
            "        [F] ruby:helper size=2",
            "            [C] say hi",
            "            [E] made up",
            "            [C] scoreboard players add #c ruby 1 -> -3",
            "        [C] scoreboard players add #c ruby 1 -> 4",
            "");

    @Test
    void aTraceWithDeeperCommands() {
        DevMeasure.Trace trace = DevMeasure.parseTrace("ruby:heavy", "debug/debug-trace-x.txt", DEEPER);
        assertEquals(new DevMeasure.Trace("ruby:heavy", "debug/debug-trace-x.txt", 8, List.of(
                new DevMeasure.TraceFunction("ruby:heavy", 1, List.of(new DevMeasure.TraceCommand("scoreboard players add #c ruby 1", 2),
                        new DevMeasure.TraceCommand("function ruby:helper", 2))),
                new DevMeasure.TraceFunction("ruby:helper", 2, List.of(new DevMeasure.TraceCommand("say hi", 2),
                        new DevMeasure.TraceCommand("scoreboard players add #c ruby 1", 2)))), false), trace);
    }

    @Test
    void aTraceWithLevelCommands() {
        // The same run, each function's commands level with its [F] line.
        String level = DEEPER.lines().map(line -> {
            String t = line.strip();
            int depth = (line.length() - line.stripLeading().length()) / 4;
            int f = t.startsWith("[F]") ? depth : depth - 1;
            return " ".repeat(Math.max(0, f)) + t;
        }).reduce((a, b) -> a + "\n" + b).orElseThrow();
        assertEquals(DevMeasure.parseTrace("ruby:heavy", "f", DEEPER), DevMeasure.parseTrace("ruby:heavy", "f", level));
    }

    @Test
    void aTraceWithoutFunctionLinesCountsForTheTracedOne() {
        DevMeasure.Trace trace = DevMeasure.parseTrace("ruby:a", "f", "[C] say 1\r\n[C] say 1\r\n[R = 1] say 1\r\n");
        assertEquals(List.of(new DevMeasure.TraceFunction("ruby:a", 0, List.of(new DevMeasure.TraceCommand("say 1", 2)))), trace.functions());
        assertEquals(2, trace.commands());
        assertEquals(0, DevMeasure.parseTrace("ruby:a", "f", "").commands());
    }

    @Test
    void aHugeTraceIsCut() {
        StringBuilder text = new StringBuilder("[F] ruby:big size=1\n");
        for (int i = 0; i < 20_000; i++) {
            text.append("  [C] say ").append("x".repeat(40)).append(i).append('\n');
        }
        DevMeasure.Trace trace = DevMeasure.parseTrace("ruby:big", "f", text.toString());
        assertTrue(trace.cut());
        assertEquals(20_000, trace.commands());
        assertTrue(trace.functions().get(0).commands().size() < 20_000);
        DevMeasure.Report report = report(trace);
        assertTrue(DevMeasure.render(report).getBytes(StandardCharsets.UTF_8).length <= DevMeasure.MAX_BYTES);
    }

    @Test
    void aLongCommandIsShortened() {
        DevMeasure.Trace trace = DevMeasure.parseTrace("ruby:a", "f", "[F] ruby:a size=1\n [C] say " + "y".repeat(5000) + "\n");
        assertEquals(1000, trace.functions().get(0).commands().get(0).command().length());
    }

    /** The made-up report of the format document's example. */
    static DevMeasure.Report example() {
        DevMeasure.Trace trace = DevMeasure.parseTrace("ruby:heavy", "debug/debug-trace-2026-12-11_10.15.42.txt", DEEPER);
        return new DevMeasure.Report(12, "msm-test-version", 10, 20.0, 50.0, new DevMeasure.Ticks(200, 2.481, 3.902, 7.115),
                new DevMeasure.Ticks(200, 0.674, 1.02, 2.5), List.of("ruby:tick", "ruby:timers/second"), trace,
                List.of(new DevMeasure.Note("per-function", "Minecraft's /perf, which names each function's share of a tick, is not on a "
                        + "single-player world's server, so this measure gives the whole tick's time only."),
                        new DevMeasure.Note("reloads", "Pausing and bringing back your tick functions reloaded the data packs twice, "
                                + "about a second each time; your load functions ran once more, as after Reload."),
                        new DevMeasure.Note("trace-ran-function",
                                "Tracing ran ruby:heavy once more, as the server, so whatever it does happened again.")));
    }

    private static DevMeasure.Report report(DevMeasure.Trace trace) {
        DevMeasure.Report e = example();
        return new DevMeasure.Report(e.seq(), e.mcVersion(), e.seconds(), e.tickRate(), e.targetMs(), e.with(), e.without(),
                e.tickFunctions(), trace, e.notes());
    }

    @Test
    void theFormatDocumentsExampleIsTheRendering() throws IOException {
        // A Windows checkout may turn the doc's line ends into CRLF; the example is compared in LF.
        String doc = Files.readString(Path.of("..", "docs", "reference", "dev-measure-format.md"), StandardCharsets.UTF_8)
                .replace("\r\n", "\n");
        Matcher m = Pattern.compile("<!-- example: DevMeasureTest -->\\s*```json\\n(.*?)```", Pattern.DOTALL).matcher(doc);
        assertTrue(m.find(), "the example block in dev-measure-format.md");
        String rendered = DevMeasure.render(example());
        if ("1".equals(System.getenv("UPDATE_GOLDENS"))) {
            Files.writeString(Path.of("..", "docs", "reference", "dev-measure-format.md"),
                    doc.substring(0, m.start(1)) + rendered + doc.substring(m.end(1)), StandardCharsets.UTF_8);
            return;
        }
        assertEquals(m.group(1), rendered);
    }

    @Test
    void theFileHasSortedKeysAndLeavesOutWhatIsMissing() {
        DevMeasure.Report e = example();
        String text = DevMeasure.render(new DevMeasure.Report(3, "v", 5, 20.0, 50.0, e.with(), null, List.of(), null, List.of()));
        JsonObject json = JsonParser.parseString(text).getAsJsonObject();
        assertEquals(List.of("formatVersion", "mcVersion", "notes", "seconds", "seq", "targetMs", "tickFunctions", "tickRate",
                "withFunctions"), new ArrayList<>(json.keySet()));
        assertEquals(1, json.get("formatVersion").getAsInt());
        assertEquals(List.of("meanMs", "p95Ms", "slowestMs", "ticks"), new ArrayList<>(json.getAsJsonObject("withFunctions").keySet()));
        assertTrue(text.endsWith("}\n"));
        assertFalse(text.contains("\r"));
    }

    @Test
    void writesAtomically(@org.junit.jupiter.api.io.TempDir Path dir) throws IOException {
        Path file = DevMeasure.write(dir.resolve("msm-dev"), "{}\n");
        assertEquals(dir.resolve("msm-dev").resolve(DevMeasure.FILE), file);
        assertEquals("{}\n", Files.readString(file));
        assertFalse(Files.exists(dir.resolve("msm-dev").resolve(DevMeasure.FILE + ".tmp")));
    }

    @Test
    void theClientWaitsForBothReadingsAndTheRest() {
        assertEquals((10 + 120) * 20, DevMeasure.clientTimeoutTicks(5));
        assertEquals((60 + 120) * 20, DevMeasure.clientTimeoutTicks(30));
        assertEquals((60 + 120) * 20, DevMeasure.clientTimeoutTicks(99));
    }
}
