package dev.mcsupermods.runtime.gametest;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import dev.mcsupermods.runtime.MsmRuntime;
import dev.mcsupermods.runtime.dev.DevFiles;
import dev.mcsupermods.runtime.dev.DevMode;
import dev.mcsupermods.runtime.dev.DevRegistered;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import java.util.stream.Stream;
import net.fabricmc.fabric.api.gametest.v1.GameTest;
import net.minecraft.SharedConstants;
import net.minecraft.core.component.DataComponents;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.resources.Identifier;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.item.Item;
import net.minecraft.world.level.block.Block;

/**
 * What each mod registered, from dev mode (ADR 0151 D10, B1251; {@link DevRegistered}), on the GameTest server with MSM's
 * own made-up mods: the GameTest mod ships {@code msm/msm_spike/} and {@code msm/msm_test/} like a content jar, and the
 * runtime registers their blocks, items, entities and sounds as it would any mod's. The test writes the file in its own
 * folder under {@code msm-dev-registered-gametest/} (dev mode decided for it through the GameTest route of
 * {@link DevMode#decide}, so {@code MsmDevModeGameTest}'s dev folder is never touched), reads it back and checks it
 * against the registries and the made-up mods' definitions. The folder stays in the build's run folder (never committed).
 */
public class MsmDevRegisteredGameTest {
    private static final Path ROOT = Path.of("msm-dev-registered-gametest").toAbsolutePath().normalize();

    private static DevMode.State devState(Path root) {
        write(root.resolve(DevFiles.DEV_INFO_FILE), "{\n  \"appVersion\": \"gametest\",\n  \"format\": 1,\n  \"namespaces\": [\"msm_test\"],\n"
                + "  \"target\": \"gametest\",\n  \"world\": \"msm-test-msm_test\"\n}\n");
        DevMode.Decision decision = DevMode.decide(false, true, true, Path.of("game"), root.toString(), MsmDevRegisteredGameTest::read);
        return decision.state().orElseThrow(() -> new IllegalStateException("dev mode off for " + root + ": " + decision.problem()));
    }

    /**
     * Dev mode off writes nothing; on, the file holds format 1, the running version and, for the made-up mods, every
     * block, item, entity type and sound event the registries hold, with the values the game gives; {@code minecraft} is
     * left out; an unchanged file is not written again.
     */
    @GameTest
    public void writesWhatEachModRegisteredInDevModeOnly(GameTestHelper helper) {
        Path root = ROOT.resolve("registered-check");
        deleteTree(root);
        try {
            helper.assertValueEqual(DevRegistered.writeFor(null), Optional.empty(), "dev mode off");
            helper.assertFalse(Files.exists(root), "folder made with dev mode off");
            DevMode.State state = devState(root);
            Path file = root.resolve(DevRegistered.FILE);
            DevRegistered.Result first = DevRegistered.writeFor(state).orElseThrow();
            helper.assertValueEqual(first.file(), file, "file");
            helper.assertTrue(first.written(), "not written");
            helper.assertFalse(first.cut(), "cut");

            String text = read(file);
            String version = SharedConstants.getCurrentVersion().id();
            helper.assertValueEqual(text, DevRegistered.render(version, DevRegistered.collect(), DevRegistered.MAX_BYTES).text(), "text");
            helper.assertTrue(text.getBytes(StandardCharsets.UTF_8).length <= DevRegistered.MAX_BYTES, "within 8 MB");
            JsonObject json = JsonParser.parseString(text).getAsJsonObject();
            helper.assertValueEqual(json.get("formatVersion").getAsInt(), DevRegistered.FORMAT, "format");
            helper.assertValueEqual(json.get("mcVersion").getAsString(), version, "version");
            helper.assertFalse(json.has("cut"), "cut marker");
            JsonObject namespaces = json.getAsJsonObject("namespaces");
            helper.assertFalse(namespaces.has("minecraft"), "minecraft written");
            helper.assertValueEqual(namespaces.keySet().size(), first.namespaces(), "namespaces");
            for (String ns : List.of("msm_spike", "msm_test", MsmRuntime.MOD_ID)) {
                helper.assertTrue(namespaces.has(ns), "no " + ns);
            }

            // The made-up mods' definitions, as the file reads them.
            JsonObject spike = namespaces.getAsJsonObject("msm_spike");
            JsonObject ore = find(spike.getAsJsonArray("blocks"), "msm_spike:glow_ore");
            helper.assertValueEqual(ore.get("hardness").getAsFloat(), 3.0f, "glow ore hardness");
            helper.assertValueEqual(ore.get("resistance").getAsFloat(), 3.0f, "glow ore resistance");
            helper.assertValueEqual(ore.get("light").getAsInt(), 4, "glow ore light");
            JsonObject shard = find(spike.getAsJsonArray("items"), "msm_spike:shard");
            helper.assertValueEqual(shard.get("maxStack").getAsInt(), 16, "shard stack");
            helper.assertValueEqual(shard.get("maxDamage").getAsInt(), 0, "shard durability");
            helper.assertFalse(shard.get("food").getAsBoolean(), "shard food");
            JsonObject test = namespaces.getAsJsonObject("msm_test");
            JsonObject snack = find(test.getAsJsonArray("items"), "msm_test:snack");
            helper.assertTrue(snack.get("food").getAsBoolean(), "snack food");
            helper.assertValueEqual(snack.get("maxStack").getAsInt(), 32, "snack stack");
            helper.assertValueEqual(find(test.getAsJsonArray("items"), "msm_test:flint_pickaxe").get("maxDamage").getAsInt(), 100,
                    "pickaxe durability");
            helper.assertTrue(strings(test.getAsJsonArray("sounds")).contains("msm_test:chime"), "chime sound");
            JsonObject thrown = find(namespaces.getAsJsonObject(MsmRuntime.MOD_ID).getAsJsonArray("entities"), "msm_runtime:thrown_item");
            helper.assertValueEqual(thrown.get("category").getAsString(), "misc", "thrown item category");

            // Every made-up mod's thing against the registries, in the registries' own words.
            int things = 0;
            for (String ns : List.of("msm_spike", "msm_test")) {
                JsonObject namespace = namespaces.getAsJsonObject(ns);
                Map<String, JsonObject> blocks = byId(namespace.getAsJsonArray("blocks"));
                Map<String, JsonObject> items = byId(namespace.getAsJsonArray("items"));
                Map<String, JsonObject> entities = byId(namespace.getAsJsonArray("entities"));
                List<String> sounds = strings(namespace.getAsJsonArray("sounds"));
                helper.assertValueEqual(List.copyOf(blocks.keySet()), idsIn(BuiltInRegistries.BLOCK.keySet(), ns), "blocks of " + ns);
                helper.assertValueEqual(List.copyOf(items.keySet()), idsIn(BuiltInRegistries.ITEM.keySet(), ns), "items of " + ns);
                helper.assertValueEqual(List.copyOf(entities.keySet()), idsIn(BuiltInRegistries.ENTITY_TYPE.keySet(), ns), "entities of " + ns);
                helper.assertValueEqual(sounds, idsIn(BuiltInRegistries.SOUND_EVENT.keySet(), ns), "sounds of " + ns);
                for (var entry : blocks.entrySet()) {
                    Block block = BuiltInRegistries.BLOCK.getValue(Identifier.parse(entry.getKey()));
                    helper.assertValueEqual(entry.getValue().get("hardness").getAsFloat(), block.defaultDestroyTime(), "hardness of " + entry.getKey());
                    helper.assertValueEqual(entry.getValue().get("resistance").getAsFloat(), block.getExplosionResistance(),
                            "resistance of " + entry.getKey());
                    helper.assertValueEqual(entry.getValue().get("light").getAsInt(), block.defaultBlockState().getLightEmission(),
                            "light of " + entry.getKey());
                }
                for (var entry : items.entrySet()) {
                    Item item = BuiltInRegistries.ITEM.getValue(Identifier.parse(entry.getKey()));
                    helper.assertValueEqual(entry.getValue().get("maxStack").getAsInt(), item.getDefaultMaxStackSize(), "stack of " + entry.getKey());
                    helper.assertValueEqual(entry.getValue().get("maxDamage").getAsInt(),
                            item.components().getOrDefault(DataComponents.MAX_DAMAGE, 0), "durability of " + entry.getKey());
                    helper.assertValueEqual(entry.getValue().get("food").getAsBoolean(), item.components().has(DataComponents.FOOD),
                            "food of " + entry.getKey());
                }
                for (var entry : entities.entrySet()) {
                    EntityType<?> type = BuiltInRegistries.ENTITY_TYPE.getValue(Identifier.parse(entry.getKey()));
                    helper.assertValueEqual(entry.getValue().get("category").getAsString(), type.getCategory().getName(),
                            "category of " + entry.getKey());
                    helper.assertValueEqual(entry.getValue().get("width").getAsFloat(), type.getDimensions().width(), "width of " + entry.getKey());
                    helper.assertValueEqual(entry.getValue().get("height").getAsFloat(), type.getDimensions().height(),
                            "height of " + entry.getKey());
                }
                helper.assertTrue(!blocks.isEmpty() && !items.isEmpty(), ns + " registered no blocks or items");
                things += blocks.size() + items.size() + entities.size() + sounds.size();
            }
            helper.assertTrue(things > 100, "made-up things: " + things);
            MsmRuntime.LOGGER.info("[{}] B1251 registered.json: {} namespace(s), {} thing(s), {} byte(s); the made-up mods {} thing(s)",
                    MsmRuntime.MOD_ID, first.namespaces(), first.things(), text.getBytes(StandardCharsets.UTF_8).length, things);

            long time = Files.getLastModifiedTime(file).toMillis();
            DevRegistered.Result second = DevRegistered.writeFor(state).orElseThrow();
            helper.assertFalse(second.written(), "written again unchanged");
            helper.assertValueEqual(Files.getLastModifiedTime(file).toMillis(), time, "time");
            helper.assertFalse(Files.exists(root.resolve(DevRegistered.FILE + ".tmp")), "temporary file left");
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        } finally {
            deleteTree(root);
        }
        helper.succeed();
    }

    /** The sorted ids of {@code namespace} among {@code ids}, as the file lists them. */
    private static List<String> idsIn(java.util.Set<Identifier> ids, String namespace) {
        List<String> out = new ArrayList<>();
        for (Identifier id : ids) {
            if (id.getNamespace().equals(namespace)) {
                out.add(id.toString());
            }
        }
        out.sort(Comparator.naturalOrder());
        return out;
    }

    private static Map<String, JsonObject> byId(JsonArray things) {
        Map<String, JsonObject> out = new TreeMap<>();
        for (JsonElement thing : things) {
            out.put(thing.getAsJsonObject().get("id").getAsString(), thing.getAsJsonObject());
        }
        return out;
    }

    private static JsonObject find(JsonArray things, String id) {
        for (JsonElement thing : things) {
            if (thing.getAsJsonObject().get("id").getAsString().equals(id)) {
                return thing.getAsJsonObject();
            }
        }
        throw new IllegalStateException("no " + id + " in the file");
    }

    private static List<String> strings(JsonArray values) {
        List<String> out = new ArrayList<>();
        values.forEach(value -> out.add(value.getAsString()));
        return out;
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
