package dev.mcsupermods.runtime.dev;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.junit.jupiter.api.Test;

/**
 * {@link DevRegistered}'s file (ADR 0151 D10, B1251) from made-up namespaces: the cross-language goldens in
 * {@code fixtures/registered-json/} (the app's reader, B1240's {@code registered.ts}, parses the same files in
 * {@code app/test/whats-in-mod/registered-part.test.tsx}), what is left out, the bounds kept and the cut at the size limit.
 * {@code UPDATE_GOLDENS=1 ./gradlew test --tests '*DevRegisteredTest'} rewrites the goldens (with {@code --no-daemon} or a
 * fresh daemon so the variable reaches the test).
 */
class DevRegisteredTest {
    /** A made-up version: no Minecraft version is written outside the targets. */
    static final String VERSION = "msm-test-version";
    /** The cut golden's limit, small enough to cut the made-up mod's second list. */
    static final int CUT_BYTES = 900;

    static Path folder() {
        String property = System.getProperty("msm.registered.json");
        return property != null ? Path.of(property) : Path.of("..", "fixtures", "registered-json");
    }

    /** MSM's own made-up mods: one with something of every kind, one empty, and things the reader would refuse. */
    static Map<String, DevRegistered.Namespace> madeUp() {
        Map<String, DevRegistered.Namespace> out = new TreeMap<>();
        out.put("msm_made_up", new DevRegistered.Namespace(
                List.of(new DevRegistered.Block("msm_made_up:glow_stone_brick", 1.5f, 6.0f, 12),
                        new DevRegistered.Block("msm_made_up:bedrockish", -1.0f, 3600000.0f, 0),
                        new DevRegistered.Block("msm_made_up:odd_numbers", Float.NaN, Float.POSITIVE_INFINITY, 40)),
                List.of(new DevRegistered.Item("msm_made_up:ruby", 64, 0, false),
                        new DevRegistered.Item("msm_made_up:ruby_pie", 16, 0, true),
                        new DevRegistered.Item("msm_made_up:ruby_pick", 1, 250, false)),
                List.of(new DevRegistered.Entity("msm_made_up:ruby_golem", "creature", 1.4f, 2.7f),
                        new DevRegistered.Entity("msm_made_up:spark", "misc", 0.25f, 0.25f),
                        new DevRegistered.Entity("msm_made_up:bad_category", "Not A Category", 1f, 1f)),
                List.of("msm_made_up:ruby_golem.hurt", "msm_made_up:block.chime", "msm_made_up:" + "x".repeat(300))));
        out.put("msm_made_up_tools", new DevRegistered.Namespace(List.of(),
                List.of(new DevRegistered.Item("msm_made_up_tools:hammer", 1, 1561, false)), List.of(), List.of()));
        out.put("msm_made_up_empty", new DevRegistered.Namespace(List.of(), List.of(), List.of(), List.of()));
        out.put("minecraft", new DevRegistered.Namespace(List.of(new DevRegistered.Block("minecraft:stone", 1.5f, 6f, 0)), List.of(),
                List.of(), List.of("minecraft:block.stone.break")));
        return out;
    }

    @Test
    void theFileMatchesTheGolden() throws IOException {
        DevRegistered.Rendered rendered = DevRegistered.render(VERSION, madeUp(), DevRegistered.MAX_BYTES);
        assertFalse(rendered.cut(), "cut");
        assertEquals(2, rendered.namespaces(), "namespaces");
        assertEquals(11, rendered.things(), "things");
        golden("golden.json", rendered.text());
    }

    @Test
    void aCutFileMatchesItsGoldenAndSaysSo() throws IOException {
        DevRegistered.Rendered rendered = DevRegistered.render(VERSION, madeUp(), CUT_BYTES);
        assertTrue(rendered.cut(), "cut");
        assertTrue(bytes(rendered.text()) <= CUT_BYTES, "bytes " + bytes(rendered.text()));
        JsonObject json = JsonParser.parseString(rendered.text()).getAsJsonObject();
        assertTrue(json.get("cut").getAsBoolean(), "the marker");
        everyNamespaceHasItsFourLists(json);
        golden("cut.json", rendered.text());
    }

    @Test
    void minecraftEmptyNamespacesAndRefusedThingsAreLeftOut() {
        JsonObject json = parse(DevRegistered.render(VERSION, madeUp(), DevRegistered.MAX_BYTES).text());
        assertEquals(1, json.get("formatVersion").getAsInt());
        assertEquals(VERSION, json.get("mcVersion").getAsString());
        assertFalse(json.has("cut"), "a whole file has no marker");
        JsonObject namespaces = json.getAsJsonObject("namespaces");
        assertEquals(List.of("msm_made_up", "msm_made_up_tools"), List.copyOf(namespaces.keySet()));
        JsonObject mod = namespaces.getAsJsonObject("msm_made_up");
        assertEquals(List.of("msm_made_up:ruby_golem", "msm_made_up:spark"), ids(mod.getAsJsonArray("entities")), "bad category left out");
        assertEquals(List.of("msm_made_up:block.chime", "msm_made_up:ruby_golem.hurt"), strings(mod.getAsJsonArray("sounds")),
                "too long an id left out, sorted");
        assertEquals(List.of("msm_made_up:bedrockish", "msm_made_up:glow_stone_brick", "msm_made_up:odd_numbers"),
                ids(mod.getAsJsonArray("blocks")), "sorted by id");
        everyNamespaceHasItsFourLists(json);
    }

    @Test
    void numbersStayWithinTheReadersBounds() {
        JsonObject mod = parse(DevRegistered.render(VERSION, madeUp(), DevRegistered.MAX_BYTES).text()).getAsJsonObject("namespaces")
                .getAsJsonObject("msm_made_up");
        JsonObject odd = find(mod.getAsJsonArray("blocks"), "msm_made_up:odd_numbers");
        assertEquals(0.0, odd.get("hardness").getAsDouble(), "NaN written as 0");
        assertEquals(1e9, odd.get("resistance").getAsDouble(), "infinity kept at the bound");
        assertEquals(15, odd.get("light").getAsInt(), "light kept at 15");
        JsonObject bedrockish = find(mod.getAsJsonArray("blocks"), "msm_made_up:bedrockish");
        assertEquals(-1.0, bedrockish.get("hardness").getAsDouble(), "unbreakable");
        assertEquals(3600000.0, bedrockish.get("resistance").getAsDouble(), "resistance");
        JsonObject pie = find(mod.getAsJsonArray("items"), "msm_made_up:ruby_pie");
        assertTrue(pie.get("food").getAsBoolean(), "food");
        assertEquals(16, pie.get("maxStack").getAsInt(), "stack");
        assertEquals(250, find(mod.getAsJsonArray("items"), "msm_made_up:ruby_pick").get("maxDamage").getAsInt(), "durability");
        JsonObject golem = find(mod.getAsJsonArray("entities"), "msm_made_up:ruby_golem");
        assertEquals("creature", golem.get("category").getAsString());
        assertEquals(1.4f, golem.get("width").getAsFloat());
        assertEquals(2.7f, golem.get("height").getAsFloat());
    }

    @Test
    void nothingRegisteredIsAnEmptyFile() {
        JsonObject json = parse(DevRegistered.render(VERSION, Map.of(), DevRegistered.MAX_BYTES).text());
        assertEquals(0, json.getAsJsonObject("namespaces").size());
        assertFalse(json.has("cut"));
    }

    /** A game with more than fits: the file stays within 8 MB, valid, every list closed, and says it was cut. */
    @Test
    void aHugeGameIsCutAtEightMegabytes() {
        Map<String, DevRegistered.Namespace> huge = new TreeMap<>();
        for (int n = 0; n < 40; n++) {
            String ns = "msm_huge_" + n;
            List<DevRegistered.Block> blocks = new ArrayList<>();
            List<String> sounds = new ArrayList<>();
            for (int i = 0; i < 4000; i++) {
                blocks.add(new DevRegistered.Block(ns + ":block_number_" + i, 2.5f, 6f, i % 16));
                sounds.add(ns + ":sound.number_" + i);
            }
            huge.put(ns, new DevRegistered.Namespace(blocks, List.of(), List.of(), sounds));
        }
        long start = System.nanoTime();
        DevRegistered.Rendered rendered = DevRegistered.render(VERSION, huge, DevRegistered.MAX_BYTES);
        long millis = (System.nanoTime() - start) / 1_000_000;
        assertTrue(rendered.cut(), "cut");
        int size = bytes(rendered.text());
        assertTrue(size <= DevRegistered.MAX_BYTES, "bytes " + size);
        assertTrue(size > DevRegistered.MAX_BYTES - 4096, "filled up to the limit: " + size);
        JsonObject json = parse(rendered.text());
        assertTrue(json.get("cut").getAsBoolean());
        everyNamespaceHasItsFourLists(json);
        assertTrue(millis < 5000, "rendered in " + millis + " ms");
    }

    private static void everyNamespaceHasItsFourLists(JsonObject json) {
        for (Map.Entry<String, JsonElement> entry : json.getAsJsonObject("namespaces").entrySet()) {
            JsonObject namespace = entry.getValue().getAsJsonObject();
            for (String key : List.of("blocks", "entities", "items", "sounds")) {
                assertTrue(namespace.get(key) != null && namespace.get(key).isJsonArray(), entry.getKey() + " has " + key);
            }
        }
    }

    private static void golden(String name, String text) throws IOException {
        Path file = folder().resolve(name);
        if ("1".equals(System.getenv("UPDATE_GOLDENS"))) {
            Files.createDirectories(file.getParent());
            Files.writeString(file, text, StandardCharsets.UTF_8);
            return;
        }
        assertEquals(Files.readString(file, StandardCharsets.UTF_8).replace("\r\n", "\n"), text, name);
    }

    private static JsonObject parse(String text) {
        return JsonParser.parseString(text).getAsJsonObject();
    }

    private static JsonObject find(JsonArray things, String id) {
        for (JsonElement thing : things) {
            if (thing.getAsJsonObject().get("id").getAsString().equals(id)) {
                return thing.getAsJsonObject();
            }
        }
        throw new AssertionError("no " + id);
    }

    private static List<String> ids(JsonArray things) {
        List<String> out = new ArrayList<>();
        things.forEach(thing -> out.add(thing.getAsJsonObject().get("id").getAsString()));
        return out;
    }

    private static List<String> strings(JsonArray values) {
        List<String> out = new ArrayList<>();
        values.forEach(value -> out.add(value.getAsString()));
        return out;
    }

    private static int bytes(String text) {
        return text.getBytes(StandardCharsets.UTF_8).length;
    }
}
