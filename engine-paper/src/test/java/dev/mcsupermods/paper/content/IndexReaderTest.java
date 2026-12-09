package dev.mcsupermods.paper.content;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import dev.mcsupermods.paper.content.PaperIndex.Argument;
import dev.mcsupermods.paper.content.PaperIndex.Command;
import dev.mcsupermods.paper.content.PaperIndex.EventCommand;
import dev.mcsupermods.paper.content.PaperIndex.Runs;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.function.Consumer;
import org.junit.jupiter.api.Test;

/**
 * The index reader over the fixture shared with the exporter's writer ({@code index-sample.json}, format 2 since
 * B1100: one command that runs its event and one script) and its refusals; format 1 files still read.
 */
public class IndexReaderTest {
    public static String fixture() throws IOException {
        try (InputStream in = IndexReaderTest.class.getResourceAsStream("/index-sample.json")) {
            assertNotNull(in, "index-sample.json is on the test classpath");
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    @Test
    void readsTheSharedFixture() throws IOException {
        IndexReader.Result result = IndexReader.read(fixture());
        assertEquals(List.of(), result.errors());
        assertEquals(List.of(), result.warnings());
        PaperIndex index = result.index().orElseThrow();
        JsonObject runScript = new JsonObject();
        runScript.addProperty("handler", "msm_sample_paper:rules/rules/hello/command_used");
        runScript.addProperty("type", "run_script");
        PaperIndex expected = new PaperIndex(2, "msm_sample_paper", "msm_pack", 273, List.of("msm_sample_paper"), List.of(
                new Command("greet", List.of("msm_greet"), "msm_sample_paper", 0, List.of(
                        new Argument("count", ArgumentKind.INTEGER, Optional.of(1.0), Optional.of(64.0), false),
                        new Argument("who", ArgumentKind.PLAYER, Optional.empty(), Optional.empty(), true)),
                        new Runs.Function("msm_sample_paper:greet")),
                new Command("arena_reset", List.of(), "msm_sample_paper", 2, List.of(
                        new Argument("arena", ArgumentKind.WORD, Optional.empty(), Optional.empty(), false),
                        new Argument("team", ArgumentKind.TEAM, Optional.empty(), Optional.empty(), false),
                        new Argument("note", ArgumentKind.TEXT, Optional.empty(), Optional.empty(), false)),
                        new Runs.Function("msm_sample_paper:arena/reset")),
                new Command("msm_signal_msm_sample_paper", List.of(), "msm_sample_paper", 2, List.of(
                        new Argument("signal", ArgumentKind.WORD, Optional.empty(), Optional.empty(), false)),
                        new Runs.Signal("msm_sample_paper:msm_signal"))),
                List.of("msm/msm_sample_paper/paper/arena.json"),
                List.of(new EventCommand("hello", List.of("hi"), "msm_sample_paper", 0, List.of(
                        new Argument("who", ArgumentKind.PLAYER, Optional.empty(), Optional.empty(), true)),
                        "msm_sample_paper:hello_rules_command_used", List.of(runScript))),
                List.of("msm/msm_sample_paper/script/rules/hello.js"));
        assertEquals(expected, index);
        assertEquals(List.of("hello", "hi"), index.eventCommands().getFirst().literals());
        assertEquals(-1, index.eventCommands().getFirst().lastRequired());
        assertEquals(2, index.functionCommands().size());
        assertEquals(1, index.signalCommands().size());
        assertEquals(List.of("greet", "msm_greet"), index.commands().getFirst().literals());
        assertEquals(0, index.commands().getFirst().lastRequired());
    }

    @Test
    void theFixtureHasSortedKeysAndTwoSpaceIndent() throws IOException {
        String text = fixture();
        assertTrue(text.endsWith("}\n"), "ends with a newline");
        assertTrue(text.contains("\n  \"commands\": ["), "two-space indent");
        assertSorted(JsonParser.parseString(text));
    }

    private static void assertSorted(JsonElement json) {
        if (json instanceof JsonObject object) {
            List<String> keys = new ArrayList<>(object.keySet());
            List<String> sorted = new ArrayList<>(keys);
            sorted.sort(null);
            assertEquals(sorted, keys);
            object.entrySet().forEach(e -> assertSorted(e.getValue()));
        } else if (json instanceof JsonArray array) {
            array.forEach(IndexReaderTest::assertSorted);
        }
    }

    /** The fixture with one change. */
    private static String changed(Consumer<JsonObject> change) throws IOException {
        JsonObject root = JsonParser.parseString(fixture()).getAsJsonObject();
        change.accept(root);
        return root.toString();
    }

    private static JsonObject command(JsonObject root, int i) {
        return root.getAsJsonArray("commands").get(i).getAsJsonObject();
    }

    private static void refusedWhole(String text, String words) {
        IndexReader.Result result = IndexReader.read(text);
        assertTrue(result.index().isEmpty(), "refused: " + result);
        assertEquals(1, result.errors().size(), result.errors().toString());
        assertTrue(result.errors().getFirst().contains(words), result.errors().getFirst());
    }

    /** One command left out with an error containing {@code words}; the other two read. */
    private static void refusedCommand(String text, String words) {
        IndexReader.Result result = IndexReader.read(text);
        assertEquals(2, result.index().orElseThrow().commands().size(), result.toString());
        assertEquals(1, result.errors().size(), result.errors().toString());
        assertTrue(result.errors().getFirst().contains(words), result.errors().getFirst());
        assertTrue(result.errors().getFirst().endsWith("; this command is left out"), result.errors().getFirst());
    }

    @Test
    void refusesTheWholeFileForTopLevelProblems() throws IOException {
        refusedWhole("not json {", "not valid JSON");
        refusedWhole("[]", "the index must be an object");
        refusedWhole(changed(r -> r.remove("format")), "format: missing");
        refusedWhole(changed(r -> r.addProperty("format", 3)), "newer than this runtime reads");
        refusedWhole(changed(r -> r.addProperty("format", 0)), "not a known format");
        refusedWhole(changed(r -> r.addProperty("extra", true)), "unknown key 'extra'");
        refusedWhole(changed(r -> r.remove("pack")), "pack: missing");
        refusedWhole(changed(r -> r.addProperty("mod", "Bad Mod")), "is not a mod id");
        refusedWhole(changed(r -> r.addProperty("pack", "a/b")), "not a plain folder name");
        refusedWhole(changed(r -> r.addProperty("minBuild", 0)), "minBuild");
        refusedWhole(changed(r -> r.addProperty("minBuild", 2.5)), "whole number");
        refusedWhole(changed(r -> r.add("commands", new JsonObject())), "commands: must be a list");
    }

    @Test
    void leavesOutABadCommandAndReadsTheRest() throws IOException {
        refusedCommand(changed(r -> command(r, 0).addProperty("label", "Greet")), "label: 'Greet'");
        refusedCommand(changed(r -> command(r, 0).addProperty("namespace", "other")), "not one of the mod's namespaces");
        refusedCommand(changed(r -> command(r, 0).addProperty("permission", 5)), "outside 0..4");
        refusedCommand(changed(r -> command(r, 0).addProperty("colour", "red")), "unknown key 'colour'");
        refusedCommand(changed(r -> {
            JsonArray aliases = new JsonArray();
            for (String a : List.of("a", "b", "c", "d", "e")) {
                aliases.add(a);
            }
            command(r, 0).add("aliases", aliases);
        }), "5 aliases (at most 4)");
        refusedCommand(changed(r -> command(r, 0).getAsJsonArray("arguments").get(0).getAsJsonObject().addProperty("type", "colour")),
                "arguments[0].type: 'colour' is not an argument type");
        refusedCommand(changed(r -> command(r, 0).getAsJsonArray("arguments").get(1).getAsJsonObject().addProperty("name", "count")),
                "arguments[1].name: 'count' is used by an earlier argument");
        refusedCommand(changed(r -> {
            command(r, 0).getAsJsonArray("arguments").get(0).getAsJsonObject().addProperty("optional", true);
            command(r, 0).getAsJsonArray("arguments").get(1).getAsJsonObject().addProperty("optional", false);
        }), "a required argument after an optional one");
        refusedCommand(changed(r -> command(r, 1).getAsJsonArray("arguments").get(1).getAsJsonObject().addProperty("type", "message")),
                "takes the rest of the line, so it must be the last argument");
        refusedCommand(changed(r -> {
            JsonObject count = command(r, 0).getAsJsonArray("arguments").get(0).getAsJsonObject();
            count.addProperty("min", 10);
            count.addProperty("max", 2);
        }), "min 10.0 is above max 2.0");
        refusedCommand(changed(r -> command(r, 0).getAsJsonObject("runs").addProperty("signal", "msm_sample_paper:x")),
                "exactly one of function, signal and event");
        refusedCommand(changed(r -> command(r, 0).add("runs", new JsonObject())), "exactly one of function, signal and event");
        refusedCommand(changed(r -> command(r, 0).getAsJsonObject("runs").addProperty("function", "greet")), "is not an id");
        refusedCommand(changed(r -> command(r, 2).getAsJsonArray("arguments").get(0).getAsJsonObject().addProperty("type", "text")),
                "a signal command takes exactly one required word argument");
    }

    @Test
    void warnsAndKeepsTheCommandForDroppedAliasesAndIgnoredRanges() throws IOException {
        IndexReader.Result result = IndexReader.read(changed(r -> {
            JsonArray aliases = new JsonArray();
            aliases.add("greet");
            aliases.add("msm_greet");
            aliases.add("msm_greet");
            command(r, 0).add("aliases", aliases);
            command(r, 1).getAsJsonArray("arguments").get(0).getAsJsonObject().addProperty("min", 1);
        }));
        assertEquals(List.of(), result.errors());
        assertEquals(3, result.warnings().size(), result.warnings().toString());
        assertTrue(result.warnings().get(0).startsWith("commands[0].aliases[0]: 'greet' is already a literal"), result.warnings().get(0));
        assertTrue(result.warnings().get(2).startsWith("commands[1].arguments[0]: min and max are only for integer"),
                result.warnings().get(2));
        PaperIndex index = result.index().orElseThrow();
        assertEquals(List.of("msm_greet"), index.commands().getFirst().aliases());
        assertEquals(Optional.empty(), index.commands().get(1).arguments().getFirst().min());
    }

    @Test
    void leavesOutAGamesFileOutsideTheModsNamespaces() throws IOException {
        IndexReader.Result result = IndexReader.read(changed(r -> {
            JsonArray games = r.getAsJsonArray("games");
            games.add("msm/other/paper/x.json");
            games.add("msm/msm_sample_paper/paper/x.txt");
        }));
        assertEquals(List.of("msm/msm_sample_paper/paper/arena.json"), result.index().orElseThrow().games());
        assertEquals(2, result.errors().size(), result.errors().toString());
        assertTrue(result.errors().getFirst().startsWith("games[1]: 'msm/other/paper/x.json' is not msm/<namespace>/paper/<path>.json"));
    }

    /** The fixture as a format 1 file: no {@code scripts}, no command that runs an event. */
    private static String formatOne(Consumer<JsonObject> change) throws IOException {
        return changed(r -> {
            r.addProperty("format", 1);
            r.remove("scripts");
            r.getAsJsonArray("commands").remove(3);
            change.accept(r);
        });
    }

    @Test
    void stillReadsAFormatOneFile() throws IOException {
        IndexReader.Result result = IndexReader.read(formatOne(r -> {}));
        assertEquals(List.of(), result.errors());
        assertEquals(List.of(), result.warnings());
        PaperIndex index = result.index().orElseThrow();
        assertEquals(1, index.format());
        assertEquals(3, index.commands().size());
        assertEquals(List.of(), index.eventCommands());
        assertEquals(List.of(), index.scripts());
        assertEquals(List.of("msm/msm_sample_paper/paper/arena.json"), index.games());
        // The seven-part constructor of format 1 gives the same index.
        assertEquals(index, new PaperIndex(1, index.mod(), index.pack(), index.minBuild(), index.namespaces(), index.commands(),
                index.games()));
    }

    @Test
    void aFormatOneFileHasNoScriptsAndNoEvent() throws IOException {
        JsonArray scripts = new JsonArray();
        scripts.add("msm/msm_sample_paper/script/rules/hello.js");
        refusedWhole(formatOne(r -> r.add("scripts", scripts)), "unknown key 'scripts'");
        IndexReader.Result result = IndexReader.read(formatOne(r -> {
            JsonObject event = new JsonObject();
            event.addProperty("id", "msm_sample_paper:x");
            event.add("actions", new JsonArray());
            JsonObject runs = new JsonObject();
            runs.add("event", event);
            command(r, 0).add("runs", runs);
        }));
        assertEquals(2, result.index().orElseThrow().commands().size());
        assertEquals(List.of(), result.index().orElseThrow().eventCommands());
        assertEquals(1, result.errors().size(), result.errors().toString());
        assertTrue(result.errors().getFirst().contains("runs: unknown key 'event' (known: function, signal)"), result.errors().getFirst());
    }

    @Test
    void aFormatTwoFileMayLeaveScriptsOut() throws IOException {
        IndexReader.Result result = IndexReader.read(changed(r -> r.remove("scripts")));
        assertEquals(List.of(), result.errors());
        assertEquals(2, result.index().orElseThrow().format());
        assertEquals(List.of(), result.index().orElseThrow().scripts());
        assertEquals(1, result.index().orElseThrow().eventCommands().size());
    }

    /** The event command left out with an error containing {@code words}; the three other commands read. */
    private static void refusedEvent(String text, String words) {
        IndexReader.Result result = IndexReader.read(text);
        assertEquals(3, result.index().orElseThrow().commands().size(), result.toString());
        assertEquals(List.of(), result.index().orElseThrow().eventCommands(), result.toString());
        assertEquals(1, result.errors().size(), result.errors().toString());
        assertTrue(result.errors().getFirst().startsWith("commands[3]: "), result.errors().getFirst());
        assertTrue(result.errors().getFirst().contains(words), result.errors().getFirst());
        assertTrue(result.errors().getFirst().endsWith("; this command is left out"), result.errors().getFirst());
    }

    private static JsonObject event(JsonObject root) {
        return command(root, 3).getAsJsonObject("runs").getAsJsonObject("event");
    }

    @Test
    void leavesOutACommandWithABadEvent() throws IOException {
        refusedEvent(changed(r -> event(r).remove("id")), "runs.event.id: missing");
        refusedEvent(changed(r -> event(r).addProperty("id", "hello")), "runs.event.id: 'hello' is not an id");
        refusedEvent(changed(r -> event(r).remove("actions")), "runs.event.actions: missing");
        refusedEvent(changed(r -> event(r).addProperty("actions", "none")), "runs.event.actions: must be a list");
        refusedEvent(changed(r -> event(r).addProperty("extra", 1)), "runs.event: unknown key 'extra' (known: actions, id)");
        refusedEvent(changed(r -> event(r).getAsJsonArray("actions").add("give_item")), "runs.event.actions[1] must be an object");
        refusedEvent(changed(r -> event(r).getAsJsonArray("actions").get(0).getAsJsonObject().remove("type")),
                "runs.event.actions[0].type: missing");
        refusedEvent(changed(r -> command(r, 3).getAsJsonObject("runs").addProperty("function", "msm_sample_paper:greet")),
                "exactly one of function, signal and event");
        refusedEvent(changed(r -> command(r, 3).getAsJsonObject("runs").add("event", new JsonArray())), "runs.event must be an object");
    }

    @Test
    void anEventsActionsAreCopiedUnchangedAndCannotBeChangedThroughTheIndex() throws IOException {
        IndexReader.Result result = IndexReader.read(changed(r -> {
            JsonObject give = new JsonObject();
            give.addProperty("type", "give_item");
            give.addProperty("item", "minecraft:apple");
            give.addProperty("count", 3);
            event(r).getAsJsonArray("actions").add(give);
        }));
        assertEquals(List.of(), result.errors());
        EventCommand hello = result.index().orElseThrow().eventCommands().getFirst();
        assertEquals("msm_sample_paper:hello_rules_command_used", hello.event());
        assertEquals(2, hello.actions().size());
        assertEquals("{\"type\":\"give_item\",\"item\":\"minecraft:apple\",\"count\":3}", hello.actions().get(1).toString());
        hello.actions().get(1).addProperty("count", 64);
        assertEquals(3, hello.actions().get(1).get("count").getAsInt());
    }

    @Test
    void leavesOutAScriptOutsideTheModsNamespacesOrListedTwice() throws IOException {
        IndexReader.Result result = IndexReader.read(changed(r -> {
            JsonArray scripts = r.getAsJsonArray("scripts");
            scripts.add("msm/other/script/rules/x.js");
            scripts.add("msm/msm_sample_paper/script/rules/x.ts");
            scripts.add("msm/msm_sample_paper/paper/x.js");
            scripts.add("msm/msm_sample_paper/script/rules/hello.js");
            scripts.add("msm/msm_sample_paper/script/rules/arena/gates.js");
            scripts.add(7);
        }));
        assertEquals(List.of("msm/msm_sample_paper/script/rules/hello.js", "msm/msm_sample_paper/script/rules/arena/gates.js"),
                result.index().orElseThrow().scripts());
        assertEquals(5, result.errors().size(), result.errors().toString());
        assertTrue(result.errors().getFirst()
                .startsWith("scripts[1]: 'msm/other/script/rules/x.js' is not msm/<namespace>/script/<path>.js"), result.errors().getFirst());
        assertTrue(result.errors().get(3).startsWith("scripts[4]: 'msm/msm_sample_paper/script/rules/hello.js' is listed twice"),
                result.errors().get(3));
        assertTrue(result.errors().get(4).startsWith("scripts[6]: must be a non-empty text"), result.errors().get(4));
        refusedWhole(changed(r -> r.addProperty("scripts", "none")), "scripts: must be a list");
    }

    @Test
    void idsNeedANamespaceAndAPath() {
        assertTrue(IndexReader.isId("msm_sample_paper:arena/reset"));
        assertTrue(!IndexReader.isId("greet"));
        assertTrue(!IndexReader.isId("ns:"));
        assertTrue(!IndexReader.isId(":path"));
        assertTrue(!IndexReader.isId("NS:path"));
    }
}
