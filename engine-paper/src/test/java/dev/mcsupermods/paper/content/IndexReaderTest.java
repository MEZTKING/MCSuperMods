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
import dev.mcsupermods.paper.content.PaperIndex.Runs;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.function.Consumer;
import org.junit.jupiter.api.Test;

/** The index reader over the fixture shared with B786's writer ({@code index-sample.json}) and its refusals. */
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
        PaperIndex expected = new PaperIndex(1, "msm_sample_paper", "msm_pack", 273, List.of("msm_sample_paper"), List.of(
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
                List.of("msm/msm_sample_paper/paper/arena.json"));
        assertEquals(expected, index);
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
        refusedWhole(changed(r -> r.addProperty("format", 2)), "newer than this runtime reads");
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
                "exactly one of function and signal");
        refusedCommand(changed(r -> command(r, 0).add("runs", new JsonObject())), "exactly one of function and signal");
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

    @Test
    void idsNeedANamespaceAndAPath() {
        assertTrue(IndexReader.isId("msm_sample_paper:arena/reset"));
        assertTrue(!IndexReader.isId("greet"));
        assertTrue(!IndexReader.isId("ns:"));
        assertTrue(!IndexReader.isId(":path"));
        assertTrue(!IndexReader.isId("NS:path"));
    }
}
